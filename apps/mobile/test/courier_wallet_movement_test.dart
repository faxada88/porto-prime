import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/features/courier/presentation/widgets/courier_wallet_movement.dart';
import 'package:porto_prime/features/courier/presentation/widgets/courier_pix_receipt.dart';

void main() {
  final entry = <String, dynamic>{'type': 'WITHDRAWAL_DEBIT', 'amount': -50,
    'createdAt': '2026-11-01T12:00:00Z'};
  for (final status in ['PAID', 'PROCESSING', 'REJECTED']) {
    for (final width in [320.0, 390.0, 768.0]) {
      testWidgets('$status movement fits $width with large text', (tester) async {
        tester.view.physicalSize = Size(width, 900); tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);addTearDown(tester.view.resetDevicePixelRatio);
        await tester.pumpWidget(MaterialApp(home: MediaQuery(
          data: MediaQueryData(size: Size(width, 900), textScaler: TextScaler.linear(2)),
          child: Scaffold(body: SingleChildScrollView(child: Padding(padding: const EdgeInsets.all(18),
            child: CourierWalletMovement(entry: entry, withdrawal: {
              'status': status, 'receiptUrl': 'https://sandbox.asaas.com/receipt/test',
            })))),
        )));
        expect(tester.takeException(), isNull);
        expect(find.text('Ver comprovante'), status == 'PAID' ? findsOneWidget : findsNothing);
      });
    }
  }
  testWidgets('reversal never displays a payment receipt', (tester) async {
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: CourierWalletMovement(
      entry: {...entry, 'type': 'REVERSAL', 'amount': 50},
      withdrawal: {'status':'PAID','receiptUrl':'https://sandbox.asaas.com/receipt/test'},
    ))));
    expect(find.text('Saldo devolvido'), findsOneWidget);
    expect(find.text('Ver comprovante'), findsNothing);
  });
  testWidgets('paid without provider receipt has a clear fallback', (tester) async {
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: CourierWalletMovement(
      entry: entry, withdrawal: {'status':'PAID'},
    ))));
    expect(find.text('Ver comprovante'), findsNothing);
    expect(find.text('Pagamento confirmado. Comprovante ainda não disponibilizado.'), findsOneWidget);
  });
  test('receipt rejects non HTTPS and URLs with credentials', () {
    for (final value in ['', 'http://asaas.com/a', 'javascript:alert(1)', 'https://user:pass@asaas.com/a']) {
      expect(courierReceiptUri(value), isNull);
    }
    expect(courierReceiptUri('https://sandbox.asaas.com/a'), isNotNull);
  });
}
