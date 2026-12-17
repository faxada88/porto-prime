import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:share_plus/share_plus.dart';
import '../courier/presentation/widgets/porto_prime_referral_premium_ui.dart';
import '../../core/state/app_state.dart';

String referralMoney(dynamic cents) => 'R\$ ${((cents as num? ?? 0)/100).toStringAsFixed(2).replaceAll('.', ',')}';
const _ink=Color(0xFF00434D), _teal=Color(0xFF16858B);
class ReferralPage extends StatefulWidget {
 const ReferralPage({super.key});
 @override State<ReferralPage> createState()=>_ReferralPageState();
}
class _ReferralPageState extends State<ReferralPage> {
 Map<String,dynamic>? data;String? error;bool busy=false;Timer? timer;
 late final String? account=AppState.instance.user?['id']?.toString();
 @override void initState(){super.initState();unawaited(load());timer=Timer.periodic(const Duration(seconds:15),(_)=>unawaited(load()));}
 @override void dispose(){timer?.cancel();super.dispose();}
 Future<void> load() async {
  if(busy||AppState.instance.user?['id']?.toString()!=account)return;busy=true;
  try{final result=Map<String,dynamic>.from(await AppState.instance.api.request('GET','/referrals/mine'));
   if(mounted&&AppState.instance.user?['id']?.toString()==account)setState((){data=result;error=null;});
  }catch(_){if(mounted)setState(()=>error='Não foi possível atualizar suas indicações. Tente novamente.');}finally{busy=false;}
 }
 void message(String text){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(text)));}
 String get inviteText {
  final d=data; if(d==null)return '';
  final c=Map<String,dynamic>.from(d['config'] as Map);
  return 'Venha entregar com a Porto Prime! Use meu código ${d['code']} no cadastro. Após aprovação e ${c['target']} entregas válidas em ${c['days']} dias, você ganha ${referralMoney(c['inviteeCents'])}. ${d['link']??''}';
 }
 Future<void> share() async {
  final d=data;if(d==null)return;
  final text=inviteText;
  try{if(!await launchUrl(Uri.https('wa.me','/',{'text':text}),mode:LaunchMode.externalApplication))message('Não foi possível abrir o WhatsApp. Copie o código abaixo.');}catch(_){message('Não foi possível abrir o WhatsApp. Copie o código abaixo.');}
 }
 Future<void> shareOther() async {
  final d=data;
  if(d==null||d['config']?['enabled']!=true||d['link']==null)return;
  try {
    await SharePlus.instance.share(ShareParams(
      text: inviteText,
      title: 'Indique & Ganhe — Porto Prime',
    ));
  } catch (_) {
    message('Não foi possível compartilhar agora. Use Copiar link.');
  }
 }
 Future<void> copyValue(String text, String label) async {
  await Clipboard.setData(ClipboardData(text: text));
  message('$label copiado');
 }
 @override
 Widget build(BuildContext context) => AnimatedBuilder(
  animation: AppState.instance,
  builder: (context, _) {
   if(AppState.instance.user?['id']?.toString()!=account) {
    return const Scaffold(body: Center(child: Text('Entre na sua conta para continuar.')));
   }
   if(data==null) {
    return Scaffold(
      backgroundColor: const Color(0xFFF5F8F6),
      appBar: AppBar(title: const Text('Indique & Ganhe')),
      body: Center(child:error==null
        ? const CircularProgressIndicator(color:_teal)
        : Column(mainAxisSize:MainAxisSize.min,children:[
          Text(error!,textAlign:TextAlign.center),
          const SizedBox(height:12),
          TextButton(onPressed:load,child:const Text('Tentar novamente')),
        ])),
    );
   }
   final d=data!;
   final config=Map<String,dynamic>.from(d['config'] as Map);
   final totals=Map<String,dynamic>.from(d['totals'] as Map);
   final referrals=(d['items'] as List);
   final campaign=PortoReferralCampaignView(
     referrerBonus: ((config['inviterCents'] as num?)??0).toDouble()/100,
     invitedBonus: ((config['inviteeCents'] as num?)??0).toDouble()/100,
     requiredDeliveries: ((config['target'] as num?)??0).toInt(),
     validDays: ((config['days'] as num?)??0).toInt(),
     enabled: config['enabled']==true,
   );
   return PortoReferralPremiumPage(
      campaign:campaign,
      referralCode:d['code']?.toString()??'',
      referralLink:d['link']?.toString()??'',
      onWhatsApp:()=>unawaited(share()),
      onCopyCode:()=>unawaited(copyValue(d['code']?.toString()??'', 'Código')),
      onCopyLink:()=>unawaited(copyValue(d['link']?.toString()??'', 'Link')),
      onShare:()=>unawaited(shareOther()),
      onRefresh:load,
      invitesCount:referrals.length,
      pendingBonus:((totals['pending'] as num?)??0).toDouble()/100,
      receivedBonus:((totals['received'] as num?)??0).toDouble()/100,
      invitesContent:Column(
        crossAxisAlignment:CrossAxisAlignment.stretch,
        children:[
          if(error!=null)Padding(
            padding:const EdgeInsets.only(bottom:12),
            child:Text(error!,style:const TextStyle(color:Colors.red)),
          ),
          if(referrals.isEmpty)
            const Padding(
              padding:EdgeInsets.symmetric(vertical:16),
              child:Text('A próxima conquista começa com um convite.',
                textAlign:TextAlign.center,
                style:TextStyle(color:_ink,height:1.5)),
            ),
          ...referrals.map((item)=>ReferralProgressCard(item:Map<String,dynamic>.from(item))),
          const Text('Atualização automática · Até 200 indicações recentes',
            textAlign:TextAlign.center,
            style:TextStyle(fontSize:11,color:Color(0xFF16858B))),
        ],
      ),
   );
  },
 );
}
class ReferralProgressCard extends StatelessWidget {
 const ReferralProgressCard({super.key,required this.item});final Map<String,dynamic> item;
 @override Widget build(BuildContext context){final state=item['state'];final target=(item['target'] as num).toInt();final progress=(item['progress'] as num).toInt();final date=DateTime.tryParse(item['deadline']?.toString()??'')?.toLocal();
 final label={'PAID':'Bônus recebido','ACTIVE':'Em andamento','PENDING_APPROVAL':'Aguardando aprovação','EXPIRED':'Prazo encerrado','REVIEW':'Em análise'}[state]??'Em análise';
 return Container(margin:const EdgeInsets.only(bottom:12),padding:const EdgeInsets.all(20),decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(22),border:Border.all(color:const Color(0xFFDCE7E2))),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
 Text(item['name']?.toString()??'Motoboy',style:const TextStyle(fontSize:18,fontWeight:FontWeight.w800,color:_ink)),const SizedBox(height:8),Wrap(spacing:14,runSpacing:8,children:[Text(label,style:const TextStyle(color:_teal,fontWeight:FontWeight.w600)),Text(referralMoney(item['amountCents']),style:const TextStyle(fontWeight:FontWeight.w800,color:_ink))]),const SizedBox(height:18),
 ClipRRect(borderRadius:BorderRadius.circular(8),child:LinearProgressIndicator(minHeight:7,value:target>0?(progress/target).clamp(0.0,1.0):0.0,color:_teal,backgroundColor:const Color(0xFFECF2EF))),const SizedBox(height:9),
 Text('$progress de $target entregas válidas',style:const TextStyle(fontSize:12,color:Color(0xFF006B73))),if(date!=null)Padding(padding:const EdgeInsets.only(top:6),child:Text('Prazo: ${date.day.toString().padLeft(2,'0')}/${date.month.toString().padLeft(2,'0')}/${date.year}',style:const TextStyle(fontSize:12,color:Color(0xFF006B73)))),
 ]));}
}
