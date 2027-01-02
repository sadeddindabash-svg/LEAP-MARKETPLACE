import 'package:flutter/material.dart';
import '../../widgets/premium.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/auth_state.dart';
import '../../core/language_state.dart';
import '../../core/garage_state.dart';
import '../../models/vehicle.dart';
import '../../services/api_client.dart';
import '../search/vehicle_filter_sheet.dart';
import '../../widgets/skeleton.dart';
import '../../widgets/top_selling.dart';      // patch-top-selling-app

/// How many vehicles a buyer can save. The SERVER enforces the same number (services/api/src/modules/garage/routes.js); this is only so the screen can show
/// "3 / 5" and not open the add sheet when the garage is full. A test on the website's side fails if the two ever disagree.
const int kMaxGarageVehicles = 5;

/// BUY-004, BUY-010–012: saved vehicles ("My Garage") drive the fitment
/// filter across the rest of the app.
///
/// REAL BUG FOUND AND FIXED HERE (backend migration 044): this screen
/// used to push a separate '/garage/add' route (add_vehicle_screen.dart)
/// built on the flat, unpopulated-for-matching vehicles table -- a
/// saved vehicle could never filter the catalog to a real product.
/// Now reuses VehicleFilterSheet directly (the same real Brand->Model->
/// Generation->Year picker the search filter already uses), against
/// the real, populated structured cascade. add_vehicle_screen.dart is
/// no longer routed to and has been removed.
///
/// REAL BUG FOUND AND FIXED HERE, reported by an actual person testing
/// on a real device, and only fully diagnosed via their own real
/// Chrome DevTools Network tab: after adding a vehicle, the real
/// backend genuinely saved it and genuinely returned it in the very
/// next real fetch (confirmed directly from the real response body,
/// not assumed) -- but it didn't appear on screen until a manual
/// refresh. This screen used to re-wrap that already-fetched result in
/// a brand new `Future.value(...)` and hand it to a `FutureBuilder` --
/// which resets its own internal snapshot to a waiting state and only
/// picks up a new Future's value on a LATER microtask, not
/// synchronously within the same `setState` -- a real, subtle timing
/// gap that this rewrite removes entirely by keeping the vehicle list
/// in a plain `List<Vehicle>?` field instead, updated directly and
/// synchronously, with no FutureBuilder replacement-future involved in
/// the add/remove path at all. FutureBuilder is now only used once,
/// for the real initial load.
///
/// Requires login — there's no guest "garage" concept, unlike guest
/// checkout; saving a vehicle only makes sense tied to an account.
/// A version's name and its engine and seats, in the app's language (the English text where there is no Arabic one).
String _versionTitle(Map<String, dynamic> v, bool isAr) {
  final ar = v['nameAr'] as String?;
  return isAr && ar != null && ar.isNotEmpty ? ar : (v['name'] as String? ?? '');
}

String _versionDetails(Map<String, dynamic> v, bool isAr) {
  final engineAr = v['engineAr'] as String?;
  final engine = isAr && engineAr != null && engineAr.isNotEmpty ? engineAr : (v['engine'] as String? ?? '');
  final seats = v['seats'];
  return seats is int ? '$engine · ${seatsText(isAr, seats)}' : engine;
}

class GarageScreen extends StatefulWidget {
  const GarageScreen({super.key});

  @override
  State<GarageScreen> createState() => _GarageScreenState();
}

class _GarageScreenState extends State<GarageScreen> {
  late Future<List<Vehicle>> _initialLoadFuture;
  List<Vehicle>? _vehicles;
  String? _loadError;

  @override
  void initState() {
    super.initState();
    _initialLoadFuture = _load();
    _initialLoadFuture.then((v) {
      if (mounted) setState(() => _vehicles = v);
    }).catchError((e) {
      if (mounted) setState(() => _loadError = e.toString());
    });
  }

  Future<List<Vehicle>> _load() async {
    final auth = context.read<AuthState>();
    if (!auth.isLoggedIn) return [];
    return ApiClient().fetchMyGarage(auth.token!);
  }

  Future<void> _remove(Vehicle v) async {
    final auth = context.read<AuthState>();
    try {
      // removeVehicleFromGarage already returns the real, updated list
      // directly from the real DELETE response. Set directly into
      // _vehicles (a plain field, not wrapped in a new Future handed to
      // a FutureBuilder) -- see this file's own header comment for why.
      // patch-garage-optional-year: a car saved without its year is found by its model
      final updatedGarage = v.hasYear
          ? await ApiClient().removeVehicleFromGarage(auth.token!, v.generationId, v.year, versionId: v.versionId)
          : await ApiClient().removeModelFromGarage(auth.token!, v.modelId ?? '');
      if (mounted) {
        setState(() => _vehicles = updatedGarage);
        context.read<GarageState>().notifyGarageChanged();
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _setDefault(Vehicle v) async {
    final auth = context.read<AuthState>();
    try {
      // Same safe, direct pattern as add/_remove above -- see this
      // file's own header comment for why a Future.value()/
      // FutureBuilder replacement was never used here.
      final updatedGarage = v.hasYear      // patch-garage-optional-year
          ? await ApiClient().setDefaultVehicle(auth.token!, v.generationId, v.year, versionId: v.versionId)
          : await ApiClient().setDefaultModel(auth.token!, v.modelId ?? '');
      if (mounted) {
        setState(() => _vehicles = updatedGarage);
        context.read<GarageState>().notifyGarageChanged();
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  // Real confirmation dialog -- closes a real, genuine inconsistency:
  // the addresses screen already asks for confirmation before a real
  // delete; this screen removed a vehicle immediately with no safety
  // net at all for an equally irreversible action (fitment filtering,
  // saved default vehicle, etc. all rely on this).
  void _confirmRemove(Vehicle v) {
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        content: Text(tr(context, 'remove_vehicle_confirm')),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: Text(tr(context, 'cancel'))),
          TextButton(
            onPressed: () { Navigator.of(dialogContext).pop(); _remove(v); },
            child: Text(tr(context, 'delete'), style: const TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
  }

  bool get _isFull => (_vehicles?.length ?? 0) >= kMaxGarageVehicles;

  Future<void> _addVehicle() async {
    if (_isFull) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr(context, 'garage_limit_note'))));
      return;
    }
    final selection = await showModalBottomSheet<VehicleFilterSelection>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const VehicleFilterSheet(allowModelSave: true),      // patch-garage-optional-year: the year is optional
    );
    if (selection == null) return;
    final auth = context.read<AuthState>();
    try {
      if (selection.isModelOnly) {      // patch-garage-optional-year: saved as just the brand and model
        final saved = await ApiClient().addModelToGarage(auth.token!, selection.modelId!);
        if (mounted) {
          setState(() => _vehicles = saved);
          context.read<GarageState>().notifyGarageChanged();
        }
        return;
      }
      // addVehicleToGarage already returns the real, updated list --
      // POST /garage/me itself only returns the single newly-added
      // vehicle (a real backend constraint), so this makes its own
      // real internal follow-up fetch and returns THAT. Set directly
      // into _vehicles (a plain field), not wrapped in a new Future
      // handed to a FutureBuilder -- see this file's own header
      // comment for the real timing bug that caused.
      //
      // Real fallback for "Any year in this generation" (year: null) --
      // My Garage always needs ONE definite year (this is meant to be
      // the buyer's own exact car), unlike search where "any year"
      // genuinely means "don't narrow." Falls back to the generation's
      // own real starting year, never a placeholder.
      final year = selection.year ?? selection.yearStart;
      // A year that has versions offers them; the version is optional (patch-garage-optional-year): "Skip" saves the car without it. Closing the list saves nothing.
      String? versionId;
      final versions = await ApiClient().fetchVersionsForGeneration(selection.generationId);
      if (versions.isNotEmpty) {
        if (!mounted) return;
        versionId = await _pickVersion(versions, allowSkip: true);
        if (versionId == null) return;
        if (versionId.isEmpty) versionId = null;
      }
      final updatedGarage = await ApiClient().addVehicleToGarage(auth.token!, selection.generationId, year, versionId: versionId);
      if (mounted) {
        setState(() => _vehicles = updatedGarage);
        context.read<GarageState>().notifyGarageChanged();
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  /// The list of a year's versions (name, engine and seats): the buyer taps one. Null when the list is closed without choosing.
  Future<String?> _pickVersion(List<dynamic> versions, {bool allowSkip = false}) {
    final isAr = context.read<LanguageState>().isArabic;
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(tr(sheetContext, 'choose_version_title'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            ),
            ...versions.map((raw) {
              final v = raw as Map<String, dynamic>;
              return ListTile(
                title: Text(_versionTitle(v, isAr)),
                subtitle: Text(_versionDetails(v, isAr)),
                onTap: () => Navigator.of(sheetContext).pop(v['id'] as String),
              );
            }),
            if (allowSkip)      // patch-garage-optional-year: '' = save without a version
              ListTile(
                title: Text(tr(sheetContext, 'skip_version'), style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text(tr(sheetContext, 'skip_version_note')),
                onTap: () => Navigator.of(sheetContext).pop(''),
              ),
          ],
        ),
      ),
    );
  }

  /// Gives a car saved before versions existed (a car with no version) its version.
  Future<void> _chooseVersion(Vehicle v) async {
    final auth = context.read<AuthState>();
    try {
      final versions = await ApiClient().fetchVersionsForGeneration(v.generationId);
      if (!mounted || versions.isEmpty) return;
      final versionId = await _pickVersion(versions);
      if (versionId == null) return;
      final updatedGarage = await ApiClient().chooseGarageVersion(auth.token!, v.generationId, v.year, versionId);
      if (mounted) {
        setState(() => _vehicles = updatedGarage);
        context.read<GarageState>().notifyGarageChanged();
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  // Real pull-to-refresh (new) -- closes a real gap: this screen had
  // no way to manually refresh at all before, matching the same real
  // gesture already added to every other list screen in the app
  // earlier this session. Reuses the exact same real _load() already
  // used for the initial fetch.
  Future<void> _handleRefresh() async {
    try {
      final vehicles = await _load();
      if (mounted) setState(() { _vehicles = vehicles; _loadError = null; });
    } catch (e) {
      if (mounted) setState(() => _loadError = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final isAr = context.watch<LanguageState>().isArabic;

    if (!auth.isLoggedIn) {
      return Scaffold(
        appBar: AppBar(title: Text(tr(context, 'my_garage'))),
        body: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.directions_car_outlined, size: 40, color: LeapPalette.of(context).muted),
              const SizedBox(height: 12),
              Text(
                tr(context, 'garage_login_prompt'),
                textAlign: TextAlign.center,
                style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 13),
              ),
              const SizedBox(height: 16),
              ElevatedButton(onPressed: () => context.push('/login'), child: Text(tr(context, 'log_in'))),
            ],
          ),
        ),
      );
    }

    Widget body;
    if (_loadError != null) {
      body = RefreshIndicator(
        onRefresh: _handleRefresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 80),
              child: Center(child: Text('${tr(context, 'could_not_load_garage')} $_loadError', style: TextStyle(color: LeapPalette.of(context).muted))),
            ),
          ],
        ),
      );
    } else if (_vehicles == null) {
      body = const ListSkeleton();
    } else {
      final vehicles = _vehicles!;
      final palette = LeapPalette.of(context);
      body = RefreshIndicator(
        onRefresh: _handleRefresh,
        child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          for (final v in vehicles)
            Container(
              key: ValueKey(v.id),
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.all(16),
              decoration: Premium.cardFor(palette, radius: 14, ring: v.isDefault ? palette.signal : null),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Real photo hero area, square, sized to the full
                  // width the card has available -- confirmed against
                  // several real rendered mockups before building
                  // this. Same real fallback chain and same real
                  // BoxFit.contain containment (never cropped) as the
                  // Home screen's own "Shopping for" card.
                  AspectRatio(
                    aspectRatio: 1,
                    child: Container(
                      width: double.infinity,
                      // the car photo or brand logo sits straight on the card (a clear background), only the card is raised
                      padding: const EdgeInsets.all(8),
                      child: v.heroPhotoUrl != null
                          ? CachedNetworkImage(
                              imageUrl: ApiClient.resolveMediaUrl(v.heroPhotoUrl!),
                              fit: BoxFit.contain,
                              fadeInDuration: const Duration(milliseconds: 300),
                              errorWidget: (context, url, error) => Icon(Icons.directions_car, size: 56, color: palette.muted),
                            )
                          : Icon(Icons.directions_car, size: 56, color: palette.muted),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Icon(Icons.badge_outlined, size: 14, color: palette.muted),
                      const SizedBox(width: 6),
                      Text(
                        (v.isDefault ? tr(context, 'default_vehicle_label') : tr(context, 'saved_vehicle_label')).toUpperCase(),
                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: palette.muted, letterSpacing: 1),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  // The model name has the whole width (the card's buttons sit side by side under the details).
                  Text(v.labelFor(isAr), style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17, color: palette.ink)),
                  const SizedBox(height: 2),
                  Text(v.hasYear ? v.subLabel : tr(context, 'garage_no_year'), style: TextStyle(fontSize: 12.5, color: palette.muted)),      // patch-garage-optional-year
                  if (v.hasVersion) ...[
                    const SizedBox(height: 4),
                    Text(v.versionNameFor(isAr) ?? '', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: palette.ink)),
                    if ((v.versionEngineFor(isAr) ?? '').isNotEmpty) Text(v.versionEngineFor(isAr)!, style: TextStyle(fontSize: 12.5, color: palette.muted)),
                    if (v.versionSeats != null) Text(seatsText(isAr, v.versionSeats!), style: TextStyle(fontSize: 12.5, color: palette.muted)),
                  ] else if (v.hasYear && v.versionCount > 0) ...[
                    const SizedBox(height: 4),
                    Text(tr(context, 'garage_no_version'), style: TextStyle(fontSize: 12.5, color: palette.muted)),
                    TextButton(onPressed: () => _chooseVersion(v), child: Text(tr(context, 'garage_choose_version'))),
                  ],
                  const SizedBox(height: 14),
                  // "Set as default" (or the Default badge) and "Remove vehicle" side by side, then "View compatible parts" across the card.
                  Row(
                    children: [
                      Expanded(
                        child: v.isDefault
                            ? Container(
                                height: 42,
                                alignment: Alignment.center,
                                padding: const EdgeInsets.symmetric(horizontal: 10),
                                decoration: BoxDecoration(color: palette.signal.withOpacity(0.14), borderRadius: BorderRadius.circular(22)),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(Icons.star, size: 15, color: palette.signal),
                                    const SizedBox(width: 6),
                                    Flexible(child: Text(tr(context, 'default_vehicle_label'), maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: palette.signal))),
                                  ],
                                ),
                              )
                            : OutlinedButton(
                                onPressed: () => _setDefault(v),
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size.fromHeight(42),
                                  padding: const EdgeInsets.symmetric(horizontal: 10),
                                  foregroundColor: palette.ink,
                                  side: BorderSide(color: palette.line),
                                  shape: const StadiumBorder(),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(Icons.star_border, size: 15),
                                    const SizedBox(width: 6),
                                    Flexible(child: Text(tr(context, 'set_as_default_short'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700))),
                                  ],
                                ),
                              ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => _confirmRemove(v),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size.fromHeight(42),
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            foregroundColor: Theme.of(context).colorScheme.error,
                            side: BorderSide(color: Theme.of(context).colorScheme.error.withOpacity(0.35)),
                            shape: const StadiumBorder(),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.close, size: 15),
                              const SizedBox(width: 6),
                              Flexible(child: Text(tr(context, 'remove_vehicle'), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700))),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: () => context.push('/vehicle-parts', extra: v),
                      style: ElevatedButton.styleFrom(backgroundColor: palette.signal, foregroundColor: palette.onSignal, elevation: 0, minimumSize: const Size.fromHeight(44), shape: const StadiumBorder()),
                      child: Text(tr(context, 'view_compatible_parts'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                    ),
                  ),
                ],
              ),
            ),
          OutlinedButton.icon(
            onPressed: _addVehicle,
            style: _isFull ? OutlinedButton.styleFrom(foregroundColor: Theme.of(context).disabledColor) : null,
            icon: const Icon(Icons.add),
            label: Text(tr(context, 'add_a_vehicle')),
          ),
          // patch-top-selling-app: the best sellers for the buyer's main car (the default one, else the first)
          if (vehicles.isNotEmpty)
            Builder(builder: (context) {
              final main = vehicles.firstWhere((v) => v.isDefault, orElse: () => vehicles.first);
              final id = main.modelId;
              if (id == null || id.isEmpty) return const SizedBox.shrink();
              final name = '${isAr && (main.brandAr ?? '').isNotEmpty ? main.brandAr : main.brand} ${isAr && (main.modelAr ?? '').isNotEmpty ? main.modelAr : main.model}';
              return Padding(padding: const EdgeInsets.only(top: 18), child: CarTopSelling(key: ValueKey(id), modelId: id, carName: name));
            }),
        ],
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(tr(context, 'my_garage')),
        actions: [
          if (_vehicles != null && _vehicles!.isNotEmpty)
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 16),
              child: Center(child: Text('${_vehicles!.length} / $kMaxGarageVehicles')),
            ),
        ],
      ),
      body: body,
    );
  }
}
