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
 s=change(s,
  'const NativePixModal({super.key,required this.load,required this.verify});',
  'const NativePixModal({super.key,required this.load,required this.verify,required this.paymentUpdates,required this.isConfirmed});',
  'construtor do Pix');
 s=change(s,
  ' final Future<bool> Function() verify;',
  ' final Future<bool> Function() verify;\n final Listenable paymentUpdates;\n final bool Function() isConfirmed;',
  'eventos do pagamento');
 s=change(s,
  'super.initState();WidgetsBinding.instance.addObserver(this);_load();',
  'super.initState();WidgetsBinding.instance.addObserver(this);widget.paymentUpdates.addListener(_onPaymentChanged);_load();',
  'registro de eventos no Pix');
 s=change(s,
  'Timer.periodic(const Duration(seconds:5),(_){if(_foreground)_check();});',
  'Timer.periodic(const Duration(seconds:2),(_){if(_foreground)_check();});',
  'verificacao agil do Pix');
 s=change(s,
  '@override void dispose(){_timer?.cancel();WidgetsBinding.instance.removeObserver(this);super.dispose();}',
  '@override void dispose(){_timer?.cancel();widget.paymentUpdates.removeListener(_onPaymentChanged);WidgetsBinding.instance.removeObserver(this);super.dispose();}',
  'limpeza do evento Pix');
 s=change(s,
  ' void _paid(){',
  ' void _onPaymentChanged(){\n  if(!mounted||_closing)return;\n  if(widget.isConfirmed())_paid();\n }\n void _paid(){',
  'reacao a confirmacao em tempo real');
 return s;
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
 s=change(s,
  "              verify:()=>AppState.instance.refreshPayment(widget.orderId),",
  [
   "              verify:()async{final status=await AppState.instance.checkPaymentStatus(widget.orderId);return status['paid']==true;},",
   '              paymentUpdates:AppState.instance,',
   '              isConfirmed:()=>AppState.instance.orders.any((order)=>',
   "                order is Map && order['id']?.toString()==widget.orderId && order['paymentStatus']=='PAID'),"
  ].join('\n'),
  'confirmacao rapida do Pix sem recarga dupla');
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
