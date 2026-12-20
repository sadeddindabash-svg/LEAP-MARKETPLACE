#!/usr/bin/env node
/* patch-cards-five (website, computer): 5 product cards in a row instead of 4 (home newest, search, landing pages, product sections, the rows
 *   under a part), with a 16 px gap; the lists load full rows: 10 on the home page and under a part, 25 a page on search and landing pages.
 *   The cards themselves are unchanged; a tablet and a phone keep their columns. Needs patch-hero-row. Website only: push and deploy.
 *   node scripts/patch-cards-five.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-cards-five";
const FILES = [
{
"path": "apps/web-storefront/components/LoadMoreGrid.tsx",
"edits": [
{
"old": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 lg:grid-cols-4\"\n      />",
"new": "        seeAllHref=\"/search\"\n        gridClassName=\"grid grid-cols-2 gap-5 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */\n      />"
}
]
},
{
"path": "apps/web-storefront/components/ProductSection.tsx",
"edits": [
{
"old": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 lg:grid-cols-4\">\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}",
"new": "      <h2 id={id} className=\"mb-5 text-2xl font-bold tracking-tight\">{title}</h2>\n      <ul className=\"grid grid-cols-2 gap-5 lg:grid-cols-5 lg:gap-4\">      {/* patch-cards-five: 5 in a row on a computer */}\n        {products.map((p) => <ProductCard key={p.id} product={p} lang={lang} />)}"
}
]
},
{
"path": "apps/web-storefront/components/LandingView.tsx",
"edits": [
{
"old": "\nconst PAGE_SIZE = 24;\n",
"new": "\nconst PAGE_SIZE = 25;      // patch-cards-five: five full rows of 5\n"
},
{
"old": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4\"\n          />",
"new": "            pageSize={PAGE_SIZE}\n            gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */\n          />"
}
]
},
{
"path": "apps/web-storefront/components/LazyProductRow.tsx",
"edits": [
{
"old": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4\";\n",
"new": "const FULL_ROWS_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 max-md:[&>*:last-child:nth-child(odd)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)]:hidden md:[&>*:nth-child(4n+1):nth-last-child(-n+3)~*]:hidden\";\nconst NORMAL_GRID = \"grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-5\";      // patch-cards-five: 5 cards in a row on a computer\n"
}
]
},
{
"path": "apps/web-storefront/app/stage1c-page.test.tsx",
"edits": [
{
"old": "\n  it(\"CRITICAL: the three rows ask for the right lists: the model row and the brand row stop after two more batches of 8; the newest row never stops and hides this part\", async () => {\n    const rows = (await render()).filter((e) => e.type === LazyProductRow).map((e) => e.props);\n    expect(rows[0]).toMatchObject({ id: \"model-h\", title: \"More parts for BYD Seal\", source: { kind: \"sameModel\", productId: \"cur\" }, pageSize: 8, maxExtraPages: 2 });\n    expect(rows[1]).toMatchObject({ id: \"brand-h\", title: \"More BYD parts\", source: { kind: \"sameBrand\", productId: \"cur\" }, pageSize: 8, maxExtraPages: 2 });\n    expect(rows[2]).toMatchObject({ id: \"newest-h\", title: \"Newest products\", source: { kind: \"newest\" }, pageSize: 8, hiddenId: \"cur\" });\n    expect(rows[2].maxExtraPages).toBeUndefined();",
"new": "\n  it(\"CRITICAL: the three rows ask for the right lists: the model row and the brand row stop after two more batches of 10 (patch-cards-five); the newest row never stops and hides this part\", async () => {\n    const rows = (await render()).filter((e) => e.type === LazyProductRow).map((e) => e.props);\n    expect(rows[0]).toMatchObject({ id: \"model-h\", title: \"More parts for BYD Seal\", source: { kind: \"sameModel\", productId: \"cur\" }, pageSize: 10, maxExtraPages: 2 });\n    expect(rows[1]).toMatchObject({ id: \"brand-h\", title: \"More BYD parts\", source: { kind: \"sameBrand\", productId: \"cur\" }, pageSize: 10, maxExtraPages: 2 });\n    expect(rows[2]).toMatchObject({ id: \"newest-h\", title: \"Newest products\", source: { kind: \"newest\" }, pageSize: 10, hiddenId: \"cur\" });\n    expect(rows[2].maxExtraPages).toBeUndefined();"
}
]
},
{
"path": "apps/web-storefront/app/homeLazy.test.tsx",
"edits": [
{
"old": "describe(\"home page: newest parts load as you scroll\", () => {\n  it(\"the grid starts with the first eight, asks for the newest, eight at a time, and has no cap and no see-all link\", async () => {\n    const { default: HomePage } = await import(\"./page\");\n    const view = render(<LangProvider lang=\"en\">{await HomePage()}</LangProvider>);\n    expect(view.getByTestId(\"newest-grid\")).toBeInTheDocument();\n    const props = m.grid.mock.calls[0][0] as { source: unknown; initial: { id: string }[]; total: unknown; pageSize: number; maxExtraPages?: number; seeAllHref?: string };\n    expect(props.source).toEqual({ kind: \"newest\" }); expect(props.initial.map((p) => p.id)).toEqual([\"p0\", \"p1\", \"p2\", \"p3\", \"p4\", \"p5\", \"p6\", \"p7\"]);\n    expect(props.total).toBeNull(); expect(props.pageSize).toBe(8);\n    expect(props.maxExtraPages).toBeUndefined(); expect(props.seeAllHref).toBeUndefined();",
"new": "describe(\"home page: newest parts load as you scroll\", () => {\n  it(\"the grid starts with the first ten (patch-cards-five: two rows of 5), asks for the newest, ten at a time, and has no cap and no see-all link\", async () => {\n    const { default: HomePage } = await import(\"./page\");\n    const view = render(<LangProvider lang=\"en\">{await HomePage()}</LangProvider>);\n    expect(view.getByTestId(\"newest-grid\")).toBeInTheDocument();\n    const props = m.grid.mock.calls[0][0] as { source: unknown; initial: { id: string }[]; total: unknown; pageSize: number; maxExtraPages?: number; seeAllHref?: string };\n    expect(props.source).toEqual({ kind: \"newest\" }); expect(props.initial.map((p) => p.id)).toEqual([\"p0\", \"p1\", \"p2\", \"p3\", \"p4\", \"p5\", \"p6\", \"p7\", \"p8\", \"p9\"]);\n    expect(props.total).toBeNull(); expect(props.pageSize).toBe(10);\n    expect(props.maxExtraPages).toBeUndefined(); expect(props.seeAllHref).toBeUndefined();"
}
]
},
{
"path": "apps/web-storefront/app/page.tsx",
"edits": [
{
"old": "const number = (n: number) => n.toLocaleString(\"en-US\");      // Western digits in both languages, like the rest of the page\nconst NEWEST_PAGE_SIZE = 8;\n// The picture tile of each total: a plain placeholder until a real photo is chosen for it.",
"new": "const number = (n: number) => n.toLocaleString(\"en-US\");      // Western digits in both languages, like the rest of the page\nconst NEWEST_PAGE_SIZE = 10;      // patch-cards-five: two full rows of 5\n// The picture tile of each total: a plain placeholder until a real photo is chosen for it."
},
{
"old": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 lg:grid-cols-4\" />\n        </section>",
"new": "          {/* The first parts are drawn here, on the server (in the page's HTML); the rest load by themselves as the buyer scrolls, eight at a time, until every part has been shown. */}\n          <InfiniteProductGrid id=\"home-newest-grid\" source={{ kind: \"newest\" }} initial={newest} total={null} pageSize={NEWEST_PAGE_SIZE} gridClassName=\"grid grid-cols-2 gap-5 max-md:gap-2 lg:grid-cols-5 lg:gap-4\" />      {/* patch-cards-five: 5 cards in a row on a computer */}\n        </section>"
}
]
},
{
"path": "apps/web-storefront/app/searchLayout.test.tsx",
"edits": [
{
"old": "    const cls = screen.getByTestId(\"results\").className;\n    expect(cls).toContain(\"grid-cols-2\"); expect(cls).toContain(\"md:grid-cols-3\"); expect(cls).toContain(\"lg:grid-cols-4\");\n  });",
"new": "    const cls = screen.getByTestId(\"results\").className;\n    expect(cls).toContain(\"grid-cols-2\"); expect(cls).toContain(\"md:grid-cols-3\"); expect(cls).toContain(\"lg:grid-cols-5\"); /* patch-cards-five */\n  });"
}
]
},
{
"path": "apps/web-storefront/app/search/page.tsx",
"edits": [
{
"old": "\nconst PAGE_SIZE = 24;\n",
"new": "\nconst PAGE_SIZE = 25;      // patch-cards-five: five full rows of 5\n"
},
{
"old": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-4\"\n              />",
"new": "                pageSize={PAGE_SIZE}\n                gridClassName=\"grid grid-cols-2 gap-2 sm:gap-5 md:grid-cols-3 lg:grid-cols-5 lg:gap-4\" /* patch-cards-five: 5 in a row on a computer */\n              />"
}
]
},
{
"path": "apps/web-storefront/app/products/[id]/page.tsx",
"edits": [
{
"old": "      {/* The rows under a part, in the mobile app's order (other suppliers and reviews are in the photo column above). Each one is drawn only when it has something to show. */}\n      {(product.model || (product.fitCarCount ?? 0) > 0) && (\n        <LazyProductRow id=\"model-h\" title={t(lang, \"more_model_parts\", { name: [product.brand, product.model].filter(Boolean).join(\" \") })} source={{ kind: \"sameModel\", productId: product.id }} pageSize={8} maxExtraPages={2} fullRows />\n      )}\n      {product.brand && <LazyProductRow id=\"brand-h\" title={t(lang, \"more_brand_parts\", { brand: product.brand })} source={{ kind: \"sameBrand\", productId: product.id }} pageSize={8} maxExtraPages={2} fullRows />}\n      <LazyProductRow id=\"newest-h\" title={t(lang, \"newest_products\")} source={{ kind: \"newest\" }} pageSize={8} hiddenId={product.id} />\n    </div>",
"new": "      {/* The rows under a part, in the mobile app's order (other suppliers and reviews are in the photo column above). Each one is drawn only when it has something to show. */}\n      {/* patch-cards-five: each row of parts shows 10 (two rows of 5) */}\n      {(product.model || (product.fitCarCount ?? 0) > 0) && (\n        <LazyProductRow id=\"model-h\" title={t(lang, \"more_model_parts\", { name: [product.brand, product.model].filter(Boolean).join(\" \") })} source={{ kind: \"sameModel\", productId: product.id }} pageSize={10} maxExtraPages={2} fullRows />\n      )}\n      {product.brand && <LazyProductRow id=\"brand-h\" title={t(lang, \"more_brand_parts\", { brand: product.brand })} source={{ kind: \"sameBrand\", productId: product.id }} pageSize={10} maxExtraPages={2} fullRows />}\n      <LazyProductRow id=\"newest-h\" title={t(lang, \"newest_products\")} source={{ kind: \"newest\" }} pageSize={10} hiddenId={product.id} />\n    </div>"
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
