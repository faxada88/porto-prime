const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const repo = process.cwd();
const api = 'apps/api/src/wallet/';
const edits = new Map();

function edit(file, before, after) {
  if (!edits.has(file)) {
    const original = fs.readFileSync(file, 'utf8');
    edits.set(file, { original, text: original });
  }
  const entry = edits.get(file);
  const pattern = new RegExp(before.split('\n').map(line => line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\r?\\n'), 'g');
  const matches = [...entry.text.matchAll(pattern)];
  if (matches.length !== 1) throw new Error('Versao local divergente em ' + file + ': ' + before.slice(0, 70));
  const newline = matches[0][0].includes('\r\n') || !before.includes('\n') && entry.text.includes('\r\n') ? '\r\n' : '\n';
  entry.text = entry.text.replace(pattern, () => after.replace(/\n/g, newline));
}

const wallet = api + 'wallet.service.ts';
const payout = api + 'asaas-payout.service.ts';
const finance = api + 'finance.service.ts';
const panel = 'apps/admin/src/app/finance-panel.tsx';
edit(wallet, "status: automatic ? 'PROCESSING' : 'PENDING',", "status: 'PENDING',");
edit(wallet, `    if (automatic) {
      void this.payouts?.send(withdrawal.id).catch(() => undefined);
    }
`, '');
for (const filter of ["where: { state: 'QUEUED' }", "where: { withdrawalId: id, state: 'QUEUED' }"]) {
  edit(payout, filter, filter.replace("state: 'QUEUED'", "state: 'QUEUED', providerStatus: 'ADMIN_APPROVED', transferId: null"));
}
edit(finance, "!['PROCESSING','PAID','REJECTED'].includes(body.status)", "!['APPROVE_PIX','PROCESSING','PAID','REJECTED'].includes(body.status)");
edit(finance, "      if (!partner && await tx.asaasPayout.findUnique({where:{withdrawalId:id}})) throw new ConflictException('Saque integrado ao Asaas: aguarde a confirmacao do Pix.');", `      const payout = partner ? null : await tx.asaasPayout.findUnique({where:{withdrawalId:id}});
      const approving = body.status === 'APPROVE_PIX';
      if (approving && !payout) throw new ConflictException('Saque sem integração Pix.');
      if (payout) {
        if (!approving && body.status !== 'REJECTED') throw new ConflictException('Use a aprovação ou rejeição do Pix.');
        if (!['PENDING', 'PROCESSING'].includes(current.status)) throw new ConflictException('Saque encerrado.');
        if (approving && (process.env.ASAAS_PAYOUTS_ENABLED !== 'true' ||
            process.env.ASAAS_ENVIRONMENT !== payout.environment || payout.environment !== 'sandbox' ||
            !process.env.ASAAS_API_KEY?.trim())) throw new ConflictException('Envio Asaas indisponível.');
        const decision = await tx.asaasPayout.updateMany({
          where: { withdrawalId: id, state: 'QUEUED', providerStatus: null, transferId: null },
          data: approving ? { providerStatus: 'ADMIN_APPROVED' } : { state: 'CANCELLED', providerStatus: 'ADMIN_REJECTED' },
        });
        if (decision.count !== 1) throw new ConflictException('Este saque já recebeu uma decisão ou tentativa de envio.');
      }`);
edit(finance, "data:{status:body.status,processedAt:body.status==='PROCESSING'?null:new Date()", "data:{status:approving?'PROCESSING':body.status,processedAt:approving||body.status==='PROCESSING'?null:new Date()");
const include = "asaasPayout:{select:{state:true,providerStatus:true,transferId:true,lastError:true,updatedAt:true}}";
edit(finance,"include:{courier:{select:{user:{select:selectUser}}}}","include:{"+include+",courier:{select:{user:{select:selectUser}}}}");
edit(finance,"a.withdrawals.findMany({where:a.owner,", "a.withdrawals.findMany({...(!a.partner?{include:{"+include+"}}:{}),where:a.owner,");
edit(panel,"asaasPayout:asaasFor(w.id)","asaasPayout:w.asaasPayout||asaasFor(w.id)");
edit(panel," const asaasLabel=",` const awaitingDecision=(p:Row|undefined)=>p?.state==='QUEUED' && !p.providerStatus && !p.transferId;
 const canDecide=(p:Row|undefined,next:string)=>awaitingDecision(p) && ['APPROVE_PIX','REJECTED'].includes(next);
 const asaasLabel=`);
edit(panel,"if(w.asaasPayout||asaasFor(w.id)){setNotice", "const payout=w.asaasPayout||asaasFor(w.id);if(payout&&!canDecide(payout,next)){setNotice");
edit(panel,"(!asaasReady||form.asaasPayout||asaasFor(form.id))","(!asaasReady||((form.asaasPayout||asaasFor(form.id))&&!canDecide(form.asaasPayout||asaasFor(form.id),form.nextStatus)))");
edit(panel,"  if(payout)return",`  if(awaitingDecision(payout)&&['PENDING','PROCESSING'].includes(w.status))return <div className="financeRowActions financeAsaasActions">
   <strong>Aguardando aprovação do administrador</strong>
   <button type="button" disabled={!asaasReady} onClick={()=>status(w,'APPROVE_PIX')}>Aprovar saque Pix</button>
   <button type="button" className="secondary" disabled={!asaasReady} onClick={()=>status(w,'REJECTED')}>Rejeitar</button>
  </div>;
  if(payout)return`);
edit(panel,"form.nextStatus==='PAID'?'Confirmar pagamento'", "form.nextStatus==='APPROVE_PIX'?'Aprovar envio do Pix ao Asaas':form.nextStatus==='PAID'?'Confirmar pagamento'");
edit(panel,"'Status atualizado com registro administrativo.'","form.nextStatus==='APPROVE_PIX'?'Saque aprovado para envio ao Asaas.':'Status atualizado com registro administrativo.'");

const backup = path.join(repo, '.backups', 'aprovacao-pix-' + crypto.randomUUID());
for (const [file, entry] of edits) {
  const dest = path.join(backup, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(file, dest);
  if (fs.readFileSync(dest, 'utf8') !== entry.original) throw new Error('Arquivo alterado durante a instalação: ' + file);
}
const written = [];
try {
  for (const [file, entry] of edits) {
    written.push(file);
    fs.writeFileSync(file, entry.text);
  }
} catch (error) {
  for (const file of written) fs.copyFileSync(path.join(backup,file),file);
  throw error;
}
console.log('Aprovação e rejeição instaladas. Backup: ' + backup);
