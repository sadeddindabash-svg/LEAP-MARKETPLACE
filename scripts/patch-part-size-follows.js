#!/usr/bin/env node
/* patch-part-size-follows (admin): on a product's page, the part's weight and package size (and so the size weight and the fee weight) follow
 *   the category and part CHOSEN, at once, instead of staying on the part the page was opened with. The four boxes still belong to THIS
 *   product only (empty = use the chosen part's numbers); a part's own numbers are changed on the Categories page. Buyers' prices are worked out
 *   by the server from the saved part, so they follow on Save.   Needs patch-moderation-photo-menu first.
 *   node scripts/patch-part-size-follows.js --write
 */
const DONE = 'Then commit, push and deploy (no migration).';
const M = "patch-part-size-follows";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "\nfunction ProductEditPage({ productId, onBack, onSessionExpired }) {\n  const [product, setProduct] = useState(null);",
"new": "\nexport function ProductEditPage({ productId, onBack, onSessionExpired }) {      // patch-part-size-follows: exported for its test\n  const [product, setProduct] = useState(null);"
},
{
"old": "  const volWeight = volumeL !== null ? (volumeL * 1000) / 5000 : null;\n  const eff = product.effectiveShipping || {};\n  const usesPartSize = eff.source && eff.source !== \"product\";",
"new": "  const volWeight = volumeL !== null ? (volumeL * 1000) / 5000 : null;\n  // patch-part-size-follows: the part's weight and size follow the category and part CHOSEN on the page (before and after saving), not the ones\n  // the page was opened with: the part's numbers come from the parts list of the chosen category. The shipping fee buyers pay is worked out the\n  // same way by the server (from the saved part), so after Save the prices follow too.\n  const savedEff = product.effectiveShipping || {};\n  const samePart = (a, b) => String(a || \"\").trim().toLowerCase() === String(b || \"\").trim().toLowerCase();\n  const chosenPart = part ? parts.find((x) => samePart(x.nameEn, part)) : null;\n  const chosenNums = chosenPart ? [chosenPart.weightKg, chosenPart.lengthCm, chosenPart.widthCm, chosenPart.heightCm] : null;\n  const eff = chosenNums && chosenNums.every((v) => v !== null && v !== undefined && v !== \"\")\n    ? { source: \"part\", weightKg: Number(chosenNums[0]), lengthCm: Number(chosenNums[1]), widthCm: Number(chosenNums[2]), heightCm: Number(chosenNums[3]) }\n    : category === product.category && samePart(part, product.part) && !(chosenPart && savedEff.source === \"part\") ? savedEff : { source: null };\n  const usesPartSize = eff.source && eff.source !== \"product\";"
}
]
},
{
"path": "apps/admin-dashboard/src/PartSizeFollows.test.jsx",
"create": "// patch-part-size-follows: on the product page the part's weight and size follow the part chosen\nimport React from \"react\";\nimport { describe, it, expect, vi } from \"vitest\";\nimport { render, screen, fireEvent, waitFor } from \"@testing-library/react\";\n\nvi.mock(\"./auth\", async (orig) => {\n  const real = await orig();\n  return {\n    ...real,\n    fetchAdminProductDetail: vi.fn(async () => ({ id: \"p1\", name: \"Side lamp\", nameAr: \"\", description: \"\", descriptionAr: \"\", category: \"c_lights\", part: \"Side Marker Lamp\",\n      price: 50, currencyCode: \"CNY\", stockQuantity: 1, lowStockThreshold: 5, weightKg: null, lengthCm: null, widthCm: null, heightCm: null,\n      effectiveShipping: { source: \"part\", weightKg: 2, lengthCm: 90, widthCm: 30, heightCm: 15 }, images: [], videoUrl: null, fitment: [], status: \"active\", volumetricDivisor: 5000 })),\n    fetchCategories: vi.fn(async () => [{ id: \"c_lights\", nameEn: \"Lights\" }, { id: \"c_body\", nameEn: \"Body\" }]),\n    fetchPartsForCategory: vi.fn(async (c) => (c === \"c_lights\"\n      ? [{ id: 1, nameEn: \"Side Marker Lamp\", weightKg: 2, lengthCm: 90, widthCm: 30, heightCm: 15 }, { id: 2, nameEn: \"Fog Lamp\", weightKg: 1, lengthCm: 20, widthCm: 20, heightCm: 10 }]\n      : [{ id: 3, nameEn: \"Bumper Cover\", weightKg: 6.5, lengthCm: 170, widthCm: 50, heightCm: 45 }, { id: 4, nameEn: \"No Size Part\", weightKg: null, lengthCm: null, widthCm: null, heightCm: null }])),\n    fetchVehicleBrands: vi.fn(async () => []), fetchBrands: vi.fn(async () => []),\n    fetchMediaRequirements: vi.fn(async () => ({ minPhotos: 1, videoRequired: false, maxSeconds: 8 })),\n  };\n});\nimport { ProductEditPage } from \"./App\";\n\nconst weight = () => screen.getByLabelText(\"Weight (kg)\").getAttribute(\"placeholder\");\nconst len = () => screen.getByLabelText(\"Length (cm)\").getAttribute(\"placeholder\");\n\ndescribe(\"Product page: the part's size follows the part chosen\", () => {\n  it(\"another part, then another category: the weight, size and fee weight follow\", async () => {\n    render(<ProductEditPage productId=\"p1\" onBack={() => {}} onSessionExpired={() => {}} />);\n    await waitFor(() => expect(weight()).toBe(\"2\"));\n    expect(len()).toBe(\"90\");\n    const partSel = () => screen.getAllByRole(\"combobox\").find((s) => [...s.options].some((o) => o.value === \"Side Marker Lamp\" || o.value === \"Bumper Cover\"));\n    fireEvent.change(partSel(), { target: { value: \"Fog Lamp\" } });\n    await waitFor(() => expect(weight()).toBe(\"1\"));\n    expect(len()).toBe(\"20\");\n    const catSel = screen.getAllByRole(\"combobox\").find((s) => [...s.options].some((o) => o.value === \"c_body\"));\n    fireEvent.change(catSel, { target: { value: \"c_body\" } });\n    await waitFor(() => expect(partSel()).toBeTruthy());\n    expect(screen.getByText(\"Size missing\")).toBeTruthy();      // no part chosen yet\n    fireEvent.change(partSel(), { target: { value: \"Bumper Cover\" } });\n    await waitFor(() => expect(weight()).toBe(\"6.5\"));\n    expect(len()).toBe(\"170\");\n    expect(screen.getByText(\"Using the part's size\")).toBeTruthy();\n    expect(document.body.textContent).toContain(\"76.50 kg\");      // 170 x 50 x 45 / 5000\n    fireEvent.change(partSel(), { target: { value: \"No Size Part\" } });\n    await waitFor(() => expect(screen.getByText(\"Size missing\")).toBeTruthy());\n  });\n});\n"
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
