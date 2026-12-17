import '../../../../core/localization/prime_localization.dart';

import 'package:flutter/material.dart';

import '../../../../core/navigation/app_nav.dart';
import '../../../../core/state/app_state.dart';
import '../../../../core/theme/app_icons.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/prime_cart_widgets.dart';
import '../../../checkout/presentation/pages/checkout_flow_page.dart';
import '../../../orders/presentation/pages/order_tracking_page.dart';

class CartPage extends StatefulWidget {
  const CartPage({super.key});
  @override
  State<CartPage> createState() => _CartPageState();
}

class _CartPageState extends State<CartPage> {
  bool _opening = false;
  Future<void> _startCheckout() async {
    if (_opening) return;
    if (AppState.instance.cartExceedsStock) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: PrimeText(
            'O estoque mudou. Ajuste as quantidades indicadas no carrinho para continuar.',
          ),
        ),
      );
      return;
    }
    setState(() => _opening = true);
    try {
      await _checkout(context);
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  Future<void> _clearCart() async {
    if (_opening ||
        AppState.instance.loading ||
        AppState.instance.cart.isEmpty) {
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      barrierColor: const Color(0xA305222C),
      builder: (_) => _ClearCartDialog(
        count: AppState.instance.cartCount,
        subtotal: _brl(AppState.instance.cartSubtotal),
      ),
    );
    if (confirmed == true && mounted) AppState.instance.clearCart();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: AppState.instance,
    builder: (_, _) {
      final app = AppState.instance;
      final entries = app.cart.entries.toList();
      final working = _opening || app.loading;
      return SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1080),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: LayoutBuilder(
                builder: (context, box) {
                  final largeText =
                      MediaQuery.textScalerOf(context).scale(14) > 18;
                  final wide = box.maxWidth >= 900 && !largeText;
                  final inlineSummary = box.maxHeight < 600 || largeText;
                  Widget summary() => PrimeCartSummary(
                    subtotal: _brl(app.cartSubtotal),
                    working: working,
                    storeKnown: app.storeStatusKnown,
                    storeOpen: app.storeOpen,
                    storeMessage: app.storeMessage,
                    onContinue: _startCheckout,
                  );
                  Widget contents({
                    bool showSummary = false,
                  }) => CustomScrollView(
                    physics: const BouncingScrollPhysics(),
                    slivers: [
                      if (entries.isNotEmpty)
                        SliverToBoxAdapter(
                          child: _CartHeader(count: app.cartCount),
                        )
                      else
                        const SliverToBoxAdapter(
                          child: Padding(
                            padding: EdgeInsets.fromLTRB(4, 22, 4, 12),
                            child: PrimeText(
                              'Seu carrinho',
                              style: TextStyle(
                                fontSize: 30,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ocean900,
                              ),
                            ),
                          ),
                        ),
                      if (entries.isEmpty)
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 24),
                            child: PrimeCartEmpty(
                              onExplore: AppNav.instance.home,
                            ),
                          ),
                        )
                      else ...[
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.only(bottom: 6),
                            child: Wrap(
                              alignment: WrapAlignment.spaceBetween,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              spacing: 12,
                              runSpacing: 4,
                              children: [
                                const PrimeText(
                                  'Sua seleção',
                                  style: TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.ocean900,
                                  ),
                                ),
                                TextButton.icon(
                                  onPressed: working ? null : _clearCart,
                                  icon: const Icon(AppIcons.trash, size: 15),
                                  label: const PrimeText(
                                    'Limpar carrinho',
                                    style: TextStyle(fontSize: 12),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        DecoratedSliver(
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: AppColors.stroke),
                          ),
                          sliver: SliverPadding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 5,
                            ),
                            sliver: SliverList(
                              delegate: SliverChildBuilderDelegate(
                                (context, index) => Column(
                                  key: ValueKey(entries[index].key),
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: [
                                    _CartItem(
                                      id: entries[index].key,
                                      qty: entries[index].value,
                                    ),
                                    if (index < entries.length - 1)
                                      const Divider(
                                        height: 1,
                                        thickness: 1,
                                        color: AppColors.stroke,
                                      ),
                                  ],
                                ),
                                childCount: entries.length,
                              ),
                            ),
                          ),
                        ),
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.only(top: 10),
                            child: Center(
                              child: TextButton.icon(
                                onPressed: working
                                    ? null
                                    : AppNav.instance.home,
                                icon: const Icon(
                                  Icons.add_circle_outline_rounded,
                                  size: 20,
                                ),
                                label: const PrimeText(
                                  'Continuar comprando',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 14,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                        if (showSummary)
                          SliverToBoxAdapter(
                            child: Padding(
                              padding: const EdgeInsets.only(
                                top: 8,
                                bottom: 20,
                              ),
                              child: summary(),
                            ),
                          ),
                        const SliverToBoxAdapter(child: SizedBox(height: 12)),
                      ],
                    ],
                  );
                  if (entries.isEmpty) return contents();
                  if (wide) {
                    return Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: contents()),
                        const SizedBox(width: 24),
                        SizedBox(
                          width: 330,
                          child: SingleChildScrollView(
                            padding: const EdgeInsets.only(top: 22, bottom: 20),
                            child: summary(),
                          ),
                        ),
                      ],
                    );
                  }
                  if (inlineSummary) return contents(showSummary: true);
                  return Column(
                    children: [
                      Expanded(child: contents()),
                      Padding(
                        padding: const EdgeInsets.only(top: 8, bottom: 10),
                        child: summary(),
                      ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      );
    },
  );
}

String _brl(double value) =>
    'R\$ ${value.toStringAsFixed(2).replaceAll('.', ',')}';

class _CartHeader extends StatelessWidget {
  const _CartHeader({required this.count});
  final int count;

  @override
  Widget build(BuildContext context) {
    const mint = Color(0xFF83F6D9);
    const soft = Color(0xFFCAE5E5);
    const labels = ['Carrinho', 'Entrega', 'Pagamento'];
    const icons = [AppIcons.cart, AppIcons.mapPin, AppIcons.lock];
    return Container(
      margin: const EdgeInsets.only(top: 14, bottom: 12),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF105461), Color(0xFF062E39)],
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x20002E39),
            blurRadius: 14,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Stack(
        children: [
          const Positioned(
            right: -24,
            top: -45,
            child: ExcludeSemantics(
              child: CustomPaint(size: Size(170, 165), painter: _CartCoast()),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 21, 12, 16),
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.only(left: 8, right: 4),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const PrimeText(
                              'Seu carrinho',
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: 27,
                                letterSpacing: -.85,
                                height: 1.15,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 6),
                            PrimeText(
                              '$count ${count == 1 ? 'item escolhido' : 'itens escolhidos'} por você.',
                              style: const TextStyle(
                                color: soft,
                                fontSize: 13,
                                height: 1.35,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 68),
                    ],
                  ),
                ),
                const SizedBox(height: 22),
                Stack(
                  children: [
                    const Positioned(
                      left: 0,
                      right: 0,
                      top: 15,
                      child: FractionallySizedBox(
                        widthFactor: 2 / 3,
                        child: ColoredBox(
                          color: Color(0x506DC9C7),
                          child: SizedBox(height: 1.5),
                        ),
                      ),
                    ),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (int i = 0; i < 3; i++)
                          Expanded(
                            child: Semantics(
                              selected: i == 0,
                              child: Column(
                                children: [
                                  Container(
                                    width: 32,
                                    height: 32,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: i == 0
                                          ? mint
                                          : const Color(0xFF184C55),
                                      border: Border.all(
                                        color: i == 0
                                            ? mint
                                            : const Color(0xFF427079),
                                      ),
                                    ),
                                    child: Icon(
                                      icons[i],
                                      size: 17,
                                      color: i == 0 ? AppColors.ocean900 : soft,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  PrimeText(
                                    labels[i],
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      fontWeight: i == 0
                                          ? FontWeight.w800
                                          : FontWeight.w600,
                                      fontSize: 12,
                                      color: i == 0 ? mint : soft,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CartCoast extends CustomPainter {
  const _CartCoast();
  @override
  void paint(Canvas c, Size size) {
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    for (int i = 0; i < 5; i++) {
      c.drawCircle(
        const Offset(136, 43),
        50 + i * 13,
        stroke
          ..color = const Color(0x204EF5D7)
          ..strokeWidth = 1,
      );
    }
    c.drawCircle(
      const Offset(110, 75),
      23,
      Paint()..color = const Color(0xFFFFCA70),
    );
    c.translate(65, 79);
    c.rotate(-.16);
    c.drawPath(
      Path()
        ..moveTo(12, 5)
        ..cubicTo(12, -17, 35, -17, 35, 5),
      stroke
        ..color = Colors.white
        ..strokeWidth = 4,
    );
    c.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(0, 0, 47, 42),
        const Radius.circular(9),
      ),
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xffa4ffe3), Color(0xff24bcae)],
        ).createShader(const Rect.fromLTWH(0, 0, 47, 42)),
    );
    for (final y in [21.0, 28.0]) {
      c.drawPath(
        Path()
          ..moveTo(12, y)
          ..cubicTo(20, y - 7, 26, y + 7, 35, y),
        stroke
          ..color = AppColors.ocean900
          ..strokeWidth = 3,
      );
    }
  }

  @override
  bool shouldRepaint(_CartCoast oldDelegate) => false;
}

class _CartItem extends StatelessWidget {
  const _CartItem({required this.id, required this.qty});
  final String id;
  final int qty;

  @override
  Widget build(BuildContext context) {
    final app = AppState.instance;
    final product = app.product(id);
    if (product == null) return const SizedBox.shrink();
    final price = double.tryParse('${product['price']}') ?? 0;
    final image = '${product['imageUrl'] ?? ''}';
    final name = '${product['name'] ?? 'Produto'}';
    final stock = app.stockLimit(id);
    final canIncrease = app.canIncreaseQuantity(id);
    final stockExceeded = qty > stock;

    final thumbnail = ExcludeSemantics(
      child: Container(
        width: MediaQuery.sizeOf(context).width < 360 ? 66 : 90,
        height: 100,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: AppColors.surfaceSoft,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.stroke),
        ),
        child: image.isEmpty
            ? const Icon(AppIcons.package, size: 25, color: AppColors.ocean700)
            : Image.network(
                image,
                fit: BoxFit.cover,
                filterQuality: FilterQuality.medium,
                errorBuilder: (_, _, _) => const Icon(
                  AppIcons.package,
                  size: 25,
                  color: AppColors.ocean700,
                ),
              ),
      ),
    );

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              thumbnail,
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        Expanded(
                          child: PrimeText(
                            name,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 16,
                              height: 1.3,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ocean900,
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: translateLabel('Remover $name'),
                          onPressed: () => app.removeProduct(id),
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints(
                            minWidth: 44,
                            minHeight: 44,
                          ),
                          icon: const Icon(
                            AppIcons.close,
                            size: 17,
                            color: AppColors.muted,
                          ),
                        ),
                      ],
                    ),
                    if (qty > 1)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 5),
                        child: PrimeText(
                          '${_brl(price)} cada',
                          style: const TextStyle(
                            fontSize: 11,
                            height: 1.3,
                            color: AppColors.muted,
                          ),
                        ),
                      ),
                    LayoutBuilder(
                      builder: (context, box) {
                        const amountStyle = TextStyle(
                          fontSize: 18,
                          height: 1.25,
                          letterSpacing: -.3,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ocean900,
                        );
                        const quantityStyle = TextStyle(
                          fontSize: 13,
                          height: 1.2,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ocean900,
                        );
                        final scaler = MediaQuery.textScalerOf(context);
                        double textWidth(String text, TextStyle style) {
                          final painter = TextPainter(
                            text: TextSpan(
                              text: text,
                              style: DefaultTextStyle.of(context).style
                                  .merge(style),
                            ),
                            textDirection: Directionality.of(context),
                            textScaler: scaler,
                            maxLines: 1,
                          )..layout();
                          final width = painter.width;
                          painter.dispose();
                          return width;
                        }

                        // Keep the complete quantity and 44px tap targets at normal sizes.
                        final countWidth =
                            textWidth('$qty', quantityStyle) + 12;
                        final desiredWidth =
                            90.0 + (countWidth < 24.0 ? 24.0 : countWidth);
                        final selectorWidth = desiredWidth > box.maxWidth
                            ? box.maxWidth
                            : desiredWidth;
                        final controls = Container(
                          width: selectorWidth,
                          decoration: BoxDecoration(
                            color: AppColors.ocean50,
                            borderRadius: BorderRadius.circular(13),
                            border: Border.all(color: AppColors.stroke),
                          ),
                          child: Row(
                            children: [
                              _QuantityButton(
                                icon: AppIcons.minus,
                                label: 'Diminuir quantidade de $name',
                                onTap: () => app.changeQty(id, -1),
                              ),
                              Expanded(
                                child: PrimeText(
                                  '$qty',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  textAlign: TextAlign.center,
                                  style: quantityStyle,
                                ),
                              ),
                              _QuantityButton(
                                icon: AppIcons.plus,
                                label: canIncrease
                                    ? 'Aumentar quantidade de $name'
                                    : 'Limite de estoque atingido',
                                onTap: canIncrease
                                    ? () => app.changeQty(id, 1)
                                    : null,
                              ),
                            ],
                          ),
                        );
                        final amount = PrimeText(
                          _brl(price * qty),
                          style: amountStyle,
                        );
                        final fits =
                            textWidth(_brl(price * qty), amountStyle) +
                                selectorWidth +
                                8 <=
                            box.maxWidth;
                        if (fits) {
                          return Row(
                            children: [
                              Expanded(child: amount),
                              const SizedBox(width: 8),
                              controls,
                            ],
                          );
                        }
                        // Larger text and narrow screens reflow without hiding the price.
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            amount,
                            const SizedBox(height: 6),
                            Align(
                              alignment: Alignment.centerRight,
                              child: controls,
                            ),
                          ],
                        );
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (qty >= stock)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Icon(
                      stockExceeded
                          ? Icons.info_outline_rounded
                          : Icons.check_circle_outline_rounded,
                      size: 14,
                      color: stockExceeded
                          ? AppColors.danger
                          : AppColors.ocean700,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: PrimeText(
                      stockExceeded
                          ? 'Estoque atualizado: $stock disponíveis. Reduza a quantidade.'
                          : 'Você adicionou todas as $stock unidades disponíveis.',
                      style: TextStyle(
                        fontSize: 11,
                        height: 1.4,
                        color: stockExceeded
                            ? AppColors.danger
                            : AppColors.muted,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _QuantityButton extends StatelessWidget {
  const _QuantityButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: translateLabel(label),
    onPressed: onTap,
    padding: EdgeInsets.zero,
    constraints: const BoxConstraints(
      minWidth: 44,
      maxWidth: 44,
      minHeight: 44,
      maxHeight: 44,
    ),
    style: IconButton.styleFrom(
      backgroundColor: icon == AppIcons.plus
          ? AppColors.ocean700
          : Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    icon: Icon(
      icon,
      size: 18,
      color: onTap == null
          ? AppColors.subtle
          : icon == AppIcons.plus
          ? Colors.white
          : AppColors.ocean700,
    ),
  );
}

Future<void> _checkout(BuildContext context) async {
  final s = AppState.instance;

  if (!s.loggedIn || !s.isCustomer) {
    AppNav.instance.go(3);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: PrimeText(
          'Entre ou crie sua conta de cliente para continuar.',
        ),
      ),
    );
    return;
  }

  final result = await Navigator.of(context).push<Map<String, dynamic>>(
    MaterialPageRoute(builder: (_) => const CheckoutFlowPage()),
  );
  if (!context.mounted || result == null) return;
  final action = result['result'];
  if (action == 'track') {
    s.clearCart();
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) =>
            OrderTrackingPage(orderId: result['orderId'].toString()),
      ),
    );
  } else if (action == 'shop') {
    s.clearCart();
    AppNav.instance.home();
  } else if (action == 'home') {
    AppNav.instance.home();
  }
}

class _ClearCartDialog extends StatelessWidget {
  const _ClearCartDialog({required this.count, required this.subtotal});
  final int count;
  final String subtotal;

  @override
  Widget build(BuildContext context) {
    final single = count == 1;
    final detail = switch (AppLanguage.instance.locale.languageCode) {
      'en' =>
        single
            ? 'This item will be removed from your cart.'
            : 'All $count items will be removed from your cart.',
      'es' =>
        single
            ? 'Se eliminará este artículo del carrito.'
            : 'Se eliminarán los $count artículos del carrito.',
      _ =>
        single
            ? 'O único item do seu carrinho será removido.'
            : 'Os $count itens do seu carrinho serão removidos.',
    };
    return Dialog(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30)),
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 400),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: 132,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    const Positioned.fill(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFF105461), Color(0xFF062E39)],
                          ),
                        ),
                      ),
                    ),
                    Positioned.fill(
                      child: ExcludeSemantics(
                        child: TweenAnimationBuilder<double>(
                          duration: Duration(
                            milliseconds:
                                MediaQuery.disableAnimationsOf(context)
                                ? 0
                                : 380,
                          ),
                          tween: Tween(begin: .8, end: 1),
                          curve: Curves.easeOutBack,
                          builder: (_, scale, child) =>
                              Transform.scale(scale: scale, child: child),
                          child: const CustomPaint(painter: _ClearCartArt()),
                        ),
                      ),
                    ),
                    Positioned(
                      right: 6,
                      top: 6,
                      child: IconButton(
                        tooltip: MaterialLocalizations.of(context)
                            .closeButtonTooltip,
                        onPressed: () => Navigator.pop(context, false),
                        icon: const Icon(
                          Icons.close_rounded,
                          size: 19,
                          color: Colors.white,
                        ),
                        style: IconButton.styleFrom(
                          backgroundColor: const Color(0x24FFFFFF),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 22, 20, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const PrimeText(
                      'Limpar seu carrinho?',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 23,
                        letterSpacing: -.6,
                        height: 1.2,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      detail,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 14,
                        height: 1.45,
                        color: AppColors.muted,
                      ),
                    ),
                    const SizedBox(height: 18),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 14,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.ocean50,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 10,
                        runSpacing: 4,
                        children: [
                          const PrimeText(
                            'Subtotal',
                            style: TextStyle(
                              fontSize: 14,
                              color: AppColors.inkSoft,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          Text(
                            subtotal,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: AppColors.ocean900,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: () => Navigator.pop(context, false),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.ocean700,
                        foregroundColor: Colors.white,
                        minimumSize: const Size(0, 54),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      child: const PrimeText(
                        'Manter produtos',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 15,
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    TextButton.icon(
                      onPressed: () => Navigator.pop(context, true),
                      style: TextButton.styleFrom(
                        foregroundColor: const Color(0xFFAD342E),
                        minimumSize: const Size(0, 48),
                      ),
                      icon: const Icon(AppIcons.trash, size: 18),
                      label: const PrimeText(
                        'Limpar carrinho',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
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

class _ClearCartArt extends CustomPainter {
  const _ClearCartArt();
  @override
  void paint(Canvas c, Size size) {
    c.save();
    c.translate(size.width / 2, 66);
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    for (final radius in [54.0, 75.0, 100.0, 128.0]) {
      c.drawCircle(
        Offset.zero,
        radius,
        pen
          ..color = const Color(0x225CE4CF)
          ..strokeWidth = 1,
      );
    }
    c.drawOval(
      const Rect.fromLTWH(-48, 39, 96, 9),
      Paint()..color = const Color(0x4404222D),
    );
    c.drawPath(
      Path()
        ..moveTo(-48, -31)
        ..lineTo(-36, -31)
        ..lineTo(-23, 18)
        ..quadraticBezierTo(-22, 24, -15, 24)
        ..lineTo(24, 24),
      pen
        ..strokeWidth = 5
        ..color = Colors.white,
    );
    final basket = Path()
      ..moveTo(-34, -22)
      ..lineTo(37, -22)
      ..lineTo(30, 8)
      ..quadraticBezierTo(29, 14, 21, 14)
      ..lineTo(-25, 14)
      ..close();
    c.drawPath(
      basket,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFFACFFE1), Color(0xFF20C1B1)],
        ).createShader(basket.getBounds()),
    );
    for (final x in [-15.0, 20.0]) {
      c.drawCircle(Offset(x, 34), 6, Paint()..color = Colors.white);
    }
    c.drawCircle(
      const Offset(30, -25),
      21,
      Paint()..color = const Color(0xFF0A414B),
    );
    c.drawCircle(
      const Offset(30, -25),
      17,
      Paint()..color = const Color(0xFFFF937B),
    );
    c.drawLine(
      const Offset(23, -25),
      const Offset(37, -25),
      pen..strokeWidth = 4,
    );
    for (final p in [
      const Offset(-65, 6),
      const Offset(60, 16),
      const Offset(-14, -39),
    ]) {
      c.drawCircle(p, 2.6, Paint()..color = const Color(0xFFFFCD77));
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_ClearCartArt oldDelegate) => false;
}
