import 'package:flutter/material.dart';

/// Visual-only components for the existing Porto Prime referral flow.
/// Business values and actions must be passed from the existing feature.
class PortoReferralCampaignView {
  const PortoReferralCampaignView({
    required this.referrerBonus,
    required this.invitedBonus,
    required this.requiredDeliveries,
    required this.validDays,
    this.enabled = true,
  });

  final double referrerBonus;
  final double invitedBonus;
  final int requiredDeliveries;
  final int validDays;
  final bool enabled;
}

class PortoReferralPremiumPopup extends StatelessWidget {
  const PortoReferralPremiumPopup({
    super.key,
    required this.campaign,
    required this.onIndicate,
    required this.onDismiss,
  });

  final PortoReferralCampaignView campaign;
  final VoidCallback onIndicate;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 18),
      backgroundColor: Colors.transparent,
      elevation: 0,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 420,
          maxHeight: MediaQuery.sizeOf(context).height * .9,
        ),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(30),
            boxShadow: const [BoxShadow(color: Color(0x26062F36), blurRadius: 36, offset: Offset(0, 14))],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(30),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _PromoArtwork(onDismiss: onDismiss),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(24, 22, 24, 24),
                    child: Column(
                      children: [
                        const Text('INDIQUE & GANHE',
                            style: TextStyle(color: _PrimeColors.green, fontSize: 11, letterSpacing: 2.1, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 8),
                        const Text('Boas conexões.\nNovas conquistas.',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: _PrimeColors.ink, fontSize: 29, height: 1.12, fontWeight: FontWeight.w800, letterSpacing: -.7)),
                        const SizedBox(height: 13),
                        const Text('Convide outro motoboy para rodar com a Porto Prime e ganhem juntos.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 14, height: 1.55, color: _PrimeColors.muted)),
                        const SizedBox(height: 22),
                        _ReferralRewardPair(campaign: campaign),
                        const SizedBox(height: 16),
                        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                          const Icon(Icons.delivery_dining_rounded, color: _PrimeColors.green, size: 20),
                          const SizedBox(width: 7),
                          Flexible(child: Text('Após ${campaign.requiredDeliveries} entregas válidas em até ${campaign.validDays} dias',
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: _PrimeColors.muted, fontSize: 12.5, fontWeight: FontWeight.w600))),
                        ]),
                        const SizedBox(height: 25),
                        _PrimaryReferralButton(label: 'Indicar agora', icon: Icons.arrow_forward_rounded, onPressed: campaign.enabled ? onIndicate : null),
                        const SizedBox(height: 9),
                        TextButton(onPressed: onDismiss, child: const Text('Agora não', style: TextStyle(color: _PrimeColors.green, fontWeight: FontWeight.w700))),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class PortoReferralPremiumPage extends StatelessWidget {
  const PortoReferralPremiumPage({
    super.key,
    required this.campaign,
    required this.referralCode,
    required this.referralLink,
    required this.onWhatsApp,
    required this.onCopyCode,
    required this.onCopyLink,
    required this.onShare,
    this.onBack,
    this.invitesCount,
    this.pendingBonus,
    this.receivedBonus,
    this.invitesContent,
    this.onRefresh,
  });

  final PortoReferralCampaignView campaign;
  final String referralCode;
  final String referralLink;
  final VoidCallback onWhatsApp;
  final VoidCallback onCopyCode;
  final VoidCallback onCopyLink;
  final VoidCallback onShare;
  final VoidCallback? onBack;
  final int? invitesCount;
  final double? pendingBonus;
  final double? receivedBonus;
  final Widget? invitesContent;
  final Future<void> Function()? onRefresh;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF5F8F6),
      appBar: AppBar(
        backgroundColor: const Color(0xFFF5F8F6),
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(icon: const Icon(Icons.arrow_back_rounded), onPressed: onBack ?? () => Navigator.of(context).maybePop()),
        title: const Text('Indique & Ganhe', style: TextStyle(fontSize: 20, color: _PrimeColors.ink, fontWeight: FontWeight.w800)),
        titleSpacing: 4,
        actions: const [Padding(padding: EdgeInsets.only(right: 21), child: Center(child: _Wordmark()))],
      ),
      body: SafeArea(
        top: false,
        child: RefreshIndicator(
          onRefresh: onRefresh ?? () async {},
          child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 14, 18, 26),
          children: [
            _ReferralHero(campaign: campaign),
            const SizedBox(height: 16),
            _Panel(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const Text('SEU CÓDIGO EXCLUSIVO',
                    style: TextStyle(color: _PrimeColors.green, fontWeight: FontWeight.w800, fontSize: 10.5, letterSpacing: 1.8)),
                const SizedBox(height: 10),
                Row(children: [
                  const Icon(Icons.local_offer_outlined, color: _PrimeColors.gold, size: 26),
                  const SizedBox(width: 10),
                  Expanded(child: SelectableText(referralCode.isEmpty ? 'Código indisponível' : referralCode,
                      style: const TextStyle(color: _PrimeColors.ink, fontWeight: FontWeight.w800, letterSpacing: 1.0, fontSize: 23))),
                ]),
                const SizedBox(height: 19),
                _PrimaryReferralButton(label: 'Convidar pelo WhatsApp', icon: Icons.send_rounded,
                    onPressed: referralLink.isEmpty || !campaign.enabled ? null : onWhatsApp),
                const SizedBox(height: 10),
                Row(children: [
                  Expanded(child: _OutlinedReferralButton(icon: Icons.copy_rounded, label: 'Copiar código', onPressed: referralCode.isEmpty ? null : onCopyCode)),
                  const SizedBox(width: 7),
                  Expanded(child: _OutlinedReferralButton(icon: Icons.link_rounded, label: 'Copiar link', onPressed: referralLink.isEmpty ? null : onCopyLink)),
                  const SizedBox(width: 7),
                  Expanded(child: _OutlinedReferralButton(icon: Icons.ios_share_rounded, label: 'Compartilhar', onPressed: referralLink.isEmpty || !campaign.enabled ? null : onShare)),
                ]),
                const SizedBox(height: 9),
                Text(campaign.enabled ? 'Use Compartilhar para escolher outro aplicativo, quando disponível no celular.' : 'Campanha pausada pelo administrador. Indicações existentes continuam em acompanhamento.',
                    textAlign: TextAlign.center, style: const TextStyle(color: _PrimeColors.muted, fontSize: 11.5)),
              ]),
            ),
            const SizedBox(height: 15),
            _Panel(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Row(children: [
                  Icon(Icons.fact_check_outlined, color: _PrimeColors.gold, size: 24),
                  SizedBox(width: 12),
                  Expanded(child: Text('Simples de acompanhar', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: _PrimeColors.ink))),
                ]),
                const SizedBox(height: 18),
                const _ReferralStep(number: '1', text: 'Seu amigo se cadastra com seu código.'),
                const _ReferralStep(number: '2', text: 'O Admin aprova o cadastro normalmente.'),
                _ReferralStep(number: '3', text: 'Ele conclui ${campaign.requiredDeliveries} entregas válidas em até ${campaign.validDays} dias após a aprovação.'),
                const _ReferralStep(number: '4', text: 'Os bônus entram automaticamente nas duas carteiras.', last: true),
              ]),
            ),
            if (invitesCount != null || pendingBonus != null || receivedBonus != null || invitesContent != null) ...[
              const SizedBox(height: 15),
              _Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Seus convites', style: TextStyle(color: _PrimeColors.ink, fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 17),
                Row(children: [
                  Expanded(child: _Stat(label: 'Indicações', value: invitesCount?.toString() ?? '—')),
                  Expanded(child: _Stat(label: 'Pendente', value: pendingBonus == null ? '—' : _PrimeColors.money(pendingBonus!))),
                  Expanded(child: _Stat(label: 'Recebido', value: receivedBonus == null ? '—' : _PrimeColors.money(receivedBonus!))),
                ]),
                if (invitesContent != null) ...[const SizedBox(height: 16), invitesContent!],
              ])),
            ],
          ],
          ),
        ),
      ),
    );
  }
}

class _PrimeColors {
  static const Color green = Color(0xFF16858B);
  static const Color dark = Color(0xFF00434D);
  static const Color ink = Color(0xFF062F36);
  static const Color muted = Color(0xFF16858B);
  static const Color gold = Color(0xFFD7A02C);
  static String money(double amount) => 'R\$ ${amount.toStringAsFixed(2).replaceAll('.', ',')}';
}

class _Wordmark extends StatelessWidget {
  const _Wordmark();
  @override
  Widget build(BuildContext context) => const Row(mainAxisSize: MainAxisSize.min, children: [
    Icon(Icons.bolt_rounded, color: _PrimeColors.gold, size: 19),
    Text('PORTO PRIME', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: _PrimeColors.ink, letterSpacing: 1)),
  ]);
}

class _PromoArtwork extends StatelessWidget {
  const _PromoArtwork({required this.onDismiss});
  final VoidCallback onDismiss;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 153,
    child: Stack(children: [
      const Positioned.fill(child: ColoredBox(color: Colors.white)),
      Positioned.fill(child: Image.asset(
        'assets/reference_home/referral_invite_friends.png',
        fit: BoxFit.contain,
      )),
      Positioned(right: 8, top: 3, child: Material(
        color: const Color(0xFFF5F8F6), shape: const CircleBorder(),
        child: IconButton(onPressed: onDismiss, tooltip: 'Fechar',
          icon: const Icon(Icons.close_rounded, color: _PrimeColors.ink)),
      )),
    ]),
  );
}

class _ReferralHero extends StatelessWidget {
  const _ReferralHero({required this.campaign});
  final PortoReferralCampaignView campaign;
  @override
  Widget build(BuildContext context) => Container(
    clipBehavior: Clip.antiAlias,
    padding: const EdgeInsets.fromLTRB(23, 25, 22, 23),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(25),
      gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [_PrimeColors.dark, Color(0xFF006B73), Color(0xFF16858B)]),
    ),
    child: Stack(children: [
      Positioned(right: -22, top: -18, bottom: -23,
        child: Opacity(opacity: .63,
          child: Image.asset('assets/reference_home/referral_rider_hero.png',
            height: 300, width: 175, fit: BoxFit.cover))),
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Icon(Icons.people_alt_outlined, color: _PrimeColors.gold, size: 30),
        const SizedBox(height: 17),
        const Text('Boas conexões.\nNovas conquistas.',
            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 26, height: 1.16, color: Colors.white, letterSpacing: -.4)),
        const SizedBox(height: 14),
        Text('Você ganha ${_PrimeColors.money(campaign.referrerBonus)}.\nSeu amigo ganha ${_PrimeColors.money(campaign.invitedBonus)}.',
            style: const TextStyle(color: Color(0xFFFCECC4), fontSize: 17.5, fontWeight: FontWeight.w700, height: 1.45)),
        const SizedBox(height: 14),
        Text(campaign.enabled ? 'Convide um novo motoboy para a Porto Prime.' : 'Campanha de novos convites temporariamente pausada.',
            style: const TextStyle(color: Color(0xFFE2F2EE), fontSize: 12.5, height: 1.4)),
      ]),
    ]),
  );
}

class _ReferralRewardPair extends StatelessWidget {
  const _ReferralRewardPair({required this.campaign});
  final PortoReferralCampaignView campaign;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 7),
    decoration: BoxDecoration(color: const Color(0xFFF5F8F6), borderRadius: BorderRadius.circular(20)),
    child: Row(children: [
      Expanded(child: _Reward(label: 'Você ganha', amount: campaign.referrerBonus)),
      const SizedBox(height: 67, child: VerticalDivider(color: Color(0xFFCDEAD8), thickness: 1)),
      Expanded(child: _Reward(label: 'Seu amigo ganha', amount: campaign.invitedBonus)),
    ]),
  );
}

class _Reward extends StatelessWidget {
  const _Reward({required this.label, required this.amount});
  final String label;
  final double amount;
  @override
  Widget build(BuildContext context) => Column(children: [
    const Icon(Icons.card_giftcard_rounded, size: 22, color: _PrimeColors.green),
    const SizedBox(height: 8),
    Text(label, textAlign: TextAlign.center, style: const TextStyle(color: _PrimeColors.ink, fontSize: 13.5)),
    const SizedBox(height: 3),
    Text(_PrimeColors.money(amount), style: const TextStyle(fontSize: 23, fontWeight: FontWeight.w900, color: _PrimeColors.green)),
  ]);
}

class _Panel extends StatelessWidget {
  const _Panel({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(23),
      border: Border.all(color: const Color(0xFFDCE7E2)),
      boxShadow: const [BoxShadow(color: Color(0x0B062F36), blurRadius: 20, offset: Offset(0, 8))],
    ),
    child: child,
  );
}

class _ReferralStep extends StatelessWidget {
  const _ReferralStep({required this.number, required this.text, this.last = false});
  final String number;
  final String text;
  final bool last;
  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.only(bottom: last ? 0 : 17),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(width: 27, height: 27, alignment: Alignment.center,
        decoration: const BoxDecoration(shape: BoxShape.circle, color: Color(0xFFFCECC4)),
        child: Text(number, style: const TextStyle(fontWeight: FontWeight.w800, color: _PrimeColors.dark))),
      const SizedBox(width: 11),
      Expanded(child: Padding(padding: const EdgeInsets.only(top: 3),
        child: Text(text, style: const TextStyle(fontSize: 13.2, height: 1.45, color: _PrimeColors.muted)))),
    ]),
  );
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Column(children: [
    Text(value, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: _PrimeColors.ink)),
    const SizedBox(height: 4),
    Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11.5, color: _PrimeColors.muted)),
  ]);
}

class _PrimaryReferralButton extends StatelessWidget {
  const _PrimaryReferralButton({required this.label, required this.icon, required this.onPressed});
  final String label;
  final IconData icon;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => SizedBox(width: double.infinity, height: 54, child: FilledButton.icon(
    onPressed: onPressed,
    style: FilledButton.styleFrom(backgroundColor: _PrimeColors.green, foregroundColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(17))),
    icon: Icon(icon, size: 20), label: Text(label, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
  ));
}

class _OutlinedReferralButton extends StatelessWidget {
  const _OutlinedReferralButton({required this.icon, required this.label, required this.onPressed});
  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => OutlinedButton(
    onPressed: onPressed,
    style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 12),
      side: const BorderSide(color: Color(0xFFDCE7E2)), foregroundColor: _PrimeColors.ink,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(13))),
    child: Column(mainAxisSize: MainAxisSize.min, children: [
      Icon(icon, size: 17), const SizedBox(height: 5),
      FittedBox(fit: BoxFit.scaleDown, child: Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700))),
    ]),
  );
}
