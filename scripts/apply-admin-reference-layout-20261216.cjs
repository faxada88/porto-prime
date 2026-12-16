'use strict';
/* Only the Admin presentation. Never touches backend, checkout, database,
   courier app, permissions, forms, payout/Stripe rules, or business handlers. */
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const admin=path.join(root,'apps','admin');
const P={
 page:'apps/admin/src/app/page.tsx',
 layout:'apps/admin/src/app/layout.tsx',
 view:'apps/admin/src/app/admin-reference-dashboard.tsx',
 css:'apps/admin/src/app/admin-reference-dashboard.css',
};
function gitRead(relative){
 const r=cp.spawnSync('git',['-C',root,'show','FETCH_HEAD:'+relative],{encoding:null,maxBuffer:30*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Arquivo de layout ausente no GitHub: '+relative+'.');
 return r.stdout;
}
function ensureReplace(s,old,replacement,label){
 if(s.includes(replacement))return s;
 if(s.split(old).length!==2)throw Error('Estrutura do Admin diferente do esperado: '+label+'. Nenhum arquivo foi alterado.');
 return s.replace(old,replacement);
}
function patchPage(src){
 let s=src;
 const imp='import FinancePanel from "finance-panel";';
 // The real source uses a relative specifier. This check keeps the change
 // independent of all existing financial components.
 const oldImport='import FinancePanel from "./finance-panel";';
 const newImport=oldImport+'\nimport AdminReferenceDashboard from "./admin-reference-dashboard";';
 s=ensureReplace(s,oldImport,newImport,'importacao do dashboard visual');
 if(!s.includes('  Bell,\n')){
  s=ensureReplace(s,'  Activity,\n','  Activity,\n  Bell,\n','icone da barra superior');
 }
 const topbar=[
  '<div className="ppRefTopbar">',
  ' <label className="ppRefGlobalSearch"><Search size={17}/><input type="search" aria-label="Buscar na operação" placeholder="Buscar pedidos, clientes, motoboys ou produtos..." value={search} onChange={e=>setSearch(e.target.value)}/></label>',
  ' <div className="ppRefTopRight">',
  '  <span className="ppRefLivePill"><i/>{lastSync?"Operação ativa":"Sincronizando"}</span><span className="ppRefSeparator"/>',
  '  <button className="ppRefNotification" type="button" title="Ver aprovações pendentes" aria-label="Ver aprovações pendentes" onClick={()=>{setPartnerFinanceId("");setTab("Aprovações");setSearch("")}}><Bell size={20}/>{pending.length>0&&<i/>}</button>',
  '  <span className="ppRefSeparator"/><div className="ppRefIdentity"><span className="ppRefAvatar">{String(me.name||"P").slice(0,1).toUpperCase()}</span><div className="ppRefIdentityText"><b>{me.name||"Admin Porto Prime"}</b><small>Administrador</small></div><ChevronDown size={15}/></div>',
  ' </div>',
  '</div>'
 ].join('\n');
 const anchor='<main className="content" aria-busy={busy}><SupportAlerts onOpen={()=>setTab("Suporte")}/>';
 if(!s.includes('className="ppRefTopbar"'))s=ensureReplace(s,anchor,anchor+topbar,'barra superior');
 const before='<Dashboard dash={dash} orders={orders} pending={pending} withdrawals={withdrawals}/>';
 const after='<AdminReferenceDashboard dash={dash} orders={orders} pending={pending} withdrawals={withdrawals} onOpenOrders={()=>{setTab("Pedidos");setSearch("")}}/>';
 s=ensureReplace(s,before,after,'componente visual da Visão geral');
 // Exactly the same nav items and click handlers, regrouped like the photo.
 const prev='[{label:"OPERAÇÃO",items:nav.slice(0,4)},{label:"PESSOAS E LOJA",items:nav.slice(4,7)},{label:"GESTÃO",items:nav.slice(7)}]';
 const grouped='[{label:"OPERAÇÃO",items:nav.slice(0,4)},{label:"PESSOAS E LOJA",items:nav.slice(4,6)},{label:"GESTÃO",items:nav.slice(6,9)},{label:"SUPORTE",items:nav.slice(9)}]';
 if(s.includes(prev))s=s.replace(prev,grouped);
 else if(!s.includes(grouped))console.log('AVISO: agrupamento personalizado do menu foi preservado.');
 return s;
}
function patchLayout(src){
 const after='import "./admin-command-center.css";\nimport "./admin-reference-dashboard.css";';
 return ensureReplace(src,'import "./admin-command-center.css";',after,'importacao isolada dos novos estilos');
}
function typeParser(){
 return require(require.resolve('typescript',{paths:[admin]}));
}
function syntaxCheck(ts,source,filename){
 const result=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 if(result.parseDiagnostics.length){
  const d=result.parseDiagnostics[0];
  const spot=result.getLineAndCharacterOfPosition(d.start||0);
  throw Error('Sintaxe do Admin nao passou em '+filename+': linha '+(spot.line+1)+' - '+ts.flattenDiagnosticMessageText(d.messageText,' '));
 }
 console.log('SINTAXE VALIDADA: '+filename);
}
function typeDiagnostics(){
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c','npx tsc --noEmit'],{cwd:admin,encoding:'utf8',maxBuffer:25*1024*1024,windowsHide:true});
 if(r.error)throw Error('Falha ao abrir compilador Next/TypeScript: '+r.error.message);
 const output=((r.stdout||'')+'\n'+(r.stderr||'')).replace(/\u001b\[[\d;]*m/g,'');
 const errors=output.split(/\r?\n/).map(x=>x.trim()).filter(x=>/error TS\d+:/.test(x)).sort();
 if(r.status!==0&&!errors.length)throw Error('TypeScript nao concluiu: '+output.slice(-2500));
 return {status:r.status,errors,output};
}
function noNewErrors(before){
 const after=typeDiagnostics();
 const seen=new Map();
 for(const e of before.errors)seen.set(e,(seen.get(e)||0)+1);
 const newErrors=[];
 for(const e of after.errors){
  const c=seen.get(e)||0;
  if(c>0)seen.set(e,c-1);else newErrors.push(e);
 }
 if(newErrors.length)throw Error('Erros novos no Admin:\n'+newErrors.join('\n'));
 console.log('VALIDADO: TypeScript Admin; '+after.errors.length+' diagnostico(s) preexistente(s), nenhum novo.');
}
function main(){
 if(process.platform!=='win32')throw Error('Execute este instalador no PowerShell do Windows.');
 const ts=typeParser();
 const patches=[
  [P.page,patchPage],
  [P.layout,patchLayout],
 ];
 const plan=[];
 for(const [relative,fn] of patches){
  const absolute=path.join(root,relative),oldBytes=fs.readFileSync(absolute),old=oldBytes.toString('utf8');
  let updated=fn(old);
  const bom=oldBytes[0]===239&&oldBytes[1]===187&&oldBytes[2]===191;
  const newline=old.includes('\r\n')?'\r\n':'\n';
  updated=updated.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n/g,newline);
  syntaxCheck(ts,updated,relative);
  plan.push({relative,absolute,oldBytes,updated:Buffer.from((bom?'\uFEFF':'')+updated,'utf8')});
 }
 for(const relative of [P.view,P.css]){
  const absolute=path.join(root,relative),oldBytes=fs.existsSync(absolute)?fs.readFileSync(absolute):null;
  const updated=gitRead(relative);
  if(oldBytes!==null&&!oldBytes.equals(updated))throw Error('Arquivo visual personalizado ja existente: '+relative+'. Nenhuma alteracao realizada.');
  if(relative===P.view)syntaxCheck(ts,updated.toString('utf8'),relative);
  plan.push({relative,absolute,oldBytes,updated});
 }
 const changes=plan.filter(x=>x.oldBytes===null||!x.oldBytes.equals(x.updated));
 if(!changes.length){console.log('SUCESSO: layout de referencia ja instalado.');return;}
 console.log('VERIFICANDO: compilacao TypeScript anterior (somente leitura)...');
 const baseline=typeDiagnostics();
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-AdminReferencia-'+new Date().toISOString().replace(/[:.]/g,'-'));
 fs.mkdirSync(backup,{recursive:true});
 for(const x of changes){
  if(x.oldBytes===null)continue;
  const target=path.join(backup,x.relative);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,x.oldBytes);
 }
 const applied=[];
 try{
  for(const x of changes){
   fs.mkdirSync(path.dirname(x.absolute),{recursive:true});
   applied.push(x);fs.writeFileSync(x.absolute,x.updated);
   console.log('LAYOUT: '+x.relative);
  }
  noNewErrors(baseline);
 }catch(e){
  for(const x of applied.reverse()){
   if(x.oldBytes===null)fs.rmSync(x.absolute,{force:true});else fs.writeFileSync(x.absolute,x.oldBytes);
  }
  console.error('ROLLBACK COMPLETO: arquivos visuais restaurados. Backup: '+backup);
  throw e;
 }
 console.log('SUCESSO: layout do Admin instalado de acordo com a referencia visual.');
 console.log('BACKUP: '+backup);
 console.log('ESCOPO: apenas page.tsx, layout.tsx e dois arquivos novos de apresentacao.');
 console.log('Preservados: API, banco, Stripe, Asaas, saldo, carteira, motoboy, pedidos, despachos, botoes, login e permissoes.');
 console.log('No Admin aberto em localhost:3001, use Ctrl+F5 para visualizar.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
