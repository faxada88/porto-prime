import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/state/app_state.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/features/cart/presentation/pages/cart_page.dart';

void main() {
  for (final width in [320.0, 390.0, 1024.0]) {
    testWidgets('Cart layout and subtotal $width', (tester) async {
      final s = AppState.instance;
      final before = Map.of(s.cart);
      final products = s.products;
      final known = s.storeStatusKnown, open = s.storeOpen;
      addTearDown(() {
        s.cart
          ..clear()
          ..addAll(before);
        s.products = products;
        s.storeStatusKnown = known;
        s.storeOpen = open;
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 720);
      s.products = [
        <String, dynamic>{
          'id': 'p',
          'name': 'Picanha Maturada',
          'stock': 3,
          'price': 150,
          'active': true,
        },
      ];
      s.storeStatusKnown = true;
      s.storeOpen = true;
      s.cart
        ..clear()
        ..['p'] = 1;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: MediaQuery(
              data: MediaQueryData(
                size: Size(width, 720),
                textScaler: TextScaler.linear(width == 320 ? 1.6 : 1),
              ),
              child: const CartPage(),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Seu carrinho'), findsOneWidget);
      final more = find.byTooltip('Aumentar quantidade de Picanha Maturada');
      await tester.ensureVisible(more);
      await tester.pumpAndSettle();
      await tester.tap(more);
      await tester.pumpAndSettle();
      final clear = find.text('Limpar carrinho');
      await tester.ensureVisible(clear);
      await tester.pumpAndSettle();
      await tester.tap(clear);
      await tester.pumpAndSettle();
      expect(find.text('Limpar seu carrinho?'), findsOneWidget);
      expect(
        find.text('Os 2 itens do seu carrinho serão removidos.'),
        findsOneWidget,
      );
      final keep = find.text('Manter produtos');
      await tester.ensureVisible(keep);
      await tester.pumpAndSettle();
      await tester.tap(keep);
      await tester.pumpAndSettle();
      expect(find.byType(Dialog), findsNothing);
      expect(s.cartSubtotal, 300);
      expect(tester.takeException(), isNull);
    });
  }
}
