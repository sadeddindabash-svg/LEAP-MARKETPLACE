#!/usr/bin/env node
/* patch-rise-slow: the supplier portal's rise & gold glow, "slow & smooth": a box rises in 1.4 s, the next starts 0.22 s later (cards 0.12 s),
 *   numbers count up in 2 s, the demand bars fill in 1.8 s, the hover lift takes 0.55 s. Overview, Products and Opportunities.
 *   Needs patch-rise-motion. Supplier portal only: push and deploy.
 *   node scripts/patch-rise-slow.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-rise-slow";
const FILES = [
{
"path": "apps/supplier-portal/src/riseMotion.js",
"edits": [
{
"old": "// patch-rise-motion: style A \"rise & gold glow\", shared by Overview, Products and Opportunities.\n// A box rises softly into place (700 ms); cards one after another, 60 ms apart, only those on the screen. On hover: a small lift and a thin gold",
"new": "// patch-rise-motion: style A \"rise & gold glow\", shared by Overview, Products and Opportunities.\n// patch-rise-slow: \"slow & smooth\": a box rises in 1.4 s, the next starts 0.22 s later (cards 0.12 s), numbers count in 2 s, the hover lift takes 0.55 s.\nexport const RISE_MS = 1400;\nexport const BOX_GAP_MS = 220;\nexport const CARD_GAP_MS = 120;\nexport const COUNT_MS = 2000;\n// A box rises softly into place (700 ms); cards one after another, 60 ms apart, only those on the screen. On hover: a small lift and a thin gold"
},
{
"old": "  if (!el || !el.animate) return;\n  el.animate([{ opacity: 0, transform: \"translateY(18px) scale(0.98)\" }, { opacity: 1, transform: \"none\" }], { duration: 700, delay, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\" });\n}",
"new": "  if (!el || !el.animate) return;\n  el.animate([{ opacity: 0, transform: \"translateY(18px) scale(0.98)\" }, { opacity: 1, transform: \"none\" }], { duration: RISE_MS, delay, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\" });\n}"
},
{
"old": "// rises the cards that are on the screen, one after another; returns how many\nexport function riseCards(cards, start = 0, step = 60) {\n  let k = 0;",
"new": "// rises the cards that are on the screen, one after another; returns how many\nexport function riseCards(cards, start = 0, step = CARD_GAP_MS) {\n  let k = 0;"
},
{
"old": "export function hoverCss(sel) {\n  return `@media (prefers-reduced-motion: no-preference){${sel}{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}${sel}:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.6),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.2)!important}}`;\n}",
"new": "export function hoverCss(sel) {\n  return `@media (prefers-reduced-motion: no-preference){${sel}{transition:transform .55s cubic-bezier(.2,.8,.2,1),box-shadow .55s}${sel}:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.6),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.2)!important}}`;\n}"
}
]
},
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "import { createPortal } from \"react-dom\";\nimport { reduceMotion, rise } from \"./riseMotion\";      // patch-rise-motion      // patch-supplier-more-fixes: the payout account window\nimport InfoTip from \"./components/InfoTip\";      // patch-supplier-info-tips",
"new": "import { createPortal } from \"react-dom\";\nimport { reduceMotion, rise, RISE_MS, BOX_GAP_MS, COUNT_MS } from \"./riseMotion\";      // patch-rise-slow      // patch-rise-motion      // patch-supplier-more-fixes: the payout account window\nimport InfoTip from \"./components/InfoTip\";      // patch-supplier-info-tips"
},
{
"old": "  boxes.forEach((box, i) => {\n    if (box.animate) box.animate([{ opacity: 0, transform: \"translateY(18px) scale(0.98)\" }, { opacity: 1, transform: \"none\" }], { duration: 700, delay: i * 90, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\" });\n    // the big numbers in this box (a text of its own, 22 px or more)",
"new": "  boxes.forEach((box, i) => {\n    if (box.animate) box.animate([{ opacity: 0, transform: \"translateY(18px) scale(0.98)\" }, { opacity: 1, transform: \"none\" }], { duration: RISE_MS, delay: i * BOX_GAP_MS, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\" }      /* patch-rise-slow */);\n    // the big numbers in this box (a text of its own, 22 px or more)"
},
{
"old": "      const tail = m[4];\n      const start = performance.now() + i * 90;\n      let last = final;\n      const step = (now) => {\n        if (node.nodeValue !== last) return;      // the page changed the number meanwhile: leave it\n        const k = Math.min(1, Math.max(0, (now - start) / 900));\n        const v = target * (1 - Math.pow(1 - k, 3));",
"new": "      const tail = m[4];\n      const start = performance.now() + i * BOX_GAP_MS;\n      let last = final;\n      const step = (now) => {\n        if (node.nodeValue !== last) return;      // the page changed the number meanwhile: leave it\n        const k = Math.min(1, Math.max(0, (now - start) / COUNT_MS));\n        const v = target * (1 - Math.pow(1 - k, 3));"
},
{
"old": "        {/* patch-overview-motion: on hover a box lifts a little and gets a thin gold edge with a warm glow */}\n        <style>{\"@media (prefers-reduced-motion: no-preference){[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.55),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.25)!important}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"] [style*=\\\"border-radius: 14px\\\"]:hover{transform:none}}\"}</style>\n        {/* patch-overview-navy: every box in the admin \"Total sales\" look: navy gradient, soft shine, raised shadow, small gold title, white numbers,",
"new": "        {/* patch-overview-motion: on hover a box lifts a little and gets a thin gold edge with a warm glow */}\n        <style>{\"@media (prefers-reduced-motion: no-preference){[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]{transition:transform .55s cubic-bezier(.2,.8,.2,1),box-shadow .55s}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"]:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.55),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.25)!important}[data-ov-navy] [style*=\\\"border-radius: 14px\\\"] [style*=\\\"border-radius: 14px\\\"]:hover{transform:none}}\"}</style>\n        {/* patch-overview-navy: every box in the admin \"Total sales\" look: navy gradient, soft shine, raised shadow, small gold title, white numbers,"
}
]
},
{
"path": "apps/supplier-portal/src/ProductBrowser.jsx",
"edits": [
{
"old": "    if (!listKey || reduceMotion() || !gridRef.current) return;\n    riseCards(gridRef.current.querySelectorAll(\"[data-testid=supplier-product-card]\"), 0, 60);\n  }, [listKey]);",
"new": "    if (!listKey || reduceMotion() || !gridRef.current) return;\n    riseCards(gridRef.current.querySelectorAll(\"[data-testid=supplier-product-card]\"), 0);      // patch-rise-slow: the slow & smooth gap\n  }, [listKey]);"
}
]
},
{
"path": "apps/supplier-portal/src/OpportunitiesPage.jsx",
"edits": [
{
"old": "import InfoTip from \"./components/InfoTip\";\nimport { reduceMotion, rise, riseCards, hoverCss } from \"./riseMotion\";      // patch-rise-motion      // patch-supplier-info-tips\n",
"new": "import InfoTip from \"./components/InfoTip\";\nimport { reduceMotion, rise, riseCards, hoverCss, RISE_MS, CARD_GAP_MS } from \"./riseMotion\";      // patch-rise-slow      // patch-rise-motion      // patch-supplier-info-tips\n"
},
{
"old": "    const cards = [...root.querySelectorAll(\"[data-gap-card]\")];\n    riseCards(cards, 150, 60);\n    let k = 0;\n    for (const c of cards) {\n      const bar = c.querySelector('[title=\"demand\"] > div');\n      if (!bar || !bar.animate || !c.getBoundingClientRect().height) continue;\n      bar.animate([{ transform: \"scaleX(0)\" }, { transform: \"scaleX(1)\" }], { duration: 900, delay: 650 + k * 60, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\", composite: \"replace\" });\n      bar.style.transformOrigin = document.documentElement.dir === \"rtl\" ? \"right\" : \"left\";",
"new": "    const cards = [...root.querySelectorAll(\"[data-gap-card]\")];\n    riseCards(cards, Math.round(RISE_MS * 0.3));      // patch-rise-slow\n    let k = 0;\n    for (const c of cards) {\n      const bar = c.querySelector('[title=\"demand\"] > div');\n      if (!bar || !bar.animate || !c.getBoundingClientRect().height) continue;\n      bar.animate([{ transform: \"scaleX(0)\" }, { transform: \"scaleX(1)\" }], { duration: 1800, delay: Math.round(RISE_MS * 0.7) + k * CARD_GAP_MS, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\", composite: \"replace\" });\n      bar.style.transformOrigin = document.documentElement.dir === \"rtl\" ? \"right\" : \"left\";"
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
