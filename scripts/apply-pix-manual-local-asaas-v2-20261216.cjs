'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const admin='apps/admin/src/app/finance-panel.tsx',spec='apps/api/src/wallet/finance.spec.ts';
const base='5a9f13012c8727feb492a4a43910cfe0702f3177',fixed='fc55c10bb1e32788c16102ad63e9b1a412df8b3e';
const norm=s=>s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
function git(args){
 const r=cp.spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Git '+args.join(' ')+' falhou: '+(r.stderr||r.error||''));
 return r.stdout;
}
function tsParser(){
 const folders=[path.join(root,'apps/admin'),path.join(root,'apps/api'),root];
 try{return require(require.resolve('typescript',{paths:folders}))}
 catch(e){throw Error('TypeScript do Admin nao instalado. Nao alterei arquivos.')}
}
function astOf(ts,s){
 const a=ts.createSourceFile('finance-panel.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 if(a.parseDiagnostics.length)throw Error('Arquivo local do Admin com erro de sintaxe antes da integracao.');
 return a;
}
function variables(ts,ast,name){
 const matches=[];
 function visit(n){if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.name.text===name&&n.initializer)matches.push(n);ts.forEachChild(n,visit)}
 visit(ast);
 if(matches.length!==1)throw Error('Nao encontrei identificador unico no Admin: '+name+' ('+matches.length+')');
 return matches[0];
}
function initial(ts,s,name){const ast=astOf(ts,s);const v=variables(ts,ast,name);return s.slice(v.initializer.getStart(ast),v.initializer.end)}
function replaceInit(ts,source,name,next){
 const ast=astOf(ts,source),v=variables(ts,ast,name),st=v.initializer.getStart(ast),en=v.initializer.end;
 return source.slice(0,st)+next+source.slice(en);
}
function once(s,from,to,name,optional=false){
 if(s.includes(to))return s;
 const n=s.split(from).length-1;
 if(n===0&&optional)return s;
 if(n!==1)throw Error('Trecho personalizado nao encontrado: '+name+' ('+n+'). Nenhum arquivo foi alterado.');
 return s.replace(from,to);
}
function editAdmin(ts,local,clean){
 if(!local.includes("export default function FinancePanel")||!local.includes('/finance/admin/overview'))throw Error('Admin local nao corresponde a Central Financeira');
 let s=local;
 // Remove untrusted Asaas gating from the three *existing* manual operations, not from unrelated app logic.
 for(const name of ['status','submit','actions'])s=replaceInit(ts,s,name,initial(ts,clean,name));
 // Remove the provider status polling: the admin uses its own financial source of truth.
 {
  const ast=astOf(ts,s),target='/wallet/asaas/status';
  const effect=[];function visit(n){
    if(ts.isCallExpression(n)&&n.expression.getText(ast)==='useEffect'&&n.getText(ast).includes(target)&&n.getText(ast).includes('/finance/admin/overview'))effect.push(n);
    ts.forEachChild(n,visit)}
  visit(ast);
  if(effect.length>1)throw Error('Multiplas consultas Asaas identificadas. Nenhum arquivo alterado.');
  if(effect.length===1){
    const cleanAst=astOf(ts,clean);const candidates=[];function visitClean(n){
      if(ts.isCallExpression(n)&&n.expression.getText(cleanAst)==='useEffect'&&n.getText(cleanAst).includes('/finance/admin/overview'))candidates.push(n);
      ts.forEachChild(n,visitClean)}
    visitClean(cleanAst);
    if(candidates.length!==1)throw Error('Nao foi possivel localizar a atualizacao padrao do painel.');
    const n=effect[0],st=n.getStart(ast),en=n.end;
    s=s.slice(0,st)+candidates[0].getText(cleanAst)+s.slice(en);
  }
 }
 if(!s.includes('const [bankTransferConfirmed')){
  s=once(s," const lastAccount=useRef('');"," const [bankTransferConfirmed,setBankTransferConfirmed]=useState(false);\n const lastAccount=useRef('');",'checkbox de confirmacao');
 }
 if(!s.includes('const copyPix=')){
  const helper="const copyPix=async(key:string)=>{if(!key){setNotice('Esta solicitação não possui chave Pix.');return;}try{await navigator.clipboard.writeText(key);setNotice('Chave Pix copiada. Confira o destinatário no banco antes do pagamento.')}catch{setNotice('Não foi possível copiar automaticamente. Selecione a chave Pix exibida na tela.')}};\n ";
  s=once(s," const actions=(w:Row)=>"," "+helper+"const actions=(w:Row)=>","funcao copiar Pix");
 }
 s=s.replace(/PROCESSING\s*:\s*'Em processamento'/,"PROCESSING:'Aprovado · Pix pendente'");
 const visiblePix='<span className="financePix">{w.pixKeyType} · {w.pixKey}</span>';
 if(s.includes(visiblePix)&&!s.includes('title="Copiar chave Pix deste saque"')){
  s=once(s,visiblePix,visiblePix+'<button type="button" className="secondary" title="Copiar chave Pix deste saque" aria-label="Copiar chave Pix deste saque" onClick={()=>copyPix(String(w.pixKey||\'\'))}>Copiar Pix</button>','copiar chave Pix');
 }
 // JSX structure can be customized; insert guards into the actual operation form via the TSX AST.
 const ui=[];
 if(!s.includes('Conferência do beneficiário:')){
  ui.push('{operation===\'status\'&&<div className="financeFormHint"><b>Conferência do beneficiário:</b> {form.user?.name||\'Conta cadastrada\'} · {form.kind===\'PARTNER\'?\'Parceiro\':\'Motoboy\'} · <b>{brl(form.amount)}</b><p>Chave Pix da solicitação: <strong>{String(form.pixKeyType||\'\')} · {String(form.pixKey||\'\')}</strong></p><button type="button" className="secondary" onClick={()=>copyPix(String(form.pixKey||\'\'))}>Copiar chave Pix</button></div>}');
 }
 if(!s.includes('Aprovar reserva o saque para pagamento manual.')){
  ui.push('{operation===\'status\'&&form.nextStatus===\'PROCESSING\'&&<div className="financeFormHint">Aprovar reserva o saque para pagamento manual. Esta ação não envia Pix e não confirma o pagamento. Realize o repasse no banco antes de marcar como pago.</div>}');
 }
 if(!s.includes('checked={bankTransferConfirmed}')){
  ui.push('{operation===\'status\'&&form.nextStatus===\'PAID\'&&<label className="financeFormHint"><input type="checkbox" checked={bankTransferConfirmed} onChange={e=>setBankTransferConfirmed(e.target.checked)} required/> Confirmo que realizei o Pix no banco e conferi beneficiário, valor e chave Pix desta solicitação.</label>}');
 }
 if(ui.length){
  const ast=astOf(ts,s),forms=[];
  function visitForm(n){
   if(ts.isJsxOpeningElement(n)&&n.tagName.getText(ast)==='form'&&/onSubmit\s*=\s*\{\s*submit\s*\}/.test(n.getText(ast)))forms.push(n);
   ts.forEachChild(n,visitForm);
  }
  visitForm(ast);
  if(forms.length!==1)throw Error('Nao encontrei formulario unico de operacao no Admin ('+forms.length+'). Nenhum arquivo alterado.');
  const at=forms[0].end;
  s=s.slice(0,at)+ui.join('')+s.slice(at);
 }
 // Keep other UI customizations as-is; only remove explicit provider-only UI blocks if compiler detects safely in future.
 const mandatory=['setBankTransferConfirmed(false)','checked={bankTransferConfirmed}','Conferência do beneficiário:','const copyPix=','Aprovar saque','Registrar Pix pago'];
 for(const q of mandatory)if(!s.includes(q))throw Error('Atualizacao incompleta, marcador ausente: '+q);
 astOf(ts,s);
 return s;
}
function specUpdate(s,full){
 if(s.includes('manual approval holds the reservation'))return s;
 const a=" it('manual approval holds the reservation",b=" it('rejects payment confirmation without prior processing or reference'";
 const st=full.indexOf(a),en=full.indexOf(b);
 if(st<0||en<st)throw Error('Teste nao encontrado');
 return once(s,b,full.slice(st,en)+b,'novo teste manual');
}
function validate(subdir,command){
 console.log('VALIDANDO '+command);
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',command],{cwd:path.join(root,subdir),windowsHide:false,stdio:'inherit'});
 if(r.error||r.status!==0)throw Error('Falha em '+command);
}
function legacyBaseline(){
 const cmd='npx vitest run src/wallet/wallet-withdrawal.spec.ts';
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',cmd],{cwd:path.join(root,'apps/api'),windowsHide:false,encoding:'utf8',maxBuffer:24*1024*1024});
 if(r.error)throw Error('Falha ao iniciar testes legados: '+r.error.message);
 const logs=(r.stdout||'')+'\n'+(r.stderr||'');
 const normalized=logs.replace(/\u001b\[[0-9;]*m/g,'');
 const failures=[...normalized.matchAll(/^\s*FAIL\s+(src\/wallet\/wallet-withdrawal\.spec\.ts\s*>\s*.+)$/gm)].map(m=>m[1].trim());
 if(r.status!==0 && failures.length===0)throw Error('Testes legados falharam sem identificar casos individuais; nenhuma alteracao efetuada.');
 const unique=[...new Set(failures)].sort();
 return {status:r.status,failures:unique,logs};
}
function compareLegacy(before){
 const after=legacyBaseline();
 if(after.status===0 && before.status===0){console.log('SUCESSO: todos os testes de saque legados passaram.');return;}
 if(after.status===0){console.log('SUCESSO: testes legados passaram, inclusive os que falhavam antes.');return;}
 if(before.status===0)throw Error('Regressao nos testes de saque: estavam verdes antes da instalacao.');
 if(after.failures.join('\n')!==before.failures.join('\n'))throw Error('Os testes de saque mudaram de falha apos atualizar a central: '+after.failures.join(', '));
 console.warn('ATENCAO: teste legado ja falhava ANTES e continua falhando DEPOIS:');
 for(const failure of before.failures)console.warn('  '+failure);
 console.warn('A instalacao foi validada apenas para o fluxo manual e nao corrige esta divergencia de testes.');
}
function main(){
 if(process.platform!=='win32')throw Error('Instalador exclusivo do PowerShell Windows.');
 git(['cat-file','-e',fixed+'^{commit}']);
 const ts=tsParser();
 const clean=norm(git(['show',fixed+':'+admin]));
 const specClean=norm(git(['show',fixed+':'+spec]));
 const targets=[admin,spec].map(p=>({p,filename:path.join(root,...p.split('/'))}));
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-PixManual-'+new Date().toISOString().replace(/[:.]/g,'-'));
 console.log('CONFERINDO testes existentes antes de alterar o codigo...');
 const baseline=legacyBaseline();
 if(baseline.status!==0)console.warn('Testes existentes com '+baseline.failures.length+' falha(s) anterior(es). A instalacao so prosseguira se nao adicionar erros.');
 const modifications=[];
 for(const t of targets){
  const raw=fs.readFileSync(t.filename);
  const bom=raw.length>2&&raw[0]===239&&raw[1]===187&&raw[2]===191;
  const local=norm(raw.toString('utf8'));
  const result=t.p===admin?editAdmin(ts,local,clean):specUpdate(local,specClean);
  const bytes=Buffer.from((bom?'\uFEFF':'')+result.replace(/\n/g,raw.toString('utf8').includes('\r\n')?'\r\n':'\n'),'utf8');
  modifications.push({...t,raw,bytes,changed:!raw.equals(bytes)});
 }
 const changed=modifications.filter(x=>x.changed);
 if(changed.length){
  fs.mkdirSync(backup,{recursive:true});
  for(const t of modifications)fs.writeFileSync(path.join(backup,path.basename(t.p)),t.raw);
 }
 let done=[];
 try{
  for(const t of changed){done.push(t);fs.writeFileSync(t.filename,t.bytes);console.log('Atualizado: '+t.p)}
  validate('apps/api','npx vitest run src/wallet/finance.spec.ts');
  validate('apps/admin','npx tsc --noEmit');
  console.log('CONFERINDO regressao nos testes de saque existentes...');
  compareLegacy(baseline);
 }catch(e){
  for(const t of done)fs.writeFileSync(t.filename,t.raw);
  console.error('Alteracoes restauradas. Backup: '+backup);
  throw e;
 }
 const updated=fs.readFileSync(targets[0].filename,'utf8');
 const remaining=[...updated.matchAll(/asaas/ig)].length;
 console.log('PIX MANUAL: Admin atualizado e validado. Backup: '+(changed.length?backup:'nao necessario'));
 console.log('Referencias Asaas ainda presentes no painel: '+remaining+' (somente esta integracao visual foi alterada).');
 const refs=[];
 const walk=(dir)=>{
  if(!fs.existsSync(dir))return;
  for(const item of fs.readdirSync(dir,{withFileTypes:true})){
   const filename=path.join(dir,item.name);
   if(item.isDirectory()&&!['node_modules','dist','.next'].includes(item.name))walk(filename);
   else if(item.isFile()&&/\.(ts|tsx|js|dart)$/.test(item.name)&&/\basaas\b/i.test(fs.readFileSync(filename,'utf8')))refs.push(path.relative(root,filename).replace(/\\/g,'/'));
  }
 };
 walk(path.join(root,'apps/api/src'));walk(path.join(root,'apps/admin/src'));
 console.log('Arquivos fonte ainda vinculados ao Asaas: '+(refs.join(', ')||'nenhum.'));

 console.log('NAO ALTERADOS: banco, Stripe, fluxo de retorno, serviços Asaas da API. Nunca confirme um PIX como pago antes de realiza-lo no banco.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1}
