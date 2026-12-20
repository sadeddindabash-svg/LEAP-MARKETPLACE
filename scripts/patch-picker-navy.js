#!/usr/bin/env node
/* patch-picker-navy: the storefront home page's "Find parts for your car" box on a PHONE: navy (like the product cards) with a gold car icon
 *   and a white title, white boxes with a gold ring when tapped, the model box once a brand is chosen, and a button that says "Choose your car"
 *   (dashed) until a model is chosen, then gold "Show parts ->". English and Arabic. A computer keeps the white box. Storefront only: push and deploy.
 *   node scripts/patch-picker-navy.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-picker-navy";
const FILES = [
{
"path": "apps/web-storefront/components/HeroPicker.test.tsx",
"create": "// patch-picker-navy: the home page's \"Find parts for your car\" box: navy on a phone, \"Choose your car\" until a model is chosen, then \"Show parts →\"\nimport React from \"react\";\nimport { describe, it, expect, vi } from \"vitest\";\nimport { render, screen, fireEvent } from \"@testing-library/react\";\nimport { LangProvider } from \"@/components/LangProvider\";\n\nconst push = vi.fn();\nvi.mock(\"@/components/useLocRouter\", () => ({ useLocRouter: () => ({ push }) }));\nvi.mock(\"@/components/ModelPicker\", () => ({\n  default: ({ onChange }: { onChange: (c: unknown) => void }) => <button type=\"button\" onClick={() => onChange({ brandId: \"b1\", modelId: \"m1\" })}>pick</button>,\n  modelSearchHref: (c: { brandId: string; modelId: string }) => `/search?brandId=${c.brandId}&modelId=${c.modelId}`,\n}));\nimport HeroPicker from \"./HeroPicker\";\n\nconst show = (lang: \"en\" | \"ar\" = \"en\") => render(<LangProvider lang={lang}><HeroPicker /></LangProvider>);\ndescribe(\"the home page's car finder\", () => {\n  it(\"is navy on a phone and white on a computer, with a gold car icon by the title on a phone\", () => {\n    show(); const box = screen.getByTestId(\"hero-picker\");\n    for (const c of [\"bg-white\", \"max-md:from-[#0B3146]\", \"max-md:to-[#07202F]\", \"max-md:[&_label]:sr-only\", \"max-md:[&_select:focus]:border-signal\"]) expect(box.className.split(\" \"), c).toContain(c);\n    expect(box.querySelector(\"h2 svg\")!.getAttribute(\"class\")).toContain(\"md:hidden\");\n  });\n  it(\"says Choose your car (dashed, on a phone) until a model is chosen, then Show parts → and opens the search\", () => {\n    show(); const button = screen.getAllByRole(\"button\").find((b) => b.getAttribute(\"type\") === \"submit\")!;\n    expect(button).toBeDisabled(); expect(button.textContent).toContain(\"Choose your car\"); expect(button.className).toContain(\"max-md:disabled:border-dashed\");\n    fireEvent.click(screen.getByText(\"pick\")); expect(button).not.toBeDisabled(); expect(button.textContent).toContain(\"Show parts →\"); expect(button.textContent).not.toContain(\"Choose your car\");\n    fireEvent.submit(button.closest(\"form\")!); expect(push).toHaveBeenCalledWith(\"/search?brandId=b1&modelId=m1\");\n  });\n  it(\"in Arabic: اختر سيارتك, then the arrow turns to point left\", () => {\n    show(\"ar\"); const button = screen.getAllByRole(\"button\").find((b) => b.getAttribute(\"type\") === \"submit\")!; expect(button.textContent).toContain(\"اختر سيارتك\");\n    fireEvent.click(screen.getByText(\"pick\")); expect(button.querySelector(\"span.rtl\\\\:rotate-180\")).not.toBeNull();\n  });\n});\n"
},
{
"path": "apps/web-storefront/components/HeroPicker.tsx",
"edits": [
{
"old": "\n/** The home page's vehicle picker: brand and model (no year: patch-search-no-year), then \"Show parts\" opens the search page filtered to that model. */\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 max-md:p-3 max-md:[&_label]:sr-only\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold max-md:mb-2 max-md:text-base\">{t(\"picker_title\")}</h2>\n      <form",
"new": "\n/**\n * The home page's vehicle picker: brand and model (no year: patch-search-no-year), then \"Show parts\" opens the search page filtered to that model.\n * patch-picker-navy: on a phone the box is NAVY (like the product cards) with a gold car icon and a white title, white boxes that get a gold ring\n * when tapped, the model box once a brand is chosen (ModelPicker progressive), and a button that says \"Choose your car\" (dashed) until a model is\n * chosen, then turns gold: \"Show parts →\". A computer keeps the white box.\n */\nexport default function HeroPicker() {\n  const t = useT();\n  const router = useLocRouter();\n  const [choice, setChoice] = useState<ModelChoice | null>(null);\n  return (\n    <div data-testid=\"hero-picker\" className=\"rounded-[14px] border border-line border-t-[6px] border-t-signal bg-white p-6 max-md:rounded-2xl max-md:border-0 max-md:bg-gradient-to-br max-md:from-[#0B3146] max-md:to-[#07202F] max-md:p-3.5 max-md:shadow-[0_14px_26px_-16px_rgba(7,32,47,0.8)] max-md:[&_label]:sr-only max-md:[&_select]:min-h-[46px] max-md:[&_select]:rounded-xl max-md:[&_select]:border-white/15 max-md:[&_select]:font-semibold max-md:[&_select:focus]:border-signal max-md:[&_select:focus]:outline-none max-md:[&_select:focus]:ring-[3px] max-md:[&_select:focus]:ring-signal/30\">          {/* a phone: no \"Brand\", \"Model\"... titles over the boxes (each box says \"Choose a brand\"...); screen readers still have them */}\n      <h2 className=\"mb-4 text-xl font-bold max-md:mb-2.5 max-md:flex max-md:items-center max-md:gap-2 max-md:text-base max-md:text-white\">\n        <svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"flex-none text-signal md:hidden\"><path d=\"M5 17h14M3 13l2-5a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 8l2 5v4H3z\" /><circle cx=\"7\" cy=\"17\" r=\"2\" /><circle cx=\"17\" cy=\"17\" r=\"2\" /></svg>\n        {t(\"picker_title\")}\n      </h2>\n      <form"
},
{
"old": "        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full max-md:mt-2.5 max-md:min-h-11 rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50\">\n          {t(\"home_picker_cta\")}\n        </button>",
"new": "        <ModelPicker idPrefix=\"hp\" onChange={setChoice} progressive />\n        <button type=\"submit\" disabled={!choice} className=\"mt-4 min-h-13 w-full max-md:mt-2.5 max-md:min-h-[46px] rounded-[10px] bg-signal text-base font-bold text-on-signal hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-50 max-md:rounded-xl max-md:font-extrabold max-md:disabled:border-[1.5px] max-md:disabled:border-dashed max-md:disabled:border-white/20 max-md:disabled:bg-white/[0.08] max-md:disabled:text-[#7f97a8] max-md:disabled:opacity-100\">\n          <span className=\"max-md:hidden\">{t(\"home_picker_cta\")}</span>\n          <span className=\"md:hidden\">{choice ? <>{t(\"home_picker_cta\")} <span aria-hidden=\"true\" className=\"inline-block rtl:rotate-180\">→</span></> : t(\"picker_choose_car\")}</span>\n        </button>"
}
]
},
{
"path": "apps/web-storefront/lib/i18n.ts",
"edits": [
{
"old": "  home_picker_cta: \"Show parts\",\n  stat_parts: \"parts\",",
"new": "  home_picker_cta: \"Show parts\",\n  picker_choose_car: \"Choose your car\",      // patch-picker-navy: the phone's finder button before a model is chosen\n  stat_parts: \"parts\","
},
{
"old": "  home_picker_cta: \"أعرض القطع\",\n  stat_parts: \"قطعة\",",
"new": "  home_picker_cta: \"أعرض القطع\",\n  picker_choose_car: \"اختر سيارتك\",      // patch-picker-navy\n  stat_parts: \"قطعة\","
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
