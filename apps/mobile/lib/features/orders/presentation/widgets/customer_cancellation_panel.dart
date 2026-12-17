import '../../../../core/localization/prime_localization.dart';

import 'package:flutter/material.dart';

import '../../../../core/state/app_state.dart';
import '../../../../core/theme/app_icons.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/prime_ui.dart';

String _money(dynamic value) =>
    'R\$ ${(double.tryParse('$value') ?? 0).toStringAsFixed(2).replaceAll('.', ',')}';

class CustomerCancellationPanel extends StatefulWidget {
  const CustomerCancellationPanel({super.key, required this.order});
  final Map<String, dynamic> order;
  @override
  State<CustomerCancellationPanel> createState() =>
      _CustomerCancellationPanelState();
}

class _CustomerCancellationPanelState extends State<CustomerCancellationPanel> {
  bool _loading = false;
  String? _error;
  Future<void> _refresh() async {
    AppState.instance.markCustomerCanceled(widget.order["id"].toString());
    await Future.wait([
      AppState.instance.loadOrders(),
      AppState.instance.loadActiveOrder(),
      AppState.instance.loadCustomerCredit(),
    ]);
  }

  Future<void> _open() async {
    if (_loading) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final id = widget.order['id'].toString();
      final quote = await AppState.instance.api.request(
        'GET',
        '/orders/$id/cancellation-quote',
      );
      if (!mounted) return;
      if (quote['alreadyCanceled'] == true) {
        await _refresh();
        return;
      }
      final canceled = await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        backgroundColor: Colors.white,
        showDragHandle: false,
        constraints: const BoxConstraints(maxWidth: 520),
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        builder: (_) => CancellationReviewSheet(
          id: id,
          initialQuote: Map<String, dynamic>.from(quote as Map),
        ),
      );
      if (canceled == true) await _refresh();
    } catch (e) {
      if (mounted) setState(() => _error = PrimeMessages.friendly(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final record = widget.order['cancellation'];
    if (record is Map) {
      final done = record['status'] == 'COMPLETED';
      return Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          border: Border.all(color: AppColors.stroke),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  done ? AppIcons.checkCircle : AppIcons.clock,
                  color: AppColors.ocean700,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: PrimeText(
                    done ? 'Cancelamento concluído' : 'Pedido cancelado',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            PrimeText(
              done
                  ? 'Devoluções registradas nas formas de pagamento utilizadas.'
                  : record['status'] == 'REVIEW'
                  ? 'A entrega foi interrompida. A loja está verificando o estorno do pagamento.'
                  : 'A entrega foi interrompida. Seu saldo volta ao Cartão Porto Prime e o estorno do pagamento está em processamento.',
              style: const TextStyle(color: AppColors.muted, height: 1.5),
            ),
            const SizedBox(height: 14),
            _RefundRow(
              icon: AppIcons.creditCard,
              label: 'Pagamento via Stripe',
              amount: record['cashRefund'],
            ),
            _RefundRow(
              icon: AppIcons.wallet,
              label: 'Cartão Porto Prime',
              amount: record['creditRefund'],
            ),
            if ((double.tryParse('${record['fee']}') ?? 0) > 0)
              _RefundRow(
                icon: AppIcons.bike,
                label: 'Taxa de cancelamento',
                amount: record['fee'],
              ),
          ],
        ),
      );
    }
    if (['DELIVERED', 'CANCELED'].contains(widget.order['status']) ||
        widget.order['deliveredAt'] != null ||
        ![
          'PAID',
          'PARTIALLY_REFUNDED',
        ].contains(widget.order['paymentStatus'])) {
      return const SizedBox.shrink();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        OutlinedButton.icon(
          onPressed: _loading ? null : _open,
          icon: _loading
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(AppIcons.close, size: 18),
          label: const PrimeText('Cancelar pedido'),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: PrimeErrorBanner(message: _error!),
          ),
      ],
    );
  }
}

class CancellationReviewSheet extends StatefulWidget {
  const CancellationReviewSheet({
    super.key,
    required this.id,
    required this.initialQuote,
  });
  final String id;
  final Map<String, dynamic> initialQuote;
  @override
  State<CancellationReviewSheet> createState() =>
      CancellationReviewSheetState();
}

class CancellationReviewSheetState extends State<CancellationReviewSheet> {
  late Map<String, dynamic> quote = widget.initialQuote;
  String reason = 'Mudei de ideia';
  bool saving = false;
  String? error;
  double value(String key) => double.tryParse('${quote[key]}') ?? 0;
  Future<void> _confirm() async {
    if (saving) return;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      await AppState.instance.api.request(
        'POST',
        '/orders/${widget.id}/cancel',
        body: {
          'reason': reason,
          'expectedFee': value('fee'),
          'expectedCashRefund': value('cashRefund'),
          'expectedCreditRefund': value('creditRefund'),
        },
      );
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      try {
        final fresh = await AppState.instance.api.request(
          'GET',
          '/orders/${widget.id}/cancellation-quote',
        );
        if (!mounted) return;
        if (fresh['alreadyCanceled'] == true) {
          Navigator.of(context).pop(true);
          return;
        }
        setState(() => quote = Map<String, dynamic>.from(fresh as Map));
      } catch (_) {}
      if (mounted) {
        setState(
          () => error =
              '${PrimeMessages.friendly(e)} Revise os valores antes de confirmar novamente.',
        );
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final language = AppLanguage.instance.locale.languageCode;
    final question = switch (language) {
      'es' => '¿Quieres cancelar el pedido?',
      'en' => 'Cancel your order?',
      _ => 'Quer mesmo cancelar o pedido?',
    };
    final note = switch (language) {
      'es' => 'El plazo del reembolso depende de tu banco.',
      'en' => 'Refund timing depends on your bank.',
      _ => 'O prazo do estorno depende da sua instituição financeira.',
    };
    void keep() => Navigator.of(context).pop(false);
    return PopScope(
      canPop: !saving,
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                height: 126,
                clipBehavior: Clip.antiAlias,
                decoration: const BoxDecoration(
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Color(0xff125660), Color(0xff062c38)],
                  ),
                ),
                child: Stack(
                  children: [
                    Positioned.fill(
                      child: ExcludeSemantics(
                        child: TweenAnimationBuilder<double>(
                          duration: Duration(
                            milliseconds:
                                MediaQuery.disableAnimationsOf(context)
                                ? 0
                                : 1450,
                          ),
                          tween: Tween(begin: 0, end: 1),
                          curve: Curves.easeInOut,
                          builder: (_, value, child) =>
                              CustomPaint(painter: _ParcelFarewell(value)),
                        ),
                      ),
                    ),
                    Positioned(
                      top: 8,
                      right: 8,
                      child: IconButton(
                        tooltip: translateLabel('Fechar'),
                        onPressed: saving ? null : keep,
                        style: IconButton.styleFrom(
                          backgroundColor: const Color(0x21ffffff),
                        ),
                        icon: const Icon(
                          AppIcons.close,
                          color: Colors.white,
                          size: 19,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(
                        question,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: AppColors.ink,
                          fontSize: 23,
                          height: 1.18,
                          letterSpacing: -.6,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    const SizedBox(height: 9),
                    const PrimeText(
                      'A entrega será interrompida. Cada valor retorna à forma de pagamento utilizada.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 13,
                        color: AppColors.muted,
                        height: 1.45,
                      ),
                    ),
                    const SizedBox(height: 21),
                    DropdownButtonFormField<String>(
                      itemHeight: null,
                      initialValue: reason,
                      isExpanded: true,
                      decoration: const PrimeInputDecoration(
                        labelText: 'Por que deseja cancelar?',
                      ),
                      items:
                          [
                                'Mudei de ideia',
                                'Endereço incorreto',
                                'Demora no atendimento',
                                'Outro motivo',
                              ]
                              .map(
                                (r) => DropdownMenuItem(
                                  value: r,
                                  child: PrimeText(r, maxLines: 3),
                                ),
                              )
                              .toList(),
                      onChanged: saving
                          ? null
                          : (r) => setState(() => reason = r ?? reason),
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        color: AppColors.ocean50,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.ocean100),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const PrimeText(
                            'VOCÊ RECEBE DE VOLTA',
                            style: TextStyle(
                              fontSize: 10,
                              letterSpacing: 1.2,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ocean700,
                            ),
                          ),
                          const SizedBox(height: 8),
                          PrimeText(
                            _money(value('cashRefund') + value('creditRefund')),
                            style: const TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ocean900,
                            ),
                          ),
                          const SizedBox(height: 12),
                          if (value('cashRefund') > 0)
                            _RefundRow(
                              icon: AppIcons.creditCard,
                              label: 'Pagamento via Stripe',
                              amount: quote['cashRefund'],
                            ),
                          if (value('creditRefund') > 0)
                            _RefundRow(
                              icon: AppIcons.wallet,
                              label: 'Cartão Porto Prime',
                              amount: quote['creditRefund'],
                            ),
                          const Divider(height: 18, color: AppColors.stroke),
                          if (value('fee') > 0) ...[
                            _RefundRow(
                              icon: AppIcons.bike,
                              label: 'Taxa de cancelamento',
                              amount: quote['fee'],
                            ),
                            const PrimeText(
                              'A taxa já foi descontada dos valores acima. Com aceite, a retenção é de 50% da entrega. Após a coleta registrada, é de 100%. O reembolso segue separado da conferência dos produtos pela loja.',
                              style: TextStyle(
                                fontSize: 12,
                                color: AppColors.muted,
                                height: 1.5,
                              ),
                            ),
                          ] else
                            const PrimeText(
                              'Cancelamento sem custo.',
                              style: TextStyle(
                                color: AppColors.ocean700,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (value("cashRefund") > 0) ...[
                      const SizedBox(height: 10),
                      Text(
                        note,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.muted,
                          height: 1.4,
                        ),
                      ),
                    ],
                    if (error != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 16),
                        child: PrimeErrorBanner(message: error!),
                      ),
                    const SizedBox(height: 18),
                    FilledButton(
                      onPressed: saving ? null : keep,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 52),
                        backgroundColor: AppColors.ocean700,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: const PrimeText(
                        'Manter meu pedido',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 15,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    OutlinedButton(
                      onPressed: saving ? null : _confirm,
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(0, 52),
                        foregroundColor: const Color(0xffa52f2c),
                        side: const BorderSide(color: Color(0xffedc2bb)),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: saving
                          ? const SizedBox.square(
                              dimension: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const PrimeText(
                              'Confirmar cancelamento',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                fontSize: 15,
                              ),
                            ),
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
}

class _RefundRow extends StatelessWidget {
  const _RefundRow({
    required this.icon,
    required this.label,
    required this.amount,
  });
  final IconData icon;
  final String label;
  final dynamic amount;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 9),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: AppColors.ocean700),
        const SizedBox(width: 10),
        Expanded(
          child: PrimeText(
            label,
            style: const TextStyle(fontSize: 12, height: 1.5),
          ),
        ),
        const SizedBox(width: 12),
        PrimeText(
          _money(amount),
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
        ),
      ],
    ),
  );
}

class _ParcelFarewell extends CustomPainter {
  const _ParcelFarewell(this.progress);
  final double progress;
  @override
  void paint(Canvas canvas, Size size) {
    final t = progress;
    Paint fill(int color) => Paint()..color = Color(color);
    Paint pen(int color, double width) => fill(color)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = width;
    canvas.save();
    canvas.translate(size.width / 2, 65);
    for (final r in [58.0, 80.0, 106.0, 135.0]) {
      canvas.drawCircle(Offset.zero, r, pen(0x205ceddc, 1));
    }
    for (final p in [
      const Offset(-72, -17),
      const Offset(65, 22),
      const Offset(-59, 31),
    ]) {
      canvas.drawCircle(p, 2.2, fill(0xffffd289));
    }
    canvas.drawOval(const Rect.fromLTWH(-52, 43, 104, 10), fill(0x66001e28));
    canvas.translate(0, -7 + 7 * t);
    canvas.rotate(-.06 * t);
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(-36, -20, 72, 62),
        const Radius.circular(8),
      ),
      fill(0xffffba62),
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(-40, -31, 80, 20),
        const Radius.circular(5),
      ),
      fill(0xffffdb92),
    );
    canvas.drawRect(const Rect.fromLTWH(-8, -31, 16, 20), fill(0xfffff0c9));
    final ink = pen(0xff403332, 3.3);
    final blink = (1 - (t - .45).abs() * 9).clamp(0.0, 1.0);
    for (final sign in [-1.0, 1.0]) {
      final x = sign * 16;
      canvas.drawLine(
        Offset(x, 7),
        Offset(x, 11 - 4 * blink),
        ink..strokeWidth = 4.2,
      );
      canvas.drawLine(
        Offset(x - 4 * sign, -1 - 3 * t),
        Offset(x + 4 * sign, -1 + 2 * t),
        ink..strokeWidth = 2.2,
      );
      canvas.drawOval(
        Rect.fromCenter(center: Offset(x * 1.45, 18), width: 10, height: 5),
        fill(0xfff4926a),
      );
    }
    canvas.drawPath(
      Path()
        ..moveTo(-6, 25)
        ..quadraticBezierTo(0, 25 - 10 * t, 6, 25),
      ink..strokeWidth = 2.7,
    );
    final tear = ((t - .48) / .52).clamp(0.0, 1.0);
    if (tear > 0) {
      canvas.translate(17, 12 + 10 * tear);
      canvas.scale(tear);
      canvas.drawPath(
        Path()
          ..moveTo(0, -4)
          ..cubicTo(-2, -1, -7, 6, 0, 6)
          ..cubicTo(7, 6, 2, -1, 0, -4),
        fill(0xff77e8f6),
      );
      canvas.drawCircle(const Offset(-1, 2), 1, fill(0xffffffff));
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_ParcelFarewell oldDelegate) =>
      oldDelegate.progress != progress;
}
