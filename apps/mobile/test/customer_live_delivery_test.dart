import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/state/app_state.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/core/tracking/courier_route_tracker.dart';
import 'package:porto_prime/features/orders/presentation/pages/order_tracking_page.dart';
import 'package:porto_prime/features/orders/presentation/widgets/live_delivery_map.dart';
import 'package:flutter_map/flutter_map.dart';

void main() {
  testWidgets('Cancellation closes tracking and is only visible in history', (
    tester,
  ) async {
    final app = AppState.instance;
    final old = app.orders;
    final previous = app.activeOrder;
    final user = app.user;
    addTearDown(() {
      app.orders = old;
      app.activeOrder = previous;
      app.user = user;
    });
    app.orders = [
      <String, dynamic>{
        'id': 'closed-sample',
        'displayNumber': 19,
        'status': 'CONFIRMED',
        'paymentStatus': 'PAID',
        'total': 45,
        'items': [],
      },
    ];
    app.activeOrder = Map<String, dynamic>.from(app.orders.first);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: const OrderTrackingPage(orderId: 'closed-sample'),
      ),
    );
    await tester.pumpAndSettle();
    app.user = {'role': 'CUSTOMER', 'id': 'test'};
    app.markCustomerCanceled('closed-sample');
    app.user = null;
    expect(app.activeOrder, isNull);
    await tester.pumpAndSettle();
    expect(find.text('Nenhum pedido em andamento'), findsOneWidget);
    expect(find.textContaining('0019'), findsNothing);
    expect(find.byType(LiveDeliveryMap), findsNothing);
    await tester.tap(find.text('Histórico'));
    await tester.pumpAndSettle();
    expect(find.textContaining('0019'), findsOneWidget);
    await tester.tap(find.textContaining('0019'));
    await tester.pumpAndSettle();
    expect(find.text('Pedido cancelado'), findsOneWidget);
    expect(find.byType(LiveDeliveryMap), findsNothing);
    expect(find.text('Conversar sobre a entrega'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
  testWidgets('GPS stream wins over older poll and stops for return', (
    tester,
  ) async {
    final pending = Completer<Map<String, dynamic>>();
    final feed = DeliveryLocationFeed.instance;
    final now = DateTime.now().toUtc();
    Map<String, dynamic> event(String id, int age) => {
      'orderId': id,
      'active': true,
      'mode': 'DELIVERY',
      'point': {
        'latitude': -16.445,
        'longitude': -39.075,
        'receivedAt': now.toIso8601String(),
        'capturedAt': now.subtract(Duration(seconds: age)).toIso8601String(),
      },
    };
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: LiveDeliveryMap(orderId: 'x', load: () => pending.future),
        ),
      ),
    );
    expect(find.byType(FlutterMap), findsNothing);
    feed.receive(event('other', 0));
    await tester.pump();
    expect(find.byType(FlutterMap), findsNothing);
    feed.receive(event('x', 1));
    await tester.pump();
    await tester.pump();
    pending.complete({
      ...event('x', 55),
      'target': {'latitude': -16.45, 'longitude': -39.07},
      'route': {
        'durationSeconds': 134,
        'distanceMeters': 840,
        'coordinates': [
          [-39.075, -16.445],
          [-39.07, -16.45],
        ],
      },
    });
    await tester.pump();
    await tester.pump();
    expect(find.text('≈ 3 min'), findsNothing);
    expect(find.byType(FlutterMap), findsOneWidget);
    feed.receive({
      ...event('x', 0),
      'route': {'durationSeconds': 92, 'distanceMeters': 590},
    });
    await tester.pump();
    await tester.pump();
    expect(find.text('≈ 2 min'), findsOneWidget);
    expect(find.byType(FlutterMap), findsOneWidget);
    feed.receive({...event('x', 0), 'mode': 'RETURN'});
    await tester.pump();
    await tester.pump();
    expect(find.byType(FlutterMap), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
  testWidgets('Old GPS does not produce an ETA', (tester) async {
    final stamp = DateTime.now()
        .toUtc()
        .subtract(const Duration(minutes: 3))
        .toIso8601String();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: LiveDeliveryMap(
            orderId: 'x',
            load: () async => {
              'orderId': 'x',
              'active': true,
              'mode': 'DELIVERY',
              'point': {
                'latitude': -16.445,
                'longitude': -39.075,
                'receivedAt': stamp,
                'capturedAt': stamp,
              },
              'route': {'durationSeconds': 120},
            },
          ),
        ),
      ),
    );
    await tester.pump();
    expect(find.byType(FlutterMap), findsNothing);
    expect(find.text('≈ 2 min'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
}
