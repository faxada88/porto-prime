import 'package:flutter/material.dart';

import '../../../../core/localization/prime_localization.dart';
import '../../../../core/theme/app_theme.dart';

class EmptyOrders extends StatelessWidget {
  const EmptyOrders({
    super.key,
    required this.onExplore,
    this.hasHistory = false,
  });
  final bool hasHistory;
  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) {
    final lang = AppLanguage.instance.locale.languageCode;
    final message = hasHistory
        ? switch (lang) {
            'en' => 'View past orders in History.',
            'es' => 'Consulta tus pedidos anteriores en el historial.',
            _ => 'Seus pedidos anteriores estão no Histórico.',
          }
        : switch (lang) {
            'en' => 'After your first purchase, you can track your delivery and view past orders here.',
            'es' => 'Después de tu primera compra, podrás seguir tu entrega y consultar tus pedidos aquí.',
            _ => 'Depois da primeira compra, você poderá acompanhar a entrega e consultar seu histórico aqui.',
          };
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(26, 24, 26, 56),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const AspectRatio(
                aspectRatio: 320 / 236,
                child: CustomPaint(painter: _PortoBag()),
              ),
              const SizedBox(height: 26),
              PrimeText(
                hasHistory
                    ? 'Nenhum pedido em andamento'
                    : 'Nenhum pedido ainda',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 26,
                  height: 1.16,
                  letterSpacing: -.9,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                message,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 15,
                  height: 1.55,
                  color: AppColors.muted,
                ),
              ),
              const SizedBox(height: 30),
              FilledButton(
                onPressed: onExplore,
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.ocean700,
                  foregroundColor: Colors.white,
                  minimumSize: const Size(double.infinity, 56),
                  padding: const EdgeInsets.symmetric(
                    vertical: 16,
                    horizontal: 20,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                  ),
                ),
                child: const Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Flexible(
                      child: PrimeText(
                        'Explorar produtos',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    SizedBox(width: 14),
                    Icon(Icons.arrow_forward_rounded, size: 21),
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

class _PortoBag extends CustomPainter {
  const _PortoBag();
  @override
  void paint(Canvas c, Size size) {
    c.save();
    c.scale(size.width / 320, size.height / 236);
    Paint fill(int color) => Paint()..color = Color(color);
    Paint line(int color, double w) => fill(color)
      ..style = PaintingStyle.stroke
      ..strokeWidth = w
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    void dot(double x, double y, double r, int color) =>
        c.drawCircle(Offset(x, y), r, fill(color));
    void pill(double x, double y, double w, double h, int color) => c.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(x, y, w, h),
        const Radius.circular(20),
      ),
      fill(color),
    );
    const teal = 0xff005563, gold = 0xffffb847;
    final sky = Path()..addOval(const Rect.fromLTWH(56, 11, 208, 208));
    c.save();
    c.clipPath(sky);
    c.drawPaint(
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xffd6f3ed), Color(0xfffff2cd)],
        ).createShader(const Rect.fromLTWH(56, 11, 208, 150)),
    );
    dot(202, 78, 36, 0xffffce68);
    pill(63, 71, 62, 8, 0xddffffff);
    pill(83, 60, 22, 17, 0xddffffff);
    pill(216, 94, 58, 6, 0xffffffff);
    c.drawPath(
      Path()
        ..moveTo(46, 137)
        ..quadraticBezierTo(98, 82, 165, 138)
        ..quadraticBezierTo(216, 131, 270, 106)
        ..lineTo(270, 160)
        ..lineTo(46, 160)
        ..close(),
      fill(0xff87cfc1),
    );
    c.drawRect(const Rect.fromLTWH(40, 142, 240, 84), fill(0xffbce9e2));
    for (final x in [65.0, 212.0]) {
      pill(x, 152, 40, 3, 0xffffffff);
      pill(x + 12, 163, 26, 3, 0xffe9fffa);
    }
    c.restore();
    c.drawOval(const Rect.fromLTWH(66, 201, 192, 19), fill(0x22005563));
    final route = Path()
      ..moveTo(65, 180)
      ..cubicTo(-31, 144, 80, 54, 133, 101)
      ..cubicTo(190, 147, 303, 183, 264, 91);
    for (final path in route.computeMetrics()) {
      for (double i = 0; i < path.length; i += 10) {
        c.drawPath(path.extractPath(i, i + 4), line(0xff429e92, 2.3));
      }
    }
    dot(65, 180, 8, 0xffffffff);
    dot(65, 180, 5, teal);
    c.drawPath(
      Path()
        ..moveTo(262, 95)
        ..cubicTo(251, 83, 242, 73, 242, 63)
        ..arcToPoint(const Offset(282, 63), radius: const Radius.circular(20))
        ..cubicTo(282, 74, 272, 84, 262, 95)
        ..close(),
      fill(teal),
    );
    dot(262, 63, 8, 0xffffffff);
    // Folded sides, raised receipt and a curved rope handle.
    c.drawPath(
      Path()
        ..moveTo(103, 107)
        ..lineTo(201, 94)
        ..lineTo(222, 108)
        ..lineTo(231, 197)
        ..lineTo(209, 211)
        ..close(),
      fill(0xff004656),
    );
    c.save();
    c.translate(151, 61);
    c.rotate(.16);
    final paper = Path()
      ..moveTo(0, 67)
      ..lineTo(0, 0);
    for (double x = 0; x < 64; x += 8) {
      paper.lineTo(x + 4, 4);
      paper.lineTo(x + 8, 0);
    }
    paper
      ..lineTo(64, 67)
      ..close();
    c.drawPath(paper, fill(0xffffffff));
    pill(10, 14, 29, 5, teal);
    pill(10, 25, 44, 3, 0xffbddad7);
    pill(10, 33, 35, 3, 0xffbddad7);
    c.restore();
    final bag = Path()
      ..moveTo(99, 112)
      ..quadraticBezierTo(99, 104, 107, 104)
      ..lineTo(195, 104)
      ..quadraticBezierTo(203, 104, 203, 112)
      ..lineTo(211, 201)
      ..quadraticBezierTo(212, 211, 201, 211)
      ..lineTo(97, 211)
      ..quadraticBezierTo(87, 211, 88, 201)
      ..close();
    c.drawPath(
      bag,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xff16aa99), Color(0xff006575), Color(0xff005563)],
        ).createShader(const Rect.fromLTWH(90, 104, 120, 107)),
    );
    for (final x in [124.0, 176.0]) {
      dot(x, 123, 6, teal);
    }
    c.drawPath(
      Path()
        ..moveTo(124, 123)
        ..cubicTo(124, 161, 176, 161, 176, 123),
      line(0xffffe3a3, 6),
    );
    for (double y in [176.0, 186.0]) {
      c.drawPath(
        Path()
          ..moveTo(128, y)
          ..cubicTo(144, y - 12, 156, y + 12, 172, y),
        line(0xffffffff, 4),
      );
    }
    for (final p in [
      const Offset(65, 44),
      const Offset(273, 160),
      const Offset(228, 26),
    ]) {
      c.save();
      c.translate(p.dx, p.dy);
      c.drawPath(
        Path()
          ..moveTo(0, -10)
          ..quadraticBezierTo(1, 0, 9, 0)
          ..quadraticBezierTo(1, 1, 0, 10)
          ..quadraticBezierTo(-1, 1, -9, 0)
          ..quadraticBezierTo(-1, -1, 0, -10),
        fill(gold),
      );
      c.restore();
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_PortoBag oldDelegate) => false;
}
