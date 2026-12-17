import { afterEach, expect, it, vi } from 'vitest';
import { authorizeAsaasWithdrawal } from './asaas-authorization.js';
const token = 'a'.repeat(64);
function fixture() {
  vi.stubEnv('ASAAS_AUTHORIZATION_TOKEN', token);
  vi.stubEnv('ASAAS_ENVIRONMENT', 'sandbox');
  vi.stubEnv('ASAAS_PAYOUTS_ENABLED', 'true');
  const w: any = { id: 'w', courierId: 'c', amount: '1.00', status: 'PROCESSING', pixKey: 'test@example.test', pixKeyType: 'EMAIL' };
  const p: any = { withdrawalId: 'w', transferId: 't', environment: 'sandbox', state: 'SENT' };
  const reserve: any = { courierId: 'c', type: 'WITHDRAWAL_DEBIT', amount: '-1.00' };
  const state: any = { reversal: null, known: true };
  const db: any = {
    $queryRawUnsafe: vi.fn(),
    asaasPayout: { findUnique: vi.fn(async ({where}: any) => where.transferId ? (state.known ? p : null) : p) },
    withdrawal: { findUnique: vi.fn(async () => w) },
    courierLedgerEntry: { findUnique: vi.fn(async ({where}: any) => where.idempotencyKey.endsWith(':reserve') ? reserve : state.reversal) },
  };
  db.$transaction = vi.fn(async (fn: any) => fn(db));
  const body: any = { type: 'TRANSFER', transfer: { id: 't', value: 1, operationType: 'PIX', bankAccount: { pixAddressKey: w.pixKey } } };
  return { db, w, p, reserve, state, body, run: () => authorizeAsaasWithdrawal(db, token, body) };
}
afterEach(() => vi.unstubAllEnvs());
it('approves a reserved matching payout, including repeated callbacks without writes', async () => {
  const f = fixture(); expect(await f.run()).toEqual({status:'APPROVED'}); expect(await f.run()).toEqual({status:'APPROVED'});
  expect(f.w.status).toBe('PROCESSING'); expect(f.reserve.amount).toBe('-1.00');
});
it('rejects invalid credentials before querying the database', async () => {
  const f=fixture(); await expect(authorizeAsaasWithdrawal(f.db,'wrong',f.body)).rejects.toThrow(); expect(f.db.asaasPayout.findUnique).not.toHaveBeenCalled();
});
it.each(['production',''])('rejects environment %s', async env => { const f=fixture(); vi.stubEnv('ASAAS_ENVIRONMENT',env); expect((await f.run()).status).toBe('REFUSED'); });
it('refuses when payouts disabled', async()=>{const f=fixture();vi.stubEnv('ASAAS_PAYOUTS_ENABLED','false');expect((await f.run()).status).toBe('REFUSED');});
it.each(['BILL','PIX_REFUND','PAYMENT_SPLIT'])('refuses unrelated operation %s',async type=>{const f=fixture();f.body.type=type;expect((await f.run()).status).toBe('REFUSED');});
it('refuses unknown provider ID',async()=>{const f=fixture();f.state.known=false;expect((await f.run()).status).toBe('REFUSED');});
it('retries callback before provider response without binding its ID',async()=>{const f=fixture();f.state.known=false;f.p.state='SENDING';f.p.transferId=null;f.body.transfer.externalReference='porto-withdrawal:w';await expect(f.run()).rejects.toThrow('Aguardando');expect(f.p.transferId).toBeNull();});
it.each([0,-1,2,1.001,null,'','NaN'])('refuses invalid/different amount %s',async value=>{const f=fixture();f.body.transfer.value=value;expect((await f.run()).status).toBe('REFUSED');});
it.each(['DONE','FAILED','CANCELLED','QUEUED'])('refuses payout state %s',async state=>{const f=fixture();f.p.state=state;expect((await f.run()).status).toBe('REFUSED');});
it('refuses reversed reservation',async()=>{const f=fixture();f.state.reversal={amount:1};expect((await f.run()).status).toBe('REFUSED');});
it('refuses reserve of another courier or amount',async()=>{const f=fixture();f.reserve.courierId='other';expect((await f.run()).status).toBe('REFUSED');f.reserve.courierId='c';f.reserve.amount=-2;expect((await f.run()).status).toBe('REFUSED');});
it('refuses missing/mismatched destination and conflicting keys',async()=>{const f=fixture();f.body.transfer.bankAccount={};expect((await f.run()).status).toBe('REFUSED');f.body.transfer.bankAccount.pixAddressKey='other';expect((await f.run()).status).toBe('REFUSED');f.body.transfer.pixAddressKey=f.w.pixKey;expect((await f.run()).status).toBe('REFUSED');});
it('accepts normalized phone but rejects another phone',async()=>{const f=fixture();f.w.pixKeyType='PHONE';f.w.pixKey='+5573999999999';f.body.transfer.bankAccount.pixAddressKey='73999999999';expect((await f.run()).status).toBe('APPROVED');f.body.transfer.bankAccount.pixAddressKey='73988888888';expect((await f.run()).status).toBe('REFUSED');});
it('refuses incorrect reference, type and withdrawal status',async()=>{const f=fixture();f.body.transfer.externalReference='porto-withdrawal:other';expect((await f.run()).status).toBe('REFUSED');delete f.body.transfer.externalReference;f.body.transfer.pixAddressKeyType='CPF';expect((await f.run()).status).toBe('REFUSED');delete f.body.transfer.pixAddressKeyType;f.w.status='REJECTED';expect((await f.run()).status).toBe('REFUSED');});
