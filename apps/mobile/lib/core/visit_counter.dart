import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform, TargetPlatform;
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:uuid/uuid.dart';
import 'config/app_config.dart';
import 'app_strings.dart';
import 'theme.dart';

/// patch-visitors: LEAP's own visit counting for Admin > Visitors (services/api: POST /visitors/track), the same as the store website.
/// Nothing is sent before the buyer answers the notice (asked once, after the first-run walkthrough); after "No, thanks" nothing is ever sent.
/// Sent: a random id kept on this phone (no name, email or phone number in it), what they did (screens, searches, products, cart, shares,
/// checkout, orders) and "Android app" / "iPhone app". The server looks up the country itself. Counting never gets in the way: errors are ignored.
class VisitCounter {
  VisitCounter._();
  static final VisitCounter instance = VisitCounter._();

  static const _storage = FlutterSecureStorage();
  static const _choiceKey = 'leap_visit_choice';
  static const _idKey = 'leap_visitor_id';

  /// The signed-in buyer's token (kept up to date by LeapApp), so the server knows which buyer it is.
  String? token;
  String? _choice;
  String? _id;
  bool _loaded = false;
  bool _asked = false;
  Timer? _timer;
  final List<Map<String, dynamic>> _waiting = [];

  Future<void> _load() async {
    if (_loaded) return;
    _loaded = true;
    try {
      _choice = await _storage.read(key: _choiceKey);
      _id = await _storage.read(key: _idKey);
      if (_id == null || !RegExp(r'^[a-z0-9]{16}$').hasMatch(_id!)) {
        _id = const Uuid().v4().replaceAll('-', '').substring(0, 16);
        await _storage.write(key: _idKey, value: _id);
      }
    } catch (_) {
      // no secure storage: nothing is counted
    }
  }

  String get _platform => kIsWeb ? 'web' : (defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android');

  /// Counts one thing the buyer did. Kept until they answer the notice; dropped if they said no.
  void count(String kind, {String? path, String? title, String? query, String? productId, String? orderId, String? channel, int? quantity}) {
    if (_choice == 'denied') return;
    final e = <String, dynamic>{'kind': kind, 'at': DateTime.now().toUtc().toIso8601String()};
    if (path != null) e['path'] = path;
    if (title != null) e['title'] = title;
    if (query != null) e['query'] = query;
    if (productId != null) e['productId'] = productId;
    if (orderId != null) e['orderId'] = orderId;
    if (channel != null) e['channel'] = channel;
    if (quantity != null) e['quantity'] = quantity;
    _waiting.add(e);
    if (_waiting.length > 60) _waiting.removeRange(0, _waiting.length - 60);
    _timer ??= Timer(const Duration(seconds: 2), _send);
  }

  Future<void> _send() async {
    _timer = null;
    await _load();
    if (_choice == 'denied') { _waiting.clear(); return; }
    if (_choice != 'granted' || _waiting.isEmpty || _id == null) return;
    final batch = _waiting.take(25).toList();
    _waiting.removeRange(0, batch.length);
    try {
      await http.post(
        Uri.parse('${AppConfig.apiBaseUrl}/visitors/track'),
        headers: {'Content-Type': 'application/json', if (token != null) 'Authorization': 'Bearer $token'},
        body: jsonEncode({'visitorId': _id, 'platform': _platform, 'source': 'direct', 'events': batch}),
      ).timeout(const Duration(seconds: 10));
    } catch (_) {
      // counting must never get in the way
    }
    if (_waiting.isNotEmpty) _timer ??= Timer(const Duration(milliseconds: 500), _send);
  }

  Future<void> _setChoice(bool yes) async {
    _choice = yes ? 'granted' : 'denied';
    try { await _storage.write(key: _choiceKey, value: _choice); } catch (_) {}
    if (yes) { _timer?.cancel(); _timer = null; unawaited(_send()); } else { _waiting.clear(); }
  }

  /// The app's name for the share app the buyer picked (Android tells the app's id, iPhone the share type; sometimes nothing).
  static String channelOf(String raw) {
    final r = raw.toLowerCase();
    if (r.contains('whatsapp')) return 'whatsapp';
    if (r.contains('telegram')) return 'telegram';
    if (r.contains('facebook') || r.contains('katana') || r.contains('orca')) return 'facebook';
    if (r.contains('twitter')) return 'x';
    if (r.contains('mail') || r.contains('gm')) return 'email';
    if (r.contains('sms') || r.contains('mms') || r.contains('message')) return 'sms';
    if (r.contains('pasteboard') || r.contains('copy') || r.contains('clipboard')) return 'copy';
    return 'sheet';
  }

  /// Every screen the buyer opens (the router's address), as a "page".
  void watch(GoRouter router) {
    String? last;
    void look() {
      try {
        final uri = router.routerDelegate.currentConfiguration.uri;
        final q = uri.queryParameters['q'];
        final path = q != null && q.isNotEmpty ? '${uri.path}?q=${Uri.encodeQueryComponent(q)}' : uri.path;
        if (path == last) return;
        last = path;
        final first = uri.pathSegments.isEmpty ? 'home' : uri.pathSegments.first;
        count('page', path: path, title: 'App · $first');
      } catch (_) {}
    }
    router.routerDelegate.addListener(look);
    WidgetsBinding.instance.addPostFrameCallback((_) => look());      // the first screen too
  }

  /// Asks once (a sheet at the bottom) when the buyer has not answered yet. Closing it without answering asks again next time.
  Future<void> askIfNeeded(BuildContext context) async {
    await _load();
    if (_choice != null || _asked || !context.mounted) return;
    _asked = true;
    final yes = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      builder: (sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(tr(sheet, 'visit_notice_title'), style: Theme.of(sheet).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            Text(tr(sheet, 'visit_notice_text'), style: TextStyle(color: LeapPalette.of(sheet).muted, height: 1.4)),
            const SizedBox(height: 16),
            Row(children: [
              Expanded(child: OutlinedButton(onPressed: () => Navigator.of(sheet).pop(false), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)), child: Text(tr(sheet, 'visit_notice_decline')))),
              const SizedBox(width: 12),
              Expanded(child: FilledButton(onPressed: () => Navigator.of(sheet).pop(true), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(46)), child: Text(tr(sheet, 'visit_notice_accept')))),
            ]),
          ]),
        ),
      ),
    );
    if (yes != null) await _setChoice(yes);
  }

  /// The buyer's two optional answers (Account > About you): { gender, ageRange }, or null when they can't be read.
  static Future<Map<String, String?>?> fetchAbout(String token) async {
    try {
      final r = await http.get(Uri.parse('${AppConfig.apiBaseUrl}/visitors/me/about'), headers: {'Authorization': 'Bearer $token'}).timeout(const Duration(seconds: 15));
      if (r.statusCode != 200) return null;
      final d = jsonDecode(r.body) as Map<String, dynamic>;
      return {'gender': d['gender'] as String?, 'ageRange': d['ageRange'] as String?};
    } catch (_) { return null; }
  }

  static Future<bool> saveAbout(String token, {String? gender, String? ageRange}) async {
    try {
      final r = await http.put(Uri.parse('${AppConfig.apiBaseUrl}/visitors/me/about'),
        headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
        body: jsonEncode({'gender': gender, 'ageRange': ageRange})).timeout(const Duration(seconds: 15));
      return r.statusCode == 200;
    } catch (_) { return false; }
  }
}
