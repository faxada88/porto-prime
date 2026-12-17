"use client";
import {useEffect,useRef,useState} from "react";
import {RotateCcw,PackageCheck,ArrowRight} from "lucide-react";
import {orderDisplayNumber} from "./order-display-number";
import {displayMessage} from "./ui-messages";

const stage={
 PENDING_VERIFICATION:"Conferir retirada", REQUIRED:"Aguardando retorno",
 IN_TRANSIT:"A caminho da loja", ARRIVED:"Conferir recebimento",
};
type Pending={
 id:string; orderId:string; returnStatus:keyof typeof stage; courier:string|null; displayNumber:number|null;
 fee:string|number; createdAt:string; alreadyPaid:boolean; items:{id:string;quantity:number;productName:string}[];
};
type Action="require"|"confirm"|"no-pickup";
type Props={api:(path:string,token:string,method?:string)=>Promise<unknown>;token:string;compact:boolean;open:()=>void};
const money=(value:Pending["fee"])=>Number(value).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

function Ticket({row,disabled,submit}:{row:Pending;disabled:boolean;submit:(action:Action)=>void}){
 const [seen,setSeen]=useState<string[]>([]);
 const [checked,setChecked]=useState(false);
 const picking=row.returnStatus==="PENDING_VERIFICATION",arrived=row.returnStatus==="ARRIVED";
 const allChecked=row.items.every(item=>seen.includes(item.id));
 const time=new Date(row.createdAt).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Bahia"});
 return <article className="ppRetTicket">
  <div className="ppRetLine"><span><b>Pedido #{orderDisplayNumber(row)}</b> · {time}</span>
    <span className={picking||arrived?"ppRetTag ppRetAttention":"ppRetTag"}>{stage[row.returnStatus]}</span></div>
  <div className="ppRetLine"><strong>{row.courier||"Conferir entregador"}</strong>
   <span>{row.alreadyPaid?"Crédito anterior":"Taxa retida"} <b>{money(row.fee)}</b></span></div>
  <small>Referência {row.orderId.slice(-8).toUpperCase()}</small>
  <div className="ppRetList">
   {row.items.map(item=><label key={item.id}>
     {arrived&&<input disabled={disabled} type="checkbox" checked={seen.includes(item.id)}
      onChange={e=>setSeen(e.target.checked?[...seen,item.id]:seen.filter(id=>id!==item.id))}/>}
     <span><b>{item.quantity}×</b> {item.productName}</span></label>)}
   {!row.items.length&&<span>Lista indisponível. Confira o pedido original antes de decidir.</span>}
  </div>
  {picking&&<>
    <p>Confira com a expedição se os produtos saíram da loja.</p>
    <button type="button" className="ppRetAction" disabled={disabled||checked} onClick={()=>submit("require")}>Exigir retorno dos produtos</button>
    <label className="ppRetConfirm"><input type="checkbox" checked={checked} disabled={disabled}
      onChange={e=>setChecked(e.target.checked)}/>Conferi que nenhum produto saiu da loja.</label>
    <button type="button" disabled={disabled||!checked} className="ppRetAction ppRetLight"
      onClick={()=>submit("no-pickup")}>Confirmar sem retirada{!row.alreadyPaid&&Number(row.fee)>0?" e liberar "+money(row.fee):""}</button>
  </>}
  {!picking&&!arrived&&<p>O entregador precisa informar a entrega dos produtos na loja. A confirmação ficará disponível em seguida.</p>}
  {arrived&&<>
    <label className="ppRetConfirm"><input type="checkbox" checked={checked&&allChecked} disabled={disabled||!allChecked}
      onChange={e=>setChecked(e.target.checked)}/>Recebi os produtos e conferi todos os itens e quantidades.</label>
    <button type="button" disabled={disabled||!checked||!allChecked} className="ppRetAction" onClick={()=>submit("confirm")}>
      Confirmar recebimento{!row.alreadyPaid&&Number(row.fee)>0?" e liberar "+money(row.fee):""}
    </button>
  </>}
  {row.alreadyPaid&&<p>Já existe um lançamento. Confira o extrato. Nenhum crédito será repetido.</p>}
 </article>;
}

export default function ReturnQueue({api,token,compact,open}:Props){
 const [rows,setRows]=useState<Pending[]|null>(null);
 const [offline,setOffline]=useState(false);
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState("");
 const [failure,setFailure]=useState("");
 const lock=useRef(false);
 const refresh=useRef<()=>void>(()=>{});
 useEffect(()=>{
  let mounted=true,running=false,queued=false;
  async function read(){
   if(!mounted)return;
   if(running){queued=true;return}
   running=true;
   do{
    queued=false;
    try{
     const data=await api("/admin/cancellations/returns",token);
     if(!Array.isArray(data))throw new Error();
     if(mounted&&!queued){setRows(data);setOffline(false)}
    }catch{if(mounted)setOffline(true)}
   }while(queued&&mounted);
   running=false;
  }
  const sync=()=>{void read()};
  refresh.current=sync;
  sync();
  const tick=window.setInterval(()=>{if(!document.hidden&&!running)sync()},5000);
  window.addEventListener("porto.customer.orders",sync);
  window.addEventListener("focus",sync);
  return ()=>{mounted=false;window.clearInterval(tick);window.removeEventListener("porto.customer.orders",sync);window.removeEventListener("focus",sync)};
 },[api,token]);
 async function decide(row:Pending,action:Action){
  if(lock.current||offline)return;
  lock.current=true;setSaving(true);setNotice("");setFailure("");
  try{
   const result=await api("/admin/cancellations/"+encodeURIComponent(row.id)+"/return/"+action,token,"POST") as {id:string;returnStatus:string};
   const expected=action==="require"?"REQUIRED":action==="confirm"?"CONFIRMED":"NO_PICKUP_CONFIRMED";
   if(result?.id!==row.id||result?.returnStatus!==expected)throw new Error("Confira a situação atual antes de continuar.");
   setRows(r=>r?.flatMap<Pending>(v=>v.id!==row.id?[v]:action==="require"?[{...v,returnStatus:"REQUIRED"}]:[])??null);
   setNotice("Pedido #"+orderDisplayNumber(row)+" · "+(action==="require"?"Retorno solicitado.":action==="confirm"?"Recebimento confirmado.":"Sem retirada, conferência concluída."));
   window.dispatchEvent(new CustomEvent("porto.customer.orders",{detail:{orderId:row.orderId}}));
  }catch(e){setFailure(displayMessage(e instanceof Error?e.message:"Confira a conexão e o estado do pedido."))}
  finally{lock.current=false;setSaving(false);refresh.current()}
 }
 if(compact&&!rows?.length&&!offline)return null;
 return <section className="ppRet" aria-label="Conferência de retornos">
  <div className="ppRetLine">
   <div className="ppRetTitle"><PackageCheck size={22}/>Retornos à loja {rows&&<span>{rows.length}</span>}</div>
   {compact?<button type="button" className="ppRetAction" onClick={open}>Ver em Pedidos <ArrowRight size={16}/></button>
    :<button type="button" className="ppRetAction ppRetLight" onClick={()=>refresh.current()}><RotateCcw size={14}/> Atualizar</button>}
  </div>
  {offline&&<p role="alert">Conexão indisponível. Confirmações pausadas até sincronizar.</p>}
  {failure&&<p role="alert">{failure}</p>}
  {notice&&<p role="status">{notice}</p>}
  {!compact&&(!rows&&!offline?<p>Consultando a loja…</p>:rows?.length===0&&!offline?<p>Nenhuma conferência pendente.</p>:
   <div className="ppRetGrid">{rows?.map(r=><Ticket key={r.id+r.returnStatus+JSON.stringify(r.items)} row={r} disabled={saving||offline} submit={action=>void decide(r,action)}/>)}</div>)}
  <style>{`
   .ppRet{border:1px solid #d8e6e4;border-radius:19px;background:#f6faf9;color:#132f40;padding:18px;margin:0 0 20px;font-size:14px;line-height:1.45}
   .ppRet .ppRetLine,.ppRet .ppRetTitle{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
   .ppRet .ppRetTitle{font-weight:750;justify-content:flex-start;font-size:17px;color:#004951}
   .ppRet .ppRetTitle span,.ppRet .ppRetTag{border-radius:20px;background:#deefeb;color:#00584e;font-size:12px;font-weight:700;padding:4px 10px}
   .ppRet .ppRetAttention{background:#fff0cd;color:#735000}
   .ppRet .ppRetGrid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,334px),1fr))}
   .ppRet .ppRetTicket{background:white;border:1px solid #dde8e7;box-shadow:0 4px 14px #19494907;min-width:0;border-radius:15px;margin-top:14px;padding:17px;overflow-wrap:anywhere}
   .ppRet .ppRetTicket .ppRetLine{margin-bottom:8px}
   .ppRet .ppRetList{border-block:1px solid #e6ebef;padding:12px 0;margin:12px 0;display:grid;gap:8px}
   .ppRet label{cursor:pointer;display:flex;align-items:flex-start;gap:9px;line-height:1.5;font-size:14px;color:#173349}
   .ppRet input[type=checkbox]{flex:0 0 18px;width:18px;height:18px;min-height:0;accent-color:#005d5e;margin:1px 0 0}
   .ppRet .ppRetConfirm{margin:15px 0 10px}
   .ppRet .ppRetAction{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:39px;border:1px solid #005158;padding:10px 14px;border-radius:11px;background:#005158;color:white;cursor:pointer;font-size:13px;font-weight:650;white-space:normal;height:auto}
   .ppRet .ppRetTicket button{width:100%}.ppRet .ppRetLight{background:white;color:#004951;border-color:#b5cecc}
   .ppRet .ppRetAction:disabled{cursor:not-allowed;opacity:.5}.ppRet p{color:#405565;font-size:14px;margin:12px 0 5px}
   .ppRet [role=alert]{color:#a72a20}.ppRet [role=status]{color:#006351}
  `}</style>
 </section>;
}
