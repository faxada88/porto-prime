import 'dart:async';
import 'package:flutter_test/flutter_test.dart';
import '../lib/core/state/courier_return_sync.dart';

void main() {
  test('Apenas pendências de conferência bloqueiam as entregas', () {
    for (final s in ['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED','CONFIRMED','NO_PICKUP_CONFIRMED','NOT_REQUIRED']) {
      expect(pendingCourierReturn({'status':'CANCELED','cancellation':{'returnStatus':s}}),
          ['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED'].contains(s));
    }
    expect(pendingCourierReturn(null),isFalse);
  });

  test('Um pedido cancelado com retorno continua visível até a loja conferir', () {
    for (final step in ['PENDING_VERIFICATION','CHECK_PICKUP','REQUIRED','IN_TRANSIT','ARRIVED']) {
      final value = courierActiveDelivery({
        'id':'entrega', 'status':'CANCELED', 'paymentStatus':'REFUNDED',
        'cancellation':{'returnStatus':step},
      });
      expect(value?['id'], 'entrega');
      expect(pendingCourierReturn(value), isTrue);
    }
  });

  test('Finalização com PIN, confirmação da loja e cancelamento sem coleta', () {
    expect(courierActiveDelivery(null), isNull);
    expect(courierActiveDelivery({'status':'DELIVERED'}), isNull);
    expect(courierActiveDelivery({'status':'CANCELED'}), isNull);
    for (final step in ['CONFIRMED','NO_PICKUP_CONFIRMED','NOT_REQUIRED']) {
      expect(courierActiveDelivery({
        'status':'CANCELED', 'cancellation':{'returnStatus':step},
      }), isNull);
    }
    for (final stage in ['COURIER_ASSIGNED','PICKED_UP','OUT_FOR_DELIVERY']) {
      expect(courierActiveDelivery({'status':stage})?['status'], stage);
    }
  });

  test('Dois avisos durante uma leitura recuperam o estado final', () async {
    final q = CourierRefreshQueue();
    final response = Completer<void>();
    var calls = 0;
    Future<void> load() async {
      if (++calls == 1) await response.future;
    }
    final first = q.run(load);
    final second = q.run(load, fresh: true);
    final third = q.run(load, fresh: true);
    response.complete();
    await Future.wait([first,second,third]);
    expect(calls, 2);
  });

  test('Uma resposta perdida não bloqueia a atualização seguinte', () async {
    final q = CourierRefreshQueue();
    var calls = 0;
    Future<void> load() async {
      if (++calls == 1) throw StateError('offline');
    }
    await expectLater(q.run(load),throwsStateError);
    await q.run(load);
    expect(calls,2);
  });
}
