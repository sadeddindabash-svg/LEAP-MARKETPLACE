#!/usr/bin/env node
/* patch-grid-stop: the website's product lists (home, search, a category, a car, the rows under a product) no longer shake at the bottom.
 *   A list with a total only stopped once it had received that many products. When the shop's list had become shorter than its first count
 *   (a product sold out or hidden meanwhile), every next page came back empty and it asked again and again: "Loading more parts…" appeared and
 *   disappeared for ever and the footer jumped up and down. Now a page that comes back short, or brings nothing new, ends the list.
 *   node scripts/patch-grid-stop.js            dry run
 *   node scripts/patch-grid-stop.js --write    applies it
 */
const DONE = 'Then build the website, push and deploy.';
const M = "patch-grid-stop";
const FILES = [
{
"path": "apps/web-storefront/components/InfiniteProductGrid.test.tsx",
"edits": [
{
"old": "    expect(loadGrid(`g:${window.location.pathname}${window.location.search}`)).toBeNull();\n  });\n});\n",
"new": "    expect(loadGrid(`g:${window.location.pathname}${window.location.search}`)).toBeNull();\n  });\n\n  // patch-grid-stop\n  it(\"CRITICAL: stops when the shop's list is shorter than its first count: an empty page ends it, no endless 'Loading more parts…'\", async () => {\n    const view = installFakeObserver();\n    answers = [{ items: [], total: 100 }];\n    show();      // total 100, but the shop has only the 24 already shown now\n    await act(async () => { view.reveal(); });\n    expect(requests).toHaveLength(1);\n    await waitFor(() => expect(screen.queryByText(\"Loading more parts…\")).toBeNull());\n    await act(async () => { view.reveal(); fireEvent.scroll(window); await new Promise((r) => setTimeout(r, 60)); });\n    expect(requests).toHaveLength(1);      // nothing more is asked for\n  });\n  it(\"stops when a full page brings only products already shown\", async () => {\n    const view = installFakeObserver();\n    answers = [{ items: page(1, 24), total: 100 }];\n    show();\n    await act(async () => { view.reveal(); });\n    await waitFor(() => expect(screen.queryByText(\"Loading more parts…\")).toBeNull());\n    await act(async () => { view.reveal(); fireEvent.scroll(window); await new Promise((r) => setTimeout(r, 60)); });\n    expect(requests).toHaveLength(1);\n    expect(count()).toBe(24);\n  });\n  it(\"still goes on while pages bring new products\", async () => {\n    const view = installFakeObserver();\n    answers = [{ items: page(25, 24), total: 100 }, { items: page(49, 24), total: 100 }];\n    show();\n    await act(async () => { view.reveal(); });\n    await waitFor(() => expect(count()).toBe(48));\n    await act(async () => { view.reveal(); });\n    await waitFor(() => expect(count()).toBe(72));\n    expect(requests).toHaveLength(2);\n  });\n});\n"
}
]
},
{
"path": "apps/web-storefront/components/InfiniteProductGrid.tsx",
"edits": [
{
"old": "  const [announcement, setAnnouncement] = useState(\"\");\n\n  const done = total !== null ? received >= total : lastPageSize < pageSize;\n  const extraLoaded = nextPage - startPage - 1;",
"new": "  const [announcement, setAnnouncement] = useState(\"\");\n  // patch-grid-stop: the list has also ended when a page comes back short or brings no product that is not already shown. Before, a list with a\n  // total (search, a category, a car) only stopped when it had received that many: when the shop's list had become shorter than its first count\n  // (a product sold out or hidden meanwhile, a hidden product), every next page came back empty and it asked again and again, the\n  // \"Loading more parts…\" line appearing and disappearing for ever and the page jumping up and down at the bottom.\n  const [ended, setEnded] = useState(false);\n\n  const done = ended || (total !== null ? received >= total : lastPageSize < pageSize);\n  const extraLoaded = nextPage - startPage - 1;"
},
{
"old": "      const body = (await res.json()) as { items: ProductSummary[] };\n      setItems((cur) => [...cur, ...body.items.filter((p) => p.id !== hiddenId && !cur.some((c) => c.id === p.id))]);",
"new": "      const body = (await res.json()) as { items: ProductSummary[] };\n      const got = Array.isArray(body.items) ? body.items : [];\n      const shown = latest.current.items;\n      const fresh = got.filter((p) => !shown.some((c) => c.id === p.id));\n      if (got.length < pageSize || fresh.length === 0) setEnded(true);      // patch-grid-stop\n      body.items = got;\n      setItems((cur) => [...cur, ...body.items.filter((p) => p.id !== hiddenId && !cur.some((c) => c.id === p.id))]);"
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
