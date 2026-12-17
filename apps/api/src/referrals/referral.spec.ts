import { beforeEach,afterEach,describe,it,expect,vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
vi.mock('../prisma/prisma.service.js',()=>({PrismaService:class{}}));
vi.mock('../auth/auth.service.js',()=>({AuthService:class{}}));
vi.mock('../realtime/realtime.gateway.js',()=>({RealtimeGateway:class{}}));
import { ReferralService } from './referral.service.js';
import { attachReferral,approveReferral } from './referral.attach.js';
import { campaignInput,referralCode } from './referral.rules.js';
let pg:PGlite,db:any,service:ReferralService,failCredit=false;
const tag=(strings:TemplateStringsArray,values:any[])=>({sql:strings.reduce((s,v,i)=>s+(i?'$'+i:'')+v,''),values});
function adapter(conn:any):any {return {
 $queryRaw:async(strings:TemplateStringsArray,...values:any[])=>{const q=tag(strings,values);return (await conn.query(q.sql,q.values)).rows},
 $executeRaw:async(strings:TemplateStringsArray,...values:any[])=>{const q=tag(strings,values);return (await conn.query(q.sql,q.values)).affectedRows},
 $transaction:(fn:any)=>pg.transaction(tx=>fn(adapter(tx))),
 courierProfile:{findUnique:async({where}:any)=>profile(conn,where),findUniqueOrThrow:async({where}:any)=>{const p=await profile(conn,where);if(!p)throw Error('missing');return p;}},
 courierLedgerEntry:{findUnique:async({where}:any)=>(await conn.query('SELECT * FROM "CourierLedgerEntry" WHERE "idempotencyKey"=$1',[where.idempotencyKey])).rows[0],
 create:async({data:d}:any)=>{if(failCredit&&d.metadata.side==='invitee')throw Error('simulated second credit failure');return (await conn.query('INSERT INTO "CourierLedgerEntry" ("courierId",type,amount,description,"idempotencyKey",metadata) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',[d.courierId,d.type,d.amount,d.description,d.idempotencyKey,JSON.stringify(d.metadata)])).rows[0];}}
 };}
async function profile(conn:any,where:any){const col=where.id?'id':'userId';const p=(await conn.query(`SELECT * FROM "CourierProfile" WHERE "${col}"=$1`,[where.id??where.userId])).rows[0];if(!p)return null;p.user=(await conn.query('SELECT * FROM "User" WHERE id=$1',[p.userId])).rows[0];return p;}
async function sql(s:string,args:any[]=[]){return (await pg.query(s,args)).rows as any[];}
async function attach(){await db.$transaction((tx:any)=>attachReferral(tx,'ub','PP123456ABCDEF'));return (await sql('SELECT * FROM "CourierReferral"'))[0];}
async function active(){const r=await attach();await db.$transaction((tx:any)=>approveReferral(tx,'b'));await sql(`UPDATE "CourierProfile" SET "approvalStatus"='APPROVED' WHERE id='b'`);await sql(`UPDATE "User" SET status='ACTIVE' WHERE id='ub'`);return (await sql('SELECT * FROM "CourierReferral" WHERE id=$1',[r.id]))[0];}
async function deliveries(n:number){for(let i=0;i<n;i++){await sql(`INSERT INTO "Order" (id,"courierId","customerId",status,"paymentStatus","deliveredAt") VALUES ($1,'b','customer','DELIVERED','PAID',now())`,['o'+i]);await sql(`INSERT INTO "CourierLedgerEntry" ("courierId","orderId",type,amount,"idempotencyKey") VALUES ('b',$1,'DELIVERY_CREDIT',5.5,$2)`,['o'+i,'delivery:'+i]);}}
async function bonuses(){return sql(`SELECT * FROM "CourierLedgerEntry" WHERE type='BONUS_CREDIT' ORDER BY "courierId"`);}
beforeEach(async()=>{
 failCredit=false;pg=new PGlite();await pg.exec(`CREATE TABLE "User" (id TEXT PRIMARY KEY,name TEXT,phone TEXT,status TEXT);
 CREATE TABLE "CourierProfile" (id TEXT PRIMARY KEY,"userId" TEXT UNIQUE,document TEXT,"approvalStatus" TEXT);
 CREATE TABLE "Order" (id TEXT PRIMARY KEY,"courierId" TEXT,"customerId" TEXT,status TEXT,"paymentStatus" TEXT,"refundedTotal" numeric DEFAULT 0,"creditedTotal" numeric DEFAULT 0,"canceledAt" timestamptz,"deliveredAt" timestamptz);
 CREATE TABLE "CourierLedgerEntry" (id SERIAL PRIMARY KEY,"courierId" TEXT,"orderId" TEXT,type TEXT,amount numeric,description TEXT,"idempotencyKey" TEXT UNIQUE,metadata jsonb);
 INSERT INTO "User" VALUES ('ua','Ana','551100000001','ACTIVE'),('ub','Bruno','551100000002','PENDING'),('uc','Caio','551100000003','ACTIVE');
 INSERT INTO "CourierProfile" VALUES ('a','ua','11111111111','APPROVED'),('b','ub','22222222222','PENDING'),('c','uc','33333333333','APPROVED');`);
 await pg.exec(readFileSync(new URL('../../prisma/referrals.sql',import.meta.url),'utf8'));
 await sql(`INSERT INTO "CourierReferralCode" ("courierId",code) VALUES ('a','PP123456ABCDEF')`);
 db=adapter(pg);service=new ReferralService(db,{authenticate:async()=>({id:'ua',role:'COURIER'})} as any,{emitToUser:vi.fn()} as any);
},20000);
afterEach(async()=>{await pg.close()});
describe('isolated courier referral rewards',()=>{
 it('binds immutable campaign terms to a new registration',async()=>{const r=await attach();expect(r.state).toBe('PENDING_APPROVAL');expect(r.inviterCents).toBe(3000);expect(r.inviteeCents).toBe(2000);expect(r.target).toBe(20);expect(r.approvedAt).toBeNull();});
 it('starts the 30 day clock once, only at approval',async()=>{const r=await active();await db.$transaction((tx:any)=>approveReferral(tx,'b'));const [after]=await sql('SELECT * FROM "CourierReferral"');expect(+new Date(after.approvedAt)).toBe(+new Date(r.approvedAt));expect(+new Date(r.deadline)-+new Date(r.approvedAt)).toBe(30*86400000);});
 it('does not award below target',async()=>{const r=await active();await deliveries(19);await service.process(r.id);expect(await bonuses()).toHaveLength(0);expect((await sql('SELECT progress FROM "CourierReferral"'))[0].progress).toBe(19);});
 it('credits both wallets exactly once under repeated calls',async()=>{const r=await active();await deliveries(20);await Promise.all([service.process(r.id),service.process(r.id),service.process(r.id)]);const rows=await bonuses();expect(rows.map(x=>Number(x.amount))).toEqual([30,20]);expect((await sql('SELECT state FROM "CourierReferral"'))[0].state).toBe('PAID');});
 it('rolls back BOTH credits if the second write fails and retries safely',async()=>{const r=await active();await deliveries(20);failCredit=true;await expect(service.process(r.id)).rejects.toThrow();expect(await bonuses()).toHaveLength(0);expect((await sql('SELECT state FROM "CourierReferral"'))[0].state).toBe('ACTIVE');failCredit=false;await service.process(r.id);expect(await bonuses()).toHaveLength(2);});
 it('honors snapshots even when new invitations are paused',async()=>{const r=await active();await sql(`UPDATE "CourierReferralCampaign" SET enabled=false,target=99,"inviterCents"=9999`);await deliveries(20);await service.process(r.id);expect((await bonuses()).map(x=>Number(x.amount))).toEqual([30,20]);});
 it('rejects paused campaign enrollment',async()=>{await sql(`UPDATE "CourierReferralCampaign" SET enabled=false`);await expect(attach()).rejects.toThrow();expect(await sql('SELECT * FROM "CourierReferral"')).toHaveLength(0);});
 it('rejects unknown codes',async()=>{await expect(db.$transaction((tx:any)=>attachReferral(tx,'ub','PPFFFFFFFFFFFF'))).rejects.toThrow();});
 it('rejects self referral',async()=>{await expect(db.$transaction((tx:any)=>attachReferral(tx,'ua','PP123456ABCDEF'))).rejects.toThrow();});
 it('rejects normalized CPF duplicates',async()=>{await sql(`UPDATE "CourierProfile" SET document='222.222.222-22' WHERE id='c'`);await expect(attach()).rejects.toThrow('CPF já cadastrado');});
 it('rejects duplicate enrollment',async()=>{await attach();await expect(attach()).rejects.toThrow();expect(await sql('SELECT * FROM "CourierReferral"')).toHaveLength(1);});
 it('rejects the same phone identity',async()=>{await sql(`UPDATE "User" SET phone='551100000001' WHERE id='ub'`);await expect(attach()).rejects.toThrow();});
 it('excludes canceled, refunded, unpaid, self-orders and uncredited deliveries',async()=>{const r=await active();await deliveries(24);await sql(`UPDATE "Order" SET status='CANCELED' WHERE id='o0'`);await sql(`UPDATE "Order" SET "refundedTotal"=1 WHERE id='o1'`);await sql(`UPDATE "Order" SET "paymentStatus"='PENDING' WHERE id='o2'`);await sql(`UPDATE "Order" SET "customerId"='ua' WHERE id='o3'`);await sql(`DELETE FROM "CourierLedgerEntry" WHERE "orderId"='o4'`);await service.process(r.id);expect(await bonuses()).toHaveLength(0);expect((await sql('SELECT progress FROM "CourierReferral"'))[0].progress).toBe(19);});
 it('does not count deliveries outside the deadline',async()=>{const r=await active();await deliveries(20);await sql(`UPDATE "Order" SET "deliveredAt"=now()+interval '31 days' WHERE id='o0'`);await service.process(r.id);expect(await bonuses()).toHaveLength(0);});
 it('expires an incomplete referral',async()=>{const r=await active();await sql(`UPDATE "CourierReferral" SET "approvedAt"=now()-interval '31 days',deadline=now()-interval '1 day'`);await service.process(r.id);expect((await sql('SELECT state FROM "CourierReferral"'))[0].state).toBe('EXPIRED');});
 it('recovers earned rewards after worker downtime, even after deadline',async()=>{const r=await active();await deliveries(20);await sql(`UPDATE "CourierReferral" SET "approvedAt"=now()-interval '31 days',deadline=now()-interval '1 day'`);await sql(`UPDATE "Order" SET "deliveredAt"=now()-interval '2 days'`);await service.process(r.id);expect(await bonuses()).toHaveLength(2);});
 it('holds rewards when an account is blocked',async()=>{const r=await active();await deliveries(20);await sql(`UPDATE "User" SET status='BLOCKED' WHERE id='ua'`);await service.process(r.id);expect(await bonuses()).toHaveLength(0);expect((await sql('SELECT state FROM "CourierReferral"'))[0].state).toBe('REVIEW');});
 it('holds a changed CPF identity',async()=>{const r=await active();await deliveries(20);await sql(`UPDATE "CourierProfile" SET document='99999999999' WHERE id='b'`);await service.process(r.id);expect(await bonuses()).toHaveLength(0);});
 it('a repeated delivery credit never counts an order twice',async()=>{const r=await active();await deliveries(19);await sql(`INSERT INTO "CourierLedgerEntry" ("courierId","orderId",type,amount,"idempotencyKey") VALUES ('b','o0','DELIVERY_CREDIT',5.5,'duplicate-test')`);await service.process(r.id);expect(await bonuses()).toHaveLength(0);expect((await sql('SELECT progress FROM "CourierReferral"'))[0].progress).toBe(19);});
 it('does not count deliveries before approval',async()=>{const r=await active();await deliveries(20);await sql(`UPDATE "Order" SET "deliveredAt"=now()-interval '1 day' WHERE id='o0'`);await service.process(r.id);expect(await bonuses()).toHaveLength(0);});
 it('keeps an existing partial credit untouched for investigation',async()=>{const r=await active();await deliveries(20);await sql(`INSERT INTO "CourierLedgerEntry" ("courierId",type,amount,"idempotencyKey") VALUES ('a','BONUS_CREDIT',30,$1)`,[`courier-referral:${r.id}:inviter`]);await expect(service.process(r.id)).rejects.toThrow();expect(await bonuses()).toHaveLength(1);});
 it('returns only the authenticated courier referrals',async()=>{await active();const own=await service.mine('token');expect(own.items).toHaveLength(1);expect(own.items[0].amountCents).toBe(3000);expect(own.totals.pending).toBe(3000);const other=new ReferralService(db,{authenticate:async()=>({id:'uc',role:'COURIER'})} as any,{emitToUser:vi.fn()} as any);expect((await other.mine()).items).toHaveLength(0);});
 it('requires ADMIN for campaign changes',async()=>{await expect(service.save({},'token')).rejects.toThrow();});
 it('validates money, targets and public URLs',()=>{const c={enabled:true,inviterCents:3000,inviteeCents:2000,target:20,days:30,publicApiUrl:''};expect(campaignInput(c)).toEqual(c);for(const bad of [{target:0},{days:1.5},{inviterCents:-1},{inviteeCents:NaN},{publicApiUrl:'http://x'},{publicApiUrl:'https://user:pass@x'}])expect(()=>campaignInput({...c,...bad})).toThrow();expect(()=>referralCode('<script>')).toThrow();});
});
