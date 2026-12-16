'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const api=path.join(root,'apps','api');
function exec(program,args,cwd=root){
 const r=cp.spawnSync(program,args,{cwd,encoding:'utf8',maxBuffer:30*1024*1024,windowsHide:true});
 if(r.error)throw Error(program+': '+r.error.message);
 return r;
}
function gitFile(p){
 const r=exec('git',['show','FETCH_HEAD:'+p]);
 if(r.status!==0)throw Error('Base nao encontrada: '+p);
 return r.stdout;
}
function tsCompiler(){
 return require(require.resolve('typescript',{paths:[path.join(root,'apps/api'),path.join(root,'apps/admin')]}));
}
function tree(ts,source,filename){
 const result=ts.createSourceFile(filename,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 if(result.parseDiagnostics.length)throw Error('Erro de sintaxe de origem: '+filename+': '+result.parseDiagnostics[0].messageText);
 return result;
}
function method(ts,source,name,filename){
 const ast=tree(ts,source,filename),arr=[];
 function visit(n){if(ts.isMethodDeclaration(n)&&n.name.getText(ast)===name)arr.push(n);ts.forEachChild(n,visit)}
 visit(ast);
 if(arr.length!==1)throw Error('Metodo '+name+' nao localizado de forma unica em '+filename+' ('+arr.length+').');
 const n=arr[0];
 return {text:source.slice(n.getStart(ast),n.end),start:n.getStart(ast),end:n.end};
}
function once(s,oldText,newText,name){
 if(s.includes(newText))return s;
 if(s.split(oldText).length!==2)throw Error('Nao foi possivel alterar com seguranca: '+name);
 return s.replace(oldText,newText);
}
function patchMethod(ts,local,reference,name,file,transform){
 const orig=method(ts,local,name,file),base=method(ts,reference,name,file);
 const revised=transform(base.text,orig.text);
 return local.slice(0,orig.start)+revised+local.slice(orig.end);
}
function omitProperties(ts,s,name){
 const ast=tree(ts,s,'sanitized.ts'),removals=[];
 function visit(n){
  if(ts.isPropertyAssignment(n)&&n.name.getText(ast).replace(/^['"]|['"]$/g,'')===name){
   const members=n.parent.properties,i=members.indexOf(n);
   if(i<members.length-1)removals.push([n.getStart(ast),members[i+1].getStart(ast)]);
   else if(i>0)removals.push([members[i-1].end,n.end]);
   else removals.push([n.getStart(ast),n.end]);
  }
  ts.forEachChild(n,visit);
 }
 visit(ast);
 for(const [a,b] of removals.sort((x,y)=>y[0]-x[0]))s=s.slice(0,a)+s.slice(b);
 tree(ts,s,'sanitized.ts');
 return s;
}
function patchModule(s){
 if(!s.includes('AsaasPayoutService')&&!s.includes('AsaasPayoutController'))return s;
 s=s.replace(/^import\s+\{[^}]*\bAsaasPayout(?:Service|Controller)\b[^}]*\}\s+from\s+['"][^'"]+['"];\s*\r?\n?/gm,'');
 s=s.replace(/,\s*AsaasPayoutController\b|\bAsaasPayoutController\s*,\s*/g,'');
 s=s.replace(/,\s*AsaasPayoutService\b|\bAsaasPayoutService\s*,\s*/g,'');
 if(/AsaasPayoutService|AsaasPayoutController/.test(s))throw Error('Modulo ainda referencia servico Asaas; alteracao interrompida.');
 return s;
}
function patchWallet(ts,s){
 // Remove auto-provider injection, retaining all unrelated local methods and courier-message support.
 s=s.replace(/^import\s+\{\s*AsaasPayoutService\s*\}\s+from\s+['"][^'"]+['"];\s*\r?\n?/gm,'');
 s=s.replace(/,\s*private\s+readonly\s+payouts\s*\?\s*:\s*AsaasPayoutService\s*,?/g,'');
 s=s.replace(/private\s+readonly\s+payouts\s*\?\s*:\s*AsaasPayoutService\s*,\s*/g,'');
 if(s.includes('AsaasPayoutService')||/\bthis\.payouts\b/.test(s.replace(method(ts,s,'requestWithdrawal','wallet.service.ts').text,''))){
  throw Error('Dependencia Asaas adicional nao reconhecida em wallet.service.ts; nenhum arquivo alterado.');
 }
 const clean=gitFile('apps/api/src/wallet/wallet.service.ts');
 s=patchMethod(ts,s,clean,'requestWithdrawal','wallet.service.ts',(base,original)=>{
  // Preserve request ID compatibility without relying on a provider's payout table.
  base=once(base,'    pixInput?: { key?: unknown; type?: unknown },','    pixInput?: { key?: unknown; type?: unknown },\n    requestId?: string,','identificador da solicitacao');
  const anchor='      const available = await this.availableBalance(courier.id, tx);';
  const guard=[
    '      const safeRequestId = typeof requestId === "string" && /^[A-Za-z0-9_.:-]{1,128}$/.test(requestId.trim()) ? requestId.trim() : null;',
    '      if (safeRequestId && typeof (tx.courierLedgerEntry as any).findFirst === "function") {',
    '        const existing = await (tx.courierLedgerEntry as any).findFirst({where:{courierId:courier.id,type:"WITHDRAWAL_DEBIT",metadata:{path:["requestId"],equals:safeRequestId}}});',
    '        if(existing){',
    '          const priorId = existing.metadata?.withdrawalId;',
    '          const prior = priorId ? await tx.withdrawal.findUnique({where:{id:priorId}}) : null;',
    '          if(!prior || Math.round(Number(prior.amount)*100)!==Math.round(amount*100) || prior.pixKey!==pixKey || prior.pixKeyType!==pixKeyType)throw new ConflictException("Identificador de saque reutilizado com dados diferentes");',
    '          return prior;',
    '        }',
    '      }',
    '      if (typeof (tx.withdrawal as any).findFirst === "function") {',
    '        const inProgress = await (tx.withdrawal as any).findFirst({where:{courierId:courier.id,status:{in:["PENDING","PROCESSING"]}},select:{id:true}});',
    '        if (inProgress) throw new ConflictException("Ja existe um saque pendente ou aprovado. Aguarde sua conclusao.");',
    '      }',
    ''
  ].join('\n');
  base=once(base,anchor,guard+anchor,'bloqueio de saques repetidos');
  base=once(base,"            status: 'PENDING',\n          },","            status: 'PENDING',\n            ...(safeRequestId ? { requestId: safeRequestId } : {}),\n          },",'idempotencia da reserva');
  return base;
 });
 // Keep historical payout guards on old rows, but remove vendor-specific read projections.
 s=omitProperties(ts,s,'asaasPayout');
 // Require that old Asaas-linked withdrawal rows cannot be manually marked paid or rejected.
 if(!s.includes('Saque integrado ao Asaas: status atualizado pela confirmacao do Pix.')&&!s.includes('Saque legado vinculado ao provedor')){
  const m=method(ts,s,'updateWithdrawalStatus','wallet.service.ts');
  if(!m.text.includes('const current = await tx.withdrawal.findUnique'))throw Error('Nao foi possivel instalar protecao dos saques legados na API antiga.');
  const needle='      if (!current) throw new NotFoundException';
  if(!m.text.includes(needle))throw Error('Protecao legado: status de saque diferente da versao esperada.');
  // For unknown local structure, do not try to insert a potentially unsafe guard.
  throw Error('Controle de saque historico nao localizado. Preciso preservar o bloqueio do provedor antes da remocao.');
 }
 tree(ts,s,'wallet.service.ts');
 return s;
}
function patchFinance(ts,s){
 const clean=gitFile('apps/api/src/wallet/finance.service.ts');
 s=patchMethod(ts,s,clean,'status','finance.service.ts',(base,original)=>{
  const message=[
    "const courierMessage=body.notifyCourier===false?'':typeof body.courierMessage==='string'?body.courierMessage.trim():'';",
    "    if(courierMessage.length>320)throw new BadRequestException('Mensagem ao motoboy deve ter ate 320 caracteres');",
    "    const auditReason=courierMessage?reason+'\\n[PORTO_PRIME_WITHDRAWAL_NOTE_V1]\\n'+courierMessage:reason;"
  ].join('\n    ');
  base=once(base,"const reason=this.text(body.reason,'Motivo');","const reason=this.text(body.reason,'Motivo');\n    "+message,'aviso do motoboy');
  base=once(base,"action:body.status,amount:current.amount,reason,reference,withdrawalId:id","action:body.status,amount:current.amount,reason:auditReason,reference,withdrawalId:id",'aviso no historico');
  const oldLine="const current=await withdrawals.findUnique({where:{id}});if(!current)throw new NotFoundException('Saque não encontrado');";
  const guard=[
    'if(!partner && typeof tx.asaasPayout?.findUnique === "function") {',
    '        const oldPayout=await tx.asaasPayout.findUnique({where:{withdrawalId:id}});',
    '        if(oldPayout)throw new ConflictException("Saque historico vinculado a outro provedor. Concilie o pagamento anterior antes de alterar o status ou estornar.");',
    '      }'
  ].join('\n      ');
  base=once(base,oldLine,oldLine+'\n      '+guard,'proteção de saques antigos');
  return base;
 });
 s=omitProperties(ts,s,'asaasPayout');
 tree(ts,s,'finance.service.ts');
 return s;
}
function typeDiagnostics(folder){
 const r=exec('cmd.exe',['/d','/s','/c','npx tsc --noEmit'],path.join(root,folder));
 const output=(r.stdout||'')+'\n'+(r.stderr||'');
 const diagnostics=output.replace(/\u001b\[[0-9;]*m/g,'').split(/\r?\n/).map(x=>x.trim()).filter(x=>/error TS[0-9]+:/.test(x)).sort();
 if(r.status!==0&&!diagnostics.length)throw Error('tsc falhou sem diagnosticos identificaveis:\n'+output.slice(-5000));
 return diagnostics;
}
function noNewTS(folder,before){
 const after=typeDiagnostics(folder),tally=new Map();
 for(const item of before)tally.set(item,(tally.get(item)||0)+1);
 const fresh=[];
 for(const item of after){
  if((tally.get(item)||0)>0)tally.set(item,tally.get(item)-1);
  else fresh.push(item);
 }
 if(fresh.length)throw Error('Novos erros TypeScript ('+folder+'):\n'+fresh.slice(0,15).join('\n'));
 console.log('TypeScript '+folder+': '+after.length+' diagnosticos, sem novas falhas ('+before.length+' anteriores).');
}
function checkCommand(command,folder){
 const r=exec('cmd.exe',['/d','/s','/c',command],path.join(root,folder));
 const out=(r.stdout||'')+'\n'+(r.stderr||'');
 console.log(out.slice(-13000));
 if(r.status!==0)throw Error('Falha em '+command+' na pasta '+folder);
}
async function legacyReadOnlyCount(){
 try{
  try{
   const dotenv=require(require.resolve('dotenv',{paths:[api]}));
   for(const f of ['.env','.env.local']){const p=path.join(api,f);if(fs.existsSync(p))dotenv.config({path:p,quiet:true,override:false});}
  }catch{}
  const Client=require(require.resolve('@prisma/client',{paths:[api]})).PrismaClient;
  const client=new Client();
  try{
   const total=await client.asaasPayout.count();
   const unsettled=await client.asaasPayout.count({where:{state:{notIn:['DONE','FAILED','CANCELLED']}}});
   const sent=await client.asaasPayout.count({where:{transferId:{not:null},state:{notIn:['DONE','FAILED','CANCELLED']}}});
   console.log('Historico legado no banco: '+total+' registros; '+unsettled+' nao finalizados; '+sent+' com transferId em aberto.');
   if(unsettled||sent)console.warn('ATENCAO: saques legados permanecem bloqueados para pagamento manual ate conciliacao no provedor.');
  }finally{await client.$disconnect();}
 }catch(e){console.warn('Nao foi possivel consultar todos os historicos legados. Bloqueios no codigo serao preservados. Diagnostico: '+String(e.message).slice(0,250));}
}
function scanRuntime(){
 const src=path.join(api,'src');
 const offenders=[];
 function walk(dir){
  for(const d of fs.readdirSync(dir,{withFileTypes:true})){
   const p=path.join(dir,d.name);
   if(d.isDirectory())walk(p);
   else if(d.isFile()&&/\.tsx?$/.test(d.name)&&!d.name.endsWith('.spec.ts')){
    const body=fs.readFileSync(p,'utf8');
    if(/AsaasPayoutService|AsaasPayoutController|wallet\/asaas|api-sandbox\.asaas\.com|ASAAS_PAYOUTS_ENABLED/.test(body)){
     offenders.push(path.relative(root,p));
    }
   }
  }
 }
 walk(src);
 if(offenders.length)throw Error('Ainda ha pontos ativos do provedor: '+offenders.join(', '));
}
async function main(){
 if(process.platform!=='win32')throw Error('Execute no PowerShell do Windows.');
 const ts=tsCompiler();
 const patch=[
  ['apps/api/src/wallet/wallet.module.ts',patchModule],
  ['apps/api/src/wallet/wallet.service.ts',s=>patchWallet(ts,s)],
  ['apps/api/src/wallet/finance.service.ts',s=>patchFinance(ts,s)]
 ];
 const changes=[];
 for(const [relative,transform] of patch){
  const p=path.join(root,relative),orig=fs.readFileSync(p);
  let code=transform(orig.toString('utf8'));
  const lineEnding=orig.toString('utf8').includes('\r\n')?'\r\n':'\n';
  code=code.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n/g,lineEnding);
  const buf=Buffer.from((orig[0]===239&&orig[1]===187&&orig[2]===191?'\uFEFF':'')+code,'utf8');
  changes.push({relative,path:p,from:orig,to:buf,action:'update'});
 }
 // Preserve manual wallet tests; remove only the obsolete automatic-payout suite.
 {
  const relative='apps/api/src/wallet/wallet-withdrawal.spec.ts',p=path.join(root,relative),from=fs.readFileSync(p);
  let text=from.toString('utf8'),t=tree(ts,text,relative),cuts=[];
  for(const statement of t.statements){
   if(ts.isExpressionStatement(statement)&&ts.isCallExpression(statement.expression)){
    const call=statement.expression;
    if(call.expression.getText(t)==='describe' && ts.isStringLiteral(call.arguments[0]) &&
       /automatic payout reservation|asaas payout/i.test(call.arguments[0].text)){
      cuts.push([statement.getStart(t),statement.end]);
    }
   }
   if(ts.isExpressionStatement(statement)&&ts.isCallExpression(statement.expression)&&/^(vi|jest)\.mock$/.test(statement.expression.expression.getText(t))&&statement.expression.arguments[0]&&/asaas[-/.]/i.test(statement.expression.arguments[0].getText(t)))cuts.push([statement.getStart(t),statement.end]);
   if(ts.isFunctionDeclaration(statement)&&statement.name?.getText(t)==='automatic')cuts.push([statement.getStart(t),statement.end]);
   if(ts.isVariableStatement(statement)&&statement.declarationList.declarations.some(d=>d.name.getText(t)==='automatic'))cuts.push([statement.getStart(t),statement.end]);
   if(ts.isImportDeclaration(statement)&&/asaas[-/.]/i.test(statement.moduleSpecifier.getText(t)))cuts.push([statement.getStart(t),statement.end]);
  }
  for(const [a,b] of cuts.sort((x,y)=>y[0]-x[0]))text=text.slice(0,a)+text.slice(b);
  tree(ts,text,relative);
  changes.push({relative,path:p,from,to:Buffer.from(text,'utf8'),action:'update'});
 }
 const walletDir=path.join(api,'src','wallet');
 for(const item of fs.readdirSync(walletDir)){
  if(/^asaas[-.\w]*\.ts$/i.test(item)){
   const relative='apps/api/src/wallet/'+item,p=path.join(root,relative);
   changes.push({relative,path:p,from:fs.readFileSync(p),to:null,action:'remove'});
  }
 }
 // Remove only unused local provider settings; preserve all other env values and never print secrets.
 for(const rel of ['.env','.env.local','apps/api/.env','apps/api/.env.local']){
  const p=path.join(root,rel);
  if(!fs.existsSync(p))continue;
  const from=fs.readFileSync(p);
  const content=from.toString('utf8').replace(/^[ \t]*ASAAS_[A-Za-z_0-9]+[ \t]*=[^\r\n]*(?:\r?\n|$)/gm,'');
  changes.push({relative:rel,path:p,from,to:Buffer.from(content,'utf8'),action:'update'});
 }
 const modifications=changes.filter(x=>x.to===null||!x.from.equals(x.to));
 if(!modifications.length){console.log('Nenhuma alteracao nova. Verifique se os servicos de producao ja foram atualizados.');return;}
 console.log('CONFERINDO diagnosticos de compilacao existentes...');
 const beforeApi=typeDiagnostics('apps/api');
 const beforeAdmin=typeDiagnostics('apps/admin');
 await legacyReadOnlyCount();
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-RemocaoAsaas-'+new Date().toISOString().replace(/[:.]/g,'-'));
 fs.mkdirSync(backup,{recursive:true});
 for(const item of modifications){const target=path.join(backup,item.relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,item.from);}
 let changed=[];
 try{
  for(const item of modifications){
   changed.push(item);
   if(item.to===null)fs.rmSync(item.path,{force:true});
   else fs.writeFileSync(item.path,item.to);
   console.log((item.action==='remove'?'DESATIVADO/ARQUIVADO: ':'ATUALIZADO: ')+item.relative);
  }
  scanRuntime();
  checkCommand('npx vitest run src/wallet/finance.spec.ts src/wallet/wallet-withdrawal.spec.ts','apps/api');
  noNewTS('apps/api',beforeApi);
  noNewTS('apps/admin',beforeAdmin);
 }catch(e){
  for(const item of changed.reverse())fs.writeFileSync(item.path,item.from);
  console.error('ROLLBACK: todos os arquivos foram restaurados. Backup: '+backup);
  throw e;
 }
 console.log('SUCESSO: Asaas desconectado dos endpoints, modulo e disparo automatico LOCAL da API.');
 console.log('Nao foram alterados: tabela historica AsaasPayout, saques existentes, saldo, Stripe, cancelamentos, Flutter ou painel Admin.');
 console.log('BACKUP: '+backup);
 console.log('ACAO NECESSARIA: reinicie a API local e publique a versao atualizada em todos os servidores (Railway). Desative ASAAS_* e os webhooks no provedor/cloud.');
 console.log('Nao pague manualmente saques legados antes de verificar no Asaas se uma transferencia ja foi enviada ou liquidada.');
}
main().catch(e=>{console.error('ERRO: '+e.message);process.exitCode=1;});
