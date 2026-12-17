// Porto Prime | Recuperação por e-mail v1.
import 'package:flutter/material.dart';

class PasswordRecoveryForm extends StatefulWidget {
  const PasswordRecoveryForm({
    super.key, required this.requestCode, required this.savePassword,
  });

  final Future<Map<String, dynamic>> Function(String) requestCode;
  final Future<void> Function(String, String) savePassword;

  @override
  State<PasswordRecoveryForm> createState() => _PasswordRecoveryFormState();
}

class _PasswordRecoveryFormState extends State<PasswordRecoveryForm> {
  static const ink = Color(0xff102b44);
  static const teal = Color(0xff00675f);
  final email = TextEditingController();
  final code = TextEditingController();
  final password = TextEditingController();
  final confirm = TextEditingController();
  bool second = false, busy = false, hide = true;
  String? message, error;
  String lastAddress = '';
  DateTime? nextRequest;

  @override
  void dispose() {
    for (final field in [email, code, password, confirm]) {
      field.dispose();
    }
    super.dispose();
  }

  bool get active => mounted && ModalRoute.of(context)?.isCurrent == true;

  void changeStep(bool next) {
    if (busy) return;
    FocusScope.of(context).unfocus();
    code.clear();
    password.clear();
    confirm.clear();
    setState(() {
      second = next;
      hide = true;
      message = null;
      error = null;
    });
  }

  void problem(String text) => setState(() => error = text);

  Future<void> send() async {
    if (busy || !active) return;
    final address = email.text.trim().toLowerCase();
    if (address.length > 254 || !RegExp(r'^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$').hasMatch(address)) {
      problem('Digite um e-mail válido.');
      return;
    }
    if (address == lastAddress && nextRequest != null) {
      final seconds = nextRequest!.difference(DateTime.now()).inSeconds;
      if (seconds >= 0) {
        problem('Aguarde mais ' + (seconds + 1).toString() + ' s para pedir outro código.');
        return;
      }
    }
    FocusScope.of(context).unfocus();
    setState(() { busy = true; error = null; message = null; });
    try {
      final result = await widget.requestCode(address);
      if (!active) return;
      if (result['success'] != true || result['recovery'] != 'email-code-v1') {
        problem('O servidor precisa da atualização de recuperação por e-mail.');
        return;
      }
      lastAddress = address;
      nextRequest = DateTime.now().add(const Duration(minutes: 1));
      code.clear();
      setState(() {
        second = true;
        message = 'Se a conta existir, o código chegará em ' + address +
            '. Verifique também a pasta de spam. O código vale por 15 minutos.';
      });
    } catch (e) {
      if (active) {
        problem(e.toString().contains('Aguarde')
          ? 'Muitas tentativas. Aguarde alguns minutos.'
          : 'Não foi possível confirmar o envio. Verifique sua conexão e tente novamente.');
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> save() async {
    if (busy || !active) return;
    final key = code.text.toUpperCase().replaceAll(RegExp(r'[\s-]'), '');
    final value = password.text;
    if (!RegExp(r'^[A-HJ-NP-Z2-9]{16}$').hasMatch(key)) {
      problem('Cole o código de 16 caracteres que chegou por e-mail.');
      return;
    }
    if (value.length < 8 || value.length > 128 || value.trim().isEmpty) {
      problem('Use uma senha de 8 a 128 caracteres.');
      return;
    }
    if (confirm.text != value) {
      problem('As senhas não coincidem.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() { busy = true; error = null; });
    try {
      await widget.savePassword(key, value);
      if (active) Navigator.of(context).pop<bool>(true);
    } catch (e) {
      if (!active) return;
      final reason = e.toString();
      problem(reason.contains('inválido') || reason.contains('expirado')
          ? 'Código inválido ou expirado. Use o mais recente ou peça outro.'
          : reason.contains('Aguarde')
          ? 'Muitas tentativas. Aguarde alguns minutos.'
          : 'Não foi possível atualizar a senha. Tente novamente.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget input(TextEditingController control, String label, IconData icon,
      {bool secret = false, bool otp = false, bool mail = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        key: ObjectKey(control), controller: control, enabled: !busy,
        autocorrect: false, enableSuggestions: false,
        obscureText: secret && hide,
        autofillHints: mail ? const [AutofillHints.email] :
          otp ? const [AutofillHints.oneTimeCode] : const [AutofillHints.newPassword],
        scrollPadding: const EdgeInsets.all(72),
        textCapitalization: otp ? TextCapitalization.characters : TextCapitalization.none,
        keyboardType: mail ? TextInputType.emailAddress :
          secret ? TextInputType.visiblePassword : TextInputType.text,
        textInputAction: mail || control == confirm ? TextInputAction.done : TextInputAction.next,
        onSubmitted: mail ? (_) { send(); } : control == confirm ? (_) { save(); } : null,
        decoration: InputDecoration(
          filled: true, fillColor: const Color(0xfff2f7f7),
          labelText: label, hintText: otp ? 'XXXX-XXXX-XXXX-XXXX' : null,
          prefixIcon: Icon(icon, color: teal, size: 21),
          suffixIcon: control == password ? IconButton(
            tooltip: hide ? 'Mostrar senhas' : 'Ocultar senhas',
            onPressed: () => setState(() => hide = !hide),
            icon: Icon(hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
          ) : null,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16), borderSide: BorderSide.none),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      Row(children: [
        const CircleAvatar(backgroundColor: Color(0xffe1f4ef),
          child: Icon(Icons.lock_reset_rounded, color: teal)),
        const SizedBox(width: 12),
        Expanded(child: Text(second ? 'Crie sua nova senha' : 'Redefina sua senha',
          style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, color: ink))),
        IconButton(tooltip: 'Fechar', onPressed: () {
          if (active) Navigator.pop(context);
        }, icon: const Icon(Icons.close_rounded, color: ink)),
      ]),
      const SizedBox(height: 12),
      Text(message ?? (second ? 'Cole o código do e-mail e escolha uma senha com pelo menos 8 caracteres.'
          : 'Informe o e-mail da sua conta para receber um código de uso único.'),
        style: const TextStyle(color: Color(0xff425c6f), height: 1.45, fontSize: 14)),
      const SizedBox(height: 18),
      if (!second) input(email, 'E-mail da conta', Icons.alternate_email, mail: true)
      else ...[
        input(code, 'Código do e-mail', Icons.pin_outlined, otp: true),
        input(password, 'Nova senha', Icons.lock_outline, secret: true),
        input(confirm, 'Confirme a nova senha', Icons.lock_outline, secret: true),
      ],
      if (error != null) Padding(padding: const EdgeInsets.only(bottom: 12),
        child: Semantics(liveRegion: true, child: Text(error!,
          style: const TextStyle(color: Color(0xffa72a32), fontWeight: FontWeight.w600)))),
      FilledButton(
        onPressed: busy ? null : (second ? save : send),
        style: FilledButton.styleFrom(backgroundColor: teal,
          padding: const EdgeInsets.symmetric(vertical: 16)),
        child: busy ? const SizedBox.square(dimension: 22,
          child: CircularProgressIndicator(strokeWidth: 2))
          : Text(second ? 'Salvar nova senha' : 'Enviar código'),
      ),
      if (second && lastAddress.isNotEmpty)
        TextButton(onPressed: busy ? null : send, child: const Text('Reenviar código')),
      TextButton(onPressed: busy ? null : () => changeStep(!second),
        child: Text(second ? 'Informar outro e-mail' : 'Já tenho um código')),
    ]);
  }
}
