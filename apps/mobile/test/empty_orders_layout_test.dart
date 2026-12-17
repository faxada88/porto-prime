import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/features/orders/presentation/pages/empty_orders.dart';

void main() {
  for (final width in [320.0, 390.0, 768.0]) {
    testWidgets('Empty orders at $width', (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 760);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      int calls = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: MediaQuery(
            data: MediaQueryData(
              size: Size(width, 760),
              textScaler: TextScaler.linear(width == 320 ? 2 : 1),
            ),
            child: Scaffold(
              appBar: AppBar(title: const Text('Pedidos')),
              body: CustomScrollView(
                slivers: [
                  SliverFillRemaining(
                    hasScrollBody: false,
                    child: EmptyOrders(
                      onExplore: () {
                        calls++;
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Nenhum pedido ainda'), findsOneWidget);
      final action = find.byType(FilledButton);
      await tester.ensureVisible(action);
      await tester.pumpAndSettle();
      await tester.tap(action);
      expect(calls, 1);
      expect(tester.takeException(), isNull);
    });
  }
}
