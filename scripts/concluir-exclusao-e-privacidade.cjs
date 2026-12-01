const edits = [
  [
    "apps/api/src/support/support.service.ts",
    "import {Injectable,",
    "import {completeAccountClosure} from './account-closure.js';\nimport {Injectable,"
  ],
  [
    "apps/api/src/support/support.service.ts",
    " async options(",
    " async closeAccount(body: {threadId?:unknown; verifiedEmail?:unknown; confirm?:unknown}, authorization?:string) {\n   const admin = await this.auth.authenticate(authorization);\n   if(admin.role !== 'ADMIN') throw new ForbiddenException('Acesso exclusivo do administrador.');\n   if(body?.confirm !== true) throw new BadRequestException('Confirme a exclusão definitiva.');\n   const threadId = typeof body.threadId === 'string' ? body.threadId.trim() : '';\n   const verifiedEmail = typeof body.verifiedEmail === 'string' ? body.verifiedEmail.trim().toLowerCase() : '';\n   if(Boolean(threadId) === Boolean(verifiedEmail)) throw new BadRequestException('Informe um protocolo ou e-mail verificado.');\n   const result = await completeAccountClosure(this.db, admin.id, {threadId,verifiedEmail});\n   this.realtime.emitToUser(result.userId,'session.revoked',{reason:'ACCOUNT_REMOVED'});\n   this.realtime.emitToRole('ADMIN','support.updated',{threadId,kind:'status'});\n   return {completed:true};\n }\n async options("
  ],
  [
    "apps/api/src/support/support.controller.ts",
    "import {Controller,",
    "import {accountDeletionPage,privacyPage} from './privacy-pages.js';\nimport {Header,Controller,"
  ],
  [
    "apps/api/src/support/support.controller.ts",
    " @Get('options')",
    " @Get('privacidade') @Header('Content-Type','text/html; charset=utf-8')\n privacyPage(){return privacyPage();}\n @Get('exclusao-de-conta') @Header('Content-Type','text/html; charset=utf-8')\n deletionPage(){return accountDeletionPage();}\n @Post('admin/account-closure')\n closeAccount(@Body() body:Record<string,unknown>,@Headers('authorization') authorization?:string) {\n   return this.service.closeAccount(body,authorization);\n }\n @Get('options')"
  ],
  [
    "apps/admin/src/app/support-center.tsx",
    " async function changeStatus(",
    " async function finishClosure(protocol?:Thread) {\n   if(pendingStatus || sending) return;\n   const email = protocol ? '' : window.prompt('E-mail cadastrado do titular que solicitou a exclusão por e-mail. Continue apenas após verificar a identidade do solicitante.')?.trim();\n   if(!protocol && !email) return;\n   const target = protocol ? (protocol.owner?.name || protocol.id) : email;\n   if(!window.confirm('Concluir a exclusão definitiva de '+target+'? Os dados pessoais do perfil serão removidos e as sessões revogadas. Esta ação é irreversível.')) return;\n   setPendingStatus(true);\n   try {\n     const result = await requestRef.current('/support/admin/account-closure','POST',\n       protocol ? {threadId:protocol.id,confirm:true} : {verifiedEmail:email,confirm:true});\n     if(!result?.completed) throw new Error('A API não confirmou a exclusão.');\n     setSelected(null);setThread(null);await load();\n     window.alert('Exclusão concluída.');\n   } catch(e) { setError(e instanceof Error ? e.message : 'Não foi possível concluir a exclusão.'); }\n   finally { setPendingStatus(false); }\n }\n async function changeStatus("
  ],
  [
    "apps/admin/src/app/support-center.tsx",
    "<div className=\"supportToolbar\"><label>",
    "<div className=\"supportToolbar\"><button type=\"button\" disabled={pendingStatus||sending} onClick={()=>void finishClosure()}>Exclusão solicitada por e-mail</button><label>"
  ],
  [
    "apps/admin/src/app/support-center.tsx",
    "<div className=\"supportLifecycle\"><span",
    "<div className=\"supportLifecycle\">{thread.subject==='Solicitação de exclusão de conta' && <button disabled={pendingStatus||sending} onClick={()=>void finishClosure(thread)}>Concluir exclusão da conta</button>}<span"
  ],
  [
    "apps/mobile/lib/features/support/presentation/pages/support_page.dart",
    "import 'dart:async';",
    "import 'package:url_launcher/url_launcher.dart';\nimport 'dart:async';"
  ],
  [
    "apps/mobile/lib/features/support/presentation/pages/support_page.dart",
    "          _SupportHero(title:partner",
    "          if (widget.orderId == null)\n            Align(alignment:Alignment.centerLeft,child:TextButton(\n              onPressed:() async {\n                final base=AppState.instance.api.baseUrl;\n                final uri=Uri.parse('$base/support/privacidade');\n                try {\n                  if(await launchUrl(uri,mode:LaunchMode.externalApplication)) return;\n                } catch (_) {}\n                if(context.mounted) ScaffoldMessenger.of(context).showSnackBar(\n                  const SnackBar(content:Text('Não foi possível abrir a política. Contato: portoprimedelivery@gmail.com')));\n              },child:const Text('Política de privacidade'))),\n          _SupportHero(title:partner"
  ]
];
const additions = {
  "apps/api/src/support/account-closure.ts": "import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';\nimport { randomUUID } from 'node:crypto';\nimport { Prisma } from '../generated/prisma/client.js';\nimport type { PrismaService } from '../prisma/prisma.service.js';\n\nconst subject = 'Solicitação de exclusão de conta';\nconst completed = 'Exclusão de conta concluída';\nconst originalRequest = 'Solicito a exclusão da minha conta Porto Prime Delivery e dos dados pessoais associados.';\nconst removed = 'Cadastro excluído';\n\nexport async function completeAccountClosure(db: PrismaService, adminId: string,\n  input: { threadId?: string; verifiedEmail?: string }) {\n  return db.$transaction(async tx => {\n    const thread = input.threadId ? await tx.supportThread.findUnique({ where: { id: input.threadId } }) : null;\n    if (input.threadId && (!thread || !thread.ownerId || thread.orderId || ![subject, completed].includes(thread.subject))) {\n      throw new BadRequestException('Protocolo de exclusão inválido.');\n    }\n    const account = thread?.ownerId\n      ? await tx.user.findUnique({ where: { id: thread.ownerId } })\n      : await tx.user.findUnique({ where: { email: input.verifiedEmail } });\n    if (!account || !['CUSTOMER','COURIER','PARTNER'].includes(account.role)) {\n      throw new NotFoundException('Cadastro elegível não encontrado.');\n    }\n    const id = account.id;\n    await tx.$queryRaw`SELECT id FROM \"User\" WHERE id=${id} FOR UPDATE`;\n    if (account.adminDeletedAt && /^removed-[0-9a-f-]{36}@account\\.invalid$/.test(account.email)) {\n      return { completed: true, userId: id };\n    }\n    if (thread && !(await tx.supportMessage.findFirst({ where: {\n      threadId: thread.id, senderId: id, senderRole: account.role, text: originalRequest,\n    } }))) throw new BadRequestException('O protocolo não contém a solicitação do titular.');\n    const courier = await tx.courierProfile.findUnique({ where: { userId: id } });\n    const partner = await tx.partnerProfile.findUnique({ where: { userId: id } });\n    if (courier) await tx.$queryRaw`SELECT id FROM \"CourierProfile\" WHERE id=${courier.id} FOR UPDATE`;\n    const orderFilter: Prisma.OrderWhereInput = { OR: [\n      {customerId:id}, ...(courier ? [{courierId:courier.id}] : []),\n      ...(partner ? [{referralPartnerId:partner.id}] : []),\n    ] };\n    if (await tx.order.count({ where: { ...orderFilter, status:{notIn:['DELIVERED','CANCELED']} } }) ||\n        await tx.orderCancellation.count({ where:{ order:orderFilter, OR:[\n          {status:{in:['PENDING','REVIEW']}}, {stripeRefundStatus:{in:['pending','requires_action']}}, {returnStatus:{in:['REQUIRED','IN_TRANSIT','ARRIVED']}},\n        ] } })) throw new ConflictException('Conclua o pedido, a devolução ou o cancelamento em aberto antes de excluir.');\n    const pending = ['PENDING','PROCESSING'] as const;\n    if (await tx.orderItem.count({where:{order:orderFilter,refundStatus:{in:['pending','requires_action']}}})) {\n      throw new ConflictException('Há um reembolso de item em aberto. Concilie o reembolso antes de concluir.');\n    }\n    if ((courier && await tx.withdrawal.count({ where:{courierId:courier.id,status:{in:[...pending]}} })) ||\n        await tx.partnerWithdrawal.count({ where:{userId:id,status:{in:[...pending]}} })) {\n      throw new ConflictException('Há um saque pendente. Concilie o repasse antes de concluir a exclusão.');\n    }\n    const credit = await tx.customerCreditEntry.aggregate({where:{customerId:id},_sum:{amount:true}});\n    const commissions = await tx.partnerLedgerEntry.aggregate({where:{userId:id},_sum:{amount:true}});\n    const earnings = courier ? await tx.courierLedgerEntry.aggregate({where:{courierId:courier.id},_sum:{amount:true}}) : null;\n    if ([credit,commissions,earnings].some(row=>Number(row?._sum.amount ?? 0)!==0)) {\n      throw new ConflictException('Há saldo a regularizar. Resolva a carteira com o titular antes de concluir a exclusão.');\n    }\n\n    await tx.authSession.deleteMany({where:{userId:id}});\n    await tx.passwordResetToken.deleteMany({where:{userId:id}});\n    await tx.customerProfile.deleteMany({where:{userId:id}});\n    if (courier) {\n      await tx.courierDevicePresence.deleteMany({where:{courierId:courier.id}});\n      await tx.courierRequirement.deleteMany({where:{courierId:courier.id}});\n      await tx.courierProfile.update({where:{id:courier.id},data:{\n        document:null,cnh:null,cnhCategory:null,vehicleBrand:null,vehicleModel:null,vehiclePlate:null,\n        vehicleYear:null,onboardingData:Prisma.DbNull,pixKey:null,pixKeyType:null,\n        isOnline:false,approvalStatus:'SUSPENDED',presenceStatus:'OFFLINE',lastHeartbeatAt:null,\n        availableSince:null,lastOfferAt:null,currentLatitude:null,currentLongitude:null,locationUpdatedAt:null,\n      }});\n    }\n    if (partner) await tx.partnerProfile.update({where:{id:partner.id},data:{\n      businessName:removed, document:null, onboardingData:Prisma.DbNull, approved:false, referralCode:randomUUID(),\n    }});\n    await tx.address.deleteMany({where:{userId:id,orders:{none:{}}}});\n    await tx.address.updateMany({where:{userId:id},data:{\n      label:null,street:removed,number:'-',complement:null,neighborhood:'-',city:'-',state:'--',\n      postalCode:'',latitude:null,longitude:null,locationRef:null,locationConfirmed:false,isDefault:false,\n    }});\n    await tx.deliveryChatMessage.deleteMany({where:{senderId:id}});\n    await tx.supportThread.deleteMany({where:{ownerId:id,...(thread?{id:{not:thread.id}}:{})}});\n    if (thread) await tx.supportMessage.deleteMany({where:{threadId:thread.id}});\n    await tx.supportMessage.deleteMany({where:{senderId:id}});\n    const record = {subject:completed,category:'Privacidade',status:'RESOLVED'};\n    const receipt = thread\n      ? await tx.supportThread.update({where:{id:thread.id},data:record})\n      : await tx.supportThread.create({data:{...record,ownerId:id,ownerRole:account.role}});\n    await tx.supportMessage.create({data:{threadId:receipt.id,senderId:adminId,senderRole:'ADMIN',\n      requestId:randomUUID(),text:thread?'Solicitação autenticada concluída.':'Solicitação externa concluída após verificação do titular.'}});\n    await tx.user.update({where:{id},data:{\n      name:removed,email:'removed-'+randomUUID()+'@account.invalid',phone:null,passwordHash:'!'+randomUUID(),\n      adminDeletedAt:new Date(),adminDeletedBy:adminId,status:'BLOCKED',\n    }});\n    return {completed:true,userId:id};\n  }, {isolationLevel:'Serializable',timeout:30000});\n}\n",
  "apps/api/src/support/privacy-pages.ts": "const contact = 'portoprimedelivery@gmail.com';\nconst mail = 'mailto:'+contact+'?subject='+encodeURIComponent('Exclusão de conta — Porto Prime Delivery');\nfunction page(title: string, body: string) {\n  return `<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>${title} | Porto Prime Delivery</title><style>body{font:17px/1.6 system-ui,sans-serif;color:#183530;margin:0}main{max-width:46rem;margin:auto;padding:2rem 1.2rem}h1,h2{line-height:1.2}a{color:#006154}footer{margin-top:2rem}</style><main><header>Porto Prime Delivery</header><h1>${title}</h1>${body}<footer>Responsável pelo tratamento de dados: Victor Hugo Pereira da Conceição. Contato: <a href=\"mailto:${contact}\">${contact}</a>.</footer></main></html>`;\n}\nexport function accountDeletionPage() {\n  return page('Solicitar exclusão da conta', `<p>Clientes, motoboys e parceiros podem solicitar a exclusão da conta e dos dados pessoais associados.</p>\n<h2>Pelo aplicativo</h2><p>Entre na sua conta, abra Ajuda e suporte, toque em Solicitar exclusão da conta e confirme. Você pode acompanhar o protocolo nessa mesma tela enquanto a conta estiver ativa.</p>\n<h2>Por e-mail</h2><p>Envie a solicitação para ${contact}, de preferência pelo endereço cadastrado, com o assunto “Exclusão de conta”. Se perdeu acesso à conta, explique isso na mensagem. Confirmaremos sua identidade antes de executar a exclusão. Nunca envie senha, código de acesso ou dados completos de cartão.</p><p><a href=\"${mail}\">Solicitar exclusão por e-mail</a></p>\n<h2>O que acontece</h2><p>A equipe verifica pedidos, devoluções, saldo e saques pendentes e orienta sobre a regularização. Ao concluir, revoga as sessões e remove os identificadores do perfil, dados de cadastro e localização, chaves Pix do perfil e endereços salvos. Referências técnicas substituem os dados pessoais nos cadastros vinculados a transações.</p>\n<p>Históricos de pedidos, pagamentos, repasses e registros necessários à prestação de contas, à prevenção de fraude ou ao cumprimento de obrigações podem permanecer pelo período necessário a essas finalidades. A exclusão da conta no Porto Prime não encerra contas independentes nos provedores de pagamentos. Para informações sobre um registro específico, escreva ao contato abaixo.</p><a href=\"./privacidade\">Política de privacidade</a>`);\n}\nexport function privacyPage() {\n  return page('Política de privacidade', `<p>Esta política descreve o uso de dados no Porto Prime Delivery, serviço de pedidos e entregas em Porto Seguro administrado por Victor Hugo Pereira da Conceição.</p>\n<h2>Dados e finalidades</h2><p>Usamos nome, e-mail, telefone e dados de autenticação para criar e proteger a conta. Tratamos endereços, localização de entrega, itens, valores, pagamentos e histórico para calcular a entrega, preparar pedidos, despachar motoboys e prestar atendimento.</p>\n<p>Para candidatos e motoboys, tratamos os dados de identificação, documentação e anexos fornecidos no cadastro, informações do veículo e dados de localização e disponibilidade durante o trabalho. Esses dados permitem analisar a candidatura e acompanhar as entregas. Usamos dados de parceiros e indicações para calcular comissões. Saldos, chaves Pix e registros de saques permitem conferir e efetuar repasses.</p>\n<p>Mensagens, protocolos e registros operacionais são usados para resolver solicitações, coordenar entregas, investigar incidentes e proteger contas.</p>\n<h2>Quem recebe dados</h2><p>A distribuidora e o motoboy designado recebem as informações necessárias para preparar e entregar o pedido. A Stripe participa do processamento dos pagamentos e o Asaas do processamento de repasses. Serviços técnicos de hospedagem, comunicação e localização podem tratar dados necessários à sua função. Informações também podem ser fornecidas para cumprir obrigações legais.</p>\n<h2>Guarda e proteção</h2><p>O acesso às áreas de conta e administração exige autenticação. Os dados cadastrais são utilizados enquanto a conta está ativa. Na exclusão, removemos os dados pessoais do perfil; registros transacionais, de segurança e de atendimento necessários para obrigações, prevenção de fraude ou exercício de direitos podem ser conservados enquanto houver essa finalidade.</p>\n<h2>Seus direitos</h2><p>Você pode solicitar acesso, correção ou exclusão escrevendo a ${contact}. A equipe poderá verificar sua identidade e esclarecer quais dados precisam ser conservados e por quê.</p><p><a href=\"./exclusao-de-conta\">Solicitar exclusão da conta e dos dados</a></p>`);\n}\n"
};
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const originals = new Map(), updated = new Map();
function read(file) {
  if(!updated.has(file)) {
    const data = fs.readFileSync(file,'utf8');
    originals.set(file,data); updated.set(file,data);
  }
  return updated.get(file);
}
for(const [file,before,after] of edits) {
  const text=read(file), nl=text.includes('\r\n')?'\r\n':'\n';
  const from=before.replaceAll('\n',nl), to=after.replaceAll('\n',nl);
  if(text.includes(to)) continue;
  if(text.split(from).length!==2) throw new Error('Versão local diferente em '+file+'. Nenhum arquivo foi alterado.');
  updated.set(file,text.replace(from,()=>to));
}
for(const [file,data] of Object.entries(additions)) {
  const previous=fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;
  if(previous!==null && previous.replaceAll('\r\n','\n')!==data) throw new Error('Arquivo existente e diferente: '+file);
  originals.set(file,previous); updated.set(file,previous??data);
}
const changed=[...updated.keys()].filter(file=>updated.get(file)!==originals.get(file));
if(!changed.length) { console.log('Implementação já instalada.'); return; }
const backup=fs.mkdtempSync(path.join(os.homedir(),'PortoPrimePrivacidade-'));
const written=[];
function replaceFile(file,content) {
  const tmp=file+'.privacy-'+process.pid+'.tmp';
  try {fs.writeFileSync(tmp,content,{flag:'wx'});fs.renameSync(tmp,file);}
  finally {if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
try {
  for(const file of changed) {
    const original=originals.get(file);
    if(original!==null){
      const dest=path.join(backup,file);
      fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(file,dest);
      if(fs.readFileSync(dest,'utf8')!==original)throw new Error('Arquivo alterado durante a instalação: '+file);
    }
  }
  for(const file of changed) {replaceFile(file,updated.get(file));written.push(file);}
  function verify(bin,args,cwd,shell=false) {
    const r=spawnSync(bin,args,{cwd,stdio:'inherit',shell});
    if(r.status!==0)throw new Error('Falha na verificação em '+cwd);
  }
  for(const cwd of ['apps/api','apps/admin']) {
    const tsc=require.resolve('typescript/bin/tsc',{paths:[path.resolve(cwd)]});
    verify(process.execPath,[tsc,'--noEmit','--pretty','false',...(cwd==='apps/api' && fs.existsSync(path.join(cwd,'tsconfig.build.json'))?['-p','tsconfig.build.json']:[])],cwd);
  }
  verify('flutter',['analyze','--no-pub','--no-fatal-warnings','--no-fatal-infos','lib/features/support/presentation/pages/support_page.dart'],'apps/mobile',process.platform==='win32');
  console.log('OK: exclusão pelo Admin e páginas de privacidade instaladas. Backup: '+backup);
} catch(error) {
  for(const file of written.reverse()) {
    if(fs.readFileSync(file,'utf8')!==updated.get(file)) continue;
    if(originals.get(file)===null)fs.unlinkSync(file);else replaceFile(file,originals.get(file));
  }
  throw error;
}
