#!/usr/bin/env node
/* patch-moderation-search: Admin > Moderation gets a search box (design confirmed with the person via mockup).
 *   - searches every waiting product on the server (not only the first 100): part number (dashes, spaces, dots and slashes do not matter),
 *     English, Arabic and Chinese names, car (brand and model) and supplier; each card says where it was found ("Found in: Part no.")
 *   - the filters keep working inside the results; the search stays while reviewing; "/" jumps to the box, Esc clears it
 *   API: GET /catalog/moderation-queue?q=  (X-Total-Count = how many match)
 *   Needs patch-side-twin first.
 *   node scripts/patch-moderation-search.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-moderation-search";
const FILES = [
{
"path": "services/api/src/modules/catalog/routes.js",
"edits": [
{
"old": "// — see PATCH .../moderate below.\nrouter.get('/moderation-queue', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {\n  try {\n    const { rows } = await db.query(`",
"new": "// — see PATCH .../moderate below.\n// patch-moderation-search: the search of Moderation (GET /moderation-queue?q=)\nconst likeEsc = (t) => t.replace(/[\\\\%_]/g, (c) => `\\\\${c}`);\nconst normPartNo = (t) => String(t || '').toLowerCase().replace(/[\\s\\-_./]/g, '');\nfunction modSearchOf(raw) {\n  const q = typeof raw === 'string' ? raw.trim().slice(0, 100) : '';\n  if (!q) return null;\n  const n = normPartNo(q);\n  return { q, n, params: [`%${likeEsc(q)}%`, n ? `%${likeEsc(n)}%` : null] };\n}\nconst MOD_SEARCH_SQL = `AND (p.name ILIKE $1 OR p.name_ar ILIKE $1 OR p.name_zh ILIKE $1 OR s.name ILIKE $1\n  OR ($2::text IS NOT NULL AND regexp_replace(lower(COALESCE(p.oem_number, '')), '[\\\\s\\\\-_./]', '', 'g') LIKE $2)\n  OR EXISTS (SELECT 1 FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id JOIN vehicle_models vm ON vm.id = g.model_id\n             JOIN vehicle_brands vb ON vb.id = vm.brand_id\n             WHERE fe.product_id = p.id AND (vb.name || ' ' || vm.name ILIKE $1 OR vm.name ILIKE $1 OR vm.name_ar ILIKE $1 OR vm.name_zh ILIKE $1 OR vb.name_ar ILIKE $1 OR vb.name_zh ILIKE $1)))`;\nasync function carsOf(ids) {\n  const { rows } = await db.query(\n    `SELECT DISTINCT fe.product_id, vb.name || ' ' || vm.name AS car, vm.name_ar, vm.name_zh, vb.name_ar AS brand_ar, vb.name_zh AS brand_zh\n       FROM product_fitment_entries fe JOIN vehicle_generations g ON g.id = fe.generation_id JOIN vehicle_models vm ON vm.id = g.model_id\n       JOIN vehicle_brands vb ON vb.id = vm.brand_id WHERE fe.product_id = ANY($1)`, [ids]);\n  const m = new Map();\n  rows.forEach((r) => { if (!m.has(r.product_id)) m.set(r.product_id, []); m.get(r.product_id).push(...[r.car, r.name_ar, r.name_zh, r.brand_ar, r.brand_zh].filter(Boolean)); });\n  return m;\n}\nfunction matchedIn(r, s, cars) {\n  const has = (v) => typeof v === 'string' && v.toLowerCase().includes(s.q.toLowerCase());\n  if (s.n && normPartNo(r.oem_number).includes(s.n)) return 'Part no.';\n  if (has(r.name_zh)) return 'Chinese name';\n  if (has(r.name)) return 'English name';\n  if (has(r.name_ar)) return 'Arabic name';\n  if (cars.some(has)) return 'Car';\n  if (has(r.supplier_name)) return 'Supplier';\n  return null;\n}\nrouter.get('/moderation-queue', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {\n  try {\n    // patch-moderation-search: ?q= searches every waiting product (not only the first 100): the part number (dashes, spaces, dots and\n    // slashes do not matter), the English, Arabic and Chinese names, the supplier, and the car (brand and model). Each result says where it matched.\n    const search = modSearchOf(req.query && req.query.q);\n    const { rows } = await db.query(`"
},
{
"old": "      WHERE (p.status = 'translating' OR (p.status = 'active' AND p.spot_check_due)) AND p.deleted_at IS NULL      -- patch-products-go-live: + spot checks\n      ORDER BY p.spot_check_due DESC, p.created_at ASC\n      LIMIT 100      -- patch-products-go-live: 100 at a time (bulk approve takes 100); the count is in X-Total-Count\n    `);\n    const { rows: [waitingCount] } = await db.query(\"SELECT COUNT(*)::int AS n FROM products WHERE (status = 'translating' OR (status = 'active' AND spot_check_due)) AND deleted_at IS NULL\");\n    res.set('X-Total-Count', String(waitingCount.n));",
"new": "      WHERE (p.status = 'translating' OR (p.status = 'active' AND p.spot_check_due)) AND p.deleted_at IS NULL      -- patch-products-go-live: + spot checks\n        ${search ? MOD_SEARCH_SQL : ''}\n      ORDER BY p.spot_check_due DESC, p.created_at ASC\n      LIMIT 100      -- patch-products-go-live: 100 at a time (bulk approve takes 100); the count is in X-Total-Count\n    `, search ? search.params : []);\n    const { rows: [waitingCount] } = await db.query(`SELECT COUNT(*)::int AS n FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE (p.status = 'translating' OR (p.status = 'active' AND p.spot_check_due)) AND p.deleted_at IS NULL ${search ? MOD_SEARCH_SQL : ''}`, search ? search.params : []);\n    const cars = search && rows.length ? await carsOf(rows.map((r) => r.id)) : new Map();      // patch-moderation-search\n    res.set('X-Total-Count', String(waitingCount.n));"
},
{
"old": "        supplierAnswered: r.supplier_answered_at ? { at: r.supplier_answered_at, askedFor: r.asked_for || [] } : null,\n      };",
"new": "        supplierAnswered: r.supplier_answered_at ? { at: r.supplier_answered_at, askedFor: r.asked_for || [] } : null,\n        matchedIn: search ? matchedIn(r, search, cars.get(r.id) || []) : null,      // patch-moderation-search\n      };"
}
]
},
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "import { usePhotoPass, withPass } from \"./PhotoMark\";      // patch-moderation-classify: photos without the Leap mark in Moderation\nimport { ModerationFilters, moderationFilter, ModerationTags, MissingBox, AskDialog, AskedList, ChangesList, ReviewClassify, SideTwinBox } from \"./ModerationExtras\";      // patch-side-twin: SideTwinBox      // patch-moderation-classify: ReviewClassify      // patch-moderation-everything\nimport { PartVisibility, NoPartNotice, HiddenProductsBox, fetchCategoryVisibility } from \"./CategoryVisibility\";      // patch-category-visibility",
"new": "import { usePhotoPass, withPass } from \"./PhotoMark\";      // patch-moderation-classify: photos without the Leap mark in Moderation\nimport { ModerationFilters, moderationFilter, ModerationTags, MissingBox, AskDialog, AskedList, ChangesList, ReviewClassify, SideTwinBox, ModerationSearch } from \"./ModerationExtras\";      // patch-moderation-search: ModerationSearch      // patch-side-twin: SideTwinBox      // patch-moderation-classify: ReviewClassify      // patch-moderation-everything\nimport { PartVisibility, NoPartNotice, HiddenProductsBox, fetchCategoryVisibility } from \"./CategoryVisibility\";      // patch-category-visibility"
},
{
"old": "  const [modFilter, setModFilter] = useState(\"all\");      // patch-moderation-everything: all | complete | missing | answered\n  const [asking, setAsking] = useState(null);      // patch-moderation-everything: the product the \"Ask the supplier\" window is for",
"new": "  const [modFilter, setModFilter] = useState(\"all\");      // patch-moderation-everything: all | complete | missing | answered\n  // patch-moderation-search: what is typed, and the search sent to the server (300 ms after typing stops); the list, the auto refresh and the\n  // reloads after an approval all use it, so the search stays while reviewing\n  const [modSearch, setModSearch] = useState(\"\");\n  const [modQ, setModQ] = useState(\"\");\n  const [modSearching, setModSearching] = useState(false);\n  const modQRef = useRef(\"\");\n  useEffect(() => { const t = setTimeout(() => setModQ(modSearch.trim()), 300); return () => clearTimeout(t); }, [modSearch]);\n  const [asking, setAsking] = useState(null);      // patch-moderation-everything: the product the \"Ask the supplier\" window is for"
},
{
"old": "    setLoadState(\"loading\");\n    fetchModerationQueue(getStoredToken())\n      .then((data) => { setQueue(data); setLoadState(\"ready\"); })",
"new": "    setLoadState(\"loading\");\n    fetchModerationQueue(getStoredToken(), modQRef.current)\n      .then((data) => { setQueue(data); setLoadState(\"ready\"); })"
},
{
"old": "  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps\n  useAutoRefresh(() => fetchModerationQueue(getStoredToken()).then(setIfChanged(setQueue)), { enabled: loadState === \"ready\" });\n",
"new": "  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps\n  const firstSearch = useRef(true);\n  useEffect(() => {      // patch-moderation-search: a new search loads the list again, quietly (no \"loading\" flash)\n    modQRef.current = modQ;\n    if (firstSearch.current) { firstSearch.current = false; return; }\n    let live = true; setModSearching(true);\n    fetchModerationQueue(getStoredToken(), modQ)\n      .then((data) => { if (live && modQRef.current === modQ) { setQueue(data); setSelectedIds(new Set()); } })\n      .catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); else setErrorMessage(err.message); })\n      .finally(() => { if (live) setModSearching(false); });\n    return () => { live = false; };\n  }, [modQ]); // eslint-disable-line react-hooks/exhaustive-deps\n  useAutoRefresh(() => fetchModerationQueue(getStoredToken(), modQRef.current).then(setIfChanged(setQueue)), { enabled: loadState === \"ready\" });\n"
},
{
"old": "    try {\n      const list = await fetchModerationQueue(getStoredToken());\n      setQueue(list);",
"new": "    try {\n      const list = await fetchModerationQueue(getStoredToken(), modQRef.current);\n      setQueue(list);"
},
{
"old": "  };\n  const refreshQuietly = () => fetchModerationQueue(getStoredToken()).then(setQueue).catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });\n  const nextAfter = (id) => { const i = queue.findIndex((x) => x.id === id); return i < 0 ? null : (queue[i + 1] || null); };",
"new": "  };\n  const refreshQuietly = () => fetchModerationQueue(getStoredToken(), modQRef.current).then(setQueue).catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });\n  const nextAfter = (id) => { const i = queue.findIndex((x) => x.id === id); return i < 0 ? null : (queue[i + 1] || null); };"
},
{
"old": "        {loadState === \"error\" && <Card><div style={{ padding: 32, textAlign: \"center\", ...body, fontSize: 13, color: C.red }}>Couldn't load the moderation queue: {errorMessage}</div></Card>}\n        {loadState === \"ready\" && queue.length === 0 && (\n          <Card><div style={{ padding: 32, textAlign: \"center\", ...body, fontSize: 13, color: C.muted }}>Nothing awaiting review right now.</div></Card>\n        )}",
"new": "        {loadState === \"error\" && <Card><div style={{ padding: 32, textAlign: \"center\", ...body, fontSize: 13, color: C.red }}>Couldn't load the moderation queue: {errorMessage}</div></Card>}\n        {loadState === \"ready\" && bulkMode === \"none\" && (queue.length > 0 || modSearch || modQ) && (      /* patch-moderation-search */\n          <ModerationSearch value={modSearch} onChange={setModSearch} q={modQ} busy={modSearching || modSearch.trim() !== modQ} shown={queue.length} total={queue.total ?? queue.length} />\n        )}\n        {loadState === \"ready\" && queue.length === 0 && (\n          <Card><div style={{ padding: 32, textAlign: \"center\", ...body, fontSize: 13, color: C.muted }}>{modQ ? `Nothing waiting matches \"${modQ}\". Live products are on the Products page.` : \"Nothing awaiting review right now.\"}</div></Card>\n        )}"
}
]
},
{
"path": "apps/admin-dashboard/src/ModerationExtras.jsx",
"edits": [
{
"old": "export function ModerationTags({ m }) {\n  if (!m.supplierAnswered && !m.textsCopied) return null;\n  return (\n    <div style={{ display: \"flex\", gap: 5, flexWrap: \"wrap\" }}>\n      {m.supplierAnswered && <span data-testid=\"supplier-answered\" style={pill(K.blueBg, K.blue)}>↩ Supplier answered</span>}",
"new": "export function ModerationTags({ m }) {\n  if (!m.supplierAnswered && !m.textsCopied && !m.matchedIn) return null;\n  return (\n    <div style={{ display: \"flex\", gap: 5, flexWrap: \"wrap\" }}>\n      {m.matchedIn && <span data-testid=\"matched-in\" style={pill(\"#FFF4CC\", \"#6B4E00\")}>Found in: {m.matchedIn}</span>}      {/* patch-moderation-search */}\n      {m.supplierAnswered && <span data-testid=\"supplier-answered\" style={pill(K.blueBg, K.blue)}>↩ Supplier answered</span>}"
},
{
"old": "          )}\n        </>\n      )}\n      {err && <div role=\"alert\" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}\n    </div>\n  );\n}\n",
"new": "          )}\n        </>\n      )}\n      {err && <div role=\"alert\" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}\n    </div>\n  );\n}\n\n/** patch-moderation-search: the search box above the Moderation list (design confirmed with the person via mockup). The search runs on the server\n *  over every waiting product: part number (dashes and spaces do not matter), English, Arabic and Chinese names, car and supplier.\n *  \"/\" anywhere on the page jumps to it; Esc clears it. */\nexport function ModerationSearch({ value, onChange, q, shown, total, busy }) {\n  const ref = React.useRef(null);\n  useEffect(() => {\n    const key = (e) => {\n      const t = e.target; const typing = t && (t.tagName === \"INPUT\" || t.tagName === \"TEXTAREA\" || t.tagName === \"SELECT\" || t.isContentEditable);\n      if (e.key === \"/\" && !typing) { e.preventDefault(); ref.current && ref.current.focus(); }\n    };\n    window.addEventListener(\"keydown\", key);\n    return () => window.removeEventListener(\"keydown\", key);\n  }, []);\n  return (\n    <div data-testid=\"moderation-search\" style={{ ...font }}>\n      <div style={{ position: \"relative\" }}>\n        <svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke={K.muted} strokeWidth=\"2.2\" aria-hidden=\"true\" style={{ position: \"absolute\", left: 14, top: \"50%\", transform: \"translateY(-50%)\" }}><circle cx=\"11\" cy=\"11\" r=\"7\" /><path d=\"m20 20-3.5-3.5\" /></svg>\n        <input ref={ref} type=\"search\" value={value} aria-label=\"Search in Moderation\" data-testid=\"moderation-search-input\" autoComplete=\"off\"\n          placeholder=\"Search: part number, name (English, عربي, 中文), car or supplier\"\n          onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === \"Escape\") { e.preventDefault(); onChange(\"\"); } }}\n          style={{ ...font, width: \"100%\", height: 46, border: \"1.5px solid #C9D3DD\", borderRadius: 12, padding: \"0 44px 0 42px\", fontSize: 15, background: \"#fff\", boxSizing: \"border-box\" }} />\n        {value && <button type=\"button\" aria-label=\"Clear the search\" onClick={() => { onChange(\"\"); ref.current && ref.current.focus(); }}\n          style={{ ...font, position: \"absolute\", right: 8, top: \"50%\", transform: \"translateY(-50%)\", border: \"none\", background: \"#EEF1F5\", borderRadius: 999, width: 28, height: 28, fontWeight: 800, color: K.muted, cursor: \"pointer\" }}>×</button>}\n      </div>\n      <div data-testid=\"moderation-search-result\" style={{ fontSize: 12.5, color: K.muted, marginTop: 6 }}>\n        {q ? (busy ? \"Searching…\" : <><b style={{ color: K.ink }}>{total}</b> waiting {total === 1 ? \"product matches\" : \"products match\"} \"<b style={{ color: K.ink }}>{q}</b>\"{total > shown ? ` (the first ${shown} are shown)` : \"\"}</>)\n          : <>Press <b>/</b> to search · <b>Esc</b> clears it</>}\n      </div>\n    </div>\n  );\n}\n"
}
]
},
{
"path": "apps/admin-dashboard/src/ModerationSearch.test.jsx",
"create": "// patch-moderation-search: the search box of Moderation\nimport React from \"react\";\nimport { describe, it, expect, vi } from \"vitest\";\nimport { render, screen, fireEvent } from \"@testing-library/react\";\nimport { ModerationSearch, ModerationTags } from \"./ModerationExtras\";\n\ndescribe(\"Admin: Moderation search\", () => {\n  it(\"types, clears with ×, and Esc clears\", () => {\n    const change = vi.fn();\n    const { rerender } = render(<ModerationSearch value=\"\" onChange={change} q=\"\" shown={0} total={0} />);\n    fireEvent.change(screen.getByTestId(\"moderation-search-input\"), { target: { value: \"2803248\" } });\n    expect(change).toHaveBeenLastCalledWith(\"2803248\");\n    rerender(<ModerationSearch value=\"2803248\" onChange={change} q=\"2803248\" shown={1} total={1} />);\n    expect(screen.getByTestId(\"moderation-search-result\").textContent).toBe('1 waiting product matches \"2803248\"');\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Clear the search\" }));\n    expect(change).toHaveBeenLastCalledWith(\"\");\n    fireEvent.change(screen.getByTestId(\"moderation-search-input\"), { target: { value: \"x\" } });\n    fireEvent.keyDown(screen.getByTestId(\"moderation-search-input\"), { key: \"Escape\" });\n    expect(change).toHaveBeenLastCalledWith(\"\");\n  });\n  it(\"says when only the first 100 are shown, and Searching… while it waits\", () => {\n    const { rerender } = render(<ModerationSearch value=\"fog\" onChange={() => {}} q=\"fog\" shown={100} total={137} />);\n    expect(screen.getByTestId(\"moderation-search-result\").textContent).toBe('137 waiting products match \"fog\" (the first 100 are shown)');\n    rerender(<ModerationSearch value=\"fog l\" onChange={() => {}} q=\"fog\" busy shown={100} total={137} />);\n    expect(screen.getByTestId(\"moderation-search-result\").textContent).toBe(\"Searching…\");\n  });\n  it(\"/ jumps to the box\", () => {\n    render(<ModerationSearch value=\"\" onChange={() => {}} q=\"\" shown={0} total={0} />);\n    fireEvent.keyDown(window, { key: \"/\" });\n    expect(document.activeElement).toBe(screen.getByTestId(\"moderation-search-input\"));\n  });\n  it(\"a card shows where the search found it\", () => {\n    render(<ModerationTags m={{ matchedIn: \"Part no.\" }} />);\n    expect(screen.getByTestId(\"matched-in\").textContent).toBe(\"Found in: Part no.\");\n  });\n});\n"
},
{
"path": "apps/admin-dashboard/src/auth.js",
"edits": [
{
"old": "// patch-products-go-live: the list holds at most 100 (spot checks first, then the oldest); list.total = how many wait in all\nexport async function fetchModerationQueue(token) {\n  const response = await fetch(`${API_BASE_URL}/catalog/moderation-queue`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });\n  if (response.status === 401) throw new SessionExpiredError(\"Your session has expired. Please log in again.\");",
"new": "// patch-products-go-live: the list holds at most 100 (spot checks first, then the oldest); list.total = how many wait in all\nexport async function fetchModerationQueue(token, q) {      // patch-moderation-search: q searches every waiting product\n  const response = await fetch(`${API_BASE_URL}/catalog/moderation-queue${q ? `?q=${encodeURIComponent(q)}` : \"\"}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });\n  if (response.status === 401) throw new SessionExpiredError(\"Your session has expired. Please log in again.\");"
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
