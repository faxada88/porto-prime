import '../../../../core/localization/prime_localization.dart';

import 'dart:async';
import 'dart:ui' as ui;
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/network/api_client.dart';
import '../../../../core/tracking/courier_route_tracker.dart';
import '../../../../core/theme/app_icons.dart';
import '../../../../core/theme/app_theme.dart';

class LiveDeliveryMap extends StatefulWidget {
  const LiveDeliveryMap({super.key, required this.orderId, this.load});
  final String orderId;
  final Future<Map<String, dynamic>> Function()? load;
  @override
  State<LiveDeliveryMap> createState() => _LiveDeliveryMapState();
}

class _LiveDeliveryMapState extends State<LiveDeliveryMap>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  final _map = MapController();
  late final AnimationController _motion;
  Timer? _timer;
  StreamSubscription<Map<String, dynamic>>? _events;
  Map<String, dynamic> _data = {};
  LatLng? _from, _to;
  DateTime? _lastSample, _received;
  bool _loading = false,
      _ready = false,
      _follow = true,
      _offline = false,
      _foreground = true;
  int _revision = 0;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _motion = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1350),
    );
    _events = DeliveryLocationFeed.instance.stream.listen((event) {
      if (event['orderId'] == widget.orderId && _foreground) _apply(event);
    });
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (_foreground) {
        setState(() {});
        _refresh();
      }
    });
    _refresh();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) _refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _events?.cancel();
    _motion.dispose();
    _map.dispose();
    super.dispose();
  }

  LatLng? _point(dynamic value) {
    if (value is! Map) return null;
    final lat = value['latitude'], lng = value['longitude'];
    return lat is num &&
            lng is num &&
            lat.isFinite &&
            lng.isFinite &&
            lat.abs() <= 85 &&
            lng.abs() <= 180
        ? LatLng(lat.toDouble(), lng.toDouble())
        : null;
  }

  void _apply(Map<String, dynamic> data, {int? revision}) {
    if (!mounted || data['orderId'] != widget.orderId) return;
    if (data['active'] == false || data['mode'] == 'RETURN') {
      setState(() {
        _data = {'active': false};
        _from = _to = null;
        _lastSample = _received = null;
        _revision++;
        _ready = false;
      });
      return;
    }
    if (data['mode'] != 'DELIVERY' || data['active'] != true) return;
    final sample = data['point'];
    final captured = sample is Map
        ? DateTime.tryParse('${sample['capturedAt']}')
        : null;
    final received = sample is Map
        ? DateTime.tryParse('${sample['receivedAt']}')
        : null;
    final next = _point(sample);
    final superseded = revision != null && revision != _revision;
    if (superseded && _data['active'] == false) return;
    final newer =
        next != null &&
        captured != null &&
        received != null &&
        (_lastSample == null || captured.isAfter(_lastSample!));
    final targetChanged =
        data.containsKey('target') &&
        _point(data['target']) != _point(_data['target']);
    setState(() {
      _offline = false;
      for (final key in ['target', 'route', 'origin', 'mode', 'active']) {
        if (key == 'route' && superseded && !newer) continue;
        if (data.containsKey(key)) _data[key] = data[key];
      }
      if (newer) {
        final current = _animatedPoint;
        _revision++;
        _from = current ?? next;
        _to = next;
        _received = received;
        _lastSample = captured;
        _data['point'] = sample;
        if (current == null ||
            MediaQuery.disableAnimationsOf(context) ||
            const Distance()(current, next) > 350) {
          _motion.value = 1;
        } else {
          _motion.forward(from: 0);
        }
      } else if (!superseded && data.containsKey('point') && sample == null) {
        _from = _to = null;
        _lastSample = _received = null;
        _data.remove('point');
      }
    });
    if (_follow && (newer || targetChanged)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _follow) _frame();
      });
    }
  }

  LatLng? get _animatedPoint {
    final end = _to;
    if (end == null) return null;
    final start = _from ?? end;
    final t = Curves.easeInOut.transform(_motion.value);
    return LatLng(
      start.latitude + (end.latitude - start.latitude) * t,
      start.longitude + (end.longitude - start.longitude) * t,
    );
  }

  void _frame() {
    if (!_ready || !mounted) return;
    final target = _point(_data['target']), bike = _to;
    if (target != null && bike != null && const Distance()(target, bike) > 45) {
      _map.fitCamera(
        CameraFit.bounds(
          bounds: LatLngBounds.fromPoints([target, bike]),
          padding: const EdgeInsets.fromLTRB(50, 60, 50, 60),
          maxZoom: 17,
        ),
      );
    } else if (bike != null || target != null) {
      _map.move(bike ?? target!, bike == null ? 15 : 17);
    }
  }

  Future<void> _refresh() async {
    if (_loading) return;
    _loading = true;
    final revision = _revision;
    try {
      final result = widget.load != null
          ? await widget.load!()
          : await ApiClient.instance.request(
              'GET',
              '/orders/${widget.orderId}/tracking',
              timeout: const Duration(seconds: 8),
            );
      if (mounted)
        _apply(Map<String, dynamic>.from(result), revision: revision);
    } catch (_) {
      if (mounted && revision == _revision) setState(() => _offline = true);
    } finally {
      _loading = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_data['active'] == false) return const SizedBox.shrink();
    final target = _point(_data['target']);
    final route = _data['route'];
    final age = _lastSample == null
        ? null
        : math.max(
            DateTime.now().difference(_lastSample!).inSeconds,
            DateTime.now().difference(_received!).inSeconds,
          );
    final stale = age == null || age > 20 || age < -60;
    final waiting = _to == null || age == null || age > 120;
    if (waiting) _ready = false;
    final seconds = route is Map ? route['durationSeconds'] : null;
    final meters = route is Map ? route['distanceMeters'] : null;
    final eta = !stale && seconds is num && seconds.isFinite && seconds > 0
        ? (seconds / 60).ceil()
        : null;
    final distance = meters is num && meters.isFinite && meters > 0
        ? (meters < 1000
              ? '${meters.round()} m'
              : '${(meters / 1000).toStringAsFixed(1).replaceAll(".", ",")} km')
        : null;
    final line = <LatLng>[];
    if (!stale && route is Map && route['coordinates'] is List) {
      for (final pair in route['coordinates']) {
        if (pair is! List || pair.length < 2) continue;
        final point = _point({'latitude': pair[1], 'longitude': pair[0]});
        if (point != null) line.add(point);
      }
    }
    final subtitle = _offline
        ? 'Conexão instável. Tentando novamente…'
        : waiting
        ? 'Aguardando o sinal GPS do entregador'
        : stale
        ? 'Última posição há $age s • atualizando…'
        : eta != null
        ? 'Chegada estimada${distance == null ? "" : " · $distance"}'
        : 'Localização atualizada há ${math.max(0, age)} s';
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.stroke),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            color: AppColors.ocean900,
            padding: const EdgeInsets.fromLTRB(16, 16, 12, 16),
            child: Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  padding: const EdgeInsets.all(9),
                  decoration: BoxDecoration(
                    color: stale ? AppColors.muted : const Color(0xff008779),
                    shape: BoxShape.circle,
                  ),
                  child: const CustomPaint(painter: _MotoPainter()),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      PrimeText(
                        eta == null ? 'Entrega em andamento' : '≈ $eta min',
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                          fontSize: 19,
                        ),
                      ),
                      const SizedBox(height: 3),
                      PrimeText(
                        subtitle,
                        style: const TextStyle(
                          color: Color(0xffcceae6),
                          fontSize: 12,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
                if (stale || _offline)
                  IconButton(
                    tooltip: translateLabel('Atualizar'),
                    onPressed: _refresh,
                    icon: const Icon(
                      Icons.refresh_rounded,
                      color: Colors.white,
                    ),
                  ),
              ],
            ),
          ),
          if (!waiting)
            SizedBox(
              height: 302,
              child: Stack(
                children: [
                  FlutterMap(
                    mapController: _map,
                    options: MapOptions(
                      initialCenter: _to!,
                      initialZoom: 15,
                      onMapReady: () {
                        _ready = true;
                        _frame();
                      },
                      onPositionChanged: (_, gesture) {
                        if (gesture && _follow) setState(() => _follow = false);
                      },
                    ),
                    children: [
                      TileLayer(
                        urlTemplate: const String.fromEnvironment(
                          'MAP_TILE_URL',
                          defaultValue:
                              'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        ),
                        userAgentPackageName: 'com.portoprime.porto_prime',
                      ),
                      if (line.length > 1)
                        PolylineLayer(
                          polylines: [
                            Polyline(
                              points: line,
                              color: Colors.white,
                              strokeWidth: 9,
                            ),
                            Polyline(
                              points: line,
                              color: const Color(0xff007f79),
                              strokeWidth: 5,
                            ),
                          ],
                        ),
                      AnimatedBuilder(
                        animation: _motion,
                        builder: (_, child) => MarkerLayer(
                          markers: [
                            if (target != null)
                              Marker(
                                point: target,
                                width: 40,
                                height: 40,
                                child: const _MapPin(
                                  icon: AppIcons.home,
                                  label: 'Endereço de entrega',
                                ),
                              ),
                            if (_animatedPoint != null)
                              Marker(
                                point: _animatedPoint!,
                                width: 56,
                                height: 56,
                                child: child!,
                              ),
                          ],
                        ),
                        child: Semantics(
                          label: translateLabel(
                            stale
                                ? 'Última posição conhecida do motoboy'
                                : 'Posição do motoboy',
                          ),
                          child: Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: stale
                                  ? AppColors.muted
                                  : AppColors.ocean800,
                              boxShadow: const [
                                BoxShadow(
                                  color: Color(0x40008376),
                                  spreadRadius: 6,
                                  blurRadius: 8,
                                ),
                              ],
                              border: Border.all(color: Colors.white, width: 3),
                            ),
                            child: const CustomPaint(painter: _MotoPainter()),
                          ),
                        ),
                      ),
                      RichAttributionWidget(
                        attributions: [
                          TextSourceAttribution(
                            'OpenStreetMap contributors',
                            onTap: () => launchUrl(
                              Uri.parse(
                                'https://www.openstreetmap.org/copyright',
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  Positioned(
                    right: 12,
                    top: 12,
                    child: Material(
                      color: Colors.white,
                      elevation: 2,
                      shape: const CircleBorder(),
                      child: IconButton(
                        tooltip: translateLabel('Acompanhar motoboy'),
                        onPressed: () {
                          setState(() => _follow = true);
                          _frame();
                        },
                        icon: Icon(
                          _follow
                              ? Icons.gps_fixed_rounded
                              : Icons.gps_not_fixed_rounded,
                          color: AppColors.ocean700,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _MapPin extends StatelessWidget {
  const _MapPin({required this.icon, required this.label});
  final IconData icon;
  final String label;
  @override
  Widget build(BuildContext context) => Semantics(
    label: translateLabel(label),
    child: Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        shape: BoxShape.circle,
        border: Border.all(color: AppColors.ocean700, width: 2),
      ),
      child: Icon(icon, size: 18, color: AppColors.ocean700),
    ),
  );
}

/// A single vector motorcycle silhouette, independent from font glyphs or emojis.
class _MotoPainter extends CustomPainter {
  const _MotoPainter();
  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.scale(size.width / 32, size.height / 32);
    final p = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawCircle(const Offset(7, 23), 5, p);
    canvas.drawCircle(const Offset(25, 23), 5, p);
    canvas.drawPath(
      ui.Path()
        ..moveTo(7, 23)
        ..lineTo(13, 15)
        ..lineTo(20, 23)
        ..lineTo(7, 23)
        ..moveTo(20, 23)
        ..lineTo(25, 23)
        ..lineTo(21, 10)
        ..lineTo(17, 10)
        ..moveTo(10, 14)
        ..lineTo(15, 14)
        ..moveTo(22, 13)
        ..lineTo(27, 13),
      p,
    );
    canvas.drawCircle(const Offset(14, 6), 2.6, Paint()..color = Colors.white);
    canvas.drawPath(
      ui.Path()
        ..moveTo(14, 10)
        ..lineTo(12, 14)
        ..lineTo(18, 17)
        ..lineTo(17, 21)
        ..moveTo(14, 10)
        ..lineTo(18, 13)
        ..lineTo(22, 13),
      p,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _MotoPainter oldDelegate) => false;
}
