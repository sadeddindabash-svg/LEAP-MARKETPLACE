import React, { useEffect, useMemo, useRef, useState } from "react";      // patch-rise-motion: + useEffect, useRef
import { reduceMotion, riseCards, hoverCss } from "./riseMotion";      // patch-rise-motion
import { Search, Check, X, AlertTriangle, Store, SlidersHorizontal } from "lucide-react";      // patch-supplier-phone-header-filters: SlidersHorizontal
import { useScreen } from "./responsive";      // patch-supplier-phone-header-filters
import { C, mono } from "./theme";

const SYMBOLS = { CNY: "¥", SAR: "SAR ", TRY: "₺" };      // patch-supplier-currency: the price in the supplier's own currency
import { fixMoneyDeep } from "./money";
import { tx, tt, withLangs, localeOf } from "./i18n";
// patch-supplier-product-cards: Products (All / Low stock) as cards (the same look as the admin's product cards), with filters:
// search (name or OEM number), sort, status, stock, category, part, car brand and a price range. Every product of the supplier is
// already loaded, so the filters work in the page and update at once. The price is the supplier's own price (RMB).

const TEXT = withLangs({
  en: {
    search: "Search by name or OEM number…", sort: "Sort", status: "Status", stock: "Stock", category: "Category", part: "Part", car: "Car brand", price: "Price ¥",
    min: "min", max: "max", all: "All", clear: "Clear filters", clearPicked: "Clear",      // patch-products-select-tabs
    statuses: { all: "All", active: "Live", translating: "In review", rejected: "Rejected", inactive: "Hidden" },
    notVisible: "Approved · not visible yet", notVisibleWhy: "Leap is setting the shipping size for this part. It shows to buyers as soon as that is done: nothing to do on your side.",      // patch-supplier-lists-light
    stocks: { all: "All", in: "In stock", low: "Low", out: "Out" },
    sorts: { newest: "Newest first", oldest: "Oldest first", name: "Name", priceUp: "Price: low to high", priceDown: "Price: high to low", stockUp: "Stock: low to high" },
    showing: (n, total) => `Showing ${n} of ${total}`, selectShown: "Select all shown", edit: "Edit", fits: "Fits", more: (n) => `+${n} more`,
    inStock: (n) => `${n} in stock`, outOfStock: "Out of stock", rejected: "Rejected", none: "No products yet.", noMatch: "No product matches these filters.",
  },
  zh: {
    search: "按名称或 OEM 编号搜索…", sort: "排序", status: "状态", stock: "库存", category: "类别", part: "配件", car: "车型品牌", price: "价格 ¥",
    min: "最低", max: "最高", all: "全部", clear: "清除筛选", clearPicked: "清除",
    statuses: { all: "全部", active: "上架中", translating: "审核中", rejected: "已拒绝", inactive: "已下架" },
    notVisible: "已通过 · 暂未展示", notVisibleWhy: "Leap 正在为此配件设置运输尺寸，设置完成后买家即可看到，您无需操作。",      // patch-supplier-lists-light
    stocks: { all: "全部", in: "有货", low: "偏低", out: "缺货" },
    sorts: { newest: "最新优先", oldest: "最早优先", name: "名称", priceUp: "价格：从低到高", priceDown: "价格：从高到低", stockUp: "库存：从少到多" },
    showing: (n, total) => `显示 ${total} 个中的 ${n} 个`, selectShown: "全选当前结果", edit: "编辑", fits: "适配", more: (n) => `+${n} 更多`,
    inStock: (n) => `${n} 件库存`, outOfStock: "缺货", rejected: "已拒绝", none: "暂无商品", noMatch: "没有符合筛选条件的商品",
  },
});

// patch-supplier-more-fixes: products buyers can see carry a green "Live" badge
/** patch-supplier-badges-angled: a thin band at 45 degrees across the photo's top corner (corner: "left" | "right"); the photo box must clip (overflow hidden). */
export function CornerRibbon({ text, color, corner = "left", testId }) {
  const left = corner === "left";
  return (
    <span data-testid={testId} style={{ position: "absolute", top: 0, [left ? "left" : "right"]: 0, width: 84, height: 84, overflow: "hidden", pointerEvents: "none", zIndex: 2 }}>
      <span style={{ position: "absolute", top: 16, [left ? "left" : "right"]: -30, width: 120, transform: `rotate(${left ? -45 : 45}deg)`, textAlign: "center", background: color, color: "#fff",
        fontSize: 11, fontWeight: 800, lineHeight: "14px", padding: "3px 0", whiteSpace: "nowrap", boxShadow: "0 2px 4px rgba(0,0,0,0.25)" }}>{text}</span>
    </span>
  );
}
const LIVE_TEXT = { zh: "在售", en: "Live", tr: "Yayında", ar: "معروض" };
const STATUS_LOOK = {
  active: [C.gaugeInk, C.gaugeBg], translating: [C.amberInk, C.amberBg], rejected: [C.redInk, C.redBg], inactive: [C.muted, "#EEF0F3"],
};
export const statusOf = (p) => (p.rejected ? "rejected" : p.status);
// patch-moderation-everything: a new price or category on a live product waits for Leap (buyers see the current one); or Leap's "no" and why
export function pendingChangeText(c, lang, sym = "¥") {
  if (!c) return null;
  const zh = lang === "zh";
  if (c.status === "rejected") return zh ? `Leap 未批准您的修改：${c.reason || ""}` : `Leap did not approve your change: ${c.reason || ""}`;
  const parts = [];
  if (c.price) parts.push(zh ? `新价格 ${sym}${c.price.to} 待 Leap 批准（买家仍看到 ${sym}${c.price.from}）` : `New price ${sym}${c.price.to} waits for Leap (buyers see ${sym}${c.price.from})`);
  if (c.classification) parts.push(zh ? `新的分类和部件类型待 Leap 批准` : `New category and part wait for Leap`);
  return parts.join(" · ");
}
const thresholdOf = (p) => (p.lowStockThreshold == null ? 5 : Number(p.lowStockThreshold));
export const stockOf = (p) => (Number(p.stockQuantity) <= 0 ? "out" : Number(p.stockQuantity) < thresholdOf(p) ? "low" : "in");

/** "Changan CS55 · 2020–2024" and how many other cars it fits. */
export function fitsSummary(fitment) {
  const groups = new Map();
  for (const f of fitment || []) {
    const key = [f.brand, f.model].filter(Boolean).join(" ");
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    if (f.year) groups.get(key).push(Number(f.year));
  }
  if (groups.size === 0) return null;
  const [name, years] = [...groups.entries()][0];
  const lo = years.length ? Math.min(...years) : null;
  const hi = years.length ? Math.max(...years) : null;
  return { first: lo == null ? name : `${name} · ${lo === hi ? lo : `${lo}–${hi}`}`, more: groups.size - 1 };
}

const money = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pill = (label, color, bg) => <span style={{ fontSize: 11, fontWeight: 800, color, background: bg, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{label}</span>;

function Seg({ label, value, options, onChange, font }) {
  return (
    <span data-pb-seg="" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>      {/* patch-supplier-phone-fixes */}
      <span style={{ ...font, fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: "0.05em", textTransform: "uppercase" }}>{label}</span>
      <span role="group" aria-label={label} style={{ display: "inline-flex", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 999, padding: 3, gap: 2 }}>
        {options.map(([id, text, count]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
            style={{ ...font, border: "none", cursor: "pointer", padding: "5px 11px", borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", background: value === id ? C.navy : "transparent", color: value === id ? "#fff" : C.muted }}>
            {text}{count != null && <b style={{ fontWeight: 800, opacity: 0.7, marginInlineStart: 4 }}>{count}</b>}
          </button>
        ))}
      </span>
    </span>
  );
}

function Pick({ label, value, onChange, options, font, allText }) {
  const on = value !== "";
  return (
    <label style={{ ...font, display: "inline-flex", alignItems: "center", gap: 6, height: 34, boxSizing: "border-box", padding: "0 6px 0 12px", borderRadius: 999, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : "#fff", color: on ? "#fff" : C.ink, fontSize: 12, fontWeight: 700 }}>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
        style={{ ...font, border: "none", outline: "none", background: "transparent", color: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer", maxWidth: 170 }}>
        <option value="" style={{ color: C.ink }}>{allText}</option>
        {options.map(([id, text]) => <option key={id} value={id} style={{ color: C.ink }}>{text}</option>)}
      </select>
    </label>
  );
}

export default function ProductBrowser({ query = null, onQueryChange = null, products, lang, categoryById, partZhByKey, selectedIds, setSelectedIds, onEdit, apiBase, reasonsText = (p) => (p.rejectionReasons || []).join(", "), bulkAction = null, selectable = false, belowFilters = null }) {      // patch-filters-first: belowFilters = a box shown under the filter box      // patch-products-select-tabs: ticking only where it leads to an action (Export, Bulk edit)      // patch-bulk-edit-in-filters: bulkAction
  // patch-rise-motion: when the page or a tab opens (a new list), the cards on the screen rise one after another
  const gridRef = useRef(null);
  const listKey = (products || []).slice(0, 4).map((p) => p.id).join("|");
  useEffect(() => {
    if (!listKey || reduceMotion() || !gridRef.current) return;
    riseCards(gridRef.current.querySelectorAll("[data-testid=supplier-product-card]"), 0);      // patch-rise-slow: the slow & smooth gap
  }, [listKey]);
  const L = fixMoneyDeep(TEXT[lang]);      // patch-supplier-currency: the price filter in the supplier's currency
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Manrope', 'Noto Sans SC', sans-serif") };
  // patch-products-layout: the search box is in the header, beside the tabs (query / onQueryChange from the page)
  const [qOwn, setQOwn] = useState("");
  const q = query != null ? query : qOwn;
  const setQ = onQueryChange || setQOwn;
  const [sort, setSort] = useState("newest");
  const [status, setStatus] = useState("all");
  const [stock, setStock] = useState("all");
  const phone = useScreen() === "phone";      // patch-supplier-phone-header-filters: on a phone the filters open as their own screen
  const [sheet, setSheet] = useState(false);
  const [category, setCategory] = useState("");
  const [part, setPart] = useState("");
  const [brand, setBrand] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");

  const catName = (id) => { const c = categoryById[id]; return c ? (lang === "zh" ? c.nameZh || c.nameEn : (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn) : id || "—"; };
  const partName = (p) => (lang === "zh" && partZhByKey[`${p.category}|${p.part}`]) || p.part || "";
  const nameOf = (p) => (lang === "zh" ? p.nameZh || p.name : p.name || p.nameZh) || "—";

  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))].map((id) => [id, catName(id)]).sort((a, b) => a[1].localeCompare(b[1])), [products, categoryById, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const parts = useMemo(() => {
    const seen = new Map();
    for (const p of products) if (p.part && (!category || p.category === category)) seen.set(p.part, partName(p));
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [products, category, partZhByKey, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const brands = useMemo(() => [...new Set(products.flatMap((p) => (p.fitment || []).map((f) => f.brand)).filter(Boolean))].sort().map((b) => [b, b]), [products]);

  const needle = q.trim().toLowerCase();
  const lo = priceMin === "" ? null : Number(priceMin);
  const hi = priceMax === "" ? null : Number(priceMax);
  // every filter but the status (so the status counts show what each status would give)
  const base = products.filter((p) => {
    if (needle && ![p.name, p.nameZh, p.oemNumber].some((s) => s && String(s).toLowerCase().includes(needle))) return false;
    if (stock !== "all" && stockOf(p) !== stock) return false;
    if (category && p.category !== category) return false;
    if (part && p.part !== part) return false;
    if (brand && !(p.fitment || []).some((f) => f.brand === brand)) return false;
    if (lo != null && !Number.isNaN(lo) && Number(p.price) < lo) return false;
    if (hi != null && !Number.isNaN(hi) && Number(p.price) > hi) return false;
    return true;
  });
  const count = (s) => base.filter((p) => statusOf(p) === s).length;
  const shown = base.filter((p) => status === "all" || statusOf(p) === status).sort((a, b) => {
    if (sort === "name") return nameOf(a).localeCompare(nameOf(b));
    if (sort === "priceUp") return Number(a.price) - Number(b.price);
    if (sort === "priceDown") return Number(b.price) - Number(a.price);
    if (sort === "stockUp") return Number(a.stockQuantity) - Number(b.stockQuantity);
    const t = (p) => new Date(p.createdAt || 0).getTime();
    return sort === "oldest" ? t(a) - t(b) : t(b) - t(a);
  });
  const filtered = needle || stock !== "all" || status !== "all" || category || part || brand || priceMin !== "" || priceMax !== "";
  const clear = () => { setQ(""); setStatus("all"); setStock("all"); setCategory(""); setPart(""); setBrand(""); setPriceMin(""); setPriceMax(""); };
  const allShownPicked = shown.length > 0 && shown.every((p) => selectedIds.has(p.id));
  const toggle = (id) => setSelectedIds((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const priceInput = (value, set, label) => (
    <input type="number" min="0" inputMode="decimal" aria-label={`${L.price} ${label}`} placeholder={label} value={value} onChange={(e) => set(e.target.value)}
      style={{ ...font, width: 70, height: 26, border: `1px solid ${C.line}`, borderRadius: 7, padding: "0 7px", fontSize: 12, boxSizing: "border-box" }} />
  );
  // patch-products-no-filters: the filter box (status, stock, category, part, car brand, price, sort) is not shown on any Products tab; the tabs and the search choose
  const SHOW_FILTERS = false;
  const row = { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" };
  const sep = { ...row, marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${C.line}` };

  return (
    <div data-testid="supplier-product-browser">
      {phone && (SHOW_FILTERS || query == null) && (() => {      /* patch-supplier-phone-header-filters: one row: (own search) + Filter (with how many are on) + Sort */
        const F = { zh: ["筛选", "筛选商品", "显示", "个商品", "清除全部"], en: ["Filter", "Filter products", "Show", "products", "Clear all"], tr: ["Filtre", "Ürünleri filtrele", "Göster:", "ürün", "Tümünü temizle"], ar: ["تصفية", "تصفية المنتجات", "عرض", "منتج", "مسح الكل"] }[lang] || null;
        const on = [status !== "all", stock !== "all", Boolean(category), Boolean(part), Boolean(brand), priceMin !== "" || priceMax !== ""].filter(Boolean).length;
        return (
          <div data-testid="pb-filter-bar" style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 8, marginBottom: 10 }}>
            {query == null && (
              <span style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", background: "#fff", flex: 1, minWidth: 0 }}>
                <Search size={14} color={C.muted} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: "none", outline: "none", background: "none", width: "100%", minWidth: 0, color: C.ink }} />
              </span>
            )}
            {SHOW_FILTERS && <button type="button" data-testid="pb-filter-open" onClick={() => setSheet(true)} aria-label={(F || ["Filter"])[0]}
              style={{ ...font, flex: "none", display: "inline-flex", alignItems: "center", gap: 6, height: 40, padding: "0 14px", borderRadius: 10, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : "#fff", color: on ? "#fff" : C.ink, fontSize: 13.5, fontWeight: 800, cursor: "pointer" }}>
              <SlidersHorizontal size={16} />{(F || ["Filter"])[0]}
              {on > 0 && <b style={{ minWidth: 18, height: 18, borderRadius: 999, background: C.signal, color: C.navy, fontSize: 11, display: "inline-grid", placeItems: "center", padding: "0 5px", boxSizing: "border-box" }}>{on}</b>}
            </button>}
            {query != null && (
              <span data-pb-bar-sort="" style={{ marginInlineStart: "auto", minWidth: 0 }}>
                <Pick label={L.sort} value={sort === "newest" ? "" : sort} onChange={(v) => setSort(v || "newest")} font={font} allText={L.sorts.newest} options={Object.entries(L.sorts).filter(([id]) => id !== "newest")} />
              </span>
            )}
          </div>
        );
      })()}
      {SHOW_FILTERS && (
      <div data-pb-filters={phone ? (sheet ? "open" : "closed") : undefined} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 14 }}>
        {phone && sheet && (
          <div data-pb-sheet-head="" style={{ position: "sticky", top: 0, zIndex: 2, display: "flex", flexWrap: "nowrap", alignItems: "center", gap: 10, padding: "14px 0", margin: "0 0 4px", background: "#fff", borderBottom: `1px solid ${C.line}` }}>
            <b style={{ ...font, flex: 1, fontSize: 18, fontWeight: 900, color: C.ink }}>{({ zh: "筛选商品", tr: "Ürünleri filtrele", ar: "تصفية المنتجات" })[lang] || "Filter products"}</b>
            <button type="button" aria-label="×" onClick={() => setSheet(false)} style={{ width: 36, height: 36, border: "none", background: C.canvas, borderRadius: 10, display: "grid", placeItems: "center", cursor: "pointer" }}><X size={18} color={C.ink} /></button>
          </div>
        )}
        {query == null && (
        <div data-pb-search="" style={row}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, height: 38, boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", width: 360, maxWidth: "100%" }}>
            <Search size={14} color={C.muted} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: "none", outline: "none", background: "none", fontSize: 12.5, width: "100%", color: C.ink }} />
          </span>
          <span style={{ marginInlineStart: "auto", display: "none" }}>
            <Pick label={L.sort} value={sort === "newest" ? "" : sort} onChange={(v) => setSort(v || "newest")} font={font} allText={L.sorts.newest}
              options={Object.entries(L.sorts).filter(([id]) => id !== "newest")} />
          </span>
        </div>
        )}
        <div data-pb-segs="" style={query == null ? sep : row}>
          <Seg label={L.status} value={status} onChange={setStatus} font={font}
            options={[["all", L.statuses.all, base.length], ...["active", "translating", "rejected", "inactive"].map((s) => [s, L.statuses[s], count(s)])]} />
          <Seg label={L.stock} value={stock} onChange={setStock} font={font} options={["all", "in", "low", "out"].map((s) => [s, L.stocks[s]])} />
          {bulkAction && <span style={{ marginInlineStart: "auto" }}>{bulkAction}</span>}
        </div>
        <div data-pb-picks="" style={sep}>
          <Pick label={L.category} value={category} onChange={(v) => { setCategory(v); setPart(""); }} options={categories} font={font} allText={L.all} />
          <Pick label={L.part} value={part} onChange={setPart} options={parts} font={font} allText={L.all} />
          <Pick label={L.car} value={brand} onChange={setBrand} options={brands} font={font} allText={L.all} />
          <span data-pb-price="" style={{ ...font, display: "inline-flex", alignItems: "center", gap: 6, height: 34, boxSizing: "border-box", padding: "0 8px 0 12px", borderRadius: 999, border: `1px solid ${priceMin !== "" || priceMax !== "" ? C.navy : C.line}`, background: "#fff", fontSize: 12, fontWeight: 700, color: C.ink }}>
            {L.price} {priceInput(priceMin, setPriceMin, L.min)} – {priceInput(priceMax, setPriceMax, L.max)}
          </span>
          {filtered && <button type="button" onClick={clear} style={{ ...font, display: "inline-flex", alignItems: "center", gap: 4, border: "none", background: "none", color: C.torque, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}><X size={13} /> {L.clear}</button>}
          <span data-pb-sort="" style={{ marginInlineStart: "auto" }}>      {/* patch-products-layout: Sort beside the filters */}
            <Pick label={L.sort} value={sort === "newest" ? "" : sort} onChange={(v) => setSort(v || "newest")} font={font} allText={L.sorts.newest}
              options={Object.entries(L.sorts).filter(([id]) => id !== "newest")} />
          </span>
        </div>
        {phone && sheet && (
          <div data-pb-sheet-foot="" style={{ position: "sticky", bottom: 0, display: "flex", flexWrap: "nowrap", gap: 8, padding: "12px 0 4px", marginTop: 14, background: "#fff", borderTop: `1px solid ${C.line}` }}>
            <button type="button" onClick={clear} style={{ ...font, flex: 1, height: 46, borderRadius: 10, border: `1.5px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 14, fontWeight: 800, cursor: "pointer" }}>{({ zh: "清除全部", tr: "Tümünü temizle", ar: "مسح الكل" })[lang] || "Clear all"}</button>
            <button type="button" data-testid="pb-filter-apply" onClick={() => setSheet(false)} style={{ ...font, flex: 2, height: 46, borderRadius: 10, border: "none", background: C.signal, color: C.onSignal, fontSize: 14, fontWeight: 800, cursor: "pointer" }}>{({ zh: `显示 ${shown.length} 个商品`, tr: `${shown.length} ürünü göster`, ar: `عرض ${shown.length} منتج` })[lang] || `Show ${shown.length} products`}</button>
          </div>
        )}
      </div>
      )}
      {!SHOW_FILTERS && query == null && !phone && (      /* patch-products-no-filters: a page without the header search keeps its own search box (a phone has it in its own bar) */
        <div data-pb-search="" style={{ ...row, marginBottom: 14 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, height: 38, boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", width: 360, maxWidth: "100%", background: "#fff" }}>
            <Search size={14} color={C.muted} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} style={{ ...font, border: "none", outline: "none", background: "none", fontSize: 12.5, width: "100%" }} />
          </span>
        </div>
      )}
      {belowFilters && <div data-testid="products-below-filters" style={{ marginBottom: 12 }}>{belowFilters}</div>}      {/* patch-filters-first: the filter box is always the first box */}

      <div style={{ ...font, display: "flex", alignItems: "center", gap: 12, marginBottom: 10, fontSize: 12.5, fontWeight: 700, color: C.muted }}>
        <span data-testid="products-showing">{L.showing(shown.length, products.length)}</span>
        {!SHOW_FILTERS && bulkAction && <span data-testid="products-bulk-action">{bulkAction}</span>}      {/* patch-products-no-filters: Bulk edit moves beside the count */}
        {selectable && shown.length > 0 && (
          <label style={{ marginInlineStart: "auto", display: "inline-flex", alignItems: "center", gap: 6, color: C.ink, cursor: "pointer" }}>
            <input type="checkbox" checked={allShownPicked}
              onChange={(e) => setSelectedIds((prev) => { const next = new Set(prev); shown.forEach((p) => (e.target.checked ? next.add(p.id) : next.delete(p.id))); return next; })} />
            {L.selectShown}
          </label>
        )}
        {selectable && selectedIds.size > 0 && (
          <button type="button" data-testid="products-clear-picked" onClick={() => setSelectedIds(new Set())} style={{ ...font, border: `1px solid ${C.lineStrong}`, background: "#fff", borderRadius: 8, padding: "3px 10px", fontSize: 12, fontWeight: 700, color: C.ink, cursor: "pointer" }}>{L.clearPicked}</button>
        )}
      </div>

      {shown.length === 0 && (
        <div style={{ ...font, padding: 32, textAlign: "center", fontSize: 13, color: C.muted, border: `1px dashed ${C.lineStrong}`, borderRadius: 12, background: "#fff" }}>{products.length === 0 ? L.none : L.noMatch}</div>
      )}
      <style>{hoverCss("[data-testid=supplier-product-card]")}</style>      {/* patch-rise-motion: lift + gold edge on hover */}
      <div ref={gridRef} data-testid="supplier-product-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 14 }}>      {/* patch-product-cards-70: was 270px */}
        {shown.map((p) => {
          const st = statusOf(p);
          const look = STATUS_LOOK[st] || [C.muted, "#EEF0F3"];
          const picked = selectable && selectedIds.has(p.id);
          const fits = fitsSummary(p.fitment);
          const sk = stockOf(p);
          const img = p.images && p.images[0];
          return (
            <div key={p.id} data-testid="supplier-product-card" onClick={selectable ? () => toggle(p.id) : undefined} style={{ cursor: selectable ? "pointer" : undefined, position: "relative", display: "flex", flexDirection: "column", background: `linear-gradient(135deg, ${C.navyDeep}, ${C.navy} 55%, ${C.navySoft})`, color: "#C9D6E0", borderRadius: 14, border: `1px solid ${picked ? C.signal : C.navyDeep}`, boxShadow: picked ? `0 0 0 2px ${C.signal}, 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)` : "0 1px 3px rgba(11,49,70,0.12), 0 3px 6px rgba(11,49,70,0.2), 0 10px 24px rgba(11,49,70,0.18)" }}>      {/* patch-product-cards-navy: the Overview boxes' navy */}
              <div style={{ position: "relative", aspectRatio: "1 / 1", background: C.canvas, borderRadius: 10, margin: "10px 10px 0", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {img ? <img src={img.startsWith("http") ? img : `${apiBase}${img}`} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <Store size={28} color={C.muted} />}
                <span style={{ position: "absolute", insetInlineStart: 10, bottom: 8 }} title={p.hiddenFromBuyers ? (L.notVisibleWhy || "Leap is setting the shipping size for this part.") : undefined} data-testid={p.hiddenFromBuyers ? "not-visible-yet" : undefined}>{p.hiddenFromBuyers ? pill(L.notVisible || "Approved · not visible yet", "#8A5A12", "#FDF3E1") : st === "active" ? null : pill(L.statuses[st] || st, look[0], look[1])}</span>      {/* patch-supplier-lists-light */}
                {/* patch-supplier-badges-angled: Live is a green band across the photo's top corner (the other corner when the card has a tick box there) */}
                {st === "active" && !p.hiddenFromBuyers && <CornerRibbon testId="live-badge" text={LIVE_TEXT[lang] || LIVE_TEXT.en} color="#1E9D6B" corner={(lang === "ar") === Boolean(selectable) ? "left" : "right"} />}
                {p.oemNumber && <span style={{ ...mono, position: "absolute", insetInlineEnd: 10, bottom: 8, maxWidth: "58%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 10.5, fontWeight: 800, color: "#fff", background: "rgba(7,32,47,0.72)", borderRadius: 6, padding: "2px 7px" }}>{p.oemNumber}</span>}
              </div>
              {selectable && <label title={nameOf(p)} onClick={(e) => e.stopPropagation()} style={{ position: "absolute", insetInlineStart: 18, top: 18, width: 22, height: 22, borderRadius: 7, boxSizing: "border-box", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", background: picked ? C.signal : "rgba(255,255,255,0.95)", border: `1.5px solid ${picked ? C.signalDark : C.lineStrong}`, boxShadow: "0 1px 3px rgba(0,0,0,0.12)" }}>
                <input type="checkbox" aria-label={nameOf(p)} checked={picked} onChange={() => toggle(p.id)} style={{ position: "absolute", opacity: 0, width: "100%", height: "100%", margin: 0, cursor: "pointer" }} />
                {picked && <Check size={14} color={C.onSignal} strokeWidth={3} />}
              </label>}
              <div style={{ ...font, padding: "10px 12px", flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: "#fff", lineHeight: 1.3, overflowWrap: "anywhere" }}>{nameOf(p)}</div>
                <div style={{ fontSize: 11.5, color: C.onNavyMuted, marginTop: 4, lineHeight: 1.4 }}>{catName(p.category)}{partName(p) ? ` / ${partName(p)}` : ""}</div>
                {fits && <div style={{ display: "inline-block", maxWidth: "100%", marginTop: 6, fontSize: 11, color: "#CFE0FA", background: "rgba(156,195,240,0.16)", borderRadius: 6, padding: "2px 7px", lineHeight: 1.45, boxSizing: "border-box" }}>{L.fits}: {fits.first}{fits.more > 0 ? ` ${L.more(fits.more)}` : ""}</div>}
                {st === "rejected" && (p.rejectionNote || (p.rejectionReasons && p.rejectionReasons.length > 0)) && (
                  <div style={{ display: "flex", gap: 4, alignItems: "flex-start", marginTop: 6, fontSize: 11, color: "#FFB4AC" }}><AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 1 }} /><span>{L.rejected}: {[reasonsText(p), p.rejectionNote].filter(Boolean).join(" · ")}</span></div>
                )}
                {p.pendingChange && (      /* patch-moderation-everything */
                  <div data-testid="pending-change" style={{ marginTop: 6, fontSize: 11, lineHeight: 1.4, borderRadius: 6, padding: "3px 7px", color: p.pendingChange.status === "rejected" ? "#FFB4AC" : "#FFE3A3", background: p.pendingChange.status === "rejected" ? "rgba(192,54,44,0.18)" : "rgba(249,179,23,0.16)" }}>
                    {p.pendingChange.status === "rejected" ? "✕ " : "⏳ "}{pendingChangeText(p.pendingChange, lang, SYMBOLS[p.currencyCode] || "¥")}
                  </div>
                )}
              </div>
              <div style={{ ...font, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "9px 12px", borderTop: "1px solid rgba(255,255,255,0.1)", background: "rgba(0,0,0,0.12)", borderRadius: "0 0 14px 14px" }}>
                <span style={{ fontSize: 14.5, fontWeight: 800, color: "#fff", whiteSpace: "nowrap", flex: "1 0 100%" }}>{SYMBOLS[p.currencyCode] || "$"}{money(p.price)} <span style={{ fontSize: 10.5, color: C.onNavyMuted }}>{p.currencyCode === "CNY" ? "RMB" : p.currencyCode}</span></span>
                <span>{sk === "out" ? pill(L.outOfStock, C.redInk, C.redBg) : pill(L.inStock(p.stockQuantity), sk === "low" ? C.amberInk : C.gaugeInk, sk === "low" ? C.amberBg : C.gaugeBg)}</span>
                {onEdit && <button type="button" onClick={(e) => { e.stopPropagation(); onEdit(p); }} style={{ ...font, marginInlineStart: "auto", height: 30, padding: "0 14px", borderRadius: 8, border: "none", background: C.signal, fontSize: 12, fontWeight: 800, color: C.onSignal, cursor: "pointer" }}>{L.edit}</button>}      {/* patch-products-tidy: no Edit button where the cards only tick (Export) */}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
