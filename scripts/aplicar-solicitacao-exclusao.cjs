const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve('apps/mobile/lib/features/support/presentation/pages/support_page.dart');
const source = fs.readFileSync(file, 'utf8');
const newline = source.includes('\r\n') ? '\r\n' : '\n';
const method = "  bool _requestingDeletion = false;\n  String? _deletionRequestId;\n\n  Future<void> _requestAccountDeletion() async {\n    if (_requestingDeletion) return;\n    setState(() => _requestingDeletion = true);\n    try {\n      final confirmed = await showDialog<bool>(\n        context: context,\n        builder: (dialogContext) => AlertDialog(\n          title: const Text('Solicitar exclusão da conta?'),\n          content: const Text(\n            'Sua solicitação de exclusão da conta e dos dados associados será enviada '\n            'à equipe Porto Prime. Você pode acompanhar a resposta em Ajuda e suporte. '\n            'Também pode entrar em contato pelo e-mail portoprimedelivery@gmail.com.',\n          ),\n          actions: [\n            TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: const Text('Voltar')),\n            FilledButton(onPressed: () => Navigator.pop(dialogContext, true), child: const Text('Enviar solicitação')),\n          ],\n        ),\n      );\n      if (!mounted || confirmed != true) return;\n      _deletionRequestId ??= _requestId();\n      final result = await AppState.instance.api.request('POST', '/support/threads', body: {\n        'category': 'Outros assuntos',\n        'subject': 'Solicitação de exclusão de conta',\n        'text': 'Solicito a exclusão da minha conta Porto Prime Delivery e dos dados pessoais associados.',\n        'requestId': _deletionRequestId,\n      });\n      final id = result['id'];\n      if (id is! String || id.isEmpty) throw const FormatException('Protocolo ausente');\n      if (!mounted) return;\n      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Solicitação de exclusão registrada.')));\n      await _open(id);\n    } catch (_) {\n      if (!mounted) return;\n      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(\n        content: Text('Não foi possível confirmar o protocolo. Confira seus atendimentos ou tente novamente.'),\n      ));\n    } finally {\n      if (mounted) setState(() => _requestingDeletion = false);\n    }\n  }\n\n";
const button = "          if (widget.orderId == null)\n            TextButton.icon(\n              onPressed: _requestingDeletion ? null : _requestAccountDeletion,\n              icon: const Icon(Icons.person_remove_outlined),\n              label: const Text('Solicitar exclusão da conta'),\n            ),\n";
function install() {
  if (source.includes('_requestAccountDeletion') && source.includes(button.trim().replaceAll('\n',newline))) {
    console.log('Solicitação de exclusão já instalada.'); return;
  }
  const start = [...source.matchAll(/^  Future<void> _new\(\) async \{/gm)];
  const action = [...source.matchAll(/^\s*FilledButton\.icon\(onPressed:_categories\.isEmpty[^\r\n]+$/gm)];
  if (start.length !== 1 || action.length !== 1 || source.includes('_requestAccountDeletion')) {
    throw new Error('Tela de suporte local diferente da esperada. Arquivo preservado.');
  }
  const position = action[0].index + action[0][0].length;
  const updated = source.slice(0, start[0].index) + method.replaceAll('\n',newline)
    + source.slice(start[0].index, position) + newline + button.trimEnd().replaceAll('\n',newline)
    + source.slice(position);
  const tmp = file + '.exclusao-' + process.pid;
  try {
    fs.writeFileSync(tmp, updated, { flag: 'wx' });
    fs.renameSync(tmp,file);
  } finally { fs.rmSync(tmp, {force:true}); }
  console.log('Instalado em Ajuda e suporte: Solicitar exclusão da conta.');
}
install();
