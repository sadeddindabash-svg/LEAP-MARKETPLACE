#!/usr/bin/env node
/* patch-copy-zh-name: a copy button beside the product's Chinese name in Moderation's review window title and on the Moderation cards
 * (design confirmed with the person via mockup). A click on the button, or on the name, copies only the Chinese name; a green tick and
 * "Copied" show for 2 seconds. Without clipboard permission it copies the old way; if that fails too it says "Select and copy it".
 * Admin only, no migration. Needs patch-moderation-cards-full first.
 *   node scripts/patch-copy-zh-name.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-copy-zh-name";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "import NavyProductCard, { navyProductGrid } from \"./NavyProductCard\";      // patch-products-navy\nimport { ProductCard } from \"./ProductCards\";      // patch-moderation-filters: ModerationCard2 in its place\nimport { ModerationCard2, ModerationFilterPanel, ModerationToolbar, ModerationActiveFilters, loadBrowse, saveBrowse, moderationGrid } from \"./ModerationBrowse\";      // patch-moderation-filters      // patch-moderation-cards-full: moderationGrid\nimport { fetchModerationFacets } from \"./auth\";      // patch-moderation-filters      // patch-product-cards      // patch-categories-redesign\nimport SupplierPaymentTermsCard from \"./SupplierPaymentTermsCard\";",
"new": "import NavyProductCard, { navyProductGrid } from \"./NavyProductCard\";      // patch-products-navy\nimport { ProductCard } from \"./ProductCards\";      // patch-moderation-filters: ModerationCard2 in its place\nimport { ModerationCard2, ModerationFilterPanel, ModerationToolbar, ModerationActiveFilters, loadBrowse, saveBrowse, moderationGrid, CopyName } from \"./ModerationBrowse\";      // patch-copy-zh-name: CopyName      // patch-moderation-filters      // patch-moderation-cards-full: moderationGrid\nimport { fetchModerationFacets } from \"./auth\";      // patch-moderation-filters      // patch-product-cards      // patch-categories-redesign\nimport SupplierPaymentTermsCard from \"./SupplierPaymentTermsCard\";"
},
{
"old": "                )}\n                <div style={{ minWidth: 0 }}>\n                  <div style={{ ...body, fontWeight: 800, fontSize: 14, color: C.ink }}>{isReviewing ? \"Review\" : \"Reject\"}: {m.nameZh || m.name}</div>\n                  <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>{m.supplierName} · {m.category} · {m.part} · OEM {m.oemNumber} · submitted {new Date(m.submittedAt).toLocaleDateString()}</div>\n                </div>",
"new": "                )}\n                <div style={{ minWidth: 0 }}>\n                  <div style={{ ...body, fontWeight: 800, fontSize: 14, color: C.ink, display: \"flex\", alignItems: \"center\", gap: 6, flexWrap: \"wrap\" }}>{isReviewing ? \"Review\" : \"Reject\"}: {m.nameZh ? <CopyName text={m.nameZh} /> : m.name}</div>      {/* patch-copy-zh-name */}\n                  <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>{m.supplierName} · {m.category} · {m.part} · OEM {m.oemNumber} · submitted {new Date(m.submittedAt).toLocaleDateString()}</div>\n                </div>"
}
]
},
{
"path": "apps/admin-dashboard/src/CopyName.test.jsx",
"create": "// patch-copy-zh-name: copy the product's Chinese name from the review window's title and the Moderation cards\nimport React from \"react\";\nimport { describe, it, expect, vi, afterEach } from \"vitest\";\nimport { render, screen, fireEvent, waitFor, act, cleanup } from \"@testing-library/react\";\nimport { CopyName, ModerationCard2, copyText } from \"./ModerationBrowse\";\n\nafterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });\nconst clip = () => { const writeText = vi.fn(async () => {}); Object.defineProperty(navigator, \"clipboard\", { value: { writeText }, configurable: true }); return writeText; };\n\ndescribe(\"Admin: copy the Chinese name\", () => {\n  it(\"CRITICAL: the button copies only the name and says Copied, then goes back\", async () => {\n    const writeText = clip();\n    vi.useFakeTimers({ shouldAdvanceTime: true });\n    render(<CopyName text=\" 后杠导流板 \" />);\n    fireEvent.click(screen.getByTestId(\"copy-name\"));\n    await waitFor(() => expect(writeText).toHaveBeenCalledWith(\"后杠导流板\"));\n    expect(await screen.findByRole(\"status\")).toHaveProperty(\"textContent\", \"Copied\");\n    await act(async () => { vi.advanceTimersByTime(2100); });\n    expect(screen.queryByRole(\"status\")).toBeNull();\n  });\n  it(\"a click on the name copies it too\", async () => {\n    const writeText = clip();\n    render(<CopyName text=\"前大灯\" />);\n    fireEvent.click(screen.getByTestId(\"copy-name-text\"));\n    await waitFor(() => expect(writeText).toHaveBeenCalledWith(\"前大灯\"));\n  });\n  it(\"without clipboard permission it copies the old way, and says so if that fails too\", async () => {\n    Object.defineProperty(navigator, \"clipboard\", { value: { writeText: vi.fn(async () => { throw new Error(\"denied\"); }) }, configurable: true });\n    document.execCommand = vi.fn(() => true);\n    expect(await copyText(\"中网\")).toBe(true);\n    expect(document.execCommand).toHaveBeenCalledWith(\"copy\");\n    document.execCommand = vi.fn(() => false);\n    render(<CopyName text=\"中网\" />);\n    fireEvent.click(screen.getByTestId(\"copy-name\"));\n    expect(await screen.findByRole(\"status\")).toHaveProperty(\"textContent\", \"Select and copy it\");\n  });\n  it(\"the card has it beside the Chinese name, and copying does not open the review\", async () => {\n    const writeText = clip();\n    const review = vi.fn();\n    render(<div onClick={review}><ModerationCard2 m={{ id: \"p1\", nameZh: \"后杠导流板\", name: \"Rear spoiler\", images: [], missing: [], submittedAt: new Date().toISOString() }} apiBase=\"\" onReview={review} /></div>);\n    fireEvent.click(screen.getByTestId(\"copy-name\"));\n    await waitFor(() => expect(writeText).toHaveBeenCalledWith(\"后杠导流板\"));\n    expect(review).not.toHaveBeenCalled();\n  });\n  it(\"no Chinese name: no button\", () => {\n    render(<ModerationCard2 m={{ id: \"p2\", nameZh: \"\", name: \"Rear spoiler\", images: [], missing: [], submittedAt: new Date().toISOString() }} apiBase=\"\" />);\n    expect(screen.queryByTestId(\"copy-name\")).toBeNull();\n    expect(screen.getByText(\"Rear spoiler\")).toBeTruthy();\n  });\n});\n"
},
{
"path": "apps/admin-dashboard/src/ModerationBrowse.jsx",
"edits": [
{
"old": "import React, { useEffect, useRef, useState } from \"react\";\nimport { PackageSearch, Check } from \"lucide-react\";\nimport { C, body, disp, mono } from \"./theme\";\nimport { usePhotoPass, withPass } from \"./PhotoMark\";",
"new": "import React, { useEffect, useRef, useState } from \"react\";\nimport { PackageSearch, Check, Copy } from \"lucide-react\";\nimport { C, body, disp, mono } from \"./theme\";\nimport { usePhotoPass, withPass } from \"./PhotoMark\";"
},
{
"old": "// item); the cards of one row share the same rows (CSS subgrid), so they are the same height and line up. The filter panel is narrow\n// (200 px) and folds into a thin strip; the open filters are remembered.\n\nexport const MOD_SORTS = [",
"new": "// item); the cards of one row share the same rows (CSS subgrid), so they are the same height and line up. The filter panel is narrow\n// (200 px) and folds into a thin strip; the open filters are remembered.\n\n/** patch-copy-zh-name: the product's Chinese name, copied by a click on it or on the copy button (a green tick and \"Copied\" for 2 seconds). */\nexport async function copyText(text) {\n  try { await navigator.clipboard.writeText(text); return true; } catch { /* no clipboard permission: the old way */ }\n  try {\n    const ta = document.createElement(\"textarea\");\n    ta.value = text; ta.setAttribute(\"readonly\", \"\"); ta.style.position = \"fixed\"; ta.style.opacity = \"0\";\n    document.body.appendChild(ta); ta.select();\n    const ok = document.execCommand(\"copy\");\n    ta.remove();\n    return ok;\n  } catch { return false; }\n}\nexport function CopyName({ text, size = 26, style }) {\n  const [state, setState] = useState(null);      // null | \"ok\" | \"fail\"\n  const timer = useRef(null);\n  useEffect(() => () => clearTimeout(timer.current), []);\n  if (!text) return null;\n  const go = async (e) => {\n    e.stopPropagation();\n    const ok = await copyText(String(text).trim());\n    setState(ok ? \"ok\" : \"fail\");\n    clearTimeout(timer.current);\n    timer.current = setTimeout(() => setState(null), 2000);\n  };\n  return (\n    <span style={{ display: \"inline-flex\", alignItems: \"center\", gap: 6, minWidth: 0, ...style }}>\n      <span data-testid=\"copy-name-text\" lang=\"zh\" title=\"Click to copy\" onClick={go} style={{ cursor: \"copy\", overflowWrap: \"anywhere\" }}>{text}</span>\n      <button type=\"button\" data-testid=\"copy-name\" aria-label=\"Copy the Chinese name\" title=\"Copy the Chinese name\" onClick={go}\n        style={{ position: \"relative\", flex: \"none\", width: size, height: size, display: \"inline-flex\", alignItems: \"center\", justifyContent: \"center\", padding: 0, borderRadius: 7, cursor: \"pointer\",\n          border: `1px solid ${state === \"ok\" ? C.gaugeInk : C.line}`, background: state === \"ok\" ? C.gaugeBg : \"#fff\", color: state === \"ok\" ? C.gaugeInk : C.muted }}>\n        {state === \"ok\" ? <Check size={Math.round(size * 0.55)} strokeWidth={3} /> : <Copy size={Math.round(size * 0.55)} />}\n        {state && <span role=\"status\" style={{ ...body, position: \"absolute\", top: \"calc(100% + 5px)\", left: \"50%\", transform: \"translateX(-50%)\", zIndex: 5, background: C.ink, color: \"#fff\", fontSize: 11.5, fontWeight: 700, padding: \"3px 8px\", borderRadius: 6, whiteSpace: \"nowrap\", pointerEvents: \"none\" }}>{state === \"ok\" ? \"Copied\" : \"Select and copy it\"}</span>}\n      </button>\n    </span>\n  );\n}\n\nexport const MOD_SORTS = ["
},
{
"old": "      </div>\n      <div style={{ padding: \"0 12px\" }}>\n        <div style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.35, overflowWrap: \"anywhere\" }}>{name}</div>\n        <div data-testid=\"card-en\" style={{ ...body, fontSize: 12.5, fontWeight: 600, marginTop: 3, lineHeight: 1.35, overflowWrap: \"anywhere\", color: m.nameEn ? C.ink : C.redInk, fontStyle: m.nameEn ? \"normal\" : \"italic\" }}>{m.nameEn || \"No English name yet\"}</div>\n      </div>",
"new": "      </div>\n      <div style={{ padding: \"0 12px\" }}>\n        <div style={{ ...disp, fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.35, overflowWrap: \"anywhere\" }}>{m.nameZh ? <CopyName text={m.nameZh} size={22} /> : name}</div>      {/* patch-copy-zh-name */}\n        <div data-testid=\"card-en\" style={{ ...body, fontSize: 12.5, fontWeight: 600, marginTop: 3, lineHeight: 1.35, overflowWrap: \"anywhere\", color: m.nameEn ? C.ink : C.redInk, fontStyle: m.nameEn ? \"normal\" : \"italic\" }}>{m.nameEn || \"No English name yet\"}</div>\n      </div>"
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
