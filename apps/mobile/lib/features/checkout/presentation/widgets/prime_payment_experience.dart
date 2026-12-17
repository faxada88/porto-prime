import '../../../../core/localization/prime_localization.dart';

import 'package:flutter/material.dart';

import '../../../../core/theme/app_icons.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/prime_ui.dart';
import 'checkout_progress.dart';

/// UI only. All amounts, payment calls, navigation and verification remain owned
/// by the existing StripeCheckoutPage callbacks.
class PrimePaymentExperience extends StatelessWidget {
  const PrimePaymentExperience({
    super.key,
    required this.summary,
    required this.creditOnly,
    required this.web,
    required this.ready,
    required this.paying,
    required this.submitted,
    required this.testMode,
    required this.onBack,
    required this.onHome,
    required this.onPay,
    required this.onVerify,
    required this.onRetry,
    this.error,
    this.paymentElement,
    this.onReopen,
    this.selectedMethod = 'pix',
    this.methods = const {'pix', 'card'},
    this.onSelectMethod,
  });

  final Map<String, dynamic> summary;
  final bool creditOnly, web, ready, paying, submitted, testMode;
  final VoidCallback onBack, onHome, onPay, onVerify, onRetry;
  final VoidCallback? onReopen;
  final String? error;
  final Widget? paymentElement;
  final String selectedMethod;
  final Set<String> methods;
  final ValueChanged<String>? onSelectMethod;

  double _number(dynamic value) =>
      double.tryParse(value?.toString() ?? '') ?? 0;

  @override
  Widget build(BuildContext context) {
    final credit = _number(summary['storeCreditUsed']);
    final address = summary['address'] is Map
        ? Map<String, dynamic>.from(summary['address'] as Map)
        : <String, dynamic>{};
    final distance = summary['distanceKm'] ?? summary['routeDistanceKm'];
    final duration =
        summary['durationMinutes'] ?? summary['routeDurationMinutes'];
    final nativeAction = (!web || creditOnly) && ready && !submitted;
    final pixSelected = !creditOnly && selectedMethod == 'pix';
    final ctaText = creditOnly
        ? 'Confirmar com saldo Porto Prime'
        : pixSelected
        ? 'Gerar meu Pix'
        : 'Continuar com cartão';

    return Scaffold(
      backgroundColor: const Color(0xFFF5F8F9),
      appBar: AppBar(
        backgroundColor: const Color(0xFFF5F8F9),
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: true,
        leading: Padding(
          padding: const EdgeInsets.only(left: 10),
          child: IconButton(
            tooltip: translateLabel('Voltar à entrega e revisão'),
            onPressed: onBack,
            icon: const Icon(AppIcons.arrowLeft, size: 22),
          ),
        ),
        title: const PrimeText(
          'Pagamento',
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w800,
            letterSpacing: -.4,
            color: AppColors.ocean900,
          ),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 10),
            child: IconButton(
              tooltip: translateLabel('Voltar ao início'),
              onPressed: onHome,
              icon: const Icon(AppIcons.home, size: 21),
            ),
          ),
        ],
      ),
      body: SafeArea(
        bottom: false,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620),
            child: ListView(
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 30),
              children: [
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(26),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x14062D35),
                        blurRadius: 18,
                        offset: Offset(0, 6),
                      ),
                    ],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _PaymentTotalCard(
                        title: creditOnly
                            ? 'Total com seu saldo'
                            : 'Total a pagar',
                        amount: checkoutMoney(
                          creditOnly ? credit : summary['total'],
                        ),
                        testMode: testMode && !creditOnly,
                        creditLabel: credit > 0 && !creditOnly
                            ? '${translateLabel("Saldo Porto Prime")}   − ${checkoutMoney(credit)}'
                            : null,
                      ),
                      ExpansionTile(
                        key: const PageStorageKey('payment-summary'),
                        tilePadding: const EdgeInsets.symmetric(horizontal: 19),
                        childrenPadding: const EdgeInsets.fromLTRB(
                          19,
                          0,
                          19,
                          14,
                        ),
                        shape: const Border(),
                        collapsedShape: const Border(),
                        leading: const Icon(
                          AppIcons.receipt,
                          size: 20,
                          color: AppColors.ocean700,
                        ),
                        title: const PrimeText(
                          'Resumo do pedido',
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 14,
                            color: AppColors.ink,
                          ),
                        ),
                        children: [
                          const SizedBox(height: 6),
                          _DetailLine(
                            'Produtos',
                            checkoutMoney(summary['subtotal']),
                          ),
                          _DetailLine(
                            'Entrega',
                            checkoutMoney(summary['deliveryFee']),
                          ),
                          if (credit > 0)
                            _DetailLine(
                              'Saldo Porto Prime',
                              '− ${checkoutMoney(credit)}',
                            ),
                          if ((summary['items'] as List?)?.isNotEmpty ==
                              true) ...[
                            const Divider(height: 20, color: AppColors.stroke),
                            for (final item in summary['items'])
                              if (item is Map)
                                _DetailLine(
                                  '${item['quantity']}× ${item['productName']}',
                                  checkoutMoney(item['total']),
                                ),
                          ],
                          if (address.isNotEmpty) ...[
                            const Divider(height: 20, color: AppColors.stroke),
                            Row(
                              children: [
                                const Icon(
                                  AppIcons.mapPin,
                                  size: 18,
                                  color: AppColors.ocean700,
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    [
                                          address['street'],
                                          address['number'],
                                          address['complement'],
                                        ]
                                        .where(
                                          (v) =>
                                              v != null &&
                                              v.toString().trim().isNotEmpty,
                                        )
                                        .join(', '),
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.ink,
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                                IconButton(
                                  tooltip: translateLabel(
                                    'Revisar endereço e entrega',
                                  ),
                                  onPressed: onBack,
                                  icon: const Icon(
                                    Icons.edit_outlined,
                                    size: 19,
                                    color: AppColors.ocean700,
                                  ),
                                ),
                              ],
                            ),
                            if (distance != null || duration != null)
                              Align(
                                alignment: Alignment.centerLeft,
                                child: Text(
                                  [
                                    if (distance != null)
                                      '${distance.toString().replaceAll(".", ",")} km',
                                    if (duration != null) '≈ $duration min',
                                  ].join('  ·  '),
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.muted,
                                  ),
                                ),
                              ),
                          ],
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                if (submitted) ...[
                  const _SectionHeading(
                    title: 'Aguardando confirmação',
                    subtitle: 'O pedido é liberado somente após o pagamento.',
                  ),
                  const SizedBox(height: 13),
                  _PremiumPanel(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Row(
                          children: [
                            _SmallIcon(icon: Icons.hourglass_top_rounded),
                            SizedBox(width: 11),
                            Expanded(
                              child: PrimeText(
                                'Estamos verificando seu pagamento',
                                style: TextStyle(
                                  color: AppColors.ocean900,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        const PrimeText(
                          'Se já pagou, não faça outro pagamento. A confirmação atualizará seu pedido automaticamente.',
                          style: TextStyle(
                            height: 1.5,
                            fontSize: 12,
                            color: AppColors.muted,
                          ),
                        ),
                        if (paying) ...[
                          const SizedBox(height: 16),
                          const LinearProgressIndicator(
                            minHeight: 3,
                            color: AppColors.ocean700,
                          ),
                        ],
                      ],
                    ),
                  ),
                  if (!paying) ...[
                    const SizedBox(height: 12),
                    _PrimaryButton(
                      label: 'Verificar meu pedido',
                      icon: AppIcons.refresh,
                      onPressed: onVerify,
                    ),
                    if (onReopen != null)
                      TextButton(
                        onPressed: onReopen,
                        child: const PrimeText('Abrir formas de pagamento'),
                      ),
                  ],
                ] else if (creditOnly) ...[
                  const _SectionHeading(
                    title: 'Tudo pronto',
                    subtitle: 'Seu saldo cobre os produtos e a entrega.',
                  ),
                  const SizedBox(height: 12),
                ] else if (!ready && error == null) ...[
                  const PrimeSkeleton(height: 130, radius: 22),
                ] else if (ready && web && paymentElement != null) ...[
                  const _SectionHeading(
                    title: 'Escolha como pagar',
                    subtitle: 'Transação protegida pela Stripe.',
                  ),
                  const SizedBox(height: 12),
                  paymentElement!,
                ] else if (ready) ...[
                  const PrimeText(
                    'Como prefere pagar?',
                    style: TextStyle(
                      fontSize: 19,
                      height: 1.25,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -.45,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 14),
                  PaymentMethodPicker(
                    methods: methods,
                    selected: selectedMethod,
                    onSelect: paying ? null : onSelectMethod,
                  ),
                ],
                if (error != null) ...[
                  const SizedBox(height: 14),
                  PrimeErrorBanner(message: error!),
                ],
                if (!ready && !submitted && error != null)
                  TextButton.icon(
                    onPressed: onRetry,
                    icon: const Icon(AppIcons.refresh),
                    label: const PrimeText('Carregar pagamento novamente'),
                  ),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: nativeAction
          ? DecoratedBox(
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(
                  top: BorderSide(color: AppColors.stroke, width: .8),
                ),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
                  child: Center(
                    heightFactor: 1,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 580),
                      child: _PrimaryButton(
                        label: paying ? 'Preparando pagamento…' : ctaText,
                        icon: paying
                            ? null
                            : pixSelected
                            ? Icons.qr_code_2_rounded
                            : AppIcons.lock,
                        busy: paying,
                        onPressed: paying ? null : onPay,
                      ),
                    ),
                  ),
                ),
              ),
            )
          : null,
    );
  }
}

class _PaymentTotalCard extends StatelessWidget {
  const _PaymentTotalCard({
    required this.title,
    required this.amount,
    required this.testMode,
    this.creditLabel,
  });
  final String title, amount;
  final bool testMode;
  final String? creditLabel;

  @override
  Widget build(BuildContext context) => Container(
    decoration: const BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Color(0xff082e3b), Color(0xff00515b), Color(0xff00776f)],
      ),
    ),
    child: Stack(
      children: [
        const Positioned.fill(
          child: ExcludeSemantics(child: CustomPaint(painter: _Tide())),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(21, 20, 20, 19),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(AppIcons.lock, size: 15, color: Color(0xff9cf8dd)),
                  const SizedBox(width: 7),
                  Expanded(
                    child: PrimeText(
                      title,
                      style: const TextStyle(
                        color: Color(0xffceeee9),
                        fontWeight: FontWeight.w700,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 7),
              Padding(
                padding: EdgeInsets.only(
                  right: MediaQuery.sizeOf(context).width < 330 ? 0 : 36,
                ),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(
                    amount,
                    style: const TextStyle(
                      fontSize: 42,
                      height: 1.13,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -1.6,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
              if (creditLabel != null) ...[
                const SizedBox(height: 9),
                Text(
                  creditLabel!,
                  style: const TextStyle(
                    color: Color(0xffbcffe9),
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
              if (testMode) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xff12393e),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const PrimeText(
                    'AMBIENTE DE TESTE · sem cobrança real',
                    style: TextStyle(
                      color: Color(0xffffdf9d),
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    ),
  );
}

class _Tide extends CustomPainter {
  const _Tide();
  @override
  void paint(Canvas c, Size size) {
    final w = size.width, h = size.height;
    c.save();
    c.clipRect(Offset.zero & size);
    final sun = Offset(w - 43, 36);
    c.drawCircle(sun, 27, Paint()..color = const Color(0x14ffe19f));
    c.drawCircle(sun, 17, Paint()..color = const Color(0xffffd286));
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..shader = const LinearGradient(
        colors: [Color(0x001bdaba), Color(0x9977f4d7)],
      ).createShader(Rect.fromLTWH(w * .48, 0, w * .52, h));
    for (int i = 0; i < 16; i++) {
      final y = h + 28 - i * 5;
      c.drawPath(
        Path()
          ..moveTo(w * .45, y)
          ..cubicTo(w * .78, y - 5, w * .77, 42 + i * 4, w + 10, 48 + i * 5),
        pen,
      );
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_Tide oldDelegate) => false;
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading({required this.title, required this.subtitle});
  final String title, subtitle;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      PrimeText(
        title,
        style: const TextStyle(
          color: AppColors.ocean900,
          fontWeight: FontWeight.w800,
          fontSize: 20,
          letterSpacing: -.5,
        ),
      ),
      const SizedBox(height: 5),
      PrimeText(
        subtitle,
        style: const TextStyle(
          color: AppColors.muted,
          fontSize: 12,
          height: 1.45,
        ),
      ),
    ],
  );
}

class _PremiumPanel extends StatelessWidget {
  const _PremiumPanel({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: AppColors.stroke),
      boxShadow: [
        BoxShadow(
          color: AppColors.ocean900.withValues(alpha: .035),
          blurRadius: 16,
          offset: const Offset(0, 6),
        ),
      ],
    ),
    child: child,
  );
}

class _SmallIcon extends StatelessWidget {
  const _SmallIcon({required this.icon});
  final IconData icon;
  @override
  Widget build(BuildContext context) => Container(
    width: 40,
    height: 40,
    decoration: BoxDecoration(
      color: const Color(0xFFE7F5F2),
      borderRadius: BorderRadius.circular(13),
    ),
    child: Icon(icon, color: AppColors.ocean700, size: 19),
  );
}

class _PrimaryButton extends StatelessWidget {
  const _PrimaryButton({
    required this.label,
    required this.onPressed,
    this.icon,
    this.busy = false,
  });
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool busy;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: double.infinity,
    height: 57,
    child: FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.ocean900,
        disabledBackgroundColor: AppColors.ocean700,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (busy)
            const SizedBox(
              width: 19,
              height: 19,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: Colors.white,
              ),
            )
          else if (icon != null)
            Icon(icon, size: 20),
          const SizedBox(width: 10),
          Flexible(
            child: PrimeText(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w800,
                color: Colors.white,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

class PaymentMethodPicker extends StatelessWidget {
  const PaymentMethodPicker({
    super.key,
    required this.methods,
    required this.selected,
    required this.onSelect,
  });
  final Set<String> methods;
  final String selected;
  final ValueChanged<String>? onSelect;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      if (methods.contains('pix'))
        _option(context, 'pix', 'Pix', Icons.pix_rounded),
      if (methods.contains('card') || methods.contains('link'))
        _option(context, 'card', 'Cartão e carteiras', AppIcons.creditCard),
    ],
  );

  Widget _option(
    BuildContext context,
    String value,
    String title,
    IconData icon,
  ) {
    final active = selected == value;
    final time = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 210);
    final lang = AppLanguage.instance.locale.languageCode;
    final subtitle = value == 'pix'
        ? switch (lang) {
            'en' => 'QR code or copy and paste',
            'es' => 'Código QR o copiar y pegar',
            _ => 'QR Code ou Pix Copia e Cola',
          }
        : switch (lang) {
            'en' => 'Single payment',
            'es' => 'Pago único',
            _ => 'Pagamento à vista',
          };
    return Padding(
      padding: const EdgeInsets.only(bottom: 11),
      child: Semantics(
        selected: active,
        inMutuallyExclusiveGroup: true,
        button: true,
        child: AnimatedContainer(
          duration: time,
          curve: Curves.easeOut,
          decoration: BoxDecoration(
            color: active ? const Color(0xffe9faf4) : Colors.white,
            borderRadius: BorderRadius.circular(21),
            border: Border.all(
              width: 1.5,
              color: active ? const Color(0xff008678) : AppColors.stroke,
            ),
          ),
          child: Material(
            color: Colors.transparent,
            child: InkWell(
              key: ValueKey('payment-method-$value'),
              borderRadius: BorderRadius.circular(20),
              onTap: onSelect == null ? null : () => onSelect!(value),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 15,
                ),
                child: Row(
                  children: [
                    AnimatedContainer(
                      duration: time,
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: active ? AppColors.ocean700 : AppColors.canvas,
                        borderRadius: BorderRadius.circular(15),
                      ),
                      child: Icon(
                        icon,
                        color: active ? Colors.white : AppColors.ocean700,
                        size: 24,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          PrimeText(
                            title,
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 16,
                              color: AppColors.ink,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            subtitle,
                            style: const TextStyle(
                              fontSize: 12,
                              height: 1.35,
                              color: AppColors.inkSoft,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 6),
                    AnimatedSwitcher(
                      duration: time,
                      transitionBuilder: (child, animation) =>
                          ScaleTransition(scale: animation, child: child),
                      child: Icon(
                        active
                            ? Icons.check_circle_rounded
                            : Icons.radio_button_off_rounded,
                        key: ValueKey(active),
                        color: active
                            ? const Color(0xff007b6e)
                            : AppColors.muted,
                        size: 23,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DetailLine extends StatelessWidget {
  const _DetailLine(this.label, this.value);
  final String label, value;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: PrimeText(
            label,
            style: const TextStyle(
              fontSize: 12,
              height: 1.5,
              color: AppColors.muted,
            ),
          ),
        ),
        const SizedBox(width: 12),
        Flexible(
          child: PrimeText(
            value,
            textAlign: TextAlign.end,
            style: const TextStyle(
              fontSize: 12,
              height: 1.5,
              fontWeight: FontWeight.w800,
              color: AppColors.ocean900,
            ),
          ),
        ),
      ],
    ),
  );
}
