import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../localization/prime_localization.dart';

// Porto Prime | Conta visitante • Porto Seguro 01
// As cinco ações continuam sendo fornecidas por ProfilePage.
class TropicalAccountWelcome extends StatelessWidget {
  const TropicalAccountWelcome({
    super.key,
    required this.onCreate,
    required this.onLogin,
    required this.onSupport,
    required this.onPartnership,
    required this.onPrivacy,
  });

  final VoidCallback onCreate, onLogin, onSupport, onPartnership, onPrivacy;
  static const ink = Color(0xFF081F3B);
  static const background = 'assets/reference_home/porto-conta-praia.png';

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: _paper,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 504),
          child: SafeArea(
            bottom: false,
            child: LayoutBuilder(builder: (context, box) {
              // Referência de 760 pontos. Espaços cedem antes da tipografia.
              final width = box.maxWidth;
              final u = width / 760;
              final firstHeight = box.hasBoundedHeight ? box.maxHeight : 1436 * u;
              final actionH = math.max(48.0, 84 * u);
              final primaryH = math.max(48.0, 99 * u);
              final secondaryH = math.max(48.0, 97 * u);
              final minimumExtra = 2 * actionH + primaryH + secondaryH - 364 * u;
              final delta = (firstHeight - 1436 * u - minimumExtra)
                  .clamp(-232 * u, 78 * u).toDouble();
              final top = 276 * u + .16 * delta;
              final language = AppLanguage.instance.locale.languageCode;
              final scale = MediaQuery.textScalerOf(context).scale(14) / 14;
              final wideType = scale > 1.20 || width < 305;
              return SingleChildScrollView(
                physics: const BouncingScrollPhysics(),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  ConstrainedBox(
                    constraints: BoxConstraints(minHeight: firstHeight),
                    child: Stack(children: [
                      Positioned(left: 0, right: 0, top: 0,
                        child: _Coast(u: u, top: top)),
                      Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Padding(
                          padding: EdgeInsets.fromLTRB(50*u, top, 41*u, 0),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            PrimeText('BEM-VINDO(A) AO PORTO PRIME',
                              style: _type(math.max(9.4, 19.4*u), FontWeight.w600,
                                height: 1.25, tracking: 2.4*u)),
                            SizedBox(height: 20.5*u + .05*delta),
                            _CoastHeadline(u: u),
                            SizedBox(height: 12.5*u + .05*delta),
                            Text(
                              translateLabel('Crie sua conta para pedir, acompanhar a entrega e usar todos os benefícios do Porto Prime.')
                                  .replaceFirst('entrega e usar', 'entrega\ne usar'),
                              style: _type(math.max(12.5, 26.3*u), FontWeight.w500,
                                tracking: -.15*u, height: 1.25),
                            ),
                          ]),
                        ),
                        SizedBox(height: 55*u + .16*delta),
                        _Benefits(u: u, stacked: wideType, language: language),
                        SizedBox(height: 56*u + .16*delta),
                        Padding(padding: EdgeInsets.symmetric(horizontal: 31*u),
                          child: _AccessButton(
                            u: u, minHeight: primaryH, primary: true,
                            label: 'Criar minha conta', icon: LucideIcons.userPlus,
                            onTap: onCreate,
                          )),
                        SizedBox(height: 20*u + .025*delta),
                        Padding(padding: EdgeInsets.symmetric(horizontal: 31*u),
                          child: _AccessButton(
                            u: u, minHeight: secondaryH, primary: false,
                            label: 'Entrar na minha conta', icon: LucideIcons.logIn,
                            onTap: onLogin,
                          )),
                        SizedBox(height: 24*u + .045*delta),
                        Padding(padding: EdgeInsets.symmetric(horizontal: 38*u),
                          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                            Icon(LucideIcons.shieldCheck, size: math.max(13.0, 25*u), color: _slate),
                            SizedBox(width: 10*u),
                            Flexible(child: Text(
                              switch (language) {
                                'es' => 'Una cuenta segura, organizada y con la confianza de Porto Prime.',
                                'en' => 'A secure, organized account you can trust with Porto Prime.',
                                _ => 'Uma conta segura, organizada e com a confiança Porto Prime.',
                              },
                              textAlign: TextAlign.center,
                              style: _type(math.max(9.8, 19.3*u), FontWeight.w500,
                                color: _slate, height: 1.3, tracking: -.1*u),
                            )),
                          ])),
                        SizedBox(height: 50*u + .16*delta),
                        _SupportCard(u: u, actionH: actionH,
                          onSupport: onSupport, onPrivacy: onPrivacy),
                        SizedBox(height: 52*u + .19*delta),
                      ]),
                    ]),
                  ),
                  // Acesso original preservado depois do cartão da referência.
                  Padding(
                    padding: EdgeInsets.fromLTRB(32*u, 0, 32*u, 24*u),
                    child: Material(
                      color: Colors.transparent,
                      child: InkWell(
                        onTap: onPartnership,
                        borderRadius: BorderRadius.circular(16),
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(minHeight: 48),
                          child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                            const Icon(LucideIcons.handshake, size: 18, color: _slate),
                            const SizedBox(width: 10),
                            Flexible(child: PrimeText('Parcerias e patrocínios',
                              style: _type(13, FontWeight.w600, color: _slate))),
                            const SizedBox(width: 6),
                            const Icon(LucideIcons.chevronRight, size: 16, color: _slate),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ]),
              );
            }),
          ),
        ),
      ),
    );
  }
}

const _paper = Color(0xFFFBF8F5);
const _navy = TropicalAccountWelcome.ink;
const _slate = Color(0xFF445064);
const _gold = Color(0xFFCF9547);
const _sand = Color(0xFFFCF2E0);

TextStyle _type(double size, FontWeight weight,
    {Color color = _navy, double height = 1.2, double tracking = 0}) => TextStyle(
  fontFamily: 'Manrope', color: color, fontWeight: weight, fontSize: size,
  height: height, letterSpacing: tracking, leadingDistribution: TextLeadingDistribution.even,
);

class _Coast extends StatelessWidget {
  const _Coast({required this.u, required this.top});
  final double u, top;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      image: true, label: 'Porto Prime • Porto Seguro, BA',
      child: IgnorePointer(
        child: SizedBox(height: 532*u, child: Stack(fit: StackFit.expand, children: [
          Image.asset(TropicalAccountWelcome.background,
            fit: BoxFit.fill, excludeFromSemantics: true, filterQuality: FilterQuality.high),
          // O fundo se funde com o mar atrás dos textos, sem sombrear a marca.
          Positioned(left: 0, right: 0, top: math.min(top - 64*u, 205*u), bottom: 0,
            child: ShaderMask(
              blendMode: BlendMode.dstIn,
              shaderCallback: (rect) => const LinearGradient(
                colors: [Colors.white, Colors.white, Color(0x00FFFFFF)],
                stops: [0, .565, .72],
              ).createShader(rect),
              child: const DecoratedBox(decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter, end: Alignment.bottomCenter,
                  stops: [0, .12, .21, .43, 1],
                  colors: [Color(0x00E6F3F7), Color(0x53E9F4F7), Color(0xFFEEF4F6), _paper, _paper],
                ),
              )),
            )),
          Positioned(left: 0, right: 0, top: 263*u, bottom: 0,
            child: ShaderMask(
              blendMode: BlendMode.dstIn,
              shaderCallback: (rect) => const LinearGradient(
                colors: [Colors.white, Colors.white, Color(0x00FFFFFF)],
                stops: [0, .658, .798],
              ).createShader(rect),
              child: const DecoratedBox(decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter, end: Alignment.bottomCenter,
                  stops: [0, .23, .44, 1],
                  colors: [Color(0x00F3F6F7), Color(0xFFF6F7F6), _paper, _paper],
                ),
              )),
            )),
          const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
            begin: Alignment.topCenter, end: Alignment.bottomCenter,
            colors: [Color(0x00FBF8F5), _paper], stops: [.75, 1],
          ))),
        ])),
      ),
    );
  }
}

class _CoastHeadline extends StatelessWidget {
  const _CoastHeadline({required this.u});
  final double u;

  @override
  Widget build(BuildContext context) {
    final title = translateLabel('Seu próximo\npedido começa\ncom você.');
    final lines = title.split('\n');
    return Semantics(
      header: true, label: lines.join(' '), excludeSemantics: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (lines.length > 1)
          Text(lines.take(lines.length - 1).join('\n'),
            style: _type(63.3*u, FontWeight.w800, height: .982, tracking: -2.67*u)),
        CustomPaint(
          foregroundPainter: _GoldStroke(u),
          child: Padding(
            padding: EdgeInsets.only(bottom: 13*u),
            child: Text(lines.last, style: _type(63.6*u, FontWeight.w800,
              color: _gold, height: .982, tracking: -1.55*u)),
          ),
        ),
      ]),
    );
  }
}

class _GoldStroke extends CustomPainter {
  const _GoldStroke(this.u);
  final double u;
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final y = size.height - 13*u;
    canvas.drawPath(Path()
      ..moveTo(w*.465, y + 10*u)
      ..cubicTo(w*.56, y + 3*u, w*.83, y, w*.965, y + 8.7*u)
      ..quadraticBezierTo(w*.74, y + 5*u, w*.465, y + 11*u)
      ..close(), Paint()..color = _gold);
  }
  @override
  bool shouldRepaint(covariant _GoldStroke oldDelegate) => oldDelegate.u != u;
}

class _Benefits extends StatelessWidget {
  const _Benefits({required this.u, required this.stacked, required this.language});
  final double u;
  final bool stacked;
  final String language;

  @override
  Widget build(BuildContext context) {
    final addresses = switch (language) {
      'en' => 'Addresses', 'es' => 'Direcciones', _ => 'Endereços',
    };
    final coupons = switch (language) {
      'en' => 'Coupons &\nbenefits', 'es' => 'Cupones y\nbeneficios',
      _ => 'Cupons e\nbenefícios',
    };
    Widget item(IconData icon, String label) => Row(children: [
      Container(width: 64*u, height: 64*u, alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(23*u), color: _sand),
        child: Icon(icon, color: _navy, size: 36*u)),
      SizedBox(width: 18*u),
      Expanded(child: Text(stacked ? label.replaceAll('\n',' ') : label,
        style: _type(stacked ? 13 : math.max(9.5, 19.7*u),
          FontWeight.w700, height: 1.18, tracking: -.5*u))),
    ]);
    final orders = item(LucideIcons.shoppingBag, translateLabel('Seus pedidos'));
    final places = item(LucideIcons.mapPin, addresses);
    final offers = item(LucideIcons.ticketPercent, coupons);
    final divider = Container(width: .65, height: 50*u, color: const Color(0xFFE1D3C0));
    return Padding(
      padding: EdgeInsets.only(left: 50*u, right: 30*u),
      child: stacked
        ? Column(children: [orders, const SizedBox(height: 12), places,
            const SizedBox(height: 12), offers])
        : Row(children: [
            Expanded(flex: 230, child: orders),
            divider,
            Expanded(flex: 232, child: Padding(padding: EdgeInsets.only(left: 28*u),
              child: places)),
            divider,
            Expanded(flex: 218, child: Padding(padding: EdgeInsets.only(left: 26*u),
              child: offers)),
          ]),
    );
  }
}

class _AccessButton extends StatelessWidget {
  const _AccessButton({required this.u, required this.minHeight,
    required this.label, required this.icon, required this.onTap, required this.primary});
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final bool primary;
  final double u, minHeight;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(minHeight*.49);
    final color = primary ? Colors.white : _navy;
    return DecoratedBox(
      decoration: BoxDecoration(borderRadius: radius, boxShadow: [
        BoxShadow(color: primary ? const Color(0x1A132E48) : const Color(0x11605039),
          blurRadius: 24*u, offset: Offset(0, 11*u)),
      ]),
      child: Material(
        color: Colors.transparent, borderRadius: radius, clipBehavior: Clip.antiAlias,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: radius,
            gradient: LinearGradient(
              begin: const Alignment(-.004,-1), end: const Alignment(.004,1),
              colors: primary
                ? const [Color(0xFF144E7A), Color(0xFF0B3A61), Color(0xFF002343)]
                : const [Colors.white, Color(0xFFFDFCFC), Color(0xFFFBFAF9)],
              stops: const [0,.56,1],
            ),
            border: Border.all(
              color: primary ? const Color(0x1F002447) : const Color(0xFFE1DFDF),
              width: .75),
          ),
          child: InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: minHeight),
              child: Padding(
                padding: EdgeInsets.fromLTRB(48*u, 14*u, 37*u, 14*u),
                child: Row(children: [
                  SizedBox(width: 55*u, child: Icon(icon, size: (primary ? 46.0 : 42.0)*u, color: color)),
                  SizedBox(width: 9*u),
                  Expanded(child: PrimeText(label,
                    textAlign: TextAlign.center,
                    style: _type(math.max(14.0, (primary ? 31.5 : 29.8)*u),
                      FontWeight.w700, color: color, tracking: -.24*u))),
                  SizedBox(width: (primary ? 54.0 : 30.0)*u),
                  SizedBox(width: 55*u, child: Icon(LucideIcons.arrowRight,
                    size: 42*u, color: color)),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SupportCard extends StatelessWidget {
  const _SupportCard({required this.u, required this.actionH,
    required this.onSupport, required this.onPrivacy});
  final double u, actionH;
  final VoidCallback onSupport, onPrivacy;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(32*u);
    Widget action(IconData icon, String title, VoidCallback onTap) => InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: ConstrainedBox(
        constraints: BoxConstraints(minHeight: actionH),
        child: Padding(
          padding: EdgeInsets.symmetric(vertical: 7*u),
          child: Row(children: [
            Container(height: 57*u, width: 59*u, alignment: Alignment.center,
              decoration: BoxDecoration(color: const Color(0xFFFCF4E8),
                borderRadius: BorderRadius.circular(20*u)),
              child: Icon(icon, size: 32*u, color: _navy)),
            SizedBox(width: 28*u),
            Expanded(child: PrimeText(title, style: _type(math.max(12.0, 22.7*u),
              FontWeight.w700, tracking: -.35*u, height: 1.35))),
            SizedBox(width: 8*u),
            Icon(LucideIcons.chevronRight, size: 31*u, color: const Color(0xFF37465B)),
          ]),
        ),
      ),
    );
    return Container(
      margin: EdgeInsets.symmetric(horizontal: 32*u),
      decoration: BoxDecoration(
        borderRadius: radius,
        boxShadow: [
          BoxShadow(color: const Color(0x10706755), blurRadius: 31*u, offset: Offset(0,14*u)),
          BoxShadow(color: const Color(0x090F2335), blurRadius: 4*u, offset: Offset(0,2*u)),
        ],
      ),
      child: Material(
        borderRadius: radius,
        clipBehavior: Clip.antiAlias,
        color: Colors.white,
        child: Ink(
          decoration: BoxDecoration(
            borderRadius: radius,
            gradient: const LinearGradient(colors: [Colors.white, Color(0xFFFDFCFC)],
              begin: Alignment.topLeft, end: Alignment.bottomRight),
            border: Border.all(width: .7, color: const Color(0xFFEFEEEC)),
          ),
          child: Padding(
            padding: EdgeInsets.fromLTRB(38*u, 26*u, 30*u, 14*u),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(translateLabel('Precisa de ajuda?').toUpperCase(),
                style: _type(math.max(9.3, 18.6*u), FontWeight.w500,
                  color: _slate, height: 1.24, tracking: 1.6*u)),
              SizedBox(height: 7*u),
              Semantics(header:true, child: PrimeText('Ajuda e suporte',
                style: _type(math.max(16.0, 32.4*u), FontWeight.w800,
                  height: 1.23, tracking: -.51*u))),
              SizedBox(height: 12*u),
              action(LucideIcons.messageSquare, 'Fale com a equipe Porto Prime', onSupport),
              Divider(height: 1, thickness: .6, indent: 87*u, endIndent: 7*u,
                color: const Color(0xFFE1E3E6)),
              action(LucideIcons.shieldCheck, 'Privacidade e segurança', onPrivacy),
            ]),
          ),
        ),
      ),
    );
  }
}
