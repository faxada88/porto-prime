import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../../../../core/state/app_state.dart';

Uri? courierReceiptUri(String? value) {
  final uri = Uri.tryParse(value ?? '');
  return uri != null && uri.scheme == 'https' && uri.host.isNotEmpty && uri.userInfo.isEmpty
      ? uri : null;
}

Future<void> openCourierPixReceipt(BuildContext context, String url) async {
  final uri = courierReceiptUri(url);
  if (uri == null) return;
  final account = AppState.instance.user?['id']?.toString();
  if (account == null || !AppState.instance.isCourier) return;
  await Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) =>
    CourierPixReceiptPage(uri: uri, accountId: account)));
}

class CourierPixReceiptPage extends StatefulWidget {
  const CourierPixReceiptPage({super.key, required this.uri, required this.accountId});
  final Uri uri;
  final String accountId;
  @override
  State<CourierPixReceiptPage> createState() => _CourierPixReceiptPageState();
}

class _CourierPixReceiptPageState extends State<CourierPixReceiptPage> {
  WebViewController? _controller;
  Timer? _timeout;
  int _progress = 0;
  String? _error;
  bool get _sameAccount => AppState.instance.isCourier &&
      AppState.instance.user?['id']?.toString() == widget.accountId;
  bool get _supported => !kIsWeb && const [TargetPlatform.android, TargetPlatform.iOS]
      .contains(defaultTargetPlatform);

  @override
  void initState() {
    super.initState();
    if (_supported && _sameAccount) {
      unawaited(_initialize());
    } else {
      _error = 'O comprovante integrado está disponível no aplicativo Android e iPhone.';
    }
  }

  Future<void> _initialize() async {
    try {
      final controller = WebViewController();
      await controller.setJavaScriptMode(JavaScriptMode.unrestricted);
      await controller.setBackgroundColor(Colors.white);
      await controller.setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: (request) {
          final next = courierReceiptUri(request.url);
          final sameHost = next?.host == widget.uri.host;
          final asaasOrigin = widget.uri.host == 'asaas.com' || widget.uri.host.endsWith('.asaas.com');
          final asaasTarget = next != null && (next.host == 'asaas.com' || next.host.endsWith('.asaas.com'));
          if (!_sameAccount || next == null || (!sameHost && !(asaasOrigin && asaasTarget))) {
            return NavigationDecision.prevent;
          }
          return NavigationDecision.navigate;
        },
        onProgress: (value) { if (mounted) setState(() => _progress = value); },
        onPageFinished: (_) { _timeout?.cancel(); if (mounted) setState(() => _progress = 100); },
        onWebResourceError: (error) {
          if (error.isForMainFrame != false) _showError();
        },
      ));
      if (!mounted || !_sameAccount) return;
      setState(() => _controller = controller);
      await _load();
    } catch (_) { _showError(); }
  }

  void _showError() {
    _timeout?.cancel();
    if (mounted) setState(() => _error = 'Não foi possível carregar o comprovante. Confira sua conexão e tente novamente.');
  }

  Future<void> _load() async {
    if (!_sameAccount || !mounted) return;
    setState(() { _error = null; _progress = 0; });
    _timeout?.cancel();
    _timeout = Timer(const Duration(seconds: 25), _showError);
    try { await _controller?.loadRequest(widget.uri); } catch (_) { _showError(); }
  }

  @override
  void dispose() { _timeout?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: AppState.instance,
    builder: (context, _) => Scaffold(
      backgroundColor: const Color(0xFFF5F8F6),
      appBar: AppBar(backgroundColor: Colors.white, foregroundColor: const Color(0xFF00434D),
        surfaceTintColor: Colors.transparent, title: const Text('Comprovante Pix',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700))),
      body: SafeArea(child: !_sameAccount
        ? const Center(child: Text('Entre na sua conta para consultar o comprovante.'))
        : Column(children: [
          Container(width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
            color: const Color(0xFFECF2EF),
            child: const Row(children: [Icon(Icons.verified_outlined, color: Color(0xFF005563), size: 20),
              SizedBox(width: 10), Expanded(child: Text('Documento da transferência',
                style: TextStyle(color: Color(0xFF005563), fontWeight: FontWeight.w600)))])),
          if (_error == null && _progress < 100)
            LinearProgressIndicator(value: _progress == 0 ? null : _progress / 100,
              color: const Color(0xFF005563), backgroundColor: const Color(0xFFECF2EF)),
          Expanded(child: _error != null ? Center(child: SingleChildScrollView(
            padding: const EdgeInsets.all(28), child: Column(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.receipt_long_outlined, size: 42, color: Color(0xFF005563)),
              const SizedBox(height: 16), Text(_error!, textAlign: TextAlign.center),
              if (_supported) ...[const SizedBox(height: 18), FilledButton(
                onPressed: () { if (_controller == null) { unawaited(_initialize()); } else { unawaited(_load()); } },
                child: const Text('Tentar novamente'))],
            ]))) : _controller == null ? const Center(child: CircularProgressIndicator())
              : WebViewWidget(controller: _controller!)),
        ])),
    ),
  );
}
