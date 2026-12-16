'use client';
import {useEffect,useState} from 'react';
import {BadgeCheck,CalendarDays,CheckCheck,Clock3,Copy,Landmark,MessageCircle,ShieldCheck,Wallet} from 'lucide-react';
import './prime-manual-pix-modal.css';

type Stage='PROCESSING'|'PAID'|'REJECTED'|string;
type Props={
 stage:Stage; name:string; amount:number; pixType:string; pixKey:string; requestId:string;
 message:string; onMessageChange:(text:string)=>void;
 reason:string; onReasonChange:(text:string)=>void;
 reference:string; onReferenceChange:(text:string)=>void;
 receiptUrl:string; onReceiptUrlChange:(text:string)=>void;
 notify:boolean; onNotifyChange:(enabled:boolean)=>void;
 bankTransferConfirmed:boolean; onBankTransferConfirmedChange:(confirmed:boolean)=>void;
 onCopy:()=>void;
};

const money=(n:number)=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dateText=(date:Date)=>date.toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'});
function nextWeekday(){const d=new Date();d.setDate(d.getDate()+1);while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1);return d;}
function messageFor(key:string,when:string){
 switch(key){
  case 'today':return 'Seu saque foi aprovado. A previsão é realizar o Pix até o fim do dia de hoje.';
  case 'today18':return 'Seu saque foi aprovado. A previsão é realizar o Pix até as 18h de hoje.';
  case 'next':return 'Seu saque foi aprovado. A previsão é realizar o Pix no próximo dia útil ('+dateText(nextWeekday())+').';
  case 'custom':return when?'Seu saque foi aprovado. A previsão é realizar o Pix até '+new Date(when+'T12:00:00').toLocaleDateString('pt-BR')+'.':'Seu saque foi aprovado. Informaremos a previsão de pagamento em breve.';
  case 'approved':return 'Seu saque foi aprovado e está aguardando pagamento manual por Pix.';
  case 'checking':return 'Recebemos sua solicitação e estamos conferindo os dados de pagamento.';
  case 'paid':return 'Seu Pix foi realizado e o pagamento do saque foi registrado. Confira sua conta bancária.';
  case 'paidreceipt':return 'Seu Pix foi realizado. O comprovante será disponibilizado no histórico do saque.';
  case 'rejected':return 'Sua solicitação de saque foi rejeitada. O valor reservado será devolvido à sua carteira.';
  case 'pixerror':return 'Não foi possível concluir o saque. Confira sua chave Pix e solicite novamente após a atualização.';
  default:return '';
 }
}
const reasons:Record<string,readonly [string,string][]> = {
 PROCESSING:[
  ['approval','Saque aprovado após conferência dos dados'],
  ['scheduled','Pagamento manual programado no prazo informado'],
  ['verified','Chave Pix e saldo conferidos pelo financeiro'],
 ],
 PAID:[
  ['confirmed','Pix realizado e conferido no extrato do banco'],
  ['receipt','Comprovante bancário e valor verificados'],
  ['settled','Transferência bancária concluída e identificada'],
 ],
 REJECTED:[
  ['invalid','Dados Pix precisam de correção'],
  ['inconsistent','Informações da solicitação inconsistentes'],
  ['reversal','Saque rejeitado e reserva devolvida à carteira'],
 ],
};
const templates={
 PROCESSING:[
  ['today','Aprovado · pagamento hoje'],
  ['today18','Aprovado · até as 18h'],
  ['next','Aprovado · próximo dia útil'],
  ['custom','Aprovado · escolher data'],
  ['approved','Aprovado · aguardando pagamento'],
  ['checking','Dados Pix em conferência'],
 ],
 PAID:[
  ['paid','Pagamento realizado'],
  ['paidreceipt','Pagamento realizado · comprovante'],
 ],
 REJECTED:[
  ['rejected','Saque rejeitado · saldo devolvido'],
  ['pixerror','Saque rejeitado · corrigir chave Pix'],
 ],
} as const;

export default function PrimeManualPixModal({stage,name,amount,pixType,pixKey,requestId,message,onMessageChange,reason,onReasonChange,reference,onReferenceChange,receiptUrl,onReceiptUrlChange,notify,onNotifyChange,bankTransferConfirmed,onBankTransferConfirmedChange,onCopy}:Props){
 const [choice,setChoice]=useState('');
 const [reasonChoice,setReasonChoice]=useState('');
 const [receiptChoice,setReceiptChoice]=useState('');
 const [customDate,setCustomDate]=useState('');
 const choices=stage==='PROCESSING'?templates.PROCESSING:stage==='PAID'?templates.PAID:templates.REJECTED;
 useEffect(()=>{
  if(message.trim())return;
  const defaultKey=stage==='PROCESSING'?'approved':stage==='PAID'?'paid':'rejected';
  onMessageChange(messageFor(defaultKey,''));
 },[stage,message,onMessageChange]);
 const updateChoice=(key:string)=>{setChoice(key);onMessageChange(messageFor(key,customDate));};
 const status=stage==='PROCESSING'?'Aprovação manual':stage==='PAID'?'Confirmação de pagamento':'Rejeição de saque';
 const isPaid=stage==='PAID';
 return <div className="ppManualPix">
   <div className="ppManualPix__hero">
    <div className="ppManualPix__heroTop"><span className="ppManualPix__eyebrow"><Wallet size={14}/> PORTO PRIME FINANCEIRO</span><span className={'ppManualPix__tag '+(isPaid?'ppManualPix__tag--paid':'')}>{isPaid?<CheckCheck size={14}/>:<Clock3 size={14}/>} {status}</span></div>
    <div className="ppManualPix__heroBody"><div><span className="ppManualPix__kicker">Valor do repasse</span><strong>{money(amount)}</strong><small>Solicitação #{requestId.slice(-8).toUpperCase()}</small></div><div className="ppManualPix__heroIcon">{isPaid?<BadgeCheck size={30}/>:<Landmark size={30}/>}</div></div>
   </div>
   <div className="ppManualPix__section">
    <div className="ppManualPix__sectionTitle"><ShieldCheck size={18}/><span>Dados para conferência</span></div>
    <div className="ppManualPix__beneficiary"><span>Beneficiário</span><strong>{name||'Motoboy cadastrado'}</strong></div>
    <div className="ppManualPix__key"><div><span>Chave Pix · {pixType||'cadastrada'}</span><strong title={pixKey}>{pixKey||'Não informada'}</strong></div><button type="button" onClick={onCopy}><Copy size={15}/> Copiar</button></div>
    <p className="ppManualPix__micro">Confira o nome e a chave exibidos pelo seu banco antes de realizar qualquer transferência.</p>
   </div>
   <div className="ppManualPix__section">
    <div className="ppManualPix__sectionTitle"><ShieldCheck size={18}/><span>Registro da operação</span></div>
    <label className="ppManualPix__field">Justificativa pronta para o histórico
     <select value={reasonChoice} onChange={e=>{
      const next=e.target.value;setReasonChoice(next);
      const value=reasons[stage]?.find(item=>item[0]===next)?.[1];
      if(value)onReasonChange(value);
     }}>
      <option value="">Selecionar motivo pronto</option>
      {(reasons[stage]||[]).map(([id,label])=><option key={id} value={id}>{label}</option>)}
     </select>
    </label>
    <label className="ppManualPix__field">Motivo interno <span className="ppManualPix__required">Obrigatório</span>
     <textarea required minLength={3} maxLength={500} rows={2}
       value={reason} onChange={e=>{setReasonChoice('');onReasonChange(e.target.value)}}
       placeholder="Selecione uma justificativa acima ou descreva o motivo da operação." />
    </label>
    {isPaid&&<div className="ppManualPix__bank">
     <div className="ppManualPix__sectionTitle"><Landmark size={18}/><span>Dados reais da transferência</span></div>
     <label className="ppManualPix__field">Identificador bancário <span className="ppManualPix__required">Obrigatório</span>
      <input required minLength={3} maxLength={120} value={reference} onChange={e=>onReferenceChange(e.target.value)}
        placeholder="Cole a referência real gerada pelo seu banco"/>
     </label>
     <label className="ppManualPix__field">Comprovante
      <select value={receiptChoice|| (receiptUrl?'link':'none')} onChange={e=>{
        setReceiptChoice(e.target.value);
        if(e.target.value==='none')onReceiptUrlChange('');
      }}>
       <option value="none">Não tenho link HTTPS do comprovante</option>
       <option value="link">Informar link HTTPS do comprovante</option>
      </select>
     </label>
     {(receiptChoice|| (receiptUrl?'link':'none'))==='link'&&<label className="ppManualPix__field">Link do comprovante (opcional)
      <input type="url" pattern="https://.*" maxLength={2048} value={receiptUrl}
        onChange={e=>onReceiptUrlChange(e.target.value)} placeholder="https://..."/>
     </label>}
     <p className="ppManualPix__micro">A referência deve ser a da transferência real. Nunca marque como pago apenas por ter aprovado o saque.</p>
    </div>}
   </div>
   <div className="ppManualPix__section">
    <div className="ppManualPix__sectionTitle"><MessageCircle size={18}/><span>Comunicado ao motoboy</span></div>
    <label className="ppManualPix__field">Mensagem pronta
     <select value={choice} onChange={e=>updateChoice(e.target.value)} aria-label="Selecionar mensagem para o motoboy">
      <option value="">Selecione um modelo de comunicado</option>
      {choices.map(([key,title])=><option key={key} value={key}>{title}</option>)}
     </select>
    </label>
    {choice==='custom'&&<label className="ppManualPix__field"><CalendarDays size={16}/> Data prevista do Pix
     <input type="date" min={new Date().toLocaleDateString('en-CA')} value={customDate} onChange={e=>{setCustomDate(e.target.value);onMessageChange(messageFor('custom',e.target.value));}}/>
    </label>}
    <label className="ppManualPix__field">Mensagem personalizada
     <textarea maxLength={320} rows={3} value={message} onChange={e=>{setChoice('');onMessageChange(e.target.value);}} placeholder="Escreva a mensagem que o motoboy verá no aplicativo..." aria-label="Mensagem para o motoboy"/>
    </label>
    <label className="ppManualPix__notify"><input type="checkbox" checked={notify} onChange={e=>onNotifyChange(e.target.checked)}/><span><strong>Enviar atualização ao motoboy</strong><small>O comunicado ficará disponível no histórico do saque. A carteira será atualizada pelo sistema.</small></span></label>
    {isPaid&&<label className="ppManualPix__confirmation"><input type="checkbox" checked={bankTransferConfirmed} onChange={e=>onBankTransferConfirmedChange(e.target.checked)} required/><span><strong>Confirmação obrigatória do pagamento</strong><small>Já realizei o Pix no banco e conferi o nome do beneficiário, o valor e a chave Pix. Este registro não envia dinheiro.</small></span></label>}
    {stage==='PROCESSING'&&<p className="ppManualPix__micro"><Clock3 size={13}/> O prazo selecionado é uma previsão. A aprovação não executa o Pix.</p>}
   </div>
 </div>;
}
