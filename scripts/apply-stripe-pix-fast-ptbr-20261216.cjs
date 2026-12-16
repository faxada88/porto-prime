'use strict';
/* Scope: Native Pix confirmation and native Stripe PaymentSheet language only.
   No Stripe payment status is ever trusted from a client-side click. */
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const project=path.join(root,'apps','mobile');
const relative={
 checkout:'apps/mobile/lib/features/checkout/presentation/pages/stripe_checkout_page.dart',
 pix:'apps/mobile/lib/features/checkout/presentation/widgets/native_payment_modals.dart'
};
function change(source,oldText,newText,name){
 if(source.includes(newText))return source;
 if(source.split(oldText).length!==2)throw Error('Estrutura diferente do checkout local: '+name+'. Nenhum arquivo alterado.');
 return source.replace(oldText,newText);
}
function patchPix(s){
 const start=s.indexOf('class NativePixModal ');
 const state=s.indexOf('class _NativePixModalState ',start);
 if(start<0||state<0)throw Error('Widget Pix nao localizado. Nenhum arquivo alterado.');
 let widget=s.slice(start,state),body=s.slice(state);
 if(!widget.includes('this.paymentUpdates')||!widget.includes('this.isConfirmed')){
  const ctor=widget.match(/\b((?:const\s+)?NativePixModal\s*\(\s*\{)([\s\S]*?)(\}\s*\)\s*(?::[\s\S]{0,160}?)?;)/);
  if(!ctor)throw Error('Construtor Pix nao reconhecido. Nenhum arquivo alterado.');
  let added=[];
  if(!ctor[2].includes('this.paymentUpdates'))added.push('required this.paymentUpdates');
  if(!ctor[2].includes('this.isConfirmed'))added.push('required this.isConfirmed');
  if(added.length){
   const separator=ctor[2].trimEnd().endsWith(',')?' ':', ';
   widget=widget.replace(ctor[0],ctor[1]+ctor[2]+separator+added.join(', ')+ctor[3]);
  }
 }
 if(!/\bListenable\s+paymentUpdates\s*;/.test(widget)||!/\bisConfirmed\s*;/.test(widget)){
  const index=widget.search(/@override\s+State\s*<\s*NativePixModal\s*>/);
  if(index<0)throw Error('Campos Pix nao localizados. Nenhum arquivo alterado.');
  const fields=[
   !/\bListenable\s+paymentUpdates\s*;/.test(widget)?'final Listenable paymentUpdates;':'',
   !/\bisConfirmed\s*;/.test(widget)?'final bool Function() isConfirmed;':''
  ].filter(Boolean).join('\n ');
  widget=widget.slice(0,index)+fields+'\n '+widget.slice(index);
 }
 if(!body.includes('widget.paymentUpdates.addListener(_onPaymentChanged)')){
  const re=/WidgetsBinding\.instance\.addObserver\s*\(\s*this\s*\)\s*;/;
  if(!re.test(body))throw Error('Registro de ciclo Pix nao localizado. Nenhum arquivo alterado.');
  body=body.replace(re,match=>match+'widget.paymentUpdates.addListener(_onPaymentChanged);');
 }
 if(!body.includes('widget.paymentUpdates.removeListener(_onPaymentChanged)')){
  const re=/WidgetsBinding\.instance\.removeObserver\s*\(\s*this\s*\)\s*;/;
  if(!re.test(body))throw Error('Limpeza de ciclo Pix nao localizada. Nenhum arquivo alterado.');
  body=body.replace(re,match=>'widget.paymentUpdates.removeListener(_onPaymentChanged);'+match);
 }
 if(!body.includes('void _onPaymentChanged()')){
  const re=/\bvoid\s+_paid\s*\(\s*\)\s*\{/;
  if(!re.test(body))throw Error('Finalizacao Pix nao localizada. Nenhum arquivo alterado.');
  body=body.replace(re,match=>[
    'void _onPaymentChanged(){',
    '  if(!mounted)return;',
    '  if(widget.isConfirmed())_paid();',
    ' }',
    ' '+match
   ].join('\n'));
 }
 body=body.replace(/(\bTimer\.periodic\s*\(\s*(?:const\s+)?Duration\s*\(\s*seconds\s*:\s*)(\d+)(\s*\))/g,
  (all,a,n,c)=>Number(n)>2?a+'2'+c:all);
 return s.slice(0,start)+widget+body;
}
function patchCheckout(s){
 s=change(s,
  "import 'package:flutter/material.dart';",
  "import 'package:flutter/material.dart';\nimport 'package:flutter/services.dart';",
  'canal de idioma do Stripe');
 s=change(s,
  'WidgetsBinding.instance.addObserver(this);',
  'WidgetsBinding.instance.addObserver(this);\n    AppState.instance.addListener(_onOrderPaid);',
  'ouvinte de pagamento confirmado');
 s=change(s,
  '  Future<void> _configure() async {',
  [
   '  void _onOrderPaid() {',
   '    if (!mounted || _finishingPayment || _nativeModalOpen) return;',
   '    final confirmed = AppState.instance.orders.any((order) =>',
   "      order is Map && order['id']?.toString() == widget.orderId && order['paymentStatus'] == 'PAID');",
   '    if (!confirmed) return;',
   '    _webPaymentPoll?.cancel();',
   '    _finishPaidPayment().catchError((Object _) {',
   '      if (mounted) {',
   '        _finishingPayment = false;',
   "        setState(() => error = 'Pagamento confirmado. Não foi possível carregar os detalhes do pedido; tente novamente.');",
   '      }',
   '    });',
   '  }',
   '',
   '  Future<void> _setStripeNativeLocale(String tag) async {',
   '    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;',
   '    try {',
   "      await const MethodChannel('porto_prime/language')",
   "          .invokeMethod<void>('setLanguage', {'language': tag});",
   '    } catch (_) {',
   '      // If the native platform channel is unavailable, retain Stripe defaults.',
   '    }',
   '  }',
   '',
   '  Future<void> _configure() async {'
  ].join('\n'),
  'ouvinte do pedido e localizacao nativa do Stripe');
 s=change(s,
  'Timer.periodic(const Duration(seconds: 3), (_) => _checkWebPayment());',
  'Timer.periodic(const Duration(seconds: 2), (_) => _checkWebPayment());',
  'intervalo entre verificacoes');
 s=change(s,
  'final paid = await AppState.instance.refreshPayment(widget.orderId);',
  "final result = await AppState.instance.checkPaymentStatus(widget.orderId);\n      final paid = result['paid'] == true;",
  'remover consultas duplicadas depois de confirmar');
 // Preserve customized local catch handlers: only prepend a narrowly scoped guard.
 // A transient Stripe/network failure must not cancel the status timer before 90s.
 if(!s.includes('// PORTO_PRIME_PIX_TRANSIENT_RETRY')) {
  const begin=s.indexOf('Future<void> _checkWebPayment()');
  const after=begin>=0?s.indexOf('void dispose()',begin):-1;
  if(begin<0||after<0)throw Error('Estrutura diferente do checkout local: método de verificação. Nenhum arquivo alterado.');
  const segment=s.slice(begin,after);
  const matches=[...segment.matchAll(/catch\s*\([^)]*\)\s*\{/g)];
  if(matches.length===1){
   const match=matches[0];
   const insertion=[
    '',
    '      // PORTO_PRIME_PIX_TRANSIENT_RETRY',
    '      if (mounted && DateTime.now().difference(_checkStarted ?? DateTime.now()).inSeconds < 90) {',
    '        return; // Keep polling: original catch behavior runs after the window.',
    '      }'
   ].join('\n');
   s=s.slice(0,begin+match.index+match[0].length)+insertion+s.slice(begin+match.index+match[0].length);
  } else if(matches.length===0) {
   // Existing customer-specific handler may already treat transient failures.
   console.log('PRESERVADO: tratador de erro personalizado na verificacao Pix.');
  } else {
   throw Error('Estrutura diferente do checkout local: tratamento de erro Pix. Nenhum arquivo alterado.');
  }
 }

 s=change(s,
  '    WidgetsBinding.instance.removeObserver(this);',
  '    AppState.instance.removeListener(_onOrderPaid);\n    WidgetsBinding.instance.removeObserver(this);',
  'limpeza de listener do checkout');
 // Keep local verify callbacks when customized; add only the new event bridge.
 if(!s.includes('paymentUpdates:AppState.instance')){
  const matches=s.match(/NativePixModal\s*\(/g)||[];
  if(matches.length!==1)throw Error('Janela Pix nao localizada de modo unico. Nenhum arquivo alterado.');
  const args=[
   'paymentUpdates:AppState.instance,',
   'isConfirmed:()=>AppState.instance.orders.any((order)=>',
   "  order is Map && order['id']?.toString()==widget.orderId && order['paymentStatus']=='PAID'),"
  ].join('\n              ');
  s=s.replace(/NativePixModal\s*\(/,found=>found+'\n              '+args+'\n              ');
 }
 s=s.replace(/verify\s*:\s*\(\)\s*=>\s*AppState\.instance\.refreshPayment\s*\(\s*widget\.orderId\s*\)/,
  "verify:()async{final status=await AppState.instance.checkPaymentStatus(widget.orderId);return status['paid']==true;}");

 s=change(s,
  "      const merchant=String.fromEnvironment('STRIPE_APPLE_MERCHANT_ID');\n      await Stripe.instance.initPaymentSheet(",
  "      final initialLanguage=AppLanguage.instance.locale.toLanguageTag();\n      await _setStripeNativeLocale('pt-BR');\n      try {\n      const merchant=String.fromEnvironment('STRIPE_APPLE_MERCHANT_ID');\n      await Stripe.instance.initPaymentSheet(",
  'idioma brasileiro antes do formulario de cartao');
 s=change(s,
  "        paymentIntentClientSecret:widget.clientSecret,merchantDisplayName:'Porto Prime',",
  "        paymentIntentClientSecret:widget.clientSecret,merchantDisplayName:'Porto Prime',\n        primaryButtonLabel:'Pagar agora',",
  'botao em portugues no formulario Stripe');
 s=change(s,
  '      await Stripe.instance.presentPaymentSheet();\n      _nativePaymentStarted=true;\n      return true;',
  [
   '      await Stripe.instance.presentPaymentSheet();',
   '      _nativePaymentStarted=true;',
   '      return true;',
   '      } finally {',
   "        if (initialLanguage != 'pt-BR') await _setStripeNativeLocale(initialLanguage);",
   '      }'
  ].join('\n'),
  'restaurar idioma escolhido do aplicativo');
 return s;
}
function flutterCheck(){
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',
  'flutter analyze --no-pub lib/features/checkout/presentation/pages/stripe_checkout_page.dart lib/features/checkout/presentation/widgets/native_payment_modals.dart'],{
  cwd:project,encoding:'utf8',maxBuffer:30*1024*1024,windowsHide:true
 });
 if(r.error)throw Error('Flutter: '+r.error.message);
 const output=(r.stdout||'')+'\n'+(r.stderr||'');
 process.stdout.write(output.slice(-14000));
 const errors=output.split(/\r?\n/).filter(x=>/^\s*error\s*[-•]\s*/i.test(x));
 if(errors.length||r.status!==0&&!/issues found|No issues found/i.test(output))
  throw Error('O Flutter identificou erros. Nenhuma alteracao sera mantida.');
 console.log('VALIDACAO: sem erros Flutter; avisos de lint nao bloqueiam.');
}
function main(){
 if(process.platform!=='win32')throw Error('Execute no PowerShell do Windows.');
 const tasks=[[relative.checkout,patchCheckout],[relative.pix,patchPix]];
 const modifications=[];
 for(const [rel,patch] of tasks){
  const absolute=path.join(root,rel);
  const original=fs.readFileSync(absolute);
  const text=original.toString('utf8');
  // Git on Windows commonly checks out Dart files with CRLF. Match on LF,
  // then restore the original line endings during the write.
  const next=patch(text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'));
  const bom=original[0]===239&&original[1]===187&&original[2]===191;
  const eol=text.includes('\r\n')?'\r\n':'\n';
  const updated=Buffer.from((bom?'\uFEFF':'')+next.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n/g,eol),'utf8');
  if(!original.equals(updated))modifications.push({rel,absolute,original,updated});
 }
 if(!modifications.length){console.log('SUCESSO: atualizacao Stripe/Pix ja instalada.');return;}
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-PixRapido-StripePTBR-'+new Date().toISOString().replace(/[:.]/g,'-'));
 fs.mkdirSync(backup,{recursive:true});
 for(const m of modifications){
  const dest=path.join(backup,m.rel);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,m.original);
 }
 const applied=[];
 try{
  for(const m of modifications){
   applied.push(m);
   fs.writeFileSync(m.absolute,m.updated);
   console.log('ATUALIZADO: '+m.rel);
  }
  flutterCheck();
 }catch(e){
  for(const m of applied.reverse())fs.writeFileSync(m.absolute,m.original);
  console.error('ROLLBACK COMPLETO. BACKUP: '+backup);
  throw e;
 }
 console.log('SUCESSO: confirmacao Pix mais rapida com eventos do pedido e formulario nativo Stripe em portugues (Android).');
 console.log('BACKUP: '+backup);
 console.log('NENHUMA ALTERACAO: API, banco, webhook, Stripe secret, regra de status, Admin, motoboy ou carteira.');
 console.log('O Pix continua sujeito a confirmacao real da Stripe. Reinicie/recompile o Flutter para aplicar.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
