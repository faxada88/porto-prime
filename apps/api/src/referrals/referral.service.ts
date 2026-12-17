import { Injectable, ForbiddenException, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { campaignInput, sameIdentity } from './referral.rules.js';
@Injectable()
export class ReferralService implements OnModuleInit,OnModuleDestroy {
 private timer?:ReturnType<typeof setInterval>; private busy=false;
 private log=new Logger(ReferralService.name);
 constructor(private db:PrismaService,private auth:AuthService,private realtime:RealtimeGateway){}
 onModuleInit(){this.timer=setInterval(()=>void this.sweep(),15000);this.timer.unref();void this.sweep();}
 onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
 async actor(token:string|undefined,role:string){const u=await this.auth.authenticate(token);if(u.role!==role)throw new ForbiddenException();return u;}
 async config(){const rows=await this.db.$queryRaw<any[]>`SELECT * FROM "CourierReferralCampaign" WHERE id='default'`;return rows[0];}
 async mine(token?:string){
  const u=await this.actor(token,'COURIER');const c=await this.db.courierProfile.findUniqueOrThrow({where:{userId:u.id}});
  if(c.approvalStatus!=='APPROVED')throw new ForbiddenException('Aguarde a aprovação do cadastro.');
  const code='PP'+randomBytes(6).toString('hex').toUpperCase();
  await this.db.$executeRaw`INSERT INTO "CourierReferralCode" ("courierId",code) VALUES (${c.id},${code}) ON CONFLICT ("courierId") DO NOTHING`;
  const [own]=await this.db.$queryRaw<any[]>`SELECT code FROM "CourierReferralCode" WHERE "courierId"=${c.id}`;
  const config=await this.config();
  const rows=await this.db.$queryRaw<any[]>`SELECT r.*, CASE WHEN r."inviterId"=${c.id} THEN split_part(u.name,' ',1) ELSE 'Seu convite' END AS name FROM "CourierReferral" r JOIN "CourierProfile" cp ON cp.id=r."inviteeId" JOIN "User" u ON u.id=cp."userId" WHERE r."inviterId"=${c.id} OR r."inviteeId"=${c.id} ORDER BY r."createdAt" DESC LIMIT 200`;
  const totals=await this.db.$queryRaw<any[]>`SELECT COALESCE(SUM(CASE WHEN state='PAID' THEN CASE WHEN "inviterId"=${c.id} THEN "inviterCents" ELSE "inviteeCents" END ELSE 0 END),0)::int AS received, COALESCE(SUM(CASE WHEN state IN ('PENDING_APPROVAL','ACTIVE','REVIEW') THEN CASE WHEN "inviterId"=${c.id} THEN "inviterCents" ELSE "inviteeCents" END ELSE 0 END),0)::int AS pending FROM "CourierReferral" WHERE "inviterId"=${c.id} OR "inviteeId"=${c.id}`;
  return {config,code:own.code,link:config.publicApiUrl?`${config.publicApiUrl}/referrals/invite/${own.code}`:null,totals:totals[0],items:rows.map(r=>({id:r.id,name:r.name,state:r.state,progress:r.progress,target:r.target,days:r.days,deadline:r.deadline,paidAt:r.paidAt,amountCents:r.inviterId===c.id?r.inviterCents:r.inviteeCents}))};
 }
 async admin(token?:string){await this.actor(token,'ADMIN');return {config:await this.config(),items:await this.db.$queryRaw<any[]>`SELECT r.*,u.name AS "inviteeName",v.name AS "inviterName" FROM "CourierReferral" r JOIN "CourierProfile" c ON c.id=r."inviteeId" JOIN "User" u ON u.id=c."userId" JOIN "CourierProfile" p ON p.id=r."inviterId" JOIN "User" v ON v.id=p."userId" ORDER BY r."createdAt" DESC LIMIT 200`};}
 async save(body:unknown,token?:string){const u=await this.actor(token,'ADMIN');const c=campaignInput(body);await this.db.$transaction(async tx=>{
 await tx.$executeRaw`UPDATE "CourierReferralCampaign" SET enabled=${c.enabled},"inviterCents"=${c.inviterCents},"inviteeCents"=${c.inviteeCents},target=${c.target},days=${c.days},"publicApiUrl"=${c.publicApiUrl},"updatedBy"=${u.id},"updatedAt"=now() WHERE id='default'`;
 await tx.$executeRaw`INSERT INTO "CourierReferralAudit" (id,"actorId",config) VALUES (${randomUUID()},${u.id},${JSON.stringify(c)}::jsonb)`;});return this.config();}
 async sweep(){if(this.busy)return;this.busy=true;try{
 const rows=await this.db.$queryRaw<any[]>`SELECT id FROM "CourierReferral" WHERE state IN ('ACTIVE','REVIEW') ORDER BY "checkedAt" ASC LIMIT 100`;
 for(const row of rows){try{const users=await this.process(row.id);for(const userId of users)this.realtime.emitToUser(userId,'wallet.updated',{source:'courier-referral'});if(users.length)this.realtime.emitToRole('ADMIN','wallet.updated',{source:'courier-referral'});}catch(e){this.log.error('Falha ao verificar indicação; próxima execução tentará novamente.');}}
 }catch{this.log.error('Campanha indisponível. Verifique a migração de indicações.');}finally{this.busy=false;}}
 async process(id:string):Promise<string[]>{return this.db.$transaction(async tx=>{
 const [r]=await tx.$queryRaw<any[]>`SELECT * FROM "CourierReferral" WHERE id=${id} FOR UPDATE`;
 if(!r||!['ACTIVE','REVIEW'].includes(r.state)||!r.approvedAt)return [];
 await tx.$executeRaw`UPDATE "CourierReferral" SET "checkedAt"=now() WHERE id=${id}`;
 const a=await tx.courierProfile.findUniqueOrThrow({where:{id:r.inviterId},include:{user:true}});
 const b=await tx.courierProfile.findUniqueOrThrow({where:{id:r.inviteeId},include:{user:true}});
 if(sameIdentity({...a,phone:a.user.phone},{...b,phone:b.user.phone})||String(b.document).replace(/\D/g,'')!==r.inviteeCpf){await tx.$executeRaw`UPDATE "CourierReferral" SET state='REVIEW',reason='Identidade incompatível' WHERE id=${id}`;return [];}
 const valid=await tx.$queryRaw<any[]>`SELECT o.id FROM "Order" o WHERE o."courierId"=${b.id} AND o.status='DELIVERED' AND o."paymentStatus"='PAID' AND o."refundedTotal"=0 AND o."creditedTotal"=0 AND o."canceledAt" IS NULL AND o."deliveredAt">=${r.approvedAt} AND o."deliveredAt"<=${r.deadline} AND o."customerId" NOT IN (${a.userId},${b.userId}) AND EXISTS (SELECT 1 FROM "CourierLedgerEntry" l WHERE l."orderId"=o.id AND l."courierId"=${b.id} AND l.type='DELIVERY_CREDIT') FOR SHARE OF o`;
 const progress=valid.length;
 await tx.$executeRaw`UPDATE "CourierReferral" SET progress=${progress} WHERE id=${id}`;
 if(progress<r.target){await tx.$executeRaw`UPDATE "CourierReferral" SET state=CASE WHEN deadline<now() THEN 'EXPIRED' ELSE 'ACTIVE' END,reason=NULL WHERE id=${id}`;return [];}
 if(a.approvalStatus!=='APPROVED'||b.approvalStatus!=='APPROVED'||a.user.status!=='ACTIVE'||b.user.status!=='ACTIVE'){await tx.$executeRaw`UPDATE "CourierReferral" SET state='REVIEW',reason='Conta sem aprovação ou inativa' WHERE id=${id}`;return [];}
 // Both credits and the paid marker commit together. Unique keys guard repeat workers.
 for(const [courierId,cents,side] of [[a.id,r.inviterCents,'inviter'],[b.id,r.inviteeCents,'invitee']] as const){
 const key=`courier-referral:${r.id}:${side}`;
 const existing=await tx.courierLedgerEntry.findUnique({where:{idempotencyKey:key}});
 if(existing)throw new Error('Crédito inesperado sem conclusão da indicação');
 await tx.courierLedgerEntry.create({data:{courierId,type:'BONUS_CREDIT',amount:cents/100,description:'Indique & Ganhe · Meta concluída',idempotencyKey:key,metadata:{referralId:r.id,source:'courier-referral',side,validOrderIds:valid.map(v=>v.id)}}});
 }
 await tx.$executeRaw`UPDATE "CourierReferral" SET state='PAID',"paidAt"=now(),reason=NULL WHERE id=${id}`;
 return [a.userId,b.userId];
 },{timeout:15000});}
}
