import 'package:flutter/material.dart';

/// Decorative illustrations shared by the profile picker and the matching form.
class RegistrationArtwork extends StatelessWidget {
  const RegistrationArtwork(this.role, {super.key, this.size = 64});
  final String role;
  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SizedBox.square(
      dimension: size,
      child: CustomPaint(painter: _RegistrationArt(role)),
    ),
  );
}

class _RegistrationArt extends CustomPainter {
  const _RegistrationArt(this.role);
  final String role;
  static const ink = 0xff003942,
      gold = 0xffffbd42,
      white = 0xfffffdf6,
      mint = 0xff58dfc3;
  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 88, size.height / 88);
    final brush = Paint()
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    void fill(Path p, int c) => canvas.drawPath(
      p,
      brush
        ..style = PaintingStyle.fill
        ..color = Color(c),
    );
    void stroke(Path p, int c, double w) => canvas.drawPath(
      p,
      brush
        ..style = PaintingStyle.stroke
        ..strokeWidth = w
        ..color = Color(c),
    );
    void box(
      double x,
      double y,
      double width,
      double height,
      double r,
      int c,
    ) => canvas.drawRRect(
      RRect.fromRectAndRadius(
        Rect.fromLTWH(x, y, width, height),
        Radius.circular(r),
      ),
      brush
        ..style = PaintingStyle.fill
        ..color = Color(c),
    );
    void dot(double x, double y, double r, int c) => canvas.drawCircle(
      Offset(x, y),
      r,
      brush
        ..style = PaintingStyle.fill
        ..color = Color(c),
    );
    void sparkle(double x, double y, int c) {
      fill(
        Path()
          ..moveTo(x, y - 6)
          ..quadraticBezierTo(x + 1, y - 1, x + 5, y)
          ..quadraticBezierTo(x + 1, y + 1, x, y + 6)
          ..quadraticBezierTo(x - 1, y + 1, x - 5, y)
          ..quadraticBezierTo(x - 1, y - 1, x, y - 6),
        c,
      );
    }

    if (role == 'CPF') {
      canvas.save();
      canvas.translate(35, 36);
      canvas.rotate(-.16);
      box(-29, -18, 62, 45, 7, 0xff0b6568);
      box(-29, -22, 62, 45, 7, white);
      box(-29, -15, 62, 6, 0, 0xff8ae5ce);
      dot(-15, 2, 5, 0xff007a78);
      box(-23, 9, 16, 7, 4, 0xff007a78);
      box(-3, -1, 25, 3, 1.5, ink);
      box(-3, 6, 18, 3, 1.5, 0xff86b9b8);
      canvas.restore();
      stroke(
        Path()
          ..moveTo(63, 58)
          ..lineTo(76, 73),
        ink,
        10,
      );
      stroke(
        Path()
          ..moveTo(65, 60)
          ..lineTo(76, 73),
        gold,
        7,
      );
      dot(55, 50, 18, ink);
      dot(55, 50, 15, gold);
      dot(55, 50, 11, 0xffa4efea);
      stroke(
        Path()
          ..moveTo(48, 51)
          ..quadraticBezierTo(48, 44, 55, 43),
        white,
        3,
      );
      sparkle(74, 14, gold);
      return;
    }
    box(13, 70, 62, 5, 3, 0x15003442);
    if (role == 'Cliente') {
      stroke(
        Path()
          ..moveTo(27, 34)
          ..cubicTo(27, 2, 58, 2, 58, 34),
        ink,
        4,
      );
      fill(
        Path()
          ..moveTo(17, 28)
          ..lineTo(68, 28)
          ..lineTo(74, 69)
          ..lineTo(21, 69)
          ..close(),
        ink,
      );
      fill(
        Path()
          ..moveTo(17, 28)
          ..lineTo(60, 28)
          ..lineTo(64, 68)
          ..lineTo(11, 68)
          ..close(),
        0xff00a394,
      );
      fill(
        Path()
          ..moveTo(17, 28)
          ..lineTo(60, 28)
          ..lineTo(61, 37)
          ..lineTo(16, 37)
          ..close(),
        0xff34c9b0,
      );
      stroke(
        Path()
          ..moveTo(25, 32)
          ..cubicTo(25, 7, 51, 7, 51, 32),
        ink,
        4,
      );
      stroke(
        Path()
          ..moveTo(27, 48)
          ..cubicTo(30, 59, 44, 59, 48, 48),
        white,
        3,
      );
      dot(59, 58, 13, gold);
      stroke(
        Path()
          ..moveTo(53, 58)
          ..lineTo(58, 63)
          ..lineTo(66, 53),
        ink,
        3,
      );
      sparkle(72, 20, 0xffffac28);
    } else if (role == 'Motoboy') {
      for (final x in [21.0, 66.0]) {
        dot(x, 60, 11, ink);
        dot(x, 60, 6, white);
        dot(x, 60, 3, 0xff829da0);
      }
      box(8, 24, 30, 20, 4, 0xff007b78);
      box(7, 23, 32, 6, 3, ink);
      box(18, 31, 10, 3, 1.5, white);
      stroke(
        Path()
          ..moveTo(54, 31)
          ..lineTo(58, 18)
          ..lineTo(51, 18),
        ink,
        3.5,
      );
      stroke(
        Path()
          ..moveTo(61, 44)
          ..lineTo(66, 59),
        ink,
        4,
      );
      fill(
        Path()
          ..moveTo(6, 56)
          ..quadraticBezierTo(10, 40, 28, 40)
          ..lineTo(37, 40)
          ..lineTo(41, 53)
          ..lineTo(48, 53)
          ..quadraticBezierTo(56, 42, 51, 29)
          ..lineTo(61, 27)
          ..lineTo(68, 46)
          ..quadraticBezierTo(55, 48, 51, 61)
          ..lineTo(33, 61)
          ..quadraticBezierTo(24, 46, 6, 56),
        0xffffa520,
      );
      fill(
        Path()
          ..moveTo(6, 55)
          ..quadraticBezierTo(12, 37, 36, 43)
          ..lineTo(37, 51)
          ..quadraticBezierTo(21, 46, 6, 55),
        gold,
      );
      box(27, 36, 19, 7, 3.5, ink);
      box(31, 58, 22, 4, 2, ink);
      box(51, 22, 16, 10, 4, gold);
      box(63, 22, 5, 10, 2, ink);
      stroke(
        Path()
          ..moveTo(56, 49)
          ..quadraticBezierTo(70, 39, 78, 52),
        0xffffa520,
        5,
      );
      box(20, 14, 17, 3, 1.5, 0xfff49a21);
      box(12, 9, 12, 2, 1, 0xfff49a21);
    } else {
      box(15, 34, 58, 36, 4, ink);
      box(20, 40, 20, 30, 2, 0xffe5dbff);
      box(44, 41, 23, 20, 2, white);
      box(47, 44, 17, 14, 1, 0xffa99bed);
      dot(35, 56, 1.7, ink);
      for (var i = 0; i < 5; i++) {
        final x = 9.0 + i * 14;
        final top = 18.0 + i * 10.4;
        final color = i.isEven ? 0xff8760db : 0xffffe9be;
        fill(
          Path()
            ..moveTo(top, 20)
            ..lineTo(top + 10.4, 20)
            ..lineTo(x + 14, 34)
            ..cubicTo(x + 14, 44, x, 44, x, 34)
            ..close(),
          color,
        );
      }
      box(17, 16, 54, 6, 3, 0xff563b9f);
      box(11, 68, 66, 4, 2, 0xff004553);
      sparkle(74, 14, 0xffffae21);
    }
  }

  @override
  bool shouldRepaint(_RegistrationArt old) => old.role != role;
}
