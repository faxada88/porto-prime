import '../../../../core/localization/prime_localization.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/theme/app_theme.dart';

/// Selection stays in Flutter. Stripe owns all card/wallet/boleto fields.
class NativePaymentChoices extends StatelessWidget {
 const NativePaymentChoices({super.key,required this.methods,required this.onSelect});
 final Set<String> methods;
 final ValueChanged<String> onSelect;
 @override Widget build(BuildContext context)=>SafeArea(top:false,child:SingleChildScrollView(
  padding:const EdgeInsets.fromLTRB(22,12,22,24),
  child:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.stretch,children:[
   Center(child:Container(width:40,height:4,decoration:BoxDecoration(color:AppColors.strokeStrong,borderRadius:BorderRadius.circular(8)))),
   const SizedBox(height:22),
   Row(children:[const Expanded(child:PrimeText('Como você quer pagar?',style:TextStyle(fontSize:23,fontWeight:FontWeight.w800,letterSpacing:-.5))),IconButton(tooltip: translateLabel('Fechar formas de pagamento'),onPressed:()=>Navigator.pop(context),icon:const Icon(Icons.close_rounded))]),
   const SizedBox(height:6),
   const PrimeText('Escolha com tranquilidade. O pagamento acontece dentro do aplicativo.',style:TextStyle(color:AppColors.muted,fontSize:13,height:1.5)),
   const SizedBox(height:20),
   if(methods.contains('pix'))_choice('pix','Pix','QR Code e Copia e Cola, sem login no Google.',Icons.qr_code_2_rounded,true),
   if(methods.contains('card'))_choice('card','Cartão','Crédito ou débito no formulário seguro do Stripe.',Icons.credit_card_rounded,false),
   if(methods.contains('card')||methods.contains('link'))_choice('wallet','Carteiras digitais','Google Pay, Apple Pay e Link, quando compatíveis.',Icons.account_balance_wallet_outlined,false),

   const SizedBox(height:10),
   const PrimeText('Carteiras são opcionais. Você pode pagar com cartão ou Pix sem entrar em uma conta Google.',textAlign:TextAlign.center,style:TextStyle(fontSize:11,height:1.5,color:AppColors.muted)),
  ]),
 ));
 Widget _choice(String value,String title,String subtitle,IconData icon,bool featured)=>Padding(
  padding:const EdgeInsets.only(bottom:10),child:Material(
   color:featured?AppColors.ocean50:Colors.white,borderRadius:BorderRadius.circular(18),
   child:InkWell(borderRadius:BorderRadius.circular(18),onTap:()=>onSelect(value),
    child:Container(padding:const EdgeInsets.all(16),decoration:BoxDecoration(border:Border.all(color:featured?AppColors.strokeStrong:AppColors.stroke),borderRadius:BorderRadius.circular(18)),
     child:Row(crossAxisAlignment:CrossAxisAlignment.center,children:[
      Icon(icon,size:26,color:AppColors.ocean700),const SizedBox(width:14),
      Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
       PrimeText(title,style:const TextStyle(fontWeight:FontWeight.w800,fontSize:15)),const SizedBox(height:4),
       PrimeText(subtitle,style:const TextStyle(color:AppColors.muted,fontSize:12,height:1.5)),
      ])),const SizedBox(width:8),const Icon(Icons.chevron_right_rounded,size:20,color:AppColors.muted),
     ])),
   ),
  ),
 );
}

/// Pix presentation only: the existing backend creates/recovers the charge,
/// and the existing verification callback is the single payment authority.
class NativePixModal extends StatefulWidget {
  const NativePixModal({
    super.key,
    required this.load,
    required this.verify,
   required this.paymentUpdates, required this.isConfirmed});

  final Future<Map<String, dynamic>> Function() load;
  final Future<bool> Function() verify;

  final Listenable paymentUpdates;
 final bool Function() isConfirmed;
 @override
  State<NativePixModal> createState() => _NativePixModalState();
}

class _NativePixModalState extends State<NativePixModal>
    with WidgetsBindingObserver {
  Map<String, dynamic>? _pix;
  String? _error;
  String? _verifyFeedback;
  bool _loading = true;
  bool _checking = false;
  bool _closing = false;
  bool _foreground = true;
  bool _copied = false;
  bool _awaiting = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);widget.paymentUpdates.addListener(_onPaymentChanged);
    _load();
    _timer = Timer.periodic(const Duration(seconds: 2), (_) {
      if (_foreground) _check();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    widget.paymentUpdates.removeListener(_onPaymentChanged);WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) _check();
  }

  void _onPaymentChanged(){
  if(!mounted)return;
  if(widget.isConfirmed())_paid();
 }
 void _paid() {
    if (_closing || !mounted) return;
    _closing = true;
    _timer?.cancel();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) Navigator.pop(context, true);
    });
  }

  Future<void> _load() async {
    try {
      final result = await widget.load();
      if (!mounted) return;
      if (result['paid'] == true) {
        _paid();
        return;
      }
      setState(() {
        _pix = result['pix'] is Map
            ? Map<String, dynamic>.from(result['pix'] as Map)
            : null;
        _error = null;
        _loading = false;
        _awaiting = true;
        _copied = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  void _checkNow() {
    if (_loading || _closing || !mounted) return;
    setState(() => _verifyFeedback = 'Consultando Stripe\u2026');
    if (!_checking) _check();
  }

  Future<void> _check() async {
    if (_checking || _loading || _closing || !mounted) return;
    setState(() => _checking = true);
    try {
      if (await widget.verify()) {
        _paid();
      } else if (mounted && _awaiting) {
        setState(() {
        _error = null;
        if (_verifyFeedback != null) _verifyFeedback = 'Pix ainda n\u00e3o confirmado \u00b7 verificar';
      });
      }
    } catch (_) {
      if (_verifyFeedback != null) _verifyFeedback = 'Falha na consulta \u00b7 verificar novamente';
      if (mounted) {
        setState(() {
          _error = 'Não foi possível verificar agora. Se já pagou, não pague novamente.';
        });
      }
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  Future<void> _copy() async {
    final code = (_pix?['data'] ?? '').toString();
    if (code.isEmpty) return;
    try {
      await Clipboard.setData(ClipboardData(text: code));
      if (mounted) setState(() => _copied = true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'Não foi possível copiar. Selecione o código exibido para copiar manualmente.';
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final image = (_pix?['imageUrl'] ?? '').toString();
    final code = (_pix?['data'] ?? '').toString();
    final expiry = (_pix?['expiresAt'] as num?)?.toInt();
    final expires = expiry == null
        ? null
        : DateTime.fromMillisecondsSinceEpoch(expiry * 1000).toLocal();
    final expired = expires != null && DateTime.now().isAfter(expires);
    final canCopy = code.isNotEmpty && !expired && !_loading;

    return SafeArea(
      top: false,
      child: Column(
        children: [
          const SizedBox(height: 10),
          Center(
            child: Container(
              width: 40,
              height: 5,
              decoration: BoxDecoration(
                color: const Color(0xFFD7E3E4),
                borderRadius: BorderRadius.circular(50),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(22, 14, 16, 10),
            child: Row(
              children: [
                Container(
                  width: 46,
                  height: 46,
                  decoration: BoxDecoration(
                    color: const Color(0xFFE6F6F1),
                    borderRadius: BorderRadius.circular(15),
                  ),
                  child: const Icon(Icons.qr_code_2_rounded,
                      color: AppColors.ocean700, size: 27),
                ),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      PrimeText(
                        'Pagar com Pix',
                        style: TextStyle(
                          fontSize: 21,
                          fontWeight: FontWeight.w800,
                          color: AppColors.ocean900,
                          letterSpacing: -.6,
                        ),
                      ),
                      SizedBox(height: 2),
                      PrimeText(
                        'Seguro, rápido e sem complicação',
                        style: TextStyle(fontSize: 11, color: AppColors.muted),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: translateLabel('Fechar Pix'),
                  onPressed: () => Navigator.pop(context, false),
                  icon: const Icon(Icons.close_rounded,
                      color: AppColors.ink, size: 23),
                ),
              ],
            ),
          ),
          const Divider(height: 1, color: AppColors.stroke),
          Expanded(
            child: SingleChildScrollView(
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(22, 19, 22, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const _PixStatusBanner(),
                  const SizedBox(height: 18),
                  if (_loading) ...[
                    const SizedBox(height: 66),
                    const Center(
                      child: CircularProgressIndicator(
                          color: AppColors.ocean700),
                    ),
                    const SizedBox(height: 18),
                    const PrimeText(
                      'Preparando seu Pix…',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.ocean900,
                      ),
                    ),
                    const SizedBox(height: 6),
                    const PrimeText(
                      'Os dados são gerados com segurança pela Stripe.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12, color: AppColors.muted),
                    ),
                    const SizedBox(height: 72),
                  ] else if (code.isNotEmpty) ...[
                    Center(
                      child: Container(
                        constraints: const BoxConstraints(maxWidth: 320),
                        padding: const EdgeInsets.fromLTRB(16, 16, 16, 13),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(26),
                          border: Border.all(color: AppColors.stroke),
                          boxShadow: [
                            BoxShadow(
                              color: AppColors.ocean900.withValues(alpha: .07),
                              blurRadius: 28,
                              offset: const Offset(0, 12),
                            ),
                          ],
                        ),
                        child: Column(
                          children: [
                            if (image.isNotEmpty && !expired)
                              Image.network(
                                image,
                                width: 210,
                                height: 210,
                                fit: BoxFit.contain,
                                loadingBuilder: (ctx, child, progress) {
                                  if (progress == null) return child;
                                  return const SizedBox(
                                    width: 210,
                                    height: 210,
                                    child: Center(
                                      child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                          color: AppColors.ocean700),
                                    ),
                                  );
                                },
                                errorBuilder: (_, error, stack) =>
                                    const _PixQrFallback(),
                              )
                            else
                              const _PixQrFallback(),
                            const SizedBox(height: 10),
                            PrimeText(
                              expired
                                  ? 'Este código expirou'
                                  : 'Escaneie pelo aplicativo do banco',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: expired
                                    ? AppColors.danger
                                    : AppColors.ocean900,
                              ),
                            ),
                            if (expires != null) ...[
                              const SizedBox(height: 5),
                              PrimeText(
                                expired
                                    ? 'Verifique antes de gerar outro Pix.'
                                    : 'Válido até ${expires.hour.toString().padLeft(2, '0')}:${expires.minute.toString().padLeft(2, '0')}',
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: AppColors.muted,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 18),
                    const PrimeText(
                      'Ou use o Pix Copia e Cola',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ocean900,
                      ),
                    ),
                    const SizedBox(height: 7),
                    const PrimeText(
                      'É mais fácil quando você está pagando no mesmo celular.',
                      style: TextStyle(
                          fontSize: 12, color: AppColors.muted, height: 1.45),
                    ),
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1F6F7),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.stroke),
                      ),
                      child: SelectableText(
                        code,
                        maxLines: 3,
                        style: const TextStyle(
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: AppColors.ocean900,
                          height: 1.5,
                        ),
                      ),
                    ),
                  ] else if (_error == null) ...[
                    const SizedBox(height: 45),
                    const Center(
                      child: Icon(Icons.hourglass_top_rounded,
                          size: 42, color: AppColors.ocean700),
                    ),
                    const SizedBox(height: 14),
                    const PrimeText(
                      'Aguardando confirmação do pagamento',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 14,
                          color: AppColors.ocean900),
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(13),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF1ED),
                        borderRadius: BorderRadius.circular(15),
                      ),
                      child: PrimeText(
                        _error!,
                        style: const TextStyle(
                            color: AppColors.danger,
                            fontSize: 12,
                            height: 1.45),
                      ),
                    ),
                  ],
                  if (!_loading && (_error != null || expired)) ...[
                    const SizedBox(height: 12),
                    TextButton.icon(
                      onPressed: () {
                        setState(() => _loading = true);
                        _load();
                      },
                      icon: const Icon(Icons.refresh_rounded),
                      label: const PrimeText('Recuperar ou atualizar Pix'),
                    ),
                  ],
                  const SizedBox(height: 19),
                  const _PixPaymentSteps(),
                  const SizedBox(height: 18),
                  const Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(Icons.shield_outlined,
                          size: 16, color: AppColors.muted),
                      SizedBox(width: 8),
                      Expanded(
                        child: PrimeText(
                          'Gerar o Pix não conclui a compra. O pedido só é liberado depois da confirmação pelo servidor.',
                          style: TextStyle(
                            color: AppColors.muted,
                            fontSize: 11,
                            height: 1.5,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          Container(
            padding: const EdgeInsets.fromLTRB(22, 12, 22, 12),
            decoration: const BoxDecoration(
              color: Colors.white,
              border: Border(
                top: BorderSide(color: AppColors.stroke),
              ),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  height: 54,
                  child: FilledButton.icon(
                    onPressed: canCopy ? _copy : null,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.ocean900,
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(17)),
                    ),
                    icon: Icon(_copied
                        ? Icons.check_circle_rounded
                        : Icons.copy_rounded),
                    label: PrimeText(
                      _copied ? 'Código Pix copiado' : 'Copiar código Pix',
                      style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                          fontSize: 14),
                    ),
                  ),
                ),
                const SizedBox(height: 4),
                // PIX_MANUAL_FEEDBACK
if (_verifyFeedback != null)
  Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: PrimeText(
      _verifyFeedback!,
      textAlign: TextAlign.center,
      style: const TextStyle(fontSize: 12, color: AppColors.ocean700),
    ),
  ),
  TextButton.icon(
                  onPressed: _loading || _closing ? null : _checkNow,
                  icon: _checking
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.refresh_rounded, size: 18),
                  label: const PrimeText('Já paguei · verificar pagamento'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PixQrFallback extends StatelessWidget {
  const _PixQrFallback();
  @override
  Widget build(BuildContext context) => Container(
        width: 210,
        height: 210,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: const Color(0xFFF5F9F9),
          borderRadius: BorderRadius.circular(18),
        ),
        child: const Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.copy_all_rounded, size: 39, color: AppColors.ocean700),
            SizedBox(height: 12),
            Padding(
              padding: EdgeInsets.symmetric(horizontal: 18),
              child: PrimeText(
                'Copie o código Pix abaixo para pagar no banco.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: AppColors.muted,
                  fontSize: 12,
                  height: 1.5,
                ),
              ),
            ),
          ],
        ),
      );
}

class _PixStatusBanner extends StatelessWidget {
  const _PixStatusBanner();
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: const Color(0xFFE9F6F0),
          borderRadius: BorderRadius.circular(16),
        ),
        child: const Row(
          children: [
            Icon(Icons.autorenew_rounded, color: Color(0xFF13816A), size: 20),
            SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  PrimeText(
                    'Confirmação automática',
                    style: TextStyle(
                      fontSize: 12,
                      color: AppColors.ocean900,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  SizedBox(height: 3),
                  PrimeText(
                    'Acompanhamos o status a cada 2 segundos.',
                    style: TextStyle(fontSize: 11, color: AppColors.muted),
                  ),
                ],
              ),
            ),
          ],
        ),
      );
}

class _PixPaymentSteps extends StatelessWidget {
  const _PixPaymentSteps();
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(15),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: AppColors.stroke),
        ),
        child: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            PrimeText(
              'Como concluir o pagamento',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w800,
                color: AppColors.ocean900,
              ),
            ),
            SizedBox(height: 13),
            _PixHowStep(
              number: '1',
              title: 'Copie o código Pix',
              detail: 'Ou escaneie o QR Code com outro aparelho.',
            ),
            SizedBox(height: 11),
            _PixHowStep(
              number: '2',
              title: 'Abra o aplicativo do seu banco',
              detail: 'Escolha Pix Copia e Cola e confirme o pagamento.',
            ),
            SizedBox(height: 11),
            _PixHowStep(
              number: '3',
              title: 'Volte ao Porto Prime',
              detail: 'A confirmação é verificada automaticamente.',
            ),
          ],
        ),
      );
}

class _PixHowStep extends StatelessWidget {
  const _PixHowStep({
    required this.number,
    required this.title,
    required this.detail,
  });
  final String number, title, detail;
  @override
  Widget build(BuildContext context) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 26,
            height: 26,
            alignment: Alignment.center,
            decoration: const BoxDecoration(
              color: Color(0xFFE9F6F0),
              shape: BoxShape.circle,
            ),
            child: PrimeText(
              number,
              style: const TextStyle(
                color: AppColors.ocean700,
                fontWeight: FontWeight.w800,
                fontSize: 12,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                PrimeText(
                  title,
                  style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: AppColors.ocean900),
                ),
                const SizedBox(height: 3),
                PrimeText(
                  detail,
                  style: const TextStyle(
                      fontSize: 11, color: AppColors.muted, height: 1.4),
                ),
              ],
            ),
          ),
        ],
      );
}
