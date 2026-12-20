#!/usr/bin/env node
/* patch-quote-app-tidy (app): signing in from Get a quotation (or My quotations, or a quotation) reads the lists right away (it kept loading);
 *   the explanations under "Send it", under "Confirm my share" and at the foot ("This is a quotation, not a tax invoice...", beside Who pays)
 *   are in an (i) beside them; the New quotation button is the app's gold. Needs patch-quote-fixes. App only: build.
 *   node scripts/patch-quote-app-tidy.js --write
 */
const DONE = 'Then build the app.';
const M = "patch-quote-app-tidy";
const FILES = [
{
"path": "apps/mobile/lib/features/quotations/quotations_screens.dart",
"edits": [
{
"old": "import '../garage/garage_screen.dart' show kMaxGarageVehicles;\n",
"new": "import '../garage/garage_screen.dart' show kMaxGarageVehicles;\nimport '../../widgets/info_dot.dart';      // patch-quote-app-tidy\n"
},
{
"old": "  final List<Widget> children;\n  const _Card({this.title, required this.children});\n  @override",
"new": "  final List<Widget> children;\n  final String? info;      // patch-quote-app-tidy: an explanation in an (i) beside the title\n  const _Card({this.title, required this.children, this.info});\n  @override"
},
{
"old": "      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [\n        if (title != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(title!, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: p.ink))),\n        ...children,",
"new": "      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [\n        if (title != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(children: [\n          Flexible(child: Text(title!, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: p.ink))),\n          if (info != null) Padding(padding: const EdgeInsetsDirectional.only(start: 6), child: InfoDot(info!, color: p.muted)),\n        ])),\n        ...children,"
},
{
"old": "\n  @override\n  void initState() {\n    super.initState();\n    final token = context.read<AuthState>().token;\n    if (token == null) return;\n    _loadGarage(token);",
"new": "\n  bool _started = false;      // patch-quote-app-tidy: the lists are read once the person is signed in (also after signing in from here)\n\n  @override\n  void initState() {\n    super.initState();\n    _start();\n  }\n\n  void _start() {\n    final token = context.read<AuthState>().token;\n    if (token == null || _started) return;\n    _started = true;\n    _loadGarage(token);"
},
{
"old": "    if (!auth.isLoggedIn) return _signIn(context, qtr(context, 'get_quotation'));\n    final body = switch (_step) { 0 => _carStep(p), 1 => _forStep(p), 2 => _partsStep(p), _ => _payStep(p) };",
"new": "    if (!auth.isLoggedIn) return _signIn(context, qtr(context, 'get_quotation'));\n    if (!_started) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !_started) setState(_start); });      // patch-quote-app-tidy: just signed in\n    final body = switch (_step) { 0 => _carStep(p), 1 => _forStep(p), 2 => _partsStep(p), _ => _payStep(p) };"
},
{
"old": "  List<dynamic>? _list;\n  String? _error;\n\n  @override",
"new": "  List<dynamic>? _list;\n  String? _error;\n  bool _asked = false;      // patch-quote-app-tidy\n\n  @override"
},
{
"old": "    final token = context.read<AuthState>().token;\n    if (token == null) return;\n    try {\n      final l = await QuotationsApi().mine(token, _lang(context));",
"new": "    final token = context.read<AuthState>().token;\n    if (token == null) return;\n    _asked = true;\n    try {\n      final l = await QuotationsApi().mine(token, _lang(context));"
},
{
"old": "    if (!context.watch<AuthState>().isLoggedIn) return _signIn(context, qtr(context, 'my_quotations'));\n    final list = _list;\n    return Scaffold(\n      appBar: AppBar(title: Text(qtr(context, 'my_quotations'))),\n      floatingActionButton: FloatingActionButton.extended(onPressed: () => context.push('/quotations/new'), icon: const Icon(Icons.add), label: Text(qtr(context, 'new_quotation'))),\n      body: _error != null",
"new": "    if (!context.watch<AuthState>().isLoggedIn) return _signIn(context, qtr(context, 'my_quotations'));\n    if (_list == null && _error == null && !_asked) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !_asked) _load(); });      // patch-quote-app-tidy: just signed in\n    final list = _list;\n    return Scaffold(\n      appBar: AppBar(title: Text(qtr(context, 'my_quotations'))),\n      floatingActionButton: FloatingActionButton.extended(onPressed: () => context.push('/quotations/new'), backgroundColor: p.signal, foregroundColor: p.onSignal, icon: const Icon(Icons.add), label: Text(qtr(context, 'new_quotation'), style: const TextStyle(fontWeight: FontWeight.w800))),      // patch-quote-app-tidy: gold, as the app's buttons\n      body: _error != null"
},
{
"old": "  String? _error;\n  bool _busy = false;\n\n  @override",
"new": "  String? _error;\n  bool _busy = false;\n  bool _asked = false;      // patch-quote-app-tidy\n\n  @override"
},
{
"old": "    final token = context.read<AuthState>().token;\n    if (token == null) return;\n    try {\n      final q = await QuotationsApi().one(token, widget.quotationId, _lang(context));",
"new": "    final token = context.read<AuthState>().token;\n    if (token == null) return;\n    _asked = true;\n    try {\n      final q = await QuotationsApi().one(token, widget.quotationId, _lang(context));"
},
{
"old": "          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [\n            ElevatedButton.icon(\n              key: const Key('quote-pay-my-share'),\n              icon: const Icon(Icons.verified_outlined, size: 18),\n              label: Text(qtr(context, 'pay_my_share').replaceAll('{amount}', _money(context, mine.first['amountUsd'] as num, currency))),\n              onPressed: _busy ? null : () => _confirmMyShare(q, mine.first, currency),\n            ),\n            Padding(padding: const EdgeInsets.only(top: 4), child: Text(\n              othersOpen ? qtr(context, 'pay_my_share_sub').replaceAll('{party}', partyName) : qtr(context, 'pay_my_share_last'),\n              textAlign: TextAlign.center, style: TextStyle(color: p.muted, fontSize: 12))),\n          ]),",
"new": "          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [\n            Row(children: [      // patch-quote-app-tidy: the line that was under the button is in the (i) beside it\n              Expanded(child: ElevatedButton.icon(\n                key: const Key('quote-pay-my-share'),\n                icon: const Icon(Icons.verified_outlined, size: 18),\n                label: Text(qtr(context, 'pay_my_share').replaceAll('{amount}', _money(context, mine.first['amountUsd'] as num, currency))),\n                onPressed: _busy ? null : () => _confirmMyShare(q, mine.first, currency),\n              )),\n              Padding(padding: const EdgeInsetsDirectional.only(start: 8), child: InfoDot(othersOpen ? qtr(context, 'pay_my_share_sub').replaceAll('{party}', partyName) : qtr(context, 'pay_my_share_last'), color: p.muted, size: 20)),\n            ]),\n          ]),"
},
{
"old": "    if (!context.watch<AuthState>().isLoggedIn) return _signIn(context, qtr(context, 'my_quotations'));\n    final q = _q;",
"new": "    if (!context.watch<AuthState>().isLoggedIn) return _signIn(context, qtr(context, 'my_quotations'));\n    if (_q == null && _error == null && !_asked) WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && !_asked) _load(); });      // patch-quote-app-tidy: just signed in\n    final q = _q;"
},
{
"old": "      if (state == 'open')\n        _Card(title: qtr(context, 'send_title'), children: [\n          Text(qtr(context, 'send_lead'), style: TextStyle(color: p.muted, fontSize: 13)),\n          const SizedBox(height: 10),\n          Container(",
"new": "      if (state == 'open')\n        _Card(title: qtr(context, 'send_title'), info: qtr(context, 'send_lead'), children: [      // patch-quote-app-tidy: the explanation is in the (i)\n          Container("
},
{
"old": "      ]),\n      _Card(title: qtr(context, 'who_pays'), children: [\n        for (final s in shares)",
"new": "      ]),\n      _Card(title: qtr(context, 'who_pays'), info: qtr(context, 'not_invoice'), children: [      // patch-quote-app-tidy: \"This is a quotation, not a tax invoice...\" is in the (i)\n        for (final s in shares)"
},
{
"old": "      ]),\n      Padding(padding: const EdgeInsets.only(bottom: 24), child: Text(qtr(context, 'not_invoice'), style: TextStyle(color: p.muted, fontSize: 12))),\n    ];",
"new": "      ]),\n      const SizedBox(height: 24),\n    ];"
}
]
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
