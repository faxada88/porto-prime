import 'package:flutter/material.dart';

import '../localization/prime_localization.dart';
import '../theme/app_icons.dart';
import 'prime_identity_widgets.dart';

class PrimeLoginForm extends StatefulWidget {
  const PrimeLoginForm({
    super.key,
    required this.email,
    required this.password,
    required this.onClose,
    required this.onRecover,
    required this.onSupport,
    required this.onCreate,
    required this.onSubmit,
    required this.busy,
    this.error,
  });
  final TextEditingController email, password;
  final VoidCallback onClose, onRecover, onSupport, onCreate;
  final Future<void> Function() onSubmit;
  final bool busy;
  final Widget? error;

  @override
  State<PrimeLoginForm> createState() => _PrimeLoginFormState();
}

class _PrimeLoginFormState extends State<PrimeLoginForm> {
  static const ink = Color(0xff003942);
  static const teal = Color(0xff006b70);
  bool hidden = true;
  bool submitting = false;

  Future<void> submit() async {
    if (widget.busy || submitting) return;
    setState(() => submitting = true);
    FocusScope.of(context).unfocus();
    try {
      await widget.onSubmit();
    } catch (_) {
      // AppState supplies the localized inline error.
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  Widget field({required bool secret}) {
    final shape = OutlineInputBorder(
      borderRadius: BorderRadius.circular(16),
      borderSide: const BorderSide(color: Color(0xffccdfdc)),
    );
    return TextField(
      controller: secret ? widget.password : widget.email,
      obscureText: secret && hidden,
      autocorrect: false,
      enableSuggestions: !secret,
      keyboardType: secret
          ? TextInputType.visiblePassword
          : TextInputType.emailAddress,
      autofillHints: secret
          ? const [AutofillHints.password]
          : const [AutofillHints.username, AutofillHints.email],
      textInputAction: secret ? TextInputAction.done : TextInputAction.next,
      onSubmitted: secret ? (_) => submit() : null,
      style: const TextStyle(
        color: ink,
        fontWeight: FontWeight.w600,
        fontSize: 16,
      ),
      scrollPadding: EdgeInsets.only(bottom: secret ? 126 : 72),
      decoration: InputDecoration(
        labelText: translateLabel(secret ? 'Senha' : 'E-mail'),
        labelStyle: const TextStyle(color: Color(0xff4e666b), fontSize: 15),
        floatingLabelStyle: const TextStyle(
          color: teal,
          fontWeight: FontWeight.w700,
        ),
        hintText: secret ? null : 'nome@exemplo.com',
        filled: true,
        fillColor: const Color(0xfff7faf9),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 18,
        ),
        prefixIcon: Icon(
          secret ? AppIcons.key_rounded : AppIcons.alternate_email_rounded,
          size: 20,
          color: teal,
        ),
        prefixIconConstraints: const BoxConstraints(
          minWidth: 52,
          minHeight: 54,
        ),
        suffixIcon: secret
            ? IconButton(
                tooltip: translateLabel(
                  hidden ? 'Mostrar senha' : 'Ocultar senha',
                ),
                icon: Icon(
                  hidden
                      ? AppIcons.visibility_rounded
                      : AppIcons.visibility_off_rounded,
                  size: 20,
                  color: teal,
                ),
                onPressed: () => setState(() => hidden = !hidden),
              )
            : null,
        border: shape,
        enabledBorder: shape,
        focusedBorder: shape.copyWith(
          borderSide: const BorderSide(color: teal, width: 1.7),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.viewInsetsOf(context).bottom > 0;
    final loading = widget.busy || submitting;
    return AutofillGroup(
      child: PrimeIdentitySheet(
        children: [
          PrimeLoginIntro(onClose: widget.onClose),
          SizedBox(height: compact ? 14 : 22),
          field(secret: false),
          const SizedBox(height: 14),
          field(secret: true),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              style: TextButton.styleFrom(
                foregroundColor: teal,
                padding: const EdgeInsets.symmetric(horizontal: 4),
              ),
              onPressed: widget.onRecover,
              child: const PrimeText('Esqueci minha senha'),
            ),
          ),
          if (widget.error != null) ...[
            Semantics(liveRegion: true, child: widget.error!),
            const SizedBox(height: 12),
          ],
          DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(17),
              gradient: const LinearGradient(
                colors: [Color(0xff00696c), Color(0xff003943)],
              ),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x27004750),
                  blurRadius: 16,
                  offset: Offset(0, 6),
                ),
              ],
            ),
            child: FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: Colors.transparent,
                disabledBackgroundColor: Colors.transparent,
                foregroundColor: Colors.white,
                shadowColor: Colors.transparent,
                minimumSize: const Size(0, 56),
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 16,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(17),
                ),
              ),
              onPressed: loading ? null : submit,
              child: loading
                  ? SizedBox.square(
                      dimension: 22,
                      child: CircularProgressIndicator(
                        semanticsLabel: translateLabel('Entrando'),
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Flexible(
                          child: PrimeText(
                            'Entrar na Porto Prime',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                            ),
                          ),
                        ),
                        SizedBox(width: 12),
                        Icon(
                          Icons.arrow_forward_rounded,
                          size: 21,
                          color: Color(0xffffd579),
                        ),
                      ],
                    ),
            ),
          ),
          const SizedBox(height: 12),
          Center(
            child: Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                const PrimeText(
                  'Ainda não tem conta?',
                  style: TextStyle(color: Color(0xff4e666b), fontSize: 14),
                ),
                TextButton(
                  onPressed: widget.onCreate,
                  style: TextButton.styleFrom(foregroundColor: teal),
                  child: const PrimeText(
                    'Criar conta',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
          ),
          const Divider(color: Color(0xffe1ecea), height: 10),
          Center(
            child: TextButton.icon(
              onPressed: widget.onSupport,
              style: TextButton.styleFrom(
                foregroundColor: const Color(0xff486369),
              ),
              icon: const Icon(AppIcons.help, size: 17),
              label: const PrimeText(
                'Preciso de ajuda para entrar',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 13),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
