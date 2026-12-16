import '../../../../core/localization/prime_localization.dart';
import 'package:flutter/material.dart';
import '../../../../core/state/app_state.dart';
import '../../../../core/theme/app_icons.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/prime_ui.dart';

/// Etapa isolada: a tela de devolucao original nao e modificada.
class CourierPickupVerificationPage extends StatelessWidget {
  const CourierPickupVerificationPage({super.key, required this.order});

  final Map<String, dynamic> order;

  @override
  Widget build(BuildContext context) {
    final cancellation = order['cancellation'];
    final details = cancellation is Map ? cancellation : const <String, dynamic>{};
    final orderId = order['id']?.toString() ?? '';
    final number = orderId.length > 8
        ? orderId.substring(orderId.length - 8).toUpperCase()
        : orderId.toUpperCase();
    final fee = double.tryParse(details['fee']?.toString() ?? '') ?? 0;

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: const PrimeText('Cancelamento em conferência'),
        actions: [
          IconButton(
            tooltip: 'Atualizar situação',
            icon: const Icon(AppIcons.refresh),
            onPressed: () => AppState.instance.refreshCourier(),
          ),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => AppState.instance.refreshCourier(),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 600),
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
                children: [
                  Container(
                    padding: const EdgeInsets.all(24),
                    decoration: BoxDecoration(
                      color: AppColors.ocean900,
                      borderRadius: BorderRadius.circular(AppRadius.xl),
                    ),
                    child: const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(AppIcons.clock, color: Colors.white, size: 32),
                        SizedBox(height: 16),
                        PrimeText(
                          'Pedido cancelado. Aguardando conferência.',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 25,
                            height: 1.25,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        SizedBox(height: 12),
                        PrimeText(
                          'A distribuidora verificará se os produtos foram retirados. '
                          'Caso seja necessário devolver os itens, o aplicativo '
                          'ativará a etapa de retorno automaticamente.',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 13,
                            height: 1.55,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(AppRadius.lg),
                      border: Border.all(color: AppColors.stroke),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const PrimeText(
                          'REPASSE TEMPORARIAMENTE BLOQUEADO',
                          style: TextStyle(
                            color: AppColors.ocean700,
                            fontWeight: FontWeight.w800,
                            fontSize: 11,
                          ),
                        ),
                        const SizedBox(height: 10),
                        PrimeText(
                          'R\$ ${fee.toStringAsFixed(2).replaceAll('.', ',')}',
                          style: const TextStyle(
                            color: AppColors.ocean900,
                            fontSize: 28,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 10),
                        const PrimeText(
                          'O valor só será liberado após o Admin confirmar '
                          'que não houve retirada, ou após a devolução dos '
                          'produtos e conferência pela loja.',
                          style: TextStyle(
                            color: AppColors.muted,
                            fontSize: 13,
                            height: 1.55,
                          ),
                        ),
                        const SizedBox(height: 14),
                        PrimeText(
                          'Pedido #$number',
                          style: const TextStyle(
                            color: AppColors.muted,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: () => AppState.instance.refreshCourier(),
                    icon: const Icon(AppIcons.refresh),
                    label: const PrimeText('Atualizar situação'),
                  ),
                  const SizedBox(height: 10),
                  const PrimeText(
                    'Você permanece nesta operação até a decisão da loja. '
                    'Não aceite outra entrega enquanto houver pendência.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppColors.muted,
                      fontSize: 12,
                      height: 1.5,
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
