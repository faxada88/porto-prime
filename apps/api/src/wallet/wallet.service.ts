import { AsaasPayoutService } from './asaas-payout.service.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { normalizePix } from './pix-key.js';
import { randomUUID } from 'node:crypto';
import { AuthService } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly realtime: RealtimeGateway,
    private readonly payouts?: AsaasPayoutService,
  ) {}

  private async courierForUser(userId: string) {
    const courier = await this.prisma.courierProfile.findUnique({
      where: { userId },
      include: { user: true },
    });
    if (!courier) throw new NotFoundException('Perfil de motoboy não encontrado');
    return courier;
  }

  private async authenticatedCourier(authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== 'COURIER') {
      throw new ForbiddenException('Acesso exclusivo de motoboy');
    }
    return this.courierForUser(user.id);
  }

  private async availableBalance(courierId: string, tx?: any) {
    const client = tx ?? this.prisma;
    const aggregate = await client.courierLedgerEntry.aggregate({
      where: {
        courierId,
        availableAt: { lte: new Date() },
      },
      _sum: { amount: true },
    });
    return Number(aggregate._sum.amount ?? 0);
  }

  async creditDeliveryTx(
    tx: any,
    order: {
      id: string;
      courierId: string | null;
      deliveryFee: unknown;
      courierDemandBonus?: unknown;
      demandSurchargeIncluded?: boolean;
    },
  ) {
    if (!order.courierId) {
      throw new BadRequestException('Pedido sem motoboy responsável');
    }

    const cfg = await tx.deliveryPricingConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {},
      select: { platformCommissionPercent: true },
    });

    const gross = Number(order.deliveryFee);
    const bonus = Math.max(0, Number(order.courierDemandBonus ?? 0));
    const baseGross = order.demandSurchargeIncluded ? Math.max(0, gross - bonus) : gross;
    const commissionPercent = Number(cfg.platformCommissionPercent ?? 0);
    const net = Math.max(
      0,
      baseGross * (1 - commissionPercent / 100),
    );
    // The surcharge is already in the delivery fee for new orders.
    // Preserve legacy distributor-funded bonuses and transfer 100% of the extra.
    const credited = (Math.round(Number(net.toFixed(2)) * 100) + Math.round(bonus * 100)) / 100;
    const idempotencyKey = `delivery:${order.id}:credit`;

    const existing = await tx.courierLedgerEntry.findUnique({
      where: { idempotencyKey },
    });
    if (existing) return existing;

    const entry = await tx.courierLedgerEntry.upsert({
      where: { idempotencyKey },
      create: {
        courierId: order.courierId,
        orderId: order.id,
        type: 'DELIVERY_CREDIT',
        amount: credited,
        description: `Entrega #${order.id.slice(-8).toUpperCase()}${bonus > 0 ? " · Bônus alta demanda" : ""}`,
        idempotencyKey,
        metadata: {
          deliveryFeeGross: Number(gross.toFixed(2)),
          platformCommissionPercent: commissionPercent,
          courierCredit: credited,
          demandBonus: bonus,
          baseCourierCredit: Number(net.toFixed(2)),
          demandSurchargeIncluded: order.demandSurchargeIncluded ?? false,
        },
      },
      update: {},
    });

    const existingEvent = await tx.dispatchEvent.findFirst({
      where: {
        orderId: order.id,
        courierId: order.courierId,
        type: 'WALLET_CREDITED',
      },
      select: { id: true },
    });

    if (!existingEvent) {
      await tx.dispatchEvent.create({
        data: {
          orderId: order.id,
          courierId: order.courierId,
          type: 'WALLET_CREDITED',
          payload: {
            deliveryFee: Number(gross.toFixed(2)),
            credited,
            demandBonus: bonus,
            idempotencyKey,
          },
        },
      });
    }

    return entry;
  }

  async notifyWallet(courierId: string) {
    const courier = await this.prisma.courierProfile.findUnique({
      where: { id: courierId },
      select: { userId: true },
    });
    if (!courier) return;
    this.realtime.emitToUser(courier.userId, 'wallet.updated', {
      at: new Date().toISOString(),
    });
    this.realtime.emitToRole('ADMIN', 'wallet.updated', {
      courierId,
      at: new Date().toISOString(),
    });
  }

  async summary(authorization?: string) {
    const courier = await this.authenticatedCourier(authorization);
    const now = new Date();
    const startToday = new Date(now);
    startToday.setHours(0, 0, 0, 0);
    const weekStart = new Date(startToday);
    weekStart.setDate(
      weekStart.getDate() - ((weekStart.getDay() + 6) % 7),
    );

    const [
      available,
      pendingWithdrawals,
      todayCredits,
      weekCredits,
      todayDeliveries,
      weekDeliveries,
      latest,
    ] = await Promise.all([
      this.availableBalance(courier.id),
      this.prisma.withdrawal.aggregate({
        where: {
          courierId: courier.id,
          status: { in: ['PENDING', 'PROCESSING'] },
        },
        _sum: { amount: true },
      }),
      this.prisma.courierLedgerEntry.aggregate({
        where: {
          courierId: courier.id,
          OR: [{ type: 'DELIVERY_CREDIT' }, { type: 'ADJUSTMENT_CREDIT', metadata: { path: ['kind'], equals: 'ORDER_CANCELLATION' } }],
          createdAt: { gte: startToday },
        },
        _sum: { amount: true },
      }),
      this.prisma.courierLedgerEntry.aggregate({
        where: {
          courierId: courier.id,
          OR: [{ type: 'DELIVERY_CREDIT' }, { type: 'ADJUSTMENT_CREDIT', metadata: { path: ['kind'], equals: 'ORDER_CANCELLATION' } }],
          createdAt: { gte: weekStart },
        },
        _sum: { amount: true },
      }),
      this.prisma.order.count({
        where: {
          courierId: courier.id,
          status: 'DELIVERED',
          deliveredAt: { gte: startToday },
        },
      }),
      this.prisma.order.count({
        where: {
          courierId: courier.id,
          status: 'DELIVERED',
          deliveredAt: { gte: weekStart },
        },
      }),
      this.prisma.courierLedgerEntry.findMany({
        where: { courierId: courier.id },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    const pending = Number(pendingWithdrawals._sum.amount ?? 0);
    return {
      pixKey: courier.pixKey || (courier.onboardingData as any)?.pixKey || null,
      pixKeyType: courier.pixKeyType || (courier.onboardingData as any)?.pixKeyType || null,
      availableBalance: Number(available.toFixed(2)),
      totalBalance: Number((available + pending).toFixed(2)),
      pendingWithdrawals: Number(pending.toFixed(2)),
      earningsToday: Number(
        Number(todayCredits._sum.amount ?? 0).toFixed(2),
      ),
      earningsWeek: Number(
        Number(weekCredits._sum.amount ?? 0).toFixed(2),
      ),
      deliveriesToday: todayDeliveries,
      deliveriesWeek: weekDeliveries,
      recentEntries: latest,
    };
  }

  async ledger(authorization?: string, take = 100) {
    const courier = await this.authenticatedCourier(authorization);
    return this.prisma.courierLedgerEntry.findMany({
      where: { courierId: courier.id },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(take, 1), 200),
    });
  }

  async withdrawals(authorization?: string) {
    const courier = await this.authenticatedCourier(authorization);
    const records=await this.prisma.withdrawal.findMany({
      where: { courierId: courier.id },
      include: {
        asaasPayout: {
          select: {
            transferId: true,
            state: true,
            providerStatus: true,
            lastError: true,
            environment: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { requestedAt: 'desc' },
    });
    if(!records.length)return records;
    const audit=await this.prisma.financialAudit.findMany({
     where:{withdrawalId:{in:records.map(w=>w.id)},action:{in:['PROCESSING','PAID','REJECTED']}},
     orderBy:{createdAt:'desc'},select:{withdrawalId:true,reason:true}
    });
    const notices=new Map<string,string>();
    for(const item of audit){
     if(!item.withdrawalId||notices.has(item.withdrawalId))continue;
     const marker='[PORTO_PRIME_WITHDRAWAL_NOTE_V1]';
     const index=item.reason.indexOf(marker);
     if(index>=0){const message=item.reason.slice(index+marker.length).trim();if(message)notices.set(item.withdrawalId,message);}
    }
    return records.map(item=>({...item,courierMessage:notices.get(item.id)??null}));
  }

  async requestWithdrawal(
    amountRaw: number,
    authorization?: string,
    pixInput?: { key?: unknown; type?: unknown; requestId?: unknown },
  ) {
    const courier = await this.authenticatedCourier(authorization);
    const amount = Number(amountRaw);
    const automatic = this.payouts?.enabled() ?? false;
    if (automatic) this.payouts!.assertConfigured();
    const requestId = String(pixInput?.requestId ?? '');
    if (automatic && !/^[a-zA-Z0-9_-]{16,100}$/.test(requestId)) {
      throw new BadRequestException('Atualize o aplicativo para solicitar saque Pix.');
    }
    if (automatic && (amount < 0.01 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001)) {
      throw new BadRequestException('Informe o valor em reais e centavos.');
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Valor de saque inválido');
    }
    const onboarding = courier.onboardingData as Record<string, unknown> | null;
    const savedKey = courier.pixKey?.trim();
    const supplied = String(pixInput?.key ?? '').trim();
    const pix = normalizePix(supplied || savedKey || onboarding?.pixKey, supplied ? pixInput?.type : savedKey ? courier.pixKeyType : onboarding?.pixKeyType);
    if (!pix) throw new BadRequestException('Cadastre uma chave PIX antes de solicitar saque');
    if (pix.key !== courier.pixKey || pix.type !== courier.pixKeyType) {
      await this.prisma.courierProfile.update({
        where: { id: courier.id }, data: { pixKey: pix.key, pixKeyType: pix.type },
      });
    }
    const pixKey = pix.key;
    const pixKeyType = pix.type;
    const withdrawalId = randomUUID();

    const withdrawal = await this.prisma.$transaction(async (tx) => {
      await (tx as any).$queryRawUnsafe(
        'SELECT "id" FROM "CourierProfile" WHERE "id" = $1 FOR UPDATE',
        courier.id,
      );

      if (automatic) {
        const previous = await (tx as any).asaasPayout.findUnique({ where: { requestKey: courier.id + ':' + requestId }, include: { withdrawal: true } });
        if (previous) {
          if (Number(previous.withdrawal.amount) !== amount || previous.withdrawal.pixKey !== pixKey || previous.withdrawal.pixKeyType !== pixKeyType) throw new ConflictException('Solicitacao ja utilizada com outros dados. Feche e abra o saque novamente.');
          return previous.withdrawal;
        }
        const pending = await (tx as any).asaasPayout.findFirst({ where: { withdrawal: { courierId: courier.id }, state: { notIn: ['DONE', 'FAILED', 'CANCELLED'] } } });
        if (pending) throw new ConflictException('Voce ja tem um Pix em processamento. Aguarde a confirmacao na carteira.');
        // Asaas rejects equal amount/destination within 15 minutes. Check before
        // reserving money; the extra minute covers dispatch and clock differences.
        const recent = await (tx as any).asaasPayout.findFirst({
          where: { environment: 'sandbox', createdAt: { gt: new Date(Date.now() - 16 * 60000) },
            withdrawal: { amount, pixKey: { in: pixKeyType === 'PHONE'
              ? [pixKey, pixKey.replace(/^\+55/, '')] : [pixKey] } },
            OR: [{ transferId: { not: null } }, { lastError: { contains: 'ASAAS_HTTP_409' } }] },
          orderBy: { createdAt: 'desc' }, select: { createdAt: true },
        });
        if (recent) {
          const minutes = Math.max(1, Math.ceil((new Date(recent.createdAt).getTime() + 16 * 60000 - Date.now()) / 60000));
          throw new ConflictException('Ja houve uma tentativa recente com este valor e chave Pix. Aguarde ' + minutes + ' minuto(s). Nenhum novo valor foi reservado.');
        }

      }
      const available = await this.availableBalance(courier.id, tx);
      if (amount > available + 0.0001) {
        throw new BadRequestException('Saldo disponível insuficiente');
      }

      const row = await tx.withdrawal.create({
        data: {
          id: withdrawalId,
          courierId: courier.id,
          amount: Number(amount.toFixed(2)),
          status: 'PENDING',
          pixKeyType,
          pixKey,
        },
      });

      await tx.courierLedgerEntry.create({
        data: {
          courierId: courier.id,
          type: 'WITHDRAWAL_DEBIT',
          amount: -Number(amount.toFixed(2)),
          description: 'Reserva para saque solicitado',
          idempotencyKey: `withdrawal:${withdrawalId}:reserve`,
          metadata: {
            withdrawalId,
            status: 'PENDING',
          },
        },
      });

      if (automatic) await (tx as any).asaasPayout.create({ data: { withdrawalId, requestKey: courier.id + ':' + requestId } });

      // Eventos de saque não têm pedido; a auditoria financeira permanece
      // no ledger e na própria entidade Withdrawal.
      return row;
    });

    await this.notifyWallet(courier.id);
    return withdrawal;
  }

  async adminWithdrawals(authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Acesso exclusivo de administrador');
    }

    return this.prisma.withdrawal.findMany({
      include: {
        courier: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
      },
      orderBy: { requestedAt: 'desc' },
      take: 500,
    });
  }

  async updateWithdrawalStatus(
    id: string,
    status: string,
    authorization?: string,
  ) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Acesso exclusivo de administrador');
    }

    if (!['PROCESSING', 'PAID', 'REJECTED'].includes(status)) {
      throw new BadRequestException('Status de saque inválido');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await (tx as any).$queryRawUnsafe('SELECT "id" FROM "Withdrawal" WHERE "id" = $1 FOR UPDATE', id);
      const current = await tx.withdrawal.findUnique({
        where: { id },
      });
      if (!current) throw new NotFoundException('Saque não encontrado');
      if (await (tx as any).asaasPayout.findUnique({ where: { withdrawalId: id } })) throw new ConflictException('Saque integrado ao Asaas: status atualizado pela confirmacao do Pix.');

      if (['PAID', 'REJECTED', 'CANCELED'].includes(current.status)) {
        if (current.status === status) return current;
        throw new ConflictException('Este saque já foi encerrado');
      }

      if (current.status === status) return current;
      if (status === 'PAID' && current.status !== 'PROCESSING') throw new BadRequestException('Coloque o saque em processamento antes de confirmar o pagamento.');

      const row = await tx.withdrawal.update({
        where: { id },
        data: {
          status: status as any,
          processedAt:
            status === 'PAID' || status === 'REJECTED'
              ? new Date()
              : null,
        },
      });

      if (status === 'REJECTED') {
        const key = `withdrawal:${id}:reversal`;
        const existing = await tx.courierLedgerEntry.findUnique({
          where: { idempotencyKey: key },
        });

        if (!existing) {
          await tx.courierLedgerEntry.create({
            data: {
              courierId: current.courierId,
              type: 'REVERSAL',
              amount: current.amount,
              description: 'Estorno de saque rejeitado',
              idempotencyKey: key,
              metadata: {
                withdrawalId: id,
                reason: 'REJECTED',
              },
            },
          });
        }
      }

      return row;
    });

    await this.notifyWallet(updated.courierId);
    return updated;
  }
}
