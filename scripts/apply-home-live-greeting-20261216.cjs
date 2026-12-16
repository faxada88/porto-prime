'use strict';
// Customer Home greeting follows Porto Seguro/Bahia time, updating on time boundaries and resume.
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const relative='apps/mobile/lib/features/home/presentation/pages/home_page.dart';
const file=path.join(root,relative);
function patch(text){
 const s=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 if(s.includes('class _HomePageState extends State<HomePage> with WidgetsBindingObserver')&&s.includes('_primeGreetingPeriod'))return s;
 if(s.includes('class _HomePageState extends State<HomePage>')||s.includes('_primeGreetingPeriod'))
  throw Error('Saudacao parcial localizada. Nenhum arquivo alterado.');
 const header=/class\s+HomePage\s+extends\s+StatelessWidget\s*\{\s*const\s+HomePage\s*\(\s*\{\s*super\.key\s*\}\s*\)\s*;/g;
 if((s.match(header)||[]).length!==1)throw Error('Estrutura da Home diferente. Nenhum arquivo alterado.');
 const greeting=/\$\{\s*DateTime\.now\(\)\.hour\s*<\s*12\s*\?\s*'Bom dia'\s*:\s*DateTime\.now\(\)\.hour\s*<\s*18\s*\?\s*'Boa tarde'\s*:\s*'Boa noite'\s*\}/g;
 if((s.match(greeting)||[]).length!==1)throw Error('Saudacao original nao encontrada de modo unico. Nenhum arquivo alterado.');
 let next=s;
 if(!next.includes("import 'dart:async';"))next="import 'dart:async';\n"+next;
 const state=[
  'class HomePage extends StatefulWidget {',
  ' const HomePage({super.key});',
  ' @override',
  ' State<HomePage> createState()=>_HomePageState();',
  '}',
  '',
  'class _HomePageState extends State<HomePage> with WidgetsBindingObserver {',
  ' // Porto Seguro: UTC-03, sem horario de verao.',
  ' DateTime get _primeBahiaNow => DateTime.now().toUtc().subtract(const Duration(hours:3));',
  ' int get _primeGreetingPeriod {',
  '  final hour=_primeBahiaNow.hour;',
  '  return hour<12?0:hour<18?1:2;',
  ' }',
  ' late int _primeShownPeriod=_primeGreetingPeriod;',
  ' Timer? _primeGreetingTimer;',
  '',
  ' @override',
  ' void initState(){',
  '  super.initState();',
  '  WidgetsBinding.instance.addObserver(this);',
  '  _primeScheduleNextGreeting();',
  ' }',
  '',
  ' void _primeRefreshGreeting(){',
  '  if(!mounted)return;',
  '  final next=_primeGreetingPeriod;',
  '  if(next!=_primeShownPeriod)setState(()=>_primeShownPeriod=next);',
  ' }',
  '',
  ' void _primeScheduleNextGreeting(){',
  '  _primeGreetingTimer?.cancel();',
  '  final now=_primeBahiaNow;',
  '  final hour=now.hour;',
  '  final nextHour=hour<12?12:hour<18?18:24;',
  '  final seconds=(nextHour-hour)*3600-now.minute*60-now.second;',
  '  _primeGreetingTimer=Timer(Duration(seconds:seconds)+const Duration(milliseconds:250),(){',
  '   if(!mounted)return;',
  '   _primeRefreshGreeting();',
  '   _primeScheduleNextGreeting();',
  '  });',
  ' }',
  '',
  ' @override',
  ' void didChangeAppLifecycleState(AppLifecycleState state){',
  '  if(state==AppLifecycleState.resumed){',
  '   _primeRefreshGreeting();',
  '   _primeScheduleNextGreeting();',
  '  }',
  ' }',
  '',
  ' @override',
  ' void dispose(){',
  '  _primeGreetingTimer?.cancel();',
  '  WidgetsBinding.instance.removeObserver(this);',
  '  super.dispose();',
  ' }',
  ''
 ].join('\n');
 next=next.replace(header,state);
 const dynamicGreeting='$'+"{_primeShownPeriod==0?'Bom dia':_primeShownPeriod==1?'Boa tarde':'Boa noite'}";
 next=next.replace(greeting,dynamicGreeting);
 if(!next.includes('greeting:\''+dynamicGreeting))throw Error('Saudacao dinamica nao foi inserida. Nenhum arquivo alterado.');
 return next;
}
function flutterAnalyze(){
 const c=cp.spawnSync('cmd.exe',['/d','/s','/c','flutter analyze --no-pub lib/features/home/presentation/pages/home_page.dart'],{
  cwd:path.join(root,'apps','mobile'),encoding:'utf8',windowsHide:true,maxBuffer:15*1024*1024
 });
 if(c.error)throw Error('Flutter indisponivel: '+c.error.message);
 const output=(c.stdout||'')+'\n'+(c.stderr||'');
 console.log(output.slice(-10000));
 const errs=output.split(/\r?\n/).filter(x=>/^\s*error\s*[-\u2022]\s*/i.test(x));
 if(errs.length||(c.status!==0&&!/issues found|No issues found/i.test(output)))
  throw Error('Erro de analise Flutter: restaurando a Home original.');
}
function main(){
 if(process.platform!=='win32')throw Error('Execute no PowerShell do Windows.');
 const original=fs.readFileSync(file),old=original.toString('utf8');
 const patched=patch(old);
 const eol=old.includes('\r\n')?'\r\n':'\n';
 const bom=original[0]===239&&original[1]===187&&original[2]===191;
 const updated=Buffer.from((bom?'\uFEFF':'')+patched.replace(/\n/g,eol),'utf8');
 if(original.equals(updated)){console.log('SUCESSO: saudacao dinamica ja instalada.');return;}
 const dir=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-SaudacaoTempoReal-'+new Date().toISOString().replace(/[:.]/g,'-'));
 const saved=path.join(dir,relative);
 fs.mkdirSync(path.dirname(saved),{recursive:true});
 fs.writeFileSync(saved,original);
 try{
  fs.writeFileSync(file,updated);
  console.log('ATUALIZADO: '+relative);
  console.log('VALIDANDO FLUTTER...');
  flutterAnalyze();
 }catch(e){
  fs.writeFileSync(file,original);
  console.error('ROLLBACK: arquivo original restaurado. BACKUP: '+dir);
  throw e;
 }
 console.log('SUCESSO: Bom dia 00:00-11:59, Boa tarde 12:00-17:59, Boa noite 18:00-23:59 (Porto Seguro).');
 console.log('ATUALIZACAO: virada do periodo e retorno ao aplicativo; sem relogar.');
 console.log('BACKUP: '+dir);
 console.log('ESCOPO: somente Home cliente; API, Stripe, saques, Admin, pedidos e checkout preservados.');
 console.log('Recompile o Flutter para aplicar no emulador.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
