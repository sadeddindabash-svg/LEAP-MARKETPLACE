#!/usr/bin/env node
/**
 * Design D for the tabs at the top of every page, in the supplier portal AND the admin portal: folder tabs. The chosen tab is the page's own
 * light grey and opens into the page, with a gold top edge (it slides to the tab clicked); the other tabs are darker folders that light up
 * under the mouse; the chosen tab's number is in a navy pill. Tabs inside a page (not in the dark header) get the same folder shape.
 *   node scripts/patch-folder-tabs.js            dry run
 *   node scripts/patch-folder-tabs.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/components/PageChrome.jsx", "what": "page tabs as folder tabs (design D)", "done": "patch-folder-tabs", "pairs": [["        border: \"none\", borderBottom: `3px solid ${active && !marked ? C.signal : \"transparent\"}`, borderRadius: 0, marginBottom: -1,\n        background: \"transparent\", color: dark ? (active ? \"#fff\" : C.onNavyMuted) : (active ? C.ink : C.muted), position: \"relative\", transition: \"color 200ms ease\",", "        // patch-folder-tabs (design D): folder tabs. The chosen one is the page's own colour and opens into the page, with a gold top edge;\n        // the others are darker folders that light up under the mouse.\n        border: \"none\", borderRadius: \"12px 12px 0 0\", marginBottom: 0,\n        boxShadow: active && !marked ? `inset 0 3px 0 ${C.signal}` : \"none\",\n        background: active ? (marked ? \"transparent\" : (dark ? C.canvas : C.card)) : (dark ? \"rgba(255,255,255,0.06)\" : \"#E6E9ED\"),\n        color: active ? (dark ? C.navy : C.ink) : (dark ? C.onNavyMuted : C.muted), position: \"relative\", zIndex: 1, transition: \"color 200ms ease, background 160ms ease\",", false], ["            border: \"none\", borderBottom: `3px solid ${C.signal}`, borderRadius: 0, background: \"transparent\",", "            border: \"none\", borderRadius: \"12px 12px 0 0\", background: C.canvas, boxShadow: `inset 0 3px 0 ${C.signal}`,      // patch-folder-tabs: the chosen folder slides to the tab clicked", false], ["      <div ref={listRef} role=\"tablist\" aria-label={label} data-leap-segments={dark ? undefined : \"\"} style={{ display: \"flex\", alignItems: \"flex-end\", gap: 2, flexWrap: \"wrap\", position: \"relative\" }}>", "      <style>{\"[data-leap-tabbar] [role=tab][aria-selected=false]:hover{filter:brightness(1.3)}\"}</style>{/* patch-folder-tabs: a folder lights up under the mouse */}\n      <div ref={listRef} role=\"tablist\" aria-label={label} data-leap-segments={dark ? undefined : \"\"} style={{ display: \"flex\", alignItems: \"flex-end\", gap: 4, flexWrap: \"wrap\", position: \"relative\" }}>", false], ["background: dark ? (tab.tone === \"red\" ? C.red : active ? C.signal : \"rgba(255,255,255,0.14)\") : active ? (TONES[tab.tone || \"ink\"].color) : TONES[tab.tone || \"ink\"].bg, color: dark ? (tab.tone === \"red\" ? \"#fff\" : active ? C.onSignal : \"#fff\")", "background: dark ? (tab.tone === \"red\" ? C.red : active ? C.navy : \"rgba(255,255,255,0.14)\") : active ? (TONES[tab.tone || \"ink\"].color) : TONES[tab.tone || \"ink\"].bg, color: dark ? \"#fff\"", false]]}, {"file": "apps/admin-dashboard/src/components/PageChrome.jsx", "what": "page tabs as folder tabs (design D)", "done": "patch-folder-tabs", "pairs": [["        border: \"none\", borderBottom: `3px solid ${active && !marked ? C.signal : \"transparent\"}`, borderRadius: 0, marginBottom: -1,\n        background: \"transparent\", color: dark ? (active ? \"#fff\" : C.onNavyMuted) : (active ? C.ink : C.muted), position: \"relative\", transition: \"color 200ms ease\",", "        // patch-folder-tabs (design D): folder tabs. The chosen one is the page's own colour and opens into the page, with a gold top edge;\n        // the others are darker folders that light up under the mouse.\n        border: \"none\", borderRadius: \"12px 12px 0 0\", marginBottom: 0,\n        boxShadow: active && !marked ? `inset 0 3px 0 ${C.signal}` : \"none\",\n        background: active ? (marked ? \"transparent\" : (dark ? C.canvas : C.card)) : (dark ? \"rgba(255,255,255,0.06)\" : \"#E6E9ED\"),\n        color: active ? (dark ? C.navy : C.ink) : (dark ? C.onNavyMuted : C.muted), position: \"relative\", zIndex: 1, transition: \"color 200ms ease, background 160ms ease\",", false], ["            border: \"none\", borderBottom: `3px solid ${C.signal}`, borderRadius: 0, background: \"transparent\",", "            border: \"none\", borderRadius: \"12px 12px 0 0\", background: C.canvas, boxShadow: `inset 0 3px 0 ${C.signal}`,      // patch-folder-tabs: the chosen folder slides to the tab clicked", false], ["      <div ref={listRef} role=\"tablist\" aria-label={label} data-leap-segments={dark ? undefined : \"\"} style={{ display: \"flex\", alignItems: \"flex-end\", gap: 2, flexWrap: \"wrap\", position: \"relative\" }}>", "      <style>{\"[data-leap-tabbar] [role=tab][aria-selected=false]:hover{filter:brightness(1.3)}\"}</style>{/* patch-folder-tabs: a folder lights up under the mouse */}\n      <div ref={listRef} role=\"tablist\" aria-label={label} data-leap-segments={dark ? undefined : \"\"} style={{ display: \"flex\", alignItems: \"flex-end\", gap: 4, flexWrap: \"wrap\", position: \"relative\" }}>", false], ["color: tab.tone === \"red\" ? \"#fff\" : dark ? C.onSignal : \"#fff\", background: tab.tone === \"red\" ? C.red : dark ? C.signal : C.navy }}>{tab.count}</span>", "color: tab.tone === \"red\" ? \"#fff\" : dark && !active ? C.onSignal : \"#fff\", background: tab.tone === \"red\" ? C.red : dark && !active ? C.signal : C.navy }}>{tab.count}</span>", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-folder-tabs`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then push and deploy as usual (both portals are rebuilt).");
