import { liveDeviceWhere, PRESENCE_TTL_MS } from '../auth/courier-presence.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

type DispatchConfig = {
  offerTimeoutSeconds: number;
  heartbeatTimeoutSeconds: number;
  distributorName: string;
  distributorAddress: string | null;
  distributorLatitude: unknown;
  distributorLongitude: unknown;
};

@Injectable()
export class DispatchService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;

    this.timer = setInterval(() => {
      void this.tick();
    }, 2_000);
    this.timer.unref?.();
    void this.tick();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private scheduleRedispatch(orderId: string) {
    if (process.env.NODE_ENV === 'test') return;
    setTimeout(() => {
      void this.dispatchOrder(orderId).catch(() => undefined);
    }, 0);
  }

  private async config(): Promise<DispatchConfig> {
    return (this.prisma as any).deliveryPricingConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
      select: {
        offerTimeoutSeconds: true,
        heartbeatTimeoutSeconds: true,
        distributorName: true,
        distributorAddress: true,
        distributorLatitude: true,
        distributorLongitude: true,
      },
    });
  }

  private toNumber(value: unknown) {
    if (value === null || value === undefined) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  private haversineKm(
    aLat: number,
    aLng: number,
    bLat: number,
    bLng: number,
  ) {
    const rad = (v: number) => (v * Math.PI) / 180;
    const earth = 6371;
    const dLat = rad(bLat - aLat);
    const dLng = rad(bLng - aLng);
    const x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(aLat)) *
        Math.cos(rad(bLat)) *
        Math.sin(dLng / 2) ** 2;
    return 2 * earth * Math.asin(Math.sqrt(x));
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.markStaleCouriersOffline();
      await this.expireOffers();

      const orders = await (this.prisma as any).order.findMany({
        where: {
          status: 'SEARCHING_COURIER',
          adminDeletedAt:null,
          courierId: null,
          activeOfferId: null,
          paymentStatus: 'PAID',
          fulfillmentHold: false,
        },
        select: { id: true },
        orderBy: { updatedAt: 'asc' },
        take: 30,
      });

      // Bounded parallelism: one slow order must not hold the entire queue.
      for (let index = 0; index < orders.length; index += 4) {
        const results = await Promise.allSettled(orders.slice(index, index + 4)
          .map((order: any) => this.dispatchOrder(order.id)));
        for (const result of results) {
          if (result.status === 'rejected') this.logger.error('Falha no despacho; nova tentativa no próximo ciclo', result.reason);
        }
      }
    } catch (error) {
      this.logger.error('Ciclo de despacho interrompido; será retomado', error);
    } finally {
      this.running = false;
    }
  }

  async markStaleCouriersOffline() {
    const couriers = await this.prisma.courierProfile.findMany({ where: { isOnline: true }, select: { id: true } });
    for (const courier of couriers) await this.realtime.syncCourierPresence(courier.id);
  }

  async startDispatch(orderId: string) {
    const order = await (this.prisma as any).order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        customerId: true,
        courierId: true,
        paymentStatus: true,
        status: true,
        activeOfferId: true,
        fulfillmentHold: true,
        adminDeletedAt:true,
      },
    });

    if (!order || order.adminDeletedAt) throw new NotFoundException('Pedido não encontrado');
    if (order.paymentStatus !== 'PAID') {
      throw new BadRequestException(
        'O pedido precisa estar pago antes do despacho',
      );
    }
    if (order.fulfillmentHold) throw new BadRequestException('Aguarde a decisão do cliente sobre os itens indisponíveis antes de liberar');
    if (order.status==='CANCELED') throw new BadRequestException('Pedido cancelado não pode ser liberado');
    if (order.courierId) return order;

    const updated = await (this.prisma as any).$transaction(async (tx: any) => {
      const result = await tx.order.updateMany({
        where: {
          id: orderId,
          adminDeletedAt:null,
          courierId: null,
          fulfillmentHold: false,
          status: {
            in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'SEARCHING_COURIER'],
          },
        },
        data: {
          status: 'SEARCHING_COURIER',
        },
      });

      if (result.count === 0) {
        return tx.order.findUnique({ where: { id: orderId } });
      }

      await tx.dispatchEvent.create({
        data: {
          orderId,
          type: 'ADMIN_RELEASED',
        },
      });
      await tx.dispatchEvent.create({
        data: {
          orderId,
          type: 'SEARCH_STARTED',
        },
      });

      return tx.order.findUnique({ where: { id: orderId } });
    });

    this.realtime.emitOrderUpdated(updated);
    await this.dispatchOrder(orderId);
    return updated;
  }

  async dispatchOrder(orderId: string) {
    const cfg = await this.config();
    const heartbeatCutoff = new Date(
      Date.now() - PRESENCE_TTL_MS,
    );
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const order = await (this.prisma as any).order.findUnique({
      where: { id: orderId },
      include: { address: true },
    });

    if (
      !order || order.adminDeletedAt ||
      order.status !== 'SEARCHING_COURIER' ||
      order.fulfillmentHold ||
      order.courierId ||
      order.activeOfferId
    ) {
      return null;
    }

    const candidates = await (this.prisma as any).courierProfile.findMany({
      where: {
        approvalStatus: 'APPROVED',
        presenceStatus: 'AVAILABLE',
        isOnline: true,
        devicePresences: { some: liveDeviceWhere() },
        deliveryOffers: { none: { status: 'PENDING', expiresAt: { gt: new Date() } } },
        lastHeartbeatAt: { gte: heartbeatCutoff },
        user: { status: 'ACTIVE' },
        deliveries: {
          none: {
            OR:[{status:{notIn:['DELIVERED','CANCELED']}},{cancellation:{is:{returnStatus:{in:['CHECK_PICKUP', 'PENDING_VERIFICATION','REQUIRED','IN_TRANSIT','ARRIVED']}}}}],
          },
        },
      },
      include: {
        user: { select: { id: true, name: true } },
        deliveryOffers: {
          where: { offeredAt: { gte: since } },
          select: { status: true },
        },
      },
      // Rotate the candidate window too, so fleets over 100 are not excluded.
      orderBy: [{ lastOfferAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
      take: 100,
    });

    if (!candidates.length) return null;

    // Previous offers determine rotation, not permanent exclusion. Retain history
    // for audit and keep the existing transactional claims below unchanged.
    const previousOffers = await (this.prisma as any).deliveryOffer.groupBy({
      by: ['courierId'],
      where: { orderId, courierId: { in: candidates.map((courier: any) => courier.id) } },
      _max: { offeredAt: true },
    });
    const lastOffered = new Map<string, number>(previousOffers.map((entry: any) => [
      entry.courierId,
      entry._max.offeredAt ? new Date(entry._max.offeredAt).getTime() : 0,
    ]));

    const pickupLat = this.toNumber(cfg.distributorLatitude);
    const pickupLng = this.toNumber(cfg.distributorLongitude);

    const ranked = candidates
      .map((courier: any) => {
        const lat = this.toNumber(courier.currentLatitude);
        const lng = this.toNumber(courier.currentLongitude);
        const locationFresh =
          courier.locationUpdatedAt &&
          new Date(courier.locationUpdatedAt).getTime() >=
            Date.now() - 5 * 60 * 1000;

        const distance =
          pickupLat !== null &&
          pickupLng !== null &&
          lat !== null &&
          lng !== null &&
          locationFresh
            ? this.haversineKm(lat, lng, pickupLat, pickupLng)
            : null;

        const accepted24h = courier.deliveryOffers.filter(
          (x: any) => x.status === 'ACCEPTED',
        ).length;
        const declined24h = courier.deliveryOffers.filter(
          (x: any) => x.status === 'DECLINED' || x.status === 'EXPIRED',
        ).length;
        const onlineMinutes = courier.availableSince
          ? Math.max(
              0,
              (Date.now() - new Date(courier.availableSince).getTime()) /
                60_000,
            )
          : 0;

        // Entre candidatos na mesma posição de rodada, menor score vence.
        // A arquitetura mantém os pesos isolados aqui
        // para troca futura do algoritmo sem mudar pedidos/ofertas.
        const score =
          (distance ?? 20) * 100 +
          accepted24h * 35 +
          declined24h * 8 -
          Math.min(onlineMinutes, 120) * 0.4;

        return {
          courier,
          distance,
          score,
          lastOfferedAt: lastOffered.get(courier.id) ?? 0,
        };
      })
      .sort((a: any, b: any) =>
        a.lastOfferedAt - b.lastOfferedAt || a.score - b.score || a.courier.id.localeCompare(b.courier.id),
      );

    for (const candidate of ranked) {
      const offerId = randomUUID();
      const expiresAt = new Date(
        Date.now() + Math.max(10, cfg.offerTimeoutSeconds) * 1000,
      );

      try {
        const offer = await (this.prisma as any).$transaction(
          async (tx: any) => {
            const courierClaim = await tx.courierProfile.updateMany({
              where: {
                id: candidate.courier.id,
                presenceStatus: 'AVAILABLE',
                isOnline: true,
                approvalStatus: 'APPROVED',
                user: { status: 'ACTIVE' },
                devicePresences: { some: liveDeviceWhere() },
                deliveryOffers: { none: { status: 'PENDING', expiresAt: { gt: new Date() } } },
                deliveries: { none: { OR: [{status: {notIn: ['DELIVERED', 'CANCELED']}}, {cancellation: {is: {returnStatus: {in: ['CHECK_PICKUP', 'PENDING_VERIFICATION', 'REQUIRED', 'IN_TRANSIT', 'ARRIVED']}}}}] } },
                lastHeartbeatAt: { gte: heartbeatCutoff },
              },
              data: {
                presenceStatus: 'OFFERED',
                lastOfferAt: new Date(),
              },
            });

            if (courierClaim.count !== 1) {
              throw new ConflictException('Motoboy não está mais disponível');
            }

            const orderClaim = await tx.order.updateMany({
              where: {
                id: orderId,
                status: 'SEARCHING_COURIER',
          adminDeletedAt:null,
                courierId: null,
                activeOfferId: null,
                fulfillmentHold: false,
              },
              data: { activeOfferId: offerId },
            });

            if (orderClaim.count !== 1) {
              throw new ConflictException('Pedido já possui oferta ativa');
            }

            const created = await tx.deliveryOffer.create({
              data: {
                id: offerId,
                orderId,
                courierId: candidate.courier.id,
                status: 'PENDING',
                // New offers use the amount agreed at checkout, never today's rate.
                demandBonus: Number(order.courierDemandBonus ?? 0),
                score: candidate.score,
                expiresAt,
                distanceToPickupKm: candidate.distance,
                metadata: {
                  algorithm: 'balanced-v1',
                  accepted24h: candidate.courier.deliveryOffers.filter(
                    (x: any) => x.status === 'ACCEPTED',
                  ).length,
                  previousResponses24h:
                    candidate.courier.deliveryOffers.length,
                },
              },
              include: {
                order: {
                  include: {
                    address: true,
                    items: {
                      select: {
                        id: true,
                        productName: true,
                        availabilityStatus: true,
                        quantity: true,
                      },
                    },
                  },
                },
                courier: {
                  include: {
                    user: { select: { id: true } },
                  },
                },
              },
            });

            await tx.dispatchEvent.create({
              data: {
                orderId,
                courierId: candidate.courier.id,
                offerId,
                type: 'OFFER_CREATED',
                payload: {
                  expiresAt: expiresAt.toISOString(),
                  // New offers use the amount agreed at checkout, never today's rate.
                demandBonus: Number(order.courierDemandBonus ?? 0),
                score: candidate.score,
                  distanceToPickupKm: candidate.distance,
                },
              },
            });

            return created;
          },
        );

        const safePayload = this.safeOfferPayload(offer, cfg);
        this.realtime.emitToUser(
          offer.courier.user.id,
          'delivery.offer',
          safePayload,
        );
        this.realtime.emitToRole('ADMIN', 'dispatch.offer', {
          orderId,
          offerId,
          courierId: offer.courierId,
          expiresAt,
        });
        return safePayload;
      } catch (error) {
        if (!(error instanceof ConflictException)) this.logger.error('Falha ao criar oferta de entrega', error);
        continue;
      }
    }

    return null;
  }

  private safeOfferPayload(offer: any, cfg: DispatchConfig) {
    return {
      offerId: offer.id,
      orderId: offer.orderId,
      displayNumber: offer.order.displayNumber,
      status: offer.status,
      expiresAt: offer.expiresAt,
      deliveryFee: offer.order.deliveryFee,
      demandBonus: Number(offer.demandBonus ?? 0),
      courierEarnings: Number(offer.order.deliveryFee) + (offer.order.demandSurchargeIncluded ? 0 : Number(offer.demandBonus ?? 0)),
      routeDistanceKm: offer.order.routeDistanceKm,
      routeDurationMinutes: offer.order.routeDurationMinutes,
      distanceToPickupKm: offer.distanceToPickupKm,
      pickup: {
        name: cfg.distributorName,
        region: cfg.distributorAddress || 'Base Porto Prime',
      },
      dropoff: {
        neighborhood: offer.order.address?.neighborhood ?? null,
        city: offer.order.address?.city ?? null,
      },
      itemCount: Array.isArray(offer.order.items)
        ? offer.order.items.filter((i:any)=>!['REFUND_PROCESSING','REFUNDED','VOUCHERED'].includes(i.availabilityStatus)).reduce(
            (sum: number, item: any) => sum + Number(item.quantity || 0),
            0,
          )
        : 0,
    };
  }

  async currentOfferForCourier(courierId: string) {
    const cfg = await this.config();
    const offer = await (this.prisma as any).deliveryOffer.findFirst({
      where: {
        courierId,
        courier: { isOnline: true, approvalStatus: 'APPROVED', user: { status: 'ACTIVE' }, devicePresences: { some: liveDeviceWhere() } },
        status: 'PENDING',
        order:{adminDeletedAt:null},
        expiresAt: { gt: new Date() },
      },
      include: {
        order: {
          include: {
            address: true,
            items: {
              select: {
                id: true,
                productName: true,
                availabilityStatus: true,
                quantity: true,
              },
            },
          },
        },
        courier: {
          include: {
            user: { select: { id: true } },
          },
        },
      },
      orderBy: { offeredAt: 'desc' },
    });

    return offer ? this.safeOfferPayload(offer, cfg) : null;
  }

  async acceptOffer(
    courierId: string,
    userId: string,
    orderId: string,
  ) {
    const now = new Date();

    const result = await (this.prisma as any).$transaction(
      async (tx: any) => {
        // A retried HTTP request must acknowledge the original acceptance.
        const existing = await tx.order.findUnique({
          where: { id: orderId },
          include: { items: true, address: true, customer: { select: { name: true, phone: true } } },
        });
        if (existing && !existing.adminDeletedAt && existing.courierId === courierId &&
            !['DELIVERED', 'CANCELED'].includes(existing.status)) return existing;
        await tx.$queryRawUnsafe('SELECT "id" FROM "CourierProfile" WHERE "id" = $1 FOR UPDATE', courierId);
        const eligible = await tx.courierProfile.findFirst({ where: { id: courierId, userId, isOnline: true, approvalStatus: 'APPROVED', user: { status: 'ACTIVE' }, devicePresences: { some: liveDeviceWhere(now) }, deliveries: {none: {OR: [{status: {notIn: ['DELIVERED', 'CANCELED']}}, {cancellation: {is: {returnStatus: {in: ['CHECK_PICKUP', 'PENDING_VERIFICATION', 'REQUIRED', 'IN_TRANSIT', 'ARRIVED']}}}}]}} } });
        if (!eligible) throw new ConflictException('Você está indisponível para novas entregas. Atualize sua conta.');
        const offer = await tx.deliveryOffer.findFirst({
          where: {
            orderId,
            courierId,
            status: 'PENDING',
            order:{adminDeletedAt:null},
          },
        });

        if (!offer) {
          throw new ConflictException(
            'Esta oferta não está mais disponível',
          );
        }

        if (offer.expiresAt <= now) {
          await tx.deliveryOffer.updateMany({
            where: { id: offer.id, status: 'PENDING' },
            data: {
              status: 'EXPIRED',
              expiredAt: now,
              respondedAt: now,
            },
          });
          await tx.order.updateMany({
            where: { id: orderId, activeOfferId: offer.id },
            data: { activeOfferId: null },
          });
          await tx.courierProfile.updateMany({
            where: { id: courierId, presenceStatus: 'OFFERED', isOnline: true },
            data: { presenceStatus: 'AVAILABLE', availableSince: now },
          });
          await tx.dispatchEvent.create({ data: { orderId, courierId, offerId: offer.id, type: 'OFFER_EXPIRED' } });
          // Return a sentinel so cleanup commits before the HTTP conflict.
          return { expiredOfferId: offer.id };
        }

        const accepted = await tx.deliveryOffer.updateMany({
          where: {
            id: offer.id,
            courierId,
            status: 'PENDING',
            expiresAt: { gt: now },
          },
          data: {
            status: 'ACCEPTED',
            acceptedAt: now,
            respondedAt: now,
          },
        });

        if (accepted.count !== 1) {
          throw new ConflictException('Oferta já respondida');
        }

        const claimed = await tx.order.updateMany({
          where: {
            id: orderId,
            status: 'SEARCHING_COURIER',
          adminDeletedAt:null,
            courierId: null,
            activeOfferId: offer.id,
          },
          data: {
            courierId,
            status: 'COURIER_ASSIGNED',
            courierDemandBonus: offer.demandBonus ?? 0,
            activeOfferId: null,
          },
        });

        if (claimed.count !== 1) {
          throw new ConflictException(
            'Esta entrega já foi atribuída',
          );
        }

        const otherOffers = await tx.deliveryOffer.findMany({
          where: {
            orderId,
            id: { not: offer.id },
            status: 'PENDING',
            order:{adminDeletedAt:null},
          },
          select: { id: true, courierId: true },
        });

        await tx.deliveryOffer.updateMany({
          where: {
            orderId,
            id: { not: offer.id },
            status: 'PENDING',
            order:{adminDeletedAt:null},
          },
          data: {
            status: 'CANCELED',
            canceledAt: now,
            respondedAt: now,
          },
        });

        await tx.courierProfile.update({
          where: { id: courierId },
          data: {
            presenceStatus: 'DELIVERING',

            availableSince: null,
          },
        });

        const otherCourierIds = [
          ...new Set(
            otherOffers
              .map((x: any) => x.courierId)
              .filter((id: string) => id !== courierId),
          ),
        ];

        if (otherCourierIds.length) {
          await tx.courierProfile.updateMany({
            where: {
              id: { in: otherCourierIds },
              presenceStatus: 'OFFERED',
            },
            data: {
              presenceStatus: 'AVAILABLE',

              availableSince: now,
            },
          });
        }

        await tx.dispatchEvent.create({
          data: {
            orderId,
            courierId,
            offerId: offer.id,
            type: 'OFFER_ACCEPTED',
          },
        });

        return tx.order.findUnique({
          where: { id: orderId },
          include: {
            items: true,
            address: true,
            customer: {
              select: { name: true, phone: true },
            },
          },
        });
      },
    );

    if (result?.expiredOfferId) {
      this.realtime.emitToUser(userId, 'delivery.offer.closed', { orderId, offerId: result.expiredOfferId, reason: 'EXPIRED' });
      this.scheduleRedispatch(orderId);
      throw new ConflictException('O tempo desta oferta terminou. Aguarde a próxima oferta.');
    }
    this.realtime.emitOrderUpdated(result);
    this.realtime.emitToUser(userId, 'delivery.accepted', {
      orderId,
      at: now.toISOString(),
    });
    return result;
  }

  async declineOffer(
    courierId: string,
    userId: string,
    orderId: string,
  ) {
    const now = new Date();
    const cfg = await this.config();
    const cutoff = new Date(
      Date.now() - PRESENCE_TTL_MS,
    );

    const result = await (this.prisma as any).$transaction(
      async (tx: any) => {
        const offer = await tx.deliveryOffer.findFirst({
          where: {
            orderId,
            courierId,
            status: 'PENDING',
            order:{adminDeletedAt:null},
          },
        });
        if (!offer) {
          throw new ConflictException('Oferta já encerrada');
        }

        const changed = await tx.deliveryOffer.updateMany({
          where: { id: offer.id, status: 'PENDING' },
          data: {
            status: 'DECLINED',
            declinedAt: now,
            respondedAt: now,
          },
        });
        if (changed.count !== 1) {
          throw new ConflictException('Oferta já respondida');
        }

        await tx.order.updateMany({
          where: { id: orderId, activeOfferId: offer.id },
          data: { activeOfferId: null },
        });

        const courier = await tx.courierProfile.findUnique({
          where: { id: courierId },
          select: { lastHeartbeatAt: true, isOnline: true },
        });
        const stillOnline = courier?.isOnline === true;

        await tx.courierProfile.update({
          where: { id: courierId },
          data: {
            presenceStatus: stillOnline ? 'AVAILABLE' : 'OFFLINE',

            availableSince: stillOnline ? now : null,
          },
        });

        await tx.dispatchEvent.create({
          data: {
            orderId,
            courierId,
            offerId: offer.id,
            type: 'OFFER_DECLINED',
          },
        });

        return { success: true, offerId: offer.id };
      },
    );

    this.realtime.emitToUser(userId, 'delivery.offer.closed', {
      orderId,
      offerId: result.offerId,
      reason: 'DECLINED',
    });
    this.realtime.emitToRole('ADMIN', 'dispatch.offer.closed', {
      orderId,
      courierId,
      reason: 'DECLINED',
    });
    this.scheduleRedispatch(orderId);
    return result;
  }

  private async expireOffers() {
    const cfg = await this.config();
    const heartbeatCutoff = new Date(
      Date.now() -
        Math.max(20, cfg.heartbeatTimeoutSeconds) * 1000,
    );

    const expired = await (this.prisma as any).deliveryOffer.findMany({
      where: {
        status: 'PENDING',
        order:{adminDeletedAt:null},
        expiresAt: { lte: new Date() },
      },
      include: {
        courier: {
          include: {
            user: { select: { id: true } },
          },
        },
      },
      take: 100,
    });

    for (const offer of expired) {
      const now = new Date();
      const changed = await (this.prisma as any).$transaction(
        async (tx: any) => {
          const updated = await tx.deliveryOffer.updateMany({
            where: {
              id: offer.id,
              status: 'PENDING',
              expiresAt: { lte: now },
            },
            data: {
              status: 'EXPIRED',
              expiredAt: now,
              respondedAt: now,
            },
          });

          if (updated.count !== 1) return false;

          await tx.order.updateMany({
            where: {
              id: offer.orderId,
              activeOfferId: offer.id,
            },
            data: { activeOfferId: null },
          });

          const profile = await tx.courierProfile.findUnique({
            where: { id: offer.courierId }, select: { isOnline: true },
          });
          const stillOnline = profile?.isOnline === true;

          await tx.courierProfile.update({
            where: { id: offer.courierId },
            data: {
              presenceStatus: stillOnline ? 'AVAILABLE' : 'OFFLINE',

              availableSince: stillOnline ? now : null,
            },
          });

          await tx.dispatchEvent.create({
            data: {
              orderId: offer.orderId,
              courierId: offer.courierId,
              offerId: offer.id,
              type: 'OFFER_EXPIRED',
            },
          });

          return true;
        },
      );

      if (!changed) continue;

      this.realtime.emitToUser(
        offer.courier.user.id,
        'delivery.offer.closed',
        {
          orderId: offer.orderId,
          offerId: offer.id,
          reason: 'EXPIRED',
        },
      );
      this.realtime.emitToRole('ADMIN', 'dispatch.offer.closed', {
        orderId: offer.orderId,
        courierId: offer.courierId,
        reason: 'EXPIRED',
      });

      this.scheduleRedispatch(offer.orderId);
    }
  }

  async audit(orderId: string) {
    return (this.prisma as any).dispatchEvent.findMany({
      where: { orderId },
      orderBy: { createdAt: 'asc' },
    });
  }
}

