"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {MessageCircle,Send,Search,Headphones,CheckCheck,ArrowLeft,RefreshCw,Inbox,Clock,Bike,Handshake,UserRound,Bell,BellRing,Volume2,VolumeX,X,CheckCircle2,RotateCcw,Sparkles} from "lucide-react";
import {displayMessage} from "./ui-messages";
import "./support-center.css";
import PublicSupportCenter from "./public-support-center";
type Message={id:string;text:string;senderRole:string;createdAt:string};
type Thread={id:string;subject:string;category:string;status:string;ownerRole:string;orderId?:string;updatedAt:string;owner?:{name:string};messages:Message[];olderCursor?:string|null};
type Request=(path:string,method?:string,body?:unknown)=>Promise<any>;
const statuses:Record<string,string>={OPEN:"Aguardando atendimento",IN_PROGRESS:"Em atendimento",RESOLVED:"Resolvido"};
const roles:Record<string,string>={CUSTOMER:"Cliente",COURIER:"Motoboy",PARTNER:"Parceiro"};
const time=(value:string)=>new Date(value).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});

const quickReplies:Record<string,{label:string;text:string}[]>={
 CUSTOMER:[
 {label:"Boas-vindas",text:"Olá! Sou da equipe Porto Prime. Vou ajudar você com seu pedido. Pode me contar o que aconteceu?"},
 {label:"Endereço",text:"Pode confirmar o endereço, número e um ponto de referência? Assim conseguimos orientar a entrega com mais precisão."},
 {label:"Localizar entregador",text:"Vamos verificar o andamento da entrega com o motoboy responsável e retornar por aqui assim que tivermos a confirmação."},
 {label:"Atraso",text:"Entendemos sua preocupação com o prazo. Estamos verificando o andamento do pedido para informar uma previsão atualizada."},
 {label:"Produto indisponível",text:"Vamos conferir o item informado. Se ele estiver indisponível, você poderá escolher a alternativa apresentada no acompanhamento do pedido."},
 {label:"Produto recebido",text:"Pode informar qual item apresentou problema e descrever o que recebeu? Vamos verificar e orientar os próximos passos."},
 {label:"Pagamento",text:"Vamos conferir o status do pagamento do seu pedido. Por segurança, não envie dados completos do cartão, senha ou código de segurança."},
 {label:"Reembolso",text:"Vamos verificar o reembolso do item informado. Após a confirmação, o prazo de devolução depende da instituição responsável pelo pagamento."},
 {label:"Cartão Porto Prime",text:"Você pode consultar o saldo na área Cartão Porto Prime e escolher quando utilizá-lo no checkout da próxima compra."},
 {label:"Encerramento",text:"Posso ajudar em mais alguma coisa? Se estiver tudo resolvido, encerraremos este atendimento mantendo o histórico disponível."}],
 COURIER:[
 {label:"Boas-vindas",text:"Olá! Equipe Porto Prime por aqui. Conte o que está acontecendo com sua entrega para ajudarmos você."},
 {label:"Retirada",text:"Informe o número do pedido e o que está acontecendo no ponto de retirada. Vamos verificar com a operação."},
 {label:"Ponto de encontro",text:"Confirme o endereço e um ponto de referência. Tente combinar a chegada pelo chat com o cliente; se não resolver, seguimos ajudando por aqui."},
 {label:"Cliente sem contato",text:"Informe onde você está e quais tentativas de contato realizou. Vamos verificar a situação antes de orientar o próximo passo."},
 {label:"Imprevisto",text:"Priorize sua segurança. Informe o número do pedido e descreva o imprevisto quando puder, para a operação avaliar como continuar o atendimento."},
 {label:"Confirmação de entrega",text:"Verifique a confirmação disponível no aplicativo. Se houver dificuldade para concluir, informe o pedido e a mensagem apresentada, sem enviar senhas."},
 {label:"Ganhos",text:"Vamos conferir o pedido e a movimentação correspondente na sua carteira. Informe a entrega e o valor que deseja verificar."},
 {label:"Saque / Pix",text:"Informe qual solicitação de saque deseja consultar. Vamos verificar o status e os dados cadastrados, sem solicitar senha ou código bancário."},
 {label:"Cadastro / documentos",text:"Informe qual dado ou documento precisa de revisão. Vamos verificar o cadastro e orientar a atualização necessária."},
 {label:"Encerramento",text:"Conseguimos resolver sua solicitação? Se não houver outra pendência, encerraremos o atendimento preservando o histórico."}],
 PARTNER:[
 {label:"Boas-vindas",text:"Olá! Bem-vindo ao suporte de parceiros Porto Prime. Como podemos ajudar com suas indicações ou sua conta?"},
 {label:"QR code / link",text:"No painel do parceiro, você encontra seu QR code e link exclusivo de indicação. Informe qual deles está apresentando dificuldade para verificarmos."},
 {label:"Indicação não registrada",text:"Informe o pedido ou os detalhes da indicação que deseja conferir. Vamos verificar o vínculo com seu link de parceiro."},
 {label:"Comissão",text:"A comissão é creditada após a conclusão da entrega, conforme as condições do seu cadastro. Informe o pedido que deseja verificar."},
 {label:"Valor de comissão",text:"Vamos consultar a configuração de comissão do seu perfil e os detalhes da indicação para esclarecer o valor recebido."},
 {label:"Carteira",text:"Informe a movimentação ou saldo que deseja conferir. Vamos analisar os registros da sua carteira."},
 {label:"Saque",text:"Informe a solicitação de saque que deseja acompanhar. Vamos verificar o status e retornar por este atendimento."},
 {label:"Cadastro",text:"Informe o dado que deseja atualizar ou a pendência do cadastro. A equipe verificará os próximos passos."},
 {label:"Divulgação",text:"Compartilhe sempre seu link ou QR code exclusivo para que os pedidos elegíveis possam ser vinculados à sua indicação."},
 {label:"Encerramento",text:"Podemos ajudar com mais alguma questão? Se estiver resolvido, encerraremos este ticket mantendo o histórico disponível."}]
};
const roleNames:Record<string,string>={CUSTOMER:"Clientes",COURIER:"Motoboys",PARTNER:"Parceiros"};
const seenMessages=new Set<string>();
const unreadThreads=new Map<string,string>();
function publishUnread(){window.dispatchEvent(new CustomEvent("porto.support.unread",{detail:Object.fromEntries(unreadThreads)}))}
function markRead(id:string){unreadThreads.delete(id);publishUnread()}

export function SupportAlerts({onOpen}:{onOpen:()=>void}){
 const [notice,setNotice]=useState<{id:string;role:string}|null>(null),[count,setCount]=useState(0),[sound,setSound]=useState(false),[desktop,setDesktop]=useState(false);
 const openRef=useRef(onOpen);openRef.current=onOpen;
 const audio=useRef<AudioContext|null>(null),lastTone=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{const handle=(event:Event)=>{const data=(event as CustomEvent).detail;if(data?.kind!=="message"||data.senderRole==="ADMIN"||!data.threadId)return;const key=`${data.threadId}:${data.at||""}`;if(seenMessages.has(key))return;seenMessages.add(key);if(seenMessages.size>2000)seenMessages.delete(seenMessages.values().next().value!);const role=data.senderRole;unreadThreads.set(data.threadId,role);publishUnread();setNotice({id:data.threadId,role});if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>setNotice(null),12000);
 if(sound&&audio.current&&Date.now()-lastTone.current>1200){lastTone.current=Date.now();const context=audio.current;void context.resume().then(()=>{for(const [i,f] of [660,880].entries()){const o=context.createOscillator(),gain=context.createGain();o.type="sine";o.frequency.value=f;const start=context.currentTime+i*.11;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.06,start+.015);gain.gain.exponentialRampToValueAtTime(.001,start+.15);o.connect(gain);gain.connect(context.destination);o.start(start);o.stop(start+.16)}}).catch(()=>{})}
 if(desktop&&"Notification" in window&&Notification.permission==="granted"&&document.hidden){const n=new Notification(`Porto Prime · ${roleNames[role]||(role==="GUEST"?"Sem login e comercial":"Suporte")}`,{body:"Nova mensagem na central de atendimento",tag:data.threadId});n.onclick=()=>{window.focus();sessionStorage.setItem("pp_support_open",JSON.stringify({id:data.threadId,role}));openRef.current();window.dispatchEvent(new Event("porto.support.open"));n.close()};}
 };const update=()=>setCount(unreadThreads.size);window.addEventListener("porto.support.updated",handle);window.addEventListener("porto.support.unread",update);update();return()=>{window.removeEventListener("porto.support.updated",handle);window.removeEventListener("porto.support.unread",update);if(timer.current)clearTimeout(timer.current)}},[sound,desktop]);
 useEffect(()=>()=>{void audio.current?.close()},[]);
 return <div className="supportGlobalAlerts"><div className="supportAlertControls"><button title="Abrir central de suporte" onClick={()=>onOpen()}><Bell size={16}/><span>Suporte{count?` · ${count}`:""}</span></button><button aria-pressed={sound} title={sound?"Silenciar som do suporte":"Ativar som do suporte"} onClick={()=>{if(!sound){audio.current??=new AudioContext();void audio.current.resume().catch(()=>{})}setSound(v=>!v)}}>{sound?<Volume2 size={16}/>:<VolumeX size={16}/>}</button><button aria-pressed={desktop} title="Notificações do navegador" onClick={async()=>{if(!("Notification" in window))return;const permission=await Notification.requestPermission();setDesktop(permission==="granted"&&!desktop)}}><BellRing size={16}/></button></div>{notice&&<div className="supportArrival" role="status"><span className="supportArrivalIcon"><MessageCircle size={20}/></span><div><b>Nova mensagem · {roleNames[notice.role]||(notice.role==="GUEST"?"Sem login e comercial":"Suporte")}</b><small>Há uma conversa aguardando sua atenção.</small></div><button onClick={()=>{sessionStorage.setItem("pp_support_open",JSON.stringify(notice));openRef.current();window.dispatchEvent(new Event("porto.support.open"));setNotice(null)}}>Atender</button><button aria-label="Dispensar aviso" onClick={()=>setNotice(null)}><X size={16}/></button></div>}</div>;
}

function AccountSupportCenter({request}:{request:Request}){
 const [rows,setRows]=useState<Thread[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(0),[role,setRole]=useState("CUSTOMER"),[status,setStatus]=useState(""),[search,setSearch]=useState(""),[query,setQuery]=useState(""),[selected,setSelected]=useState<string|null>(null),[thread,setThread]=useState<Thread|null>(null),[draft,setDraft]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[sending,setSending]=useState(false),[pendingStatus,setPendingStatus]=useState(false);
 const [unread,setUnread]=useState<Record<string,string>>({}),[replyChoice,setReplyChoice]=useState("");
 const requestRef=useRef(request);requestRef.current=request;
 const listGeneration=useRef(0),detailGeneration=useRef(0),end=useRef<HTMLDivElement>(null),pendingSend=useRef<{id:string;text:string;requestId:string}|null>(null),sendLock=useRef(false);
 useEffect(()=>{const update=(e:Event)=>setUnread((e as CustomEvent).detail||{});const open=()=>{try{const raw=sessionStorage.getItem("pp_support_open");if(!raw)return;const value=JSON.parse(raw);if(value.role==="GUEST")return;sessionStorage.removeItem("pp_support_open");if(roleNames[value.role]){setRole(value.role);setPage(0);setSearch("");setQuery("");setStatus("");setSelected(value.id)}}catch{}};setUnread(Object.fromEntries(unreadThreads));window.addEventListener("porto.support.unread",update);window.addEventListener("porto.support.open",open);open();return()=>{window.removeEventListener("porto.support.unread",update);window.removeEventListener("porto.support.open",open)}},[]);
 useEffect(()=>{if(selected)markRead(selected);setReplyChoice("")},[selected,thread?.messages.at(-1)?.id]);
 useEffect(()=>{const timer=setTimeout(()=>{setQuery(search);setPage(0)},300);return()=>clearTimeout(timer)},[search]);
 const load=useCallback(async()=>{const version=++listGeneration.current;try{const result=await requestRef.current(`/support/admin?${new URLSearchParams({role,status,search:query,page:String(page)})}`);if(version===listGeneration.current){setRows(result.rows);setTotal(result.total);setError("")}}catch(e){if(version===listGeneration.current)setError(displayMessage(e instanceof Error?e.message:"Não foi possível atualizar o atendimento"))}finally{if(version===listGeneration.current)setLoading(false)}},[role,status,query,page]);
 const detail=useCallback(async()=>{if(!selected)return;const version=++detailGeneration.current;try{const result=await requestRef.current(`/support/threads/${selected}`);if(version===detailGeneration.current)setThread(current=>{if(!current||current.id!==result.id)return result;const byId=new Map<string,Message>();[...current.messages,...result.messages].forEach(m=>byId.set(m.id,m));return {...result,messages:[...byId.values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id)),olderCursor:current.olderCursor}})}catch(e){if(version===detailGeneration.current)setError(displayMessage(e instanceof Error?e.message:"Não foi possível abrir a conversa"))}},[selected]);
 useEffect(()=>{setLoading(true);void load();return()=>{listGeneration.current++}},[load]);
 useEffect(()=>{setThread(null);setDraft("");setReplyChoice("");pendingSend.current=null;void detail();return()=>{detailGeneration.current++}},[detail]);
 useEffect(()=>{const refresh=()=>{void load();void detail()};let timer:ReturnType<typeof setTimeout>|undefined;const update=()=>{clearTimeout(timer);timer=setTimeout(refresh,150)};window.addEventListener("porto.support.updated",update);window.addEventListener("focus",refresh);const fallback=setInterval(refresh,15000);return()=>{clearTimeout(timer);clearInterval(fallback);window.removeEventListener("porto.support.updated",update);window.removeEventListener("focus",refresh)}},[load,detail]);
 useEffect(()=>{end.current?.scrollIntoView({block:"nearest",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})},[thread?.id,thread?.messages.at(-1)?.id]);
 async function send(){if(!selected||!draft.trim()||sendLock.current)return;const text=draft.trim(),id=selected;sendLock.current=true;setSending(true);setError("");if(!pendingSend.current||pendingSend.current.id!==id||pendingSend.current.text!==text)pendingSend.current={id,text,requestId:crypto.randomUUID()};try{await requestRef.current(`/support/threads/${id}/messages`,"POST",pendingSend.current);setDraft("");pendingSend.current=null;await Promise.all([detail(),load()])}catch(e){setError(displayMessage(e instanceof Error?e.message:"Não foi possível enviar. Sua mensagem foi preservada."))}finally{sendLock.current=false;setSending(false)}}
 async function finishClosure(protocol?:Thread) {
   if(pendingStatus || sending) return;
   const email = protocol ? '' : window.prompt('E-mail cadastrado do titular que solicitou a exclusão por e-mail. Continue apenas após verificar a identidade do solicitante.')?.trim();
   if(!protocol && !email) return;
   const target = protocol ? (protocol.owner?.name || protocol.id) : email;
   if(!window.confirm('Concluir a exclusão definitiva de '+target+'? Os dados pessoais do perfil serão removidos e as sessões revogadas. Esta ação é irreversível.')) return;
   setPendingStatus(true);
   try {
     const result = await requestRef.current('/support/admin/account-closure','POST',
       protocol ? {threadId:protocol.id,confirm:true} : {verifiedEmail:email,confirm:true});
     if(!result?.completed) throw new Error('A API não confirmou a exclusão.');
     setSelected(null);setThread(null);await load();
     window.alert('Exclusão concluída.');
   } catch(e) { setError(e instanceof Error ? e.message : 'Não foi possível concluir a exclusão.'); }
   finally { setPendingStatus(false); }
 }
 async function changeStatus(value:string){if(!selected||pendingStatus)return;setPendingStatus(true);try{await requestRef.current(`/support/threads/${selected}/status`,"PATCH",{status:value});await Promise.all([detail(),load()])}catch(e){setError(displayMessage(e instanceof Error?e.message:"Não foi possível alterar o status"))}finally{setPendingStatus(false)}}
 async function older(){if(!thread?.olderCursor)return;const id=thread.id;try{const result=await requestRef.current(`/support/threads/${id}?before=${thread.olderCursor}`);setThread(current=>current?.id===id?{...current,messages:[...result.messages,...current.messages],olderCursor:result.olderCursor}:current)}catch{setError("Não foi possível carregar as mensagens anteriores.")}}
 return <section className="supportWorkspace supportRush">
  <div className="supportHero"><div><span className="supportEyebrow"><Headphones size={15}/> CENTRAL DE RELACIONAMENTO</span><h2>Cada conversa no lugar certo.</h2><p>Três filas independentes. Respostas rápidas. Uma operação mais tranquila.</p></div><div className="supportHeroMark"><MessageCircle size={34}/><span>Conexão direta<br/><b>Histórico preservado</b></span></div></div>
  <div className="supportRoleTabs" role="tablist" aria-label="Filas de suporte">{Object.entries(roleNames).map(([value,label])=>{const Icon=value==="CUSTOMER"?UserRound:value==="COURIER"?Bike:Handshake;const waiting=Object.values(unread).filter(r=>r===value).length;return <button key={value} role="tab" aria-selected={role===value} disabled={sending||pendingStatus} className={role===value?"active":""} onClick={()=>{setRole(value);setSelected(null);setRows([]);setPage(0);setSearch("");setQuery("")}}><span><Icon size={21}/><b>{label}</b></span><small>{value==="PARTNER"?"Tickets e indicações":value==="COURIER"?"Entregas e carteira":"Pedidos e experiência"}</small>{waiting>0&&<em>{waiting} com novidade</em>}</button>})}</div>
  <div className="supportToolbar"><button type="button" disabled={pendingStatus||sending} onClick={()=>void finishClosure()}>Exclusão solicitada por e-mail</button><label><Search size={17}/><input aria-label="Buscar atendimentos" placeholder="Nome, pedido ou assunto" value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Status dos atendimentos" value={status} onChange={e=>{setStatus(e.target.value);setPage(0)}}><option value="">Todos os status</option>{Object.entries(statuses).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select><button aria-label="Atualizar atendimentos" onClick={()=>{void load();void detail()}}><RefreshCw size={17}/></button></div>
  {error&&<div className="supportError" role="alert">{error}</div>}
  <div className={`supportDesk ${selected?"hasConversation":""}`}>
   <div className="supportQueue"><div className="supportQueueTitle"><b>{roleNames[role]} · atendimentos</b><span>{total}</span></div><div className="supportQueueRows" aria-busy={loading}>
    {loading&&!rows.length?[1,2,3,4].map(x=><div className="supportSkeleton" key={x}/>):!rows.length?<div className="supportEmpty"><Inbox size={32}/><b>Nenhum atendimento aqui</b><p>As novas conversas e os tickets aparecem nesta central.</p></div>:rows.map(t=>{const RoleIcon=t.ownerRole==="COURIER"?Bike:t.ownerRole==="PARTNER"?Handshake:UserRound;return <button key={t.id} disabled={sending||pendingStatus} className={`supportQueueItem ${selected===t.id?"selected":""}`} onClick={()=>setSelected(t.id)} aria-pressed={selected===t.id}><span className="supportAvatar"><RoleIcon size={20}/></span><div><span className="supportQueueName"><b>{t.owner?.name||roles[t.ownerRole]}</b><time>{time(t.updatedAt)}</time></span><strong>{unread[t.id]&&<i className="supportUnreadDot" aria-label="Nova mensagem"/>}{t.subject}</strong><p>{t.messages[0]?.text||t.category}</p><span className="supportQueueMeta"><small>{roles[t.ownerRole]} · #{t.id.slice(-7).toUpperCase()}</small><em data-status={t.status}>{statuses[t.status]}</em></span></div></button>})}
    </div><div className="supportPagination"><button disabled={!page} onClick={()=>setPage(p=>p-1)}>Anterior</button><span>{page+1} / {Math.max(1,Math.ceil(total/100))}</span><button disabled={(page+1)*100>=total} onClick={()=>setPage(p=>p+1)}>Próxima</button></div></div>
   <div className="supportConversation">{!selected?<div className="supportWelcome"><div><Headphones size={40}/></div><h3>Conexões que resolvem.</h3><p>Escolha um atendimento para consultar o histórico, responder e acompanhar a resolução.</p><span><Clock size={15}/> Respostas e status sincronizados no aplicativo</span></div>:!thread?<div className="supportWelcome" role="status"><RefreshCw size={28}/><p>Abrindo conversa…</p></div>:<>
    <div className="supportConversationHeader"><button className="supportMobileBack" aria-label="Voltar aos atendimentos" onClick={()=>setSelected(null)}><ArrowLeft size={18}/></button><div><small>{roles[thread.ownerRole]} · #{thread.id.slice(-7).toUpperCase()}</small><h3>{thread.owner?.name||"Conta removida"}</h3><p>{thread.subject}</p></div><label>Status<select disabled={pendingStatus||sending} value={thread.status} onChange={e=>void changeStatus(e.target.value)}>{Object.entries(statuses).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label></div>
    <div className="supportLifecycle">{thread.subject==='Solicitação de exclusão de conta' && <button disabled={pendingStatus||sending} onClick={()=>void finishClosure(thread)}>Concluir exclusão da conta</button>}<span data-status={thread.status}>{statuses[thread.status]}</span>{thread.status!=="IN_PROGRESS"&&thread.status!=="RESOLVED"&&<button disabled={pendingStatus||sending} onClick={()=>void changeStatus("IN_PROGRESS")}><Headphones size={15}/> Iniciar atendimento</button>}{thread.status!=="RESOLVED"?<button disabled={pendingStatus||sending} onClick={()=>void changeStatus("RESOLVED")}><CheckCircle2 size={15}/> Encerrar atendimento</button>:<button disabled={pendingStatus||sending} onClick={()=>void changeStatus("OPEN")}><RotateCcw size={15}/> Reabrir atendimento</button>}<button disabled={sending||pendingStatus} onClick={()=>setSelected(null)}><X size={15}/> Fechar conversa</button></div>
    <div className="supportContext"><span>{thread.category}</span>{thread.orderId&&<span>Pedido #{thread.orderId.slice(-8).toUpperCase()}</span>}</div>
    <div className="supportMessages" role="log" aria-label="Histórico de mensagens" aria-live="polite">{thread.olderCursor&&<button className="supportOlder" onClick={()=>void older()}>Carregar mensagens anteriores</button>}{thread.messages.map(m=><div className={`supportBubble ${m.senderRole==="ADMIN"?"admin":""}`} key={m.id}><small>{m.senderRole==="ADMIN"?"Equipe Porto Prime":thread.owner?.name}</small>{m.text.startsWith("Encaminhado da conversa da entrega\n")?<><span className="supportEscalationLabel"><Headphones size={13}/> Encaminhado da entrega</span><p>{m.text.split("\n\nContexto recente:\n")[0].replace("Encaminhado da conversa da entrega\n","")}</p><details className="supportDeliveryContext"><summary>Conversa entre cliente e motoboy</summary><p>{m.text.split("\n\nContexto recente:\n")[1]||"Sem mensagens anteriores."}</p></details></>:<p>{m.text}</p>}<time>{time(m.createdAt)}{m.senderRole==="ADMIN"&&<CheckCheck size={12} aria-label="Mensagem salva"/>}</time></div>)}<div ref={end}/></div>
    <form className="supportComposer" onSubmit={e=>{e.preventDefault();void send()}}><div className="supportQuickReplies"><span><Sparkles size={14}/> Respostas prontas</span><select aria-label="Selecionar resposta pronta" value={replyChoice} disabled={sending} onChange={e=>{setReplyChoice(e.target.value);const value=quickReplies[thread.ownerRole]?.find(r=>r.label===e.target.value);if(value)setDraft(value.text)}}><option value="">Escolha um assunto…</option>{(quickReplies[thread.ownerRole]||[]).map(r=><option key={r.label} value={r.label}>{r.label}</option>)}</select><small>Revise e personalize antes de enviar.</small></div><label htmlFor="supportReply">Responder {thread.status==="RESOLVED"?"e reabrir atendimento":"ao atendimento"}</label><div><textarea id="supportReply" maxLength={4000} rows={2} placeholder="Escreva uma resposta clara e acolhedora…" value={draft} onChange={e=>setDraft(e.target.value)} disabled={sending}/><button type="submit" disabled={sending||!draft.trim()}><Send size={18}/><span>{sending?"Enviando…":"Enviar"}</span></button></div><small>O histórico permanece disponível. Enviar uma resposta inicia o atendimento.</small></form>
   </>}</div>
  </div>
 </section>;
}


export default function SupportCenter({request}:{request:Request}){
 const [channel,setChannel]=useState<'ACCOUNT'|'PUBLIC'>('ACCOUNT'),[publicId,setPublicId]=useState<string>();
 const [publicUnread,setPublicUnread]=useState(0);
 useEffect(()=>{
  const open=()=>{try{const raw=sessionStorage.getItem('pp_support_open');if(!raw)return;const notice=JSON.parse(raw);if(notice.role==='GUEST'){setChannel('PUBLIC');setPublicId(notice.id);sessionStorage.removeItem('pp_support_open')}else setChannel('ACCOUNT')}catch{}};
  const unread=()=>setPublicUnread([...unreadThreads.values()].filter(role=>role==='GUEST').length);
  window.addEventListener('porto.support.open',open);window.addEventListener('porto.support.unread',unread);open();unread();
  return()=>{window.removeEventListener('porto.support.open',open);window.removeEventListener('porto.support.unread',unread)};
 },[]);
 return <><div className="supportChannelTabs" role="group" aria-label="Origem dos atendimentos"><button aria-pressed={channel==='ACCOUNT'} onClick={()=>setChannel('ACCOUNT')}><b>Contas cadastradas</b><small>Clientes, motoboys e parceiros</small></button><button aria-pressed={channel==='PUBLIC'} onClick={()=>setChannel('PUBLIC')}><b>Sem login e comercial{publicUnread?` · ${publicUnread} novos`:''}</b><small>Acesso, dúvidas, parcerias e patrocínios</small></button></div>{channel==='PUBLIC'?<PublicSupportCenter request={request} initialId={publicId} onRead={markRead}/>:<AccountSupportCenter request={request}/>}</>;
}
