'use client';
import {Activity,ArrowRight,Bike,CheckCircle2,ClipboardList,Layers3,Package,Search,TrendingUp,Users,Wallet} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import {orderDisplayNumber} from './order-display-number';

type Row=Record<string,any>;
type Props={dash:Row;orders:Row[];pending:Row[];withdrawals:Row[];onOpenOrders:()=>void};
const money=(n:unknown)=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const num=(n:unknown)=>Number(n||0).toLocaleString('pt-BR');
const dateTime=(s:unknown)=>{
 const d=new Date(String(s||''));
 return Number.isNaN(d.getTime())?'—':d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
};
const dateKey=(date:Date)=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const statLabel:Record<string,string>={
 PENDING:'Aguardando conferência',CONFIRMED:'Aguardando conferência',SEARCHING_COURIER:'Buscando motoboy',
 PREPARING:'Em preparação',READY_FOR_PICKUP:'Pronto para retirada',COURIER_ASSIGNED:'Motoboy designado',
 PICKED_UP:'Retirado',OUT_FOR_DELIVERY:'Em rota',DELIVERED:'Entregue',CANCELED:'Cancelado'
};
function Metric({icon:Icon,title,value,description,tone}:{icon:LucideIcon;title:string;value:number;description:string;tone:string}){
 return <article className={'ppRefMetric ppRefMetric--'+tone}>
  <span className="ppRefMetricIcon"><Icon size={22} strokeWidth={1.8}/></span>
  <div className="ppRefMetricText"><h3>{title}</h3><strong>{num(value)}</strong><p>{description}</p></div>
 </article>;
}
export default function AdminReferenceDashboard({dash,orders,pending,withdrawals,onOpenOrders}:Props){
 const awaiting=orders.filter(o=>['PENDING','CONFIRMED'].includes(o.status)).length;
 const searching=orders.filter(o=>o.status==='SEARCHING_COURIER').length;
 const active=orders.filter(o=>['COURIER_ASSIGNED','PICKED_UP','OUT_FOR_DELIVERY'].includes(o.status)).length;
 const finished=orders.filter(o=>o.status==='DELIVERED').length;
 const cancelled=orders.filter(o=>o.status==='CANCELED').length;
 const counted=orders.filter(o=>o.status!=='CANCELED').length;
 const completionPercent=counted>0?Math.round(finished/counted*1000)/10:0;
 const recent=orders.slice().sort((a,b)=>new Date(b.createdAt||0).getTime()-new Date(a.createdAt||0).getTime()).slice(0,5);
 const dates=Array.from({length:7},(_,i)=>{const day=new Date();day.setHours(12,0,0,0);day.setDate(day.getDate()-6+i);return day;});
 const orderBuckets=dates.map(date=>orders.filter(o=>o.createdAt&&dateKey(new Date(o.createdAt))===dateKey(date)).length);
 const paidBuckets=dates.map(date=>orders.filter(o=>o.createdAt&&dateKey(new Date(o.createdAt))===dateKey(date)&&o.paymentStatus==='PAID').reduce((total,o)=>total+Number(o.total||0),0));
 const maxOrders=Math.max(1,...orderBuckets);
 const points=orderBuckets.map((n,i)=>({x:12+i*72,y:112-(n/maxOrders)*83}));
 const line=points.map(p=>String(p.x)+','+String(p.y)).join(' ');
 const area='12,112 '+line+' 444,112';
 const maxPaid=Math.max(1,...paidBuckets);
 const paidTotal=paidBuckets.reduce((a,b)=>a+b,0);
 const openWithdrawals=withdrawals.filter(w=>['PENDING','PROCESSING'].includes(w.status)).length;
 return <div className="ppRefDashboard">
  <section className="ppRefWelcome">
   <div className="ppRefWelcomeCopy"><span className="ppRefKicker"><Activity size={17}/> VISÃO OPERACIONAL</span>
    <h2>Acompanhe o que importa.</h2><p>Pedidos, entregas e equipe organizados para agir com rapidez e eficiência.</p>
   </div>
   <div className="ppRefWelcomeCount"><span className="ppRefPulse"/><strong>{num(active+searching)}</strong><span>operações em andamento</span></div>
  </section>
  <section className="ppRefMetrics" aria-label="Indicadores da operação">
   <Metric icon={ClipboardList} title="AGUARDANDO CONFERÊNCIA" value={awaiting} description="Pedidos para analisar" tone="mint"/>
   <Metric icon={Search} title="BUSCANDO MOTOBOY" value={searching} description="Despacho em andamento" tone="gold"/>
   <Metric icon={Bike} title="ENTREGAS ATIVAS" value={active} description="Motoboys em operação" tone="blue"/>
   <Metric icon={Activity} title="MOTOBOYS ONLINE" value={Number(dash.onlineCouriers||0)} description="Disponíveis na plataforma" tone="mint"/>
  </section>
  <div className="ppRefMiddle">
   <section className="ppRefPanel ppRefRecent">
    <div className="ppRefPanelTitle"><div><ClipboardList size={22}/><h3>Pedidos recentes</h3></div><button type="button" className="ppRefTextLink" onClick={onOpenOrders}>Ver todos os pedidos <ArrowRight size={16}/></button></div>
    <div className="ppRefTableWrap"><table className="ppRefTable">
     <thead><tr><th># PEDIDO</th><th>CLIENTE</th><th>VALOR</th><th>DATA</th><th>STATUS</th></tr></thead>
     <tbody>{recent.map(o=><tr key={o.id}><td><span className="ppRefOrderTag">#{orderDisplayNumber(o)}</span></td><td>{o.customer?.name||'Cliente'}</td><td>{money(o.total)}</td><td>{dateTime(o.createdAt)}</td><td><span className={'ppRefOrderStatus ppRefOrderStatus--'+String(o.status||'').toLowerCase()}>{statLabel[o.status]||String(o.status||'—')}</span></td></tr>)}</tbody>
    </table>{recent.length===0&&<p className="ppRefEmpty">Nenhum pedido registrado ainda.</p>}</div>
   </section>
   <section className="ppRefPanel ppRefPanorama"><div className="ppRefPanelTitle"><div><Layers3 size={22}/><h3>Panorama da plataforma</h3></div><span className="ppRefLiveCaption"><i/>Dados atuais</span></div>
    <div className="ppRefPlatformRows">
     <div><span className="ppRefPlatformIcon"><Users size={21}/></span><strong>{num(dash.users)}</strong><span>usuários cadastrados</span></div>
     <div><span className="ppRefPlatformIcon"><Package size={21}/></span><strong>{num(dash.products)}</strong><span>produtos ativos</span></div>
     <div><span className="ppRefPlatformIcon"><Bike size={21}/></span><strong>{num(dash.onlineCouriers)}</strong><span>motoboys em operação</span></div>
    </div>
   </section>
  </div>
  <section className="ppRefCharts" aria-label="Desempenho e tendências com dados reais">
   <div className="ppRefPanel ppRefChartPanel">
    <div className="ppRefPanelTitle"><div><CheckCircle2 size={21}/><h3>Desempenho de entregas</h3></div><span className="ppRefPeriod">Pedidos exibidos</span></div>
    <div className="ppRefDonutBody"><div className="ppRefDonut" style={{background:'conic-gradient(#119e7b 0% '+completionPercent+'%, #d6eee7 '+completionPercent+'% 100%)'}}><div><strong>{counted?completionPercent.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—'}</strong></div></div><div className="ppRefDonutLegend"><div><i className="ppRefLegendGreen"/><span>Entregues</span><b>{num(finished)}</b></div><div><i className="ppRefLegendPale"/><span>Outras etapas</span><b>{num(Math.max(0,counted-finished))}</b></div><div><span>Total de pedidos</span><b>{num(orders.length)}</b></div></div></div>
   </div>
   <div className="ppRefPanel ppRefChartPanel">
    <div className="ppRefPanelTitle"><div><TrendingUp size={21}/><h3>Tendência operacional</h3></div><span className="ppRefPeriod">Últimos 7 dias</span></div>
    <div className="ppRefLineChart"><svg role="img" aria-label="Quantidade de pedidos por dia nos últimos sete dias" viewBox="0 0 456 128" preserveAspectRatio="none">
      <defs><linearGradient id="ppRefChartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16ab83" stopOpacity=".24"/><stop offset="100%" stopColor="#16ab83" stopOpacity="0"/></linearGradient></defs>
      <line x1="12" x2="444" y1="112" y2="112" stroke="#deebe8" strokeWidth="1"/><line x1="12" x2="444" y1="65" y2="65" stroke="#edf3f1" strokeDasharray="4 4"/>
      <polygon points={area} fill="url(#ppRefChartFill)"/><polyline points={line} fill="none" stroke="#0da77b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      {points.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="4.5" fill="white" stroke="#0da77b" strokeWidth="2.6"/>)}
     </svg><div className="ppRefChartAxis">{dates.map((d,i)=><span key={i}>{d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})}</span>)}</div></div>
    <p className="ppRefChartNote">{num(orderBuckets.reduce((a,b)=>a+b,0))} pedidos nos últimos 7 dias</p>
   </div>
   <div className="ppRefPanel ppRefChartPanel">
    <div className="ppRefPanelTitle"><div><Wallet size={21}/><h3>Visão financeira</h3></div><span className="ppRefPeriod">Últimos 7 dias</span></div>
    <div className="ppRefFinanceAmount">{money(paidTotal)}</div><p className="ppRefFinanceNote">Volume de pedidos pagos no período</p>
    <div className="ppRefBars" role="img" aria-label="Valores de pedidos pagos por dia nos últimos sete dias">{paidBuckets.map((n,i)=><div key={i} className="ppRefBarSlot" title={dates[i].toLocaleDateString('pt-BR')+': '+money(n)}><span className={i===6?'ppRefBar ppRefBar--today':'ppRefBar'} style={{height:n>0?Math.max(5,n/maxPaid*100)+'%':'2px'}}/></div>)}</div>
    <p className="ppRefChartNote">Dados dos pedidos carregados no painel</p>
   </div>
  </section>
  <div className="ppRefAux"><span><ClipboardList size={15}/>{num(pending.length)} cadastros em análise</span><span><Wallet size={15}/>{num(openWithdrawals)} saques pendentes</span><span><Activity size={15}/>{num(cancelled)} pedidos cancelados</span></div>
 </div>;
}
