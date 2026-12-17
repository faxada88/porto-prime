import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/state/app_state.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/features/addresses/presentation/pages/address_book_page.dart';
import 'package:porto_prime/features/checkout/presentation/widgets/delivery_review.dart';

void main() {
  for (final width in [280.0, 390.0, 768.0]) {
    testWidgets('Delivery review at $width', (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = Size(width, 740);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final app = AppState.instance;
      final originalUser = app.user;
      app.user = {'role': 'CUSTOMER'};
      addTearDown(() {
        app.chooseCustomerCredit(false);
        app.user = originalUser;
      });
      final items = Map.of(app.cart);
      final old = app.products;
      addTearDown(() {
        app.cart
          ..clear()
          ..addAll(items);
        app.products = old;
      });
      app.products = [
        <String, dynamic>{
          'id': 'x',
          'name': 'Produto de teste',
          'price': 54.25,
          'stock': 10,
          'active': true,
        },
      ];
      app.cart
        ..clear()
        ..['x'] = 2;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: MediaQuery(
            data: MediaQueryData(
              size: Size(width, 740),
              textScaler: TextScaler.linear(width == 280 ? 1.8 : 1),
            ),
            child: const AddressBookPage(selectForCheckout: true),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        tester.widget<FilledButton>(find.byType(FilledButton).last).onPressed,
        isNull,
      );
      final dynamic state = tester.state(find.byType(AddressBookPage));
      state.setState(() {
        state.selected = 'example';
        state.quote = <String, dynamic>{
          'distanceKm': 8.732,
          'durationMinutes': 14,
          'deliveryFee': 19.83,
          'storeCreditBalance': 10.0,
        };
      });
      await tester.pumpAndSettle();
      expect(find.text(r'R$ 128,33'), findsOneWidget);
      final list = find.byType(Scrollable).first;
      await tester.scrollUntilVisible(
        find.byType(DeliveryEstimate),
        120,
        scrollable: list,
      );
      expect(find.text('8,73 km'), findsOneWidget);
      expect(find.text('≈ 14 min'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.byType(Switch),
        140,
        scrollable: list,
      );
      await tester.ensureVisible(find.byType(Switch));
      await tester.pumpAndSettle();
      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();
      expect(find.text(r'R$ 118,33'), findsOneWidget);
      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();
      expect(find.text(r'R$ 128,33'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
