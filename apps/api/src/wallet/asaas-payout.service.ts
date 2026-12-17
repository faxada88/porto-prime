import { authorizeAsaasWithdrawal } from './asaas-authorization.js';
import { BadRequestException, ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { AuthService } from '../auth/auth.service.js';

class AsaasRequestRejected extends Error {}

@Injectable()
export class AsaasPayoutService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(AsaasPayoutService.name);
  constructor(private readonly prisma: PrismaService, private readonly realtime: RealtimeGateway, private readonly auth: AuthService) {}
  private get db(): any { return this.prisma; }
  enabled() { return process.env.ASAAS_PAYOUTS_ENABLED === 'true'; }
  assertConfigured() {
    if (process.env.ASAAS_ENVIRONMENT !== 'sandbox' || !process.env.ASAAS_API_KEY?.trim()) {
      throw new BadRequestException('Saques Asaas exigem chave e ambiente sandbox configurados.');
    }
  }
  onModuleInit() {
    if (!this.enabled()) return;
    this.assertConfigured();
    const run = () => { void this.tick().catch(() => this.logger.warn('Asaas reconciliation cycle failed; retrying automatically.')); };
    run();
    this.timer = setInterval(run, 5000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  private async api(path: string, body?: unknown) {
    this.assertConfigured();
    const response = await fetch('https://api-sandbox.asaas.com/v3' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { access_token: process.env.ASAAS_API_KEY!.trim(), 'Content-Type': 'application/json', 'User-Agent': 'PortoPrime-SandboxPayouts/1.0' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(path === '/transfers' && body !== undefined ? 60000 : 15000),
      redirect: 'error',
    });
    // ASAAS_DIAGNOSTIC_V2
    const rawResponse = await response.text();
    let data: any = null;
    try {
      data = rawResponse ? JSON.parse(rawResponse) : null;
    } catch {
      data = null;
    }
    if (!response.ok) {
      // Do not log provider bodies, keys, or credentials. Never retry POST blindly.
      if (body !== undefined && [400, 401, 403, 422].includes(response.status) &&
          Array.isArray(data?.errors) && data.errors.length > 0) {
        const codes = data.errors.map((e: any) => typeof e?.code === 'string' &&
          /^[A-Za-z0-9_-]{1,80}$/.test(e.code) ? e.code : 'provider_error').slice(0, 3);
        throw new AsaasRequestRejected('ASAAS_HTTP_' + response.status + ' [' + codes.join(', ') + ']');
      }
      throw new Error('ASAAS_HTTP_' + response.status);
    }
    if (data == null) throw new Error('ASAAS_INVALID_RESPONSE');
    return data;
  }
  async tick() {
    if (this.running || !this.enabled()) return;
    this.running = true;
    try {
      // Verify existing transfers first; never resend an uncertain Pix.
      const pending = await this.db.asaasPayout.findMany({
        where: { state: { in: ['SENT', 'UNKNOWN', 'SENDING'] },
          transferId: { not: null }, updatedAt: { lt: new Date(Date.now() - 10000) } },
        orderBy: [{ updatedAt: 'asc' }, { withdrawalId: 'asc' }], take: 10,
      });
      for (const payout of pending) {
        try { await this.reconcile(payout.transferId); }
        catch {
          this.logger.warn('Asaas transfer reconciliation failed; reservation retained.');
          // Rotate failures so one unavailable transfer cannot starve the queue.
          await this.db.asaasPayout.updateMany({
            where: { withdrawalId: payout.withdrawalId,
              state: { in: ['SENT', 'UNKNOWN', 'SENDING'] } },
            data: { updatedAt: new Date() },
          });
        }
      }
      // Recover requests whose provider ID was never saved, without another POST.
      const unconfirmed = await this.db.asaasPayout.findMany({
        where: { environment: 'sandbox', state: { in: ['UNKNOWN', 'SENDING'] },
          transferId: null, updatedAt: { lt: new Date(Date.now() - 120000) } },
        orderBy: [{ updatedAt: 'asc' }, { withdrawalId: 'asc' }], take: 3,
      });
      for (const payout of unconfirmed) {
        try { await this.recoverUnconfirmed(payout.withdrawalId); }
        catch { this.logger.warn('Asaas unconfirmed request could not be reconciled; funds retained.'); }
        finally {
          await this.db.asaasPayout.updateMany({
            where: { withdrawalId: payout.withdrawalId, transferId: null,
              state: { in: ['UNKNOWN', 'SENDING'] } },
            data: { updatedAt: new Date() },
          });
        }
      }
      const queued = await this.db.asaasPayout.findMany({ where: { state: 'QUEUED', providerStatus: 'ADMIN_APPROVED', transferId: null }, orderBy: { createdAt: 'asc' }, take: 5 });
      for (const payout of queued) {
        try { await this.send(payout.withdrawalId); }
        catch { this.logger.warn('Asaas queued request failed; retry on next cycle.'); }
      }
    } finally { this.running = false; }
  }
  async recoverUnconfirmed(id: string) {
    const snapshot = await this.db.asaasPayout.findUnique({ where: { withdrawalId: id } });
    if (!snapshot || snapshot.environment !== 'sandbox' || snapshot.transferId ||
        !['UNKNOWN', 'SENDING'].includes(snapshot.state)) return;
    if (Date.now() - new Date(snapshot.updatedAt).getTime() < 120000) return;
    let offset = 0;
    let complete = false;
    const matches = new Map<string, any>();
    for (let page = 0; page < 20; page++) {
      const result = await this.api('/transfers?limit=100&offset=' + offset);
      if (!Array.isArray(result?.data) || typeof result.hasMore !== 'boolean') {
        throw new ConflictException('Consulta Asaas incompleta. Saldo preservado.');
      }
      for (const transfer of result.data) {
        if (transfer.externalReference === 'porto-withdrawal:' + id ||
            transfer.description === 'Saque Porto Prime ' + id) {
          if (!transfer.id) throw new ConflictException('Transferencia sem identificador.');
          matches.set(transfer.id, transfer);
        }
      }
      if (!result.hasMore) { complete = true; break; }
      if (!result.data.length) throw new ConflictException('Paginacao Asaas incompleta.');
      offset += result.data.length;
    }
    if (!complete || matches.size > 1) throw new ConflictException('Conciliacao inconclusiva. Saldo preservado.');
    if (matches.size === 1) {
      const transfer = [...matches.values()][0];
      // Read canonical provider data and preserve all existing identity/value checks.
      const canonical = await this.api('/transfers/' + encodeURIComponent(transfer.id));
      await this.apply(canonical, id);
      return;
    }
    // Only a documented HTTP 409 rejection plus a complete absence check can
    // close this legacy stuck state. Timeouts and 5xx never imply failure.
    if (snapshot.providerStatus || !String(snapshot.lastError ?? '').includes('(ASAAS_HTTP_409)')) return;
    const courierId = await this.db.$transaction(async (tx: any) => {
      await tx.$queryRawUnsafe('SELECT "id" FROM "Withdrawal" WHERE "id" = $1 FOR UPDATE', id);
      const current = await tx.asaasPayout.findUnique({ where: { withdrawalId: id } });
      if (!current || current.state !== snapshot.state || current.transferId ||
          current.environment !== 'sandbox' || current.providerStatus || current.lastError !== snapshot.lastError ||
          new Date(current.updatedAt).getTime() !== new Date(snapshot.updatedAt).getTime()) return null;
      const withdrawal = await tx.withdrawal.findUniqueOrThrow({ where: { id } });
      if (withdrawal.status !== 'PROCESSING') return null;
      const reservation = await tx.courierLedgerEntry.findUnique({
        where: { idempotencyKey: 'withdrawal:' + id + ':reserve' },
      });
      const reversed = await tx.courierLedgerEntry.findUnique({
        where: { idempotencyKey: 'withdrawal:' + id + ':reversal' },
      });
      if (!reservation || reservation.courierId !== withdrawal.courierId ||
          reservation.type !== 'WITHDRAWAL_DEBIT' || !(Number(withdrawal.amount) > 0) ||
          Number(reservation.amount) !== -Number(withdrawal.amount) || reversed) {
        throw new ConflictException('Reserva divergente. Conciliacao manual necessaria.');
      }
      await tx.courierLedgerEntry.create({ data: {
        courierId: withdrawal.courierId, type: 'REVERSAL', amount: withdrawal.amount,
        description: 'Saldo devolvido: saque recusado por repeticao recente',
        idempotencyKey: 'withdrawal:' + id + ':reversal',
        metadata: { withdrawalId: id, provider: 'ASAAS', reason: 'HTTP_409_RECONCILED',
          reconciledAt: new Date().toISOString() },
      } });
      await tx.withdrawal.update({ where: { id }, data: { status: 'REJECTED', processedAt: new Date() } });
      await tx.asaasPayout.update({ where: { withdrawalId: id }, data: {
        state: 'FAILED', providerStatus: 'REQUEST_REJECTED',
        lastError: 'ASAAS_HTTP_409: tentativa recusada por repeticao recente. Nenhuma transferencia vinculada encontrada; saldo devolvido. Aguarde o intervalo antes de solicitar novamente.',
      } });
      return withdrawal.courierId;
    });
    if (courierId) {
      await this.notify(courierId);
      this.logger.log('Saque com HTTP 409 conciliado: solicitacao encerrada e saldo devolvido.');
    }
  }
  async send(id: string) {
    const claimed = await this.db.asaasPayout.updateMany({ where: { withdrawalId: id, state: 'QUEUED', providerStatus: 'ADMIN_APPROVED', transferId: null }, data: { state: 'SENDING' } });
    if (claimed.count !== 1) return;
    try {
      const w = await this.db.withdrawal.findUniqueOrThrow({ where: { id } });
      const key = w.pixKeyType === 'PHONE' ? w.pixKey.replace(/^\+55/, '') : w.pixKey;
      const transfer = await this.api('/transfers', {
        value: Number(w.amount), operationType: 'PIX', pixAddressKey: key,
        pixAddressKeyType: w.pixKeyType === 'RANDOM' ? 'EVP' : w.pixKeyType,
        externalReference: 'porto-withdrawal:' + id,
        description: 'Saque Porto Prime ' + id,
      });
      if (!transfer?.id) throw new Error('ASAAS_NO_TRANSFER_ID');
      await this.db.asaasPayout.updateMany({ where: { withdrawalId: id, state: 'SENDING' }, data: { transferId: transfer.id } });
      await this.apply(transfer, id);
    } catch (error) {
      if (error instanceof AsaasRequestRejected) { await this.rejectRequest(id, error.message); return; }
      // Includes uncertain requests: keep funds reserved until an operator verifies
      // absence of a transfer. HTTP/network errors alone do not prove no Pix was sent.
      const failureCode =
        error instanceof Error &&
        /^ASAAS_(HTTP_[0-9]{3}|INVALID_RESPONSE|NO_TRANSFER_ID)$/.test(error.message)
          ? error.message
          : error instanceof Error &&
              ['TimeoutError', 'AbortError'].includes(error.name)
            ? 'TIMEOUT'
            : error instanceof TypeError
              ? 'NETWORK_ERROR'
              : 'LOCAL_OR_UNKNOWN_ERROR';

      await this.db.asaasPayout.updateMany({
        where: { withdrawalId: id, state: 'SENDING' },
        data: {
          state: 'UNKNOWN',
          lastError:
            'Envio sem confirmacao (' + failureCode +
            '). Conciliar antes de qualquer nova tentativa.',
        },
      });
      const pendingWithdrawal = await this.db.withdrawal.findUnique({ where: { id }, select: { courierId: true } });
      if (pendingWithdrawal?.courierId) await this.notify(pendingWithdrawal.courierId);
    }
  }
  private async rejectRequest(id: string, reason: string) {
    const courierId = await this.db.$transaction(async (tx: any) => {
      await tx.$queryRawUnsafe('SELECT "id" FROM "Withdrawal" WHERE "id" = $1 FOR UPDATE', id);
      const p = await tx.asaasPayout.findUnique({ where: { withdrawalId: id } });
      if (!p || p.state !== 'SENDING' || p.transferId) return null;
      const w = await tx.withdrawal.findUniqueOrThrow({ where: { id } });
      await tx.asaasPayout.update({ where: { withdrawalId: id }, data: { state: 'FAILED', providerStatus: 'REQUEST_REJECTED', lastError: 'Solicitacao recusada pelo Asaas (' + reason + ').' } });
      await tx.withdrawal.update({ where: { id }, data: { status: 'REJECTED', processedAt: new Date() } });
      await tx.courierLedgerEntry.upsert({ where: { idempotencyKey: `withdrawal:${id}:reversal` }, update: {}, create: {
        courierId: w.courierId, type: 'REVERSAL', amount: w.amount, description: 'Estorno de saque Pix recusado', idempotencyKey: `withdrawal:${id}:reversal`, metadata: { withdrawalId: id, provider: 'ASAAS' },
      } });
      return w.courierId;
    });
    if (courierId) await this.notify(courierId);
  }
  private async notify(courierId: string) {
    const c = await this.db.courierProfile.findUnique({ where: { id: courierId }, select: { userId: true } });
    if (c) this.realtime.emitToUser(c.userId, 'wallet.updated', { at: new Date().toISOString() });
    this.realtime.emitToRole('ADMIN', 'wallet.updated', { courierId, at: new Date().toISOString() });
  }
  async apply(t: any, expectedId?: string) {
    const reference = String(t.externalReference ?? '');
    const id = expectedId ?? (reference.startsWith('porto-withdrawal:') ? reference.slice('porto-withdrawal:'.length) : '');
    if (!id || !t.id || reference !== 'porto-withdrawal:' + id) throw new ConflictException('Referencia Asaas nao corresponde ao saque.');
    const result = await this.db.$transaction(async (tx: any) => {
      await tx.$queryRawUnsafe('SELECT "id" FROM "Withdrawal" WHERE "id" = $1 FOR UPDATE', id);
      const w = await tx.withdrawal.findUnique({ where: { id } });
      const p = await tx.asaasPayout.findUnique({ where: { withdrawalId: id } });
      if (!w || !p || p.environment !== 'sandbox') throw new ConflictException('Saque Asaas nao encontrado.');
      if (p.transferId && p.transferId !== t.id) throw new ConflictException('Transferencia divergente.');
      const key = w.pixKeyType === 'PHONE' ? w.pixKey.replace(/^\+55/, '') : w.pixKey;
      const destination = t.bankAccount?.pixAddressKey ?? t.pixAddressKey;
      if (Number(t.value) !== Number(w.amount) || t.operationType !== 'PIX' || (destination != null && String(destination) !== key && String(destination) !== w.pixKey)) {
        throw new ConflictException('Valor ou destino Asaas divergente.');
      }
      if (['DONE', 'FAILED', 'CANCELLED'].includes(p.state)) return w;
      const state = String(t.status);
      const paid = state === 'DONE';
      const failed = state === 'FAILED' || state === 'CANCELLED';
      const receipt = typeof t.transactionReceiptUrl === 'string' && t.transactionReceiptUrl.startsWith('https://') ? t.transactionReceiptUrl : undefined;
      await tx.asaasPayout.update({ where: { withdrawalId: id }, data: { transferId: t.id, state: paid || failed ? state : 'SENT', providerStatus: state, lastError: failed ? 'Transferencia nao concluida pelo Asaas.' : state === 'BLOCKED' ? 'Transferencia bloqueada pelo Asaas. Verifique a autorizacao no painel do provedor.' : null } });
      const row = await tx.withdrawal.update({ where: { id }, data: { status: paid ? 'PAID' : failed ? 'REJECTED' : 'PROCESSING', processedAt: paid || failed ? new Date() : null, ...(paid && receipt ? { receiptUrl: receipt } : {}) } });
      if (failed) await tx.courierLedgerEntry.upsert({ where: { idempotencyKey: `withdrawal:${id}:reversal` }, update: {}, create: {
        courierId: w.courierId, type: 'REVERSAL', amount: w.amount, description: 'Estorno de saque Pix nao concluido', idempotencyKey: `withdrawal:${id}:reversal`, metadata: { withdrawalId: id, provider: 'ASAAS', transferId: t.id },
      } });
      return row;
    });
    await this.notify(result.courierId);
    return result;
  }
  async reconcile(transferId: string) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(transferId)) throw new BadRequestException('ID invalido');
    const transfer = await this.api('/transfers/' + encodeURIComponent(transferId));
    return this.apply(transfer);
  }
  async webhook(token: string | undefined, body: any) {
    const expected = process.env.ASAAS_WEBHOOK_TOKEN ?? '';
    const a = Buffer.from(token ?? ''), b = Buffer.from(expected);
    if (b.length < 32 || a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
    if (!String(body?.event ?? '').startsWith('TRANSFER_')) return { received: true };
    const transferId = String(body?.transfer?.id ?? '');
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(transferId)) throw new BadRequestException('ID invalido');
    // Query authenticated provider API rather than trusting event order or values.
    const transfer = await this.api('/transfers/' + encodeURIComponent(transferId));
    if (!String(transfer?.externalReference ?? '').startsWith('porto-withdrawal:')) return { received: true };
    await this.apply(transfer);
    return { received: true };
  }
  // porto-asaas-authorization-v1
  async authorize(token: string | undefined, body: unknown) {
    return authorizeAsaasWithdrawal(this.db, token, body);
  }
  async adminReconcile(transferId: string, authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== 'ADMIN') throw new UnauthorizedException();
    return this.reconcile(transferId);
  }
  async diagnostics(authorization?: string) {
    const user = await this.auth.authenticate(authorization);
    if (user.role !== 'ADMIN') throw new UnauthorizedException();
    return { enabled: this.enabled(), environment: 'sandbox', pending: await this.db.asaasPayout.findMany({ where: { state: { notIn: ['DONE', 'FAILED', 'CANCELLED'] } }, orderBy: { createdAt: 'asc' }, take: 500 }) };
  }
}
