import 'package:flutter/material.dart';
import '../../widgets/premium.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../core/app_strings.dart';
import '../../core/auth_state.dart';
import '../../services/api_client.dart';
import '../../widgets/skeleton.dart';

const int kMaxAddresses = 3;

/// Real buyer address book — up to 3 real saved addresses (see
/// services/api/src/modules/addresses/routes.js). Was a genuinely dead
/// nav row before this (route: null in account_screen.dart) — tapping
/// it did nothing at all.
class AddressesScreen extends StatefulWidget {
  const AddressesScreen({super.key});

  @override
  State<AddressesScreen> createState() => _AddressesScreenState();
}

class _AddressesScreenState extends State<AddressesScreen> {
  List<dynamic>? _addresses;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final token = context.read<AuthState>().token;
    if (token == null) return;
    try {
      final addresses = await ApiClient().fetchMyAddresses(token);
      if (mounted) setState(() { _addresses = addresses; _errorMessage = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _errorMessage = e.message);
    }
  }

  Future<void> _setDefault(String id) async {
    final token = context.read<AuthState>().token!;
    try {
      await ApiClient().updateAddress(token, id, {'isDefault': true});
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(trRead(context, 'address_set_as_default_message'))));
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  // patch-old-customers: "Yes, it's right" on an address brought from the old LEAP website
  Future<void> _confirmOld(String id) async {
    final token = context.read<AuthState>().token!;
    try {
      await ApiClient().confirmOldAddress(token, id);
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(trRead(context, 'from_old_leap_done'))));
      }
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _delete(String id) async {
    final token = context.read<AuthState>().token!;
    try {
      await ApiClient().deleteAddress(token, id);
      _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  void _confirmDelete(String id) {
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        content: Text(tr(context, 'delete_address_confirm')),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: Text(tr(context, 'cancel'))),
          TextButton(
            onPressed: () { Navigator.of(dialogContext).pop(); _delete(id); },
            child: Text(tr(context, 'delete'), style: const TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
  }

  // Real icon heuristic (new) -- the real `label` field is free text,
  // not a fixed category enum, so this is a genuine best-guess match
  // against what the buyer actually typed (matching the real Stitch
  // reference's own Home/Garage/Office icon set), not fabricated
  // category data.
  IconData _iconForLabel(String label) {
    final lower = label.toLowerCase();
    if (lower.contains('home') || lower.contains('house') || lower.contains('منزل')) return Icons.home_outlined;
    if (lower.contains('garage') || lower.contains('كراج')) return Icons.garage_outlined;
    if (lower.contains('office') || lower.contains('work') || lower.contains('عمل') || lower.contains('مكتب')) return Icons.business_outlined;
    return Icons.location_on_outlined;
  }

  @override
  Widget build(BuildContext context) {
    final atLimit = (_addresses?.length ?? 0) >= kMaxAddresses;
    final palette = LeapPalette.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(tr(context, 'addresses'))),
      body: _errorMessage != null
          ? Center(child: Text(_errorMessage!, style: TextStyle(color: palette.muted)))
          : _addresses == null
              ? const ListSkeleton()
              : _addresses!.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 80,
                              height: 80,
                              decoration: BoxDecoration(color: palette.card, shape: BoxShape.circle),
                              child: Icon(Icons.location_on_outlined, size: 36, color: palette.muted),
                            ),
                            const SizedBox(height: 16),
                            Text(tr(context, 'no_addresses_yet'), style: TextStyle(color: palette.muted), textAlign: TextAlign.center),
                          ],
                        ),
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: _addresses!.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (context, i) {
                        final a = _addresses![i] as Map<String, dynamic>;
                        final isDefault = a['isDefault'] as bool;
                        final fromOldLeap = a['fromOldLeap'] == true; // patch-old-customers
                        final label = fromOldLeap && a['label'] == 'From old LEAP' ? tr(context, 'from_old_leap') : a['label'] as String;
                        return Material(
                          color: Colors.transparent,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(12),
                            onTap: () {
                              if (isDefault) {
                                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(trRead(context, 'address_already_default_message'))));
                              } else {
                                _setDefault(a['id'] as String);
                              }
                            },
                            child: Container(
                          padding: const EdgeInsets.all(16),
                          decoration: Premium.cardFor(palette, radius: 12, ring: isDefault ? palette.signal : null),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Expanded(child: Row(children: [
                                    Container(
                                      width: 40,
                                      height: 40,
                                      decoration: BoxDecoration(color: palette.signal.withValues(alpha: 0.12), shape: BoxShape.circle),
                                      child: Icon(_iconForLabel(label), color: palette.signal, size: 20),
                                    ),
                                    const SizedBox(width: 12),
                                    Flexible(child: Text(label.toUpperCase(), overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: palette.ink, letterSpacing: 0.5))),
                                  ])),
                                  PopupMenuButton<String>(
                                    icon: Icon(Icons.more_horiz, size: 20, color: palette.muted),
                                    onSelected: (action) {
                                      if (action == 'edit') context.push('/addresses/edit', extra: a).then((_) => _load());
                                      if (action == 'default') _setDefault(a['id'] as String);
                                      if (action == 'delete') _confirmDelete(a['id'] as String);
                                    },
                                    // REAL BUG FOUND AND FIXED HERE:
                                    // confirmed directly by reading
                                    // Flutter's own source --
                                    // PopupMenuButton's itemBuilder is
                                    // called from showButtonMenu(),
                                    // itself only triggered when the
                                    // button is tapped (an event
                                    // handler), not during any real
                                    // build phase, despite the
                                    // "Builder" name. tr() (which
                                    // uses context.watch internally)
                                    // is genuinely unsafe here;
                                    // trRead() (context.read) is the
                                    // correct, safe choice.
                                    itemBuilder: (context) => [
                                      PopupMenuItem(value: 'edit', child: Text(trRead(context, 'edit'))),
                                      if (!isDefault) PopupMenuItem(value: 'default', child: Text(trRead(context, 'set_as_default'))),
                                      PopupMenuItem(value: 'delete', child: Text(trRead(context, 'delete'))),
                                    ],
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              Text(a['recipientName'] as String, style: TextStyle(fontSize: 13, color: palette.ink)),
                              Text(a['phone'] as String, style: TextStyle(fontSize: 12, color: palette.muted)),
                              Text(
                                '${a['streetAddress']}, ${a['city']}, ${a['country']}${a['postalCode'] != null ? ' ${a['postalCode']}' : ''}',
                                style: TextStyle(fontSize: 12, color: palette.muted),
                              ),
                              if (fromOldLeap) ...[ // patch-old-customers: "Is it still right?" until confirmed or edited
                                const SizedBox(height: 10),
                                Container(
                                  key: const Key('old-leap-box'),
                                  width: double.infinity,
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(color: const Color(0xFFFFFBEB), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFFF3D58A))),
                                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                    Text(tr(context, 'from_old_leap_check'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF8A5A00))),
                                    const SizedBox(height: 4),
                                    Text(tr(context, 'from_old_leap_note'), style: const TextStyle(fontSize: 12, color: Color(0xFF6B4E00))),
                                    const SizedBox(height: 8),
                                    Wrap(spacing: 8, children: [
                                      FilledButton(
                                        key: const Key('old-leap-yes'),
                                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFF1F9D63), visualDensity: VisualDensity.compact),
                                        onPressed: () => _confirmOld(a['id'] as String),
                                        child: Text(tr(context, 'from_old_leap_yes')),
                                      ),
                                      OutlinedButton(
                                        style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact),
                                        onPressed: () => context.push('/addresses/edit', extra: a).then((_) => _load()),
                                        child: Text(tr(context, 'edit')),
                                      ),
                                    ]),
                                  ]),
                                ),
                              ],
                              if (isDefault) ...[
                                const SizedBox(height: 10),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                                  decoration: BoxDecoration(color: palette.signal.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(20)),
                                  child: Text(tr(context, 'default_label').toUpperCase(), style: TextStyle(fontSize: 10, color: palette.signalDark, fontWeight: FontWeight.w800, letterSpacing: 0.5)),
                                ),
                              ],
                            ],
                          ),
                            ),
                          ),
                        );
                      },
                    ),
      floatingActionButton: FloatingActionButton.extended(
        // REAL BUG FOUND AND FIXED HERE (same class as the cart's own
        // real bug, found via a real device console error there): this
        // called tr(context, ...) from inside an onPressed callback --
        // Provider's own context.watch() (which tr() uses internally)
        // is only safe DURING an active build() call, regardless of
        // whether the callback itself is sync or async. This one is
        // purely synchronous (no async/await at all), proving the real
        // rule is broader than "only async callbacks are unsafe" --
        // any event-handler callback is unsafe, since none of them run
        // during an active build. Fixed with trRead() (context.read(),
        // a one-time non-reactive read), matching the same real fix
        // already made for the cart.
        onPressed: atLimit
            ? () => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(trRead(context, 'address_limit_reached'))))
            : () => context.push('/addresses/add').then((_) => _load()),
        backgroundColor: atLimit ? palette.muted : palette.signal,
        foregroundColor: atLimit ? Colors.white : palette.onSignal,
        icon: const Icon(Icons.add),
        label: Text(tr(context, 'add_address')),
      ),
    );
  }
}
