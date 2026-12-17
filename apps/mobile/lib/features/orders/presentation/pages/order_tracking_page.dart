import 'orders_page.dart';
import '../../../../core/utils/print_order_number.dart';
import '../../../../core/localization/prime_localization.dart';
import '../widgets/live_delivery_map.dart';
import '../../../../core/tracking/courier_route_tracker.dart';
import '../widgets/customer_cancellation_panel.dart';
import '../widgets/order_status_card.dart';
import '../../../support/presentation/pages/delivery_chat_page.dart';

import 'dart:async';

import '../../../../core/widgets/order_item_availability_notice.dart';
import '../../../../core/widgets/courier_portrait.dart';

import 'package:flutter/material.dart';

import '../../../../core/navigation/app_nav.dart';
import '../../../../core/state/app_state.dart';
import '../../../../core/theme/app_icons.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/prime_ui.dart';

class OrderTrackingPage extends StatefulWidget {
  const OrderTrackingPage({
    super.key,
    required this.orderId,
    this.historyOnly = false,
    this.fromOrders = false,
  });
  final bool historyOnly, fromOrders;

  final String orderId;

  @override
  State<OrderTrackingPage> createState() => _OrderTrackingPageState();
}

class _OrderTrackingPageState extends State<OrderTrackingPage> {
  Timer? timer;
  bool _showDeliveredDetails = false;

  @override
  void initState() {
    super.initState();
    _refresh();
    if (!widget.historyOnly)
      timer = Timer.periodic(const Duration(seconds: 4), (_) => _refresh());
  }

  Future<void> _refresh() async {
    try {
      await Future.wait([
        AppState.instance.loadOrders(),
        AppState.instance.loadActiveOrder(),
      ]);
    } catch (_) {}
    if (AppState.instance.orders.any(
      (value) =>
          value is Map &&
          value['id']?.toString() == widget.orderId &&
          value['status'] == 'DELIVERED',
    )) {
      timer?.cancel();
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

  Map<String, dynamic>? get order {
    for (final value in AppState.instance.orders) {
      final current = Map<String, dynamic>.from(value);
      if (current['id'].toString() == widget.orderId) return current;
    }
    final active = AppState.instance.activeOrder;
    return active?['id'].toString() == widget.orderId ? active : null;
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: AppState.instance,
    builder: (_, _) {
      final current = order;
      if (AppState.instance.removedOrderIds.contains(widget.orderId)) {
        return Scaffold(
          appBar: AppBar(title: const PrimeText('Pedido removido')),
          body: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(AppIcons.receipt, size: 56),
                  const SizedBox(height: 16),
                  const PrimeText(
                    'Este pedido foi removido pela administração.',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: () =>
                        Navigator.of(context)
                            .popUntil((route) => route.isFirst),
                    child: const PrimeText('Voltar ao início'),
                  ),
                ],
              ),
            ),
          ),
        );
      }
      if (current == null) {
        return Scaffold(
          backgroundColor: AppColors.canvas,
          appBar: AppBar(
            leading: Navigator.of(context).canPop()
                ? const PrimeBackButton()
                : null,
          ),
          body: const Padding(
            padding: EdgeInsets.all(20),
            child: Column(
              children: [
                PrimeSkeleton(height: 190, radius: AppRadius.xl),
                SizedBox(height: 16),
                PrimeSkeleton(height: 380, radius: AppRadius.lg),
              ],
            ),
          ),
        );
      }

      final status = current['status'].toString();
      if (status == 'CANCELED' || current['cancellation'] != null) {
        timer?.cancel();
        if (!widget.historyOnly) {
          if (ModalRoute.of(context)?.isCurrent == true) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (!mounted || ModalRoute.of(context)?.isCurrent != true) return;
              final navigator = Navigator.of(context);
              if (widget.fromOrders && navigator.canPop()) {
                navigator.pop();
              } else {
                navigator.pushReplacement(
                  MaterialPageRoute(builder: (_) => const OrdersPage()),
                );
              }
            });
          }
          return const Scaffold(backgroundColor: AppColors.canvas);
        }
        return Scaffold(
          backgroundColor: AppColors.canvas,
          appBar: AppBar(
            title: PrimeText('Pedido #${printOrderNumber(current)}'),
          ),
          body: SafeArea(
            child: RefreshIndicator(
              onRefresh: _refresh,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(18),
                children: [
                  if (current['cancellation'] is Map)
                    CustomerCancellationPanel(order: current)
                  else
                    const _Section(
                      title: 'Pedido cancelado',
                      icon: AppIcons.receipt,
                      child: PrimeText('Pedido encerrado'),
                    ),
                  const SizedBox(height: 16),
                  _Section(
                    title: 'Pagamento e identificação',
                    icon: AppIcons.shield,
                    child: Column(
                      children: [
                        _info('Criado em', _date(current['createdAt'])),
                        _info(
                          'Forma',
                          current['paymentMethod']?.toString() ?? '—',
                        ),
                        _value(
                          'Pagamento original',
                          current['total'],
                          strong: true,
                        ),
                        for (final item in current['items'] ?? const [])
                          _value(
                            '${item["quantity"]}× ${item["productName"]}',
                            item['total'],
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      }
      if (status == 'DELIVERED' && !_showDeliveredDetails) {
        return _DeliveredOrderSuccess(
          order: current,
          onDetails: () => setState(() => _showDeliveredDetails = true),
        );
      }
      final step = _step(status);
      final courier = current['courier'];
      final allItems = (current['items'] as List?) ?? const [];
      final items = allItems
          .where(
            (i) => ![
              'REFUND_PROCESSING',
              'REFUNDED',
              'VOUCHERED',
            ].contains(i['availabilityStatus']),
          )
          .toList();
      final remainingSubtotal = items.fold<double>(
        0,
        (sum, i) => sum + (double.tryParse(i['total'].toString()) ?? 0),
      );
      final pendingRefund = allItems
          .where((i) => i['availabilityStatus'] == 'REFUND_PROCESSING')
          .fold<double>(
            0,
            (sum, i) =>
                sum + (double.tryParse(i['refundAmount'].toString()) ?? 0),
          );
      final address = current['address'];

      return Scaffold(
        backgroundColor: AppColors.canvas,
        appBar: AppBar(
          leading: Navigator.of(context).canPop()
              ? const PrimeBackButton()
              : null,
          title: PrimeText(
            status == 'DELIVERED' ? 'Detalhes do pedido' : 'Acompanhar pedido',
          ),
          actions: status == 'DELIVERED'
              ? null
              : [
                  IconButton(
                    tooltip: translateLabel('Conversar sobre a entrega'),
                    icon: const Icon(AppIcons.mail),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        settings: RouteSettings(
                          name: '/delivery-chat/${widget.orderId}',
                        ),
                        builder: (_) =>
                            DeliveryChatPage(orderId: widget.orderId),
                      ),
                    ),
                  ),
                ],
        ),
        body: SafeArea(
          child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(
                parent: BouncingScrollPhysics(),
              ),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 34),
              children: [
                OrderStatusCard(
                  order: current,
                  amount: _money(
                    (double.tryParse(current['removedItemsTotal'].toString()) ??
                                0) >
                            0
                        ? current['adjustedTotal']
                        : current['total'],
                  ),
                ),
                const SizedBox(height: 16),
                if (status != 'DELIVERED') ...[
                  if (liveRouteMode(current) == 'DELIVERY')
                    LiveDeliveryMap(
                      key: ValueKey(widget.orderId),
                      orderId: widget.orderId,
                    ),
                  OrderItemAvailabilityNotice(order: current),
                  _Journey(
                    status: status,
                    step: step,
                    paid:
                        current['paymentStatus'] == 'PAID' ||
                        current['paymentStatus'] == 'PARTIALLY_REFUNDED',
                  ),
                  const SizedBox(height: 16),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.ocean700,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(0, 52),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(17),
                      ),
                    ),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        settings: RouteSettings(
                          name: '/delivery-chat/${widget.orderId}',
                        ),
                        builder: (_) =>
                            DeliveryChatPage(orderId: widget.orderId),
                      ),
                    ),
                    icon: const Icon(
                      Icons.chat_bubble_outline_rounded,
                      size: 18,
                    ),
                    label: const PrimeText('Conversar sobre a entrega'),
                  ),
                  const SizedBox(height: 10),
                  CustomerCancellationPanel(order: current),
                ],
                if (courier != null && status != 'DELIVERED') ...[
                  const SizedBox(height: 16),
                  _Courier(courier: courier),
                ],
                if (courier != null &&
                    status != 'DELIVERED' &&
                    status != 'CANCELED' &&
                    (current['deliveryPin'] ?? '').toString().isNotEmpty) ...[
                  const SizedBox(height: 16),
                  _DeliveryPin(pin: current['deliveryPin'].toString()),
                ],
                if (status == 'DELIVERED') ...[
                  const SizedBox(height: 16),
                  const _PinConfirmed(),
                ],
                const SizedBox(height: 16),
                if (current['cancellation'] == null)
                  _OrderDisclosure(
                    title: 'Produtos a entregar',
                    icon: AppIcons.bag,
                    child: Column(
                      children: [
                        ...items.map(
                          (item) => Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Container(
                                  width: 38,
                                  height: 38,
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: AppColors.ocean50,
                                    borderRadius: BorderRadius.circular(
                                      AppRadius.sm,
                                    ),
                                  ),
                                  child: PrimeText(
                                    '${item['quantity']}x',
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelMedium
                                        ?.copyWith(
                                          color: AppColors.ocean800,
                                          fontWeight: AppFontWeight.display,
                                        ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: PrimeText(
                                    (item['productName'] ?? 'Produto')
                                        .toString(),
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelLarge,
                                  ),
                                ),
                                PrimeText(
                                  _money(item['total']),
                                  style: Theme.of(context).textTheme.labelLarge
                                      ?.copyWith(
                                        fontWeight: AppFontWeight.display,
                                      ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const Divider(),
                        _value(
                          'Produtos a entregar',
                          current['fulfillmentSubtotal'] ?? remainingSubtotal,
                        ),
                        if ((double.tryParse(
                                  current['removedItemsTotal'].toString(),
                                ) ??
                                0) >
                            0)
                          _value(
                            'Itens removidos',
                            -(double.tryParse(
                                  current['removedItemsTotal'].toString(),
                                ) ??
                                0),
                          ),
                        _value(
                          'Entrega',
                          current['fulfillmentDeliveryFee'] ??
                              (items.isEmpty ? 0 : current['deliveryFee']),
                        ),
                        if ((double.tryParse(
                                  current['fulfillmentCreditUsed'].toString(),
                                ) ??
                                0) >
                            0)
                          _value(
                            'Voucher nos itens restantes',
                            -(double.tryParse(
                                  current['fulfillmentCreditUsed'].toString(),
                                ) ??
                                0),
                          ),
                        _value(
                          'Valor atualizado do pedido',
                          current['adjustedTotal'] ??
                              (remainingSubtotal +
                                  (items.isEmpty
                                      ? 0
                                      : (double.tryParse(
                                              current['deliveryFee'].toString(),
                                            ) ??
                                            0))),
                          strong: true,
                        ),
                        if ((double.tryParse(
                                      current['removedItemsTotal'].toString(),
                                    ) ??
                                    0) >
                                0 ||
                            (double.tryParse(
                                      current['storeCreditUsed'].toString(),
                                    ) ??
                                    0) >
                                0 ||
                            current['adjustedTotal'] != null &&
                                double.tryParse(
                                      current['adjustedTotal'].toString(),
                                    ) !=
                                    double.tryParse(
                                      current['total'].toString(),
                                    )) ...[
                          _value(
                            'Pagamento original',
                            current['total'],
                            strong: true,
                          ),
                        ],
                        if ((double.tryParse(
                                  current['storeCreditUsed'].toString(),
                                ) ??
                                0) >
                            0)
                          _value(
                            'Voucher usado nesta compra',
                            current['storeCreditUsed'],
                          ),
                        if ((double.tryParse(
                                  current['refundedTotal'].toString(),
                                ) ??
                                0) >
                            0)
                          _value(
                            'Reembolso confirmado',
                            current['refundedTotal'],
                          ),
                        if (pendingRefund > 0)
                          _value('Reembolso em processamento', pendingRefund),
                        if ((double.tryParse(
                                  current['creditedTotal'].toString(),
                                ) ??
                                0) >
                            0)
                          _value(
                            'Crédito no Cartão Porto Prime',
                            current['creditedTotal'],
                          ),
                      ],
                    ),
                  ),
                if (address != null) ...[
                  const SizedBox(height: 16),
                  _Section(
                    title: 'Entrega',
                    icon: AppIcons.mapPin,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        PrimeText(
                          '${address['street'] ?? ''}, ${address['number'] ?? ''}',
                          style: Theme.of(context).textTheme.labelLarge,
                        ),
                        const SizedBox(height: 5),
                        PrimeText(
                          '${address['neighborhood'] ?? ''} • ${address['city'] ?? ''} - ${address['state'] ?? ''}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        if ((address['complement'] ?? '').toString().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 3),
                            child: PrimeText(
                              address['complement'].toString(),
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                _OrderDisclosure(
                  title: 'Pagamento e identificação',
                  icon: AppIcons.shield,
                  child: Column(
                    children: [
                      _info('Pedido', '#${printOrderNumber(current)}'),
                      _info(
                        'Pagamento',
                        current['paymentStatus'] == 'PAID'
                            ? 'Aprovado'
                            : current['paymentStatus'].toString(),
                      ),
                      _info(
                        'Forma',
                        current['paymentMethod'] == 'CARD'
                            ? 'Cartão • Stripe'
                            : (current['paymentMethod'] ?? '—').toString(),
                      ),
                      _info('Criado em', _date(current['createdAt'])),
                      if (current['deliveredAt'] != null)
                        _info('Entregue em', _date(current['deliveredAt'])),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                OutlinedButton.icon(
                  onPressed: AppNav.instance.home,
                  icon: const Icon(AppIcons.arrowLeft, size: 18),
                  label: const PrimeText('Voltar para o início'),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

/// Dedicated terminal view: never includes live maps, courier progress or ETA.
class _DeliveredOrderSuccess extends StatelessWidget {
  const _DeliveredOrderSuccess({required this.order, required this.onDetails});
  final Map<String, dynamic> order;
  final VoidCallback onDetails;

  @override
  Widget build(BuildContext context) {
    final completedAt = order['deliveredAt'];
    return Scaffold(
      backgroundColor: const Color(0xFFF5F9F7),
      appBar: AppBar(
        backgroundColor: const Color(0xFFF5F9F7),
        title: const Text('Entrega concluída'),
        leading: Navigator.of(context).canPop()
            ? const PrimeBackButton()
            : null,
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 20, 22, 32),
          children: [
            Container(
              padding: const EdgeInsets.fromLTRB(25, 32, 25, 32),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF003E35), Color(0xFF087B69)],
                ),
                borderRadius: BorderRadius.circular(28),
                boxShadow: [
                  BoxShadow(
                    color: const Color(0xFF006B5B).withValues(alpha: .14),
                    blurRadius: 28,
                    offset: const Offset(0, 12),
                  ),
                ],
              ),
              child: Column(
                children: [
                  const _DeliveredCheckAnimation(),
                  const SizedBox(height: 25),
                  const Text(
                    'Seu pedido foi entregue!',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 27,
                      height: 1.13,
                      letterSpacing: -.8,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Entrega finalizada com sucesso.\nObrigado por escolher a Porto Prime.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Color(0xFFD7F3E9),
                      fontSize: 14,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 23),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 9,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: .14),
                      borderRadius: BorderRadius.circular(99),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.verified_rounded,
                          size: 16,
                          color: Color(0xFFA6F1CA),
                        ),
                        SizedBox(width: 7),
                        Text(
                          'ENTREGA CONFIRMADA',
                          style: TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 1.0,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            Container(
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: const Color(0xFFE3EBE8)),
                borderRadius: BorderRadius.circular(22),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Resumo da entrega',
                    style: TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF103F38),
                    ),
                  ),
                  const SizedBox(height: 17),
                  _DeliveredInfoRow('Pedido', '#${printOrderNumber(order)}'),
                  const Divider(height: 26),
                  _DeliveredInfoRow('Status', 'Entregue', success: true),
                  if (completedAt != null) ...[
                    const Divider(height: 26),
                    _DeliveredInfoRow('Concluído em', _date(completedAt)),
                  ],
                  const Divider(height: 26),
                  _DeliveredInfoRow('Valor', _money(order['total'])),
                ],
              ),
            ),
            const SizedBox(height: 22),
            FilledButton.icon(
              onPressed: AppNav.instance.home,
              icon: const Icon(Icons.home_rounded),
              label: const Text('Voltar à página inicial'),
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(55),
                backgroundColor: const Color(0xFF006E5D),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: onDetails,
              icon: const Icon(Icons.receipt_long_rounded, size: 19),
              label: const Text('Visualizar detalhes do pedido'),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(54),
                foregroundColor: const Color(0xFF125E52),
                side: const BorderSide(color: Color(0xFFCADFD8)),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DeliveredInfoRow extends StatelessWidget {
  const _DeliveredInfoRow(this.label, this.value, {this.success = false});
  final String label;
  final String value;
  final bool success;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          label,
          style: const TextStyle(fontSize: 13, color: Color(0xFF607570)),
        ),
      ),
      Flexible(
        child: Text(
          value,
          textAlign: TextAlign.end,
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: success ? const Color(0xFF007661) : const Color(0xFF183F37),
          ),
        ),
      ),
    ],
  );
}

class _DeliveredCheckAnimation extends StatefulWidget {
  const _DeliveredCheckAnimation();
  @override
  State<_DeliveredCheckAnimation> createState() =>
      _DeliveredCheckAnimationState();
}

class _DeliveredCheckAnimationState extends State<_DeliveredCheckAnimation> {
  bool visible = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => visible = true);
    });
  }

  @override
  Widget build(BuildContext context) => AnimatedScale(
    scale: visible ? 1.0 : .82,
    curve: Curves.easeOutBack,
    duration: MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 460),
    child: Container(
      width: 104,
      height: 104,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: const Color(0xFFBFF4D6),
        border: Border.all(color: Colors.white.withValues(alpha: .5), width: 5),
      ),
      child: const Icon(
        Icons.check_rounded,
        color: Color(0xFF006E5D),
        size: 60,
      ),
    ),
  );
}

class _OrderDisclosure extends StatelessWidget {
  const _OrderDisclosure({
    required this.title,
    required this.icon,
    required this.child,
  });
  final String title;
  final IconData icon;
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(
      color: Colors.white,
      border: Border.all(color: AppColors.stroke),
      borderRadius: BorderRadius.circular(22),
    ),
    child: ExpansionTile(
      key: PageStorageKey(title),
      shape: const Border(),
      collapsedShape: const Border(),
      tilePadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 5),
      childrenPadding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
      leading: Icon(icon, color: AppColors.ocean700, size: 21),
      title: PrimeText(
        title,
        style: const TextStyle(
          color: AppColors.ink,
          fontWeight: FontWeight.w800,
          fontSize: 15,
        ),
      ),
      children: [child],
    ),
  );
}

class _Journey extends StatelessWidget {
  const _Journey({
    required this.status,
    required this.step,
    required this.paid,
  });

  final String status;
  final int step;
  final bool paid;

  @override
  Widget build(BuildContext context) {
    const stages = [
      ('Pagamento aprovado', 'Pagamento confirmado.', AppIcons.creditCard),
      (
        'Pedido recebido',
        'A Porto Prime recebeu seu pedido.',
        AppIcons.receipt,
      ),
      (
        'Pedido confirmado',
        'A distribuidora confere disponibilidade e libera os itens.',
        AppIcons.store,
      ),
      ('Preparando', 'Seus produtos estão sendo separados.', AppIcons.package),
      (
        'Procurando entregador',
        'Buscando automaticamente um motoboy online e disponível.',
        AppIcons.search,
      ),
      (
        'Motoboy a caminho da retirada',
        'Entregador encontrado e conectado ao pedido.',
        AppIcons.bike,
      ),
      ('Saiu para entrega', 'Seu pedido está a caminho.', AppIcons.route),
      ('Entregue', 'Pedido concluído.', AppIcons.home),
    ];

    final next = switch (status) {
      'PENDING' when !paid => 'Aguardando pagamento',
      'PENDING' => 'Pedido confirmado',
      'CONFIRMED' => 'Preparando',
      'PREPARING' => 'Pronto para coleta.',
      'READY_FOR_PICKUP' => 'Procurando entregador',
      'SEARCHING_COURIER' => 'Motoboy encontrado.',
      'COURIER_ASSIGNED' => 'Pedido coletado.',
      'PICKED_UP' => 'Saiu para entrega',
      'OUT_FOR_DELIVERY' => 'Entregue',
      _ => 'Jornada do pedido',
    };
    final lang = AppLanguage.instance.locale.languageCode;
    final nextLabel = switch (lang) {
      'es' => 'Próximo paso',
      'en' => 'Up next',
      _ => 'Próxima etapa',
    };
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.stroke),
      ),
      child: ExpansionTile(
        key: const PageStorageKey('tracking-progress'),
        tilePadding: const EdgeInsets.symmetric(horizontal: 17, vertical: 8),
        childrenPadding: const EdgeInsets.fromLTRB(18, 6, 18, 15),
        shape: const Border(),
        collapsedShape: const Border(),
        title: Text(
          nextLabel,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: AppColors.muted,
          ),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const SizedBox(height: 3),
            PrimeText(
              next,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 12),
            ExcludeSemantics(
              child: Row(
                children: [
                  for (int i = 1; i < stages.length; i++)
                    Expanded(
                      child: AnimatedContainer(
                        duration: Duration(
                          milliseconds: MediaQuery.disableAnimationsOf(context)
                              ? 0
                              : 300,
                        ),
                        margin: const EdgeInsets.only(right: 4),
                        height: 5,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(6),
                          color: i < step
                              ? AppColors.ocean700
                              : i == step
                              ? const Color(0xff16af96)
                              : AppColors.surfaceMuted,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
        children: [
          for (int i = paid ? 0 : 1; i < stages.length; i++)
            _Stage(
              icon: stages[i].$3,
              title: i == 4 && status == 'READY_FOR_PICKUP'
                  ? 'Pronto para coleta.'
                  : i == 5 && status == 'PICKED_UP'
                  ? 'Pedido coletado.'
                  : stages[i].$1,
              subtitle: i == 4 && status == 'READY_FOR_PICKUP'
                  ? 'Tudo pronto para iniciar o despacho.'
                  : i == 5 && status == 'PICKED_UP'
                  ? 'Seu pedido já está com o motoboy.'
                  : i <= step
                  ? stages[i].$2
                  : '',
              done: i <= step,
              current: i == step,
              last: i == stages.length - 1,
            ),
        ],
      ),
    );
  }
}

class _Stage extends StatelessWidget {
  const _Stage({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.done,
    required this.current,
    this.last = false,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final bool done;
  final bool current;
  final bool last;

  @override
  Widget build(BuildContext context) => IntrinsicHeight(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SizedBox(
          width: 42,
          child: Column(
            children: [
              _TimelineDot(
                icon: done && !current ? AppIcons.check : icon,
                active: done,
                current: current,
              ),
              if (!last)
                Expanded(
                  child: Container(
                    width: 2,
                    margin: const EdgeInsets.symmetric(vertical: 5),
                    color: done ? AppColors.ocean700 : AppColors.stroke,
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(width: 11),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(top: 3, bottom: last ? 0 : 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                PrimeText(
                  title,
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                    color: done ? AppColors.ink : AppColors.muted,
                    fontWeight: AppFontWeight.display,
                  ),
                ),
                const SizedBox(height: 3),
                PrimeText(
                  subtitle,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

class _TimelineDot extends StatefulWidget {
  const _TimelineDot({
    required this.icon,
    required this.active,
    required this.current,
  });

  final IconData icon;
  final bool active;
  final bool current;

  @override
  State<_TimelineDot> createState() => _TimelineDotState();
}

class _TimelineDotState extends State<_TimelineDot>
    with SingleTickerProviderStateMixin {
  late final AnimationController controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  );

  @override
  void initState() {
    super.initState();
    if (widget.current) controller.repeat(reverse: true);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context) ||
        !TickerMode.valuesOf(context).enabled) {
      controller.stop();
    } else if (widget.current && !controller.isAnimating) {
      controller.repeat(reverse: true);
    }
  }

  @override
  void didUpdateWidget(covariant _TimelineDot oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.current &&
        !MediaQuery.disableAnimationsOf(context) &&
        !controller.isAnimating) {
      controller.repeat(reverse: true);
    } else if (!widget.current && controller.isAnimating) {
      controller.stop();
    }
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: controller,
    builder: (_, _) => Container(
      width: 38,
      height: 38,
      decoration: BoxDecoration(
        color: widget.active ? AppColors.ocean800 : AppColors.surfaceSoft,
        borderRadius: BorderRadius.circular(AppRadius.sm),
        border: Border.all(
          color: widget.active ? AppColors.ocean800 : AppColors.stroke,
        ),
        boxShadow: widget.current
            ? [
                BoxShadow(
                  color: AppColors.ocean600.withValues(
                    alpha: .12 + controller.value * .12,
                  ),
                  blurRadius: 8 + controller.value * 10,
                  spreadRadius: controller.value * 2,
                ),
              ]
            : null,
      ),
      child: Icon(
        widget.icon,
        color: widget.active ? Colors.white : AppColors.subtle,
        size: 18,
      ),
    ),
  );
}

class _DeliveryPin extends StatelessWidget {
  const _DeliveryPin({required this.pin});

  final String pin;

  @override
  Widget build(BuildContext context) {
    final digits = pin.split('').join('  ');

    return Container(
      padding: const EdgeInsets.all(19),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [AppColors.sand100, AppColors.sand50],
        ),
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: AppColors.sun200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 46,
                height: 46,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: const Icon(
                  AppIcons.lock,
                  color: AppColors.warning,
                  size: 21,
                ),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    PrimeText(
                      'PIN DE ENTREGA',
                      style: Theme.of(context).textTheme.labelSmall
                          ?.copyWith(color: AppColors.warning),
                    ),
                    const SizedBox(height: 3),
                    PrimeText(
                      'Seu código de confirmação',
                      style: Theme.of(context).textTheme.labelLarge,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 12),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(AppRadius.md),
            ),
            child: PrimeText(
              digits,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 29,
                letterSpacing: 5,
                fontWeight: AppFontWeight.display,
                color: AppColors.ink,
              ),
            ),
          ),
          const SizedBox(height: 11),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(AppIcons.shield, color: AppColors.warning, size: 17),
              const SizedBox(width: 8),
              Expanded(
                child: PrimeText(
                  'Informe este PIN ao motoboy somente quando estiver com o pedido em mãos.',
                  style: Theme.of(context).textTheme.bodySmall
                      ?.copyWith(color: const Color(0xFF8C600C)),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _PinConfirmed extends StatelessWidget {
  const _PinConfirmed();

  @override
  Widget build(BuildContext context) => PrimeSurface(
    background: AppColors.ocean50,
    borderColor: AppColors.ocean100,
    child: Row(
      children: [
        const Icon(AppIcons.shield, color: AppColors.ocean800, size: 23),
        const SizedBox(width: 11),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              PrimeText(
                'Entrega confirmada com segurança',
                style: Theme.of(context).textTheme.labelLarge,
              ),
              const SizedBox(height: 3),
              PrimeText(
                'O PIN foi validado pelo motoboy no momento da entrega.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _Courier extends StatelessWidget {
  const _Courier({required this.courier});

  final dynamic courier;

  @override
  Widget build(BuildContext context) => PrimeSurface(
    background: AppColors.ocean50,
    borderColor: AppColors.ocean100,
    child: Row(
      children: [
        GestureDetector(
          onTap: courier['profilePhoto'] == null
              ? null
              : () => showDialog<void>(
                  context: context,
                  builder: (c) => AlertDialog(
                    title: PrimeText(
                      (courier['user']?['name'] ?? 'Seu motoboy').toString(),
                    ),
                    content: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        CourierPortrait(
                          photo: courier['profilePhoto']?.toString(),
                          size: 190,
                        ),
                        const SizedBox(height: 16),
                        const PrimeText(
                          'Confira a foto ao receber sua entrega.',
                          textAlign: TextAlign.center,
                        ),
                      ],
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(c),
                        child: const PrimeText('Fechar'),
                      ),
                    ],
                  ),
                ),
          child: CourierPortrait(
            photo: courier['profilePhoto']?.toString(),
            size: 62,
          ),
        ),
        const SizedBox(width: 13),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              PrimeText(
                'SEU MOTOBOY',
                style: Theme.of(context).textTheme.labelSmall,
              ),
              const SizedBox(height: 3),
              PrimeText(
                (courier['user']?['name'] ?? 'Motoboy Porto Prime').toString(),
                style: Theme.of(context).textTheme.titleMedium,
              ),
              if (courier['user']?['phone'] != null)
                PrimeText(
                  courier['user']['phone'].toString(),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
            ],
          ),
        ),
        const PrimeStatusPill(label: 'EM ROTA', tone: PrimeStatusTone.success),
      ],
    ),
  );
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.icon,
    required this.child,
  });

  final String title;
  final IconData icon;
  final Widget child;

  @override
  Widget build(BuildContext context) => PrimeSurface(
    padding: const EdgeInsets.all(19),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: AppColors.ocean50,
                borderRadius: BorderRadius.circular(AppRadius.sm),
              ),
              child: Icon(icon, size: 18, color: AppColors.ocean800),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: PrimeText(
                title,
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
          ],
        ),
        const SizedBox(height: 17),
        child,
      ],
    ),
  );
}

Widget _value(String label, dynamic value, {bool strong = false}) => Padding(
  padding: const EdgeInsets.only(top: 7),
  child: Row(
    children: [
      Expanded(
        child: PrimeText(
          label,
          style: TextStyle(
            fontSize: strong ? 14 : 13,
            color: strong ? AppColors.ink : AppColors.muted,
            fontWeight: strong ? AppFontWeight.display : AppFontWeight.medium,
          ),
        ),
      ),
      PrimeText(
        _money(value),
        style: TextStyle(
          fontSize: strong ? 16 : 11,
          fontWeight: AppFontWeight.display,
        ),
      ),
    ],
  ),
);

Widget _info(String label, String value) => Padding(
  padding: const EdgeInsets.only(bottom: 10),
  child: Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(
        width: 100,
        child: PrimeText(
          label,
          style: const TextStyle(
            fontSize: 10,
            color: AppColors.muted,
            fontWeight: AppFontWeight.medium,
          ),
        ),
      ),
      Expanded(
        child: PrimeText(
          value,
          textAlign: TextAlign.right,
          style: const TextStyle(
            fontSize: 10,
            fontWeight: AppFontWeight.display,
          ),
        ),
      ),
    ],
  ),
);

String _money(dynamic value) {
  final number = double.tryParse(value.toString()) ?? 0;
  return 'R\$ ${number.toStringAsFixed(2).replaceAll('.', ',')}';
}

String _date(dynamic value) {
  if (value == null) return '—';
  final date = DateTime.tryParse(value.toString())?.toLocal();
  if (date == null) return value.toString();
  String two(int number) => number.toString().padLeft(2, '0');
  return '${two(date.day)}/${two(date.month)}/${date.year} • ${two(date.hour)}:${two(date.minute)}';
}

int _step(String status) => switch (status) {
  'PENDING' => 1,
  'CONFIRMED' => 2,
  'PREPARING' => 3,
  'READY_FOR_PICKUP' => 4,
  'SEARCHING_COURIER' => 4,
  'COURIER_ASSIGNED' => 5,
  'PICKED_UP' => 5,
  'OUT_FOR_DELIVERY' => 6,
  'DELIVERED' => 7,
  'CANCELED' => 1,
  _ => 1,
};
