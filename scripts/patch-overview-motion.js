#!/usr/bin/env node
/* patch-overview-motion: the supplier Overview, style A "rise & gold glow":
 *   - when the page opens, the boxes rise softly into place one after another and the big numbers count up from 0 (about a second)
 *   - on hover a box lifts a little and gets a thin gold edge with a warm glow
 *   - only on opening (not on the 20-second refresh); nothing moves when the computer is set to reduce motion
 *   Needs patch-readable-lists. Supplier portal only: push and deploy.
 *   node scripts/patch-overview-motion.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-overview-motion";
const FILES = [
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "\nfunction OverviewPage({ onSessionExpired }) {\n  const { t, lang } = useLang();",
"new": "\n// patch-overview-motion (style A \"rise & gold glow\"): when the Overview opens, its boxes rise softly into place one after another and their big numbers count\n// up from 0 (the graphs already grow by themselves). Only on opening, not on the 20-second refresh. Nothing moves for \"reduce motion\".\nconst COUNT_RE = /^([^\\d-]*)(\\d[\\d,]*)(\\.\\d+)?([^\\d]*)$/;\nfunction playOverviewOpening(root) {\n  if (!root || typeof window === \"undefined\" || !window.matchMedia || window.matchMedia(\"(prefers-reduced-motion: reduce)\").matches) return;\n  const all = [...root.querySelectorAll('[style*=\"border-radius: 14px\"]')];\n  const boxes = all.filter((el) => !all.some((other) => other !== el && other.contains(el)));\n  boxes.forEach((box, i) => {\n    if (box.animate) box.animate([{ opacity: 0, transform: \"translateY(18px) scale(0.98)\" }, { opacity: 1, transform: \"none\" }], { duration: 700, delay: i * 90, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\" });\n    // the big numbers in this box (a text of its own, 22 px or more)\n    for (const el of box.querySelectorAll(\"div, span, b\")) {\n      if (el.children.length || !el.firstChild || el.firstChild.nodeType !== 3) continue;\n      if (parseFloat(window.getComputedStyle(el).fontSize) < 22) continue;\n      const node = el.firstChild;\n      const final = node.nodeValue;\n      const m = COUNT_RE.exec(final);\n      if (!m) continue;\n      const whole = Number(m[2].replace(/,/g, \"\"));\n      if (!Number.isFinite(whole) || whole === 0) continue;\n      const decimals = m[3] ? m[3].length - 1 : 0;\n      const target = whole + (m[3] ? Number(m[3]) : 0);\n      const lead = m[1];\n      const tail = m[4];\n      const start = performance.now() + i * 90;\n      let last = final;\n      const step = (now) => {\n        if (node.nodeValue !== last) return;      // the page changed the number meanwhile: leave it\n        const k = Math.min(1, Math.max(0, (now - start) / 900));\n        const v = target * (1 - Math.pow(1 - k, 3));\n        last = k >= 1 ? final : lead + v.toLocaleString(\"en-US\", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: m[2].includes(\",\") }) + tail;\n        node.nodeValue = last;\n        if (k < 1) requestAnimationFrame(step);\n      };\n      requestAnimationFrame(step);\n    }\n  });\n}\n\nfunction OverviewPage({ onSessionExpired }) {\n  const motionRoot = useRef(null);      // patch-overview-motion\n  const played = useRef(false);\n  const { t, lang } = useLang();"
},
{
"old": "  useAutoRefresh(() => fetchMyOverview(getStoredToken()).then(setIfChanged(setData)), { enabled: loadState === \"ready\" });\n",
"new": "  useAutoRefresh(() => fetchMyOverview(getStoredToken()).then(setIfChanged(setData)), { enabled: loadState === \"ready\" });\n  useEffect(() => {      // patch-overview-motion: play once, when the page first shows its boxes\n    if (loadState !== \"ready\" || played.current) return;\n    played.current = true;\n    const id = requestAnimationFrame(() => playOverviewOpening(motionRoot.current));\n    return () => cancelAnimationFrame(id);\n  }, [loadState]);\n"
},
{
"old": "      <TopBar title={t.overview.title} subtitle={tx(lang, \"真实数据 — 不含虚构的销售额或评分\", \"Real data — no fabricated sales totals or ratings\")} />\n      <div data-ov-navy=\"\" style={{ padding: 24, display: \"flex\", flexDirection: \"column\", gap: 20 }}>\n        {/* patch-overview-navy: every box in the admin \"Total sales\" look: navy gradient, soft shine, raised shadow, small gold title, white numbers,",
"new": "      <TopBar title={t.overview.title} subtitle={tx(lang, \"真实数据 — 不含虚构的销售额或评分\", \"Real data — no fabricated sales totals or ratings\")} />\n      <div data-ov-navy=\"\" ref={motionRoot} style={{ padding: 24, display: \"flex\", flexDirection: \"column\", gap: 20 }}>\n        {/* patch-overview-motion: on hover a box lifts a little and gets a thin gold edge with a warm glow */}\n        <style>{\"@media (prefers-reduced-motion: no-preference){[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.55),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.25)!important}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"] [style*=\\\"border-radius: 14px\\\"]:hover{transform:none}}\"}</style>\n        {/* patch-overview-navy: every box in the admin \"Total sales\" look: navy gradient, soft shine, raised shadow, small gold title, white numbers,"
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
