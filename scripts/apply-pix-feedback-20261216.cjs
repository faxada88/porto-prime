'use strict';
/* UX-only Pix verification response. Does not alter the payment authority. */
const fs=require('fs');
const path=require('path');
const os=require('os');
const cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const rel='apps/mobile/lib/features/checkout/presentation/widgets/native_payment_modals.dart';
const file=path.join(root,rel);

function replaceOne(source,re,replacement,description) {
  const matches=source.match(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))||[];
  if(matches.length!==1)throw Error('Estrutura local inesperada ('+description+'): '+matches.length+'. Nenhum arquivo alterado.');
  return source.replace(re,replacement);
}
function patch(input){
  const lf=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const start=lf.indexOf('class _NativePixModalState ');
  if(start<0)throw Error('Tela Pix nao localizada. Nenhum arquivo alterado.');
  const next=lf.indexOf('class _PixQrFallback',start);
  const end=next<0?lf.length:next;
  let body=lf.slice(start,end);
  if(body.includes('void _checkNow()')&&body.includes('// PIX_MANUAL_FEEDBACK'))return lf;
  if(body.includes('void _checkNow()')||body.includes('_verifyFeedback ??'))throw Error('Correcao Pix parcial detectada. Nenhum arquivo alterado.');

  body=replaceOne(body,/\bString\?\s*_error\s*;/,
    match=>match+'\n  String? _verifyFeedback;',
    'campo do resultado de verificacao');

  const checkMethod=/\bFuture<void>\s+_check\s*\(\s*\)\s*async\s*\{/;
  body=replaceOne(body,checkMethod,
    match=>[
      'void _checkNow() {',
      '    if (_loading || _closing || !mounted) return;',
      "    setState(() => _verifyFeedback = 'Consultando Stripe…');",
      '    if (!_checking) _check();',
      '  }',
      '',
      '  '+match
    ].join('\n'),
    'botao de consulta manual');

  const begin=body.search(checkMethod);
  const after=body.indexOf('Future<void> _copy',begin);
  if(begin<0||after<0)throw Error('Metodo de consulta Pix personalizado nao reconhecido. Nenhum arquivo alterado.');
  let verify=body.slice(begin,after);
  verify=replaceOne(verify,/setState\s*\(\s*\(\s*\)\s*=>\s*_error\s*=\s*null\s*\)\s*;/,
    [
     'setState(() {',
     '        _error = null;',
     "        if (_verifyFeedback != null) _verifyFeedback = 'Pix ainda não confirmado · verificar';",
     '      });'
    ].join('\n'),
    'resposta do Stripe quando Pix esta pendente');
  verify=replaceOne(verify,/\bcatch\s*\([^)]*\)\s*\{/,
    match=>match+"\n      if (_verifyFeedback != null) _verifyFeedback = 'Falha na consulta · verificar novamente';",
    'falha temporaria ao consultar Stripe');
  body=body.slice(0,begin)+verify+body.slice(after);

  body=replaceOne(body,
    /onPressed\s*:\s*(?:_checking\s*\|\|\s*_loading|_loading\s*\|\|\s*_checking)\s*\?\s*null\s*:\s*_check\b/,
    'onPressed: _loading || _closing ? null : _checkNow',
    'acionamento do botao Ja paguei');

  // The real app can use TextButton, OutlinedButton or a translated label.
  // Show the status as its own widget, not by matching literal button text.
  const verifyButton=body.search(/onPressed\s*:\s*_loading\s*\|\|\s*_closing\s*\?\s*null\s*:\s*_checkNow\b/);
  if(verifyButton<0)throw Error('Botao de verificacao Pix nao localizado. Nenhum arquivo alterado.');
  const prefix=body.slice(0,verifyButton);
  const buttons=[...prefix.matchAll(/\b(?:TextButton|OutlinedButton|FilledButton)\.icon\s*\(/g)];
  if(!buttons.length)throw Error('Widget do botao Pix nao localizado. Nenhum arquivo alterado.');
  const button=buttons[buttons.length-1];
  if(verifyButton-button.index>230)throw Error('Botao Pix distante do acionamento. Nenhum arquivo alterado.');
  const feedbackWidget=[
    '// PIX_MANUAL_FEEDBACK',
    'if (_verifyFeedback != null)',
    '  Padding(',
    '    padding: const EdgeInsets.symmetric(vertical: 8),',
    '    child: PrimeText(',
    '      _verifyFeedback!,',
    '      textAlign: TextAlign.center,',
    '      style: const TextStyle(fontSize: 12, color: AppColors.ocean700),',
    '    ),',
    '  ),',
    '  '
  ].join('\n');
  body=body.slice(0,button.index)+feedbackWidget+body.slice(button.index);

  let updated=lf.slice(0,start)+body+lf.slice(end);
  if(updated.includes('Acompanhamos o status a cada 5 segundos.')){
    updated=replaceOne(updated,/Acompanhamos o status a cada 5 segundos\./,
      'Acompanhamos o status a cada 2 segundos.',
      'informacao de intervalo Pix');
  }
  if(!updated.includes("Pix ainda não confirmado · verificar")||
     !updated.includes('onPressed: _loading || _closing ? null : _checkNow'))
    throw Error('Resultado Pix nao foi instalado integralmente.');
  return updated;
}
function flutterCheck(){
  const r=cp.spawnSync('cmd.exe',['/d','/s','/c',
   'flutter analyze --no-pub lib/features/checkout/presentation/widgets/native_payment_modals.dart'],{
   cwd:path.join(root,'apps','mobile'),encoding:'utf8',maxBuffer:20*1024*1024,windowsHide:true
  });
  if(r.error)throw Error('Erro ao executar Flutter: '+r.error.message);
  const output=(r.stdout||'')+'\n'+(r.stderr||'');
  console.log(output.slice(-10000));
  if(output.split(/\r?\n/).some(x=>/^\s*error\s*[-•]\s*/i.test(x)) ||
    (r.status!==0&&!/issues found|No issues found/i.test(output))){
    throw Error('Analise Flutter nao foi aprovada. Arquivo original sera restaurado.');
  }
}
function main(){
 if(process.platform!=='win32')throw Error('Execute no Windows PowerShell.');
 const bytes=fs.readFileSync(file),old=bytes.toString('utf8');
 const next=patch(old);
 const bom=bytes[0]===239&&bytes[1]===187&&bytes[2]===191;
 const newline=old.includes('\r\n')?'\r\n':'\n';
 const result=Buffer.from((bom?'\uFEFF':'')+next.replace(/\n/g,newline),'utf8');
 if(bytes.equals(result)){console.log('SUCESSO: feedback de confirmacao Pix ja instalado.');return;}
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-PixVerificacao-'+new Date().toISOString().replace(/[:.]/g,'-'));
 const out=path.join(backup,rel);
 fs.mkdirSync(path.dirname(out),{recursive:true});
 fs.writeFileSync(out,bytes);
 try{
  fs.writeFileSync(file,result);
  console.log('ATUALIZADO: '+rel);
  console.log('VALIDANDO: Flutter analyze...');
  flutterCheck();
 }catch(e){
  fs.writeFileSync(file,bytes);
  console.error('ALTERACAO REVERTIDA. BACKUP: '+backup);
  throw e;
 }
 console.log('SUCESSO: o botao Ja paguei exibe verificando, Pix pendente ou erro de consulta.');
 console.log('CONFIRMACAO: somente o backend Stripe pode reconhecer um pagamento real.');
 console.log('INTERVALO: consulta automatica de 2 segundos; texto atualizado.');
 console.log('ESCOPO: somente a interface Pix, sem API, banco, pagamentos, Admin, motoboy ou carteira.');
 console.log('BACKUP: '+backup);
 console.log('Recompile o app Flutter para visualizar a alteracao.');
}
try{main();}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
