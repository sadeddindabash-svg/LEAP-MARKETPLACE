#!/usr/bin/env node
/* patch-search-rows: the app's search page in rows:
 *   1. the top bar: back, "Search", Filter (sort & price), Save (save this search, signed in), ⋮ — no voice search (no microphone asked)
 *   2. the search box
 *   3. All cars | the garage car: its brand's logo in a plain white circle (no ring), brand and model
 *   then the simple cards while typing, as before. Needs patch-search-live-cards first. App build only.
 *   node scripts/patch-search-rows.js --write
 */
const DONE = 'Then commit, push and build the app (no deploy needed).';
const M = "patch-search-rows";
const FILES = [
{
"path": "apps/mobile/lib/features/search/search_screen.dart",
"edits": [
{
"old": "    // than breaking the rest of this real screen.\n    _speech.initialize().then((available) {\n      if (mounted) setState(() => _speechAvailable = available);\n    }).catchError((_) {});\n  }",
"new": "    // than breaking the rest of this real screen.\n    // patch-search-rows: no voice search on this page any more (and no microphone permission asked)\n  }"
},
{
"old": "    return Scaffold(\n      appBar: AppBar(\n        title: TextField(\n          controller: _controller,",
"new": "    return Scaffold(\n      // patch-search-rows: row 1 = the page's tools (Filter, Save, ⋮; no voice search); row 2 = the search box; row 3 = All cars | the car\n      appBar: AppBar(\n        title: Text(isAr ? 'البحث' : 'Search'),\n        actions: [\n          _tool(Icons.tune, isAr ? 'تصفية' : 'Filter', _pickSortAndPrice, on: _sortAndPrice != null && !_sortAndPrice!.isEmpty, key: const Key('search-filter')),\n          if (isLoggedIn)\n            _tool(Icons.bookmark_add_outlined, isAr ? 'حفظ' : 'Save', hasQuery && _results != null ? () => _showSaveSearchDialog(context, isAr) : null, key: const Key('search-save')),\n          const PageMenuButton(),      // patch-leap-decides-share\n        ],\n      ),\n      body: Column(\n        children: [\n          Container(      // patch-search-rows: row 2, the search box\n            margin: const EdgeInsets.fromLTRB(16, 10, 16, 0),\n            padding: const EdgeInsetsDirectional.only(end: 4),\n            decoration: BoxDecoration(color: LeapPalette.of(context).chalk, borderRadius: BorderRadius.circular(14), border: Border.all(color: LeapPalette.of(context).line, width: 1.5)),\n            child: TextField(\n          controller: _controller,"
},
{
"old": "            border: InputBorder.none,\n            // Real voice search (#13) -- only shown when real speech\n            // recognition is genuinely available on this device.\n            prefixIcon: _speechAvailable\n                ? IconButton(\n                    icon: Icon(_isListening ? Icons.mic : Icons.mic_none, color: _isListening ? LeapPalette.of(context).signal : null),\n                    tooltip: isAr ? 'بحث صوتي' : 'Voice search',\n                    onPressed: _toggleListening,\n                  )\n                : null,\n            // Real \"clear\" button (new) -- closes a real, common gap:",
"new": "            border: InputBorder.none,\n            prefixIcon: const Icon(Icons.search, size: 20),\n            // Real \"clear\" button (new) -- closes a real, common gap:"
},
{
"old": "        ),\n        actions: [\n          IconButton(\n            icon: Icon(Icons.tune, color: (_sortAndPrice != null && !_sortAndPrice!.isEmpty) ? LeapPalette.of(context).signal : null),\n            tooltip: isAr ? 'الترتيب والسعر' : 'Sort & price',\n            onPressed: _pickSortAndPrice,\n          ),\n          if (isLoggedIn && hasQuery && _results != null)\n            IconButton(\n              icon: const Icon(Icons.bookmark_add_outlined),\n              tooltip: isAr ? 'حفظ هذا البحث' : 'Save this search',\n              onPressed: () => _showSaveSearchDialog(context, isAr),\n            ),\n          const PageMenuButton(),      // patch-leap-decides-share\n        ],\n      ),\n      body: Column(\n        children: [\n          _carSwitch(isAr),      // patch-search-live-cards: All cars | my car\n          if (_vehicleFilter != null || (_sortAndPrice != null && !_sortAndPrice!.isEmpty))",
"new": "        ),\n          ),\n          _carSwitch(isAr),      // patch-search-live-cards: All cars | my car (patch-search-rows: row 3)\n          if (_vehicleFilter != null || (_sortAndPrice != null && !_sortAndPrice!.isEmpty))"
},
{
"old": "                    Container(\n                      width: 20, height: 20, margin: const EdgeInsetsDirectional.only(end: 6),\n                      decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white, border: Border.all(color: palette.signal, width: 1.5)),\n                      clipBehavior: Clip.antiAlias,\n                      child: Image.network(ApiClient.resolveMediaUrl(car.brandPhotoUrl!), fit: BoxFit.contain, errorBuilder: (_, __, ___) => const SizedBox.shrink()),\n                    )\n                  else\n                    const Padding(padding: EdgeInsetsDirectional.only(end: 6), child: Text('🚗')),\n                  Flexible(child: Text(_carShort(car, isAr), maxLines: 1, overflow: TextOverflow.ellipsis, style: label)),",
"new": "                    Container(\n                      width: 24, height: 24, margin: const EdgeInsetsDirectional.only(end: 6), padding: const EdgeInsets.all(2),\n                      decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),      // patch-search-rows: the brand's logo in a plain white circle\n                      clipBehavior: Clip.antiAlias,\n                      child: Image.network(ApiClient.resolveMediaUrl(car.brandPhotoUrl!), fit: BoxFit.contain, errorBuilder: (_, __, ___) => const SizedBox.shrink()),\n                    )\n                  else\n                    Container(      // no logo: the brand's first letter in the same white circle\n                      width: 24, height: 24, margin: const EdgeInsetsDirectional.only(end: 6), alignment: Alignment.center,\n                      decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white),\n                      child: Text(car.brand.isEmpty ? '🚗' : car.brand.substring(0, 1).toUpperCase(), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Color(0xFF14212B))),\n                    ),\n                  Flexible(child: Text(_carShort(car, isAr), maxLines: 1, overflow: TextOverflow.ellipsis, style: label)),"
},
{
"old": "  }\n}",
"new": "  }\n\n  // patch-search-rows: a tool in the top row: its icon and a small word under it\n  Widget _tool(IconData icon, String label, VoidCallback? onTap, {bool on = false, Key? key}) {\n    final palette = LeapPalette.of(context);\n    final colour = onTap == null ? palette.muted.withValues(alpha: 0.5) : on ? palette.signal : palette.ink;\n    return InkWell(\n      key: key,\n      borderRadius: BorderRadius.circular(10),\n      onTap: onTap,\n      child: Padding(\n        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),\n        child: Column(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [\n          Icon(icon, size: 21, color: colour),\n          Text(label, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: onTap == null ? colour : palette.muted)),\n        ]),\n      ),\n    );\n  }\n}"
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
