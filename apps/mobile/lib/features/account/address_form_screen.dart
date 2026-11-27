import 'dart:async';
import 'package:flutter/material.dart';
import '../../widgets/premium.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:csc_picker_plus/csc_picker_plus.dart';
import 'package:geolocator/geolocator.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart' show LatLng;
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../core/arabic_country_names.dart';
import '../../core/country_phone_codes.dart';
import '../../services/api_client.dart';

/// Add / edit a delivery address -- "Map hero" design (patch-address-map-hero, confirmed with the person via a motion mockup).
///
/// A map on top with a pin fixed in the middle: the buyer taps ◎ to jump to where the phone is, or drags the map; when the map stops,
/// the place under the pin is turned into an address (OpenStreetMap's free Nominatim service, ApiClient.reverseGeocode) and fills the
/// fields. Under the map, a sheet: the found address, the address search, the label chips (Home / Work / Other), the address details
/// (country / region / city picker, the Saudi National Address for Saudi Arabia, street, postal code), the recipient and the phone.
/// "Confirm address" and "Set as my default address" stay at the bottom. Nothing is saved until Confirm; the location is only asked for
/// when ◎ is tapped. Map tiles: OpenStreetMap (attribution shown on the map, as its tile policy asks). Edit address uses the same page.
class AddressFormScreen extends StatefulWidget {
  final Map<String, dynamic>? existing;
  const AddressFormScreen({super.key, this.existing});

  @override
  State<AddressFormScreen> createState() => _AddressFormScreenState();
}

class _AddressFormScreenState extends State<AddressFormScreen> {
  late final TextEditingController _labelController;
  late final TextEditingController _recipientController;
  late final TextEditingController _phoneController;
  late final TextEditingController _countryController;
  late final TextEditingController _stateController;
  late final TextEditingController _cityController;
  late final TextEditingController _streetController;
  late final TextEditingController _postalController;
  late final TextEditingController _nationalAddressController;
  bool _isSubmitting = false;
  String? _errorMessage;

  // The address search (Nominatim, debounced to respect its usage policy).
  final _addressSearchController = TextEditingController();
  Timer? _debounce;
  List<Map<String, dynamic>> _suggestions = [];
  bool _isSearchingAddress = false;

  // The map.
  final MapController _map = MapController();
  static const LatLng _defaultCenter = LatLng(31.9539, 35.9106);      // Amman, until the buyer locates or moves the map
  LatLng _center = _defaultCenter;
  LatLng? _me;                      // where the phone is, after ◎ (the blue dot)
  bool _mapMoving = false;          // the pin lifts while the map moves
  bool _lookingUp = false;          // turning the pin's place into an address
  Timer? _moveDebounce;
  int _lookupSeq = 0;               // only the newest lookup fills the fields

  // ◎ and its problems.
  bool _locating = false;
  bool _filledFromMap = false;
  String? _locationProblem;         // 'off' | 'denied' | 'blocked' (denied for good) | 'failed'
  int _pickerVersion = 0;           // rebuilds the country / city picker so it shows a filled-in country and city

  // The label chips, "Set as my default address", and which fields are missing (red under each).
  String _labelChoice = 'home';     // 'home' | 'work' | 'other' (then the label is typed)
  bool _makeDefault = false;
  Set<String> _missing = {};
  static const Map<String, List<String>> _labelWords = {'home': ['Home', 'المنزل'], 'work': ['Work', 'العمل']};

  bool get _isEditing => widget.existing != null;

  String? _selectedCountry;
  String? _selectedCity;
  String? _selectedState;
  // Saudi Arabia's National Address (short address): 4 letters + 4 digits, e.g. "RRRD2929". Only for Saudi Arabia.
  static final RegExp _saudiNationalAddressPattern = RegExp(r'^[A-Za-z]{4}[0-9]{4}$');

  static const Color _navy = Color(0xFF0B3146);

  @override
  void initState() {
    super.initState();
    final e = widget.existing;
    _labelController = TextEditingController(text: e?['label'] as String? ?? '');
    _recipientController = TextEditingController(text: e?['recipientName'] as String? ?? '');
    _phoneController = TextEditingController(text: e?['phone'] as String? ?? '');
    _countryController = TextEditingController(text: e?['country'] as String? ?? '');
    _stateController = TextEditingController(text: e?['state'] as String? ?? '');
    _cityController = TextEditingController(text: e?['city'] as String? ?? '');
    _streetController = TextEditingController(text: e?['streetAddress'] as String? ?? '');
    _postalController = TextEditingController(text: e?['postalCode'] as String? ?? '');
    _nationalAddressController = TextEditingController(text: e?['nationalAddress'] as String? ?? '');
    _selectedCountry = e?['country'] as String?;
    _selectedCity = e?['city'] as String?;
    _selectedState = e?['state'] as String?;
    final oldLabel = (e?['label'] as String? ?? '').trim();
    _labelChoice = oldLabel.isEmpty ? 'home' : _labelWords.entries.firstWhere((w) => w.value.contains(oldLabel), orElse: () => const MapEntry('other', <String>[])).key;
    _makeDefault = e?['isDefault'] == true;
  }

  @override
  void dispose() {
    _labelController.dispose();
    _recipientController.dispose();
    _phoneController.dispose();
    _countryController.dispose();
    _stateController.dispose();
    _cityController.dispose();
    _streetController.dispose();
    _postalController.dispose();
    _nationalAddressController.dispose();
    _addressSearchController.dispose();
    _debounce?.cancel();
    _moveDebounce?.cancel();
    _map.dispose();
    super.dispose();
  }

  // ---------------- the map ----------------

  /// Editing an address: the map goes to it (a search for its own text), without changing any field.
  Future<void> _onMapReady() async {
    if (!_isEditing) { _askOnOpen(); return; }      // patch-location-permission: a new address asks for the location
    final text = [_streetController.text, _cityController.text, normalizeCountryNameToEnglish(_countryController.text)].where((s) => s.trim().isNotEmpty).join(', ');
    if (text.trim().length < 3) return;
    try {
      final results = await ApiClient().searchAddresses(text);
      if (!mounted || results.isEmpty) return;
      final p = _pointOf(results.first);
      if (p != null) _map.move(p, 16);
    } catch (_) {
      // only a help: the map stays where it is
    }
  }

  LatLng? _pointOf(Map<String, dynamic> place) {
    final lat = double.tryParse('${place['lat']}');
    final lon = double.tryParse('${place['lon']}');
    return lat == null || lon == null ? null : LatLng(lat, lon);
  }

  /// The buyer drags the map: the pin lifts; 0.65 s after the map stops, the place under the pin becomes the address.
  void _onMapMoved(MapCamera camera, bool hasGesture) {
    _center = camera.center;
    if (!hasGesture) return;
    if (!_mapMoving) setState(() => _mapMoving = true);
    _moveDebounce?.cancel();
    _moveDebounce = Timer(const Duration(milliseconds: 650), () {
      if (!mounted) return;
      setState(() => _mapMoving = false);
      _lookUp(_center);
    });
  }

  Future<void> _lookUp(LatLng p) async {
    final seq = ++_lookupSeq;
    final lang = context.read<LanguageState>().isArabic ? 'ar' : 'en';
    setState(() { _lookingUp = true; _locationProblem = null; _suggestions = []; });
    final found = await ApiClient().reverseGeocode(p.latitude, p.longitude, lang: lang);
    if (!mounted || seq != _lookupSeq) return;
    setState(() {
      _lookingUp = false;
      if (found == null) {
        _locationProblem = 'failed';
      } else {
        _fill(found, lang);
      }
    });
  }

  /// Fills the fields from a found address (inside setState). The country goes in the picker's language.
  void _fill(Map<String, dynamic> f, String lang) {
    String v(String k) => (f[k] as String?)?.trim() ?? '';
    final countryEn = v('country');
    var country = countryEn;
    if (lang == 'ar') {
      for (final entry in kArabicToEnglishCountryNames.entries) {
        if (entry.value == countryEn) { country = entry.key; break; }
      }
    }
    if (country.isNotEmpty) { _selectedCountry = country; _countryController.text = country; _missing.remove('country'); }
    _selectedState = v('state'); _stateController.text = v('state');
    if (v('city').isNotEmpty) { _selectedCity = v('city'); _cityController.text = v('city'); _missing.remove('city'); }
    if (v('streetAddress').isNotEmpty) { _streetController.text = v('streetAddress'); _missing.remove('street'); }
    _postalController.text = v('postalCode');
    _pickerVersion++;
    _filledFromMap = true;
  }

  /// ◎: asks the phone where it is (the permission question the first time), moves the map there and fills the address.
  Future<void> _useCurrentLocation() async {
    if (_locating) return;
    setState(() { _locating = true; _locationProblem = null; _suggestions = []; });
    String? problem;
    LatLng? here;
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        problem = 'off';
      } else {
        var permission = await Geolocator.checkPermission();
        if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.deniedForever) {
          problem = 'blocked';
        } else if (permission == LocationPermission.denied) {
          problem = 'denied';
        } else {
          final position = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)));
          here = LatLng(position.latitude, position.longitude);
        }
      }
    } catch (_) {
      problem = 'failed';
    }
    if (!mounted) return;
    setState(() { _locating = false; _locationProblem = problem; if (here != null) _me = here; });
    final point = here;
    if (point != null) {
      _map.move(point, 17);
      _center = point;
      await _lookUp(point);
    }
  }

  /// patch-location-permission: a new address asks for the buyer's location as soon as the page opens. If the app has not been
  /// allowed yet, a short explanation comes first ("Allow location" / "Not now"), then the phone's own permission question.
  /// Already allowed: it finds the address straight away. Refused for good: nothing pops up (◎ then explains how to allow it).
  /// Location turned off on the phone: the red note with "Open location settings".
  Future<void> _askOnOpen() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        if (mounted) setState(() => _locationProblem = 'off');
        return;
      }
      final permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.deniedForever || permission == LocationPermission.unableToDetermine) return;
      if (permission == LocationPermission.denied) {
        if (!mounted) return;
        final allow = await _explainLocation();
        if (allow != true || !mounted) return;
      }
      await _useCurrentLocation();
    } catch (_) {
      // only a help: the buyer can still tap ◎, search or type
    }
  }

  Future<bool?> _explainLocation() {
    final palette = LeapPalette.of(context);
    return showModalBottomSheet<bool>(
      context: context,
      backgroundColor: palette.card,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
      builder: (sheet) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 14, 22, 18),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Center(child: Container(width: 42, height: 5, decoration: BoxDecoration(color: palette.line, borderRadius: BorderRadius.circular(3)))),
            const SizedBox(height: 20),
            Center(
              child: Container(
                width: 72, height: 72,
                decoration: const BoxDecoration(color: _navy, shape: BoxShape.circle),
                child: Icon(Icons.my_location, size: 34, color: palette.signal),
              ),
            ),
            const SizedBox(height: 16),
            Text(tr(sheet, 'aperm_title'), textAlign: TextAlign.center, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: palette.ink)),
            const SizedBox(height: 8),
            Text(tr(sheet, 'aperm_body'), textAlign: TextAlign.center, style: TextStyle(fontSize: 13.5, height: 1.4, color: palette.muted)),
            const SizedBox(height: 20),
            SizedBox(
              height: 52,
              child: ElevatedButton.icon(
                key: const ValueKey('allow-location'),
                onPressed: () => Navigator.of(sheet).pop(true),
                icon: const Icon(Icons.my_location, size: 19),
                label: Text(tr(sheet, 'aperm_allow'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
                style: ElevatedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
              ),
            ),
            const SizedBox(height: 6),
            TextButton(onPressed: () => Navigator.of(sheet).pop(false), child: Text(tr(sheet, 'aperm_later'), style: TextStyle(fontWeight: FontWeight.w700, color: palette.muted))),
          ]),
        ),
      ),
    );
  }

  // ---------------- the address search ----------------

  void _onAddressSearchChanged(String query) {
    _debounce?.cancel();
    if (query.trim().length < 3) {
      setState(() => _suggestions = []);
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 600), () async {
      setState(() => _isSearchingAddress = true);
      try {
        final results = await ApiClient().searchAddresses(query);
        if (mounted) setState(() => _suggestions = results);
      } catch (_) {
        // a failed search never blocks typing the address by hand
        if (mounted) setState(() => _suggestions = []);
      } finally {
        if (mounted) setState(() => _isSearchingAddress = false);
      }
    });
  }

  /// A chosen search result: the map goes there and its place fills the fields (the same way as moving the pin).
  void _selectSuggestion(Map<String, dynamic> suggestion) {
    final p = _pointOf(suggestion);
    setState(() { _suggestions = []; _addressSearchController.clear(); });
    FocusScope.of(context).unfocus();
    if (p != null) {
      _map.move(p, 17);
      _center = p;
      _lookUp(p);
    }
  }

  // ---------------- saving ----------------

  Future<void> _submit() async {
    if (_labelChoice != 'other') _labelController.text = trRead(context, _labelChoice == 'home' ? 'amap_home' : 'amap_work');
    final missing = <String>{
      if (_labelController.text.trim().isEmpty) 'label',
      if (_recipientController.text.trim().isEmpty) 'recipient',
      if (_phoneController.text.trim().isEmpty) 'phone',
      if (_countryController.text.trim().isEmpty) 'country',
      if (_cityController.text.trim().isEmpty) 'city',
      if (_streetController.text.trim().isEmpty) 'street',
    };
    if (missing.isNotEmpty) {
      setState(() { _missing = missing; _errorMessage = trRead(context, 'amap_fix_fields'); });
      return;
    }
    if (normalizeCountryNameToEnglish(_selectedCountry) == 'Saudi Arabia' && !_saudiNationalAddressPattern.hasMatch(_nationalAddressController.text.trim())) {
      setState(() => _errorMessage = trRead(context, 'national_address_format_error'));
      return;
    }
    setState(() { _isSubmitting = true; _errorMessage = null; _missing = {}; });
    final token = context.read<AuthState>().token!;
    final savedText = trRead(context, 'amap_saved');
    final payload = {
      'label': _labelController.text.trim(),
      'recipientName': _recipientController.text.trim(),
      'phone': _phoneController.text.trim(),
      'country': normalizeCountryNameToEnglish(_countryController.text.trim()),
      'state': _stateController.text.trim().isEmpty ? null : _stateController.text.trim(),
      'city': _cityController.text.trim(),
      'streetAddress': _streetController.text.trim(),
      'postalCode': _postalController.text.trim().isEmpty ? null : _postalController.text.trim(),
      if (normalizeCountryNameToEnglish(_selectedCountry) == 'Saudi Arabia') 'nationalAddress': _nationalAddressController.text.trim().toUpperCase(),
      if (_makeDefault) 'isDefault': true,
    };
    try {
      if (_isEditing) {
        await ApiClient().updateAddress(token, widget.existing!['id'] as String, payload);
      } else {
        await ApiClient().createAddress(token, payload);
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(savedText), duration: const Duration(seconds: 2)));
      context.pop();
    } on ApiException catch (e) {
      setState(() { _errorMessage = e.message; _isSubmitting = false; });
    }
  }

  // ---------------- the page ----------------

  String? _req(String field) => _missing.contains(field) ? tr(context, 'amap_required') : null;

  Widget _missingNote(String field, String key) => _missing.contains(field)
      ? Padding(padding: const EdgeInsetsDirectional.only(start: 12, top: 4), child: Text(tr(context, key), style: TextStyle(fontSize: 12, color: Theme.of(context).colorScheme.error)))
      : const SizedBox.shrink();

  Widget _roundButton({Key? key, required Widget child, required VoidCallback? onTap, Color? color, String? tooltip}) {
    return Material(
      key: key,
      color: color ?? Colors.white,
      shape: const CircleBorder(),
      elevation: 4,
      shadowColor: Colors.black26,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: Tooltip(message: tooltip ?? '', child: SizedBox(width: 46, height: 46, child: Center(child: child))),
      ),
    );
  }

  Widget _mapArea(LeapPalette palette, double height) {
    final hint = _mapMoving || _filledFromMap || _lookingUp ? 'amap_move_hint' : 'amap_tap_locate';
    return SizedBox(
      height: height,
      child: Stack(children: [
        Positioned.fill(
          child: FlutterMap(
            mapController: _map,
            options: MapOptions(
              initialCenter: _center,
              initialZoom: 12,
              minZoom: 3,
              maxZoom: 19,
              onPositionChanged: _onMapMoved,
              onMapReady: _onMapReady,
              interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
            ),
            children: [
              TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'com.leapautoparts.leap_mobile', maxZoom: 19),
              if (_me != null)
                MarkerLayer(markers: [
                  Marker(
                    point: _me!,
                    width: 22,
                    height: 22,
                    child: Container(decoration: BoxDecoration(color: const Color(0xFF2A7BF6), shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 3), boxShadow: const [BoxShadow(color: Color(0x552A7BF6), blurRadius: 10, spreadRadius: 4)])),
                  ),
                ]),
            ],
          ),
        ),
        // the pin, fixed in the middle; it lifts while the map moves and drops back with a little bounce
        IgnorePointer(
          child: Center(
            child: TweenAnimationBuilder<double>(
              tween: Tween<double>(end: _mapMoving ? 1.0 : 0.0),
              duration: Duration(milliseconds: _mapMoving ? 160 : 420),
              curve: _mapMoving ? Curves.easeOut : Curves.bounceOut,
              builder: (context, lift, _) => Stack(alignment: Alignment.center, clipBehavior: Clip.none, children: [
                Opacity(opacity: 1 - lift * 0.5, child: Transform.scale(scale: 1 - lift * 0.3, child: Container(width: 26, height: 8, decoration: BoxDecoration(color: _navy.withValues(alpha: 0.28), borderRadius: BorderRadius.circular(10))))),
                Transform.translate(
                  offset: Offset(0, -24 - 16 * lift),
                  child: Stack(alignment: Alignment.center, children: [
                    const Icon(Icons.location_on, size: 52, color: _navy, shadows: [Shadow(color: Colors.black38, blurRadius: 8, offset: Offset(0, 3))]),
                    Transform.translate(offset: const Offset(0, -5), child: Container(width: 13, height: 13, decoration: BoxDecoration(color: palette.signal, shape: BoxShape.circle))),
                  ]),
                ),
              ]),
            ),
          ),
        ),
        // back, the hint, ◎
        Positioned(
          top: MediaQuery.of(context).padding.top + 8,
          left: 14,
          right: 14,
          child: Row(children: [
            _roundButton(child: Icon(Directionality.of(context) == TextDirection.rtl ? Icons.arrow_forward : Icons.arrow_back, color: _navy), onTap: () => context.pop(), tooltip: MaterialLocalizations.of(context).backButtonTooltip),
            Expanded(
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                  decoration: BoxDecoration(color: _navy, borderRadius: BorderRadius.circular(999)),
                  child: Text(tr(context, hint), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                ),
              ),
            ),
            _roundButton(
              key: const ValueKey('use-current-location'),
              color: _locating || _me != null ? _navy : Colors.white,
              onTap: _locating ? null : _useCurrentLocation,
              tooltip: tr(context, 'addr_loc_use'),
              child: _locating
                  ? SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: palette.signal))
                  : Icon(Icons.my_location, color: _me != null ? palette.signal : _navy),
            ),
          ]),
        ),
        // OpenStreetMap's credit, as its tile policy asks
        PositionedDirectional(
          end: 8,
          bottom: 34,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.85), borderRadius: BorderRadius.circular(6)),
            child: const Text('© OpenStreetMap', style: TextStyle(fontSize: 9.5, color: Colors.black54)),
          ),
        ),
      ]),
    );
  }

  Widget _foundAddress(LeapPalette palette) {
    final street = _streetController.text.trim();
    final line2 = [
      [_cityController.text.trim(), _countryController.text.trim()].where((s) => s.isNotEmpty).join(context.read<LanguageState>().isArabic ? '، ' : ', '),
      _postalController.text.trim(),
    ].where((s) => s.isNotEmpty).join(' · ');
    return Row(children: [
      Container(
        width: 42, height: 42,
        decoration: BoxDecoration(color: palette.signal.withValues(alpha: 0.16), borderRadius: BorderRadius.circular(13)),
        child: Icon(Icons.place, color: palette.signalDark),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 200),
          child: _lookingUp || _locating
              ? Row(key: const ValueKey('finding'), children: [
                  SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: palette.signal)),
                  const SizedBox(width: 10),
                  Text(tr(context, 'amap_finding'), style: TextStyle(color: palette.muted, fontWeight: FontWeight.w600)),
                ])
              : Column(key: ValueKey('a-$street-$line2'), crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(street.isNotEmpty ? street : tr(context, 'amap_where_title'), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: palette.ink)),
                  const SizedBox(height: 2),
                  Text(line2.isNotEmpty ? line2 : tr(context, 'amap_where_sub'), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, color: palette.muted)),
                ]),
        ),
      ),
    ]);
  }

  Widget _problemBox() {
    final problem = _locationProblem;
    if (problem == null) return const SizedBox.shrink();
    final error = Theme.of(context).colorScheme.error;
    return Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(color: error.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(12), border: Border.all(color: error.withValues(alpha: 0.4))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(tr(context, problem == 'off' ? 'addr_loc_off' : problem == 'failed' ? 'addr_loc_failed' : 'addr_loc_denied'), style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: error)),
        if (problem == 'off' || problem == 'blocked')
          TextButton(
            style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 36), tapTargetSize: MaterialTapTargetSize.shrinkWrap),
            onPressed: () => problem == 'off' ? Geolocator.openLocationSettings() : Geolocator.openAppSettings(),
            child: Text(tr(context, problem == 'off' ? 'addr_loc_open_location' : 'addr_loc_open_app'), style: const TextStyle(fontWeight: FontWeight.w800, decoration: TextDecoration.underline)),
          ),
      ]),
    );
  }

  Widget _labelChip(LeapPalette palette, String value, IconData icon, String key) {
    final on = _labelChoice == value;
    return Expanded(
      child: Material(
        color: on ? _navy : palette.card,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(13), side: BorderSide(color: on ? _navy : palette.line, width: 1.5)),
        child: InkWell(
          borderRadius: BorderRadius.circular(13),
          onTap: () => setState(() {
            _labelChoice = value;
            if (value == 'other' && _labelWords.values.any((w) => w.contains(_labelController.text.trim()))) _labelController.clear();
            _missing.remove('label');
          }),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Icon(icon, size: 17, color: on ? Colors.white : palette.ink),
              const SizedBox(width: 6),
              Flexible(child: Text(tr(context, key), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: on ? Colors.white : palette.ink))),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _sectionTitle(LeapPalette palette, String key) => Padding(
        padding: const EdgeInsets.only(top: 20, bottom: 10),
        child: Text(tr(context, key).toUpperCase(), style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800, letterSpacing: 0.6, color: palette.muted)),
      );

  @override
  Widget build(BuildContext context) {
    final palette = LeapPalette.of(context);
    final isAr = context.watch<LanguageState>().isArabic;
    final media = MediaQuery.of(context);
    final typing = media.viewInsets.bottom > 0;          // the keyboard is up: the map folds away so the field stays in view
    final mapHeight = typing ? 0.0 : (media.size.height * 0.42).clamp(260.0, 420.0);
    final alreadyDefault = _isEditing && widget.existing?['isDefault'] == true;
    final phoneCode = _selectedCountry != null ? kCountryPhoneCodes[normalizeCountryNameToEnglish(_selectedCountry)] : null;

    return Scaffold(
      backgroundColor: palette.chalk,
      body: Column(children: [
        AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
          height: typing ? media.padding.top : mapHeight,
          child: typing ? const SizedBox.shrink() : _mapArea(palette, mapHeight),
        ),
        Expanded(
          child: Transform.translate(
            offset: Offset(0, typing ? 0 : -26),
            child: Container(
              decoration: BoxDecoration(
                color: palette.card,
                borderRadius: const BorderRadius.vertical(top: Radius.circular(26)),
                boxShadow: const [BoxShadow(color: Color(0x1F0A1E32), blurRadius: 24, offset: Offset(0, -6))],
              ),
              child: Column(children: [
                const SizedBox(height: 10),
                Container(width: 42, height: 5, decoration: BoxDecoration(color: palette.line, borderRadius: BorderRadius.circular(3))),
                if (typing)
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: IconButton(icon: Icon(isAr ? Icons.arrow_forward : Icons.arrow_back), onPressed: () => context.pop()),
                  ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(18, 12, 18, 16),
                    children: [
                      _foundAddress(palette),
                      if (_filledFromMap && !_lookingUp)
                        Padding(
                          padding: const EdgeInsets.only(top: 10),
                          child: Row(children: [
                            Icon(Icons.check_circle, size: 16, color: palette.gauge),
                            const SizedBox(width: 6),
                            Expanded(child: Text(tr(context, 'amap_check'), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: palette.muted))),
                          ]),
                        ),
                      _problemBox(),
                      const SizedBox(height: 14),
                      PremiumWell(child: TextField(
                        controller: _addressSearchController,
                        onChanged: _onAddressSearchChanged,
                        decoration: InputDecoration(
                          labelText: tr(context, 'search_for_address_hint'),
                          prefixIcon: const Icon(Icons.search),
                          suffixIcon: _isSearchingAddress ? const Padding(padding: EdgeInsets.all(12), child: SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))) : null,
                        ),
                      )),
                      if (_suggestions.isNotEmpty)
                        Container(
                          margin: const EdgeInsets.only(top: 4),
                          decoration: Premium.cardFor(palette, radius: 8),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: _suggestions.map((s) => ListTile(
                                  dense: true,
                                  leading: const Icon(Icons.location_on_outlined, size: 18),
                                  title: Text(s['display_name'] as String, style: const TextStyle(fontSize: 12.5), maxLines: 2, overflow: TextOverflow.ellipsis),
                                  onTap: () => _selectSuggestion(s),
                                )).toList(),
                          ),
                        ),
                      const SizedBox(height: 14),
                      Row(children: [
                        _labelChip(palette, 'home', Icons.home_outlined, 'amap_home'),
                        const SizedBox(width: 8),
                        _labelChip(palette, 'work', Icons.work_outline, 'amap_work'),
                        const SizedBox(width: 8),
                        _labelChip(palette, 'other', Icons.add, 'amap_other'),
                      ]),
                      if (_labelChoice == 'other') ...[
                        const SizedBox(height: 12),
                        PremiumWell(child: TextField(
                          controller: _labelController,
                          onChanged: (_) { if (_missing.contains('label')) setState(() => _missing.remove('label')); },
                          decoration: InputDecoration(labelText: tr(context, 'label_field'), hintText: tr(context, 'amap_other_hint'), prefixIcon: const Icon(Icons.label_outline), errorText: _req('label')),
                        )),
                      ],
                      _sectionTitle(palette, 'amap_details'),
                      CSCPickerPlus(
                        key: ValueKey('csc-$_pickerVersion'),
                        layout: Layout.vertical,
                        countryStateLanguage: isAr ? CountryStateLanguage.arabic : CountryStateLanguage.englishOrNative,
                        // the flag only in the list: with it in the value, the Saudi check below never matched
                        flagState: CountryFlag.SHOW_IN_DROP_DOWN_ONLY,
                        dropdownDecoration: Premium.cardFor(palette, radius: 8),
                        disabledDropdownDecoration: Premium.cardFor(palette, radius: 8),
                        currentCountry: _selectedCountry,
                        currentCity: _selectedCity,
                        onCountryChanged: (value) {
                          setState(() {
                            _selectedCountry = value.trim();      // trim(): the package leaves 2 spaces of the flag prefix
                            _countryController.text = value.trim();
                            _missing.remove('country');
                            _selectedCity = null;                 // a city of the old country must not stay chosen
                            _cityController.text = '';
                          });
                        },
                        onStateChanged: (value) {
                          setState(() {
                            _selectedState = value ?? '';
                            _stateController.text = value ?? '';
                          });
                        },
                        onCityChanged: (value) {
                          setState(() {
                            _selectedCity = value ?? '';
                            _cityController.text = value ?? '';
                            _missing.remove('city');
                          });
                        },
                      ),
                      _missingNote('country', 'amap_pick_country'),
                      if (!_missing.contains('country')) _missingNote('city', 'amap_pick_city'),
                      if (normalizeCountryNameToEnglish(_selectedCountry) == 'Saudi Arabia') ...[
                        const SizedBox(height: 12),
                        PremiumWell(child: TextField(
                          controller: _nationalAddressController,
                          textCapitalization: TextCapitalization.characters,
                          maxLength: 8,
                          decoration: InputDecoration(
                            labelText: tr(context, 'national_address_field'),
                            hintText: 'RRRD2929',
                            prefixIcon: const Icon(Icons.badge_outlined),
                            counterText: '',
                            errorText: _nationalAddressController.text.isNotEmpty && !_saudiNationalAddressPattern.hasMatch(_nationalAddressController.text)
                                ? tr(context, 'national_address_format_error')
                                : null,
                          ),
                          onChanged: (_) => setState(() {}),
                        )),
                      ],
                      const SizedBox(height: 12),
                      PremiumWell(child: TextField(
                        controller: _streetController,
                        onChanged: (_) => setState(() => _missing.remove('street')),
                        decoration: InputDecoration(labelText: tr(context, 'amap_street'), hintText: tr(context, 'amap_street_hint'), prefixIcon: const Icon(Icons.home_outlined), errorText: _req('street')),
                      )),
                      const SizedBox(height: 12),
                      PremiumWell(child: TextField(controller: _postalController, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: tr(context, 'amap_postal_optional'), prefixIcon: const Icon(Icons.markunread_mailbox_outlined)))),
                      _sectionTitle(palette, 'amap_who'),
                      PremiumWell(child: TextField(
                        controller: _recipientController,
                        onChanged: (_) { if (_missing.contains('recipient')) setState(() => _missing.remove('recipient')); },
                        decoration: InputDecoration(labelText: tr(context, 'recipient_name_field'), prefixIcon: const Icon(Icons.person_outline), errorText: _req('recipient')),
                      )),
                      const SizedBox(height: 12),
                      PremiumWell(child: TextField(
                        controller: _phoneController,
                        keyboardType: TextInputType.phone,
                        onChanged: (_) { if (_missing.contains('phone')) setState(() => _missing.remove('phone')); },
                        decoration: InputDecoration(
                          labelText: tr(context, 'phone_field'),
                          prefixIcon: const Icon(Icons.phone_outlined),
                          prefixText: phoneCode != null ? '$phoneCode ' : null,
                          prefixStyle: TextStyle(fontWeight: FontWeight.w800, color: palette.ink),
                          errorText: _req('phone'),
                        ),
                      )),
                    ],
                  ),
                ),
                // Confirm address, always visible
                SafeArea(
                  top: false,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(18, 6, 18, 12),
                    decoration: BoxDecoration(border: Border(top: BorderSide(color: palette.line))),
                    child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      if (_errorMessage != null)
                        Padding(padding: const EdgeInsets.only(top: 4, bottom: 2), child: Text(_errorMessage!, style: TextStyle(color: Theme.of(context).colorScheme.error, fontSize: 12.5, fontWeight: FontWeight.w600))),
                      if (!typing)
                        SwitchListTile.adaptive(
                          contentPadding: EdgeInsets.zero,
                          dense: true,
                          title: Text(tr(context, 'amap_default'), style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: palette.ink)),
                          value: _makeDefault,
                          onChanged: alreadyDefault ? null : (v) => setState(() => _makeDefault = v),
                        ),
                      SizedBox(
                        height: 52,
                        child: ElevatedButton(
                          onPressed: _isSubmitting ? null : _submit,
                          style: ElevatedButton.styleFrom(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                          child: _isSubmitting
                              ? SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: palette.onSignal))
                              : Text(tr(context, 'amap_confirm'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15.5)),
                        ),
                      ),
                    ]),
                  ),
                ),
              ]),
            ),
          ),
        ),
      ]),
    );
  }
}
