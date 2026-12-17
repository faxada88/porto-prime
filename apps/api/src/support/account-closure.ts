import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const subject = 'Solicitação de exclusão de conta';
const completed = 'Exclusão de conta concluída';
const originalRequest = 'Solicito a exclusão da minha conta Porto Prime Delivery e dos dados pessoais associados.';
const removed = 'Cadastro excluído';

export async function completeAccountClosure(db: PrismaService, adminId: string,
  input: { threadId?: string; verifiedEmail?: string }) {
  return db.$transaction(async tx => {
    const thread = input.threadId ? await tx.supportThread.findUnique({ where: { id: input.threadId } }) : null;
    if (input.threadId && (!thread || !thread.ownerId || thread.orderId || ![subject, completed].includes(thread.subject))) {
      throw new BadRequestException('Protocolo de exclusão inválido.');
    }
    const account = thread?.ownerId
      ? await tx.user.findUnique({ where: { id: thread.ownerId } })
      : await tx.user.findUnique({ where: { email: input.verifiedEmail } });
    if (!account || !['CUSTOMER','COURIER','PARTNER'].includes(account.role)) {
      throw new NotFoundException('Cadastro elegível não encontrado.');
    }
    const id = account.id;
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${id} FOR UPDATE`;
    if (account.adminDeletedAt && /^removed-[0-9a-f-]{36}@account\.invalid$/.test(account.email)) {
      return { completed: true, userId: id };
    }
    if (thread && !(await tx.supportMessage.findFirst({ where: {
      threadId: thread.id, senderId: id, senderRole: account.role, text: originalRequest,
    } }))) throw new BadRequestException('O protocolo não contém a solicitação do titular.');
    const courier = await tx.courierProfile.findUnique({ where: { userId: id } });
    const partner = await tx.partnerProfile.findUnique({ where: { userId: id } });
    if (courier) await tx.$queryRaw`SELECT id FROM "CourierProfile" WHERE id=${courier.id} FOR UPDATE`;
    const orderFilter: Prisma.OrderWhereInput = { OR: [
      {customerId:id}, ...(courier ? [{courierId:courier.id}] : []),
      ...(partner ? [{referralPartnerId:partner.id}] : []),
    ] };
    if (await tx.order.count({ where: { ...orderFilter, status:{notIn:['DELIVERED','CANCELED']} } }) ||
        await tx.orderCancellation.count({ where:{ order:orderFilter, OR:[
          {status:{in:['PENDING','REVIEW']}}, {stripeRefundStatus:{in:['pending','requires_action']}}, {returnStatus:{in:['REQUIRED','IN_TRANSIT','ARRIVED']}},
        ] } })) throw new ConflictException('Conclua o pedido, a devolução ou o cancelamento em aberto antes de excluir.');
    const pending = ['PENDING','PROCESSING'] as const;
    if (await tx.orderItem.count({where:{order:orderFilter,refundStatus:{in:['pending','requires_action']}}})) {
      throw new ConflictException('Há um reembolso de item em aberto. Concilie o reembolso antes de concluir.');
    }
    if ((courier && await tx.withdrawal.count({ where:{courierId:courier.id,status:{in:[...pending]}} })) ||
        await tx.partnerWithdrawal.count({ where:{userId:id,status:{in:[...pending]}} })) {
      throw new ConflictException('Há um saque pendente. Concilie o repasse antes de concluir a exclusão.');
    }
    const credit = await tx.customerCreditEntry.aggregate({where:{customerId:id},_sum:{amount:true}});
    const commissions = await tx.partnerLedgerEntry.aggregate({where:{userId:id},_sum:{amount:true}});
    const earnings = courier ? await tx.courierLedgerEntry.aggregate({where:{courierId:courier.id},_sum:{amount:true}}) : null;
    if ([credit,commissions,earnings].some(row=>Number(row?._sum.amount ?? 0)!==0)) {
      throw new ConflictException('Há saldo a regularizar. Resolva a carteira com o titular antes de concluir a exclusão.');
    }

    await tx.authSession.deleteMany({where:{userId:id}});
    await tx.passwordResetToken.deleteMany({where:{userId:id}});
    await tx.customerProfile.deleteMany({where:{userId:id}});
    if (courier) {
      await tx.courierDevicePresence.deleteMany({where:{courierId:courier.id}});
      await tx.courierRequirement.deleteMany({where:{courierId:courier.id}});
      await tx.courierProfile.update({where:{id:courier.id},data:{
        document:null,cnh:null,cnhCategory:null,vehicleBrand:null,vehicleModel:null,vehiclePlate:null,
        vehicleYear:null,onboardingData:Prisma.DbNull,pixKey:null,pixKeyType:null,
        isOnline:false,approvalStatus:'SUSPENDED',presenceStatus:'OFFLINE',lastHeartbeatAt:null,
        availableSince:null,lastOfferAt:null,currentLatitude:null,currentLongitude:null,locationUpdatedAt:null,
      }});
    }
    if (partner) await tx.partnerProfile.update({where:{id:partner.id},data:{
      businessName:removed, document:null, onboardingData:Prisma.DbNull, approved:false, referralCode:randomUUID(),
    }});
    await tx.address.deleteMany({where:{userId:id,orders:{none:{}}}});
    await tx.address.updateMany({where:{userId:id},data:{
      label:null,street:removed,number:'-',complement:null,neighborhood:'-',city:'-',state:'--',
      postalCode:'',latitude:null,longitude:null,locationRef:null,locationConfirmed:false,isDefault:false,
    }});
    await tx.deliveryChatMessage.deleteMany({where:{senderId:id}});
    await tx.supportThread.deleteMany({where:{ownerId:id,...(thread?{id:{not:thread.id}}:{})}});
    if (thread) await tx.supportMessage.deleteMany({where:{threadId:thread.id}});
    await tx.supportMessage.deleteMany({where:{senderId:id}});
    const record = {subject:completed,category:'Privacidade',status:'RESOLVED'};
    const receipt = thread
      ? await tx.supportThread.update({where:{id:thread.id},data:record})
      : await tx.supportThread.create({data:{...record,ownerId:id,ownerRole:account.role}});
    await tx.supportMessage.create({data:{threadId:receipt.id,senderId:adminId,senderRole:'ADMIN',
      requestId:randomUUID(),text:thread?'Solicitação autenticada concluída.':'Solicitação externa concluída após verificação do titular.'}});
    await tx.user.update({where:{id},data:{
      name:removed,email:'removed-'+randomUUID()+'@account.invalid',phone:null,passwordHash:'!'+randomUUID(),
      adminDeletedAt:new Date(),adminDeletedBy:adminId,status:'BLOCKED',
    }});
    return {completed:true,userId:id};
  }, {isolationLevel:'Serializable',timeout:30000});
}
