#!/usr/bin/env node
/* patch-opp-add-choice: in the supplier portal's Opportunities, "+ Add parts" on a car asks how:
 *   One product -> Products > Add single product (the normal one-row form) with the brand, model and years already chosen;
 *   From a file -> Products > Add from a file (the normal Smart Import) with the car as a gold tag: rows of the file that name no car
 *   get this car, rows that name their own car keep it; the tag can be removed. Server: the file read takes forCar / forCarYears.
 *   Needs patch-opp-brand-tabs. API and supplier portal: push and deploy.
 *   node scripts/patch-opp-add-choice.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-opp-add-choice";
const FILES = [
{
"path": "services/api/src/modules/smartImport/service.js",
"edits": [
{
"old": "/** One file (name, bytes) of one supplier -> { file, products: [...], problems } */\nasync function readSupplierFile(db, supplierId, { name, data }) {\n  const { tables, problems } = await readInWorker([{ name, data }]);",
"new": "/** One file (name, bytes) of one supplier -> { file, products: [...], problems } */\nasync function readSupplierFile(db, supplierId, { name, data, forCar = null }) {      // patch-opp-add-choice: forCar { text, years }: the car chosen in Opportunities, for the rows that name no car\n  const { tables, problems } = await readInWorker([{ name, data }]);"
},
{
"old": "    for (const im of it.images) { const url = await keepPhoto(im, seen); if (url && !photos.includes(url)) photos.push(url); }\n    const car = findCar(list, { texts: it.carTexts || [it.carText], brandText: it.carBrand, hint: it.hint, years: it.years });\n    const nameForMatch = [it.nameZh, it.nameEn].filter(Boolean).join(' ');",
"new": "    for (const im of it.images) { const url = await keepPhoto(im, seen); if (url && !photos.includes(url)) photos.push(url); }\n    const useFor = Boolean(forCar && forCar.text && !it.carText && !it.carBrand && !(it.carTexts || []).some(Boolean));      // patch-opp-add-choice: a row that names its own car keeps it\n    const car = useFor ? findCar(list, { texts: [forCar.text], years: it.years || forCar.years || '' }) : findCar(list, { texts: it.carTexts || [it.carText], brandText: it.carBrand, hint: it.hint, years: it.years });\n    if (useFor && car.ok) car.fromChoice = true;\n    const nameForMatch = [it.nameZh, it.nameEn].filter(Boolean).join(' ');"
}
]
},
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "    const data = await loadData();\n    res.json(await require('../smartImport/service').readSupplierFile(db, req.user.supplierId, { name: String(name || 'file').slice(0, 200), data }));\n  } catch (err) {",
"new": "    const data = await loadData();\n    const forText = String((req.body && req.body.forCar) || '').replace(/\\s+/g, ' ').trim().slice(0, 120);      // patch-opp-add-choice: the car chosen in Opportunities (rows without a car get it)\n    const forCar = forText ? { text: forText, years: String((req.body && req.body.forCarYears) || '').trim().slice(0, 40) } : null;\n    res.json(await require('../smartImport/service').readSupplierFile(db, req.user.supplierId, { name: String(name || 'file').slice(0, 200), data, forCar }));\n  } catch (err) {"
}
]
},
{
"path": "apps/supplier-portal/src/App.jsx",
"edits": [
{
"old": "function ProductsPage({ openProductId = null, addFor = null } = {}) {\n  const [tab, setTab] = useState(addFor ? \"add\" : \"all\");      // patch-supplier-gaps: opened from Opportunities: Add, with the brand and model chosen\n  const [productQuery, setProductQuery] = useState(\"\");      // patch-products-layout: the search box beside the tabs",
"new": "function ProductsPage({ openProductId = null, addFor = null } = {}) {\n  const [tab, setTab] = useState(addFor ? (addFor.how === \"file\" ? \"fromFile\" : \"add\") : \"all\");      // patch-opp-add-choice: One product -> Add single product, From a file -> Add from a file      // patch-supplier-gaps: opened from Opportunities: Add, with the brand and model chosen\n  const [productQuery, setProductQuery] = useState(\"\");      // patch-products-layout: the search box beside the tabs"
},
{
"old": "\n  if (mode === \"add\" && !addDetailed && !addFor) return <div>{header}<div style={{ padding: 24 }}><OneRowAdd onCreated={load} onDetailed={() => setAddDetailed(true)} /></div></div>;      // patch-pick-lists\n  if (mode === \"add\") return <div>{header}<div style={{ padding: 24 }}><AddProductForm onCancel={() => setTab(\"all\")} onCreated={() => { load(); }} staysOpenAfterSave prefill={addFor ? { brandId: addFor.brandId, modelId: addFor.modelId, categoryId: addFor.categoryId || undefined } : undefined} /></div></div>;\n  if (tab === \"priceStock\") return <div>{header}<div style={{ padding: 24 }}><PriceStockPanel products={products} onDone={load} /></div></div>;      // patch-supplier-bulk-cars\n  if (mode === \"fromFile\") return <div>{header}<div style={{ padding: 24 }}><SmartImport onSaved={load} /></div></div>;      // patch-smart-import\n  if (mode === \"photos\") return <div>{header}<div style={{ padding: 24 }}><PhotosToImprove onChanged={() => { loadPhotoCount(); load(); }} onSessionExpired={onSessionExpired} /></div></div>;      // patch-product-photos",
"new": "\n  if (mode === \"add\" && !addDetailed) return <div>{header}<div style={{ padding: 24 }}><OneRowAdd onCreated={load} onDetailed={() => setAddDetailed(true)} prefill={addFor ? { brandId: addFor.brandId, modelId: addFor.modelId, categoryId: addFor.categoryId || undefined, years: addFor.years || \"\" } : null} /></div></div>;      // patch-opp-add-choice: from Opportunities too (the car already chosen)      // patch-pick-lists\n  if (mode === \"add\") return <div>{header}<div style={{ padding: 24 }}><AddProductForm onCancel={() => setTab(\"all\")} onCreated={() => { load(); }} staysOpenAfterSave prefill={addFor ? { brandId: addFor.brandId, modelId: addFor.modelId, categoryId: addFor.categoryId || undefined } : undefined} /></div></div>;\n  if (tab === \"priceStock\") return <div>{header}<div style={{ padding: 24 }}><PriceStockPanel products={products} onDone={load} /></div></div>;      // patch-supplier-bulk-cars\n  if (mode === \"fromFile\") return <div>{header}<div style={{ padding: 24 }}><SmartImport onSaved={load} forCar={addFor && addFor.how === \"file\" && addFor.carText ? { text: addFor.carText, years: addFor.years || \"\", label: [addFor.carText, addFor.years].filter(Boolean).join(\" · \") } : null} /></div></div>;      // patch-opp-add-choice      // patch-smart-import\n  if (mode === \"photos\") return <div>{header}<div style={{ padding: 24 }}><PhotosToImprove onChanged={() => { loadPhotoCount(); load(); }} onSessionExpired={onSessionExpired} /></div></div>;      // patch-product-photos"
},
{
"old": "  const [addGo, setAddGo] = useState({ n: 0, brandId: null, modelId: null });\n  const addPartsFor = ({ brandId, modelId, categoryId = null }) => { setAddGo((g) => ({ n: g.n + 1, brandId, modelId, categoryId })); setOpenOrder(null); setPage(\"products\"); };      // patch-main-categories: + the category missing\n  useEffect(() => { const on = (e) => { if (e.detail) goFromBanner(e.detail); }; window.addEventListener(\"leap:go\", on); return () => window.removeEventListener(\"leap:go\", on); });",
"new": "  const [addGo, setAddGo] = useState({ n: 0, brandId: null, modelId: null });\n  const addPartsFor = ({ brandId, modelId, categoryId = null, how = \"one\", carText = \"\", years = \"\" }) => { setAddGo((g) => ({ n: g.n + 1, brandId, modelId, categoryId, how, carText, years })); setOpenOrder(null); setPage(\"products\"); };      // patch-opp-add-choice: + how (one / file), the car's name and years      // patch-main-categories: + the category missing\n  useEffect(() => { const on = (e) => { if (e.detail) goFromBanner(e.detail); }; window.addEventListener(\"leap:go\", on); return () => window.removeEventListener(\"leap:go\", on); });"
}
]
},
{
"path": "apps/supplier-portal/src/OppAddChoice.test.jsx",
"create": "// patch-opp-add-choice: Opportunities \"+ Add parts\" asks how (one product, or many from a file); the file read carries the car\nimport React from \"react\";\nimport { it, expect, vi, beforeEach } from \"vitest\";\nimport { render, screen, fireEvent, waitFor } from \"@testing-library/react\";\nimport { LangContext } from \"./langContext\";\n\nconst m = vi.hoisted(() => ({ read: vi.fn() }));\nvi.mock(\"./auth\", async (orig) => ({ ...(await orig()), readImportFile: (...a) => m.read(...a), getStoredToken: () => \"tok\" }));\nimport SmartImport from \"./SmartImport\";\nimport OpportunitiesPage from \"./OpportunitiesPage\";\n\nconst lang = { lang: \"en\", t: {}, toggle() {}, setLang() {} };\nconst DATA = { mainBrands: [\"GEELY\"], unmatched: [], ownCategories: false, categories: [], weeklyEmail: true, bonusesWon: [], totals: { models: 1, none: 1, few: 0, cat: 0, hiring: 0, buyers: 3 },\n  brands: [{ id: 2, name: \"GEELY\", models: [{ id: 21, name: \"Azkarra\", years: \"2020\", kind: \"none\", demand: { garage: 3, searches: 1, quotes: 0, emptySearches: 0 }, categories: [], missing: [], mine: 0, hiring: null }] }] };\nbeforeEach(() => { m.read.mockReset(); window.localStorage.clear(); });\n\nit(\"+ Add parts opens the choice; each choice goes on with the car; Esc closes\", async () => {\n  globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => DATA }));\n  const onAddParts = vi.fn();\n  render(<LangContext.Provider value={lang}><OpportunitiesPage onAddParts={onAddParts} /></LangContext.Provider>);\n  fireEvent.click(await screen.findByTestId(\"opp-add\"));\n  expect(screen.getByTestId(\"opp-add-choice\")).toBeTruthy();\n  expect(onAddParts).not.toHaveBeenCalled();\n  fireEvent.keyDown(window, { key: \"Escape\" });\n  expect(screen.queryByTestId(\"opp-add-choice\")).toBeNull();\n  fireEvent.click(screen.getByTestId(\"opp-add\"));\n  fireEvent.click(screen.getByTestId(\"opp-add-file\"));\n  expect(onAddParts).toHaveBeenLastCalledWith({ brandId: 2, modelId: 21, categoryId: null, carText: \"GEELY Azkarra\", years: \"2020\", how: \"file\" });\n  fireEvent.click(screen.getByTestId(\"opp-add\"));\n  fireEvent.click(screen.getByTestId(\"opp-add-one\"));\n  expect(onAddParts.mock.calls[1][0].how).toBe(\"one\");\n  expect(screen.queryByTestId(\"opp-add-choice\")).toBeNull();\n});\n\nit(\"Add from a file shows the car tag, sends it with the file, and ✕ removes it\", async () => {\n  m.read.mockResolvedValue({ file: { file: \"a.csv\", products: 0, photos: 0, prices: 0, cars: [], noTable: true }, products: [], carGroups: [], problems: [] });\n  const car = { text: \"GEELY Azkarra\", years: \"2020\", label: \"GEELY Azkarra · 2020\" };\n  render(<LangContext.Provider value={lang}><SmartImport forCar={car} /></LangContext.Provider>);\n  expect(screen.getByTestId(\"for-car\").textContent).toMatch(/For this car: GEELY Azkarra · 2020/);\n  fireEvent.change(screen.getByTestId(\"smart-file\"), { target: { files: [new File([\"x\"], \"a.csv\")] } });\n  await waitFor(() => expect(m.read).toHaveBeenCalledTimes(1));\n  expect(m.read.mock.calls[0][3]).toEqual(car);\n  await waitFor(() => expect(screen.getByTestId(\"for-car-remove\").disabled).toBe(false));\n  fireEvent.click(screen.getByTestId(\"for-car-remove\"));\n  expect(screen.queryByTestId(\"for-car\")).toBeNull();\n  fireEvent.change(screen.getByTestId(\"smart-file\"), { target: { files: [new File([\"y\"], \"b.csv\")] } });\n  await waitFor(() => expect(m.read).toHaveBeenCalledTimes(2));\n  expect(m.read.mock.calls[1][3]).toBeNull();\n});\n"
},
{
"path": "apps/supplier-portal/src/OneRowAdd.jsx",
"edits": [
{
"old": "\nexport default function OneRowAdd({ onCreated, onDetailed }) {\n  const { lang } = useLang();\n  const L = (zh, en) => tx(lang, zh, en);\n  const both = (zh, en) => (lang === \"zh\" && zh && zh !== en ? `${zh} / ${en}` : en);\n  const [f, setF] = useState({ oe: \"\", name: \"\", price: \"\", stock: 10, brandId: \"\", modelId: \"\", from: \"\", to: \"\", category: \"\", part: \"\", position: \"\" });\n  const [brands, setBrands] = useState([]);",
"new": "\nexport default function OneRowAdd({ onCreated, onDetailed, prefill = null }) {      // patch-opp-add-choice: prefill { brandId, modelId, categoryId, years } from Opportunities\n  const { lang } = useLang();\n  const L = (zh, en) => tx(lang, zh, en);\n  const both = (zh, en) => (lang === \"zh\" && zh && zh !== en ? `${zh} / ${en}` : en);\n  const [f, setF] = useState({ oe: \"\", name: \"\", price: \"\", stock: 10, brandId: prefill && prefill.brandId ? String(prefill.brandId) : \"\", modelId: prefill && prefill.modelId ? String(prefill.modelId) : \"\", from: \"\", to: \"\", category: prefill && prefill.categoryId ? String(prefill.categoryId) : \"\", part: \"\", position: \"\" });\n  const prefillYears = useRef(prefill && prefill.years ? (String(prefill.years).match(/(?:19|20)\\d{2}/g) || []) : []);      // patch-opp-add-choice: the years of the car card, chosen once its years are loaded\n  const [brands, setBrands] = useState([]);"
},
{
"old": "    setYears([]);\n    if (f.modelId) fetchGenerationsForModel(f.modelId).then((g) => setYears(yearsOf(g))).catch(failed);\n  }, [f.modelId]);      // eslint-disable-line react-hooks/exhaustive-deps",
"new": "    setYears([]);\n    if (f.modelId) fetchGenerationsForModel(f.modelId).then((g) => {\n      const ys = yearsOf(g); setYears(ys);\n      const want = prefillYears.current; prefillYears.current = [];      // patch-opp-add-choice\n      if (want.length && ys.includes(Number(want[0]))) { const to = want[want.length - 1]; setF((x) => (x.from ? x : { ...x, from: String(want[0]), to: to !== want[0] && ys.includes(Number(to)) ? String(to) : \"\" })); }\n    }).catch(failed);\n  }, [f.modelId]);      // eslint-disable-line react-hooks/exhaustive-deps"
}
]
},
{
"path": "apps/supplier-portal/src/auth.js",
"edits": [
{
"old": "}\nasync function readImportFileInPieces(token, file, onProgress) {\n  const uploadId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, \"0\")).join(\"\");",
"new": "}\nasync function readImportFileInPieces(token, file, onProgress, forCar = null) {      // patch-opp-add-choice: + forCar\n  const uploadId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, \"0\")).join(\"\");"
},
{
"old": "  for (let wait = 0; ; wait += 1) {\n    const response = await fetch(`${API_BASE_URL}/supplier/me/products/import-file/finish`, { method: \"POST\", headers: { \"Content-Type\": \"application/json\", Authorization: `Bearer ${token}` }, body: JSON.stringify({ uploadId, total, name: file.name }) });\n    if (response.status === 401) throw new SessionExpiredError(apiMessage(\"Your session has expired. Please log in again.\"));",
"new": "  for (let wait = 0; ; wait += 1) {\n    const response = await fetch(`${API_BASE_URL}/supplier/me/products/import-file/finish`, { method: \"POST\", headers: { \"Content-Type\": \"application/json\", Authorization: `Bearer ${token}` }, body: JSON.stringify({ uploadId, total, name: file.name, ...(forCar && forCar.text ? { forCar: forCar.text, forCarYears: forCar.years || \"\" } : {}) }) });\n    if (response.status === 401) throw new SessionExpiredError(apiMessage(\"Your session has expired. Please log in again.\"));"
},
{
"old": "}\nexport function readImportFile(token, file, onProgress) {\n  if (file.size > IMPORT_PART_BYTES) return readImportFileInPieces(token, file, onProgress);      // patch-import-file-pieces\n  const form = new FormData();\n  form.append(\"file\", file, file.name);",
"new": "}\nexport function readImportFile(token, file, onProgress, forCar = null) {      // patch-opp-add-choice: forCar { text, years }: rows of the file that name no car get this car\n  if (file.size > IMPORT_PART_BYTES) return readImportFileInPieces(token, file, onProgress, forCar);      // patch-import-file-pieces\n  const form = new FormData();\n  if (forCar && forCar.text) { form.append(\"forCar\", forCar.text); form.append(\"forCarYears\", forCar.years || \"\"); }\n  form.append(\"file\", file, file.name);"
}
]
},
{
"path": "apps/supplier-portal/src/SmartImport.jsx",
"edits": [
{
"old": "\nexport default function SmartImport({ onSaved, onSessionExpired }) {\n  const { lang } = useLang();",
"new": "\nexport default function SmartImport({ onSaved, onSessionExpired, forCar = null }) {      // patch-opp-add-choice: forCar { text, years, label } from Opportunities\n  const { lang } = useLang();"
},
{
"old": "  const inputRef = useRef(null);\n  // patch-import-progress: the drop box shows a percentage donut while files are sent and read.",
"new": "  const inputRef = useRef(null);\n  const [car, setCar] = useState(forCar && forCar.text ? forCar : null);      // patch-opp-add-choice: the gold tag; ✕ removes it (a normal file)\n  // patch-import-progress: the drop box shows a percentage donut while files are sent and read."
},
{
"old": "      try {\n        const r = await readImportFile(getStoredToken(), f, onProgress);\n        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'done', summary: r.file, problems: r.problems } : x)));",
"new": "      try {\n        const r = await readImportFile(getStoredToken(), f, onProgress, car);      // patch-opp-add-choice\n        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'done', summary: r.file, problems: r.problems } : x)));"
},
{
"old": "        <div style={{ padding: 18 }}>\n          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!prog) addFiles(e.dataTransfer.files); }}",
"new": "        <div style={{ padding: 18 }}>\n          {car && <div data-testid=\"for-car\" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>      {/* patch-opp-add-choice */}\n            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#FDF1D3', color: '#0B3146', border: '1px solid #F2CF73', borderRadius: 999, padding: '5px 8px 5px 12px', fontWeight: 800, fontSize: 13 }}>\n              🚗 {lang === 'zh' ? '适用车型：' : 'For this car:'} {car.label || car.text}\n              <button type=\"button\" aria-label=\"remove the car\" data-testid=\"for-car-remove\" disabled={Boolean(prog)} onClick={() => setCar(null)} style={{ border: 'none', background: 'rgba(11,49,70,0.1)', color: '#0B3146', borderRadius: 999, width: 22, height: 22, cursor: 'pointer', fontWeight: 800, lineHeight: '22px', padding: 0 }}>✕</button>\n            </span>\n            <span style={{ fontSize: 12.5, color: C.muted }}>{lang === 'zh' ? '文件中没有写车型的行将使用这辆车；写了车型的行保持不变。' : 'Rows of the file that name no car get this car; rows that name their own car keep it.'}</span>\n          </div>}\n          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!prog) addFiles(e.dataTransfer.files); }}"
}
]
},
{
"path": "apps/supplier-portal/src/OpportunitiesPage.jsx",
"edits": [
{
"old": "  const [openLead, setOpenLead] = useState(null);\n  const [leadText, setLeadText] = useState(\"\");",
"new": "  const [openLead, setOpenLead] = useState(null);\n  const [choose, setChoose] = useState(null);      // patch-opp-add-choice: \"+ Add parts\" asks how: one product, or many from a file\n  useEffect(() => { if (!choose) return undefined; const k = (e) => { if (e.key === \"Escape\") setChoose(null); }; window.addEventListener(\"keydown\", k); return () => window.removeEventListener(\"keydown\", k); }, [choose]);\n  const go = (how) => { const c = choose; setChoose(null); if (onAddParts && c) { const { photo, ...car } = c; onAddParts({ ...car, how }); } };\n  const chooser = !choose ? null : createPortal(\n    <div data-testid=\"opp-add-choice\" role=\"dialog\" aria-modal=\"true\" onClick={(e) => { if (e.target === e.currentTarget) setChoose(null); }} style={{ ...font, position: \"fixed\", inset: 0, zIndex: 1000, background: \"rgba(6,25,42,0.5)\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", padding: 16 }}>\n      <style>{\"@keyframes oppChoiceUp{from{opacity:0;transform:translateY(16px) scale(.98)}}.opp-op{transition:border-color .2s,transform .2s,box-shadow .2s}.opp-op:hover{border-color:#F9B317 !important;transform:translateY(-3px);box-shadow:0 14px 26px -14px rgba(249,179,23,.6)}\"}</style>\n      <div style={{ background: \"#fff\", borderRadius: 18, width: 640, maxWidth: \"100%\", overflow: \"hidden\", boxShadow: \"0 24px 60px -14px rgba(0,0,0,.5)\", animation: reduceMotion() ? \"none\" : \"oppChoiceUp .35s cubic-bezier(.2,.8,.2,1)\" }}>\n        <div style={{ background: \"linear-gradient(120deg,#07202F,#0B3146 60%,#1F5574)\", color: \"#fff\", padding: \"16px 20px\", display: \"flex\", alignItems: \"center\", gap: 12 }}>\n          {choose.photo && <img src={imgSrc(choose.photo)} alt=\"\" style={{ width: 72, height: 48, objectFit: \"contain\", borderRadius: 9, background: \"#fff\", flex: \"none\" }} />}\n          <div><b style={{ fontSize: 17, display: \"block\" }}>{choose.carText}{choose.years ? ` · ${choose.years}` : \"\"}</b><small style={{ color: \"#9FB4C3\" }}>{say(lang, \"为这辆车添加配件\", \"Add parts for this car\", \"Bu araç için parça ekle\", \"أضف قطعاً لهذه السيارة\")}</small></div>\n          <button type=\"button\" aria-label=\"close\" onClick={() => setChoose(null)} style={{ ...font, marginInlineStart: \"auto\", border: \"none\", background: \"transparent\", color: \"#fff\", fontSize: 18, cursor: \"pointer\" }}>✕</button>\n        </div>\n        <div style={{ display: \"grid\", gridTemplateColumns: \"repeat(auto-fit, minmax(240px, 1fr))\", gap: 12, padding: \"18px 20px\" }}>\n          {[[\"one\", \"➕\", say(lang, \"单个商品\", \"One product\", \"Tek ürün\", \"منتج واحد\"), say(lang, \"填写一个商品的信息。品牌、车型和年份已选好。\", \"Fill one product's details. The brand, model and years are already chosen.\", \"Bir ürünün bilgilerini girin. Marka, model ve yıllar seçili.\", \"أدخل بيانات منتج واحد. العلامة والموديل والسنوات مختارة مسبقاً.\"), say(lang, \"添加一个 →\", \"Add one →\", \"Bir tane ekle →\", \"أضف واحداً ←\")],\n            [\"file\", \"📄\", say(lang, \"从文件添加（一次多个）\", \"From a file (many at once)\", \"Dosyadan (birçok ürün)\", \"من ملف (عدة منتجات)\"), say(lang, \"Excel、CSV 或 PDF，您自己的格式。没有写车型的行会用这辆车。\", \"Excel, CSV or PDF, your own format. Rows without a car get this car.\", \"Excel, CSV veya PDF, kendi biçiminiz. Aracı yazılmayan satırlar bu aracı alır.\", \"Excel أو CSV أو PDF بصيغتك. الصفوف بلا سيارة تأخذ هذه السيارة.\"), say(lang, \"选择文件 →\", \"Choose a file →\", \"Dosya seç →\", \"اختر ملفاً ←\")]].map(([how, ic, title, text, cta]) => (\n            <button key={how} type=\"button\" className=\"opp-op\" data-testid={`opp-add-${how}`} onClick={() => go(how)} style={{ ...font, textAlign: \"start\", border: \"2px solid #E3E8EC\", borderRadius: 14, padding: 16, background: \"#fff\", cursor: \"pointer\", display: \"flex\", flexDirection: \"column\", gap: 8, color: \"#14212B\" }}>\n              <span style={{ width: 44, height: 44, borderRadius: 12, background: \"#FDF1D3\", display: \"grid\", placeItems: \"center\", fontSize: 22 }}>{ic}</span>\n              <b style={{ fontSize: 15 }}>{title}</b>\n              <span style={{ fontSize: 12.5, color: \"#6B7A86\", lineHeight: 1.5 }}>{text}</span>\n              <span style={{ marginTop: \"auto\", fontWeight: 800, color: \"#B07D00\", fontSize: 13 }}>{cta}</span>\n            </button>\n          ))}\n        </div>\n        <div style={{ padding: \"0 20px 16px\", fontSize: 12, color: \"#6B7A86\" }}>{say(lang, \"下一步还可以更改车型。\", \"You can change the car on the next screen.\", \"Aracı sonraki ekranda değiştirebilirsiniz.\", \"يمكنك تغيير السيارة في الشاشة التالية.\")}</div>\n      </div>\n    </div>, document.body);\n  const [leadText, setLeadText] = useState(\"\");"
},
{
"old": "    <>\n    {TopBar && <TopBar title={pageTitle} subtitle={pageInfo}",
"new": "    <>\n      {chooser}      {/* patch-opp-add-choice */}\n    {TopBar && <TopBar title={pageTitle} subtitle={pageInfo}"
},
{
"old": "                  <div style={{ display: \"flex\", gap: 6, flexWrap: \"wrap\", marginTop: \"auto\" }}>\n                    <button type=\"button\" onClick={() => onAddParts && onAddParts({ brandId: b.id, modelId: m.id, categoryId: data.ownCategories && m.missing && m.missing[0] ? m.missing[0] : null })} style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: \"pointer\" }}>＋ {say(lang, \"为此车型添加配件\", \"Add parts for this model\", \"Bu modele parça ekle\", \"أضف قطعاً لهذا الموديل\")}</button>\n                    {!SHOW_SUPPLY_OFFER ? null : m.leadSentAt ? <span style={{ fontSize: 11.5, fontWeight: 700, color: \"#8FE0BE\", alignSelf: \"center\" }}>✓ {say(lang, \"已告知 Leap\", \"Leap was told\", \"Leap'e bildirildi\", \"تم إبلاغ Leap\")} · {new Date(m.leadSentAt).toLocaleDateString(localeOf(lang))}</span>",
"new": "                  <div style={{ display: \"flex\", gap: 6, flexWrap: \"wrap\", marginTop: \"auto\" }}>\n                    <button type=\"button\" data-testid=\"opp-add\" onClick={() => setChoose({ brandId: b.id, modelId: m.id, categoryId: data.ownCategories && m.missing && m.missing[0] ? m.missing[0] : null, carText: `${b.name} ${m.name}`, years: m.years || \"\", photo: m.photoUrl || b.photoUrl || null })} style={{ ...font, height: 32, padding: \"0 12px\", borderRadius: 8, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: \"pointer\" }}>＋ {say(lang, \"为此车型添加配件\", \"Add parts for this model\", \"Bu modele parça ekle\", \"أضف قطعاً لهذا الموديل\")}</button>\n                    {!SHOW_SUPPLY_OFFER ? null : m.leadSentAt ? <span style={{ fontSize: 11.5, fontWeight: 700, color: \"#8FE0BE\", alignSelf: \"center\" }}>✓ {say(lang, \"已告知 Leap\", \"Leap was told\", \"Leap'e bildirildi\", \"تم إبلاغ Leap\")} · {new Date(m.leadSentAt).toLocaleDateString(localeOf(lang))}</span>"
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
