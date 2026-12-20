#!/usr/bin/env node
/* patch-quote-fixes:
 *   API: a quotation's prices are the cart's prices again (the seller's warehouse country is passed, so a seller in Saudi Arabia is priced
 *        locally, not as if shipped from China: the prices were far too high). Quotations made before keep their stored prices: renew them.
 *   Website: Get a quotation: no VIN, no "For example, the Najm report..." line, the lines of "This quotation" and the delivery addresses stay
 *        inside their boxes; a quotation's "Send this link..." line is an (i) beside the title; signing in / signing up goes back to the page
 *        you were on; the account side menu shows a number beside every item that has something to count.
 *   App: Get a quotation: no VIN and no Najm line.
 *   API + website: push and deploy. App: build.
 *   node scripts/patch-quote-fixes.js --write
 */
const DONE = 'Then push, deploy and build the app.';
const M = "patch-quote-fixes";
const FILES = [
{
"path": "services/api/src/modules/quotations/service.js",
"edits": [
{
"old": "      supplierCostCny: Number(p.price), supplierCurrency: p.currency_code, weightKg: n(shipped.weight_kg), lengthCm: n(shipped.length_cm), widthCm: n(shipped.width_cm), heightCm: n(shipped.height_cm),\n    });",
"new": "      supplierCostCny: Number(p.price), supplierCurrency: p.currency_code, weightKg: n(shipped.weight_kg), lengthCm: n(shipped.length_cm), widthCm: n(shipped.width_cm), heightCm: n(shipped.height_cm),\n      supplierId: p.supplier_id,      // patch-quote-fixes: as the cart does: a seller in Saudi Arabia (Local sales) is priced locally, not as if shipped from China (prices were far too high)\n    });"
}
]
},
{
"path": "apps/web-storefront/components/AccountShell.tsx",
"edits": [
{
"old": "\n// Support and Report a bug (reached from Contact us) open with the navy box too: their title and a short line, with Contact us marked in the menu.",
"new": "\n// patch-quote-fixes: a number beside every menu item that has something to count (hidden when 0), as in the app: orders still on their way,\n// VALID quotations (not expired, not ordered), return cases still open, addresses, cars in My garage, wishlist, saved searches and friends who\n// joined. Read once on each page of the menu; one that fails just shows no number.\nconst API = process.env.NEXT_PUBLIC_API_BASE_URL || \"http://localhost:4000\";\nconst DONE_ORDER = [\"delivered\", \"cancelled\", \"canceled\", \"refunded\", \"completed\"];\nconst CLOSED_CASE = [\"completed\", \"rejected\", \"cancelled\", \"canceled\", \"closed\"];\nfunction useCounts(on: boolean, here: string): Record<string, number> {\n  const [counts, setCounts] = useState<Record<string, number>>({});\n  useEffect(() => {\n    if (!on) return;\n    const token = getAuthToken();\n    if (!token) return;\n    let live = true;\n    const get = async (path: string) => { const r = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: \"no-store\" }); if (!r.ok) throw new Error(String(r.status)); return r.json(); };\n    const arr = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v : []);\n    const jobs: Array<[string, () => Promise<number>]> = [\n      [\"/orders\", async () => arr(await get(\"/order\")).filter((o) => !DONE_ORDER.includes(String(o.status))).length],\n      [\"/quotations\", async () => arr(await get(\"/quotations/me\")).filter((q) => q.state === \"open\").length],\n      [\"/returns\", async () => arr(await get(\"/returns/my-cases\")).filter((c) => !CLOSED_CASE.includes(String(c.status))).length],\n      [\"/addresses\", async () => arr(await get(\"/addresses/me\")).length],\n      [\"/garage\", async () => arr(await get(\"/garage/me\")).length],\n      [\"/wishlist\", async () => arr(await get(\"/wishlist/me\")).length],\n      [\"/saved-searches\", async () => arr(await get(\"/saved-searches/me\")).length],\n      [\"/referrals\", async () => Number(((await get(\"/referrals/me\")) as { totalReferred?: number }).totalReferred) || 0],\n    ];\n    Promise.all(jobs.map(([href, f]) => f().then((n) => [href, n] as const).catch(() => null))).then((all) => {\n      if (live) setCounts(Object.fromEntries(all.filter((x): x is readonly [string, number] => x !== null)));\n    });\n    return () => { live = false; };\n  }, [on, here]);\n  return counts;\n}\n\n// Support and Report a bug (reached from Contact us) open with the navy box too: their title and a short line, with Contact us marked in the menu."
},
{
"old": "  const unread = useUnread(!!user && inAccountMenu(here), here);\n  const lang = useLang();",
"new": "  const unread = useUnread(!!user && inAccountMenu(here), here);\n  const counts = useCounts(!!user && inAccountMenu(here), here);      // patch-quote-fixes\n  const lang = useLang();"
},
{
"old": "                <span className=\"min-w-0 flex-1\">{t(key)}</span>\n                {href === \"/notifications\" && unread > 0 && <span aria-hidden=\"true\" data-testid=\"menu-unread\" className=\"flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-signal px-1.5 text-xs font-extrabold text-navy\">{unread > 99 ? \"99+\" : unread}</span>}",
"new": "                <span className=\"min-w-0 flex-1\">{t(key)}</span>\n                {href !== \"/notifications\" && (counts[href] ?? 0) > 0 && <span aria-hidden=\"true\" data-testid=\"menu-count\" className={`flex h-5 min-w-5 flex-none items-center justify-center rounded-full px-1.5 text-xs font-extrabold ${marked === href ? \"bg-signal text-navy\" : \"bg-[#e9eef2] text-navy\"}`}>{counts[href] > 99 ? \"99+\" : counts[href]}</span>}\n                {href === \"/notifications\" && unread > 0 && <span aria-hidden=\"true\" data-testid=\"menu-unread\" className=\"flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-signal px-1.5 text-xs font-extrabold text-navy\">{unread > 99 ? \"99+\" : unread}</span>}"
}
]
},
{
"path": "apps/web-storefront/components/LastPage.tsx",
"create": "\"use client\";\n\n// patch-quote-fixes (sign-in return): remembers the last page the person was on (not a sign-in page), so signing in or creating an account\n// goes back there, signed in (My garage, Get a quotation, Orders, Checkout...), even when the \"Sign in\" link did not say where to come back to.\nimport { useEffect } from \"react\";\nimport { usePathname } from \"next/navigation\";\nimport { safeNext } from \"@/lib/auth\";\nimport { splitLang } from \"@/lib/i18n\";\n\nconst KEY = \"leap.lastPage\";\nconst AUTH = [\"/login\", \"/signup\", \"/forgot-password\", \"/reset-password\", \"/verify-email\"];\n\nexport function isAuthPath(path: string): boolean {\n  const rest = splitLang(path.split(/[?#]/)[0]).path;\n  return AUTH.some((a) => rest === a || rest.startsWith(`${a}/`));\n}\n\n/** The page to go back to after signing in: the page remembered, else null. */\nexport function lastPage(): string | null {\n  try { const p = safeNext(window.sessionStorage.getItem(KEY)); return p && !isAuthPath(p) ? p : null; } catch { return null; }\n}\n\nexport default function LastPage() {\n  const path = usePathname();\n  useEffect(() => {\n    if (!path || isAuthPath(path)) return;\n    try { window.sessionStorage.setItem(KEY, `${path}${window.location.search}`); } catch { /* private mode: nothing remembered */ }\n  }, [path]);\n  return null;\n}\n"
},
{
"path": "apps/web-storefront/app/layout.tsx",
"edits": [
{
"old": "import { cookies } from \"next/headers\";\n",
"new": "import { cookies } from \"next/headers\";\nimport LastPage from \"@/components/LastPage\";      // patch-quote-fixes: signing in goes back to the page you were on\n"
},
{
"old": "                <CartProvider>\n                  <SiteHeader lang={lang} />",
"new": "                <CartProvider>\n                  <LastPage />\n                  <SiteHeader lang={lang} />"
}
]
},
{
"path": "apps/web-storefront/app/quotations/new/page.tsx",
"edits": [
{
"old": "  const [saveCar, setSaveCar] = useState(true);\n  const [vin, setVin] = useState(\"\");\n  const [plate, setPlate] = useState(\"\");",
"new": "  const [saveCar, setSaveCar] = useState(true);\n  const [plate, setPlate] = useState(\"\");"
},
{
"old": "      const q = await createQuotation(token, {\n        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })), vehicle: { ...car, vin: vin.trim() || null, plate: plate.trim() || null },\n        partyType, partyName: partyName.trim(), policyNumber: partyType === \"insurance\" ? policy.trim() || undefined : undefined, reportNumber: report.trim() || undefined,",
"new": "      const q = await createQuotation(token, {\n        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })), vehicle: { ...car, vin: null, plate: plate.trim() || null },      // patch-quote-fixes: no VIN\n        partyType, partyName: partyName.trim(), policyNumber: partyType === \"insurance\" ? policy.trim() || undefined : undefined, reportNumber: report.trim() || undefined,"
},
{
"old": "      )}\n      <label className=\"mt-2 grid max-w-md gap-1 text-sm font-semibold\">{t(\"quote_vin\")}<input className={`${input} uppercase`} dir=\"ltr\" maxLength={17} value={vin} onChange={(e) => setVin(e.target.value)} /></label>\n    </section>",
"new": "      )}\n      {/* patch-quote-fixes: no VIN on a quotation */}\n    </section>"
},
{
"old": "          {partyType === \"insurance\" && <label className=\"grid gap-1 text-sm font-semibold\">{t(\"quote_policy\")}<input className={input} dir=\"ltr\" value={policy} onChange={(e) => setPolicy(e.target.value)} /></label>}\n          <label className=\"grid gap-1 text-sm font-semibold\">{t(\"quote_report\")}<input className={input} dir=\"ltr\" value={report} onChange={(e) => setReport(e.target.value)} /><span className=\"text-xs font-normal text-muted\">{t(\"quote_report_hint\")}</span></label>\n          <label className=\"grid gap-1 text-sm font-semibold\">{t(\"quote_plate\")}<input className={input} dir=\"ltr\" value={plate} onChange={(e) => setPlate(e.target.value)} /></label>",
"new": "          {partyType === \"insurance\" && <label className=\"grid gap-1 text-sm font-semibold\">{t(\"quote_policy\")}<input className={input} dir=\"ltr\" value={policy} onChange={(e) => setPolicy(e.target.value)} /></label>}\n          <label className=\"grid gap-1 text-sm font-semibold\">{t(\"quote_report\")}<input className={input} dir=\"ltr\" value={report} onChange={(e) => setReport(e.target.value)} /></label>      {/* patch-quote-fixes: no \"For example, the Najm report...\" line */}\n          <label className=\"grid gap-1 text-sm font-semibold\">{t(\"quote_plate\")}<input className={input} dir=\"ltr\" value={plate} onChange={(e) => setPlate(e.target.value)} /></label>"
},
{
"old": "      {carBanner}\n      <div className=\"grid items-start gap-2 lg:grid-cols-2\">\n        <section className={card} aria-labelledby=\"qn-pay\">",
"new": "      {carBanner}\n      {/* patch-quote-fixes: two columns that never grow wider than the page (a long address stays inside its box) */}\n      <div className=\"grid items-start gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] [&>*]:min-w-0\">\n        <section className={card} aria-labelledby=\"qn-pay\">"
},
{
"old": "          ) : (\n            <div className=\"grid gap-2\" role=\"radiogroup\" aria-labelledby=\"qn-to\">\n              {addresses.map((a) => (\n                <label key={a.id} className={row(address?.id === a.id)}>\n                  <input type=\"radio\" name=\"qn-to\" className=\"size-5 accent-[#e39f0c]\" checked={address?.id === a.id} onChange={() => setAddressId(a.id)} />\n                  <span className=\"min-w-0\"><span className=\"block font-bold\"><bdi>{a.label}</bdi> · <bdi>{a.recipientName}</bdi></span><span className=\"block truncate text-sm text-muted\"><bdi>{a.streetAddress}, {a.city}</bdi>, {countryName(lang, a.country)}</span></span>\n                </label>",
"new": "          ) : (\n            <div className=\"grid grid-cols-[minmax(0,1fr)] gap-2\" role=\"radiogroup\" aria-labelledby=\"qn-to\">\n              {addresses.map((a) => (\n                <label key={a.id} className={`${row(address?.id === a.id)} min-w-0`}>\n                  <input type=\"radio\" name=\"qn-to\" className=\"size-5 accent-[#e39f0c]\" checked={address?.id === a.id} onChange={() => setAddressId(a.id)} />\n                  <span className=\"min-w-0 flex-1\"><span className=\"block truncate font-bold\"><bdi>{a.label}</bdi> · <bdi>{a.recipientName}</bdi></span><span className=\"line-clamp-2 break-words text-sm text-muted\"><bdi>{a.streetAddress}, {a.city}</bdi>, {countryName(lang, a.country)}</span></span>\n                </label>"
},
{
"old": "          {items.length === 0 ? <p className=\"text-sm text-muted\">{t(\"quote_no_parts_yet\")}</p> : (\n            <ul className=\"grid gap-1 text-sm\">\n              {items.map((i) => <li key={i.productId} className=\"flex justify-between gap-3\"><span className=\"min-w-0 truncate\"><bdi>{i.name}</bdi> × {i.quantity}</span><Price usd={i.price * i.quantity} /></li>)}\n            </ul>",
"new": "          {items.length === 0 ? <p className=\"text-sm text-muted\">{t(\"quote_no_parts_yet\")}</p> : (\n            <ul className=\"grid grid-cols-[minmax(0,1fr)] gap-1.5 text-sm\">      {/* patch-quote-fixes: each line stays inside the box: the name on up to 2 lines, the price on the end */}\n              {items.map((i) => <li key={i.productId} className=\"flex min-w-0 items-start justify-between gap-3\"><span className=\"line-clamp-2 min-w-0 flex-1 break-words\"><bdi>{i.name}</bdi> × {i.quantity}</span><span className=\"flex-none whitespace-nowrap\"><Price usd={i.price * i.quantity} /></span></li>)}\n            </ul>"
}
]
},
{
"path": "apps/web-storefront/app/quotations/[id]/page.tsx",
"edits": [
{
"old": "import { useEffect, useState } from \"react\";\nimport { useParams } from \"next/navigation\";",
"new": "import { useEffect, useState } from \"react\";\nimport InfoDot from \"@/components/InfoDot\";      // patch-quote-fixes\nimport { useParams } from \"next/navigation\";"
},
{
"old": "        <section className=\"rounded-[14px] border border-line bg-white p-3\" aria-labelledby=\"quote-send\">\n          <h2 id=\"quote-send\" className=\"text-lg font-bold text-navy\">{t(\"quote_send_title\")}</h2>\n          <p className=\"mt-1 text-sm text-muted\">{t(\"quote_send_lead\")}</p>\n          <div className=\"mt-2 flex flex-wrap items-center gap-2\">",
"new": "        <section className=\"rounded-[14px] border border-line bg-white p-3\" aria-labelledby=\"quote-send\">\n          <h2 id=\"quote-send\" className=\"flex items-center text-lg font-bold text-navy\">{t(\"quote_send_title\")}<InfoDot text={t(\"quote_send_lead\")} /></h2>      {/* patch-quote-fixes: the explanation is in the (i) */}\n          <div className=\"mt-2 flex flex-wrap items-center gap-2\">"
}
]
},
{
"path": "apps/web-storefront/app/signup/page.tsx",
"edits": [
{
"old": "import { Suspense, useState } from \"react\";\nimport { useSearchParams } from \"next/navigation\";",
"new": "import { Suspense, useState } from \"react\";\nimport { lastPage } from \"@/components/LastPage\";      // patch-quote-fixes\nimport { useSearchParams } from \"next/navigation\";"
},
{
"old": "    setBusy(true);\n    try { await signup(email.trim(), password, referralCode.trim() || undefined, name.trim() || undefined); router.push(next); }\n    catch (err) { setError(err instanceof Error && err.message ? err.message : t(\"something_went_wrong\")); }",
"new": "    setBusy(true);\n    try { await signup(email.trim(), password, referralCode.trim() || undefined, name.trim() || undefined); router.push(safeNext(params.get(\"next\")) ?? lastPage() ?? \"/\"); }      // patch-quote-fixes: back to the page the person was on\n    catch (err) { setError(err instanceof Error && err.message ? err.message : t(\"something_went_wrong\")); }"
}
]
},
{
"path": "apps/web-storefront/app/login/page.tsx",
"edits": [
{
"old": "import { isSixDigitCode, normalizeCode, safeNext } from \"@/lib/auth\";\n",
"new": "import { isSixDigitCode, normalizeCode, safeNext } from \"@/lib/auth\";\nimport { lastPage } from \"@/components/LastPage\";      // patch-quote-fixes\n"
},
{
"old": "  const router = useLocRouter();\n  const next = safeNext(useSearchParams().get(\"next\")) ?? \"/\";\n  const [email, setEmail] = useState(\"\");",
"new": "  const router = useLocRouter();\n  const asked = safeNext(useSearchParams().get(\"next\"));\n  const next = asked ?? \"/\";\n  // patch-quote-fixes (sign-in return): after signing in, back to the page the person was on (else the home page)\n  const after = () => asked ?? lastPage() ?? \"/\";\n  const [email, setEmail] = useState(\"\");"
},
{
"old": "      setBusy(true);\n      try { await completeTwoFactor(awaiting, normalizeCode(code)); router.push(next); }\n      catch (err) { setError(err instanceof Error && err.message ? err.message : t(\"login_failed\")); }",
"new": "      setBusy(true);\n      try { await completeTwoFactor(awaiting, normalizeCode(code)); router.push(after()); }\n      catch (err) { setError(err instanceof Error && err.message ? err.message : t(\"login_failed\")); }"
},
{
"old": "      if (result.status === \"two_factor\") setAwaiting(result.userId);\n      else router.push(next);\n    } catch (err) { setError(err instanceof Error && err.message ? err.message : t(\"login_failed\")); }",
"new": "      if (result.status === \"two_factor\") setAwaiting(result.userId);\n      else router.push(after());\n    } catch (err) { setError(err instanceof Error && err.message ? err.message : t(\"login_failed\")); }"
}
]
},
{
"path": "apps/mobile/lib/features/quotations/quotations_screens.dart",
"edits": [
{
"old": "    if (vehicle == null) { setState(() { _step = 0; _error = qtr(context, 'err_quote_vehicle'); }); return; }\n    vehicle['vin'] = _vin.text.trim().isEmpty ? null : _vin.text.trim();\n    vehicle['plate'] = _plate.text.trim().isEmpty ? null : _plate.text.trim();",
"new": "    if (vehicle == null) { setState(() { _step = 0; _error = qtr(context, 'err_quote_vehicle'); }); return; }\n    vehicle['vin'] = null;      // patch-quote-fixes: no VIN\n    vehicle['plate'] = _plate.text.trim().isEmpty ? null : _plate.text.trim();"
},
{
"old": "        ],\n        _field(_vin, qtr(context, 'vin'), ltr: true),\n      ]),",
"new": "        ],\n        // patch-quote-fixes: no VIN on a quotation\n      ]),"
},
{
"old": "          if (_party == 'insurance') _field(_policy, qtr(context, 'policy'), ltr: true),\n          _field(_report, qtr(context, 'report'), hint: qtr(context, 'report_hint'), ltr: true),\n          _field(_plate, qtr(context, 'plate'), ltr: true),",
"new": "          if (_party == 'insurance') _field(_policy, qtr(context, 'policy'), ltr: true),\n          _field(_report, qtr(context, 'report'), ltr: true),      // patch-quote-fixes: no \"For example, the Najm report...\" line\n          _field(_plate, qtr(context, 'plate'), ltr: true),"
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
