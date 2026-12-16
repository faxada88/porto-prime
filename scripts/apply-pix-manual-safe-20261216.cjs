'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const base='5a9f13012c8727feb492a4a43910cfe0702f3177';
const fixed='fc55c10bb1e32788c16102ad63e9b1a412df8b3e';
const admin='apps/admin/src/app/finance-panel.tsx';
const spec='apps/api/src/wallet/finance.spec.ts';
const files=[admin,spec];
const norm=s=>s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
function git(args){
 const r=cp.spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:48*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Git '+args.join(' ')+' falhou: '+(r.stderr||r.error||''));
 return r.stdout;
}
function replaceOnce(s,a,b,label) {
 if(s.includes(b))return s;
 if(s.split(a).length!==2)throw Error('Painel personalizado: nao foi possivel aplicar '+label+' sem risco; nada alterado');
 return s.replace(a,b);
}
function adminFallback(s){
 if(!s.includes("'use client'")||!s.includes("finance-panel")&&!s.includes("financeCenter"))throw Error('Painel Admin incompativel');
 s=replaceOnce(s,"PROCESSING:'Em processamento'","PROCESSING:'Aprovado · Pix pendente'","rotulo do saque");
 s=replaceOnce(s," const lastAccount=useRef('');"," const [bankTransferConfirmed,setBankTransferConfirmed]=useState(false);\n const lastAccount=useRef('');","confirmacao manual");
 s=replaceOnce(s,"const status=(w:Row,next:string)=>{setForm({...w,nextStatus:next,reason:'',reference:'',receiptUrl:''});setFormError('');setOperation('status')};","const status=(w:Row,next:string)=>{setForm({...w,nextStatus:next,reason:'',reference:'',receiptUrl:''});setBankTransferConfirmed(false);setFormError('');setOperation('status')};","estado da aprovacao");
 s=replaceOnce(s,"const submit=async(e:React.FormEvent)=>{e.preventDefault();if(savingRef.current)return;","const submit=async(e:React.FormEvent)=>{e.preventDefault();if(savingRef.current)return;if(operation==='status'&&form.nextStatus==='PAID'&&!bankTransferConfirmed){setFormError('Confirme que o Pix foi realmente realizado e conferido no banco antes de registrar como pago.');return;}","proteção do pagamento");
 s=replaceOnce(s,"'Status atualizado com registro administrativo.'","form.nextStatus==='PROCESSING'?'Saque aprovado para Pix manual. Nenhuma transferência foi enviada.':form.nextStatus==='PAID'?'Pagamento manual registrado com referência e auditoria.':'Saque rejeitado. Saldo reservado devolvido à carteira.'","avisos financeiros");
 const copy="const copyPix=async(key:string)=>{if(!key){setNotice('Esta solicitação não possui chave Pix.');return;}try{await navigator.clipboard.writeText(key);setNotice('Chave Pix copiada. Confira o destinatário no banco antes do pagamento.')}catch{setNotice('Não foi possível copiar automaticamente. Selecione a chave Pix exibida na tela.')}};";
 if(!s.includes("const copyPix=async("))s=replaceOnce(s," const actions=(w:Row)=>"," "+copy+"\n const actions=(w:Row)=>","copiar Pix");
 s=replaceOnce(s,"const actions=(w:Row)=><div className=\"financeRowActions\">{w.status==='PENDING'&&<button onClick={()=>status(w,'PROCESSING')}>Processar</button>}{w.status==='PROCESSING'&&<button onClick={()=>status(w,'PAID')}><Check size={14}/>Confirmar pagamento</button>}{['PENDING','PROCESSING'].includes(w.status)&&<button className=\"secondary\" onClick={()=>status(w,'REJECTED')}>Rejeitar</button>}</div>;","const actions=(w:Row)=><div className=\"financeRowActions\">{w.status==='PENDING'&&<button type=\"button\" onClick={()=>status(w,'PROCESSING')}><ShieldCheck size={14}/>Aprovar saque</button>}{w.status==='PROCESSING'&&<button type=\"button\" onClick={()=>status(w,'PAID')}><Check size={14}/>Registrar Pix pago</button>}{['PENDING','PROCESSING'].includes(w.status)&&<button type=\"button\" className=\"secondary\" onClick={()=>status(w,'REJECTED')}>Rejeitar</button>}</div>;","acoes de saque");
 s=replaceOnce(s,'<span className="financePix">{w.pixKeyType} · {w.pixKey}</span><small title={w.id}>','<span className="financePix">{w.pixKeyType} · {w.pixKey}</span><button type="button" className="secondary" title="Copiar chave Pix deste saque" aria-label="Copiar chave Pix deste saque" onClick={()=>copyPix(String(w.pixKey||\'\'))}>Copiar Pix</button><small title={w.id}>',"botao copiar Pix");
 s=replaceOnce(s,"form.nextStatus==='PAID'?'Confirmar pagamento':form.nextStatus==='REJECTED'?'Rejeitar e estornar':'Iniciar processamento'","form.nextStatus==='PAID'?'Registrar Pix realizado':form.nextStatus==='REJECTED'?'Rejeitar e estornar':'Aprovar saque para Pix manual'","titulo da operacao");
 const beneficiary='{operation===\'status\'&&<div className="financeFormHint"><b>Conferência do beneficiário:</b> {form.user?.name||\'Conta cadastrada\'} · {form.kind===\'PARTNER\'?\'Parceiro\':\'Motoboy\'} · <b>{brl(form.amount)}</b><p>Chave Pix desta solicitação: <strong>{String(form.pixKeyType||\'\')} · {String(form.pixKey||\'\')}</strong></p><button type="button" className="secondary" onClick={()=>copyPix(String(form.pixKey||\'\'))}>Copiar chave Pix</button></div>}';
 if(!s.includes('Conferência do beneficiário:'))s=replaceOnce(s,'<label>Motivo obrigatório<textarea required',beneficiary+'<label>Motivo obrigatório<textarea required',"conferencia de beneficiario");
 const processing='{operation===\'status\'&&form.nextStatus===\'PROCESSING\'&&<div className="financeFormHint">Aprovar reserva o saque para pagamento manual. Esta ação não envia Pix e não confirma o pagamento. Efetue o repasse pelo banco antes da etapa seguinte.</div>}';
 if(!s.includes('Aprovar reserva o saque para pagamento manual.'))s=replaceOnce(s,"{operation==='status'&&form.nextStatus==='PAID'&&<>{field('reference'",processing+"{operation==='status'&&form.nextStatus==='PAID'&&<>{field('reference'","avisos antes de pagar");
 const help='<div className="financeFormHint">Confirme somente após verificar o Pix no aplicativo bancário. O Porto Prime não envia dinheiro automaticamente.</div><label className="financeFormHint"><input type="checkbox" checked={bankTransferConfirmed} onChange={e=>setBankTransferConfirmed(e.target.checked)} required/> Confirmo que fiz o Pix no banco, conferi o nome do beneficiário, o valor e a chave da solicitação.</label></>';
 s=replaceOnce(s,'<div className="financeFormHint">Confirme somente após realizar e verificar o PIX. Esta ação registra o repasse; não envia dinheiro.</div></>',help,"checagem final de pagamento");
 const required=['bankTransferConfirmed',"const copyPix=async(","Aprovar saque","Registrar Pix pago","Conferência do beneficiário:","Confirme somente após verificar o Pix","/finance/admin/withdrawals/"];
 for(const q of required)if(!s.includes(q))throw Error('Integracao incompleta no Admin: '+q);
 return s;
}
function specFallback(local,upstream){
 if(local.includes("manual approval holds the reservation"))return local;
 const start=" it('manual approval holds the reservation";
 const end=" it('rejects payment confirmation without prior processing or reference'";
 const i=upstream.indexOf(start),j=upstream.indexOf(end);
 if(i<0||j<i)throw Error('Teste da aprovacao nao encontrado no GitHub');
 return replaceOnce(local,end,upstream.slice(i,j)+end,'teste de aprovacao manual');
}
function enhanceAdmin(s){
 const missing=(name)=>{throw Error('Painel Admin diferente do esperado ao integrar '+name+'. Nada foi alterado.');};
 const one=(re,fn,name)=>{
  const matches=[...s.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
  if(matches.length!==1)missing(name+' (ocorrencias: '+matches.length+')');
  s=s.replace(re,fn);
 };
 if(!s.includes('const [bankTransferConfirmed')){
  one(/(\s*const lastAccount\s*=\s*useRef)/,
   " const [bankTransferConfirmed,setBankTransferConfirmed]=useState(false);\n$1",'estado de confirmacao');
 }
 if(!s.includes('setBankTransferConfirmed(false)')){
  const token="setOperation('status')";
  const i=s.indexOf(token);
  if(i<0||s.lastIndexOf('const status=',i)<0||i-s.lastIndexOf('const status=',i)>1500)missing('reinicializacao da operacao');
  s=s.slice(0,i)+"setBankTransferConfirmed(false);"+s.slice(i);
 }
 if(!s.includes('Confirme que o Pix foi realmente realizado')){
  one(/(const\s+submit\s*=\s*async\s*\([^)]*\)\s*=>\s*\{\s*e\.preventDefault\(\);)/,
   "$1if(operation==='status'&&form.nextStatus==='PAID'&&!bankTransferConfirmed){setFormError('Confirme que o Pix foi realmente realizado e conferido no banco antes de registrar como pago.');return;}",'bloqueio de pagamento');
 }
 if(!s.includes('const copyPix=')){
  const helper="const copyPix=async(key:string)=>{if(!key){setNotice('Esta solicitação não possui chave Pix.');return;}try{await navigator.clipboard.writeText(key);setNotice('Chave Pix copiada. Confira o destinatário no banco antes do pagamento.')}catch{setNotice('Não foi possível copiar automaticamente. Selecione a chave Pix exibida na tela.')}};\n ";
  one(/(const\s+actions\s*=\s*\(w:Row\)\s*=>)/,helper+"$1",'botao Pix');
 }
 if(!s.includes('>Copiar Pix</button>')){
  const anchor='<span className="financePix">{w.pixKeyType} · {w.pixKey}</span>';
  if(s.includes(anchor)){
   one(/(<span className="financePix">\{w\.pixKeyType\} · \{w\.pixKey\}<\/span>)/,
     '$1<button type="button" className="secondary" title="Copiar chave Pix deste saque" aria-label="Copiar chave Pix deste saque" onClick={()=>copyPix(String(w.pixKey||\'\'))}>Copiar Pix</button>','copiar Pix na fila');
  }
 }
 if(!s.includes('Conferência do beneficiário:')){
  const panel='{operation===\'status\'&&<div className="financeFormHint"><b>Conferência do beneficiário:</b> {form.user?.name||\'Conta cadastrada\'} · {form.kind===\'PARTNER\'?\'Parceiro\':\'Motoboy\'} · <b>{brl(form.amount)}</b><p>Chave Pix desta solicitação: <strong>{String(form.pixKeyType||\'\')} · {String(form.pixKey||\'\')}</strong></p><button type="button" className="secondary" onClick={()=>copyPix(String(form.pixKey||\'\'))}>Copiar chave Pix</button></div>}';
  one(/(<label>Motivo obrigatório<textarea required)/,panel+'$1','conferencia do beneficiario');
 }
 if(!s.includes('Aprovar reserva o saque para pagamento manual.')){
  const hint='{operation===\'status\'&&form.nextStatus===\'PROCESSING\'&&<div className="financeFormHint">Aprovar reserva o saque para pagamento manual. Esta ação não envia Pix e não confirma o pagamento. Efetue o repasse pelo banco antes da etapa seguinte.</div>}';
  one(/(\{operation==='status'&&form\.nextStatus==='PAID'&&<>\{field\('reference')/,hint+'$1','aviso de aprovacao manual');
 }
 if(!s.includes('checked={bankTransferConfirmed}')){
  const attestation='{operation===\'status\'&&form.nextStatus===\'PAID\'&&<label className="financeFormHint"><input type="checkbox" checked={bankTransferConfirmed} onChange={e=>setBankTransferConfirmed(e.target.checked)} required/> Confirmo que realizei o Pix no banco, conferi o beneficiário, a chave, o valor e a referência da transferência.</label>}';
  one(/(\{formError\s*&&)/,attestation+'$1','confirmacao do Pix pago');
 }
 if(!s.includes("PROCESSING:'Aprovado · Pix pendente'")){
  s=s.replace(/PROCESSING\s*:\s*'Em processamento'/,"PROCESSING:'Aprovado · Pix pendente'");
 }
 s=s.replace(/>Processar<\/button>/g,'>Aprovar saque</button>');
 s=s.replace(/>Confirmar pagamento<\/button>/g,'>Registrar Pix pago</button>');
 s=s.replace(/\?'Confirmar pagamento':form\.nextStatus==='REJECTED'/g,"?'Registrar Pix realizado':form.nextStatus==='REJECTED'");
 s=s.replace(/:'Iniciar processamento'(\})/g,":'Aprovar saque para Pix manual'$1");
 const required=['bankTransferConfirmed','setBankTransferConfirmed(false)','const copyPix=','Conferência do beneficiário:','checked={bankTransferConfirmed}','Confirme que o Pix foi realmente realizado'];
 for(const q of required)if(!s.includes(q))missing('checagem '+q);
 return s;
}
function merged(local,ancestor,incoming,tmp,p){
 if(local===incoming)return local;
 if(local===ancestor)return incoming;
 const tag=String(files.indexOf(p));
 const l=path.join(tmp,tag+'.local'),a=path.join(tmp,tag+'.base'),n=path.join(tmp,tag+'.incoming');
 fs.writeFileSync(l,local);fs.writeFileSync(a,ancestor);fs.writeFileSync(n,incoming);
 // --ours conserva TODOS os trechos locais em conflito e adota apenas alteracoes que nao conflitam.
 const r=cp.spawnSync('git',['merge-file','--ours','-p',l,a,n],{cwd:root,encoding:'utf8',maxBuffer:48*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Erro ao preservar personalizacoes em '+p+': '+(r.stderr||r.error||''));
 if(/^(<<<<<<< |=======|>>>>>>> )/m.test(r.stdout))throw Error('Conflito residual em '+p);
 return r.stdout;
}
function validate(p,s){
 const needed=p===admin?["const copyPix=async(", "const [bankTransferConfirmed", "Confirme somente após verificar o Pix", "Aprovar saque para Pix manual", "Registrar Pix pago", "onClick={()=>copyPix("]:["manual approval holds the reservation", "await f.service.status('COURIER',w.id,{status:'PROCESSING'"];
 for(const q of needed)if(!s.includes(q))throw Error('Validacao falhou ('+p+'): '+q);
 if(/^(<<<<<<< |=======|>>>>>>> )/m.test(s))throw Error('Marcador de conflito em '+p);
}
function test(cmd,subdir){
 console.log('VALIDANDO: '+cmd);
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',cmd],{cwd:path.join(root,subdir),stdio:'inherit',windowsHide:false});
 if(r.error||r.status!==0)throw Error('Validacao falhou: '+cmd);
}
function main(){
 if(process.platform!=='win32')throw Error('Este instalador foi criado para PowerShell no Windows.');
 if(!fs.existsSync(path.join(root,'.git')))throw Error('Repositorio nao encontrado: '+root);
 if(git(['ls-files','--unmerged']).trim())throw Error('Existem conflitos Git abertos; interrompido.');
 git(['cat-file','-e',base+'^{commit}']);git(['cat-file','-e',fixed+'^{commit}']);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'porto-pix-manual-'));
 const backupDir=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-PixManual-'+Date.now());
 const plan=[];
 try{
  for(const p of files){
   const abs=path.join(root,...p.split('/'));
   if(!fs.existsSync(abs))throw Error('Arquivo inexistente: '+p);
   const orig=fs.readFileSync(abs),s=orig.toString('utf8');
   if(s.includes('\uFFFD'))throw Error('Arquivo nao e UTF-8 valido: '+p);
   const ancestor=norm(git(['show',base+':'+p]));
   const incoming=norm(git(['show',fixed+':'+p]));
   let output=merged(norm(s),ancestor,incoming,tmp,p);
   if(p===admin)output=enhanceAdmin(output);
   if(p===spec&&!output.includes('manual approval holds the reservation'))output=specFallback(output,incoming);
   validate(p,output);
   const sep=s.includes('\r\n')?'\r\n':'\n';
   const bom=orig.length>=3&&orig[0]===239&&orig[1]===187&&orig[2]===191;
   const updated=Buffer.from((bom?'\uFEFF':'')+output.replace(/\n/g,sep),'utf8');
   plan.push({p,abs,orig,updated,changed:!orig.equals(updated)});
  }
  const changes=plan.filter(x=>x.changed);
  if(changes.length){
   fs.mkdirSync(backupDir,{recursive:true});
   for(const x of plan)fs.writeFileSync(path.join(backupDir,path.basename(x.p)),x.orig);
  }
  let written=[];
  try{
   for(const x of changes){
    written.push(x);
    fs.writeFileSync(x.abs,x.updated);
    console.log('Integrado: '+x.p);
   }
   test('npx vitest run src/wallet/finance.spec.ts src/wallet/wallet-withdrawal.spec.ts','apps/api');
   test('npx tsc --noEmit','apps/admin');
  }catch(e){
   for(const x of written)fs.writeFileSync(x.abs,x.orig);
   console.error('Os arquivos desta atualizacao foram restaurados. Backup: '+(changes.length?backupDir:'nenhuma alteracao'));
   throw e;
  }
  console.log('SUCESSO: Fluxo manual Pix aprovado nos testes locais. Backup: '+(changes.length?backupDir:'arquivos ja atualizados'));
  console.log('Stripe, Asaas, PostgreSQL e fluxos de retorno nao foram alterados.');
  const scanDirs=['apps/api/src','apps/admin/src','apps/mobile/lib'];
  const matches=[];
  const walk=(dir)=>{
   if(!fs.existsSync(dir))return;
   for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,e.name);
    if(e.isDirectory())walk(full);
    else if(e.isFile()&&/\.(ts|tsx|dart)$/.test(e.name)&&/\basaas\b/i.test(fs.readFileSync(full,'utf8')))matches.push(path.relative(root,full).replace(/\\/g,'/'));
   }
  };
  for(const d of scanDirs)walk(path.join(root,d));
  console.log('INSPECAO ASAAS: '+(matches.length?matches.join(', '):'nenhuma referencia em codigo fonte.'));
  console.log('Nao execute pagamentos manuais reais antes de confirmar o desligamento de transferencias automaticas legadas.');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1}
