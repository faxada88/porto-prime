'use strict';
// Porto Prime: Stripe test Pix fast confirmation + encoding-safe Pix status labels.
// Strictly limited to test-key billing email and 3 presentation strings.
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const paths={
 api:'apps/api/src/payments/payments.service.ts',
 ui:'apps/mobile/lib/features/checkout/presentation/widgets/native_payment_modals.dart'
};
function patchApi(s){
 const a=s.indexOf('async nativePix(');
 const b=s.indexOf('private pixResponse(',a);
 if(a<0||b<0)throw Error('Fluxo Pix da API nao encontrado. Nenhum arquivo alterado.');
 let body=s.slice(a,b);
 const marker="secret.startsWith('sk_test_') ? 'succeed_immediately@example.com' : user.email";
 if(body.includes(marker))return s;
 const re=/('payment_method_data\[billing_details\]\[email\]'\s*:\s*)user\.email\b/g;
 const count=(body.match(re)||[]).length;
 if(count!==1)throw Error('Email Pix da API fora do padrao ('+count+'). Nenhum arquivo alterado.');
 body=body.replace(re,(_full,prefix)=>prefix+marker);
 return s.slice(0,a)+body+s.slice(b);
}
function patchUi(s){
 const a=s.indexOf('class _NativePixModalState ');
 if(a<0)throw Error('Tela Pix nao localizada. Nenhum arquivo alterado.');
 const b=s.indexOf('class _PixQrFallback',a);
 let body=b<0?s.slice(a):s.slice(a,b);
 if(!body.includes('_verifyFeedback'))throw Error('Status Pix personalizado nao localizado. Nenhum arquivo alterado.');
 const data=[
  {prefix:'Consultando Stripe',text:'Consultando Stripe\\u2026'},
  {prefix:'Pix ainda',text:'Pix ainda n\\u00e3o confirmado \\u00b7 verificar'},
  {prefix:'Falha na consulta',text:'Falha na consulta \\u00b7 verificar novamente'}
 ];
 for(const item of data){
  const re=/(_verifyFeedback\s*=\s*')([^']*)(')/g;
  let matched=0;
  body=body.replace(re,(_all,prefix,current,suffix)=>{
   if(!current.startsWith(item.prefix))return _all;
   matched++;
   return prefix+item.text+suffix;
  });
  if(matched>1)throw Error('Mensagens Pix duplicadas: '+item.prefix+'. Nenhum arquivo alterado.');
  if(item.prefix==='Pix ainda'&&matched!==1)
   throw Error('Mensagem Pix pendente nao encontrada. Nenhum arquivo alterado.');
 }
 return b<0?s.slice(0,a)+body:s.slice(0,a)+body+s.slice(b);
}
function cmd(folder,command,limit=180000){
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',command],{
  cwd:path.join(root,folder),encoding:'utf8',maxBuffer:24*1024*1024,windowsHide:true,timeout:limit
 });
 if(r.error)throw Error('Falha ao validar '+folder+': '+r.error.message);
 return {status:r.status,output:(r.stdout||'')+'\n'+(r.stderr||'')};
}
function tsErrors(result){
 return result.output.split(/\r?\n/).filter(line=>/error TS\d+:/i.test(line)).map(x=>x.trim()).sort();
}
function main(){
 if(process.platform!=='win32')throw Error('Execute no PowerShell do Windows.');
 const entries=[
  {rel:paths.api,patch:patchApi},{rel:paths.ui,patch:patchUi}
 ];
 let changes=[];
 for(const e of entries){
  const filename=path.join(root,e.rel);
  const old=fs.readFileSync(filename);
  const oldString=old.toString('utf8');
  const next=e.patch(oldString);
  const result=Buffer.from(next,'utf8');
  if(!old.equals(result))changes.push({rel:e.rel,filename,old,result});
 }
 if(!changes.length){console.log('SUCESSO: simulacao Pix rapido e textos ja corrigidos.');return;}
 const api=changes.find(e=>e.rel===paths.api);
 if(api&&!api.result.toString('utf8').includes("secret.startsWith('sk_test_') ? 'succeed_immediately@example.com' : user.email")){
  throw Error('Guarda de ambiente Stripe nao validada. Nenhum arquivo alterado.');
 }
 console.log('VALIDANDO API ANTES DA ALTERACAO (somente leitura)...');
 const before=tsErrors(cmd('apps/api','npx tsc --noEmit --pretty false'));
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-StripePixTesteRapido-'+new Date().toISOString().replace(/[:.]/g,'-'));
 for(const e of changes){
  const dest=path.join(backup,e.rel);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,e.old);
 }
 try{
  for(const e of changes){
   fs.writeFileSync(e.filename,e.result);
   console.log('ATUALIZADO: '+e.rel);
  }
  console.log('VALIDANDO API DEPOIS DA ALTERACAO...');
  const after=tsErrors(cmd('apps/api','npx tsc --noEmit --pretty false'));
  const delta=after.filter(x=>!before.includes(x));
  if(delta.length)throw Error('Novos erros TypeScript: '+delta.join(' | '));
  console.log('TypeScript: '+before.length+' diagnosticos preexistentes; zero novos.');
  console.log('VALIDANDO PIX FLUTTER...');
  const dart=cmd('apps/mobile','flutter analyze --no-pub lib/features/checkout/presentation/widgets/native_payment_modals.dart');
  console.log(dart.output.slice(-8000));
  if(dart.output.split(/\r?\n/).some(x=>/^\s*error\s*[-\u2022]\s*/i.test(x))||
    (dart.status!==0&&!/issues found|No issues found/i.test(dart.output))){
    throw Error('Falha na analise Flutter.');
  }
 }catch(e){
  for(const ch of changes)fs.writeFileSync(ch.filename,ch.old);
  console.error('REVERTIDO: arquivos originais restaurados. BACKUP: '+backup);
  throw e;
 }
 console.log('SUCESSO: Pix em Stripe TESTE simula pagamento aprovado em segundos, conforme documentacao Stripe.');
 console.log('PRODUCAO: billing email e fluxo intactos quando Stripe usa sk_live_.');
 console.log('UI: texto Pix pendente corrigido sem alterar regras de pagamento.');
 console.log('IMPORTANTE: gere um NOVO Pix de teste; codigos antigos nao podem ser reconfigurados.');
 console.log('BACKUP: '+backup);
 console.log('API: em start:dev, reinicializacao e automatica; caso contrario, reinicie a API.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
