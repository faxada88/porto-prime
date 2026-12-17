import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { referralCode, sameIdentity } from './referral.rules.js';
// Called only inside the transaction that creates a referred courier.
export async function attachReferral(tx:any, userId:string, raw:unknown) {
 const code=referralCode(raw);
 const [cfg]=await tx.$queryRaw`SELECT * FROM "CourierReferralCampaign" WHERE "id"='default' FOR SHARE`;
 if(!cfg?.enabled) throw new BadRequestException('A campanha de indicação está pausada. Remova o código para continuar.');
 const [owner]=await tx.$queryRaw`SELECT c.*,u.phone,u.status FROM "CourierReferralCode" rc JOIN "CourierProfile" c ON c.id=rc."courierId" JOIN "User" u ON u.id=c."userId" WHERE rc.code=${code}`;
 const child=await tx.courierProfile.findUnique({where:{userId},include:{user:true}});
 if(!owner||owner.approvalStatus!=='APPROVED'||owner.status!=='ACTIVE'||!child) throw new BadRequestException('Indicação indisponível. Confira o código.');
 if(sameIdentity({...owner,phone:owner.phone},{...child,phone:child.user.phone}))throw new BadRequestException('Autoindicação não é permitida.');
 const cpf=String(child.document??'').replace(/\D/g,'');
 if(cpf.length!==11)throw new BadRequestException('CPF obrigatório para a indicação.');
 const duplicates=await tx.$queryRaw`SELECT id FROM "CourierProfile" WHERE regexp_replace(COALESCE(document,''),'[^0-9]','','g')=${cpf} AND id<>${child.id} LIMIT 1`;
 if(duplicates.length)throw new BadRequestException('CPF já cadastrado. Indicação não permitida.');
 // Snapshot: later campaign edits cannot change an accepted invitation.
 await tx.$executeRaw`INSERT INTO "CourierReferral" (id,"inviterId","inviteeId","inviteeCpf","inviterCents","inviteeCents",target,days) VALUES (${randomUUID()},${owner.id},${child.id},${cpf},${cfg.inviterCents},${cfg.inviteeCents},${cfg.target},${cfg.days})`;
}
export async function approveReferral(tx:any,courierId:string) {
 await tx.$executeRaw`UPDATE "CourierReferral" SET "approvedAt"=now(),deadline=now()+days*interval '1 day',state='ACTIVE' WHERE "inviteeId"=${courierId} AND "approvedAt" IS NULL AND state='PENDING_APPROVAL'`;
}
