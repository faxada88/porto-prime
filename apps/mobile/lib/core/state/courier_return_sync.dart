import 'dart:async';

bool pendingCourierReturn(Map<String, dynamic>? order) {
  final cancellation = order?['cancellation'];
  return cancellation is Map &&
      const {'PENDING_VERIFICATION', 'CHECK_PICKUP', 'REQUIRED', 'IN_TRANSIT', 'ARRIVED'}
          .contains(cancellation['returnStatus']);
}

/// O pedido pode estar cancelado e ainda exigir uma operação do motoboy.
Map<String, dynamic>? courierActiveDelivery(dynamic value) {
  if (value == null) return null;
  final order = Map<String, dynamic>.from(value as Map);
  if (order['status'] == 'DELIVERED') return null;
  if (order['status'] == 'CANCELED' && !pendingCourierReturn(order)) {
    return null;
  }
  return order;
}

/// A socket event during an HTTP read invalidates that read and schedules
/// one more. Ordinary pollers share the same Future and do not create loops.
class CourierRefreshQueue {
  Completer<void>? _active;
  bool _again = false;

  Future<void> run(Future<void> Function() load, {bool fresh = false}) {
    final previous = _active;
    if (previous != null) {
      if (fresh) _again = true;
      return previous.future;
    }
    final result = Completer<void>();
    _active = result;
    unawaited(_drain(load, result));
    return result.future;
  }

  Future<void> _drain(Future<void> Function() load, Completer<void> result) async {
    try {
      do {
        _again = false;
        try {
          await load();
        } catch (_) {
          if (!_again) rethrow;
        }
      } while (_again);
      _active = null;
      result.complete();
    } catch (error, stack) {
      _active = null;
      result.completeError(error, stack);
    }
  }
}
