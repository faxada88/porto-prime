import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/state/app_state.dart';

/// Live, read-only Pix receipt. Always uses the authenticated wallet as source
/// of truth; approval never implies that a bank transfer has been completed.
class CourierWithdrawalLiveSheet extends StatefulWidget {
  const CourierWithdrawalLiveSheet({
    super.key,
    required this.withdrawalId,
    required this.initialStatus,
    required this.initialAmount,
  });

  final String withdrawalId;
  final String initialStatus;
  final double? initialAmount;

  @override
  State<CourierWithdrawalLiveSheet> createState() => _CourierWithdrawalLiveSheetState();
}

class _CourierWithdrawalLiveSheetState extends State<CourierWithdrawalLiveSheet> {
  static const _navy = Color(0xFF143B43);
  static const _teal = Color(0xFF087C75);
  static const _muted = Color(0xFF718589);
  static const _border = Color(0xFFE5ECEC);

  Timer? _fallback;
  late final String? _ownerId;
  bool _fetching = false;

  @override
  void initState() {
    super.initState();
    _ownerId = AppState.instance.user?['id']?.toString();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh());
    // WebSocket delivers immediate changes; polling is only a recovery path
    // for a missed event, an interrupted connection, or resumed device.
    _fallback = Timer.periodic(const Duration(seconds: 15), (_) => _refresh());
  }

  Future<void> _refresh() async {
    final state = AppState.instance;
    if (!mounted || _fetching || !state.isCourier ||
        state.user?['id']?.toString() != _ownerId) {
      return;
    }
    _fetching = true;
    try {
      await state.loadWallet();
    } catch (_) {
      // Keep the last server-verified status when connectivity is unavailable.
    } finally {
      _fetching = false;
    }
  }

  @override
  void dispose() {
    _fallback?.cancel();
    super.dispose();
  }

  String _currency(double value) =>
      r'R$ ' + value.toStringAsFixed(2).replaceAll('.', ',');

  Map<String, dynamic>? _record(AppState state) {
    if (!state.isCourier || state.user?['id']?.toString() != _ownerId) return null;
    for (final entry in state.withdrawals) {
      if (entry is Map && entry['id']?.toString() == widget.withdrawalId) {
        return Map<String, dynamic>.from(entry);
      }
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: AppState.instance,
      builder: (context, _) {
        final state = AppState.instance;
        final sameUser = state.isCourier && state.user?['id']?.toString() == _ownerId;
        final record = _record(state);
        final status = !sameUser ? 'UNAVAILABLE' :
            (record?['status']?.toString() ?? widget.initialStatus);
        final amount = double.tryParse(record?['amount']?.toString() ?? '') ??
            widget.initialAmount ?? 0;
        final message = (record?['courierMessage'] ?? '').toString().trim();
        final isPaid = status == 'PAID';
        final isApproved = status == 'PROCESSING';
        final isRejected = status == 'REJECTED' || status == 'CANCELED';
        final heading = switch (status) {
          'PAID' => 'Pix confirmado!',
          'PROCESSING' => 'Saque aprovado',
          'PENDING' => 'Saque solicitado',
          'REJECTED' => 'Solicitação rejeitada',
          'CANCELED' => 'Saque cancelado',
          _ => 'Acompanhamento do saque',
        };
        final subtitle = switch (status) {
          'PAID' => 'O financeiro confirmou o pagamento. Confira o crédito na conta indicada.',
          'PROCESSING' => 'Seu saque foi aprovado. O Pix ainda não foi confirmado.',
          'PENDING' => 'Recebemos sua solicitação. A equipe financeira fará a conferência.',
          'REJECTED' => 'A solicitação foi rejeitada. Consulte a mensagem do financeiro.',
          'CANCELED' => 'Esta solicitação foi cancelada.',
          _ => 'Conecte-se para consultar os dados atualizados do saque.',
        };
        final receiptText = record?['receiptUrl']?.toString() ?? '';
        final receipt = Uri.tryParse(receiptText);
        final validReceipt = isPaid && receipt != null &&
            receipt.scheme == 'https' && receipt.host.isNotEmpty &&
            receipt.userInfo.isEmpty;

        return Dialog(
          insetPadding: const EdgeInsets.symmetric(horizontal: 15, vertical: 20),
          backgroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          elevation: 14,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
          clipBehavior: Clip.antiAlias,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: 465,
              maxHeight: MediaQuery.sizeOf(context).height * .88),
            child: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 26, 24, 22),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Row(children: [
                    const Icon(Icons.account_balance_wallet_outlined,
                      color: _teal, size: 20),
                    const SizedBox(width: 9),
                    const Expanded(child: Text('PORTO PRIME  /  CARTEIRA',
                      style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w800,
                        letterSpacing: 1.0, color: _navy))),
                    IconButton(
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded, color: _muted),
                      tooltip: 'Fechar detalhes'),
                  ]),
                  const SizedBox(height: 20),
                  Container(
                    width: 82, height: 82,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: isRejected ? const Color(0xFFFFF2EA)
                          : isPaid ? const Color(0xFFE5F8F0)
                          : const Color(0xFFEAF6F6)),
                    child: Icon(
                      isRejected ? Icons.info_outline_rounded :
                      isPaid ? Icons.check_circle_rounded :
                      isApproved ? Icons.schedule_rounded :
                      Icons.receipt_long_rounded,
                      size: 43,
                      color: isRejected ? const Color(0xFFB35B30) : _teal)),
                  const SizedBox(height: 18),
                  Text(heading, textAlign: TextAlign.center,
                    style: const TextStyle(color: _navy, fontSize: 24,
                      fontFamily: 'Manrope', fontWeight: FontWeight.w800,
                      letterSpacing: -.6)),
                  const SizedBox(height: 8),
                  Text(subtitle, textAlign: TextAlign.center,
                    style: const TextStyle(color: _muted, fontSize: 12.5,
                      height: 1.55)),
                  const SizedBox(height: 22),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(vertical: 19, horizontal: 20),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF3F8F7),
                      borderRadius: BorderRadius.circular(17),
                      border: Border.all(color: _border)),
                    child: Column(children: [
                      const Text('VALOR DO SAQUE', style: TextStyle(
                        color: _muted, letterSpacing: 1.1,
                        fontSize: 10, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 6),
                      Text(_currency(amount), style: const TextStyle(
                        color: _navy, fontSize: 32,
                        fontFamily: 'Manrope', fontWeight: FontWeight.w800)),
                      const SizedBox(height: 5),
                      Text('#${widget.withdrawalId.length > 8 ? widget.withdrawalId.substring(widget.withdrawalId.length - 8).toUpperCase() : widget.withdrawalId}',
                        style: const TextStyle(color: _muted, fontSize: 10)),
                    ]),
                  ),
                  const SizedBox(height: 22),
                  _StepRow(label: 'Solicitação recebida', done: true,
                    active: status == 'PENDING'),
                  _StepRow(label: isRejected ? 'Análise concluída' : 'Saque aprovado',
                    done: isApproved || isPaid || isRejected,
                    active: isApproved),
                  _StepRow(label: isRejected ? 'Solicitação encerrada' : 'Pix confirmado',
                    done: isPaid || isRejected, active: false, last: true),
                  if (message.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(14),
                        color: const Color(0xFFF0F8F5),
                        border: Border.all(color: const Color(0xFFD8E9E3))),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(children: [
                            Icon(Icons.mark_chat_read_outlined,
                              size: 17, color: _teal),
                            SizedBox(width: 8),
                            Text('Mensagem do financeiro', style: TextStyle(
                              fontSize: 12, color: _navy,
                              fontWeight: FontWeight.w800)),
                          ]),
                          const SizedBox(height: 8),
                          Text(message, style: const TextStyle(
                            color: _navy, fontSize: 12.5, height: 1.55)),
                        ]),
                    ),
                  ],
                  const SizedBox(height: 22),
                  SizedBox(
                    width: double.infinity, height: 52,
                    child: FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: _teal, foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14))),
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Voltar à carteira',
                        style: TextStyle(fontWeight: FontWeight.w800)),
                    ),
                  ),
                  if (validReceipt) ...[
                    const SizedBox(height: 7),
                    TextButton.icon(
                      onPressed: () async {
                        final ok = await launchUrl(receipt,
                            mode: LaunchMode.externalApplication);
                        if (!ok && context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content:
                              Text('Não foi possível abrir o comprovante.')));
                        }
                      },
                      icon: const Icon(Icons.open_in_new_rounded, size: 17),
                      label: const Text('Ver comprovante da transferência'),
                    ),
                  ],
                  const SizedBox(height: 6),
                  const Text('Atualizado pelo financeiro em tempo real',
                    style: TextStyle(fontSize: 10, color: _muted)),
                ]),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _StepRow extends StatelessWidget {
  const _StepRow({required this.label, required this.done,
    required this.active, this.last = false});
  final String label;
  final bool done, active, last;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 9),
    child: Row(children: [
      Container(width: 25, height: 25,
        decoration: BoxDecoration(shape: BoxShape.circle,
          color: done ? const Color(0xFF087C75) :
              active ? const Color(0xFFE2F2EF) : const Color(0xFFF0F3F3)),
        child: Icon(done ? Icons.check_rounded :
          active ? Icons.more_horiz_rounded : Icons.circle_outlined,
          size: 15, color: done ? Colors.white : const Color(0xFF78928F))),
      const SizedBox(width: 11),
      Expanded(child: Text(label, style: TextStyle(
        color: done ? const Color(0xFF143B43) : const Color(0xFF819393),
        fontSize: 12.5, fontWeight: done ? FontWeight.w700 : FontWeight.w500))),
      if (active) const Text('EM ANDAMENTO', style: TextStyle(
        color: Color(0xFF087C75), fontSize: 9, fontWeight: FontWeight.w800)),
    ]),
  );
}
