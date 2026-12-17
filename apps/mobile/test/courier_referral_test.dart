import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/features/referrals/referral_page.dart';
void main(){
 for(final state in ['PENDING_APPROVAL','ACTIVE','PAID','EXPIRED','REVIEW']){
  for(final width in [320.0,390.0,768.0]){
   testWidgets('$state referral at $width with accessible text',(tester)async{
    tester.view.physicalSize=Size(width,1000);tester.view.devicePixelRatio=1;
    addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(MaterialApp(home:MediaQuery(data:MediaQueryData(size:Size(width,1000),textScaler:TextScaler.linear(2)),child:Scaffold(body:SingleChildScrollView(child:ReferralProgressCard(item:{'name':'Victor Hugo Pereira da Conceição','state':state,'progress':12,'target':20,'amountCents':3000,'deadline':'2026-12-01T12:00:00Z'}))))));
    expect(tester.takeException(),isNull);expect(find.text('12 de 20 entregas válidas'),findsOneWidget);
    expect(find.text('Bônus recebido'),state=='PAID'?findsOneWidget:findsNothing);
   });
  }
 }
 test('bonus formatting uses cents',(){expect(referralMoney(3000),'R\$ 30,00');expect(referralMoney(2000),'R\$ 20,00');});
}
