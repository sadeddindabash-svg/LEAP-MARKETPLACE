#!/usr/bin/env node
/* patch-checkout-summary-fit: the website checkout's "Order summary" shows every item in full: a long name wraps onto more lines
 *   (never cut), "× 1" under it and the line's price on the right; no scroll bar inside the box (it is as tall as it needs). It stays in
 *   view beside the form while it fits the screen; a longer one scrolls with the page. English and Arabic. Needs patch-ship-together.
 *   node scripts/patch-checkout-summary-fit.js --write
 */
const DONE = 'Then push and deploy (no app build needed).';
const M = "patch-checkout-summary-fit";
const FILES = [
{
"path": "apps/web-storefront/app/checkout/page.tsx",
"edits": [
{
"old": "  const [waitAll, setWaitAll] = useState(false);\n  const [togetherInfo, setTogetherInfo] = useState(false);      // patch-ship-together: the \"i\" \n  // patch-two-country-orders: \"wait and ship together\" only when every supplier is in one country",
"new": "  const [waitAll, setWaitAll] = useState(false);\n  const [togetherInfo, setTogetherInfo] = useState(false);\n  // patch-checkout-summary-fit: the summary stays in view beside the form only while it is shorter than the screen (a long one scrolls with the page)\n  const summaryRef = useRef<HTMLElement | null>(null);\n  const [summaryFits, setSummaryFits] = useState(true);\n  useEffect(() => {\n    const el = summaryRef.current;\n    if (!el || typeof window === \"undefined\") return;\n    const check = () => setSummaryFits(el.offsetHeight + 120 < window.innerHeight);\n    check();\n    const ro = typeof ResizeObserver !== \"undefined\" ? new ResizeObserver(check) : null;\n    if (ro) ro.observe(el);\n    window.addEventListener(\"resize\", check);\n    return () => { if (ro) ro.disconnect(); window.removeEventListener(\"resize\", check); };\n  });      // patch-ship-together: the \"i\" \n  // patch-two-country-orders: \"wait and ship together\" only when every supplier is in one country"
},
{
"old": "\n        <aside className={`${card} lg:sticky lg:top-[calc(var(--header-h,0px)+0.5rem)] lg:max-h-[calc(100vh-var(--header-h,0px)-1rem)] lg:overflow-y-auto`} aria-labelledby=\"co-summary\" data-testid=\"checkout-summary\">{/* // patch-hub-checkout-fixes: stays in view while the page scrolls (as the basket) */}\n          <h2 id=\"co-summary\" className=\"mb-4 text-xl font-bold\">{t(\"order_summary\")}</h2>\n          <ul className=\"mb-3 grid gap-2 text-sm\">\n            {cart.items.map((i) => (\n              <li key={i.productId} className=\"flex justify-between gap-3\"><span className=\"min-w-0 truncate\">{i.name} × {i.quantity}{i.quotation?.id && <span className=\"block text-[11px] font-extrabold text-signal-dark\" dir=\"ltr\">📄 {i.quotation.id}</span>}{(i.lines?.length ?? 0) > 1 && <span data-testid=\"checkout-price-lines\" className=\"block text-[11px] text-muted\">{i.lines!.map((l, k) => <span key={k} className=\"me-2 inline-block\">{l.quantity} × <Price usd={l.price} /> · {t(l.isNew ? \"cart_line_new\" : \"cart_line_held\")}</span>)}</span>}</span>{/* no struck-through price here: the savings lines below show it */}<Price usd={i.price * i.quantity} className=\"font-semibold\" /></li>\n            ))}",
"new": "\n        <aside ref={summaryRef} className={`${card} min-w-0 ${summaryFits ? \"lg:sticky lg:top-[calc(var(--header-h,0px)+0.5rem)]\" : \"\"}`} aria-labelledby=\"co-summary\" data-testid=\"checkout-summary\">{/* patch-checkout-summary-fit: as tall as it needs (no scroll bar); kept in view only while it fits the screen */}{/* // patch-hub-checkout-fixes: stays in view while the page scrolls (as the basket) */}\n          <h2 id=\"co-summary\" className=\"mb-4 text-xl font-bold\">{t(\"order_summary\")}</h2>\n          <ul className=\"mb-3 grid gap-2 text-sm\">\n            {cart.items.map((i) => (\n              <li key={i.productId} data-testid=\"checkout-summary-line\" className=\"flex items-start justify-between gap-3 leading-snug\"><span className=\"min-w-0 [overflow-wrap:anywhere]\">{i.name}<span className=\"block text-xs text-muted\" dir=\"ltr\">× {i.quantity}</span>{/* patch-checkout-summary-fit: the whole name, on as many lines as it needs */}{i.quotation?.id && <span className=\"block text-[11px] font-extrabold text-signal-dark\" dir=\"ltr\">📄 {i.quotation.id}</span>}{(i.lines?.length ?? 0) > 1 && <span data-testid=\"checkout-price-lines\" className=\"block text-[11px] text-muted\">{i.lines!.map((l, k) => <span key={k} className=\"me-2 inline-block\">{l.quantity} × <Price usd={l.price} /> · {t(l.isNew ? \"cart_line_new\" : \"cart_line_held\")}</span>)}</span>}</span>{/* no struck-through price here: the savings lines below show it */}<Price usd={i.price * i.quantity} className=\"shrink-0 whitespace-nowrap font-semibold\" /></li>\n            ))}"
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
