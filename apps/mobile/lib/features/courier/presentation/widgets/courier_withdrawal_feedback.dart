import 'package:flutter/material.dart';
import 'courier_pix_receipt.dart';

bool courierWithdrawalAcknowledged(String status) =>
    const ['PENDING', 'PROCESSING', 'PAID'].contains(status);

class CourierWithdrawalFeedback extends StatelessWidget {
  const CourierWithdrawalFeedback({super.key, required this.status, required this.amount,
    this.receiptUrl});
  final String status;
  final double? amount;
  final String? receiptUrl;

  String money(double value) {
    final parts = value.toStringAsFixed(2).split('.');
    final whole = parts[0].replaceAllMapped(
      RegExp(r'(\d)(?=(\d{3})+(?!\d))'), (m) => '${m[1]}.');
    return 'R\$ $whole,${parts[1]}';
  }

  @override
  Widget build(BuildContext context) {
    const ink = Color(0xFF00434D);
    const green = Color(0xFF005563);
    const gray = Color(0xFF587178);
    const gold = Color(0xFFB97519);
    final paid = status == 'PAID';
    final failed = const ['REJECTED', 'CANCELLED', 'FAILED'].contains(status);
    final pending = courierWithdrawalAcknowledged(status) && !paid;
    final receipt = Uri.tryParse(receiptUrl ?? '');
    final canViewReceipt = paid && receipt != null && receipt.scheme == 'https' && receipt.host.isNotEmpty;
    final accent = paid ? green : gold;
    final title = paid ? 'Pix processado!' : failed ? 'Saque não concluído'
      : pending ? 'Saque em\nprocessamento' : 'Consulte seu saque';
    final description = paid ? 'O pagamento foi confirmado. Consulte o comprovante da transferência.'
      : failed ? 'A transferência não foi concluída. Consulte o saldo e o histórico da carteira.'
      : pending ? 'Recebemos sua solicitação. Aguarde a confirmação do pagamento.'
      : 'Consulte sua carteira para verificar o status da solicitação.';
    final compact = MediaQuery.sizeOf(context).width < 360;
    final padding = compact ? 20.0 : 26.0;
    final titleSize = compact ? 25.0 : 29.0;

    Widget step(String label, bool complete) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(width: 24, height: 24,
        decoration: BoxDecoration(shape: BoxShape.circle, color: complete ? green : Colors.white,
          border: Border.all(color: complete ? green : const Color(0xFFDCE7E2), width: 1.5)),
        child: complete ? const Icon(Icons.check_rounded, color: Colors.white, size: 18) : null),
      const SizedBox(width: 16),
      Expanded(child: Text(label, style: TextStyle(fontSize: 15, height: 1.4,
        color: complete ? ink : const Color(0xFF00434D),
        fontWeight: complete ? FontWeight.w600 : FontWeight.w400))),
    ]);

    return Dialog(
      backgroundColor: Colors.white, surfaceTintColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: 460,
          maxHeight: MediaQuery.sizeOf(context).height * .90),
        child: SingleChildScrollView(padding: EdgeInsets.fromLTRB(padding, 26, padding, 14),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(width: 88, height: 88, padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(
                begin: Alignment.topLeft, end: Alignment.bottomRight,
                colors: paid ? [const Color(0xFFF5F8F6), const Color(0xFFDCE7E2)]
                  : [const Color(0xFFFAFCFA), const Color(0xFFFCECC4)])),
              child: Container(decoration: BoxDecoration(shape: BoxShape.circle,
                color: Colors.white.withValues(alpha: .45), border: Border.all(color: Colors.white, width: 1.5)),
                child: Icon(paid ? Icons.check_rounded : failed ? Icons.info_outline_rounded
                  : Icons.hourglass_empty_rounded, size: 36, color: accent))),
            const SizedBox(height: 18),
            Semantics(liveRegion: true, child: Text(title, textAlign: TextAlign.center,
              style: TextStyle(fontSize: titleSize, height: 1.10, letterSpacing: -.7,
                fontWeight: FontWeight.w800, color: ink))),
            const SizedBox(height: 14),
            Text(description, textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 15, height: 1.5, color: gray)),
            if (amount != null && amount!.isFinite && amount! > 0) ...[
              const SizedBox(height: 22),
              const Text('Valor do saque', style: TextStyle(fontSize: 14, color: gray)),
              const SizedBox(height: 5),
              Text(money(amount!), textAlign: TextAlign.center, style: const TextStyle(
                fontSize: 38, height: 1.2, letterSpacing: -1.2, fontWeight: FontWeight.w800, color: ink)),
            ],
            const SizedBox(height: 12),
            Container(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              decoration: BoxDecoration(color: paid ? const Color(0xFFF5F8F6) : const Color(0xFFFFFAEF),
                borderRadius: BorderRadius.circular(30)),
              child: Wrap(alignment: WrapAlignment.center, crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 7, runSpacing: 4, children: [
                  Icon(paid ? Icons.check_circle_outline : failed ? Icons.info_outline : Icons.schedule_rounded,
                    color: accent, size: 20),
                  Text(paid ? 'Concluído' : failed ? 'Não concluído' : pending ? 'Em análise' : 'Consultar status',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: accent)),
                ])),
            const Padding(padding: EdgeInsets.symmetric(vertical: 20),
              child: Divider(height: 1, color: Color(0xFFECF2EF))),
            if (pending || paid) ...[
              step('Solicitação recebida', true),
              Align(alignment: Alignment.centerLeft, child: Container(
                height: 20, width: 1.5, margin: const EdgeInsets.only(left: 11), color: const Color(0xFFDCE7E2))),
              step(paid ? 'Pagamento confirmado' : 'Transferência em processamento', paid),
            ] else step('Histórico disponível na carteira', false),
            const SizedBox(height: 24),
            Container(width: double.infinity, padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: const Color(0xFFF5F8F6), borderRadius: BorderRadius.circular(16)),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Padding(padding: EdgeInsets.only(top: 2),
                  child: Icon(Icons.info_outline_rounded, color: green, size: 23)),
                const SizedBox(width: 14),
                Expanded(child: Container(padding: const EdgeInsets.only(left: 14),
                  decoration: const BoxDecoration(border: Border(left: BorderSide(color: Color(0xFFC9D7D0)))),
                  child: Text(pending ? 'Você pode sair desta tela. A carteira será atualizada assim que o saque for concluído.'
                    : paid ? 'Transferência registrada na sua carteira.' : 'Consulte sua carteira para conferir os detalhes.',
                    style: const TextStyle(fontSize: 13, height: 1.5, color: gray)))),
              ])),
            const SizedBox(height: 24),
            SizedBox(width: double.infinity, child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: green, foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 17),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18))),
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Voltar à carteira', textAlign: TextAlign.center,
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)))),
            const SizedBox(height: 4),
            Tooltip(message: canViewReceipt ? 'Abrir comprovante' : 'Disponível após a confirmação e emissão do comprovante',
              child: TextButton(
                onPressed: !canViewReceipt ? null : () => openCourierPixReceipt(context, receipt.toString()),
                style: TextButton.styleFrom(foregroundColor: green, disabledForegroundColor: const Color(0xFF4E9495),
                  padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 16)),
                child: const Text('Ver comprovante', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)))),
          ])),
      ),
    );
  }
}
