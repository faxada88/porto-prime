'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const base='0cd9c556b199f89736a203100dc60379a9ec4f29';
const fix='bcba473732ca5d3c7c1dcba74ead94861bbcb1f2';
const admin='apps/admin/src/app/order-cancellation-summary.tsx';
const paths=[
' apps/admin/src/app/order-cancellation-summary.tsx',
' apps/api/src/admin/admin.service.ts',
' apps/api/src/cancellation/order-cancellation.controller.ts',
' apps/api/src/cancellation/order-cancellation.service.spec.ts',
' apps/api/src/cancellation/order-cancellation.service.ts',
' apps/api/src/dispatch/dispatch.service.ts',
' apps/api/src/orders/orders.service.ts',
' apps/mobile/lib/features/courier/presentation/pages/courier_page.dart',
' apps/mobile/lib/features/courier/presentation/widgets/delivery_return_page.dart'
].map(x=>x.trim());
function git(args){
 const r=cp.spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:40*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Git falhou: '+args.join(' ')+' '+(r.stderr||r.error||''));
 return r.stdout;
}
function norm(s){return s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')}
function adminFallback(s){
 if(s.includes('pickup/confirm-none')&&s.includes('pickup/require-return'))return s;
 const anchor='return <section className="cancellationRecord"',end='</section>;';
 if(!s.includes(anchor)||!s.includes('const [busy')||!s.includes('setError')||!s.includes('reload')||s.indexOf(anchor)!==s.lastIndexOf(anchor))throw Error('Painel Admin diferente do esperado');
 const jsx=[
 "{record.returnStatus==='PENDING_VERIFICATION'&&<div>",
 "<h4>Conferir retirada de produtos</h4>",
 "<p>Taxa de 50% bloqueada ate o Admin confirmar ausencia de coleta ou exigir devolucao.</p>",
 "<button type=\"button\" disabled={busy} onClick={async()=>{if(pickupCheck!=='NONE'){setPickupCheck('NONE');return;}setBusy(true);setError('');try{await request('/admin/cancellations/'+record.id+'/pickup/confirm-none','POST');reload()}catch(e){setError(displayMessage(e instanceof Error?e.message:'Falha na conferencia'))}finally{setBusy(false)}}}>{pickupCheck==='NONE'?'Confirmar definitivamente que nao houve coleta':'Confirmar ausencia de coleta'}</button>",
 "<button type=\"button\" disabled={busy} onClick={async()=>{if(pickupCheck!=='RETURN'){setPickupCheck('RETURN');return;}setBusy(true);setError('');try{await request('/admin/cancellations/'+record.id+'/pickup/require-return','POST');reload()}catch(e){setError(displayMessage(e instanceof Error?e.message:'Falha na conferencia'))}finally{setBusy(false)}}}>{pickupCheck==='RETURN'?'Confirmar exigencia de retorno':'Exigir devolucao dos produtos'}</button>",
 "{pickupCheck!==null&&<p>Confira a decisao antes de confirmar. O pagamento so e liberado apos a confirmacao exigida.</p>}",
 "</div>}"
 ].join('\n');
 let out=s.replace(anchor,"const [pickupCheck,setPickupCheck]=useState<string|null>(null);\n "+anchor);
 const i=out.lastIndexOf(end);if(i<0)throw Error('Fechamento do painel Admin nao identificado');
 return out.slice(0,i)+jsx+out.slice(i);
}
function merge(local,ancestor,incoming,tmp,p){
 if(local===incoming)return local;
 if(local===ancestor)return incoming;
 const prefix=path.join(tmp,String(paths.indexOf(p)));
 const a=prefix+'.local',b=prefix+'.base',c=prefix+'.new';
 fs.writeFileSync(a,local);fs.writeFileSync(b,ancestor);fs.writeFileSync(c,incoming);
 const r=cp.spawnSync('git',['merge-file','-p',a,b,c],{cwd:root,encoding:'utf8',maxBuffer:40*1024*1024});
 if(r.error||r.status!==0){
  if(p===admin)return adminFallback(local);
  throw Error('Conflito local em '+p+'. Nenhum arquivo foi alterado.');
 }
 if(/^(<<<<<<< |=======|>>>>>>> )/m.test(r.stdout))throw Error('Marcador de conflito: '+p);
 return r.stdout;
}
function validate(p,s){
 const rules={
 'apps/api/src/cancellation/order-cancellation.service.ts':['PENDING_VERIFICATION','async reviewPickup(','NO_PICKUP_CONFIRMED'],
 'apps/api/src/cancellation/order-cancellation.controller.ts':['pickup/confirm-none','pickup/require-return'],
 'apps/api/src/orders/orders.service.ts':['PENDING_VERIFICATION'],
 'apps/api/src/dispatch/dispatch.service.ts':['PENDING_VERIFICATION'],
 'apps/api/src/admin/admin.service.ts':['PENDING_VERIFICATION'],
 'apps/mobile/lib/features/courier/presentation/pages/courier_page.dart':['PENDING_VERIFICATION'],
 'apps/mobile/lib/features/courier/presentation/widgets/delivery_return_page.dart':['PENDING_VERIFICATION'],
 'apps/admin/src/app/order-cancellation-summary.tsx':['pickup/confirm-none','pickup/require-return']
 };
 for(const value of rules[p]||[])if(!s.includes(value))throw Error('Validacao falhou em '+p+' ('+value+')');
}
function main(){
 if(!fs.existsSync(path.join(root,'.git')))throw Error('Repositorio nao encontrado: '+root);
 if(git(['ls-files','--unmerged']).trim())throw Error('Existem conflitos Git anteriores; interrompido');
 git(['cat-file','-e',base+'^{commit}']);git(['cat-file','-e',fix+'^{commit}']);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'porto-prime-retorno-'));
 const plan=[];
 try{
  for(const p of paths){
   const absolute=path.join(root,...p.split('/'));
   if(!fs.existsSync(absolute))throw Error('Arquivo local ausente: '+p);
   const buf=fs.readFileSync(absolute),original=buf.toString('utf8');
   if(original.includes('\uFFFD'))throw Error('Texto UTF-8 invalido em '+p);
   const bom=buf.length>=3&&buf[0]===239&&buf[1]===187&&buf[2]===191;
   const local=norm(original),ancestor=norm(git(['show',base+':'+p])),incoming=norm(git(['show',fix+':'+p]));
   const result=merge(local,ancestor,incoming,tmp,p);
   validate(p,result);
   const eol=original.includes('\r\n')?'\r\n':'\n';
   const target=Buffer.from((bom?'\uFEFF':'')+result.replace(/\n/g,eol),'utf8');
   plan.push({p,absolute,original:buf,target,changed:!buf.equals(target)});
  }
  const updates=plan.filter(x=>x.changed);
  console.log('Arquivos com atualizacao: '+updates.length+' de '+plan.length);
  const done=[];
  try{
   for(const x of updates){
    done.push(x);
    fs.writeFileSync(x.absolute,x.target);
    console.log('Aplicado: '+x.p);
   }
  }catch(e){
   for(const x of done)fs.writeFileSync(x.absolute,x.original);
   throw Error('Gravacao falhou; arquivos restaurados: '+e.message);
  }
  console.log('ATUALIZACAO LOCAL INTEGRADA. Nenhum dado Stripe/PostgreSQL foi alterado.');
  console.log('Antes de publicar em producao, execute os testes da API, Flutter e do ambiente real.');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1}
