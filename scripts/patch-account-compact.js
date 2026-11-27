#!/usr/bin/env node
/**
 * Mobile app, Account tab (after patch-account-design-a): tighter, 4 tiles to a line, everything on one screen.
 *  - Support and Contact us leave the tiles (they are already in the icons at the top).
 *  - No "My orders" / "Services" titles. The orders card is one line of 4 (To ship, Shipped, Delivered, Returns) with an
 *    "All orders" link across its foot ("كل الطلبات" in Arabic).
 *  - Smaller gold squares (34 px), smaller labels, less space inside and between the cards.
 * Needs patch-account-design-a first. Mobile app only.
 * Run from the project root: node scripts/patch-account-compact.js [--write], then press R in the flutter run window.
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/mobile/lib/features/account/account_screen.dart", "what": "Account: no card titles; the orders card ends with an \"All orders\" link; Account: Support and Contact us leave the tiles (they are in the icons at the top); Account cards: the \"All\" link at the foot; Account cards: tighter, so every tile fits on one screen; Account cards: draw the foot link; Account", "done": "          // patch-account-compact: no titles; 4 tiles to a line, and the orders card ends with \"All orders\" across its foot", "pairs": [["          slide('orders', _AcctCard(\n            title: tr(context, 'my_orders'),\n            action: tr(context, 'tab_all'),\n            onAction: () => context.go('/orders'),\n            tiles: orderTiles,\n          )),\n          slide('services', _AcctCard(title: isAr ? 'الخدمات' : 'Services', tiles: serviceTiles)),\n", "          // patch-account-compact: no titles; 4 tiles to a line, and the orders card ends with \"All orders\" across its foot\n          slide('orders', _AcctCard(\n            tiles: orderTiles,\n            more: isAr ? 'كل الطلبات' : 'All orders',\n            onMore: () => context.go('/orders'),\n          )),\n          slide('services', _AcctCard(tiles: serviceTiles)),\n", false], ["      _AcctTile(Icons.support_agent, tr(context, 'support_label'), () => context.push('/support')),\n      _AcctTile(Icons.mail_outline, tr(context, 'contact_us_label'), () => context.push('/contact-us')),\n", "", false], ["  final List<_AcctTile> tiles;\n  const _AcctCard({this.title, this.action, this.onAction, required this.tiles});\n", "  final List<_AcctTile> tiles;\n  // patch-account-compact: a link across the foot of the card, under a thin line (e.g. \"All orders\")\n  final String? more;\n  final VoidCallback? onMore;\n  const _AcctCard({this.title, this.action, this.onAction, required this.tiles, this.more, this.onMore});\n", false], ["      if (end < tiles.length) rows.add(const SizedBox(height: 6));\n    }\n    return Padding(\n      padding: const EdgeInsets.fromLTRB(16, 6, 16, 6),\n      child: Container(\n        decoration: Premium.card(context, radius: 16),\n        padding: const EdgeInsets.fromLTRB(8, 12, 8, 10),\n", "      if (end < tiles.length) rows.add(const SizedBox(height: 2));\n    }\n    return Padding(\n      padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),\n      child: Container(\n        decoration: Premium.card(context, radius: 16),\n        padding: const EdgeInsets.fromLTRB(4, 8, 4, 6),\n", false], ["            ...rows,\n          ],\n        ),\n      ),\n    );\n  }\n}\n", "            ...rows,\n            if (more != null)\n              InkWell(\n                borderRadius: BorderRadius.circular(8),\n                onTap: onMore,\n                child: Container(\n                  margin: const EdgeInsets.fromLTRB(10, 4, 10, 0),\n                  padding: const EdgeInsets.only(top: 6, bottom: 2),\n                  decoration: BoxDecoration(border: Border(top: BorderSide(color: palette.line))),\n                  child: Row(\n                    mainAxisAlignment: MainAxisAlignment.center,\n                    children: [\n                      Text(more!, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: palette.muted)),\n                      Icon(Icons.chevron_right, size: 16, color: palette.muted),\n                    ],\n                  ),\n                ),\n              ),\n          ],\n        ),\n      ),\n    );\n  }\n}\n", false], ["      width: 40,\n      height: 40,\n      decoration: isDark\n          ? BoxDecoration(color: palette.signal.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(11))\n          : Premium.goldRaised(radius: 11),\n      child: Icon(tile.icon, size: 20, color: isDark ? palette.signal : palette.onSignal),", "      width: 34,\n      height: 34,\n      decoration: isDark\n          ? BoxDecoration(color: palette.signal.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10))\n          : Premium.goldRaised(radius: 10),\n      child: Icon(tile.icon, size: 17, color: isDark ? palette.signal : palette.onSignal),", false], ["        padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2),\n        child: Column(\n          children: [\n            tile.badge <= 0", "        padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 2),\n        child: Column(\n          children: [\n            tile.badge <= 0", false], ["            const SizedBox(height: 7),\n            Text(\n              tile.label,\n              textAlign: TextAlign.center,\n              maxLines: 2,\n              overflow: TextOverflow.ellipsis,\n              style: TextStyle(fontSize: 12, height: 1.25, color: palette.ink),", "            const SizedBox(height: 4),\n            Text(\n              tile.label,\n              textAlign: TextAlign.center,\n              maxLines: 2,\n              overflow: TextOverflow.ellipsis,\n              style: TextStyle(fontSize: 11.5, height: 1.2, color: palette.ink),", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-account-compact`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. In the flutter run window press R (capital), or run the app again.");
