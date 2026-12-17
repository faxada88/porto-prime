// PORTO PRIME - Liquid Glass customer navigation.
// Only used by PrimeBottomNavigation; the shared courier navigation is untouched.
import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' show ImageFilter;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart' show OrdinalSortKey;
import 'package:flutter/services.dart';

import '../localization/prime_localization.dart';
import '../theme/app_theme.dart';
import 'prime_animated_navigation.dart';

/// Touch previews are visual only. The owner keeps routes and selectedValue.
class PrimeLiquidGlassNavigation extends StatefulWidget {
  const PrimeLiquidGlassNavigation({
    super.key,
    required this.destinations,
    required this.selectedValue,
    required this.onSelect,
    this.enabled = true,
    this.maxWidth = 600,
  }) : assert(destinations.length > 1);
  final List<PrimeNavigationDestination> destinations;
  final int selectedValue;
  final ValueChanged<int> onSelect;
  final bool enabled;
  final double maxWidth;
  static const petrol = Color(0xFF073E43);
  static const inactive = Color(0xFFC2D8D9);
  static const capsuleKey = ValueKey('prime_navigation_capsule');
  static Key destinationKey(int value) =>
      ValueKey('prime_navigation_destination_$value');
  @override
  State<PrimeLiquidGlassNavigation> createState() =>
      _PrimeLiquidGlassNavigationState();
}

class _PrimeLiquidGlassNavigationState extends State<PrimeLiquidGlassNavigation>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController _selection;
  late double _from, _to;
  bool _reduceMotion = false,
      _tickerEnabled = true,
      _foreground = true;
  bool _routeCurrent = true;
  int? _previewValue;
  double? _lastWidth;
  TextDirection? _lastDirection;
  static const _spring = PrimeNavigationSpring();

  double _slot([int? value]) {
    final index = widget.destinations.indexWhere(
      (item) => item.value == (value ?? widget.selectedValue),
    );
    return (index < 0 ? 0 : index).toDouble();
  }

  double get _visualSlot => _selection.value == 1
      ? _to
      : _from + (_to - _from) * _spring.transform(_selection.value);
  bool get _canAnimate =>
      !_reduceMotion && _tickerEnabled && _foreground && _routeCurrent;
  void _moveTo(double target) {
    if (!_canAnimate) {
      _to = target;
      _snap();
    } else if (target != _to) {
      _from = _visualSlot;
      _to = target;
      _selection.forward(from: 0);
    }
  }

  void _preview(int value) {
    if (!widget.enabled) return;
    final preview = value == widget.selectedValue ? null : value;
    if (_previewValue == preview && _to == _slot(value)) return;
    setState(() {
      _previewValue = preview;
      _moveTo(_slot(value));
    });
  }

  void _cancelPreview() {
    if (_previewValue == null) return;
    setState(() {
      _previewValue = null;
      _moveTo(_slot());
    });
  }

  void _snap() {
    _selection.stop();
    _from = _to;
    _selection.value = 1;
  }

  @override
  void initState() {
    super.initState();
    _from = _to = _slot();
    _selection = AnimationController(
      vsync: this,
      duration: PrimeNavigationSpring.duration,
      value: 1,
    );
    final state = WidgetsBinding.instance.lifecycleState;
    _foreground = state == null || state == AppLifecycleState.resumed;
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduceMotion = MediaQuery.disableAnimationsOf(context);
    _tickerEnabled = TickerMode.valuesOf(context).enabled;
    _routeCurrent = ModalRoute.of(context)?.isCurrent ?? true;
    if (!_routeCurrent) {
      _previewValue = null;
      _to = _slot();
    }
    if (!_canAnimate) _snap();
  }

  @override
  void didUpdateWidget(covariant PrimeLiquidGlassNavigation oldWidget) {
    super.didUpdateWidget(oldWidget);
    final topologyChanged = !listEquals(
      oldWidget.destinations.map((item) => item.value).toList(),
      widget.destinations.map((item) => item.value).toList(),
    );
    if (topologyChanged || oldWidget.selectedValue != widget.selectedValue) {
      _previewValue = null;
    }
    final target = _slot(_previewValue);
    if (topologyChanged || !_canAnimate) {
      _to = target;
      _snap();
    } else {
      _moveTo(target);
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (!_foreground) {
      _previewValue = null;
      _to = _slot();
      _snap();
    }
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _selection.dispose();
    super.dispose();
  }

  // PORTO_PRIME_LIQUID_GLASS_NAV_V1: presentational layer only; routing is unchanged.
  @override
  Widget build(BuildContext context) => SafeArea(
    top: false,
    minimum: const EdgeInsets.fromLTRB(10, 7, 10, 10),
    child: Center(
      heightFactor: 1,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: widget.maxWidth),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final direction = Directionality.of(context);
            final locale = Localizations.maybeLocaleOf(context);
            final scaler = MediaQuery.textScalerOf(context);
            // Keep at least 44 logical pixels for every accessible tap target.
            final width = math
                .max(
                  constraints.maxWidth,
                  widget.destinations.length * 44.0 + 12,
                )
                .toDouble();
            final slotWidth = (width - 12) / widget.destinations.length;
            final capsuleWidth = math.min(82.0, slotWidth - 2).toDouble();
            var labelHeight = 0.0;
            final labelStyle = DefaultTextStyle.of(context).style.merge(
              const TextStyle(
                fontSize: 11,
                height: 1.25,
                fontWeight: FontWeight.w800,
              ),
            );
            for (final item in widget.destinations) {
              final painter = TextPainter(
                text: TextSpan(
                  text: translateLabel(item.label),
                  style: labelStyle,
                ),
                textDirection: direction,
                textScaler: scaler,
                locale: locale,
              )..layout(maxWidth: slotWidth - 8);
              labelHeight = math
                  .max(labelHeight, painter.height.ceilToDouble() + 2)
                  .toDouble();
              painter.dispose();
            }
            final height = 44.0 + 2 + labelHeight;
            final geometryChanged =
                _lastWidth != width || _lastDirection != direction;
            if (geometryChanged) {
              _selection.stop();
              _from = _to;
            }
            _lastWidth = width;
            _lastDirection = direction;

            double centerFor(double slot) =>
                (direction == TextDirection.rtl
                        ? widget.destinations.length - 1 - slot
                        : slot) *
                    slotWidth +
                slotWidth / 2;

            final body = SizedBox(
              width: width,
              height: height + 18,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(6, 9, 6, 9),
                child: RepaintBoundary(
                  child: AnimatedBuilder(
                    animation: _selection,
                    builder: (context, _) {
                      final center = centerFor(_visualSlot);
                      // Use the same spring as the icon tint, even on rapid retargets.
                      final stretch =
                          math.sin(math.pi * _selection.value) *
                          math.min(18.0, (_to - _from).abs() * 9);
                      final lens = capsuleWidth + stretch;
                      return Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Positioned(
                            left: center - lens / 2,
                            top: -9,
                            width: lens,
                            height: height + 18,
                            child: IgnorePointer(
                              child: CustomPaint(
                                key: PrimeLiquidGlassNavigation.capsuleKey,
                                painter: _HarborLight(stretch),
                              ),
                            ),
                          ),
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              for (
                                var i = 0;
                                i < widget.destinations.length;
                                i++
                              )
                                Expanded(
                                  child: _PrimeNavigationButton(
                                    key: ValueKey(widget.destinations[i].value),
                                    item: widget.destinations[i],
                                    selected: i.toDouble() == _to,
                                    enabled: widget.enabled,
                                    reduceMotion: _reduceMotion,
                                    labelHeight: labelHeight,
                                    ordinal: i,
                                    tint: _iconTint(
                                      centerFor(i.toDouble()),
                                      center,
                                      math.min(lens, 49.0),
                                    ),
                                    onPreview: () =>
                                        _preview(widget.destinations[i].value),
                                    onCancelPreview: _cancelPreview,
                                    onTap: () => widget.onSelect(
                                      widget.destinations[i].value,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ],
                      );
                    },
                  ),
                ),
              ),
            );

            // The back layer really blurs its surroundings; gradients and highlights
            // supply the refractive, polished Liquid Glass appearance.
            final glass = ClipRRect(
              borderRadius: BorderRadius.circular(36),
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
                child: Stack(
                  children: [
                    const Positioned.fill(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [
                              Color(0xFA104B52),
                              Color(0xFC092F39),
                              Color(0xFC06242E),
                            ],
                          ),
                        ),
                      ),
                    ),
                    const Positioned(
                      left: 20,
                      right: 20,
                      top: 0,
                      height: 1,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            colors: [
                              Color(0x0072DDD3),
                              Color(0x8872DDD3),
                              Color(0x0072DDD3),
                            ],
                          ),
                        ),
                      ),
                    ),
                    width > constraints.maxWidth
                        ? SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            child: body,
                          )
                        : body,
                  ],
                ),
              ),
            );
            return DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(37),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x42042732),
                    blurRadius: 22,
                    spreadRadius: -5,
                    offset: Offset(0, 9),
                  ),
                  BoxShadow(
                    color: Color(0x16046066),
                    blurRadius: 8,
                    offset: Offset(0, 2),
                  ),
                ],
              ),
              child: Material(
                color: Colors.transparent,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(36),
                ),
                child: glass,
              ),
            );
          },
        ),
      ),
    ),
  );

  Color _iconTint(
    double iconCenter,
    double capsuleCenter,
    double capsuleWidth,
  ) {
    final overlap = math
        .max(
          0.0,
          math.min(iconCenter + 12, capsuleCenter + capsuleWidth / 2) -
              math.max(iconCenter - 12, capsuleCenter - capsuleWidth / 2),
        )
        .toDouble();
    final weight = (overlap / 24).clamp(0.0, 1.0).toDouble();
    return Color.lerp(
      PrimeLiquidGlassNavigation.inactive,
      Colors.white,
      weight,
    )!;
  }
}

class _PrimeNavigationButton extends StatefulWidget {
  const _PrimeNavigationButton({
    super.key,
    required this.item,
    required this.selected,
    required this.enabled,
    required this.reduceMotion,
    required this.labelHeight,
    required this.ordinal,
    required this.tint,
    required this.onTap,
    required this.onPreview,
    required this.onCancelPreview,
  });
  final PrimeNavigationDestination item;
  final bool selected, enabled, reduceMotion;
  final double labelHeight;
  final int ordinal;
  final Color tint;
  final VoidCallback onTap, onPreview, onCancelPreview;
  @override
  State<_PrimeNavigationButton> createState() => _PrimeNavigationButtonState();
}

class _PrimeNavigationButtonState extends State<_PrimeNavigationButton> {
  bool _pressed = false;
  @override
  void didUpdateWidget(covariant _PrimeNavigationButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.enabled) _pressed = false;
  }

  void _press(bool value) {
    if (_pressed != value) setState(() => _pressed = value);
  }

  void _activate() {
    if (!widget.enabled) return;
    _press(false);
    widget.onPreview();
    if (!widget.reduceMotion) {
      unawaited(HapticFeedback.selectionClick().catchError((Object _) {}));
    }
    widget.onTap();
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final duration = widget.reduceMotion
        ? Duration.zero
        : const Duration(milliseconds: 160);
    return Semantics(
      key: PrimeLiquidGlassNavigation.destinationKey(item.value),
      button: true,
      selected: widget.selected,
      enabled: widget.enabled,
      sortKey: OrdinalSortKey(widget.ordinal.toDouble()),
      excludeSemantics: true,
      label: translateLabel(item.semanticLabel ?? item.label),
      onTap: widget.enabled ? _activate : null,
      child: Tooltip(
        message: translateLabel(item.semanticLabel ?? item.label),
        child: InkWell(
          onTap: widget.enabled ? _activate : null,
          onTapDown: widget.enabled
              ? (_) {
                  _press(true);
                  widget.onPreview();
                }
              : null,
          onTapCancel: widget.enabled
              ? () {
                  _press(false);
                  widget.onCancelPreview();
                }
              : null,
          borderRadius: BorderRadius.circular(22),
          enableFeedback: false,
          splashFactory: NoSplash.splashFactory,
          splashColor: Colors.transparent,
          highlightColor: Colors.transparent,
          focusColor: const Color(0x18073E43),
          hoverColor: const Color(0x08073E43),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: 44,
                child: Center(
                  child: SizedBox(
                    width: 44,
                    height: 44,
                    child: Stack(
                      clipBehavior: Clip.none,
                      alignment: Alignment.center,
                      children: [
                        AnimatedScale(
                          scale: _pressed
                              ? .9
                              : widget.selected
                              ? 1.09
                              : 1,
                          duration: duration,
                          curve: Curves.easeOutBack,
                          child: Icon(
                            widget.selected
                                ? item.selectedIcon ?? item.icon
                                : item.icon,
                            size: 23,
                            color: widget.tint,
                          ),
                        ),
                        if (item.badgeCount > 0)
                          Positioned(
                            top: 0,
                            right: -1,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 4,
                                vertical: 1,
                              ),
                              constraints: const BoxConstraints(
                                minWidth: 18,
                                minHeight: 18,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.coral600,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: Colors.white,
                                  width: 1.5,
                                ),
                              ),
                              alignment: Alignment.center,
                              child: Text(
                                item.badgeCount > 99
                                    ? '99+'
                                    : item.badgeCount.toString(),
                                textScaler: TextScaler.linear(
                                  math
                                      .min(
                                        MediaQuery.textScalerOf(context)
                                                .scale(10) /
                                            10,
                                        1.4,
                                      )
                                      .toDouble(),
                                ),
                                style: const TextStyle(
                                  fontSize: 10,
                                  height: 1.2,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 2),
              SizedBox(
                height: widget.labelHeight,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: PrimeText(
                    item.label,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 11,
                      height: 1.25,
                      fontWeight: FontWeight.w700,
                      color: widget.selected
                          ? const Color(0xFF80F5DE)
                          : PrimeLiquidGlassNavigation.inactive,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// A narrow light source, a soft pool of light and an elastic icon surround.
class _HarborLight extends CustomPainter {
  const _HarborLight(this.stretch);
  final double stretch;

  @override
  void paint(Canvas canvas, Size size) {
    final x = size.width / 2;
    final beam = Rect.fromLTWH(0, 0, size.width, size.height);
    canvas.drawRect(
      beam,
      Paint()
        ..shader = const RadialGradient(
          center: Alignment(0, -.92),
          radius: .5,
          colors: [Color(0x991AEBCD), Color(0x300FCAA9), Color(0x0008BCB6)],
          stops: [0, .48, 1],
        ).createShader(beam),
    );
    final rail = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(x, 1.6), width: 27 + stretch, height: 3.2),
      const Radius.circular(5),
    );
    canvas.drawRRect(rail, Paint()..color = const Color(0xFF87FFE6));
    final rect = Rect.fromCenter(
      center: Offset(x, 31),
      width: math.min(size.width - 4, 48 + stretch),
      height: 37 - stretch * .18,
    );
    final lens = RRect.fromRectAndRadius(rect, const Radius.circular(15));
    canvas.drawRRect(
      lens,
      Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF0DAE9C), Color(0xFF007C79), Color(0xFF025560)],
        ).createShader(rect),
    );
    canvas.drawRRect(
      lens,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xA3ABFFF0), Color(0x3041D9BF)],
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_HarborLight oldDelegate) =>
      stretch != oldDelegate.stretch;
}
