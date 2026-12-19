import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'leap_logo_animation.dart';

/// patch-logo-flight: the LEAP logo travels in one straight line, point to point, from the middle of the Orders page to its small place
/// beside "LEAP" on Log in / Create account (shrinking on the way, about half a second), and back the same way when that page closes.
/// The page itself fades. The logo arrives finished, so it does not draw itself again there. Opened from anywhere else, nothing flies.
class LogoFlight {
  LogoFlight._();

  static const duration = Duration(milliseconds: 550);
  static Rect? _pending;                                   // where the trip starts (on screen), until the next page's logo takes it
  static final ValueNotifier<bool> _away = ValueNotifier(false);      // the Orders logo is away on the other page
  static final ValueNotifier<Rect?> _back = ValueNotifier(null);      // a trip back to Orders, starting here
  static GlobalKey? _homeKey;                              // the Orders logo

  static Rect? _rectOf(GlobalKey? key) {
    final box = key?.currentContext?.findRenderObject();
    if (box is! RenderBox || !box.hasSize || !box.attached) return null;
    return box.localToGlobal(Offset.zero) & box.size;
  }

  /// Opens Log in or Create account from the Orders page, with the logo travelling there.
  static void open(BuildContext context, String path) {
    final from = _rectOf(_homeKey);
    if (from == null || MediaQuery.of(context).disableAnimations) {
      context.push(path);
      return;
    }
    _pending = from;
    _away.value = true;
    context.push(path, extra: <String, dynamic>{'logoFlight': true});
  }

  /// The page for /login and /signup: a fade when the logo travels there, the usual page otherwise.
  static Page<void> page(GoRouterState state, Widget child) {
    final extra = state.extra;
    if (extra is Map && extra['logoFlight'] == true) {
      return CustomTransitionPage<void>(
        key: state.pageKey,
        child: child,
        transitionDuration: const Duration(milliseconds: 350),
        reverseTransitionDuration: const Duration(milliseconds: 350),
        transitionsBuilder: (context, animation, secondary, child) => FadeTransition(opacity: animation, child: child),
      );
    }
    return MaterialPage<void>(key: state.pageKey, child: child);
  }

  static void _fly(BuildContext context, Rect from, Rect to, VoidCallback landed) {
    final overlay = Overlay.of(context, rootOverlay: true);
    final controller = AnimationController(vsync: overlay, duration: duration);
    final curve = CurvedAnimation(parent: controller, curve: Curves.fastOutSlowIn);
    final entry = OverlayEntry(
      builder: (_) => AnimatedBuilder(
        animation: curve,
        builder: (_, __) {
          final r = Rect.lerp(from, to, curve.value)!;      // one straight line: place and size change together
          return Positioned(left: r.left, top: r.top, width: r.width, height: r.height, child: IgnorePointer(child: LeapLogoAnimation(size: r.width, finished: true)));
        },
      ),
    );
    overlay.insert(entry);
    controller.forward().whenComplete(() {
      entry.remove();
      controller.dispose();
      landed();
    });
  }
}

/// The LEAP logo in a page that takes part in the trip. [home] = the big logo on the Orders page; otherwise the small one beside "LEAP".
class FlyingLogo extends StatefulWidget {
  const FlyingLogo({super.key, required this.size, this.home = false});
  final double size;
  final bool home;

  @override
  State<FlyingLogo> createState() => _FlyingLogoState();
}

class _FlyingLogoState extends State<FlyingLogo> {
  final _key = GlobalKey();
  bool _hidden = false;
  bool _arrived = false;      // this small logo came by the trip (so it goes back by it)
  bool _wentBack = false;
  Animation<double>? _routeAnimation;

  @override
  void initState() {
    super.initState();
    if (widget.home) {
      LogoFlight._homeKey = _key;
      LogoFlight._away.addListener(_onAway);
      LogoFlight._back.addListener(_onBack);
      _hidden = LogoFlight._away.value;
    } else if (LogoFlight._pending != null) {
      final from = LogoFlight._pending!;
      LogoFlight._pending = null;
      _arrived = true;
      _hidden = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final to = LogoFlight._rectOf(_key);
        if (!mounted || to == null) {
          if (mounted) setState(() => _hidden = false);
          return;
        }
        LogoFlight._fly(context, from, to, () { if (mounted) setState(() => _hidden = false); });
      });
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.home || !_arrived) return;
    final animation = ModalRoute.of(context)?.animation;
    if (animation != _routeAnimation) {
      _routeAnimation?.removeStatusListener(_onRouteStatus);
      _routeAnimation = animation?..addStatusListener(_onRouteStatus);
    }
  }

  // the page is closing: the logo travels back to Orders (only if the Orders logo is still there)
  void _onRouteStatus(AnimationStatus status) {
    if (status != AnimationStatus.reverse || _wentBack) return;
    final from = LogoFlight._rectOf(_key);
    if (from == null || LogoFlight._homeKey?.currentContext == null) return;
    _wentBack = true;
    setState(() => _hidden = true);
    LogoFlight._back.value = from;
  }

  void _onAway() {
    if (mounted && LogoFlight._away.value && !_hidden) setState(() => _hidden = true);
    if (mounted && !LogoFlight._away.value && _hidden && LogoFlight._back.value == null) setState(() => _hidden = false);
  }

  void _onBack() {
    final from = LogoFlight._back.value;
    if (from == null || !mounted) return;
    LogoFlight._back.value = null;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final to = LogoFlight._rectOf(_key);
      if (!mounted || to == null) {
        LogoFlight._away.value = false;
        return;
      }
      LogoFlight._fly(context, from, to, () {
        LogoFlight._away.value = false;
        if (mounted) setState(() => _hidden = false);
      });
    });
  }

  @override
  void dispose() {
    if (widget.home) {
      LogoFlight._away.removeListener(_onAway);
      LogoFlight._back.removeListener(_onBack);
      if (LogoFlight._homeKey == _key) LogoFlight._homeKey = null;
      LogoFlight._away.value = false;
    } else {
      _routeAnimation?.removeStatusListener(_onRouteStatus);
      if (_arrived && !_wentBack) LogoFlight._away.value = false;      // closed without the trip back: the Orders logo shows again
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Opacity(
      key: _key,
      opacity: _hidden ? 0 : 1,
      child: LeapLogoAnimation(size: widget.size, finished: _arrived),
    );
  }
}
