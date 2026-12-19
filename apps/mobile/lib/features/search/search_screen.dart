import 'dart:async';
import 'package:flutter/material.dart';
import '../../widgets/page_menu_button.dart';      // patch-leap-decides-share
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../core/recent_searches.dart';
import '../../widgets/skeleton.dart';
import '../../widgets/product_card.dart';
import '../../core/language_state.dart';
import '../../core/auth_state.dart';
import '../../models/product.dart';
import '../../services/api_client.dart';
import '../../core/visit_counter.dart';      // patch-visitors
import 'package:speech_to_text/speech_to_text.dart' as stt;
import 'vehicle_filter_sheet.dart';
import 'sort_and_price_sheet.dart';
import '../../models/vehicle.dart';      // patch-search-live-cards
import '../../core/currency_state.dart';      // patch-search-live-cards

/// BUY-0xx: real product search — part name, OEM number, category, or
/// vehicle brand/model. Was a dead, read-only text field on the home
/// screen before this ("TODO: wire to search screen") — this is that
/// wiring, plus the actual results screen.
class SearchScreen extends StatefulWidget {
  // Real pre-filled query (new, #15) -- lets a real caller (Shop by
  // Symptom) land here with a real search already running, rather
  // than requiring the person to type it themselves.
  final String? initialQuery;
  const SearchScreen({super.key, this.initialQuery});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _controller = TextEditingController();
  Timer? _debounce;
  List<Product>? _results;
  bool _isSearching = false;
  String? _error;
  String _lastQuery = '';
  // Real Brand/Model/Generation(Year) filter (new) -- see
  // vehicle_filter_sheet.dart. Null means no vehicle filter applied.
  VehicleFilterSelection? _vehicleFilter;
  // Real sort/price-range filter (new), now with real per-session
  // persistence (#25) -- initialized from the real static holder
  // below, so a filter chosen on an earlier visit to this screen
  // within the same real app run is still applied when returning,
  // rather than being silently lost every time this screen is
  // disposed and reopened. Resets naturally on a real app restart
  // (the static field's own real lifetime), matching "remembered per
  // session" exactly -- deliberately not persisted to disk, since a
  // filter from days ago silently still being active would be more
  // surprising than helpful.
  SortAndPriceSelection? _sortAndPrice = _lastUsedSortAndPrice;
  static SortAndPriceSelection? _lastUsedSortAndPrice;
  // Real clipboard detection (#89) -- the offered text, if any, and
  // the last real clipboard content already offered/dismissed this
  // session (avoids re-prompting for the exact same real content).
  String? _clipboardSuggestion;
  static String? _lastOfferedClipboardContent;
  // Real recently-searched terms (new) -- see core/recent_searches.dart.
  List<String> _recentSearches = [];
  // Real trending searches (new) -- see ApiClient.fetchTrendingSearches's
  // own header comment; genuinely aggregated platform-wide data, not a
  // hardcoded example list.
  List<String> _trendingSearches = [];
  // Real autocomplete suggestions (#28) -- shown while actively
  // typing, before a real search has actually run yet.
  List<String> _autocompleteSuggestions = [];
  // Real voice search (#13) -- on-device speech-to-text, no cloud API
  // key needed. _isListening drives the mic icon's visual state.
  final stt.SpeechToText _speech = stt.SpeechToText();
  bool _isListening = false;
  bool _speechAvailable = false;
  // patch-search-live-cards: "All cars" (always when the page opens) or the garage's default car; while typing the parts show as simple
  // one-line cards, pressing Search (or "See all") shows the full results with filters
  Vehicle? _myCar;
  bool _useMyCar = false;
  bool _fullResults = false;

  Future<void> _loadMyCar() async {
    final auth = context.read<AuthState>();
    if (!auth.isLoggedIn) return;
    try {
      final garage = await ApiClient().fetchMyGarage(auth.token!);
      if (!mounted) return;
      setState(() => _myCar = garage.isEmpty ? null : garage.firstWhere((v) => v.isDefault, orElse: () => garage.first));
    } catch (_) {}
  }

  void _setMyCar(bool on) {
    if (on && _myCar == null) {
      context.push('/garage').then((_) { if (mounted) _loadMyCar(); });
      return;
    }
    setState(() => _useMyCar = on);
    _debounce?.cancel();
    final q = _controller.text.trim();
    if (q.length >= 2 || _fullResults) _runSearch(q);
  }

  String _carShort(Vehicle v, bool ar) => '${ar && (v.brandAr ?? '').isNotEmpty ? v.brandAr : v.brand} ${ar && (v.modelAr ?? '').isNotEmpty ? v.modelAr : v.model}';

  @override
  void initState() {
    super.initState();
    RecentSearches.load().then((terms) {
      if (mounted) setState(() => _recentSearches = terms);
    });
    WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _loadMyCar(); });      // patch-search-live-cards
    // Real, best-effort load -- a real failure here (e.g. no network
    // yet) should never block the rest of this screen; the section
    // simply stays hidden if it doesn't load, matching
    // _recentSearches' own null-safe empty-list default.
    ApiClient().fetchTrendingSearches().then((terms) {
      if (mounted) setState(() => _trendingSearches = terms);
    }).catchError((_) {});
    if (widget.initialQuery != null && widget.initialQuery!.isNotEmpty) {
      _controller.text = widget.initialQuery!;
      _runSearch(widget.initialQuery!);
    }
    // Real clipboard detection (#89) -- offers to search a plausible-
    // looking real part number found on the clipboard. Real, honest
    // heuristic rather than blindly offering any clipboard content:
    // short (3-30 chars, a real sentence or URL would be longer),
    // contains at least one real digit (typical of a real part/OEM
    // number), and isn't a URL or email. Session-level dedup (the
    // static field) avoids re-offering the exact same real clipboard
    // content every time this screen reopens.
    _checkClipboardForPartNumber();
    // Real, best-effort init -- a real failure (no mic permission,
    // unsupported platform) just leaves the mic button hidden rather
    // than breaking the rest of this real screen.
    // patch-search-rows: no voice search on this page any more (and no microphone permission asked)
  }

  Future<void> _toggleListening() async {
    if (_isListening) {
      await _speech.stop();
      if (mounted) setState(() => _isListening = false);
      return;
    }
    setState(() => _isListening = true);
    await _speech.listen(
      onResult: (result) {
        _controller.text = result.recognizedWords;
        _controller.selection = TextSelection.fromPosition(TextPosition(offset: _controller.text.length));
        if (result.finalResult) {
          setState(() => _isListening = false);
          _debounce?.cancel();
          _runSearch(result.recognizedWords.trim());
        }
      },
    );
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _controller.dispose();
    if (_isListening) _speech.stop();
    super.dispose();
  }

  Future<void> _checkClipboardForPartNumber() async {
    try {
      final data = await Clipboard.getData(Clipboard.kTextPlain);
      final text = data?.text?.trim();
      if (text == null || text.isEmpty) return;
      if (text == _lastOfferedClipboardContent) return; // already offered/dismissed this real content this session
      final looksLikePartNumber = text.length >= 3 &&
          text.length <= 30 &&
          RegExp(r'\d').hasMatch(text) &&
          !text.contains(' ') &&
          !text.contains('@') &&
          !text.toLowerCase().startsWith('http');
      if (looksLikePartNumber && mounted) {
        setState(() => _clipboardSuggestion = text);
      }
    } catch (_) {
      // Real, honest no-op -- a real failure reading the clipboard
      // (e.g. no permission on some platforms) just means no
      // suggestion, never breaks the rest of this real screen.
    }
  }

  void _onChanged(String query) {
    _debounce?.cancel();
    // Real, lightweight rebuild (new) -- so the search field's own real
    // clear ("×") button shows/hides immediately as the buyer types,
    // independent of the debounced search below. No change to the
    // actual search-triggering logic itself.
    setState(() {});
    // A vehicle filter or a sort/price filter alone is a real, meaningful
    // search ("show me everything under $50") -- only bail out early
    // when there's truly nothing to search by: no text, no filters.
    if (query.trim().isEmpty && _vehicleFilter == null && (_sortAndPrice == null || _sortAndPrice!.isEmpty)) {
      setState(() { _results = null; _error = null; _autocompleteSuggestions = []; });
      return;
    }
    // Debounced rather than firing a real network request on every
    // keystroke — a real search-as-you-type still shouldn't hammer the
    // backend once per character typed.
    // patch-search-live-cards: typing shows the simple cards (from the 2nd letter); Search on the keyboard shows the full results
    if (_fullResults) setState(() => _fullResults = false);
    if (query.trim().isNotEmpty && query.trim().length < 2 && _vehicleFilter == null && (_sortAndPrice == null || _sortAndPrice!.isEmpty)) {
      setState(() { _results = null; _error = null; });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 300), () {
      _runSearch(query.trim());
      // Real autocomplete (#28) -- fetched alongside the real search
      // itself, sharing the same real debounce rather than a second
      // separate timer.
      if (query.trim().length >= 2) {
        ApiClient().fetchAutocompleteSuggestions(query.trim()).then((suggestions) {
          if (mounted) setState(() => _autocompleteSuggestions = suggestions);
        }).catchError((_) {
          // Real, honest no-op -- a real failure here just means no
          // suggestions, never blocks the actual search running above.
        });
      } else if (mounted) {
        setState(() => _autocompleteSuggestions = []);
      }
    });
  }

  Future<void> _pickVehicleFilter() async {
    final selection = await showModalBottomSheet<VehicleFilterSelection>(
      context: context,
      isScrollControlled: true,
      builder: (_) => const VehicleFilterSheet(modelOnly: true),      // patch-search-no-year: brand and model only
    );
    if (selection == null) return;
    setState(() => _vehicleFilter = selection);
    _debounce?.cancel();
    _runSearch(_controller.text.trim());
  }

  void _clearVehicleFilter() {
    setState(() => _vehicleFilter = null);
    _debounce?.cancel();
    if (_controller.text.trim().isEmpty && (_sortAndPrice == null || _sortAndPrice!.isEmpty)) {
      setState(() { _results = null; _error = null; });
    } else {
      _runSearch(_controller.text.trim());
    }
  }

  Future<void> _pickSortAndPrice() async {
    final selection = await showModalBottomSheet<SortAndPriceSelection>(
      context: context,
      isScrollControlled: true,
      builder: (_) => SortAndPriceSheet(initial: _sortAndPrice),
    );
    if (selection == null) return;
    setState(() => _sortAndPrice = selection.isEmpty ? null : selection);
    _lastUsedSortAndPrice = _sortAndPrice;
    _debounce?.cancel();
    if (_controller.text.trim().isEmpty && _vehicleFilter == null && selection.isEmpty) {
      setState(() { _results = null; _error = null; });
    } else {
      _runSearch(_controller.text.trim());
    }
  }

  void _clearSortAndPrice() {
    setState(() => _sortAndPrice = null);
    _lastUsedSortAndPrice = null;
    _debounce?.cancel();
    if (_controller.text.trim().isEmpty && _vehicleFilter == null) {
      setState(() { _results = null; _error = null; });
    } else {
      _runSearch(_controller.text.trim());
    }
  }

  Future<void> _runSearch(String query) async {
    if (query.isEmpty && _vehicleFilter == null && (_sortAndPrice == null || _sortAndPrice!.isEmpty)) return;
    _lastQuery = query;
    // Real save to recent searches (new) -- only for a genuine real
    // text term, not a vehicle/sort-only search with no actual typed
    // query (there's no "term" to remember in that case).
    if (query.isNotEmpty) {
      VisitCounter.instance.count('search', query: query.length > 120 ? query.substring(0, 120) : query);      // patch-visitors
      RecentSearches.add(query).then((terms) {
        if (mounted) setState(() => _recentSearches = terms);
      });
    }
    setState(() { _isSearching = true; _error = null; });
    try {
      final language = context.read<LanguageState>().language;
      final results = await ApiClient().searchProducts(
        query,
        lang: language,
        // patch-search-no-year: a brand and model (every year); a car picked before this version kept its generation
        // patch-search-live-cards: "My car" = the garage car's brand and model (every year); otherwise any car picked in a filter
        generationId: _useMyCar && _myCar != null ? null : ((_vehicleFilter?.generationId ?? '').isEmpty ? null : _vehicleFilter?.generationId),
        year: _useMyCar && _myCar != null ? null : _vehicleFilter?.year,
        brandId: _useMyCar && _myCar != null ? _myCar!.brandId : _vehicleFilter?.brandId,
        modelId: _useMyCar && _myCar != null ? _myCar!.modelId : _vehicleFilter?.modelId,
        sort: _sortAndPrice?.sort,
        minPrice: _sortAndPrice?.minPrice,
        maxPrice: _sortAndPrice?.maxPrice,
        maxDeliveryDays: _sortAndPrice?.maxDeliveryDays,
      );
      if (_lastQuery == query && mounted) {
        setState(() { _results = results; _isSearching = false; });
      }
    } on ApiException catch (e) {
      if (mounted) setState(() { _error = e.message; _isSearching = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isAr = context.watch<LanguageState>().isArabic;
    final isLoggedIn = context.watch<AuthState>().isLoggedIn;
    final hasQuery = _controller.text.trim().isNotEmpty;
    return Scaffold(
      // patch-search-rows: row 1 = the page's tools (Filter, Save, ⋮; no voice search); row 2 = the search box; row 3 = All cars | the car
      appBar: AppBar(
        title: Text(isAr ? 'البحث' : 'Search'),
        actions: [
          _tool(Icons.tune, isAr ? 'تصفية' : 'Filter', _pickSortAndPrice, on: _sortAndPrice != null && !_sortAndPrice!.isEmpty, key: const Key('search-filter')),
          if (isLoggedIn)
            _tool(Icons.bookmark_add_outlined, isAr ? 'حفظ' : 'Save', hasQuery && _results != null ? () => _showSaveSearchDialog(context, isAr) : null, key: const Key('search-save')),
          const PageMenuButton(),      // patch-leap-decides-share
        ],
      ),
      body: Column(
        children: [
          Container(      // patch-search-rows: row 2, the search box
            margin: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            padding: const EdgeInsetsDirectional.only(end: 4),
            decoration: BoxDecoration(color: LeapPalette.of(context).chalk, borderRadius: BorderRadius.circular(14), border: Border.all(color: LeapPalette.of(context).line, width: 1.5)),
            child: TextField(
          controller: _controller,
          autofocus: true,
          onChanged: _onChanged,
          onSubmitted: (q) { _debounce?.cancel(); setState(() => _fullResults = true); _runSearch(q.trim()); },      // patch-search-live-cards: the full results
          decoration: InputDecoration(
            hintText: isAr ? 'ابحث عن قطعة أو ماركة أو رقم' : 'Search part, brand, or number',
            border: InputBorder.none,
            prefixIcon: const Icon(Icons.search, size: 20),
            // Real "clear" button (new) -- closes a real, common gap:
            // no way to clear the search field except manually
            // selecting and deleting the text. Reuses the exact same
            // reset _onChanged('') already does for an emptied field,
            // rather than duplicating that logic here.
            suffixIcon: hasQuery
                ? IconButton(
                    icon: const Icon(Icons.clear, size: 18),
                    tooltip: isAr ? 'مسح' : 'Clear',
                    onPressed: () {
                      _controller.clear();
                      _onChanged('');
                    },
                  )
                : null,
          ),
        ),
          ),
          _carSwitch(isAr),      // patch-search-live-cards: All cars | my car (patch-search-rows: row 3)
          if (_vehicleFilter != null || (_sortAndPrice != null && !_sortAndPrice!.isEmpty))
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
              child: Wrap(
                spacing: 8,
                children: [
                  if (_vehicleFilter != null)
                    Chip(
                      avatar: const Icon(Icons.directions_car_filled_outlined, size: 16),
                      label: Text(_vehicleFilter!.label, style: const TextStyle(fontSize: 12.5)),
                      onDeleted: _clearVehicleFilter,
                    ),
                  if (_sortAndPrice != null && !_sortAndPrice!.isEmpty)
                    Chip(
                      avatar: const Icon(Icons.tune, size: 16),
                      label: Text(_sortAndPrice!.labelFor(context), style: const TextStyle(fontSize: 12.5)),
                      onDeleted: _clearSortAndPrice,
                    ),
                ],
              ),
            ),
          // Real clipboard suggestion (#89) -- only shown when the
          // real search field is genuinely empty; once someone starts
          // typing, their own real intent takes priority over a
          // clipboard guess.
          if (_clipboardSuggestion != null && _controller.text.trim().isEmpty)
            Container(
              margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
              decoration: BoxDecoration(color: LeapPalette.of(context).chalk, borderRadius: BorderRadius.circular(10)),
              child: Row(
                children: [
                  Icon(Icons.content_paste, size: 16, color: LeapPalette.of(context).signal),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      isAr ? 'البحث عن "${_clipboardSuggestion!}" من الحافظة؟' : 'Search for "${_clipboardSuggestion!}" from your clipboard?',
                      style: const TextStyle(fontSize: 12.5),
                    ),
                  ),
                  TextButton(
                    onPressed: () {
                      _controller.text = _clipboardSuggestion!;
                      _lastOfferedClipboardContent = _clipboardSuggestion;
                      setState(() => _clipboardSuggestion = null);
                      _runSearch(_controller.text);
                    },
                    child: Text(isAr ? 'بحث' : 'Search'),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close, size: 16),
                    onPressed: () {
                      _lastOfferedClipboardContent = _clipboardSuggestion;
                      setState(() => _clipboardSuggestion = null);
                    },
                  ),
                ],
              ),
            ),
          // Real autocomplete suggestions (#28) -- only shown while
          // actively typing, before any real results have loaded yet.
          if (_results == null && _autocompleteSuggestions.isNotEmpty && !_isSearching)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: _autocompleteSuggestions.map((s) => ListTile(
                dense: true,
                leading: const Icon(Icons.search, size: 18),
                title: Text(s),
                onTap: () {
                  _controller.text = s;
                  _debounce?.cancel();
                  setState(() => _autocompleteSuggestions = []);
                  _runSearch(s);
                },
              )).toList(),
            ),
          Expanded(child: _buildBody(isAr)),
        ],
      ),
    );
  }

  // Real "Save this search" action (migration 039) -- prompts for a
  // real label, then saves via the real backend. Only shown once real
  // results have actually loaded, and only to a real logged-in buyer.
  Future<void> _showSaveSearchDialog(BuildContext context, bool isAr) async {
    final labelController = TextEditingController(text: _lastQuery);
    final saved = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(isAr ? 'حفظ هذا البحث' : 'Save this search'),
        content: TextField(
          controller: labelController,
          autofocus: true,
          decoration: InputDecoration(labelText: isAr ? 'اسم البحث' : 'Name this search'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext, false), child: Text(isAr ? 'إلغاء' : 'Cancel')),
          TextButton(
            onPressed: () async {
              final token = context.read<AuthState>().token;
              if (token == null) return Navigator.pop(dialogContext, false);
              try {
                await ApiClient().createSavedSearch(token, searchTerm: _lastQuery, label: labelController.text.trim().isEmpty ? _lastQuery : labelController.text.trim());
                if (dialogContext.mounted) Navigator.pop(dialogContext, true);
              } on ApiException catch (e) {
                if (dialogContext.mounted) {
                  ScaffoldMessenger.of(dialogContext).showSnackBar(SnackBar(content: Text(e.message)));
                }
              }
            },
            child: Text(isAr ? 'حفظ' : 'Save'),
          ),
        ],
      ),
    );
    if (saved == true && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(isAr ? 'تم حفظ البحث — سنُعلمك بالنتائج الجديدة' : 'Search saved — we\'ll notify you of new matches')),
      );
    }
  }

  Widget _buildBody(bool isAr) {
    if (_controller.text.trim().isEmpty && _vehicleFilter == null && (_sortAndPrice == null || _sortAndPrice!.isEmpty)) {
      return ListView(
        padding: const EdgeInsets.all(20),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          const SizedBox(height: 40),
          Center(
            child: Text(isAr ? 'ابدأ الكتابة للبحث' : 'Start typing to search', style: TextStyle(color: LeapPalette.of(context).muted)),
          ),
          if (_recentSearches.isNotEmpty) ...[
            const SizedBox(height: 28),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  isAr ? 'عمليات بحث سابقة' : 'Recent searches',
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: LeapPalette.of(context).muted),
                ),
                GestureDetector(
                  onTap: () {
                    RecentSearches.clear();
                    setState(() => _recentSearches = []);
                  },
                  child: Text(isAr ? 'مسح' : 'Clear', style: TextStyle(fontSize: 12, color: LeapPalette.of(context).signalDark)),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final term in _recentSearches)
                  ActionChip(
                    avatar: const Icon(Icons.history, size: 16),
                    label: Text(term, style: const TextStyle(fontSize: 12.5)),
                    onPressed: () {
                      _controller.text = term;
                      _debounce?.cancel();
                      _runSearch(term);
                    },
                  ),
              ],
            ),
          ],
          if (_trendingSearches.isNotEmpty) ...[
            const SizedBox(height: 28),
            Text(
              isAr ? 'الأكثر بحثًا' : 'Trending searches',
              style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: LeapPalette.of(context).muted),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final term in _trendingSearches)
                  ActionChip(
                    avatar: Icon(Icons.trending_up, size: 16, color: LeapPalette.of(context).signal),
                    label: Text(term, style: const TextStyle(fontSize: 12.5)),
                    onPressed: () {
                      _controller.text = term;
                      _debounce?.cancel();
                      _runSearch(term);
                    },
                  ),
              ],
            ),
          ],
        ],
      );
    }
    if (_isSearching) {
      return const ProductGridSkeleton();
    }
    if (_error != null) {
      return Center(child: Text(_error!, style: TextStyle(color: LeapPalette.of(context).muted)));
    }
    if (_results != null && _results!.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(isAr ? 'لا توجد نتائج' : 'No results found', style: TextStyle(color: LeapPalette.of(context).muted)),
            if (_useMyCar && _myCar != null)      // patch-search-live-cards
              TextButton(onPressed: () => _setMyCar(false), child: Text(isAr ? 'ابحث في كل السيارات' : 'Search all cars')),
          ]),
        ),
      );
    }
    if (_results == null) return const SizedBox.shrink();
    if (!_fullResults) return _liveList(isAr);      // patch-search-live-cards: the simple cards while typing

    return LayoutBuilder(
      builder: (context, gridConstraints) {
        final cardWidth = (gridConstraints.maxWidth - 16 * 2 - 10) / 2;
        final cardHeight = productCardHeightFor(cardWidth);
        return GridView.builder(
          padding: const EdgeInsets.all(16),
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: cardWidth / cardHeight,
          ),
          itemCount: _results!.length,
          itemBuilder: (context, i) {
            final p = _results![i];
            // Real "confirmed fit" badge (new) -- shown only when a real
            // vehicle filter is genuinely active, matching the exact same
            // real rule already established on Home's own "My Car" filter
            // (these results are already fitment-filtered server-side
            // whenever a real vehicle filter is applied -- see
            // ApiClient().searchProducts's own generationId param above).
            return ProductCard(product: p, onTap: () => context.push('/product/${p.id}'), showConfirmedFitBadge: _vehicleFilter != null && _vehicleFilter!.year != null);      // patch-search-no-year: a model has many years: no "Confirmed fit" from a model alone
          },
        );
      },
    );
  }

  // patch-search-live-cards: the two buttons on top. "All cars" is chosen when the page opens; the other is the garage's default car, short
  // (its logo, brand and model, no year). No car in the garage: "Add my car" opens the garage.
  Widget _carSwitch(bool isAr) {
    final palette = LeapPalette.of(context);
    Widget seg(bool on, Widget child, VoidCallback tap, Key key) => Expanded(
          child: Material(
            color: on ? Colors.white : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
            elevation: on ? 1 : 0,
            child: InkWell(
              key: key,
              borderRadius: BorderRadius.circular(10),
              onTap: tap,
              child: Padding(padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 6), child: Center(child: child)),
            ),
          ),
        );
    final car = _myCar;
    final label = TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: palette.ink);
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 10, 16, 0),
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(color: palette.line.withValues(alpha: 0.6), borderRadius: BorderRadius.circular(13)),
      child: Row(children: [
        seg(!_useMyCar, Text(isAr ? '🌐 كل السيارات' : '🌐 All cars', style: label), () => _setMyCar(false), const Key('search-all-cars')),
        const SizedBox(width: 3),
        seg(
          _useMyCar,
          car == null
              ? Text(isAr ? '🚗 أضف سيارتي' : '🚗 Add my car', style: label)
              : Row(mainAxisSize: MainAxisSize.min, children: [
                  if ((car.brandPhotoUrl ?? '').isNotEmpty)
                    Container(
                      width: 24, height: 24, margin: const EdgeInsetsDirectional.only(end: 6), padding: const EdgeInsets.all(2),
                      decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),      // patch-search-rows: the brand's logo in a plain white circle
                      clipBehavior: Clip.antiAlias,
                      child: Image.network(ApiClient.resolveMediaUrl(car.brandPhotoUrl!), fit: BoxFit.contain, errorBuilder: (_, __, ___) => const SizedBox.shrink()),
                    )
                  else
                    Container(      // no logo: the brand's first letter in the same white circle
                      width: 24, height: 24, margin: const EdgeInsetsDirectional.only(end: 6), alignment: Alignment.center,
                      decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),
                      child: Text(car.brand.isEmpty ? '🚗' : car.brand.substring(0, 1).toUpperCase(), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Color(0xFF14212B))),
                    ),
                  Flexible(child: Text(_carShort(car, isAr), maxLines: 1, overflow: TextOverflow.ellipsis, style: label)),
                ]),
          () => _setMyCar(true),
          const Key('search-my-car'),
        ),
      ]),
    );
  }

  // patch-search-live-cards: the simple one-line cards while typing: small photo, name (the typed letters marked), its car and part number,
  // price. "See all" (or Search on the keyboard) opens the full results.
  Widget _liveList(bool isAr) {
    final palette = LeapPalette.of(context);
    final typed = _controller.text.trim().toLowerCase();
    final list = _results!;
    return ListView.separated(
      key: const Key('search-live-list'),
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 16),
      itemCount: list.length + 1,
      separatorBuilder: (_, i) => SizedBox(height: i == 0 ? 4 : 7),
      itemBuilder: (context, i) {
        if (i == 0) {
          return Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: Row(children: [
              Expanded(
                child: Text(
                  isAr
                      ? '${list.length} قطعة · ${_useMyCar && _myCar != null ? _carShort(_myCar!, true) : 'كل السيارات'}'
                      : '${list.length} part${list.length == 1 ? '' : 's'} · ${_useMyCar && _myCar != null ? _carShort(_myCar!, false) : 'all cars'}',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: palette.muted),
                ),
              ),
              TextButton(
                key: const Key('search-see-all'),
                onPressed: () => setState(() => _fullResults = true),
                child: Text(isAr ? 'عرض الكل ›' : 'See all ›', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: palette.signalDark)),
              ),
            ]),
          );
        }
        final p = list[i - 1];
        final t = p.fitTitle;
        String car = '';
        if (t != null) {
          if (t['allCars'] == true) {
            car = isAr ? 'لكل السيارات' : 'All cars';
          } else {
            car = [t['brand'], t['model']].where((x) => x != null && '$x'.isNotEmpty).join(' ');
            final yf = t['yearFrom'], yt = t['yearTo'];
            if (yf != null) car += ' · $yf${yt != null && yt != yf ? '–$yt' : ''}';
          }
        }
        if (_useMyCar && _myCar != null) car = isAr ? '✓ تناسب ${_carShort(_myCar!, true)}' : '✓ fits ${_carShort(_myCar!, false)}';
        final sub = [if (car.isNotEmpty) car, if ((p.oemNumber ?? '').isNotEmpty) p.oemNumber!].join(' · ');
        return Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            key: Key('search-live-${p.id}'),
            borderRadius: BorderRadius.circular(12),
            onTap: () => context.push('/product/${p.id}'),
            child: Container(
              padding: const EdgeInsets.all(7),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: palette.line)),
              child: Row(children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(9),
                  child: Container(
                    width: 48, height: 48, color: palette.chalk,
                    child: p.images.isNotEmpty
                        ? Image.network(ApiClient.resolveMediaUrl(p.images.first), fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox.shrink())
                        : Icon(Icons.image_outlined, color: palette.muted, size: 20),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    _marked(p.name, typed, TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: palette.ink)),
                    if (sub.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 11.5, color: _useMyCar && _myCar != null ? const Color(0xFF13714B) : palette.muted, fontWeight: _useMyCar && _myCar != null ? FontWeight.w700 : FontWeight.w500)),
                      ),
                  ]),
                ),
                const SizedBox(width: 8),
                Text(formatPrice(context, p.price), style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: palette.ink)),
              ]),
            ),
          ),
        );
      },
    );
  }

  // the name in one line, the typed letters marked in light gold
  Widget _marked(String text, String typed, TextStyle style) {
    final i = typed.isEmpty ? -1 : text.toLowerCase().indexOf(typed);
    if (i < 0) return Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: style);
    return Text.rich(
      TextSpan(style: style, children: [
        TextSpan(text: text.substring(0, i)),
        TextSpan(text: text.substring(i, i + typed.length), style: const TextStyle(backgroundColor: Color(0xFFFFF1C7))),
        TextSpan(text: text.substring(i + typed.length)),
      ]),
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
    );
  }

  // patch-search-rows: a tool in the top row: its icon and a small word under it
  Widget _tool(IconData icon, String label, VoidCallback? onTap, {bool on = false, Key? key}) {
    final palette = LeapPalette.of(context);
    final colour = onTap == null ? palette.muted.withValues(alpha: 0.5) : on ? palette.signal : palette.ink;
    return InkWell(
      key: key,
      borderRadius: BorderRadius.circular(10),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        child: Column(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
          Icon(icon, size: 21, color: colour),
          Text(label, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: onTap == null ? colour : palette.muted)),
        ]),
      ),
    );
  }
}
