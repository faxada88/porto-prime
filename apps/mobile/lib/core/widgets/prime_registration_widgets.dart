import 'package:flutter/material.dart';

import '../localization/prime_localization.dart';
import '../theme/app_icons.dart';
import '../theme/app_theme.dart';
import 'registration_artwork.dart';

const _ink = Color(0xff003942);
const _muted = Color(0xff4d686e);
const _line = Color(0xffdae8e6);
const _teal = Color(0xff006b70);
const _night = LinearGradient(
  begin: Alignment.centerLeft,
  end: Alignment.topRight,
  colors: [Color(0xff00343d), Color(0xff006366), Color(0xff00887e)],
);

class PrimeRegistrationChoiceIntro extends StatelessWidget {
  const PrimeRegistrationChoiceIntro({super.key, required this.onClose});
  final VoidCallback onClose;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Semantics(
          header: true,
          child: const PrimeText(
            'Vamos começar',
            style: TextStyle(
              fontSize: 25,
              letterSpacing: -.85,
              fontWeight: FontWeight.w800,
              color: _ink,
              height: 1.14,
            ),
          ),
        ),
      ),
      IconButton(
        tooltip: translateLabel('Fechar'),
        onPressed: onClose,
        style: IconButton.styleFrom(backgroundColor: const Color(0xffeff6f4)),
        icon: const Icon(AppIcons.close, size: 20, color: _ink),
      ),
    ],
  );
}

class PrimeApplicationBanner extends StatelessWidget {
  const PrimeApplicationBanner({super.key, this.onTap, this.onClose});
  final VoidCallback? onTap, onClose;
  @override
  Widget build(BuildContext context) {
    final shortcut = onTap != null;
    final tight =
        MediaQuery.sizeOf(context).width < 355 ||
        MediaQuery.textScalerOf(context).scale(14) > 19;
    final radius = BorderRadius.circular(21);
    return Material(
      color: _ink,
      borderRadius: radius,
      clipBehavior: Clip.antiAlias,
      child: Ink(
        decoration: const BoxDecoration(gradient: _night),
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              tight ? 12 : 16,
              16,
              shortcut ? 14 : 6,
              16,
            ),
            child: Row(
              children: [
                if (!tight) ...[
                  const RegistrationArtwork('CPF', size: 66),
                  const SizedBox(width: 12),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (!tight) ...[
                        const PrimeText(
                          'MOTOBOY',
                          style: TextStyle(
                            fontSize: 10,
                            letterSpacing: 1.3,
                            fontWeight: FontWeight.w800,
                            color: Color(0xffffd478),
                          ),
                        ),
                        const SizedBox(height: 4),
                      ],
                      PrimeText(
                        shortcut ? 'Acompanhar candidatura' : 'Sua candidatura',
                        style: TextStyle(
                          fontSize: shortcut ? 17 : 21,
                          letterSpacing: -.45,
                          height: 1.17,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 5),
                      PrimeText(
                        shortcut
                            ? 'Consulte pelo CPF'
                            : 'Veja a análise e as solicitações da equipe.',
                        style: const TextStyle(
                          color: Color(0xffdcf8f2),
                          fontSize: 13,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 6),
                if (shortcut)
                  const CircleAvatar(
                    radius: 16,
                    backgroundColor: Color(0xffffd478),
                    child: Icon(AppIcons.arrowRight, size: 18, color: _ink),
                  )
                else
                  IconButton(
                    onPressed: onClose,
                    tooltip: translateLabel('Fechar acompanhamento'),
                    icon: const Icon(
                      AppIcons.close,
                      size: 20,
                      color: Colors.white,
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class PrimeRegistrationRoleCard extends StatelessWidget {
  const PrimeRegistrationRoleCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.background,
    required this.onTap,
  });
  final String title, subtitle;
  final IconData icon;
  final Color background;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final tight = box.maxWidth < 300;
      final wide =
          box.maxWidth > 510 && MediaQuery.textScalerOf(context).scale(14) < 18;
      return Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(19),
          side: const BorderSide(color: _line),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(10, 10, 12, 10),
            child: Row(
              children: [
                DecoratedBox(
                  decoration: BoxDecoration(
                    color: background,
                    borderRadius: BorderRadius.circular(15),
                  ),
                  child: RegistrationArtwork(title, size: tight ? 48 : 60),
                ),
                SizedBox(width: tight ? 10 : 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      PrimeText(
                        title,
                        style: const TextStyle(
                          fontSize: 17,
                          height: 1.2,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -.4,
                          color: _ink,
                        ),
                      ),
                      const SizedBox(height: 4),
                      PrimeText(
                        subtitle,
                        style: const TextStyle(
                          fontSize: 13,
                          height: 1.32,
                          color: _muted,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 6),
                if (wide)
                  const PrimeText(
                    'Começar cadastro',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: _teal,
                    ),
                  ),
                const Icon(Icons.chevron_right_rounded, size: 22, color: _teal),
              ],
            ),
          ),
        ),
      );
    },
  );
}

class PrimeRegistrationHeader extends StatelessWidget {
  const PrimeRegistrationHeader({
    super.key,
    required this.roleLabel,
    required this.step,
    required this.total,
    required this.onBack,
  });
  final String roleLabel;
  final int step, total;
  final VoidCallback onBack;
  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.viewInsetsOf(context).bottom > 0;
    final accent = switch (roleLabel) {
      'Motoboy' => const Color(0xffce7710),
      'Parceiro' => const Color(0xff7754c9),
      _ => _teal,
    };
    return ColoredBox(
      color: Colors.white,
      child: Center(
        heightFactor: 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              8,
              compact ? 0 : 6,
              20,
              compact ? 6 : 14,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    IconButton(
                      tooltip: translateLabel(
                        step == 0 ? 'Fechar cadastro' : 'Voltar etapa',
                      ),
                      onPressed: onBack,
                      icon: Icon(
                        step == 0 ? AppIcons.close : AppIcons.arrowLeft,
                        color: _ink,
                        size: 21,
                      ),
                    ),
                    Expanded(
                      child: Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 6,
                        runSpacing: 3,
                        children: [
                          PrimeText(
                            'Conta de $roleLabel',
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: _ink,
                            ),
                          ),
                          PrimeText(
                            'Etapa ${step + 1} de $total',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: _muted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                SizedBox(height: compact ? 0 : 6),
                Semantics(
                  label: translateLabel('Progresso do cadastro'),
                  value: '${step + 1} de $total',
                  child: Padding(
                    padding: const EdgeInsets.only(left: 12),
                    child: Row(
                      children: [
                        for (var i = 0; i < total; i++)
                          Expanded(
                            child: AnimatedContainer(
                              duration: AppMotion.resolve(
                                context,
                                AppMotion.fast,
                              ),
                              margin: EdgeInsets.only(left: i == 0 ? 0 : 5),
                              height: 5,
                              decoration: BoxDecoration(
                                color: i <= step ? accent : _line,
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class PrimeStepIntro extends StatelessWidget {
  const PrimeStepIntro({
    super.key,
    required this.role,
    required this.title,
    required this.subtitle,
    required this.tint,
    required this.icon,
    required this.accent,
    this.first = false,
  });
  final String role, title, subtitle;
  final Color tint, accent;
  final IconData icon;
  final bool first;
  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.viewInsetsOf(context).bottom > 0;
    final space =
        MediaQuery.sizeOf(context).width >= 350 &&
        MediaQuery.textScalerOf(context).scale(14) < 20;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Semantics(
                header: true,
                child: PrimeText(
                  title.replaceAll('\n', ' '),
                  style: TextStyle(
                    fontSize: compact ? 20 : 26,
                    fontWeight: FontWeight.w800,
                    height: 1.12,
                    letterSpacing: -.85,
                    color: _ink,
                  ),
                ),
              ),
            ),
            if (!compact && space) ...[
              const SizedBox(width: 10),
              DecoratedBox(
                decoration: BoxDecoration(
                  color: tint,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: first
                    ? RegistrationArtwork(role, size: 72)
                    : SizedBox.square(
                        dimension: 54,
                        child: Icon(icon, color: accent, size: 26),
                      ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 8),
        PrimeText(
          subtitle,
          style: const TextStyle(fontSize: 14, height: 1.45, color: _muted),
        ),
      ],
    );
  }
}

class PrimeRegistrationContinue extends StatelessWidget {
  const PrimeRegistrationContinue({
    super.key,
    required this.label,
    required this.loading,
    required this.onContinue,
  });
  final String label;
  final bool loading;
  final VoidCallback? onContinue;
  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.viewInsetsOf(context).bottom > 0;
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: _line)),
      ),
      child: SafeArea(
        top: false,
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: Padding(
              padding: EdgeInsets.symmetric(
                horizontal: 20,
                vertical: compact ? 6 : 13,
              ),
              child: SizedBox(
                width: double.infinity,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: onContinue == null ? null : _night,
                    borderRadius: BorderRadius.circular(17),
                  ),
                  child: FilledButton(
                    onPressed: onContinue,
                    style: FilledButton.styleFrom(
                      backgroundColor: Colors.transparent,
                      foregroundColor: Colors.white,
                      disabledBackgroundColor: _muted,
                      disabledForegroundColor: Colors.white,
                      minimumSize: Size(0, compact ? 48 : 55),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 17,
                        vertical: 13,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(17),
                      ),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Flexible(
                          child: PrimeText(
                            label,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        if (loading)
                          const SizedBox.square(
                            dimension: 19,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        else
                          const Icon(
                            AppIcons.arrowRight,
                            color: Color(0xffffd478),
                            size: 21,
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
