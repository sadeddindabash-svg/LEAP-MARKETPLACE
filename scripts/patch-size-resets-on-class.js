#!/usr/bin/env node
/* patch-size-resets-on-class (admin): on the product page, choosing another Category or Part Class takes off the product's own weight and
 *   size, so the new part class's numbers are used (they stayed before, because a product's own size always wins). A note says so, with
 *   "Undo" to put the typed numbers back (when the change only fixes the classification). Nothing is saved until Save.
 *   Needs patch-admin-name-zh first.   node scripts/patch-size-resets-on-class.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-size-resets-on-class";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "\n  const handleCategoryChange = async (newCategory) => {\n    setCategory(newCategory);\n    setPart(\"\");\n    setParts(newCategory ? await fetchPartsForCategory(newCategory) : []);\n  };\n",
"new": "\n  // patch-size-resets-on-class: a new category or part class empties this product's own weight and size, so the new part class's numbers\n  // are used; \"Undo\" puts the typed numbers back (for a change that only fixes the classification). Nothing is saved until Save.\n  const [sizeUndo, setSizeUndo] = useState(null);\n  const resetOwnSize = () => {\n    if ([weightKg, lengthCm, widthCm, heightCm].some((v) => v !== \"\" && v !== null && v !== undefined)) {\n      setSizeUndo((u) => u || { weightKg, lengthCm, widthCm, heightCm });\n      setWeightKg(\"\"); setLengthCm(\"\"); setWidthCm(\"\"); setHeightCm(\"\");\n    }\n  };\n  const handleCategoryChange = async (newCategory) => {\n    setCategory(newCategory);\n    setPart(\"\");\n    resetOwnSize();\n    setParts(newCategory ? await fetchPartsForCategory(newCategory) : []);\n  };\n  const handlePartChange = (newPart) => { setPart(newPart); if (newPart !== part) resetOwnSize(); };\n"
},
{
"old": "              </select>)}\n              {field(\"Part Class.\", <select style={inputStyle} value={part} onChange={(e) => setPart(e.target.value)} disabled={!category}>\n                <option value=\"\">Select…</option>",
"new": "              </select>)}\n              {field(\"Part Class.\", <select style={inputStyle} value={part} onChange={(e) => handlePartChange(e.target.value)} disabled={!category}>\n                <option value=\"\">Select…</option>"
},
{
"old": "              feeSource === \"product\" ? C.gaugeBg : feeSource === \"part\" ? C.amberBg : C.redBg))}\n            {field(\"Actual weight\", (",
"new": "              feeSource === \"product\" ? C.gaugeBg : feeSource === \"part\" ? C.amberBg : C.redBg))}\n            {sizeUndo && ![weightKg, lengthCm, widthCm, heightCm].some((v) => v !== \"\") && (\n              <div data-testid=\"size-reset-note\" role=\"status\" style={{ ...body, fontSize: 12, color: C.ink, background: C.amberBg, border: `1px solid ${C.amber}`, borderRadius: 9, padding: \"8px 11px\", marginBottom: 10, lineHeight: 1.45 }}>\n                The size now follows the new part class. Your numbers ({sizeUndo.weightKg || \"—\"} kg, {sizeUndo.lengthCm || \"—\"} × {sizeUndo.widthCm || \"—\"} × {sizeUndo.heightCm || \"—\"} cm) were taken off.{\" \"}\n                <button type=\"button\" onClick={() => { setWeightKg(sizeUndo.weightKg); setLengthCm(sizeUndo.lengthCm); setWidthCm(sizeUndo.widthCm); setHeightCm(sizeUndo.heightCm); setSizeUndo(null); }}\n                  style={{ ...body, fontSize: 12, fontWeight: 800, color: C.torque, background: \"none\", border: \"none\", padding: 0, cursor: \"pointer\", textDecoration: \"underline\" }}>Undo</button>\n              </div>\n            )}\n            {field(\"Actual weight\", ("
}
]
},
{
"path": "apps/admin-dashboard/src/SizeResetsOnClass.test.jsx",
"create": "// patch-size-resets-on-class: a new category or part class takes off this product's own size (Undo puts it back)\nimport React from \"react\";\nimport { describe, it, expect, vi } from \"vitest\";\nimport { render, screen, fireEvent, waitFor } from \"@testing-library/react\";\n\nvi.mock(\"./auth\", async (orig) => {\n  const real = await orig();\n  return {\n    ...real,\n    fetchAdminProductDetail: vi.fn(async () => ({ id: \"p1\", name: \"Side lamp\", nameAr: \"\", description: \"\", descriptionAr: \"\", category: \"c_lights\", part: \"Side Marker Lamp\",\n      price: 50, currencyCode: \"CNY\", stockQuantity: 1, lowStockThreshold: 5, weightKg: 3, lengthCm: 50, widthCm: 50, heightCm: 20,\n      effectiveShipping: { source: \"product\", weightKg: 3, lengthCm: 50, widthCm: 50, heightCm: 20 }, images: [], videoUrl: null, fitment: [], status: \"active\", volumetricDivisor: 5000 })),\n    fetchCategories: vi.fn(async () => [{ id: \"c_lights\", nameEn: \"Lights\" }, { id: \"c_body\", nameEn: \"Body\" }]),\n    fetchPartsForCategory: vi.fn(async (c) => (c === \"c_lights\"\n      ? [{ id: 1, nameEn: \"Side Marker Lamp\", weightKg: 2, lengthCm: 90, widthCm: 30, heightCm: 15 }, { id: 2, nameEn: \"Fog Lamp\", weightKg: 1, lengthCm: 20, widthCm: 20, heightCm: 10 }]\n      : [{ id: 3, nameEn: \"Bumper Cover\", weightKg: 6.5, lengthCm: 170, widthCm: 50, heightCm: 45 }, { id: 4, nameEn: \"No Size Part\", weightKg: null, lengthCm: null, widthCm: null, heightCm: null }])),\n    fetchVehicleBrands: vi.fn(async () => []), fetchBrands: vi.fn(async () => []),\n    fetchMediaRequirements: vi.fn(async () => ({ minPhotos: 1, videoRequired: false, maxSeconds: 8 })),\n  };\n});\nimport { ProductEditPage } from \"./App\";\n\nconst val = (l) => screen.getByLabelText(l).value;\nconst partSel = () => screen.getAllByRole(\"combobox\").find((s) => [...s.options].some((o) => o.value === \"Side Marker Lamp\" || o.value === \"Bumper Cover\"));\n\ndescribe(\"Product page: a new part class takes off the product's own size\", () => {\n  it(\"another part class: the own size is emptied, the new class's size is used; Undo puts the numbers back\", async () => {\n    render(<ProductEditPage productId=\"p1\" onBack={() => {}} onSessionExpired={() => {}} />);\n    await waitFor(() => expect(val(\"Weight (kg)\")).toBe(\"3\"));\n    expect(screen.getByText(\"This product's size\")).toBeTruthy();\n    fireEvent.change(partSel(), { target: { value: \"Fog Lamp\" } });\n    await waitFor(() => expect(val(\"Weight (kg)\")).toBe(\"\"));\n    expect(val(\"Length (cm)\")).toBe(\"\");\n    expect(screen.getByText(\"Using the part's size\")).toBeTruthy();\n    expect(screen.getByLabelText(\"Weight (kg)\").getAttribute(\"placeholder\")).toBe(\"1\");\n    expect(screen.getByTestId(\"size-reset-note\").textContent).toContain(\"3 kg, 50 × 50 × 20 cm\");\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Undo\" }));\n    expect(val(\"Weight (kg)\")).toBe(\"3\");\n    expect(val(\"Height (cm)\")).toBe(\"20\");\n    expect(screen.queryByTestId(\"size-reset-note\")).toBeNull();\n    expect(screen.getByText(\"This product's size\")).toBeTruthy();\n  });\n  it(\"another category: the own size is emptied too\", async () => {\n    render(<ProductEditPage productId=\"p1\" onBack={() => {}} onSessionExpired={() => {}} />);\n    await waitFor(() => expect(val(\"Weight (kg)\")).toBe(\"3\"));\n    const catSel = screen.getAllByRole(\"combobox\").find((s) => [...s.options].some((o) => o.value === \"c_body\"));\n    fireEvent.change(catSel, { target: { value: \"c_body\" } });\n    await waitFor(() => expect(val(\"Weight (kg)\")).toBe(\"\"));\n    fireEvent.change(partSel(), { target: { value: \"Bumper Cover\" } });\n    await waitFor(() => expect(screen.getByLabelText(\"Weight (kg)\").getAttribute(\"placeholder\")).toBe(\"6.5\"));\n    expect(screen.getByText(\"Using the part's size\")).toBeTruthy();\n  });\n});\n"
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
