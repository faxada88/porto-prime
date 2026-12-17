import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/core/state/app_state.dart';
import 'package:porto_prime/features/orders/presentation/widgets/order_status_card.dart';
import 'package:porto_prime/features/orders/presentation/pages/order_tracking_page.dart';

void main() {
  for (final sample in [
    ('PENDING', 'PENDING', 'Aguardando pagamento'),
    ('CONFIRMED', 'PAID', 'Pagamento aprovado'),
    ('PENDING', 'FAILED', 'Pagamento não concluído'),
    ('CANCELED', 'REFUNDED', 'Pagamento reembolsado'),
    ('PREPARING', 'PARTIALLY_REFUNDED', 'Reembolso parcial confirmado'),
    ('OUT_FOR_DELIVERY', 'PAID', 'Saiu para entrega'),
    ('DELIVERED', 'PAID', 'Pedido entregue.'),
  ]) {
    testWidgets('Tracking ${sample.$1} / ${sample.$2}', (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(320, 740);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: MediaQuery(
              data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
              child: SingleChildScrollView(
                child: OrderStatusCard(
                  order: {
                    'displayNumber': 16,
                    'status': sample.$1,
                    'paymentStatus': sample.$2,
                  },
                  amount: r'R$ 128,33',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text(sample.$3), findsWidgets);
      expect(find.text('#0016'), findsOneWidget);
      if (sample.$2 != 'PAID') {
        expect(find.text('Pagamento aprovado'), findsNothing);
      }
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('Expand progress and receipt for confirmed order', (
    tester,
  ) async {
    final app = AppState.instance;
    final old = app.orders;
    addTearDown(() {
      app.orders = old;
    });
    app.orders = [
      <String, dynamic>{
        'id': 'fixture',
        'displayNumber': 16,
        'paymentStatus': 'PAID',
        'status': 'CONFIRMED',
        'paymentMethod': 'PIX',
        'total': 128.33,
        'deliveryFee': 19.83,
        'createdAt': '2026-12-17T10:00:00Z',
        'items': [
          {'quantity': 1, 'total': 108.50, 'productName': 'Produto de teste'},
        ],
      },
    ];
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: const OrderTrackingPage(orderId: 'fixture'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Pedido confirmado.'), findsOneWidget);
    await tester.tap(find.text('Próxima etapa'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Entregue'), findsOneWidget);
    await tester.tap(find.text('Próxima etapa'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    final receipt = find.text('Produtos a entregar');
    await tester.scrollUntilVisible(
      receipt,
      160,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(receipt);
    await tester.pumpAndSettle();
    await tester.tap(receipt);
    await tester.pumpAndSettle();
    expect(find.text('Produto de teste'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });
}
