import 'package:flutter/material.dart';
import '../../core/state/app_state.dart';
import 'referral_page.dart' show referralMoney;
class ReferralRegistration extends StatefulWidget {
 const ReferralRegistration({super.key,required this.controller});final TextEditingController controller;
 @override State<ReferralRegistration> createState()=>_ReferralRegistrationState();
}
class _ReferralRegistrationState extends State<ReferralRegistration> {
 Map<String,dynamic>? rules;
 @override void initState(){super.initState();load();}
 Future<void> load()async{try{final d=await AppState.instance.api.request('GET','/referrals/campaign');if(mounted)setState(()=>rules=Map<String,dynamic>.from(d));}catch(_){}}
 @override Widget build(BuildContext context)=>Padding(padding:const EdgeInsets.symmetric(vertical:12),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
 TextFormField(controller:widget.controller,textCapitalization:TextCapitalization.characters,maxLength:14,decoration:const InputDecoration(labelText:'Código de indicação (opcional)',prefixIcon:Icon(Icons.card_giftcard_outlined),hintText:'Código de quem indicou você'),validator:(v)=>v!=null&&v.trim().isNotEmpty&&!RegExp(r'^PP[A-Z0-9]{12}$').hasMatch(v.trim().toUpperCase())?'Confira o código de indicação':null),
 if(rules!=null)Text(rules!['enabled']==true?'Com um código válido, você ganha ${referralMoney(rules!['inviteeCents'])} e quem indicou ganha ${referralMoney(rules!['inviterCents'])} após ${rules!['target']} entregas válidas em ${rules!['days']} dias da aprovação. Pedidos cancelados, reembolsados ou feitos pelos participantes não contam.':'Campanha pausada para novos cadastros. Deixe o código em branco.',style:const TextStyle(fontSize:12,height:1.6,color:Color(0xFF006B73))),
 ]));
}
