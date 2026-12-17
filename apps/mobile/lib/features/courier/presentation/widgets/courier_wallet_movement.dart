import 'package:flutter/material.dart';
import 'courier_pix_receipt.dart';

class CourierWalletMovement extends StatelessWidget {
  const CourierWalletMovement({super.key, required this.entry, this.withdrawal});
  final Map<String, dynamic> entry;
  final Map<String, dynamic>? withdrawal;

  String _money(double value) {
    final parts = value.abs().toStringAsFixed(2).split('.');
    return 'R\$ ${parts[0].replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+(?!\d))'), (m) => '${m[1]}.')},${parts[1]}';
  }
  String _date(dynamic value) {
    final date = DateTime.tryParse(value?.toString() ?? '')?.toLocal();
    if (date == null) return 'Data indisponível';
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(date.day)}/${two(date.month)}/${date.year} • ${two(date.hour)}:${two(date.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final amount = double.tryParse(entry['amount']?.toString() ?? '') ?? 0;
    final positive = amount >= 0;
    final reversal = entry['type'] == 'REVERSAL';
    final isWithdrawal = withdrawal != null && !reversal;
    final status = withdrawal?['status']?.toString() ?? '';
    final paid = isWithdrawal && status == 'PAID';
    final failed = isWithdrawal && const ['REJECTED', 'CANCELLED', 'CANCELED', 'FAILED'].contains(status);
    final pending = isWithdrawal && const ['PENDING', 'PROCESSING'].contains(status);
    final uri = courierReceiptUri(withdrawal?['receiptUrl']?.toString());
    final title = reversal ? 'Saldo devolvido' : isWithdrawal ? 'Saque Pix' : switch(entry['type']) {
      'DELIVERY_CREDIT' => 'Entrega concluída', 'BONUS_CREDIT' => 'Bônus recebido',
      'ADJUSTMENT_CREDIT' => 'Crédito na carteira', _ => 'Movimentação',
    };
    final label = reversal ? 'Devolvido à carteira' : paid ? 'Pago' : failed ? 'Encerrado'
      : pending ? 'Em processamento' : positive ? 'Entrada' : 'Saída';
    final tone = pending ? const Color(0xFF8C600C) : failed ? const Color(0xFF4E9495)
      : const Color(0xFF006B73);
    const ink = Color(0xFF00434D);
    return Container(margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFDCE7E2))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Container(padding: const EdgeInsets.all(11),
            decoration: BoxDecoration(color: tone.withValues(alpha: .08), borderRadius: BorderRadius.circular(14)),
            child: Icon(reversal ? Icons.undo_rounded : isWithdrawal ? Icons.north_east_rounded
              : Icons.south_west_rounded, size: 20, color: tone)),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: ink)),
            const SizedBox(height: 4), Text(_date(entry['createdAt']),
              style: const TextStyle(fontSize: 11, height: 1.4, color: Color(0xFF4E9495))),
          ])),
        ]),
        const SizedBox(height: 16),
        Text('${positive ? '+' : '−'} ${_money(amount)}', style: TextStyle(
          fontSize: 26, fontWeight: FontWeight.w800, letterSpacing: -.8,
          color: positive ? const Color(0xFF006B73) : ink)),
        const SizedBox(height: 10),
        Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
          decoration: BoxDecoration(color: tone.withValues(alpha: .07), borderRadius: BorderRadius.circular(30)),
          child: Text(label, style: TextStyle(color: tone, fontSize: 11, height: 1.4, fontWeight: FontWeight.w600))),
        if (paid) ...[
          const Padding(padding: EdgeInsets.only(top: 16, bottom: 6),
            child: Divider(height: 1, color: Color(0xFFECF2EF))),
          if (uri != null) SizedBox(width: double.infinity, child: TextButton.icon(
            onPressed: () => openCourierPixReceipt(context, uri.toString()),
            style: TextButton.styleFrom(foregroundColor: const Color(0xFF005563),
              alignment: Alignment.centerLeft, padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 0)),
            icon: const Icon(Icons.receipt_long_outlined, size: 19),
            label: const Text('Ver comprovante', style: TextStyle(fontWeight: FontWeight.w700)),
          )) else const Padding(padding: EdgeInsets.only(top: 8), child: Text(
            'Pagamento confirmado. Comprovante ainda não disponibilizado.',
            style: TextStyle(fontSize: 12, height: 1.5, color: Color(0xFF4E9495)))),
        ],
      ]),
    );
  }
}
