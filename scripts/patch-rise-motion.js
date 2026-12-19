#!/usr/bin/env node
/* patch-rise-motion: style A "rise & gold glow" on three supplier portal pages
 *   - Overview: "Leap is looking for" comes first (the page waits for it, at most 1.5 s), then the boxes rise one by one
 *   - Products: when the page or a tab opens, the cards on the screen rise one after another (60 ms apart)
 *   - Opportunities: the top box rises first, then the car cards, and their demand bar fills from the left
 *   - on hover (all three): a small lift and a thin gold edge with a warm glow; nothing moves when the computer is set to reduce motion
 *   Needs patch-overview-motion. Supplier portal only: push and deploy.
 *   node scripts/patch-rise-motion.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-rise-motion";
const FILES = [
{
"path": "apps/supplier-portal/src/riseMotion.js",
"create": "// patch-rise-motion: style A \"rise & gold glow\", shared by Overview, Products and Opportunities.\n// A box rises softly into place (700 ms); cards one after another, 60 ms apart, only those on the screen. On hover: a small lift and a thin gold\n// edge with a warm glow. Nothing moves when the computer is set to reduce motion.\nexport function reduceMotion() {\n  return typeof window === \"undefined\" || !window.matchMedia || window.matchMedia(\"(prefers-reduced-motion: reduce)\").matches;\n}\n\nexport function rise(el, delay = 0) {\n  if (!el || !el.animate) return;\n  el.animate([{ opacity: 0, transform: \"translateY(18px) scale(0.98)\" }, { opacity: 1, transform: \"none\" }], { duration: 700, delay, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\" });\n}\n\nexport function onScreen(el) {\n  const r = el.getBoundingClientRect();\n  return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;\n}\n\n// rises the cards that are on the screen, one after another; returns how many\nexport function riseCards(cards, start = 0, step = 60) {\n  let k = 0;\n  for (const c of cards) {\n    if (!onScreen(c)) continue;\n    rise(c, start + k * step);\n    k += 1;\n  }\n  return k;\n}\n\nexport function hoverCss(sel) {\n  return `@media (prefers-reduced-motion: no-preference){${sel}{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}${sel}:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.6),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.2)!important}}`;\n}\n"
},
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "import { useScreen, RESPONSIVE_CSS } from \"./responsive\";      // patch-supplier-responsive\nimport { createPortal } from \"react-dom\";      // patch-supplier-more-fixes: the payout account window\nimport InfoTip from \"./components/InfoTip\";      // patch-supplier-info-tips",
"new": "import { useScreen, RESPONSIVE_CSS } from \"./responsive\";      // patch-supplier-responsive\nimport { createPortal } from \"react-dom\";\nimport { reduceMotion, rise } from \"./riseMotion\";      // patch-rise-motion      // patch-supplier-more-fixes: the payout account window\nimport InfoTip from \"./components/InfoTip\";      // patch-supplier-info-tips"
},
{
"old": "    played.current = true;\n    const id = requestAnimationFrame(() => playOverviewOpening(motionRoot.current));\n    return () => cancelAnimationFrame(id);\n  }, [loadState]);",
"new": "    played.current = true;\n    // patch-rise-motion: \"Leap is looking for\" comes first: wait for it (at most 1.5 s, the page held invisible), then everything rises in order;\n    // if it comes later than that, it rises when it arrives\n    const root = motionRoot.current;\n    if (!root || reduceMotion()) return;\n    root.style.opacity = \"0\";\n    const t0 = performance.now();\n    let timer = null;\n    let watch = null;\n    const box = () => root.querySelector('[data-testid=\"opportunities-box\"]');\n    const go = () => {\n      root.style.opacity = \"\";\n      playOverviewOpening(root);\n      if (!box() && window.MutationObserver) {\n        watch = new MutationObserver(() => { const b = box(); if (b) { rise(b, 0); watch.disconnect(); watch = null; } });\n        watch.observe(root, { childList: true, subtree: true });\n        timer = setTimeout(() => { if (watch) { watch.disconnect(); watch = null; } }, 10000);\n      }\n    };\n    const wait = () => { if (box() || performance.now() - t0 > 1500) go(); else timer = setTimeout(wait, 80); };\n    wait();\n    return () => { clearTimeout(timer); if (watch) watch.disconnect(); root.style.opacity = \"\"; };\n  }, [loadState]);"
}
]
},
{
"path": "apps/supplier-portal/src/ProductBrowser.jsx",
"edits": [
{
"old": "import React, { useMemo, useState } from \"react\";\nimport { Search, Check, X, AlertTriangle, Store, SlidersHorizontal } from \"lucide-react\";      // patch-supplier-phone-header-filters: SlidersHorizontal",
"new": "import React, { useEffect, useMemo, useRef, useState } from \"react\";      // patch-rise-motion: + useEffect, useRef\nimport { reduceMotion, riseCards, hoverCss } from \"./riseMotion\";      // patch-rise-motion\nimport { Search, Check, X, AlertTriangle, Store, SlidersHorizontal } from \"lucide-react\";      // patch-supplier-phone-header-filters: SlidersHorizontal"
},
{
"old": "export default function ProductBrowser({ query = null, onQueryChange = null, products, lang, categoryById, partZhByKey, selectedIds, setSelectedIds, onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(\", \"), bulkAction = null, selectable = false, belowFilters = null }) {      // patch-filters-first: belowFilters = a box shown under the filter box      // patch-products-select-tabs: ticking only where it leads to an action (Export, Bulk edit)      // patch-bulk-edit-in-filters: bulkAction\n  const L = fixMoneyDeep(TEXT[lang]);      // patch-supplier-currency: the price filter in the supplier's currency",
"new": "export default function ProductBrowser({ query = null, onQueryChange = null, products, lang, categoryById, partZhByKey, selectedIds, setSelectedIds, onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(\", \"), bulkAction = null, selectable = false, belowFilters = null }) {      // patch-filters-first: belowFilters = a box shown under the filter box      // patch-products-select-tabs: ticking only where it leads to an action (Export, Bulk edit)      // patch-bulk-edit-in-filters: bulkAction\n  // patch-rise-motion: when the page or a tab opens (a new list), the cards on the screen rise one after another\n  const gridRef = useRef(null);\n  const listKey = (products || []).slice(0, 4).map((p) => p.id).join(\"|\");\n  useEffect(() => {\n    if (!listKey || reduceMotion() || !gridRef.current) return;\n    riseCards(gridRef.current.querySelectorAll(\"[data-testid=supplier-product-card]\"), 0, 60);\n  }, [listKey]);\n  const L = fixMoneyDeep(TEXT[lang]);      // patch-supplier-currency: the price filter in the supplier's currency"
},
{
"old": "      )}\n      <div data-testid=\"supplier-product-grid\" style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fill, minmax(190px, 1fr))\", gap: 14 }}>      {/* patch-product-cards-70: was 270px */}\n        {shown.map((p) => {",
"new": "      )}\n      <style>{hoverCss(\"[data-testid=supplier-product-card]\")}</style>      {/* patch-rise-motion: lift + gold edge on hover */}\n      <div ref={gridRef} data-testid=\"supplier-product-grid\" style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fill, minmax(190px, 1fr))\", gap: 14 }}>      {/* patch-product-cards-70: was 270px */}\n        {shown.map((p) => {"
}
]
},
{
"path": "apps/supplier-portal/src/OpportunitiesPage.jsx",
"edits": [
{
"old": "import React, { useEffect, useState } from \"react\";\nimport { C, useBodyFont } from \"./theme\";\nimport { useLang } from \"./langContext\";\nimport { API_BASE_URL, getStoredToken } from \"./auth\";\nimport { tx, localeOf } from \"./i18n\";\nimport { createPortal } from \"react-dom\";      // patch-car-photo-zoom\nimport InfoTip from \"./components/InfoTip\";      // patch-supplier-info-tips\n",
"new": "import React, { useEffect, useRef, useState } from \"react\";      // patch-rise-motion: + useRef\nimport { C, useBodyFont } from \"./theme\";\nimport { useLang } from \"./langContext\";\nimport { API_BASE_URL, getStoredToken } from \"./auth\";\nimport { tx, localeOf } from \"./i18n\";\nimport { createPortal } from \"react-dom\";      // patch-car-photo-zoom\nimport InfoTip from \"./components/InfoTip\";\nimport { reduceMotion, rise, riseCards, hoverCss } from \"./riseMotion\";      // patch-rise-motion      // patch-supplier-info-tips\n"
},
{
"old": "  const { data, error, setData } = useGaps();\n  const [filter, setFilter] = useState(\"all\");",
"new": "  const { data, error, setData } = useGaps();\n  // patch-rise-motion: when the cars arrive: the top box rises first, then the cards on the screen one after another, and their demand bar fills from the left\n  const pageRef = useRef(null);\n  const playedRef = useRef(false);\n  useEffect(() => {\n    const root = pageRef.current;\n    if (!data || playedRef.current || !root || reduceMotion()) return;\n    playedRef.current = true;\n    rise(root.firstElementChild && root.firstElementChild.tagName === \"STYLE\" ? root.firstElementChild.nextElementSibling : root.firstElementChild, 0);\n    const cards = [...root.querySelectorAll(\"[data-gap-card]\")];\n    riseCards(cards, 150, 60);\n    let k = 0;\n    for (const c of cards) {\n      const bar = c.querySelector('[title=\"demand\"] > div');\n      if (!bar || !bar.animate || !c.getBoundingClientRect().height) continue;\n      bar.animate([{ transform: \"scaleX(0)\" }, { transform: \"scaleX(1)\" }], { duration: 900, delay: 650 + k * 60, easing: \"cubic-bezier(.2,.8,.2,1)\", fill: \"backwards\", composite: \"replace\" });\n      bar.style.transformOrigin = document.documentElement.dir === \"rtl\" ? \"right\" : \"left\";\n      k += 1;\n    }\n  }, [data]);\n  const [filter, setFilter] = useState(\"all\");"
},
{
"old": "  return (\n    <div data-testid=\"opportunities-page\" style={{ ...font, padding: 24, display: \"flex\", flexDirection: \"column\", gap: 16 }}>\n      {header}",
"new": "  return (\n    <div ref={pageRef} data-testid=\"opportunities-page\" style={{ ...font, padding: 24, display: \"flex\", flexDirection: \"column\", gap: 16 }}>\n      <style>{hoverCss(\"[data-gap-card]\")}</style>      {/* patch-rise-motion */}\n      {header}"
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
