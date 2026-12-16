'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const paths={
 panel:'apps/admin/src/app/finance-panel.tsx',
 finance:'apps/api/src/wallet/finance.service.ts',
 wallet:'apps/api/src/wallet/wallet.service.ts',
 courier:'apps/mobile/lib/features/courier/presentation/pages/courier_page.dart',
 component:'apps/admin/src/app/prime-manual-pix-modal.tsx',
 css:'apps/admin/src/app/prime-manual-pix-modal.css'
};
function runGit(args){
 const r=cp.spawnSync('git',args,{cwd:root,encoding:null,maxBuffer:40*1024*1024,windowsHide:true});
 if(r.error||r.status!==0)throw Error('Git falhou: '+args.join(' ')+': '+(r.stderr||r.error||'').toString());
 return r.stdout;
}
function tsModule(){
 return require(require.resolve('typescript',{paths:[path.join(root,'apps/admin'),path.join(root,'apps/api')]}));
}
function ast(ts,filename,source){
 const tree=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,filename.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 if(tree.parseDiagnostics.length)throw Error('Sintaxe invalida em '+filename+': '+tree.parseDiagnostics[0].messageText);
 return tree;
}
function find(ts,tree,condition,label){
 const results=[];
 function visit(node){if(condition(node))results.push(node);ts.forEachChild(node,visit)}
 visit(tree);
 if(results.length!==1)throw Error('Estrutura local diferente: '+label+' ('+results.length+'). Backup nao foi substituido.');
 return results[0];
}
function replaceOnce(source,oldText,newText,label){
 if(source.includes(newText))return source;
 if(source.split(oldText).length!==2)throw Error('Trecho nao localizado com seguranca: '+label);
 return source.replace(oldText,newText);
}
function getMethod(ts,source,name,filename){
 const tree=ast(ts,filename,source);
 const method=find(ts,tree,n=>ts.isMethodDeclaration(n)&&n.name.getText(tree)===name,'metodo '+name);
 return {tree,method,content:source.slice(method.getStart(tree),method.end)};
}
function editPanel(ts,source){
 if(!source.includes("export default function FinancePanel")||!source.includes('financeOperationV2'))throw Error('Este nao e o painel financeiro esperado.');
 let s=source;
 if(!s.includes("from './prime-manual-pix-modal'"))s=replaceOnce(s,"import './finance-workspace.css';","import './finance-workspace.css';\nimport PrimeManualPixModal from './prime-manual-pix-modal';",'importacao do modal');
 if(!s.includes("courierMessage:form.courierMessage")){
  const old="receiptUrl:form.receiptUrl}";
  s=replaceOnce(s,old,"receiptUrl:form.receiptUrl,courierMessage:form.notifyCourier===false?'':form.courierMessage,notifyCourier:form.notifyCourier!==false}",'mensagem no envio da operacao');
 }
 if(!s.includes("courierMessage:'',notifyCourier:true")){
  const old="receiptUrl:''});setBankTransferConfirmed(false)";
  s=replaceOnce(s,old,"receiptUrl:'',courierMessage:'',notifyCourier:true});setBankTransferConfirmed(false)",'estado inicial do comunicado');
 }
 // Remove only the three old notes injected into the operations form.
 {
  const tree=ast(ts,'finance-panel.tsx',s);
  const form=find(ts,tree,n=>ts.isJsxElement(n)&&n.openingElement.tagName.getText(tree)==='form'&&n.openingElement.getText(tree).includes('onSubmit={submit}'),'formulario financeiro');
  const remove=[];
  for(const child of form.children){
   if(!ts.isJsxExpression(child))continue;
   const text=child.getText(tree);
   if((text.includes('Confer')&&text.includes('Copiar chave Pix')&&text.includes("operation==='status'"))||
      text.includes('Aprovar reserva o saque para pagamento manual.')||
      text.includes('checked={bankTransferConfirmed}')){
    remove.push([child.getStart(tree),child.end]);
   }
  }
  for(const [start,end] of remove.sort((a,b)=>b[0]-a[0]))s=s.slice(0,start)+s.slice(end);
 }
 if(!s.includes('<PrimeManualPixModal')){
  const fragment="{operation==='status'&&<PrimeManualPixModal stage={String(form.nextStatus||'')} name={String(form.user?.name||'')} amount={Number(form.amount||0)} pixType={String(form.pixKeyType||'')} pixKey={String(form.pixKey||'')} requestId={String(form.id||'')} message={String(form.courierMessage||'')} onMessageChange={value=>change('courierMessage',value)} notify={form.notifyCourier!==false} onNotifyChange={value=>change('notifyCourier',value)} bankTransferConfirmed={bankTransferConfirmed} onBankTransferConfirmedChange={setBankTransferConfirmed} onCopy={()=>copyPix(String(form.pixKey||''))}/>}"; 
  const tree=ast(ts,'finance-panel.tsx',s);
  const form=find(ts,tree,n=>ts.isJsxElement(n)&&n.openingElement.tagName.getText(tree)==='form'&&n.openingElement.getText(tree).includes('onSubmit={submit}'),'formulario da operacao');
  const at=form.openingElement.end;
  s=s.slice(0,at)+fragment+s.slice(at);
 }
 s=s.replace(/'Iniciar processamento'/g,"'Aprovar saque manual'");
 s=s.replace(/'Confirmar pagamento'/g,"'Confirmar pagamento via Pix'");
 s=s.replace(/'Confirme somente após realizar e verificar o PIX\. Esta ação registra o repasse; não envia dinheiro\.'/g,"'Registre o pagamento somente depois de confirmar a transferência no banco.'");
 // Keep audit reason and the courier-facing note visually separate.
 if(s.includes("<p>{a.reason}</p>")&&!s.includes("ppManualPix__auditNotice")){
  const row="<p>{a.reason}</p>";
  const changed="<p>{String(a.reason||'').split('[PORTO_PRIME_WITHDRAWAL_NOTE_V1]')[0].trim()}</p>{String(a.reason||'').includes('[PORTO_PRIME_WITHDRAWAL_NOTE_V1]')&&<p className=\"ppManualPix__auditNotice\"><b>Comunicado ao motoboy:</b> {String(a.reason||'').split('[PORTO_PRIME_WITHDRAWAL_NOTE_V1]')[1].trim()}</p>}";
  s=replaceOnce(s,row,changed,'historico de mensagens do Admin');
 }
 // Use TSX structure, not text or accents, to find the operation submit button.
 if(!s.includes("form.nextStatus==='PROCESSING'?'Aprovar saque'")){
  const tree=ast(ts,'finance-panel.tsx',s);
  const form=find(ts,tree,n=>ts.isJsxElement(n)&&n.openingElement.tagName.getText(tree)==='form'&&n.openingElement.getText(tree).includes('onSubmit={submit}'),'formulario da operacao');
  const actions=find(ts,form,n=>ts.isJsxElement(n)&&n.openingElement.getText(tree).includes('financeOperationActions'),'rodape de confirmacao');
  const submitButton=find(ts,actions,n=>ts.isJsxElement(n)&&n.openingElement.tagName.getText(tree)==='button'&&
     !/type\s*=\s*["']button["']/.test(n.openingElement.getText(tree)),'botao de confirmacao da operacao');
  const label="{saving?'Registrando…':operation==='status'?(form.nextStatus==='PROCESSING'?'Aprovar saque':form.nextStatus==='PAID'?'Registrar pagamento realizado':form.nextStatus==='REJECTED'?'Rejeitar saque':'Confirmar operação'):'Confirmar operação'}";
  s=s.slice(0,submitButton.openingElement.end)+label+s.slice(submitButton.closingElement.getStart(tree));
 }
 ast(ts,'finance-panel.tsx',s);
 return s;
}
function editFinance(ts,s){
 if(s.includes('PORTO_PRIME_WITHDRAWAL_NOTE_V1'))return s;
 const m=getMethod(ts,s,'status','finance.service.ts');
 let segment=m.content;
 const reason="const reason=this.text(body.reason,'Motivo');";
 const notice="const courierMessage=body.notifyCourier===false?'':typeof body.courierMessage==='string'?body.courierMessage.trim():'';\n    if(courierMessage.length>320)throw new BadRequestException('Mensagem ao motoboy deve ter ate 320 caracteres');\n    const auditReason=courierMessage?reason+'\\n[PORTO_PRIME_WITHDRAWAL_NOTE_V1]\\n'+courierMessage:reason;";
 segment=replaceOnce(segment,reason,reason+"\n    "+notice,'registro da mensagem no financeiro');
 segment=replaceOnce(segment,'action:body.status,amount:current.amount,reason,reference,withdrawalId:id','action:body.status,amount:current.amount,reason:auditReason,reference,withdrawalId:id','auditoria do comunicado');
 return s.slice(0,m.method.getStart(m.tree))+segment+s.slice(m.method.end);
}
function editWallet(ts,s){
 if(s.includes('PORTO_PRIME_WITHDRAWAL_NOTE_V1'))return s;
 const m=getMethod(ts,s,'withdrawals','wallet.service.ts');
 const tree=m.tree;
 const returns=[];
 function visit(n){
  if(ts.isReturnStatement(n)&&n.expression&&n.expression.getText(tree).includes('this.prisma.withdrawal.findMany('))returns.push(n);
  ts.forEachChild(n,visit);
 }
 visit(m.method.body);
 if(returns.length!==1)throw Error('Nao foi possivel identificar consulta unica de saques do motoboy.');
 const n=returns[0],query=n.expression.getText(tree),start=n.getStart(tree),end=n.end;
 const snippet=[
 "const records=await "+query+";",
 "if(!records.length)return records;",
 "const audit=await this.prisma.financialAudit.findMany({",
 " where:{withdrawalId:{in:records.map(w=>w.id)},action:{in:['PROCESSING','PAID','REJECTED']}},",
 " orderBy:{createdAt:'desc'},select:{withdrawalId:true,reason:true}",
 "});",
 "const notices=new Map<string,string>();",
 "for(const item of audit){",
 " if(!item.withdrawalId||notices.has(item.withdrawalId))continue;",
 " const marker='[PORTO_PRIME_WITHDRAWAL_NOTE_V1]';",
 " const index=item.reason.indexOf(marker);",
 " if(index>=0){const message=item.reason.slice(index+marker.length).trim();if(message)notices.set(item.withdrawalId,message);}",
 "}",
 "return records.map(item=>({...item,courierMessage:notices.get(item.id)??null}));"
 ].join('\n    ');
 const out=s.slice(0,start)+snippet+s.slice(end);
 ast(ts,'wallet.service.ts',out);
 return out;
}
function editCourier(s){
 if(s.includes("raw['courierMessage']")&&s.includes("row['courierMessage']"))return s;
 if(!s.includes("class _WithdrawalRow")||!s.includes("title: 'Saque atualizado'"))throw Error('Tela de saques do motoboy mudou; arquivo nao alterado.');
 const idx=s.indexOf("title: 'Saque atualizado'");
 const lineStart=s.indexOf('detail:',idx),lineEnd=s.indexOf('\n',lineStart);
 if(lineStart<0||lineEnd<0||lineStart-idx>350)throw Error('Nao foi possivel localizar o comunicado na lista de atualizacoes.');
 const line=s.slice(lineStart,lineEnd);
 if(!line.includes('_withdrawalStatus')||!line.trimEnd().endsWith(','))throw Error('Detalhes do saque estao diferentes da versao esperada.');
 s=s.slice(0,lineStart)+"detail: (raw['courierMessage'] ?? '').toString().trim().isNotEmpty ? raw['courierMessage'].toString() : _money(raw['amount']) + ' • ' + _withdrawalStatus(raw['status']?.toString() ?? ''),"+s.slice(lineEnd);
 const start=s.indexOf('class _WithdrawalRow'),end=s.indexOf('class _HistoryRow',start);
 if(start<0||end<0)throw Error('Componente de saques alterado.');
 let section=s.slice(start,end);
 // Find the children list of the withdrawal summary Column, independent of spaces / font styles.
 const column=section.search(/\bColumn\s*\(/);
 if(column<0)throw Error('Coluna do item de saque nao encontrada.');
 const candidate=/\bchildren\s*:\s*(?:<[\w,\s?]+>)?\s*\[/.exec(section.slice(column));
 if(!candidate||candidate.index>1300)throw Error('Lista de informacoes do saque nao encontrada.');
 const open=column+candidate.index+candidate[0].lastIndexOf('[');
 let depth=0,quote='',escape=false,close=-1,lineComment=false,blockComment=false;
 for(let i=open;i<section.length;i++){
  const ch=section[i],next=section[i+1];
  if(lineComment){if(ch==='\n')lineComment=false;continue;}
  if(blockComment){if(ch==='*'&&next==='/'){blockComment=false;i++;}continue;}
  if(quote){
   if(escape){escape=false;continue;}
   if(ch==='\\'){escape=true;continue;}
   if(ch===quote)quote='';
   continue;
  }
  if(ch==='/'&&next==='/'){lineComment=true;i++;continue;}
  if(ch==='/'&&next==='*'){blockComment=true;i++;continue;}
  if(ch==='"'||ch==="'"){quote=ch;continue;}
  if(ch==='[')depth++;
  if(ch===']'&&--depth===0){close=i;break;}
 }
 if(close<0)throw Error('Nao foi possivel fechar a lista de widgets de saque.');
 if(!section.includes("row['courierMessage']")){
  const previous=section.slice(open+1,close).trim();
  const comma=previous&&!previous.endsWith(',')?',':'';
  const insert="\n                  if ((row['courierMessage'] ?? '').toString().trim().isNotEmpty) ...[\n                    const SizedBox(height: 9),\n                    PrimeText(\n                      row['courierMessage'].toString(),\n                      style: const TextStyle(color: AppColors.oceanDeep, fontSize: 12, height: 1.5),\n                    ),\n                  ],\n";
  section=section.slice(0,close)+comma+insert+section.slice(close);
 }
 s=s.slice(0,start)+section+s.slice(end);
 s=s.replace("'PROCESSING' => 'EM PROCESSAMENTO'","'PROCESSING' => 'APROVADO - PIX PENDENTE'");
 return s;
}
function runCheck(command,folder,opts={}){
 console.log('VALIDANDO: '+command);
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',command],{cwd:path.join(root,folder),encoding:'utf8',maxBuffer:28*1024*1024,windowsHide:true});
 const output=(r.stdout||'')+(r.stderr||'');
 if(output)process.stdout.write(output.slice(-17000));
 if(r.error)throw Error('Nao foi possivel executar '+command+': '+r.error.message);
 if(r.status!==0){
  if(opts.flutter && r.status===1 && !/(^|\n)\s*error\s*[•-]/im.test(output) && /issues found|No issues found/i.test(output)){
   console.log('Flutter analisado sem erros (avisos existentes nao bloqueiam a instalacao).');return;
  }
  throw Error('Falha na validacao: '+command);
 }
}
// Compare the exact preexisting TypeScript diagnostics before and after installing.
// A new error always causes rollback; unchanged errors in unrelated tests do not.
function collectCompilerDiagnostics(command,folder){
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',command],{cwd:path.join(root,folder),encoding:'utf8',maxBuffer:28*1024*1024,windowsHide:true});
 if(r.error)throw Error('Erro ao executar '+command+': '+r.error.message);
 const out=((r.stdout||'')+'\n'+(r.stderr||'')).replace(/\u001b\[[0-9;]*m/g,'');
 const diagnostics=out.split(/\r?\n/).map(line=>line.trim()).filter(line=>/^.+(?:error TS\d+:)/.test(line)).sort();
 if(r.status!==0&&diagnostics.length===0)throw Error('Erro na verificacao '+command+' (nao e diagnostico TS):\n'+out.slice(-8000));
 return {ok:r.status===0,diagnostics,out};
}
function ensureNoNewTypeScriptErrors(command,folder,baseline){
 console.log('VALIDANDO sem regressao: '+command+' ['+folder+']');
 const after=collectCompilerDiagnostics(command,folder);
 const previous=new Map();
 for(const diagnostic of baseline.diagnostics)previous.set(diagnostic,(previous.get(diagnostic)||0)+1);
 const added=[];
 for(const diagnostic of after.diagnostics){
  const n=previous.get(diagnostic)||0;
  if(n>0)previous.set(diagnostic,n-1);
  else added.push(diagnostic);
 }
 if(added.length){
  console.error('NOVOS ERROS DE TYPESCRIPT (instalacao revertida):');
  for(const d of added)console.error(d);
  throw Error('A atualizacao introduziu '+added.length+' erro(s) TypeScript novos em '+folder+'.');
 }
 if(!baseline.ok&&after.ok){
  console.log('A compilacao passou; os erros antigos tambem desapareceram.');
 }else if(after.ok){
  console.log('TypeScript: sem erros.');
 }else{
  console.log('TypeScript: '+after.diagnostics.length+' diagnosticos anteriores persistem sem regressao.');
 }
}
function main(){
 if(process.platform!=='win32')throw Error('Execute este instalador no Windows.');
 const ts=tsModule();
 const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
 const files=[paths.panel,paths.finance,paths.wallet,paths.courier];
 const fromGit=rel=>runGit(['show','FETCH_HEAD:'+rel]);
 const proposed=[
  {p:paths.panel,fn:()=>editPanel(ts,read(paths.panel))},
  {p:paths.finance,fn:()=>editFinance(ts,read(paths.finance))},
  {p:paths.wallet,fn:()=>editWallet(ts,read(paths.wallet))},
  {p:paths.courier,fn:()=>editCourier(read(paths.courier))}
 ];
 const changes=[];
 for(const item of proposed){
  const absolute=path.join(root,item.p),original=fs.readFileSync(absolute),text=original.toString('utf8'),modified=item.fn();
  const sep=text.includes('\r\n')?'\r\n':'\n',bom=original[0]===239&&original[1]===187&&original[2]===191;
  const adjusted=modified.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n/g,sep);
  const bytes=Buffer.from((bom?'\uFEFF':'')+adjusted,'utf8');
  changes.push({p:item.p,absolute,original,updated:bytes,changed:!original.equals(bytes)});
 }
 for(const p of [paths.component,paths.css]){
  const abs=path.join(root,p),incoming=fromGit(p);
  const original=fs.existsSync(abs)?fs.readFileSync(abs):null;
  changes.push({p,absolute:abs,original,updated:incoming,changed:original===null||!original.equals(incoming)});
 }
 console.log('CONFERINDO erros de TypeScript ja existentes na API e no Admin...');
 const baselineApi=collectCompilerDiagnostics('npx tsc --noEmit','apps/api');
 const baselineAdmin=collectCompilerDiagnostics('npx tsc --noEmit','apps/admin');
 if(baselineApi.diagnostics.length)console.log('API: '+baselineApi.diagnostics.length+' erro(s) de TypeScript preexistente(s).');
 if(baselineAdmin.diagnostics.length)console.log('Admin: '+baselineAdmin.diagnostics.length+' erro(s) de TypeScript preexistente(s).');
 const changed=changes.filter(x=>x.changed);
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-ModaisPix-'+new Date().toISOString().replace(/[:.]/g,'-'));
 if(changed.length){
  fs.mkdirSync(backup,{recursive:true});
  for(const x of changes)if(x.original)fs.writeFileSync(path.join(backup,path.basename(x.p)),x.original);
 }
 let written=[];
 try{
  for(const x of changed){written.push(x);fs.writeFileSync(x.absolute,x.updated);console.log('ATUALIZADO: '+x.p)}
  runCheck('npx vitest run src/wallet/finance.spec.ts','apps/api');
  ensureNoNewTypeScriptErrors('npx tsc --noEmit','apps/api',baselineApi);
  ensureNoNewTypeScriptErrors('npx tsc --noEmit','apps/admin',baselineAdmin);
  runCheck('flutter analyze --no-pub lib/features/courier/presentation/pages/courier_page.dart','apps/mobile',{flutter:true});
 }catch(e){
  for(const x of written.reverse()){if(x.original===null)fs.rmSync(x.absolute,{force:true});else fs.writeFileSync(x.absolute,x.original)}
  console.error('ROLLBACK realizado. Nenhum arquivo desta atualizacao permaneceu alterado. Backup: '+backup);
  throw e;
 }
 console.log('SUCESSO: os dois estados do modal financeiro, mensagens e area de saques do motoboy foram atualizados.');
 console.log('BACKUP: '+(changed.length?backup:'nenhum arquivo alterado'));
 console.log('Stripe, saldo, banco, regras de retorno e ligacoes Asaas nao foram modificados por esta atualizacao.');
 console.log('IMPORTANTE: confirmacao do Pix e manual. Verifique os pagamentos pendentes antigos no Asaas antes de movimentar dinheiro.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
