// patch-stock-defaults: a new product starts at 100 pieces
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "./langContext";
import { tx } from "./i18n";
import { moneySymbol } from "./money";
import {
  API_BASE_URL, getStoredToken, SessionExpiredError, fetchBrands, fetchModelsForBrand, fetchGenerationsForModel, uploadProductImage, uploadProductVideo,
  fetchProductRequirements, matchBulkItemNames, bulkImportProducts,
} from "./auth";

// patch-pick-lists: Add single product as ONE row, in the same order as the Excel template (mockup "Pick from lists, don't type").
//   OE number · Item name · Price · Stock · Brand ▾ · Model ▾ · From ▾ · To ▾ · Category ▾ · Part ▾ · Position ▾ · Photos · Video
// It is saved like one row of a bulk upload: complete -> review (or live by the rules), missing photos -> a draft.
// "Save and add another" keeps the car, the years and the category for the next part of the same car.
// The detailed form (only some versions, engine, gearbox) stays one click away.
const N = { navy: "#0B3146", deep: "#07202F", gold: "#F9B317", ink: "#14171C", muted: "#636B78", line: "#E4E6EA", pick: "#1E7A52", pickBg: "#F4FBF7", pickLine: "#9BD3B5", red: "#B42318", redBg: "#FBE7E5", green: "#127A4B", greenBg: "#E6F5EE", amber: "#8A5A12", amberBg: "#FDF3E1" };
const POSITIONS = ["Front", "Rear", "Left", "Right", "Front-Left", "Front-Right", "Rear-Left", "Rear-Right", "Universal"];
const POSITION_ZH = { Front: "前", Rear: "后", Left: "左", Right: "右", "Front-Left": "左前", "Front-Right": "右前", "Rear-Left": "左后", "Rear-Right": "右后", Universal: "通用" };
const HAS_CHINESE = /[㐀-鿿]/;
const CSS = `
/* patch-products-tidy: the row fits the page's width (no side scroll bar); a smaller window: two rows of six, then four, then two columns */
.orw{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1.6fr) minmax(0,.8fr) minmax(0,.65fr) minmax(0,1fr) minmax(0,1.05fr) minmax(0,.7fr) minmax(0,.7fr) minmax(0,1.05fr) minmax(0,1.1fr) minmax(0,.9fr) minmax(0,1.5fr)}
.orw-cell{border-right:1px solid ${N.line};border-bottom:1px solid ${N.line};padding:8px;display:flex;flex-direction:column;gap:4px;min-width:0}
.orw-cell label{font-size:10.5px;font-weight:800;color:${N.muted};text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.orw-cell.pk label{color:${N.pick}}
.orw-cell input,.orw-cell select{width:100%;box-sizing:border-box;min-height:40px;border:1px solid #CFD4DB;border-radius:8px;padding:0 8px;font:inherit;font-size:13px;background:#fff;color:${N.ink}}
.orw-cell.pk select{border-color:${N.pickLine};background:${N.pickBg}}
.orw-scroll{overflow:visible}
@media (max-width:1439px){.orw{grid-template-columns:repeat(6,minmax(0,1fr))}}
@media (max-width:1199px){.orw{grid-template-columns:repeat(4,minmax(0,1fr));min-width:0}.orw-cell.w2{grid-column:span 2}.orw-scroll{overflow:visible}}
@media (max-width:719px){.orw{grid-template-columns:repeat(2,minmax(0,1fr))}.orw-cell.w2{grid-column:span 2}}
`;
const yearsOf = (gens) => {
  const out = new Set();
  const now = new Date().getFullYear() + 1;
  (gens || []).forEach((g) => { for (let y = Number(g.yearStart); y <= Number(g.yearEnd || now) && y <= now; y += 1) out.add(y); });
  return [...out].sort((a, b) => b - a);
};

export default function OneRowAdd({ onCreated, onDetailed, prefill = null }) {      // patch-opp-add-choice: prefill { brandId, modelId, categoryId, years } from Opportunities
  const prefillYears = useRef(prefill && prefill.years ? (String(prefill.years).match(/(?:19|20)\d{2}/g) || []) : []);      // patch-opp-add-choice: the years of the car card, chosen once its years are loaded
  const { lang } = useLang();
  const L = (zh, en) => tx(lang, zh, en);
  const both = (zh, en) => (lang === "zh" && zh && zh !== en ? `${zh} / ${en}` : en);
  const [f, setF] = useState({ oe: "", name: "", price: "", stock: 100, brandId: prefill && prefill.brandId ? String(prefill.brandId) : "", modelId: prefill && prefill.modelId ? String(prefill.modelId) : "", from: "", to: "", category: prefill && prefill.categoryId ? String(prefill.categoryId) : "", part: "", position: "" });
  const [brands, setBrands] = useState([]);
  const [models, setModels] = useState([]);
  const [years, setYears] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [req, setReq] = useState({ minPhotos: 2, photosRequired: true, videoRequired: false });
  const [images, setImages] = useState([]);
  const [video, setVideo] = useState(null);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);      // { status, name }
  const [partGuess, setPartGuess] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const failed = (err) => { setError(err instanceof SessionExpiredError ? err.message : err.message || String(err)); };

  useEffect(() => {
    fetchBrands().then(setBrands).catch(failed);
    fetchProductRequirements().then(setReq).catch(() => {});
    matchBulkItemNames(getStoredToken(), [], [], null).then((r) => setCatalog(r.catalog || [])).catch(() => {});
  }, []);
  useEffect(() => {
    setModels([]); setYears([]);
    if (f.brandId) fetchModelsForBrand(f.brandId).then(setModels).catch(failed);
  }, [f.brandId]);      // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setYears([]);
    if (f.modelId) fetchGenerationsForModel(f.modelId).then((g) => {
      const ys = yearsOf(g); setYears(ys);
      const want = prefillYears.current; prefillYears.current = [];      // patch-opp-add-choice
      if (want.length && ys.includes(Number(want[0]))) { const to = want[want.length - 1]; setF((x) => (x.from ? x : { ...x, from: String(want[0]), to: to !== want[0] && ys.includes(Number(to)) ? String(to) : "" })); }
    }).catch(failed);
  }, [f.modelId]);      // eslint-disable-line react-hooks/exhaustive-deps
  // the category and part found from the item name (when not chosen yet), as Bulk upload does
  const nameTimer = useRef(null);
  useEffect(() => {
    if (!f.name.trim() || (f.category && f.part && !partGuess)) return undefined;
    clearTimeout(nameTimer.current);
    nameTimer.current = setTimeout(() => {
      matchBulkItemNames(getStoredToken(), [f.name.trim()], [f.oe.trim()], null).then((r) => {
        if (r.catalog) setCatalog(r.catalog);
        const m = (r.results || [])[0];
        if (m && m.category && m.part) { setF((x) => (x.category && x.part && !partGuess ? x : { ...x, category: m.category, part: m.part })); setPartGuess(true); }
      }).catch(() => {});
    }, 700);
    return () => clearTimeout(nameTimer.current);
  }, [f.name]);      // eslint-disable-line react-hooks/exhaustive-deps

  const brand = brands.find((b) => String(b.id) === String(f.brandId));
  const model = models.find((m) => String(m.id) === String(f.modelId));
  const parts = useMemo(() => (catalog.find((c) => String(c.id) === String(f.category)) || { parts: [] }).parts, [catalog, f.category]);
  const minPhotos = req.photosRequired ? Number(req.minPhotos) || 0 : 0;
  const checks = [
    ["oe", L("OE 编号", "OE number"), Boolean(f.oe.trim())],
    ["name", L("商品名称", "Item name"), Boolean(f.name.trim())],
    ["price", L("价格", "Price"), Number(f.price) > 0],
    ["stock", L("库存", "Stock"), Number.isInteger(Number(f.stock)) && Number(f.stock) >= 1 && Number(f.stock) <= 100],
    ["car", L("车型", "Car"), Boolean(brand && model && f.from)],
    ["part", L("部件", "Part"), Boolean(f.category && f.part)],
    ["photos", L(`${minPhotos} 张照片`, `${minPhotos} photos`), images.length >= minPhotos],
  ];
  if (req.videoRequired) checks.push(["video", L("视频", "Video"), Boolean(video)]);
  const mustHave = checks.filter(([k]) => ["oe", "name", "price", "stock", "car"].includes(k)).every(([, , ok]) => ok);
  const complete = checks.every(([, , ok]) => ok);

  const addPhotos = async (files) => {
    for (const file of [...files]) {
      if (images.length + uploading >= 4) break;
      setUploading((n) => n + 1); setError(null);
      try { const r = await uploadProductImage(getStoredToken(), file); setImages((x) => (x.length < 4 ? [...x, r.url] : x)); } catch (err) { failed(err); } finally { setUploading((n) => n - 1); }
    }
  };
  const addVideo = async (file) => {
    if (!file) return;
    setUploading((n) => n + 1); setError(null);
    try { setVideo(await uploadProductVideo(getStoredToken(), file)); } catch (err) { failed(err); } finally { setUploading((n) => n - 1); }
  };

  const save = async (again) => {
    if (!mustHave) { setError(L("请填写 OE 编号、名称、价格、库存（1–100）并选择车型。", "Fill the OE number, name, price, stock (1-100) and choose the car.")); return; }
    if (f.to && Number(f.to) < Number(f.from)) { setError(L("结束年不能早于起始年。", "To can't be before From.")); return; }
    setBusy(true); setError(null); setSaved(null);
    try {
      const years = f.to && f.to !== f.from ? `${f.from}-${f.to}` : String(f.from);
      const data = await bulkImportProducts(getStoredToken(), {
        nameLanguage: HAS_CHINESE.test(f.name) ? "zh" : "en",
        items: [{
          oemNumber: f.oe.trim(), itemName: f.name.trim(), price: Number(f.price), stockQuantity: Number(f.stock),
          category: f.category || undefined, part: f.part || undefined, position: f.position || undefined,
          images, videoUrl: video ? video.url : undefined, car: { brand: brand.name, model: model.name, years },
        }],
      });
      const r = (data.results || [])[0] || {};
      if (!r.success) { setError(r.error || L("未能保存。", "Not saved.")); return; }
      setSaved({ status: r.status, name: f.name.trim(), car: r.car, warning: r.nameWarning });
      if (onCreated) onCreated();
      setImages([]); setVideo(null); setPartGuess(false);
      setF((x) => (again ? { ...x, oe: "", name: "", price: "", part: "", position: "" } : { oe: "", name: "", price: "", stock: 100, brandId: "", modelId: "", from: "", to: "", category: "", part: "", position: "" }));
    } catch (err) { failed(err); } finally { setBusy(false); }
  };

  const cell = (label, control, cls = "") => <div className={`orw-cell ${cls}`}><label>{label}</label>{control}</div>;
  const opt = (v, t) => <option key={v} value={v}>{t}</option>;
  const choose = L("请选择", "Choose");
  const btn = (gold) => ({ minHeight: 42, padding: "0 16px", borderRadius: 10, border: gold ? "none" : "1px solid #CFD4DB", background: gold ? N.gold : "#fff", color: N.navy, fontWeight: 800, fontSize: 13, cursor: busy ? "default" : "pointer", fontFamily: "inherit" });
  return (
    <div data-testid="one-row-add" style={{ background: "#fff", border: `1px solid ${N.line}`, borderRadius: 14, overflow: "hidden", fontFamily: "inherit", color: N.ink }}>
      <style>{CSS}</style>
      <div style={{ background: `linear-gradient(120deg, ${N.deep}, ${N.navy} 60%, #1F5574)`, color: "#fff", padding: "12px 16px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b style={{ fontSize: 15 }}>{L("添加单个商品", "Add single product")}</b>
        <span style={{ flex: 1 }} />{/* patch-supplier-tabs-order: only the title here (no description) */}
        {onDetailed && <button type="button" onClick={onDetailed} style={{ background: "none", border: "1px solid rgba(255,255,255,0.3)", color: "#fff", borderRadius: 8, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{L("只适配部分版本/发动机？使用详细表单", "Only some versions or an engine? Detailed form")}</button>}
      </div>
      <div className="orw-scroll"><div className="orw">
        {cell(L("OE 编号", "OE number"), <input value={f.oe} onChange={(e) => set("oe", e.target.value)} aria-label="OE number" data-testid="orw-oe" />, "w2")}
        {cell(L("商品名称", "Item name"), <input value={f.name} onChange={(e) => set("name", e.target.value)} aria-label="Item name" data-testid="orw-name" />, "w2")}
        {cell(`${L("价格", "Price")} ${moneySymbol()}`, <input type="number" min="0" step="0.01" value={f.price} onChange={(e) => set("price", e.target.value)} aria-label="Price" data-testid="orw-price" />)}
        {cell(L("库存", "Stock"), <input type="number" min="1" max="100" step="1" value={f.stock} onChange={(e) => set("stock", e.target.value)} aria-label="Stock" />)}
        {cell(`${L("品牌", "Brand")} ▾`, <select value={f.brandId} onChange={(e) => setF((x) => ({ ...x, brandId: e.target.value, modelId: "", from: "", to: "" }))} aria-label="Brand" data-testid="orw-brand">{opt("", choose)}{brands.map((b) => opt(b.id, both(b.nameZh, b.name)))}</select>, "pk")}
        {cell(`${L("车型", "Model")} ▾`, <select value={f.modelId} disabled={!f.brandId} onChange={(e) => setF((x) => ({ ...x, modelId: e.target.value, from: "", to: "" }))} aria-label="Model" data-testid="orw-model">{opt("", f.brandId ? choose : L("先选品牌", "Brand first"))}{models.map((m) => opt(m.id, both(m.nameZh, m.name)))}</select>, "pk")}
        {cell(`${L("起始年", "From")} ▾`, <select value={f.from} disabled={!years.length} onChange={(e) => setF((x) => ({ ...x, from: e.target.value, to: x.to && Number(x.to) < Number(e.target.value) ? "" : x.to }))} aria-label="From year" data-testid="orw-from">{opt("", "—")}{years.map((y) => opt(String(y), y))}</select>, "pk")}
        {cell(`${L("结束年", "To")} ▾`, <select value={f.to} disabled={!f.from} onChange={(e) => set("to", e.target.value)} aria-label="To year" data-testid="orw-to">{opt("", L("同起始年", "same"))}{years.filter((y) => y >= Number(f.from)).map((y) => opt(String(y), y))}</select>, "pk")}
        {cell(`${L("分类", "Category")} ▾`, <select value={f.category} onChange={(e) => { setPartGuess(false); setF((x) => ({ ...x, category: e.target.value, part: "" })); }} aria-label="Category">{opt("", choose)}{catalog.map((c) => opt(c.id, both(c.nameZh, c.nameEn)))}</select>, "pk")}
        {cell(`${L("部件", "Part")} ▾${partGuess ? L("（已按名称识别）", " (found from the name)") : ""}`, <select value={f.part} disabled={!f.category} onChange={(e) => { setPartGuess(false); set("part", e.target.value); }} aria-label="Part">{opt("", f.category ? choose : L("先选分类", "Category first"))}{parts.map((p) => opt(p.nameEn, both(p.nameZh, p.nameEn)))}</select>, "pk")}
        {cell(`${L("位置", "Position")} ▾`, <select value={f.position} onChange={(e) => set("position", e.target.value)} aria-label="Position">{opt("", L("按名称", "from the name"))}{POSITIONS.map((p) => opt(p, both(POSITION_ZH[p], p)))}</select>, "pk")}
        {cell(`${L("照片", "Photos")} (${minPhotos}–4) · ${L("视频", "video")}${req.videoRequired ? "" : L("（选填）", " (optional)")}`, (
          <div style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
            {images.map((u, i) => (
              <button key={u} type="button" title={L("移除", "Remove")} onClick={() => setImages((x) => x.filter((_, k) => k !== i))} style={{ width: 36, height: 36, borderRadius: 7, border: `1px solid ${N.line}`, padding: 0, cursor: "pointer", background: `center/cover no-repeat url("${u.startsWith("http") ? u : `${API_BASE_URL}${u}`}")` }} aria-label={L(`移除照片 ${i + 1}`, `Remove photo ${i + 1}`)} />
            ))}
            {images.length < 4 && <label style={{ width: 36, height: 36, borderRadius: 7, border: "1.5px dashed #9AA6B2", display: "inline-flex", alignItems: "center", justifyContent: "center", color: N.muted, fontWeight: 800, cursor: "pointer" }} title={L("添加照片", "Add photos")}>+<input type="file" accept="image/*" multiple style={{ display: "none" }} onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} data-testid="orw-photos" /></label>}
            <label style={{ height: 36, padding: "0 8px", borderRadius: 7, border: video ? `1px solid ${N.green}` : "1.5px dashed #9AA6B2", display: "inline-flex", alignItems: "center", color: video ? N.green : N.muted, fontWeight: 800, fontSize: 12, cursor: "pointer" }} title={L("添加视频", "Add a video")}>{video ? "✓ ▶" : "▶"}<input type="file" accept="video/*" style={{ display: "none" }} onChange={(e) => { addVideo(e.target.files[0]); e.target.value = ""; }} /></label>
            {uploading > 0 && <span style={{ fontSize: 11.5, color: N.muted }}>{L("上传中…", "Uploading…")}</span>}
          </div>
        ), "w2")}
      </div></div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "12px 16px", flexWrap: "wrap" }}>
        <span style={{ flex: 1 }} />{/* patch-products-tidy: no checklist chips and no "Fill the ones marked" line (after saving, the message says what is missing) */}
        <button type="button" disabled={busy || uploading > 0} onClick={() => save(true)} style={btn(true)} data-testid="orw-save-again">{L("保存并添加下一个", "Save and add another")}</button>
        <button type="button" disabled={busy || uploading > 0} onClick={() => save(false)} style={btn(true)} data-testid="orw-save">{busy ? L("保存中…", "Saving…") : L("保存", "Save")}</button>
      </div>
      {error && <div role="alert" style={{ margin: "0 16px 14px", background: N.redBg, color: N.red, borderRadius: 10, padding: 10, fontSize: 13 }}>{error}</div>}
      {saved && (
        <div role="status" style={{ margin: "0 16px 14px", background: N.greenBg, color: N.green, borderRadius: 10, padding: 10, fontSize: 13, fontWeight: 700 }}>
          ✓ {saved.name}: {saved.status === "updated" ? L("已有同一 OE 和车型的商品，已更新价格和库存", "you already had it for this car: price and stock updated") : saved.status === "draft" ? L("已保存为草稿（在「未发布」中补全）", "saved as a draft (finish it in Not published)") : L("已提交审核", "sent for review")}{saved.car ? ` · ${saved.car}` : ""}
          {saved.warning && <div style={{ color: N.amber, fontWeight: 500 }}>{saved.warning}</div>}
        </div>
      )}
    </div>
  );
}
