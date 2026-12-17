"use client";
import {useState} from "react";
import {RotateCcw,ShieldCheck} from "lucide-react";
import {displayMessage} from "./ui-messages";

type Props={record:Record<string,any>;request:(path:string,method:string,body?:any)=>Promise<any>;reload:()=>void};
export default function OrderCancellationSummary({record,request,reload}:Props){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [confirmReturn,setConfirmReturn]=useState(false);
 const [confirmNoPickup,setConfirmNoPickup]=useState(false);
 const [confirmRequire,setConfirmRequire]=useState(false);
 const money=(v:any)=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const pending=['PENDING_VERIFICATION','REQUIRED','IN_TRANSIT','ARRIVED'].includes(record.returnStatus);
 const returning=['REQUIRED','IN_TRANSIT','ARRIVED'].includes(record.returnStatus);
 const act=async(path:string)=>{
  setBusy(true);setError("");
  try{await request(path,'POST');reload();}
  catch(e){setError(displayMessage(e instanceof Error?e.message:'Não foi possível confirmar'));}
  finally{setBusy(false);}
 };
 const description=record.returnStatus==='PENDING_VERIFICATION'
  ? 'Conferência da coleta pendente'
  : returning ? 'Devolução dos produtos pendente'
  : record.status==='COMPLETED' ? 'Reembolso processado'
  : record.status==='REVIEW' ? 'Verificação do reembolso necessária' : 'Reembolso em processamento';
 return <section className="cancellationRecord">
  <h4><ShieldCheck size={16}/> Cancelamento do cliente</h4>{['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED'].includes(record.returnStatus)&&<p>Acompanhe em Pedidos → Retornos à loja.</p>}
  <p>{record.reason} · {description}</p>
  <dl>
   <div><dt>{pending?'Valor retido / repasse bloqueado':'Taxa de cancelamento / entregador'}</dt><dd>{money(record.fee)}</dd></div>
   <div><dt>Devolução pelo pagamento original</dt><dd>{money(record.cashRefund)}</dd></div>
   <div><dt>Saldo devolvido ao Cartão Porto Prime</dt><dd>{money(record.creditRefund)}</dd></div>
  </dl>
  {record.returnStatus==='PENDING_VERIFICATION'&&<div>
   <h4>Verificar se houve retirada</h4>
   <p>A taxa de 50% está bloqueada. Antes de liberar, confira com a equipe e com o motoboy se nenhum produto saiu da distribuidora. Se houver dúvida, exija a devolução.</p>
   <button type="button" disabled={busy} onClick={()=>{if(confirmNoPickup){void act(`/admin/cancellations/${record.id}/pickup/confirm-none`);return;}setConfirmNoPickup(true);setConfirmRequire(false);}}>{confirmNoPickup?'Confirmar definitivamente que não houve retirada':'Confirmar que não houve retirada'}</button>
   {confirmNoPickup&&<p>Esta confirmação libera a taxa na carteira do motoboy. Confira o estoque antes de prosseguir.</p>}
   <button type="button" disabled={busy} onClick={()=>{if(confirmRequire){void act(`/admin/cancellations/${record.id}/pickup/require-return`);return;}setConfirmRequire(true);setConfirmNoPickup(false);}}>{confirmRequire?'Confirmar exigência de retorno':'Exigir retorno dos produtos'}</button>
   {confirmRequire&&<p>O motoboy entrará em modo retorno e o repasse seguirá bloqueado até a conferência da devolução.</p>}
  </div>}
  {returning&&<div>
   <h4>Retorno dos produtos</h4>
   <p>{record.returnStatus==='ARRIVED'?'Motoboy chegou: confira os produtos antes de confirmar.':record.returnStatus==='IN_TRANSIT'?'Motoboy retornando à distribuidora.':'Aguardando início da devolução.'}</p>
   <button type="button" disabled={busy||record.returnStatus!=='ARRIVED'} onClick={()=>{if(!confirmReturn){setConfirmReturn(true);return;}void act(`/admin/cancellations/${record.id}/return/confirm`);}}>{confirmReturn?'Confirmar recebimento dos produtos agora':'Registrar recebimento dos produtos'}</button>
   {confirmReturn&&<p>Confira os produtos recebidos. A confirmação encerra o retorno, credita a taxa na carteira do motoboy e libera novas entregas.</p>}
  </div>}
  {record.returnStatus==='CONFIRMED'&&<p>Produtos devolvidos · recebimento confirmado pela distribuidora.</p>}
  {record.returnStatus==='NO_PICKUP_CONFIRMED'&&<p>Ausência de retirada confirmada · taxa liberada após conferência administrativa.</p>}
  {record.stripeRefundId&&<small>Referência do reembolso: {record.stripeRefundId}</small>}
  {record.lastError&&<p role="status">{record.lastError}</p>}
  {error&&<p role="alert">{error}</p>}
  {record.status!=='COMPLETED'&&<button type="button" disabled={busy} onClick={()=>void act(`/admin/cancellations/${record.id}/retry`)}><RotateCcw size={14}/>{busy?'Verificando…':'Verificar reembolso'}</button>}
 </section>;
}
