import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../localization/prime_localization.dart';

/// A coastal illustration drawn in place so it stays sharp on wide sheets.
class PrimeLoginIntro extends StatelessWidget {
  const PrimeLoginIntro({super.key, required this.onClose});
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.viewInsetsOf(context).bottom > 0;
    final large = MediaQuery.textScalerOf(context).scale(16) > 21;
    return ClipRRect(
      borderRadius: BorderRadius.circular(22),
      child: ColoredBox(
        color: const Color(0xff003740),
        child: Stack(
          children: [
            if (!compact)
              Positioned.fill(
                child: RepaintBoundary(
                  child: TweenAnimationBuilder<double>(
                    tween: Tween(
                      begin: MediaQuery.disableAnimationsOf(context) ? 1 : 0,
                      end: 1,
                    ),
                    duration: const Duration(milliseconds: 850),
                    curve: Curves.easeOutCubic,
                    builder: (_, progress, _) =>
                        CustomPaint(painter: _Coast(progress, large)),
                  ),
                ),
              ),
            Padding(
              padding: EdgeInsets.fromLTRB(
                18,
                compact ? 4 : 8,
                7,
                compact ? 4 : 22,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.workspace_premium_rounded,
                        color: Color(0xffffce65),
                        size: 21,
                      ),
                      const SizedBox(width: 7),
                      const Expanded(
                        child: Text(
                          'PORTO PRIME',
                          style: TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w800,
                            fontSize: 12,
                            letterSpacing: 1.6,
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: translateLabel('Fechar entrada'),
                        onPressed: onClose,
                        icon: const DecoratedBox(
                          decoration: BoxDecoration(
                            color: Color(0x50012932),
                            shape: BoxShape.circle,
                          ),
                          child: Padding(
                            padding: EdgeInsets.all(6),
                            child: Icon(
                              Icons.close_rounded,
                              size: 19,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (!compact) ...[
                    const SizedBox(height: 12),
                    Semantics(
                      header: true,
                      child: const PrimeText(
                        'Bom te ver\nde novo!',
                        style: TextStyle(
                          fontSize: 29,
                          height: 1.08,
                          letterSpacing: -1.1,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Coast extends CustomPainter {
  const _Coast(this.progress, this.muted);
  final double progress;
  final bool muted;
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final brush = Paint();
    canvas.drawRect(
      rect,
      brush
        ..shader = const LinearGradient(
          colors: [Color(0xff00353e), Color(0xff00636a), Color(0xff0ab1aa)],
          stops: [0, .53, 1],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ).createShader(rect),
    );
    final scale = math.min(size.width / 330, size.height / 153);
    canvas.save();
    canvas.translate(size.width - 167 * scale, size.height - 153 * scale);
    canvas.scale(scale);
    brush.shader = null;
    void fill(Path path, int color) {
      canvas.drawPath(
        path,
        brush
          ..color = Color(color)
          ..style = PaintingStyle.fill,
      );
    }

    void box(double x, double y, double w, double h, int color) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(x, y, w, h),
          const Radius.circular(1),
        ),
        brush
          ..style = PaintingStyle.fill
          ..color = Color(color),
      );
    }

    void line(Path p, int color, double width) {
      canvas.drawPath(
        p,
        brush
          ..style = PaintingStyle.stroke
          ..color = Color(color)
          ..strokeWidth = width
          ..strokeCap = StrokeCap.round,
      );
    }

    final sun = Offset(77, 97 + 15 * (1 - progress));
    for (final r in [58.0, 44.0]) {
      canvas.drawCircle(sun, r, brush..color = const Color(0x13ffdf80));
    }
    canvas.drawCircle(
      sun,
      31,
      brush
        ..shader = LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: const [Color(0xffffea9e), Color(0xffffa23d)],
        ).createShader(Rect.fromCircle(center: sun, radius: 31)),
    );
    brush.shader = null;
    for (final bird in [
      const Offset(49, 57),
      const Offset(64, 47),
      const Offset(38, 71),
    ]) {
      final x = bird.dx + 6 * (1 - progress), y = bird.dy;
      line(
        Path()
          ..moveTo(x - 4, y - 1)
          ..quadraticBezierTo(x - 1, y - 1, x, y + 2)
          ..quadraticBezierTo(x + 1, y - 2, x + 5, y - 3),
        0xffc2f3e5,
        1.35,
      );
    }
    fill(
      Path()
        ..moveTo(-8, 116)
        ..quadraticBezierTo(14, 86, 53, 101)
        ..lineTo(81, 110)
        ..lineTo(167, 107)
        ..lineTo(167, 154)
        ..lineTo(-8, 154),
      0xff087a79,
    );
    box(-10, 106, 190, 50, 0xff00a19b);
    for (var i = 0; i < 9; i++) {
      final y = 108 + i * 3.4;
      final x = 72 + math.sin(i * 2.6 + progress) * 6;
      box(x - 13 + i, y, 31 - i * 2.0, 1.45, 0xaaffdd80);
    }
    fill(
      Path()
        ..moveTo(-5, 125)
        ..cubicTo(18, 114, 49, 116, 86, 135)
        ..lineTo(167, 125)
        ..lineTo(167, 154)
        ..lineTo(-5, 154),
      0xff007775,
    );
    fill(
      Path()
        ..moveTo(41, 153)
        ..cubicTo(81, 143, 88, 116, 110, 115)
        ..lineTo(167, 108)
        ..lineTo(167, 154),
      0xff004651,
    );
    fill(
      Path()
        ..moveTo(80, 153)
        ..quadraticBezierTo(123, 117, 167, 125)
        ..lineTo(167, 154),
      0xff003340,
    );
    // Lighthouse, lantern and a warm fan of light.
    canvas.save();
    canvas.translate(113, 0);
    fill(
      Path()
        ..moveTo(0, 58)
        ..lineTo(-85, 32)
        ..lineTo(-85, 63)
        ..lineTo(0, 62),
      0x26ffeda2,
    );
    fill(
      Path()
        ..moveTo(-7, 67)
        ..lineTo(7, 67)
        ..lineTo(13, 117)
        ..lineTo(-13, 117)
        ..close(),
      0xfffff3d6,
    );
    for (final y in [77.0, 97.0]) {
      final w = 7 + (y - 67) * .12;
      fill(
        Path()
          ..moveTo(-w, y)
          ..lineTo(w, y)
          ..lineTo(w + 1, y + 9)
          ..lineTo(-w - 1, y + 9)
          ..close(),
        0xffed7549,
      );
    }
    fill(
      Path()
        ..moveTo(2, 68)
        ..lineTo(7, 68)
        ..lineTo(13, 117)
        ..lineTo(4, 117)
        ..close(),
      0x41004b51,
    );
    box(-11, 64, 22, 4, 0xff003843);
    box(-7, 54, 14, 10, 0xff003843);
    box(-4.5, 55, 9, 8, 0xffffcd60);
    box(-1, 49, 2, 15, 0xff003843);
    fill(
      Path()
        ..moveTo(-10, 54)
        ..lineTo(0, 45)
        ..lineTo(10, 54)
        ..close(),
      0xff003843,
    );
    box(-1, 41, 2, 8, 0xff003843);
    box(-2, 89, 4, 6, 0xff003843);
    box(-3, 108, 6, 9, 0xff003843);
    canvas.restore();
    fill(
      Path()
        ..moveTo(68, 154)
        ..quadraticBezierTo(115, 112, 167, 110)
        ..lineTo(167, 154),
      0xff002e37,
    );
    canvas.restore();
    canvas.drawRect(
      rect,
      Paint()
        ..shader = LinearGradient(
          colors: [
            const Color(0xff003740),
            const Color(0xd9003740),
            Color(muted ? 0xa8003740 : 0x00003740),
          ],
          stops: const [0, .38, .69],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_Coast old) =>
      old.progress != progress || old.muted != muted;
}
