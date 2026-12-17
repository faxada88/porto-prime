import 'package:flutter/material.dart';

import '../../../../core/localization/prime_localization.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/app_icons.dart';
import '../../../../core/utils/print_order_number.dart';
import 'courier_search_notice.dart';

class OrderStatusCard extends StatelessWidget {
  const OrderStatusCard({super.key, required this.order, required this.amount});
  final Map<String, dynamic> order;
  final String amount;

  @override
  Widget build(BuildContext context) {
    final status = order['status'].toString();
    final payment = order['paymentStatus'];
    final paid = payment == 'PAID';
    final closed = status == 'CANCELED';
    final adjusted =
        (double.tryParse(order['removedItemsTotal'].toString()) ?? 0) > 0;
    final paymentLabel = adjusted
        ? 'Valor atualizado do pedido'
        : switch (payment) {
            'PAID' => 'Pagamento aprovado',
            'REFUNDED' => 'Pagamento reembolsado',
            'PARTIALLY_REFUNDED' => 'Reembolso parcial confirmado',
            'FAILED' => 'Pagamento não concluído',
            _ => 'Aguardando pagamento',
          };
    final description = switch (status) {
      'CONFIRMED' => 'A distribuidora está conferindo os itens do seu pedido.',
      'PENDING' when paid => 'Agora a distribuidora vai confirmar seu pedido.',
      'PENDING' when payment == 'FAILED' => 'Pagamento não concluído',
      _ => _subtitle(status),
    };
    final motion = !MediaQuery.disableAnimationsOf(context);
    final accent = closed ? const Color(0xffffcfad) : const Color(0xff85f5d7);
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(27),
        boxShadow: const [
          BoxShadow(
            color: Color(0x1c06333c),
            blurRadius: 20,
            offset: Offset(0, 7),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          DecoratedBox(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Color(0xff062e3c),
                  Color(0xff005763),
                  Color(0xff088d85),
                ],
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 19, 20, 0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        spacing: 14,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                closed ? Icons.block_rounded : AppIcons.receipt,
                                color: accent,
                                size: 17,
                              ),
                              const SizedBox(width: 7),
                              Flexible(
                                child: Text(
                                  '#${printOrderNumber(order)}',
                                  style: TextStyle(
                                    color: accent,
                                    fontSize: 14,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: 1,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      if (status == 'SEARCHING_COURIER')
                        const CourierSearchNotice()
                      else
                        Semantics(
                          liveRegion: true,
                          child: AnimatedSize(
                            duration: Duration(milliseconds: motion ? 260 : 0),
                            alignment: Alignment.topLeft,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                PrimeText(
                                  _title(status),
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 27,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -.85,
                                    height: 1.15,
                                  ),
                                ),
                                const SizedBox(height: 7),
                                PrimeText(
                                  description,
                                  style: const TextStyle(
                                    color: Color(0xffd2efee),
                                    fontSize: 14,
                                    height: 1.4,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                if (!closed)
                  ExcludeSemantics(
                    child: TweenAnimationBuilder<double>(
                      key: ValueKey(status),
                      tween: Tween(begin: 0, end: 1),
                      curve: Curves.easeOutCubic,
                      duration: Duration(milliseconds: motion ? 750 : 0),
                      builder: (_, t, child) => SizedBox(
                        height: 112,
                        child: CustomPaint(
                          painter: _CoastalScene(t),
                          child: Center(
                            child: Transform.translate(
                              offset: Offset(0, 8 * (1 - t)),
                              child: Stack(
                                clipBehavior: Clip.none,
                                children: [
                                  const SizedBox(width: 92, height: 90),
                                  Positioned(
                                    right: -2,
                                    top: 2,
                                    child: Transform.scale(
                                      scale: .8 + .2 * t,
                                      child: Container(
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: const Color(0xffa5ffdf),
                                          border: Border.all(
                                            color: const Color(0xff075a60),
                                            width: 3,
                                          ),
                                        ),
                                        width: 36,
                                        height: 36,
                                        child: Icon(
                                          switch (status) {
                                            'PREPARING' => AppIcons.package,
                                            'READY_FOR_PICKUP' ||
                                            'SEARCHING_COURIER' =>
                                              AppIcons.store,
                                            'COURIER_ASSIGNED' ||
                                            'PICKED_UP' => AppIcons.bike,
                                            'OUT_FOR_DELIVERY' =>
                                              AppIcons.route,
                                            _ =>
                                              paid
                                                  ? AppIcons.check
                                                  : AppIcons.receipt,
                                          },
                                          size: 17,
                                          color: AppColors.ocean900,
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  )
                else
                  const SizedBox(height: 20),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 15),
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              runSpacing: 6,
              spacing: 8,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      paid && !adjusted
                          ? Icons.verified_rounded
                          : AppIcons.creditCard,
                      color: AppColors.ocean700,
                      size: 19,
                    ),
                    const SizedBox(width: 7),
                    Flexible(
                      child: PrimeText(
                        paymentLabel,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.inkSoft,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
                Text(
                  amount,
                  style: const TextStyle(
                    color: AppColors.ocean900,
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -.4,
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

class _CoastalScene extends CustomPainter {
  const _CoastalScene(this.t);
  final double t;
  @override
  void paint(Canvas c, Size size) {
    final w = size.width;
    Paint fill(int color) => Paint()..color = Color(color);
    Paint stroke(int color, double width) => fill(color)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = width;
    c.save();
    c.clipRect(Offset.zero & size);
    c.drawCircle(Offset(w * .79, 61), 33, fill(0x25ffda90));
    c.drawCircle(Offset(w * .79, 61), 25, fill(0xffffce77));
    c.drawPath(
      Path()
        ..moveTo(0, 41)
        ..quadraticBezierTo(w * .24, 32, w * .4, 77)
        ..lineTo(w, 77)
        ..lineTo(w, 112)
        ..lineTo(0, 112)
        ..close(),
      fill(0xff268b86),
    );
    c.drawPath(
      Path()
        ..moveTo(0, 69)
        ..quadraticBezierTo(w * .28, 42, w * .53, 80)
        ..quadraticBezierTo(w * .78, 51, w, 60)
        ..lineTo(w, 112)
        ..lineTo(0, 112)
        ..close(),
      fill(0xff43afa0),
    );
    c.drawPath(
      Path()
        ..moveTo(0, 84)
        ..cubicTo(w * .3, 59, w * .62, 110, w, 67)
        ..lineTo(w, 112)
        ..lineTo(0, 112)
        ..close(),
      fill(0xff11737b),
    );
    for (int i = 0; i < 4; i++) {
      c.drawPath(
        Path()
          ..moveTo(0, 86 + i * 7)
          ..cubicTo(w * .26, 65 + i * 7, w * .64, 114 + i * 7, w, 74 + i * 7),
        stroke(0x607be4ca, 1),
      );
    }
    // The shoreline is decorative and never represents a GPS position.
    c.save();
    c.translate(w * .116, 45);
    final palm = stroke(0xff064754, 4);
    c.drawPath(
      Path()
        ..moveTo(-16, 66)
        ..quadraticBezierTo(-14, 28, 0, 0),
      palm,
    );
    for (final a in [-.95, -.3, .47, 1.08, 2.3, 3.0, 3.72]) {
      c.save();
      c.rotate(a);
      c.drawPath(
        Path()
          ..moveTo(0, 0)
          ..quadraticBezierTo(19, -16, 35, 5)
          ..quadraticBezierTo(22, -2, 0, 0),
        fill(0xff064754),
      );
      c.restore();
    }
    c.restore();
    for (final x in [w * .66, w * .71]) {
      c.drawPath(
        Path()
          ..moveTo(x - 5, 25)
          ..lineTo(x, 28)
          ..lineTo(x + 5, 24),
        stroke(0xffade3d9, 1.6),
      );
    }
    c.drawOval(
      Rect.fromCenter(center: Offset(w / 2, 100), width: 115, height: 12),
      fill(0x55012c38),
    );
    c.translate(w / 2, 8 * (1 - t));
    void polygon(List<Offset> pts, int color) =>
        c.drawPath(Path()..addPolygon(pts, true), fill(color));
    polygon(const [
      Offset(-40, 35),
      Offset(0, 47),
      Offset(0, 101),
      Offset(-40, 87),
    ], 0xffffba55);
    polygon(const [
      Offset(0, 47),
      Offset(40, 35),
      Offset(40, 87),
      Offset(0, 101),
    ], 0xffe98432);
    polygon(const [
      Offset(-40, 35),
      Offset(0, 21),
      Offset(40, 35),
      Offset(0, 49),
    ], 0xffffdc92);
    polygon(const [
      Offset(-25, 30),
      Offset(-12, 25),
      Offset(28, 39),
      Offset(15, 44),
    ], 0xfffff3cd);
    polygon(const [
      Offset(15, 44),
      Offset(28, 39),
      Offset(28, 57),
      Offset(15, 62),
    ], 0xffffda98);
    for (double y in [65.0, 72.0]) {
      c.drawPath(
        Path()
          ..moveTo(-32, y)
          ..cubicTo(-24, y - 4, -17, y + 12, -8, y + 8),
        stroke(0xff05545d, 3),
      );
    }
    for (final p in [
      const Offset(-57, 40),
      const Offset(51, 62),
      const Offset(-28, 16),
    ]) {
      c.save();
      c.translate(p.dx, p.dy);
      c.scale(t);
      c.drawPath(
        Path()
          ..moveTo(0, -7)
          ..quadraticBezierTo(1, 0, 6, 0)
          ..quadraticBezierTo(0, 1, 0, 7)
          ..quadraticBezierTo(-1, 0, -6, 0)
          ..quadraticBezierTo(0, -1, 0, -7),
        fill(0xffffdf97),
      );
      c.restore();
    }
    c.restore();
  }

  @override
  bool shouldRepaint(_CoastalScene oldDelegate) => oldDelegate.t != t;
}

String _title(String status) => switch (status) {
  'PENDING' => 'Pedido recebido.',
  'CONFIRMED' => 'Pedido confirmado.',
  'PREPARING' => 'Estamos preparando.',
  'READY_FOR_PICKUP' => 'Pronto para coleta.',
  'SEARCHING_COURIER' => 'Procurando entregador.',
  'COURIER_ASSIGNED' => 'Motoboy encontrado.',
  'PICKED_UP' => 'Pedido coletado.',
  'OUT_FOR_DELIVERY' => 'Saiu para entrega',
  'DELIVERED' => 'Pedido entregue.',
  'CANCELED' => 'Pedido cancelado.',
  _ => 'Pedido recebido.',
};

String _subtitle(String status) => switch (status) {
  'PENDING' => 'Recebemos o pedido e aguardamos a confirmação do pagamento.',
  'CONFIRMED' =>
    'Pagamento aprovado. A distribuidora está conferindo e liberando os itens.',
  'PREPARING' => 'Seus produtos estão sendo separados com cuidado.',
  'READY_FOR_PICKUP' => 'Tudo pronto para iniciar o despacho.',
  'SEARCHING_COURIER' => 'O sistema está oferecendo a entrega automaticamente aos motoboys online e disponíveis.',
  'COURIER_ASSIGNED' => 'Um motoboy aceitou e seguirá para a retirada.',
  'PICKED_UP' => 'Seu pedido já está com o motoboy.',
  'OUT_FOR_DELIVERY' => 'O motoboy está levando seu pedido até você.',
  'DELIVERED' => 'Tudo certo. O histórico completo continua disponível aqui.',
  'CANCELED' => 'Este pedido não seguirá para entrega.',
  _ => 'Acompanhe as próximas etapas por aqui.',
};
