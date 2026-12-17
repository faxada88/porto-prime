import 'package:flutter/material.dart';

import '../../../../core/localization/prime_localization.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/app_icons.dart';

class DeliveryHeader extends StatelessWidget {
  const DeliveryHeader({super.key});
  @override
  Widget build(BuildContext context) {
    const mint = Color(0xff82f4da);
    const muted = Color(0xffcce7e6);
    const labels = ['Carrinho', 'Entrega', 'Pagamento'];
    const icons = [AppIcons.check, AppIcons.mapPin, AppIcons.lock];
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xff105461), Color(0xff062e39)],
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x20002e39),
            blurRadius: 14,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 16),
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.only(left: 8),
              child: Row(
                children: [
                  const Expanded(
                    child: PrimeText(
                      'Qual é o seu destino?',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 25,
                        letterSpacing: -.7,
                        height: 1.13,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  ExcludeSemantics(
                    child: TweenAnimationBuilder<double>(
                      duration: Duration(
                        milliseconds: MediaQuery.disableAnimationsOf(context)
                            ? 0
                            : 650,
                      ),
                      tween: Tween(begin: 0, end: 1),
                      curve: Curves.easeOutCubic,
                      builder: (_, t, child) => CustomPaint(
                        size: Size(
                          MediaQuery.sizeOf(context).width < 340 ? 74 : 110,
                          90,
                        ),
                        painter: _RouteArt(t),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Stack(
              children: [
                const Positioned(
                  left: 0,
                  right: 0,
                  top: 16,
                  child: FractionallySizedBox(
                    widthFactor: 2 / 3,
                    child: Row(
                      children: [
                        Expanded(
                          child: ColoredBox(
                            color: mint,
                            child: SizedBox(height: 2),
                          ),
                        ),
                        Expanded(
                          child: ColoredBox(
                            color: Color(0xff41747b),
                            child: SizedBox(height: 2),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (int i = 0; i < 3; i++)
                      Expanded(
                        child: Semantics(
                          selected: i == 1,
                          child: Column(
                            children: [
                              Container(
                                width: 34,
                                height: 34,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: i == 1
                                      ? mint
                                      : const Color(0xff154852),
                                  border: Border.all(
                                    color: i == 2
                                        ? const Color(0xff50747e)
                                        : mint,
                                  ),
                                ),
                                child: Icon(
                                  icons[i],
                                  size: 17,
                                  color: i == 1
                                      ? AppColors.ocean900
                                      : i == 0
                                      ? mint
                                      : muted,
                                ),
                              ),
                              const SizedBox(height: 6),
                              PrimeText(
                                labels[i],
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontWeight: i == 1
                                      ? FontWeight.w800
                                      : FontWeight.w600,
                                  fontSize: 12,
                                  color: i == 1 ? mint : muted,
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
    );
  }
}

class _RouteArt extends CustomPainter {
  const _RouteArt(this.progress);
  final double progress;
  @override
  void paint(Canvas c, Size size) {
    c.save();
    c.translate(0, (size.height - size.width * .8) / 2);
    c.scale(size.width / 110);
    Paint color(int value) => Paint()..color = Color(value);
    c.drawCircle(const Offset(77, 33), 28, color(0x223de5cf));
    c.drawCircle(const Offset(77, 33), 35, color(0x123de5cf));
    final path = Path()
      ..moveTo(14, 62)
      ..cubicTo(4, 16, 63, 24, 43, 53)
      ..cubicTo(27, 79, 82, 84, 77, 51);
    final metric = path.computeMetrics().first;
    final stroke = color(0xff8bf5da)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round;
    for (double i = 0; i < progress * metric.length; i += 8) {
      c.drawPath(metric.extractPath(i, i + 3), stroke);
    }
    c.drawCircle(const Offset(14, 62), 8, color(0xff81f3d6));
    c.drawCircle(const Offset(14, 62), 4, color(0xff0c4751));
    c.translate(0, -7 * (1 - progress));
    c.drawPath(
      Path()
        ..moveTo(77, 56)
        ..cubicTo(67, 46, 57, 35, 57, 25)
        ..arcToPoint(const Offset(97, 25), radius: const Radius.circular(20))
        ..cubicTo(97, 35, 87, 46, 77, 56)
        ..close(),
      color(0xffffc763),
    );
    c.drawCircle(const Offset(77, 25), 9, color(0xff104452));
    c.drawCircle(const Offset(77, 25), 4, color(0xffffffff));
    c.restore();
  }

  @override
  bool shouldRepaint(_RouteArt oldDelegate) => oldDelegate.progress != progress;
}

class DeliveryEstimate extends StatelessWidget {
  const DeliveryEstimate({super.key, required this.quote, required this.fee});
  final Map<String, dynamic> quote;
  final String fee;
  @override
  Widget build(BuildContext context) {
    final km = double.tryParse(quote['distanceKm'].toString());
    final distance = km == null
        ? '—'
        : km.toStringAsFixed(2).replaceAll('.', ',');
    final minutes = quote['durationMinutes'] ?? '—';
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xffdcf5eb),
        borderRadius: BorderRadius.circular(21),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              const PrimeText(
                'Entrega Prime',
                style: TextStyle(
                  color: AppColors.ocean900,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                fee,
                style: const TextStyle(
                  color: AppColors.ocean900,
                  fontSize: 19,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 18,
            runSpacing: 8,
            children: [
              for (final item in [
                (Icons.schedule_rounded, '≈ $minutes min'),
                (AppIcons.route, '$distance km'),
              ])
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(item.$1, size: 17, color: AppColors.ocean700),
                    const SizedBox(width: 6),
                    Flexible(
                      child: Text(
                        item.$2,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.ocean700,
                          fontSize: 14,
                        ),
                      ),
                    ),
                  ],
                ),
            ],
          ),
          if (quote['locationAccuracy'] == 'STREET_ESTIMATE')
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: PrimeText(
                'Distância estimada pelo trecho da rua. Número ainda não mapeado.',
                style: TextStyle(fontSize: 12, color: AppColors.inkSoft),
              ),
            ),
        ],
      ),
    );
  }
}

class ReviewAmount extends StatelessWidget {
  const ReviewAmount(
    this.label,
    this.value, {
    super.key,
    this.strong = false,
    this.credit = false,
  });
  final String label, value;
  final bool strong, credit;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Wrap(
      alignment: WrapAlignment.spaceBetween,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 12,
      runSpacing: 4,
      children: [
        PrimeText(
          label,
          style: TextStyle(
            fontSize: strong ? 16 : 14,
            fontWeight: strong ? FontWeight.w800 : FontWeight.w500,
            color: credit
                ? AppColors.ocean700
                : strong
                ? AppColors.ink
                : AppColors.muted,
          ),
        ),
        PrimeText(
          value,
          style: TextStyle(
            fontSize: strong ? 24 : 14,
            letterSpacing: strong ? -.6 : 0,
            fontWeight: FontWeight.w800,
            color: credit ? AppColors.ocean700 : AppColors.ocean900,
          ),
        ),
      ],
    ),
  );
}
