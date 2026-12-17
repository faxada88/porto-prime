import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/features/orders/presentation/widgets/customer_cancellation_panel.dart';

void main() {
  for (final width in [320.0, 390.0, 520.0]) {
    testWidgets('Review refund and keep order at $width', (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 740);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      final fee = width == 390 ? 0 : 10;
      bool? result;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () async {
                  result = await showModalBottomSheet<bool>(
                    context: context,
                    isScrollControlled: true,
                    useSafeArea: true,
                    builder: (_) => MediaQuery(
                      data: MediaQueryData(
                        size: Size(width, 740),
                        disableAnimations: width == 320,
                        textScaler: TextScaler.linear(width == 320 ? 1.7 : 1),
                      ),
                      child: CancellationReviewSheet(
                        id: 'fixture',
                        initialQuote: {
                          'fee': fee,
                          'cashRefund': fee == 0 ? 128.33 : 98.33,
                          'creditRefund': fee == 0 ? 0 : 20,
                        },
                      ),
                    ),
                  );
                },
                child: const Text('Abrir'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Abrir'));
      await tester.pumpAndSettle();
      expect(find.text('Confirmar cancelamento'), findsOneWidget);
      expect(
        find.text(
          fee == 0 ? 'Cancelamento sem custo.' : 'Taxa de cancelamento',
        ),
        findsOneWidget,
      );
      expect(find.text(fee == 0 ? r'R$ 128,33' : r'R$ 118,33'), findsWidgets);
      final keep = find.text('Manter meu pedido');
      await tester.ensureVisible(keep);
      await tester.pumpAndSettle();
      await tester.tap(keep);
      await tester.pumpAndSettle();
      expect(result, false);
      expect(tester.takeException(), isNull);
    });
  }
}
