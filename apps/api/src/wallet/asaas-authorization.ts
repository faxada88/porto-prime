import { UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

const refused = () => ({ status: 'REFUSED', refuseReason: 'Operacao nao corresponde a um saque autorizado do Porto Prime.' });
function cents(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const n = Number(value);
  const rounded = Math.round(n * 100);
  return Number.isFinite(n) && n > 0 && Number.isSafeInteger(rounded) && Math.abs(n * 100 - rounded) < 0.000001 ? rounded : null;
}
function matchesKey(destination: unknown, key: string, type: string): boolean {
  if (typeof destination !== 'string' || !destination || !key) return false;
  if (type === 'PHONE') return destination === key || destination === key.replace(/^\+55/, '');
  return destination === key;
}

/** Authorization only: never sends money, releases reserves, or marks withdrawals paid. */
export async function authorizeAsaasWithdrawal(db: any, token: string | undefined, body: any) {
  const a = Buffer.from(token ?? '');
  const b = Buffer.from(process.env.ASAAS_AUTHORIZATION_TOKEN ?? '');
  if (b.length < 32 || a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
  if (process.env.ASAAS_ENVIRONMENT !== 'sandbox' || process.env.ASAAS_PAYOUTS_ENABLED !== 'true') return refused();
  const t = body?.transfer;
  if (body?.type !== 'TRANSFER' || typeof t?.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(t.id) || t.operationType !== 'PIX' || cents(t.value) === null) return refused();
  const known = await db.asaasPayout.findUnique({ where: { transferId: t.id } });
  if (!known) {
    // The provider callback may arrive before POST /transfers has returned.
    // Ask for a retry, never bind an unverified ID supplied by the callback.
    const ref = t.externalReference;
    if (typeof ref === 'string' && ref.startsWith('porto-withdrawal:')) {
      const pending = await db.asaasPayout.findUnique({ where: { withdrawalId: ref.slice('porto-withdrawal:'.length) } });
      if (pending?.state === 'SENDING' && !pending.transferId) throw new ServiceUnavailableException('Aguardando registro da transferencia.');
    }
    return refused();
  }
  return db.$transaction(async (tx: any) => {
    await tx.$queryRawUnsafe('SELECT "id" FROM "Withdrawal" WHERE "id" = $1 FOR UPDATE', known.withdrawalId);
    const p = await tx.asaasPayout.findUnique({ where: { withdrawalId: known.withdrawalId } });
    const w = await tx.withdrawal.findUnique({ where: { id: known.withdrawalId } });
    if (!p || !w || p.environment !== 'sandbox' || p.transferId !== t.id ||
        !['SENDING', 'SENT', 'UNKNOWN'].includes(p.state) || w.status !== 'PROCESSING') return refused();
    if (t.externalReference != null && t.externalReference !== 'porto-withdrawal:' + w.id) return refused();
    if (cents(String(w.amount)) !== cents(t.value)) return refused();
    const destinations = [t.pixAddressKey, t.bankAccount?.pixAddressKey].filter(v => v != null);
    if (!destinations.length || destinations.some(v => !matchesKey(v, w.pixKey, w.pixKeyType))) return refused();
    if (t.pixAddressKeyType != null && t.pixAddressKeyType !== (w.pixKeyType === 'RANDOM' ? 'EVP' : w.pixKeyType)) return refused();
    const reserve = await tx.courierLedgerEntry.findUnique({ where: { idempotencyKey: 'withdrawal:' + w.id + ':reserve' } });
    const reversal = await tx.courierLedgerEntry.findUnique({ where: { idempotencyKey: 'withdrawal:' + w.id + ':reversal' } });
    if (!reserve || reversal || reserve.courierId !== w.courierId || reserve.type !== 'WITHDRAWAL_DEBIT' ||
        cents(String(-Number(reserve.amount))) !== cents(String(w.amount))) return refused();
    return { status: 'APPROVED' };
  });
}
