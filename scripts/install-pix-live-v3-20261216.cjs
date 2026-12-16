'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=path.join(process.env.USERPROFILE||os.homedir(),'porto-prime-github');
const F={
 panel:'apps/admin/src/app/finance-panel.tsx',
 ui:'apps/admin/src/app/prime-manual-pix-modal.tsx',
 css:'apps/admin/src/app/prime-manual-pix-modal.css',
 live:'apps/mobile/lib/features/courier/presentation/widgets/courier_withdrawal_live_sheet.dart',
 courier:'apps/mobile/lib/features/courier/presentation/pages/courier_page.dart',
 state:'apps/mobile/lib/core/state/app_state.dart'
};
function gitContent(ref,file){
 const r=cp.spawnSync('git',['-C',root,'show',ref+':'+file],{encoding:null,windowsHide:true,maxBuffer:30*1024*1024});
 if(r.error||r.status!==0)throw Error('Arquivo '+file+' nao encontrado no GitHub.');
 return r.stdout;
}
function unique(s,old,value,name){
 if(s.includes(value))return s;
 const fragments=s.split(old);
 if(fragments.length!==2)throw Error('Estrutura personalizada nao reconhecida: '+name);
 return fragments.join(value);
}
function closing(s,open,left,right){
 let level=0,quote='',escaped=false,block=false,line=false;
 for(let i=open;i<s.length;i++){
  const ch=s[i],next=s[i+1];
  if(line){if(ch==='\n')line=false;continue;}
  if(block){if(ch==='*'&&next==='/'){block=false;i++;}continue;}
  if(quote){if(escaped){escaped=false;continue;}if(ch==='\\'){escaped=true;continue;}if(ch===quote)quote='';continue;}
  if(ch==='/'&&next==='*'){block=true;i++;continue;}
  if(ch==='/'&&next==='/'){line=true;i++;continue;}
  if(ch==='"'||ch==="'"){quote=ch;continue;}
  if(ch===left)level++;
  if(ch===right&&--level===0)return i;
 }
 throw Error('Delimitador nao localizado na atualizacao de '+left+right);
}
function editPanel(s){
 const anchor='onBankTransferConfirmedChange={setBankTransferConfirmed}';
 if(!s.includes('<PrimeManualPixModal')||!s.includes(anchor)||!s.includes('courierMessage:form.notifyCourier'))
  throw Error('A versao anterior dos dois modais ainda nao esta instalada. Nenhum arquivo alterado.');
 const added=" reason={String(form.reason||'')} onReasonChange={value=>change('reason',value)} reference={String(form.reference||'')} onReferenceChange={value=>change('reference',value)} receiptUrl={String(form.receiptUrl||'')} onReceiptUrlChange={value=>change('receiptUrl',value)}";
 if(!s.includes('onReasonChange={value=>change('))s=unique(s,anchor,anchor+added,'controles dos dois modais Pix');
 const ts=require(require.resolve('typescript',{paths:[path.join(root,'apps/admin')]}));
 function ast(){
  const tree=ts.createSourceFile('finance-panel.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  if(tree.parseDiagnostics.length)throw Error('Sintaxe TSX inesperada no Admin: '+tree.parseDiagnostics[0].messageText);
  return tree;
 }
 function formChildren(){
  const tree=ast(),forms=[];
  function visit(n){
   if(ts.isJsxElement(n)&&n.openingElement.tagName.getText(tree)==='form'&&
      n.openingElement.getText(tree).includes('onSubmit={submit}'))forms.push(n);
   ts.forEachChild(n,visit);
  }
  visit(tree);
  if(forms.length!==1)throw Error('Formulario Pix nao localizado de modo unico ('+forms.length+').');
  return {tree,children:forms[0].children};
 }
 // The legacy required textarea remains for credits and manual withdrawals,
 // but not for status changes handled by the new modal's required textarea.
 if(!s.includes("{operation!=='status'&&<label>")){
  const {tree,children}=formChildren();
  const labels=children.filter(n=>ts.isJsxElement(n)&&n.openingElement.tagName.getText(tree)==='label'&&
    n.getText(tree).includes('textarea required')&&n.getText(tree).includes("change('reason'"));
  if(labels.length!==1)throw Error('Campo antigo de motivo nao identificado para preservar outras operacoes.');
  const n=labels[0],text=n.getText(tree);
  s=s.slice(0,n.getStart(tree))+"{operation!=='status'&&"+text+"}"+s.slice(n.end);
 }
 function discardLegacy(match,name){
  const {tree,children}=formChildren();
  const found=children.filter(n=>ts.isJsxExpression(n)&&match(n.getText(tree)));
  if(found.length>1)throw Error('Mais de um campo legado de '+name+'; alteracao protegida.');
  if(found.length===1){const n=found[0];s=s.slice(0,n.getStart(tree))+s.slice(n.end);}
 }
 // Hidden HTML required fields still block form submission; remove only
 // duplicates of the new bank-confirmation / reference controls.
 discardLegacy(t=>t.includes("field('reference'")&&t.includes("form.nextStatus==='PAID'"),'referencia e checkbox de pagamento');
 discardLegacy(t=>t.includes('Copiar chave Pix')&&t.includes("operation==='status'"),'conferencia do beneficiario');
 discardLegacy(t=>t.includes('Aprovar reserva')&&t.includes('PROCESSING'),'aviso de aprovacao');
 discardLegacy(t=>t.includes('REJECTED')&&t.includes('financeFormHint')&&t.includes('devolvido'),'aviso de rejeicao');
 ast();
 return s;
}
function editCourier(s){
 const imp="import '../widgets/courier_withdrawal_feedback.dart';";
 if(!s.includes(imp))throw Error('Tela de saques atual diferente da esperada.');
 const newImport="import '../widgets/courier_withdrawal_live_sheet.dart';";
 if(!s.includes(newImport))s=s.replace(imp,imp+'\n'+newImport);
 const first=s.indexOf('Future<void> _requestWithdrawal(');
 const until=s.indexOf('Future<void> _loadReadUpdates(',first);
 if(first<0||until<0)throw Error('Dialogo da solicitacao do motoboy nao localizado.');
 let part=s.slice(first,until);
 if(!part.includes('CourierWithdrawalLiveSheet(')){
  const name='CourierWithdrawalFeedback(',start=part.indexOf(name);
  if(start<0)throw Error('Nao encontrei a confirmacao antiga de saque.');
  const open=start+name.length-1,close=closing(part,open,'(',')');
  const replacement="CourierWithdrawalLiveSheet(withdrawalId: receipt['id']?.toString() ?? '', initialStatus: status, initialAmount: double.tryParse(receipt['amount']?.toString() ?? ''))";
  part=part.slice(0,start)+replacement+part.slice(close+1);
  s=s.slice(0,first)+part+s.slice(until);
 }
 const a=s.indexOf('class _WithdrawalRow'),b=s.indexOf('class _HistoryRow',a);
 if(a<0||b<0)throw Error('Lista de saques alterada.');
 let row=s.slice(a,b);
 if(!row.includes('Acompanhar em tempo real')){
  const col=row.indexOf('child: Column('),lst=row.indexOf('children: [',col);
  if(col<0||lst<0||lst-col>1000)throw Error('Coluna de informacoes do saque nao identificada.');
  const open=row.indexOf('[',lst),close=closing(row,open,'[',']');
  const current=row.slice(open+1,close).trimEnd();
  const separator=current.endsWith(',')?'':',';
  const button=[
   '                  const SizedBox(height: 8),',
   '                  Align(alignment: Alignment.centerLeft, child: TextButton.icon(',
   '                    onPressed: () => showDialog<void>(context: context,',
   '                      builder: (_) => CourierWithdrawalLiveSheet(',
   "                        withdrawalId: row['id']?.toString() ?? '',",
   "                        initialStatus: row['status']?.toString() ?? 'PENDING',",
   "                        initialAmount: double.tryParse(row['amount']?.toString() ?? ''))),",
   '                    icon: const Icon(Icons.open_in_new_rounded, size: 15),',
   "                    label: const Text('Acompanhar em tempo real'),",
   '                  )),'
  ].join('\n');
  row=row.slice(0,close)+separator+'\n'+button+'\n'+row.slice(close);
  s=s.slice(0,a)+row+s.slice(b);
 }
 return s;
}
function editState(s){
 const field="  List<dynamic> withdrawals=[];";
 if(!s.includes(field))throw Error('Estado de carteira nao reconhecido.');
 if(!s.includes('int _walletLoadEpoch=0;'))s=s.replace(field,field+'\n  int _walletLoadEpoch=0;');
 const old="if ((isCourier || isPartner) && event == 'wallet.updated') {";
 const next="if ((isCourier || isPartner) && (event == 'wallet.updated' || event == 'session.ready')) {";
 if(s.includes(old))s=s.replace(old,next);
 else if(!s.includes(next))throw Error('Evento realtime alterado.');
 const head='  Future<void> loadWallet() async {',start=s.indexOf(head);
 if(start<0)throw Error('Carregamento de carteira nao identificado.');
 const open=s.indexOf('{',start),end=closing(s,open,'{','}');
 const original=s.slice(start,end+1);
 if(original.includes('_walletLoadEpoch'))return s;
 if(!original.includes("api.request('GET','/wallet/withdrawals')"))throw Error('Consulta de saques foi personalizada.');
 const replacement=[
  '  Future<void> loadWallet() async {',
  '    final loadEpoch=++_walletLoadEpoch;',
  "    final accountId=user?['id'];",
  '    if(isPartner){',
  "      final data=Map<String,dynamic>.from(await api.request('GET','/finance/me'));",
  "      if(loadEpoch!=_walletLoadEpoch||!isPartner||user?['id']!=accountId)return;",
  "      walletSummary=data;walletLedger=List<dynamic>.from(data['entries']??[]);withdrawals=List<dynamic>.from(data['withdrawals']??[]);notifyListeners();return;",
  '    }',
  '    if(!isCourier)return;',
  '    final result=await Future.wait([',
  "      api.request('GET','/wallet/summary'),",
  "      api.request('GET','/wallet/ledger?take=100'),",
  "      api.request('GET','/wallet/withdrawals'),",
  '    ]);',
  "    if(loadEpoch!=_walletLoadEpoch||!isCourier||user?['id']!=accountId)return;",
  '    walletSummary=Map<String,dynamic>.from(result[0] as Map);',
  '    walletLedger=List<dynamic>.from(result[1] as List);',
  '    withdrawals=List<dynamic>.from(result[2] as List);',
  '    notifyListeners();',
  '  }'
 ].join('\n');
 return s.slice(0,start)+replacement+s.slice(end+1);
}
function verify(command,folder,flutter=false){
 console.log('VALIDANDO '+folder+': '+command);
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',command],{cwd:path.join(root,folder),encoding:'utf8',windowsHide:true,maxBuffer:30*1024*1024});
 if(r.error)throw Error(r.error.message);
 const output=(r.stdout||'')+'\n'+(r.stderr||'');
 console.log(output.slice(-12000));
 if(flutter){
  if(output.split(/\r?\n/).some(line=>/^\s*error\s*[-•]\s*/i.test(line)))throw Error('Flutter encontrou erros de compilacao nos arquivos modificados.');
  if(r.status!==0&&!/issues found|No issues found/i.test(output))throw Error('Falha ao analisar Flutter.');
 }else if(r.status!==0)throw Error('Falha no TypeScript Admin.');
}
function preflightDartSyntax(filename,bytes){
 // Dart supports parsing source from stdin ("-"). Pass source via stdin, so
 // Windows cmd.exe never has to interpret or quote a temporary file path.
 const command='dart format --output=none -';
 const result=cp.spawnSync('cmd.exe',['/d','/s','/c',command],{
  cwd:path.join(root,'apps/mobile'),
  input:bytes,
  encoding:'utf8',
  windowsHide:true,
  maxBuffer:12*1024*1024
 });
 if(result.error)throw Error('Nao consegui executar o verificador Dart: '+result.error.message);
 if(result.status!==0){
  const output=(result.stdout||'')+'\n'+(result.stderr||'');
  throw Error('Falha na verificacao Dart de '+filename+' (nenhum arquivo alterado):\n'+output.slice(-4500));
 }
 console.log('SINTAXE DART PREVALIDADA: '+filename);
}
function main(){
 if(process.platform!=='win32')throw Error('Execute somente no PowerShell do Windows.');
 const changes=[];
 for(const [relative,fn] of [[F.panel,editPanel],[F.courier,editCourier]]){
  const absolute=path.join(root,relative),original=fs.readFileSync(absolute),local=original.toString('utf8');
  const next=fn(local),bom=original[0]===239&&original[1]===187&&original[2]===191;
  const newline=local.includes('\r\n')?'\r\n':'\n';
  const updated=Buffer.from((bom?'\uFEFF':'')+next.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n/g,newline),'utf8');
  changes.push({relative,absolute,original,updated});
 }
 for(const relative of [F.ui,F.css]){
  const absolute=path.join(root,relative),original=fs.readFileSync(absolute);
  const baseline=gitContent('fcf95658',relative),updated=gitContent('FETCH_HEAD',relative);
  if(!original.equals(baseline)&&!original.equals(updated))throw Error('Modal personalizado diferente da base: '+relative+'. Nenhum arquivo alterado.');
  changes.push({relative,absolute,original,updated});
 }
 // The old status-only controls are removed structurally in editPanel;
 // unrelated operations retain their normal form fields and validations.
 const relative=F.live,absolute=path.join(root,relative),updated=gitContent('FETCH_HEAD',relative);
 const original=fs.existsSync(absolute)?fs.readFileSync(absolute):null;
 if(original!==null&&!original.equals(updated))throw Error('Nova tela do motoboy personalizada. Nenhum arquivo alterado.');
 changes.push({relative,absolute,original,updated});
 const updates=changes.filter(x=>x.original===null||!x.original.equals(x.updated));
 // Parse Dart before changing any project file. flutter analyze will still run later.
 for(const item of updates.filter(x=>x.relative===F.live || x.relative===F.courier))preflightDartSyntax(item.relative,item.updated);
 if(updates.length===0){console.log('SUCESSO: sincronizacao ja instalada.');return;}
 const backup=path.join(process.env.LOCALAPPDATA||os.tmpdir(),'PortoPrime','Backup-PixRealtime-'+new Date().toISOString().replace(/[:.]/g,'-'));
 fs.mkdirSync(backup,{recursive:true});
 for(const x of updates){if(!x.original)continue;const file=path.join(backup,x.relative);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,x.original);}
 const done=[];
 try{
  for(const x of updates){fs.mkdirSync(path.dirname(x.absolute),{recursive:true});done.push(x);fs.writeFileSync(x.absolute,x.updated);console.log('ATUALIZADO: '+x.relative);}
  verify('npx tsc --noEmit','apps/admin');
  verify('flutter analyze --no-pub lib/features/courier/presentation/pages/courier_page.dart lib/features/courier/presentation/widgets/courier_withdrawal_live_sheet.dart','apps/mobile',true);
 }catch(e){
  for(const x of done.reverse()){if(x.original===null)fs.rmSync(x.absolute,{force:true});else fs.writeFileSync(x.absolute,x.original);}
  console.error('ROLLBACK COMPLETO. BACKUP: '+backup);
  throw e;
 }
 console.log('SUCESSO: motoboy com estado Pix ao vivo; dois modais com respostas e motivos prontos.');
 console.log('O evento wallet.updated atualiza a carteira; o acompanhamento faz consulta extra a cada 15 segundos, somente enquanto aberto.');
 console.log('BACKUP: '+backup);
 console.log('Sem alteracoes em Stripe, Asaas, banco, pedidos, despachos ou saldos.');
 console.log('Aplique novo build Flutter para ver as mudancas no aplicativo. Nao realize Pix de saque legado sem conciliacao.');
}
try{main()}catch(e){console.error('ERRO: '+e.message);process.exitCode=1;}
