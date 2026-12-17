import { liveDeviceWhere } from '../auth/courier-presence.js';
import {referralSnapshot,creditPartnerDeliveryTx} from '../partners/partner-commission.js';
import {orderAdjustments} from '../availability/order-adjustments.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { offeredDemandBonus } from '../operations/demand-policy.js';
import {allocateCredit,cents,creditBalance,lockCustomerCredit} from '../availability/customer-credit.js';
import { randomInt } from 'node:crypto';
import {
  CourierStatus,
  OrderStatus,
  PaymentStatus,
  UserRole,
  UserStatus,
} from '../generated/prisma/client.js';
import { AuthService } from '../auth/auth.service.js';
import { DeliveryPricingService } from '../delivery/delivery-pricing.service.js';
import { DispatchService } from '../dispatch/dispatch.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { WalletService } from '../wallet/wallet.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly pricing: DeliveryPricingService,
    private readonly dispatch: DispatchService,
    private readonly wallet: WalletService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private newDeliveryPin() {
    return randomInt(1000, 10000).toString();
  }

  private withoutDeliverySecrets<T extends Record<string, any>>(order: T) {
    const {
      deliveryPin: _deliveryPin,
      deliveryPinAttempts: _deliveryPinAttempts,
      ...safe
    } = order;
    const adjusted=orderAdjustments(safe);
    return {...adjusted,items:adjusted.fulfillmentItems};
  }

  private async ensureCustomerPin<T extends Record<string, any>>(order: T) {
    if (order.deliveryPin) return order;

    const generated = this.newDeliveryPin();
    await this.prisma.order.updateMany({
      where: { id: order.id, deliveryPin: null },
      data: { deliveryPin: generated },
    });

    const current = await this.prisma.order.findUnique({
      where: { id: order.id },
      select: { deliveryPin: true },
    });

    return {
      ...order,
      deliveryPin: current?.deliveryPin ?? generated,
    };
  }

  async create(data: CreateOrderDto, authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Apenas clientes podem criar pedidos');
    }

    const store = await this.prisma.deliveryPricingConfig.findUnique({ where: { id: 'default' }, select: { storeOpen: true, storeMessage: true } });
    if (store?.storeOpen === false) throw new BadRequestException(store.storeMessage || 'A loja está fechada no momento');

    const address = await this.prisma.address.findFirst({
      where: { id: data.addressId, userId: user.id },
    });
    if (!address) throw new NotFoundException('Endereço não encontrado');

    const quote = await this.pricing.quoteForAddress(address);
    if ((data.pricingRevision !== undefined && data.pricingRevision !== quote.pricingRevision) || (data.expectedDeliveryFee !== undefined && Math.abs(data.expectedDeliveryFee - quote.deliveryFee) > 0.001)) {
      throw new BadRequestException('Os valores de entrega foram atualizados. Confirme a entrega novamente antes de pagar');
    }

    const ids = [...new Set(data.items.map((item) => item.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: ids }, active: true, archived: false, category: { active: true, archived: false } },
    });
    if (products.length !== ids.length) {
      throw new BadRequestException(
        'Um ou mais produtos estão indisponíveis',
      );
    }

    const byId = new Map(products.map((product) => [product.id, product]));
    let subtotal = 0;

    const items = data.items.map((item) => {
      const product = byId.get(item.productId)!;
      if (product.stock < item.quantity) {
        throw new BadRequestException(
          `Estoque insuficiente para ${product.name}`,
        );
      }

      const unitPrice = Number(product.price);
      const total = unitPrice * item.quantity;
      subtotal += total;

      return {
        productId: product.id,
        productName: product.name,
        unitPrice,
        quantity: item.quantity,
        total,
      };
    });

    const deliveryFee = quote.deliveryFee;

    const order = await (this.prisma as any).$transaction(async (tx:any) => {
      // Freeze the agreed price while demand configuration and base rates may change.
      await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(710101600)::text AS demand_lock');
      await tx.$queryRawUnsafe('SELECT "id" FROM "DeliveryPricingConfig" WHERE "id"=$1 FOR UPDATE', 'default');
      const current=await tx.deliveryPricingConfig.findUnique({where:{id:'default'}});
      if(current?.storeOpen===false)throw new BadRequestException(current.storeMessage||'A loja está fechada no momento');
      const demandSurcharge=await offeredDemandBonus(tx);
      if(current?.pricingRevision!==quote.pricingRevision || demandSurcharge!==quote.demandSurcharge) {
        throw new BadRequestException('Os valores de entrega foram atualizados. Confirme a entrega novamente antes de pagar');
      }
      await lockCustomerCredit(tx,user.id);
      const balance=await creditBalance(tx,user.id);
      const requested=data.storeCreditRequested??0;
      if(!Number.isFinite(requested)||requested<0||Math.abs(requested*100-cents(requested))>0.000001)throw new BadRequestException('Informe um valor válido de voucher com até duas casas decimais');
      if(cents(requested)>cents(balance)||cents(requested)>cents(subtotal+deliveryFee))throw new BadRequestException('Confirme o uso do voucher: o valor precisa caber no saldo disponível e no total com entrega');
      const storeCreditUsed=cents(requested)/100;
      const expectedTotal=(cents(subtotal)+cents(deliveryFee)-cents(storeCreditUsed))/100;
      if(data.expectedTotal!==undefined&&cents(data.expectedTotal)!==cents(expectedTotal))throw new BadRequestException('Seu saldo de créditos mudou. Confirme o total novamente antes de pagar');
      // Stripe requires a minimum BRL cash charge; zero is handled by credit confirmation.
      if(cents(expectedTotal)>0&&cents(expectedTotal)<50)throw new BadRequestException('O pagamento restante pelo Stripe precisa ser de pelo menos R$ 0,50. Reduza o saldo utilizado ou cubra toda a compra com saldo');
      allocateCredit(items,storeCreditUsed);
      // Reserve a four-digit daily print number atomically, in the same DB
      // transaction as the order. This is NOT the delivery-confirmation PIN.
      const localParts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'America/Bahia',
          year: 'numeric', month: '2-digit', day: '2-digit',
        }).formatToParts(new Date()).map(part => [part.type, part.value]),
      );
      const displayDay = [localParts.year, localParts.month, localParts.day].join('-');
      const allocated = await tx.$queryRawUnsafe(
        'INSERT INTO "DailyOrderNumber" ("day","currentNumber") VALUES ($1,1) ' +
        'ON CONFLICT ("day") DO UPDATE SET "currentNumber"="DailyOrderNumber"."currentNumber"+1 ' +
        'RETURNING "currentNumber"',
        displayDay,
      );
      const displayNumber = Number(allocated?.[0]?.currentNumber);
      if (!Number.isInteger(displayNumber) || displayNumber < 1 || displayNumber > 9999) {
        throw new BadRequestException('Limite de 9999 pedidos do dia atingido. Contate a operação antes de registrar outro pedido.');
      }
      const created=await tx.order.create({
      data: {
        ...await referralSnapshot(tx,data.referralCode,user.id),
        customerId: user.id,
        addressId: address.id,
        displayNumber,
        displayDay,
        subtotal,
        deliveryFee,
        courierDemandBonus: quote.demandSurcharge,
        demandSurchargeIncluded: true,
        storeCreditUsed,
        total: expectedTotal,
        routeDistanceKm: quote.distanceKm,
        routeDurationMinutes: quote.durationMinutes,
        deliveryPin: this.newDeliveryPin(),
        items: { create: items },
      },
      include: { items: true, address: true },
      });
      if(storeCreditUsed>0)await tx.customerCreditEntry.create({data:{customerId:user.id,amount:-storeCreditUsed,idempotencyKey:'order:'+created.id+':credit-use',description:'Saldo Porto Prime aplicado na compra',orderId:created.id}});
      return created;
    });

    this.realtime.emitToUser(user.id,'checkout.created',{orderId:order.id,at:new Date().toISOString()});
    if(Number(order.storeCreditUsed)>0)this.realtime.emitToUser(user.id,'customer.credit.updated',{at:new Date().toISOString()});

    return order;
  }

  async clearPending(authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Acesso exclusivo de cliente');
    }

    const pending = await this.prisma.order.findMany({
      where: {
        customerId: user.id,
        paymentStatus: {
          in: [PaymentStatus.PENDING, PaymentStatus.FAILED],
        },
      },
      select: { id: true,storeCreditUsed:true,stripePaymentIntentId:true },
    });

    if (pending.length === 0) return { deleted: 0 };

    // Preserve the previous cleanup for orders that have no reserved voucher.
    const regular=pending.filter(order=>Number(order.storeCreditUsed)===0);
    let deleted=regular.length?(await this.prisma.order.deleteMany({where:{id:{in:regular.map(order=>order.id)},customerId:user.id}})).count:0;
    for(const order of pending.filter(order=>Number(order.storeCreditUsed)>0)){
      if(order.stripePaymentIntentId){
        const secret=process.env.STRIPE_SECRET_KEY;if(!secret)throw new BadRequestException('Retome o pagamento deste pedido antes de liberar seus créditos');
        const response=await fetch('https://api.stripe.com/v1/payment_intents/'+encodeURIComponent(order.stripePaymentIntentId)+'/cancel',{method:'POST',headers:{Authorization:'Bearer '+secret,'Idempotency-Key':'order:'+order.id+':credit-cancel'},signal:AbortSignal.timeout(10000)});
        const intent:any=await response.json();if(!response.ok||intent.status!=='canceled')throw new BadRequestException('O pagamento deste pedido não pôde ser cancelado. Retome o pedido em Pagamentos');
      }
      await (this.prisma as any).$transaction(async(tx:any)=>{
        await tx.$queryRawUnsafe('SELECT "id" FROM "Order" WHERE "id"=$1 FOR UPDATE',order.id);
        const current=await tx.order.findUnique({where:{id:order.id}});
        if(!current||!['PENDING','FAILED'].includes(current.paymentStatus))return;
        await lockCustomerCredit(tx,user.id);
        await tx.customerCreditEntry.upsert({where:{idempotencyKey:'order:'+order.id+':credit-release'},create:{customerId:user.id,amount:current.storeCreditUsed,idempotencyKey:'order:'+order.id+':credit-release',description:'Voucher liberado de pedido não pago',orderId:order.id},update:{}});
        await tx.order.delete({where:{id:order.id}});deleted++;
      });
    }
    if(pending.some(order=>Number(order.storeCreditUsed)>0)&&deleted>0)this.realtime.emitToUser(user.id,'customer.credit.updated',{at:new Date().toISOString()});
    const result={count:deleted};

    return { deleted: result.count };
  }

  private withCourierPhoto<T extends { courier?: any }>(order: T) {
    if (!order.courier) return order;
    const { onboardingData, ...courier } = order.courier;
    return { ...order, courier: { ...courier, profilePhoto: onboardingData?.profilePhoto ?? null } };
  }

  async mine(authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Acesso exclusivo de cliente');
    }

    const orders = await this.prisma.order.findMany({
      where: { customerId: user.id, adminDeletedAt:null, paymentStatus: { in: [PaymentStatus.PAID, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED] } },
      include: {
        items: true,
        cancellation: true,
        address: true,
        courier: {
          select: {
            id: true,
            vehicleBrand: true,
            vehicleModel: true,
            vehiclePlate: true,
            onboardingData: true,
            user: {
              select: { name: true, phone: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return Promise.all(orders.map((order) => order.status===OrderStatus.CANCELED || order.cancellation ? orderAdjustments({...order,courier:null,deliveryPin:null}) : this.ensureCustomerPin(orderAdjustments(this.withCourierPhoto(order)))));
  }

  async active(authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Acesso exclusivo de cliente');
    }

    const order = await this.prisma.order.findFirst({
      where: {
        customerId: user.id,
        adminDeletedAt:null,
        paymentStatus: { in: [PaymentStatus.PAID, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED] },
        status: {
          notIn: [OrderStatus.DELIVERED, OrderStatus.CANCELED],
        },
      },
      include: {
        items: true,
        cancellation: true,
        address: true,
        courier: {
          select: {
            id: true,
            vehicleBrand: true,
            vehicleModel: true,
            vehiclePlate: true,
            onboardingData: true,
            user: {
              select: { name: true, phone: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return order ? this.ensureCustomerPin(orderAdjustments(this.withCourierPhoto(order))) : null;
  }

  private async courier(authorization?: string, sessionUser?: Awaited<ReturnType<AuthService["authenticateSession"]>>["user"]) {
    const user = sessionUser ?? await this.auth.authenticate(authorization);
    if (user.role !== UserRole.COURIER) {
      throw new ForbiddenException('Acesso exclusivo de motoboy');
    }

    const profile = await this.prisma.courierProfile.findUnique({
      where: { userId: user.id },
      include: { user: true },
    });

    if (
      !profile ||
      profile.approvalStatus !== CourierStatus.APPROVED ||
      user.status !== UserStatus.ACTIVE
    ) {
      throw new ForbiddenException(
        'Cadastro de motoboy ainda não está liberado',
      );
    }

    return { user, profile };
  }

  async courierPresence(authorization?: string) {
    const session = await this.auth.authenticateSession(authorization);
    const { profile } = await this.courier(authorization, session.user);
    const device = await this.prisma.courierDevicePresence.findUnique({ where: { sessionId: session.id } });
    return {
      onlineRequested: device?.courierId === profile.id && device.onlineRequested,
      isOnline: profile.isOnline,
      presenceStatus: (profile as any).presenceStatus ?? 'OFFLINE',
      lastHeartbeatAt: (profile as any).lastHeartbeatAt ?? null,
      availableSince: (profile as any).availableSince ?? null,
      locationUpdatedAt: (profile as any).locationUpdatedAt ?? null,
    };
  }

  async courierHeartbeat(
    body: {
      online?: boolean;
      latitude?: number;
      longitude?: number;
    },
    authorization?: string,
  ) {
    const session = await this.auth.authenticateSession(authorization);
    const user = session.user;
    if (user.role !== UserRole.COURIER) {
      throw new ForbiddenException('Acesso exclusivo de motoboy');
    }

    const profile = await this.prisma.courierProfile.findUnique({
      where: { userId: user.id },
    });
    if (
      !profile ||
      profile.approvalStatus !== CourierStatus.APPROVED ||
      user.status !== UserStatus.ACTIVE
    ) {
      throw new ForbiddenException(
        'Cadastro de motoboy ainda não está liberado',
      );
    }

    const now = new Date();
    const latitude =
      body.latitude === undefined ? undefined : Number(body.latitude);
    const longitude =
      body.longitude === undefined ? undefined : Number(body.longitude);

    if (
      latitude !== undefined &&
      (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)
    ) {
      throw new BadRequestException('Latitude inválida');
    }
    if (
      longitude !== undefined &&
      (!Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180)
    ) {
      throw new BadRequestException('Longitude inválida');
    }

    const device = await this.prisma.courierDevicePresence.findUnique({ where: { sessionId: session.id } });
    const onlineRequested = body.online ?? device?.onlineRequested ?? false;

    if (body.online === false) {
      await (this.prisma as any).courierDevicePresence.updateMany({
        where: { courierId: profile.id }, data: { onlineRequested: body.online },
      });
    }

    const savedDevice = await (this.prisma as any).courierDevicePresence.upsert({
      where: { sessionId: session.id },
      create: {
        courierId: profile.id,
        sessionId: session.id,
        onlineRequested,
        lastHeartbeatAt: now,
        ...(latitude !== undefined && longitude !== undefined
          ? { latitude, longitude }
          : {}),
      },
      update: {
        ...(body.online !== undefined ? { onlineRequested: body.online } : {}),
        lastHeartbeatAt: now,
        ...(latitude !== undefined && longitude !== undefined
          ? { latitude, longitude }
          : {}),
      },
    });

    if (latitude !== undefined && longitude !== undefined) {
      await this.prisma.courierProfile.update({ where: { id: profile.id }, data: { currentLatitude: latitude, currentLongitude: longitude, locationUpdatedAt: now } });
    }
    const updated = await this.auth.syncCourierPresence(profile.id);
    const activeDevices = await this.prisma.courierDevicePresence.count({ where: { courierId: profile.id, ...liveDeviceWhere() } });
    return { onlineRequested: savedDevice.onlineRequested, isOnline: updated?.isOnline ?? false, presenceStatus: updated?.presenceStatus ?? 'OFFLINE', lastHeartbeatAt: updated?.lastHeartbeatAt, availableSince: updated?.availableSince, locationUpdatedAt: updated?.locationUpdatedAt ?? null, activeDevices };
  }

  async courierOnline(
    online: boolean,
    authorization?: string,
  ) {
    return this.courierHeartbeat({ online }, authorization);
  }

  async courierAvailable(authorization?: string) {
    const { profile } = await this.courier(authorization);
    if(await this.prisma.orderCancellation.findFirst({where:{courierId:profile.id,returnStatus:{in:['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED']}},select:{id:true}}))return [];
    const offer = await this.dispatch.currentOfferForCourier(profile.id);
    return offer ? [offer] : [];
  }

  async courierHistory(authorization?: string) {
    const { profile } = await this.courier(authorization);
    const orders=await this.prisma.order.findMany({
      where: {
        courierId: profile.id,
        adminDeletedAt:null,
        status: { in: [OrderStatus.DELIVERED, OrderStatus.CANCELED] },
        NOT:{cancellation:{is:{returnStatus:{in:['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED']}}}},
      },
      include: {
        items: true,
        cancellation: true,
        address: true,
        customer: { select: { name: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return orders.map(order=>this.withoutDeliverySecrets(order));
  }

  async courierCurrent(authorization?: string) {
    const { profile } = await this.courier(authorization);

    // Porto Prime • o reembolso ao cliente não remove os volumes em trânsito.
    const returning = await this.prisma.order.findFirst({
      where:{courierId:profile.id,status:'CANCELED',cancellation:{is:{
        courierId:profile.id,returnStatus:{in:['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED']},
      }}},orderBy:{canceledAt:'asc'},
      select:{id:true,displayNumber:true,status:true,canceledAt:true,
        cancellation:{select:{id:true,returnStatus:true,fee:true,returnStartedAt:true,returnArrivedAt:true}},
        items:{where:{availabilityStatus:{notIn:['VOUCHERED','REFUNDED','REFUND_PROCESSING']}},
          select:{id:true,productName:true,quantity:true}},
        courierLedger:{where:{OR:[{type:'DELIVERY_CREDIT'},{type:'ADJUSTMENT_CREDIT',metadata:{path:['kind'],equals:'ORDER_CANCELLATION'}}]},
          select:{id:true},take:1},
      },
    });
    if (returning) {
      const {courierLedger,...safe}=returning;
      const hub=await this.prisma.deliveryPricingConfig.findUnique({where:{id:'default'},
        select:{distributorName:true,distributorAddress:true}});
      return {...safe,cancellation:safe.cancellation?.returnStatus==='CHECK_PICKUP'?{...safe.cancellation,returnStatus:'PENDING_VERIFICATION'}:safe.cancellation,returnFeePaid:courierLedger.length>0,
        pickup:{name:hub?.distributorName||'Porto Prime',region:hub?.distributorAddress||'Mesmo ponto da retirada'}};
    }
    const order = await this.prisma.order.findFirst({
      where: {
        courierId: profile.id,
        adminDeletedAt:null,
        status: {
          notIn: [OrderStatus.DELIVERED, OrderStatus.CANCELED],
        },
      },
      include: {
        items: true,
        cancellation: true,
        address: true,
        customer: {
          select: { name: true, phone: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return order ? this.withoutDeliverySecrets(order) : null;
  }

  async courierAccept(
    orderId: string,
    authorization?: string,
  ) {
    const { user, profile } = await this.courier(authorization);
    return this.dispatch.acceptOffer(profile.id, user.id, orderId);
  }

  async courierReject(
    orderId: string,
    authorization?: string,
  ) {
    const { user, profile } = await this.courier(authorization);
    return this.dispatch.declineOffer(profile.id, user.id, orderId);
  }

  async courierStatus(
    orderId: string,
    raw: string,
    pin: string | undefined,
    authorization?: string,
  ) {
    const { profile } = await this.courier(authorization);
    const status = raw as OrderStatus;

    const allowed: OrderStatus[] = [
      OrderStatus.PICKED_UP,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.DELIVERED,
    ];
    if (!allowed.includes(status)) {
      throw new BadRequestException('Etapa de entrega inválida');
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, courierId: profile.id, adminDeletedAt:null },
    });
    if (!order) throw new NotFoundException('Entrega não encontrada');

    const transitions: Record<string, OrderStatus[]> = {
      COURIER_ASSIGNED: [OrderStatus.PICKED_UP],
      PICKED_UP: [OrderStatus.OUT_FOR_DELIVERY],
      OUT_FOR_DELIVERY: [OrderStatus.DELIVERED],
    };

    if (!(transitions[order.status] ?? []).includes(status)) {
      throw new BadRequestException(
        'Conclua a etapa atual antes de avançar',
      );
    }

    if (status === OrderStatus.DELIVERED) {
      const informed = (pin ?? '').replace(/\D/g, '');
      if (informed.length !== 4) {
        throw new BadRequestException(
          'Informe o PIN de 4 dígitos fornecido pelo cliente',
        );
      }

      let expected = order.deliveryPin;
      if (!expected) {
        expected = this.newDeliveryPin();
        await this.prisma.order.update({
          where: { id: order.id },
          data: { deliveryPin: expected },
        });
      }

      if (informed !== expected) {
        await this.prisma.order.update({
          where: { id: order.id },
          data: {
            deliveryPinAttempts: { increment: 1 },
          },
        });
        throw new BadRequestException(
          'PIN incorreto. Confirme o código com o cliente e tente novamente',
        );
      }
    }

    const eventType =
      status === OrderStatus.PICKED_UP
        ? 'COURIER_PICKED_UP'
        : status === OrderStatus.OUT_FOR_DELIVERY
          ? 'OUT_FOR_DELIVERY'
          : 'DELIVERED';

    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: {
          id: orderId,
          courierId: profile.id,
          status: order.status,
          cancellation: { is: null },
          adminDeletedAt:null,
        },
        data: {
          status,
          deliveredAt:
            status === OrderStatus.DELIVERED ? new Date() : undefined,
        },
      });

      if (changed.count !== 1) {
        throw new BadRequestException(
          'A etapa da entrega já foi atualizada em outro dispositivo',
        );
      }

      await (tx as any).dispatchEvent.create({
        data: {
          orderId,
          courierId: profile.id,
          type: eventType,
        },
      });

      if (status === OrderStatus.DELIVERED) {
        const freshOrder = await tx.order.findUnique({
          where: { id: orderId },
          select: {
            id: true,
            courierId: true,
            deliveryFee: true,
            courierDemandBonus: true,
            demandSurchargeIncluded: true,
          },
        });

        if (!freshOrder) {
          throw new NotFoundException('Pedido não encontrado');
        }

        await this.wallet.creditDeliveryTx(tx, freshOrder);
        await creditPartnerDeliveryTx(tx,orderId);

        await (tx as any).courierProfile.update({
          where: { id: profile.id },
          data: {
            presenceStatus: profile.isOnline ? 'AVAILABLE' : 'OFFLINE',
            availableSince: profile.isOnline ? new Date() : null,
            lastHeartbeatAt: new Date(),
          },
        });
      } else {
        await (tx as any).courierProfile.update({
          where: { id: profile.id },
          data: {
            presenceStatus: 'DELIVERING',
            lastHeartbeatAt: new Date(),
          },
        });
      }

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
    });

    if (!updated) throw new NotFoundException('Entrega não encontrada');
    if(status===OrderStatus.DELIVERED&&updated.referralPartnerId){const partner=await this.prisma.partnerProfile.findUnique({where:{id:updated.referralPartnerId},select:{userId:true}});if(partner){this.realtime.emitToUser(partner.userId,'wallet.updated',{orderId});this.realtime.emitToUser(partner.userId,'partner.profile.updated',{orderId});this.realtime.emitToRole('ADMIN','wallet.updated',{orderId});}}

    this.realtime.emitOrderUpdated(updated);
    if (status === OrderStatus.DELIVERED) {
      await this.wallet.notifyWallet(profile.id);
    }

    return this.withoutDeliverySecrets(updated);
  }
}

