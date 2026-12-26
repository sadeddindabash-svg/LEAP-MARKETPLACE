import React, { useEffect, useState } from "react";
import { BadgeCheck, Building2, Camera, MapPin, Phone, Store, Warehouse, X, Plus, LocateFixed, FileText, Check } from "lucide-react";
import { C, disp, mono, SHADOW, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import InfoTip from "./components/InfoTip";      // patch-supplier-info-tips
import { API_BASE_URL, getStoredToken, uploadProductImage, fetchMyVerification, saveMyVerification } from "./auth";

import { tx, tt, withLangs, localeOf } from "./i18n";
// patch-supplier-verification: Settings > Verification documents. What the supplier sends so Leap can trust it is a real shop or warehouse:
// the business license (photo, credit code, legal representative), photos of the premises (outside with the sign, inside with the stock),
// the location (address + map position), a contact person, and business details. Saved together with one button. Nothing here is shown to buyers.
const T = withLangs({
  zh: {
    intro: "请提交以下资料，以便 Leap 确认您是真实的店铺或仓库。资料仅供 Leap 审核，不会展示给买家。",
    progress: (n, m) => `已提交必填项 ${n} / ${m}`, complete: "必填资料已齐全，Leap 正在审核。", missingHead: "尚缺：",
    items: { license: "营业执照照片", creditCode: "统一社会信用代码", outsidePhotos: "门头照片", insidePhotos: "内部照片", location: "地址或定位" },
    premises: "经营场所类型", shop: "店铺", warehouse: "仓库", both: "店铺和仓库",
    licenseTitle: "营业执照", licensePhoto: "营业执照照片", licenseHint: "拍摄完整清晰的营业执照（至少 800 像素）。", upload: "上传照片", replace: "更换", uploading: "上传中…",
    creditCode: "统一社会信用代码（18 位）", creditCodeHint: "中国企业请填写 18 位代码；其他国家请填写营业登记号。", codeOk: "代码格式和校验位正确", codeBad: "校验位不匹配，请核对", legalRep: "法定代表人",
    photosTitle: "经营场所照片", outside: "门头照片（带招牌）", outsideHint: "从外面拍摄，能看到店名或公司招牌。", inside: "内部照片（货架 / 库存）", insideHint: "拍摄货架、库存或仓库内部。", max: (n) => `最多 ${n} 张`,
    locationTitle: "地址和定位", address: "详细地址", addressPh: "省、市、区、街道、门牌号", useMine: "使用我当前的位置", locating: "定位中…", locFail: "无法获取位置，请手动填写或粘贴地图链接。",
    lat: "纬度", lng: "经度", mapLink: "或粘贴地图链接（高德、百度、谷歌）", mapLinkPh: "粘贴链接后自动读取坐标", linkBad: "链接中没有找到坐标", pinSet: "已设定地图位置",
    contactTitle: "联系人", contactName: "姓名", contactRole: "职位", contactPhone: "手机号码", phoneHint: "Leap 可能会打电话核实。",
    businessTitle: "企业信息", yearFounded: "成立年份", staffCount: "员工人数", size: "场所面积（平方米）", brands: "主营品牌", categories: "主营类目", brandsPh: "例如：丰田、日产、现代", catsPh: "例如：刹车系统、滤清器",
    // patch-main-brands: chosen from Leap's vehicle brands, at most 10
    brandsSearch: "搜索品牌", brandsFull: "已选 10 个品牌", brandsHint: "最多选择 10 个您供应配件的汽车品牌。列表来自 Leap 的车辆品牌。", brandsFullHint: "您已选择 10 个品牌（上限）。删除一个才能添加其他品牌。",
    brandsNone: "没有找到该品牌", brandsTooMany: "主营品牌最多 10 个：请删除多余的品牌。", brandsRemove: "删除",
    catsSearch: "搜索类目", catsFull: "已选 20 个类目", catsHint: "最多选择 20 个您销售的配件类目。列表来自 Leap 的商品类目。", catsFullHint: "您已选择 20 个类目（上限）。删除一个才能添加其他类目。", catsNone: "没有找到该类目", catsTooMany: "主营类目最多 20 个：请删除多余的类目。", catsRemove: "删除", catsProducts: "件商品",      // patch-main-categories
    save: "保存", saving: "保存中…", saved: "已保存", optional: "选填", required: "必填",
    // patch-license-expiry
    licenseExpiry: "营业执照有效期至", licenseExpiryHint: "到期前 7 天我们会提醒您上传新的营业执照。", noExpiry: "我的营业执照长期有效（无到期日）",
    expiryNeeded: "请填写营业执照的到期日期，或勾选“长期有效”。", expiryPast: "这份营业执照已过期：请上传新的营业执照并填写新的到期日期。",
    licValid: (d) => `有效 · 还有 ${d} 天`, licSoon: (d) => `${d} 天后到期：请上传新的营业执照`, licToday: "今天到期：请上传新的营业执照",
    licExpired: (f) => `已过期 · 如不更新，店铺将于 ${f} 被冻结`, licOverdue: "已过期：请上传新的营业执照", licFrozen: "店铺因营业执照过期已被冻结：上传新的营业执照后，Leap 审核并解冻", licNoExpiry: "长期有效",
    // patch-supplier-lock
    lockTitle: "已通过 Leap 审核：您的资料已锁定",
    lockBody: "修改营业执照、信用代码、法定代表人、经营场所类型、地址、定位和照片，需要 Leap 审核通过。在此之前，已审核的资料继续有效，任何资料都不会被删除。已审核的照片不能删除，只能添加新照片。联系人和经营信息保存后立即生效。",
    pendingTitle: "等待 Leap 审核", pendingBody: (items, d) => `您申请修改：${items}（提交于 ${d}）。下方表单显示您的新版本；审核通过前，Leap 仍使用已审核的资料。`,
    cancelReq: "撤回此申请", cancelling: "撤回中…", rejTitle: "Leap 未接受您上次的修改", rejBody: (r) => `原因：${r}。已审核的资料保持不变，您可以修改后重新提交。`,
    apprTitle: "Leap 已通过您上次的修改", newVersion: "上传新版本", sentForApproval: "已提交，等待 Leap 审核",
    chg: { premisesType: "经营场所类型", licensePhotoUrl: "营业执照", creditCode: "信用代码", legalRepName: "法定代表人", addressText: "地址", location: "地图位置", licenseExpiresOn: "执照到期日", licenseNoExpiry: "执照到期日", photos: "照片" },
  },
  en: {
    intro: "Please send the following so Leap can confirm you are a real shop or warehouse. Only Leap sees these; they are never shown to buyers.",
    progress: (n, m) => `${n} of ${m} required items sent`, complete: "Every required item is here. Leap is reviewing them.", missingHead: "Still missing: ",
    items: { license: "license photo", creditCode: "credit code", outsidePhotos: "outside photo", insidePhotos: "inside photo", location: "address or map position" },
    premises: "Your premises", shop: "Shop", warehouse: "Warehouse", both: "Shop and warehouse",
    licenseTitle: "Business license", licensePhoto: "License photo", licenseHint: "The whole license, sharp and readable (at least 800 px).", upload: "Upload photo", replace: "Replace", uploading: "Uploading…",
    creditCode: "Unified Social Credit Code (18 characters)", creditCodeHint: "Companies in China: the 18-character code. Other countries: your business registration number.", codeOk: "Format and check character correct", codeBad: "The check character does not match: please check the code", legalRep: "Legal representative",
    photosTitle: "Photos of your premises", outside: "Outside (with your sign)", outsideHint: "From the street, with the shop or company name visible.", inside: "Inside (shelves / stock)", insideHint: "The shelves, the stock or the inside of the warehouse.", max: (n) => `up to ${n}`,
    locationTitle: "Address and location", address: "Full address", addressPh: "Province, city, district, street, number", useMine: "Use my current location", locating: "Finding you…", locFail: "Could not get your location: type it in, or paste a map link.",
    lat: "Latitude", lng: "Longitude", mapLink: "Or paste a map link (Amap, Baidu, Google)", mapLinkPh: "Paste a link and the position is read from it", linkBad: "No position found in this link", pinSet: "Map position set",
    contactTitle: "Contact person", contactName: "Name", contactRole: "Role", contactPhone: "Mobile number", phoneHint: "Leap may call to confirm.",
    businessTitle: "Business details", yearFounded: "Year founded", staffCount: "Number of staff", size: "Size of the premises (m²)", brands: "Main brands", categories: "Main categories", brandsPh: "e.g. Toyota, Nissan, Hyundai", catsPh: "e.g. Brakes, Filters",
    // patch-main-brands: chosen from Leap's vehicle brands, at most 10
    brandsSearch: "Search brands", brandsFull: "10 brands picked", brandsHint: "Pick up to 10 car brands you sell parts for. The list is Leap's vehicle brands.", brandsFullHint: "You've picked 10 brands, the most allowed. Remove one to add another.",
    brandsNone: "No brand found", brandsTooMany: "Main brands: at most 10. Remove the extra ones.", brandsRemove: "Remove",
    catsSearch: "Search categories", catsFull: "20 categories picked", catsHint: "Pick up to 20 part categories you sell. The list is Leap's categories.", catsFullHint: "You've picked 20 categories, the most allowed. Remove one to add another.", catsNone: "No category found", catsTooMany: "Main categories: at most 20. Remove the extra ones.", catsRemove: "Remove", catsProducts: "products",      // patch-main-categories
    save: "Save", saving: "Saving…", saved: "Saved", optional: "optional", required: "required",
    // patch-license-expiry
    licenseExpiry: "License valid until", licenseExpiryHint: "We remind you 7 days before it expires to upload the new license.", noExpiry: "My license has no expiry date",
    expiryNeeded: "Enter the license's expiry date, or tick \"My license has no expiry date\".", expiryPast: "This license has already expired: upload the new license and enter its new expiry date.",
    licValid: (d) => `Valid · ${d} days left`, licSoon: (d) => `Expires in ${d} days: upload the new license`, licToday: "Expires today: upload the new license",
    licExpired: (f) => `Expired · your store is frozen on ${f} unless you update it`, licOverdue: "Expired: upload the new license", licFrozen: "Your store is frozen because the license expired: upload the new one and Leap will check it and unfreeze", licNoExpiry: "No expiry date",
    // patch-supplier-lock
    lockTitle: "Approved by Leap: your documents are locked",
    lockBody: "Changes to the license, credit code, legal representative, premises type, address, location and photos are sent to Leap for approval. Until then your approved documents stay in force, and nothing is ever deleted. Approved photos cannot be removed, only added to. The contact person and business details save straight away.",
    pendingTitle: "Waiting for Leap's approval", pendingBody: (items, d) => `You asked to change: ${items} (sent ${d}). The form shows your new version; Leap keeps using the approved one until it is approved.`,
    cancelReq: "Cancel this request", cancelling: "Cancelling…", rejTitle: "Leap did not accept your last change", rejBody: (r) => `Reason: ${r}. Your approved documents stay as they were; you can correct it and send it again.`,
    apprTitle: "Leap approved your last change", newVersion: "Upload a new version", sentForApproval: "Sent to Leap for approval",
    chg: { premisesType: "premises type", licensePhotoUrl: "business license", creditCode: "credit code", legalRepName: "legal representative", addressText: "address", location: "map position", licenseExpiresOn: "license expiry date", licenseNoExpiry: "license expiry date", photos: "photos" },
  },
});
const MAX_PHOTOS = 6;
const EMPTY = { premisesType: "", licensePhotoUrl: null, creditCode: "", legalRepName: "", addressText: "", latitude: "", longitude: "", contactName: "", contactRole: "", contactPhone: "",
  yearFounded: "", staffCount: "", warehouseSizeM2: "", mainBrands: "", mainCategories: "", licenseExpiresOn: "", licenseNoExpiry: false, photos: { outside: [], inside: [] } };      // patch-license-expiry: the two license fields
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const src = (url) => (url && url.startsWith("http") ? url : `${API_BASE_URL}${url}`);

// China's credit code check character (the server checks the same; this is only for a quick hint while typing)
const USCC = "0123456789ABCDEFGHJKLMNPQRTUWXY"; const W = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28];
function codeCheck(raw) {
  const c = String(raw || "").toUpperCase().replace(/\s+/g, "");
  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(c)) return null;
  let s = 0; for (let i = 0; i < 17; i++) s += USCC.indexOf(c[i]) * W[i];
  return c[17] === USCC[(31 - (s % 31)) % 31];
}
// a position from a map link: "lat,lng" (Google ...@lat,lng / q=lat,lng), or Amap's "position=lng,lat" / "lnglat=lng,lat"
export function positionFromLink(link) {
  const s = String(link || "");
  let m = s.match(/(?:position|lnglat|location)=(-?\d{1,3}\.\d+),(-?\d{1,2}\.\d+)/i);
  if (m) return { latitude: Number(m[2]), longitude: Number(m[1]) };
  m = s.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/) || s.match(/[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/) || s.match(/(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
  if (m) return { latitude: Number(m[1]), longitude: Number(m[2]) };
  return null;
}

// patch-main-brands: Main brands, picked from Leap's vehicle brands (Vehicle data), at most 10. Saved as before: the names, separated by commas.
// Brands typed before (free text) are kept as chips, even if not in the list.
const MAX_BRANDS = 10;
export const splitBrands = (s) => { const out = []; for (const x of String(s || "").split(/[,，、;；]/).map((y) => y.trim()).filter(Boolean)) if (!out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x); return out; };
function BrandPicker({ value, onChange, lang, t, font }) {
  const [all, setAll] = useState(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const wrap = React.useRef(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/fitment/brands`).then((r) => (r.ok ? r.json() : [])).then((rows) => setAll(Array.isArray(rows) ? rows : [])).catch(() => setAll([]));
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const picked = splitBrands(value);
  const label = (b) => (lang === "zh" && b.nameZh) || (lang === "ar" && b.nameAr) || b.name;
  const shown = (name) => { const b = (all || []).find((x) => x.name.toLowerCase() === name.toLowerCase()); return b ? label(b) : name; };
  const has = (name) => picked.some((p) => p.toLowerCase() === name.toLowerCase());
  const full = picked.length >= MAX_BRANDS;
  const set = (list) => onChange(list.join(", "));
  const toggle = (name) => { if (has(name)) set(picked.filter((p) => p.toLowerCase() !== name.toLowerCase())); else if (!full) set([...picked, name]); };
  const ql = q.trim().toLowerCase();
  const list = (all || []).filter((b) => !ql || [b.name, b.nameZh, b.nameAr].some((n) => n && n.toLowerCase().includes(ql)));
  return (
    <div ref={wrap} data-testid="brand-picker" style={{ position: "relative", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ ...font, display: "block", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 5 }}>{t.brands}<span style={{ color: C.red, marginInlineStart: 3 }}>*</span></span>
        <span data-testid="brand-count" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: picked.length > MAX_BRANDS ? C.redInk : full ? C.amberInk : C.muted }}>{picked.length} / {MAX_BRANDS}</span>
      </div>
      <div onClick={() => setOpen(true)} style={{ ...font, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", minHeight: 40, boxSizing: "border-box", border: `1px solid ${picked.length > MAX_BRANDS ? C.red : open ? C.navy : C.lineStrong}`, borderRadius: 10, padding: "5px 8px", background: "#fff", cursor: "text" }}>
        {picked.map((p) => (
          <span key={p} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: C.navy, color: "#fff", borderRadius: 999, padding: "3px 4px 3px 10px", fontSize: 12, fontWeight: 700 }}>
            {shown(p)}
            <button type="button" aria-label={`${t.brandsRemove} ${p}`} onClick={(e) => { e.stopPropagation(); set(picked.filter((x) => x !== p)); }} style={{ border: "none", background: "transparent", color: C.signal, cursor: "pointer", padding: "0 3px", display: "flex" }}><X size={12} /></button>
          </span>
        ))}
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} disabled={full && !open} placeholder={full ? t.brandsFull : picked.length ? t.brandsSearch : t.brandsPh} aria-label={t.brands}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); if (e.key === "Enter") { e.preventDefault(); const first = list.find((b) => !has(b.name)); if (first && !full) { toggle(first.name); setQ(""); } } }}
          style={{ ...font, border: "none", outline: "none", flex: "1 1 120px", minWidth: 100, height: 28, fontSize: 13.5, background: "transparent", color: C.ink }} />
      </div>
      {open && (
        <div role="listbox" aria-multiselectable="true" style={{ position: "absolute", zIndex: 30, insetInlineStart: 0, insetInlineEnd: 0, top: "100%", marginTop: 4, maxHeight: 240, overflowY: "auto", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 8px 24px rgba(11,49,70,0.14)" }}>
          {all === null && <div style={{ ...font, padding: "9px 12px", fontSize: 12.5, color: C.muted }}>…</div>}
          {all !== null && list.length === 0 && <div style={{ ...font, padding: "9px 12px", fontSize: 12.5, color: C.muted }}>{t.brandsNone}</div>}
          {list.map((b) => {
            const on = has(b.name); const off = full && !on;
            return (
              <div key={b.id} role="option" aria-selected={on} aria-disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!off) { toggle(b.name); setQ(""); } }}
                style={{ ...font, display: "flex", alignItems: "center", gap: 9, padding: "8px 12px", fontSize: 13, fontWeight: on ? 800 : 500, color: off ? C.muted : C.ink, background: on ? C.goldTint : "#fff", cursor: off ? "default" : "pointer", borderBottom: `1px solid ${C.line}`, opacity: off ? 0.55 : 1 }}>
                <span style={{ width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${on ? C.gauge : C.lineStrong}`, background: on ? C.gauge : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{on && <Check size={11} color="#fff" />}</span>
                {b.photoUrl && <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt="" style={{ width: 20, height: 20, objectFit: "contain" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                {label(b)}{label(b) !== b.name && <span style={{ color: C.muted, fontWeight: 500 }}>{b.name}</span>}
              </div>
            );
          })}
        </div>
      )}
      <span style={{ ...font, display: "block", fontSize: 11.5, marginTop: 5, color: picked.length > MAX_BRANDS ? C.redInk : full ? C.amberInk : C.muted, fontWeight: full ? 700 : 500 }}>{picked.length > MAX_BRANDS ? t.brandsTooMany : full ? t.brandsFullHint : t.brandsHint}</span>
    </div>
  );
}

// patch-main-categories: Main categories, picked from Leap's categories (Vehicle data > Categories) with their photos, at most 20, like Main brands.
// Saved as before: the names, separated by commas. Categories typed before (free text) are kept as chips.
const MAX_CATEGORIES = 20;
function CategoryPicker({ value, onChange, lang, t, font }) {
  const [all, setAll] = useState(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const wrap = React.useRef(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/catalog/categories`).then((r) => (r.ok ? r.json() : [])).then((rows) => setAll(Array.isArray(rows) ? rows.map((c) => ({ id: c.id, name: c.nameEn || c.id, nameZh: c.nameZh, nameAr: c.nameAr, photoUrl: c.photoUrl, count: c.productCount })) : [])).catch(() => setAll([]));
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const picked = splitBrands(value);
  const label = (b) => (lang === "zh" && b.nameZh) || (lang === "ar" && b.nameAr) || b.name;
  const find = (name) => (all || []).find((x) => [x.id, x.name, x.nameZh, x.nameAr].some((y) => y && String(y).toLowerCase() === name.toLowerCase()));
  const shown = (name) => { const b = find(name); return b ? label(b) : name; };
  const has = (name) => picked.some((p) => p.toLowerCase() === name.toLowerCase());
  const full = picked.length >= MAX_CATEGORIES;
  const set = (list) => onChange(list.join(", "));
  const toggle = (name) => { if (has(name)) set(picked.filter((p) => p.toLowerCase() !== name.toLowerCase())); else if (!full) set([...picked, name]); };
  const ql = q.trim().toLowerCase();
  const list = (all || []).filter((b) => !ql || [b.name, b.nameZh, b.nameAr].some((n) => n && n.toLowerCase().includes(ql)));
  return (
    <div ref={wrap} data-testid="category-picker" style={{ position: "relative", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ ...font, display: "block", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 5 }}>{t.categories}<span style={{ color: C.red, marginInlineStart: 3 }}>*</span></span>
        <span data-testid="category-count" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: picked.length > MAX_CATEGORIES ? C.redInk : full ? C.amberInk : C.muted }}>{picked.length} / {MAX_CATEGORIES}</span>
      </div>
      <div onClick={() => setOpen(true)} style={{ ...font, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", minHeight: 40, boxSizing: "border-box", border: `1px solid ${picked.length > MAX_CATEGORIES ? C.red : open ? C.navy : C.lineStrong}`, borderRadius: 10, padding: "5px 8px", background: "#fff", cursor: "text" }}>
        {picked.map((p) => (
          <span key={p} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: C.navy, color: "#fff", borderRadius: 999, padding: "3px 4px 3px 10px", fontSize: 12, fontWeight: 700 }}>
            {(() => { const b = find(p); return b && b.photoUrl ? <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt="" style={{ width: 20, height: 20, borderRadius: "50%", background: "#fff", objectFit: "contain", marginInlineStart: -6 }} onError={(e) => { e.currentTarget.style.display = "none"; }} /> : null; })()}
            {shown(p)}
            <button type="button" aria-label={`${t.catsRemove} ${p}`} onClick={(e) => { e.stopPropagation(); set(picked.filter((x) => x !== p)); }} style={{ border: "none", background: "transparent", color: C.signal, cursor: "pointer", padding: "0 3px", display: "flex" }}><X size={12} /></button>
          </span>
        ))}
        <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} disabled={full && !open} placeholder={full ? t.catsFull : picked.length ? t.catsSearch : t.catsPh} aria-label={t.categories}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); if (e.key === "Enter") { e.preventDefault(); const first = list.find((b) => !has(b.name)); if (first && !full) { toggle(first.name); setQ(""); } } }}
          style={{ ...font, border: "none", outline: "none", flex: "1 1 120px", minWidth: 100, height: 28, fontSize: 13.5, background: "transparent", color: C.ink }} />
      </div>
      {open && (
        <div role="listbox" aria-multiselectable="true" style={{ position: "absolute", zIndex: 30, insetInlineStart: 0, insetInlineEnd: 0, top: "100%", marginTop: 4, maxHeight: 240, overflowY: "auto", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 8px 24px rgba(11,49,70,0.14)" }}>
          {all === null && <div style={{ ...font, padding: "9px 12px", fontSize: 12.5, color: C.muted }}>…</div>}
          {all !== null && list.length === 0 && <div style={{ ...font, padding: "9px 12px", fontSize: 12.5, color: C.muted }}>{t.catsNone}</div>}
          {list.map((b) => {
            const on = has(b.name); const off = full && !on;
            return (
              <div key={b.id} role="option" aria-selected={on} aria-disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (!off) { toggle(b.name); setQ(""); } }}
                style={{ ...font, display: "flex", alignItems: "center", gap: 9, padding: "8px 12px", fontSize: 13, fontWeight: on ? 800 : 500, color: off ? C.muted : C.ink, background: on ? C.goldTint : "#fff", cursor: off ? "default" : "pointer", borderBottom: `1px solid ${C.line}`, opacity: off ? 0.55 : 1 }}>
                <span style={{ width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${on ? C.gauge : C.lineStrong}`, background: on ? C.gauge : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{on && <Check size={11} color="#fff" />}</span>
                {b.photoUrl && <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt="" style={{ width: 26, height: 26, borderRadius: 6, objectFit: "contain" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                {label(b)}{label(b) !== b.name && <span style={{ color: C.muted, fontWeight: 500 }}>{b.name}</span>}
                {b.count != null && <span style={{ marginInlineStart: "auto", color: C.muted, fontWeight: 500, fontSize: 11.5 }}>{b.count} {t.catsProducts}</span>}
              </div>
            );
          })}
        </div>
      )}
      <span style={{ ...font, display: "block", fontSize: 11.5, marginTop: 5, color: picked.length > MAX_CATEGORIES ? C.redInk : full ? C.amberInk : C.muted, fontWeight: full ? 700 : 500 }}>{picked.length > MAX_CATEGORIES ? t.catsTooMany : full ? t.catsFullHint : t.catsHint}</span>
    </div>
  );
}

export default function VerificationPage() {
  const { lang } = useLang();
  const t = T[lang];
  const font = useBodyFont();
  const [form, setForm] = useState(EMPTY);
  const [server, setServer] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [uploading, setUploading] = useState(null);      // "license" | "outside" | "inside"
  const [locating, setLocating] = useState(false);
  const [linkNote, setLinkNote] = useState(null);
  // patch-supplier-lock: once approved, changes to the documents wait for Leap; approved photos cannot be removed
  const [sentNote, setSentNote] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const cancelRequest = async () => {
    setCancelling(true); setError(null);
    try {
      const r = await fetch(`${API_BASE_URL}/supplier-changes/me/verification`, { method: "DELETE", headers: { Authorization: `Bearer ${getStoredToken()}` } });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || `Error ${r.status}`);
      fill(body); setSavedAt(null); setSentNote(false);
    } catch (e) { setError(e.message); } finally { setCancelling(false); }
  };

  const fill = (d0) => {
    setServer(d0);
    // patch-supplier-lock: a change waiting for Leap: the form shows the new version (what is in force stays in `server`)
    const d = d0.pendingChange && d0.pendingChange.requested ? { ...d0, ...d0.pendingChange.requested } : d0;
    setForm({ ...EMPTY, ...Object.fromEntries(Object.entries(d).filter(([k]) => k in EMPTY).map(([k, v]) => [k, v === null ? (k === "licensePhotoUrl" ? null : "") : (typeof v === "number" ? String(v) : v)])), photos: d.photos || { outside: [], inside: [] } });
  };
  useEffect(() => { fetchMyVerification(getStoredToken()).then(fill).catch((e) => setLoadError(e.message)); }, []);
  const set = (k) => (e) => { setSavedAt(null); setForm((f) => ({ ...f, [k]: e.target.value })); };

  const upload = async (where, file) => {
    if (!file) return;
    setUploading(where); setError(null); setSavedAt(null);
    try {
      const { url } = await uploadProductImage(getStoredToken(), file);
      setForm((f) => (where === "license" ? { ...f, licensePhotoUrl: url } : { ...f, photos: { ...f.photos, [where]: [...f.photos[where], url].slice(0, MAX_PHOTOS) } }));
    } catch (e) { setError(e.message); } finally { setUploading(null); }
  };
  const removePhoto = (kind, i) => { setSavedAt(null); setForm((f) => ({ ...f, photos: { ...f.photos, [kind]: f.photos[kind].filter((_, j) => j !== i) } })); };
  const useMyLocation = () => {
    if (!navigator.geolocation) { setLinkNote(t.locFail); return; }
    setLocating(true); setLinkNote(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); setSavedAt(null); setForm((f) => ({ ...f, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) })); },
      () => { setLocating(false); setLinkNote(t.locFail); }, { enableHighAccuracy: true, timeout: 15000 });
  };
  const fromLink = (e) => {
    const pos = positionFromLink(e.target.value);
    if (!e.target.value.trim()) { setLinkNote(null); return; }
    if (!pos) { setLinkNote(t.linkBad); return; }
    setLinkNote(t.pinSet); setSavedAt(null);
    setForm((f) => ({ ...f, latitude: pos.latitude.toFixed(6), longitude: pos.longitude.toFixed(6) }));
  };
  const save = async () => {
    // patch-license-expiry: the date (or "no expiry date") is needed with the license; a date already passed only if it is the saved one
    if (form.licensePhotoUrl && !form.licenseNoExpiry && !form.licenseExpiresOn) { setError(t.expiryNeeded); return; }
    if (splitBrands(form.mainBrands).length > MAX_BRANDS) { setError(t.brandsTooMany); return; }      // patch-main-brands
    if (splitBrands(form.mainCategories).length > MAX_CATEGORIES) { setError(t.catsTooMany); return; }      // patch-main-categories
    if (!form.licenseNoExpiry && form.licenseExpiresOn && form.licenseExpiresOn < todayIso() && form.licenseExpiresOn !== server.licenseExpiresOn) { setError(t.expiryPast); return; }
    setSaving(true); setError(null);
    try {
      const payload = { ...form, premisesType: form.premisesType || null, licenseExpiresOn: form.licenseNoExpiry ? null : (form.licenseExpiresOn || null), licenseNoExpiry: Boolean(form.licenseNoExpiry) };
      const saved = await saveMyVerification(getStoredToken(), payload);
      fill(saved);
      setSavedAt(Date.now());
      setSentNote(Boolean(saved.pendingChange));      // patch-supplier-lock
      try { window.dispatchEvent(new CustomEvent("leap:license-saved", { detail: saved.license || null })); } catch { /* old browser */ }      // patch-license-expiry: the banner at the top
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  };

  // what is there, from the form as it is now (the server says the same after Save)
  const filled = (k) => String(form[k] == null ? "" : form[k]).trim() !== "";      // patch-verify-contact-required
  const has = { license: Boolean(form.licensePhotoUrl), creditCode: Boolean(String(form.creditCode).trim()), outsidePhotos: form.photos.outside.length > 0, insidePhotos: form.photos.inside.length > 0, location: Boolean((form.latitude !== "" && form.longitude !== "") || String(form.addressText).trim()),
    // patch-verify-contact-required: the contact person and the business details are required too (every field)
    contact: ["contactName", "contactRole", "contactPhone"].every(filled),
    business: ["yearFounded", "staffCount", "warehouseSizeM2", "mainCategories"].every(filled) && splitBrands(form.mainBrands).length > 0 };
  const keys = Object.keys(has);
  const sentN = keys.filter((k) => has[k]).length;
  const check = codeCheck(form.creditCode);
  const lat = Number(form.latitude), lng = Number(form.longitude);
  const hasPin = form.latitude !== "" && form.longitude !== "" && Number.isFinite(lat) && Number.isFinite(lng);

  const card = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, boxShadow: SHADOW.card, padding: 18 };
  const label = { ...font, display: "block", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 5 };
  const input = { ...font, width: "100%", boxSizing: "border-box", height: 40, border: `1px solid ${C.lineStrong}`, borderRadius: 10, padding: "0 12px", fontSize: 13.5, color: C.ink, background: "#fff" };
  const head = (Icon, title, req, info = null) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <span style={{ width: 34, height: 34, borderRadius: 10, background: C.navy, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={17} color={C.signal} /></span>
      <span style={{ ...disp, fontSize: 15.5, fontWeight: 800, color: C.ink }}>{title}</span>
      {info && <InfoTip text={info} />}      {/* patch-supplier-info-tips */}
      <span style={{ ...font, fontSize: 11, fontWeight: 800, color: req ? C.amberInk : C.muted, background: req ? C.amberBg : "#EEF0F3", borderRadius: 999, padding: "2px 9px" }}>{req ? t.required : t.optional}</span>
    </div>
  );
  // patch-verify-contact-required: the contact person and business fields are required: a red * and an amber border while empty
  const REQ_FIELDS = ["contactName", "contactRole", "contactPhone", "yearFounded", "staffCount", "warehouseSizeM2", "mainCategories"];
  const field = (k, lab, ph, extra = {}) => (
    <label style={{ display: "block", minWidth: 0 }}>
      <span style={label}>{lab}{REQ_FIELDS.includes(k) && <span style={{ color: C.red, marginInlineStart: 3 }}>*</span>}</span>
      <input value={form[k]} onChange={set(k)} placeholder={ph} aria-label={lab} aria-required={REQ_FIELDS.includes(k) || undefined} style={REQ_FIELDS.includes(k) && !String(form[k] == null ? "" : form[k]).trim() ? { ...input, borderColor: C.amber } : input} {...extra} />
    </label>
  );
  const photoTile = (url, onRemove, big = false) => (
    <div key={url} style={{ position: "relative", width: big ? 200 : 110, height: big ? 140 : 110, borderRadius: 12, overflow: "hidden", border: `1px solid ${C.line}`, background: C.canvas, flexShrink: 0 }}>
      <img src={src(url)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      {onRemove && <button type="button" onClick={onRemove} aria-label="Remove" style={{ position: "absolute", top: 6, insetInlineEnd: 6, width: 24, height: 24, borderRadius: "50%", border: "none", background: "rgba(7,32,47,0.75)", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}><X size={13} /></button>}
    </div>
  );
  const addTile = (where, text, big = false) => (
    <label style={{ ...font, width: big ? 200 : 110, height: big ? 140 : 110, borderRadius: 12, border: `2px dashed ${C.lineStrong}`, background: C.surfaceHigh, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, cursor: uploading ? "default" : "pointer", color: C.muted, fontSize: 12, fontWeight: 700, flexShrink: 0, textAlign: "center", padding: 6, boxSizing: "border-box" }}>
      {uploading === where ? t.uploading : <><Plus size={18} color={C.navy} />{text}</>}
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploading)} onChange={(e) => { upload(where, e.target.files?.[0]); e.target.value = ""; }} style={{ display: "none" }} />
    </label>
  );

  if (loadError) return <div role="alert" style={{ ...font, ...card, color: C.redInk, background: C.redBg }}>{loadError}</div>;
  if (!server) return <div style={{ ...font, fontSize: 13, color: C.muted, padding: 12 }}>…</div>;
  const locked = Boolean(server.locked);      // patch-supplier-lock
  const approvedPhoto = (url) => locked && server.approvedPhotos && (server.approvedPhotos.outside.includes(url) || server.approvedPhotos.inside.includes(url));
  const when = (at) => (at ? new Date(at).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" }) : "");
  const chgList = (list) => [...new Set((list || []).map((k) => t.chg[k] || k))].join(lang === "zh" ? "、" : ", ");
  const strip = (bg, fg, border, title, bodyText, action = null, testid = undefined) => (
    <div data-testid={testid} role="status" style={{ ...font, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: bg, color: fg, border: `1px solid ${border}`, borderRadius: 12, padding: "12px 16px", fontSize: 12.5, lineHeight: 1.6 }}>
      <div style={{ flex: "1 1 360px", minWidth: 0 }}><b style={{ fontSize: 13.5 }}>{title}</b><div>{bodyText}</div></div>
      {action}
    </div>
  );

  return (
    <div data-testid="verification-page" style={{ display: "flex", flexDirection: "column", gap: 16, flex: 1, minWidth: 0, maxWidth: 1240 }}>
      {/* patch-supplier-lock: locked once approved; the waiting change; the last decision */}
      {locked && server.pendingChange && strip(C.amberBg, C.amberInk, "#F0D9A8", `⏳ ${t.pendingTitle}`, t.pendingBody(chgList(server.pendingChange.changed), when(server.pendingChange.updatedAt || server.pendingChange.createdAt)),
        <button type="button" onClick={cancelRequest} disabled={cancelling} style={{ ...font, height: 34, padding: "0 14px", borderRadius: 9, border: `1px solid ${C.amberInk}`, background: "#fff", color: C.amberInk, fontSize: 12.5, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{cancelling ? t.cancelling : t.cancelReq}</button>, "lock-pending")}
      {locked && !server.pendingChange && server.lastDecision && server.lastDecision.status === "rejected" && strip(C.redBg, C.redInk, "#F2C4BF", `✕ ${t.rejTitle}`, t.rejBody(server.lastDecision.reason || ""), null, "lock-rejected")}
      {locked && !server.pendingChange && server.lastDecision && server.lastDecision.status === "approved" && strip(C.gaugeBg, C.gaugeInk, "#BFE5CC", `✓ ${t.apprTitle}`, chgList(server.lastDecision.changed), null, "lock-approved")}
      {locked && (
        <div data-testid="lock-note" style={{ ...font, display: "flex", gap: 12, alignItems: "flex-start", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)`, color: "#fff", borderRadius: 12, padding: "12px 16px" }}>
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1.2 }}>🔒</span>
          <div style={{ minWidth: 0 }}><div style={{ fontSize: 13.5, fontWeight: 800, color: C.signal }}>{t.lockTitle}</div><div style={{ fontSize: 12.5, color: C.onNavyMuted, marginTop: 3, lineHeight: 1.6 }}>{t.lockBody}</div></div>
        </div>
      )}
      {/* where it stands */}
      <div style={{ ...card, padding: 0, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 18px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft} 140%)` }}>
          <BadgeCheck size={26} color={C.signal} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...disp, fontSize: 16, fontWeight: 800, color: "#fff", display: "flex", alignItems: "center", gap: 8 }}>{sentN === keys.length ? t.complete : t.progress(sentN, keys.length)}<InfoTip dark text={t.intro} /></div>      {/* patch-supplier-info-tips */}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "12px 18px" }}>
          {keys.map((k) => (
            <span key={k} style={{ ...font, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: has[k] ? C.gaugeInk : C.amberInk, background: has[k] ? C.gaugeBg : C.amberBg, borderRadius: 999, padding: "4px 11px" }}>
              {has[k] ? <Check size={12} /> : <span style={{ width: 6, height: 6, borderRadius: "50%", background: C.amber }} />}{({ ...t.items, contact: t.contactTitle, business: t.businessTitle })[k]}
            </span>
          ))}
        </div>
      </div>

      {/* patch-verification-2col: the sections in two columns, both ending at the same line (the last box of each column fills it); they stack on a narrow window */}
      <div data-testid="verification-columns" style={{ display: "flex", gap: 16, alignItems: "stretch", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          {/* the premises type */}
          <div style={card}>
            <span style={label}>{t.premises}</span>
            <div data-premises="" style={{ display: "flex", gap: 10, flexWrap: "nowrap" }}>      {/* patch-supplier-info-tips: the 3 choices in one row */}
              {[["shop", t.shop, Store], ["warehouse", t.warehouse, Warehouse], ["both", t.both, Building2]].map(([v, text, Icon]) => (
                <button key={v} type="button" aria-pressed={form.premisesType === v} onClick={() => { setSavedAt(null); setForm((f) => ({ ...f, premisesType: v })); }}
                  style={{ ...font, flex: "1 1 0", minWidth: 0, maxWidth: 220, justifyContent: "center", display: "inline-flex", alignItems: "center", gap: 8, height: 42, padding: "0 16px", borderRadius: 12, border: `1.5px solid ${form.premisesType === v ? C.signal : C.line}`, background: form.premisesType === v ? C.goldTint : "#fff", color: C.ink, fontSize: 13.5, fontWeight: 800, cursor: "pointer" }}>
                  <Icon size={16} color={C.navy} /> {text}
                </button>
              ))}
            </div>
          </div>

          {/* the license */}
          <div style={card}>
            {head(FileText, t.licenseTitle, true, `${t.licenseHint}\n${t.licenseExpiryHint}`)}
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "flex-start" }}>
              <div>
                <span style={label}>{t.licensePhoto}</span>
                <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
                  {form.licensePhotoUrl ? photoTile(form.licensePhotoUrl, locked ? null : () => { setSavedAt(null); setForm((f) => ({ ...f, licensePhotoUrl: null })); }, true) : addTile("license", t.upload, true)}      {/* patch-supplier-lock: once approved, only a new version */}
                  {form.licensePhotoUrl && (
                    <label style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.torque, cursor: "pointer" }}>
                      {uploading === "license" ? t.uploading : locked ? t.newVersion : t.replace}
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { upload("license", e.target.files?.[0]); e.target.value = ""; }} style={{ display: "none" }} />
                    </label>
                  )}
                </div>
              </div>
              <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 12 }}>
                <label style={{ display: "block" }}>
                  <span style={label}>{t.creditCode}</span>
                  <input value={form.creditCode} onChange={set("creditCode")} placeholder="91440101MA5XXXXXXX" aria-label={t.creditCode} style={{ ...input, ...mono, textTransform: "uppercase", letterSpacing: "0.04em", borderColor: check === false ? C.red : undefined }} />
                  <span style={{ ...font, display: "block", fontSize: 11.5, marginTop: 5, color: check === true ? C.gaugeInk : check === false ? C.redInk : C.muted, fontWeight: check === null ? 500 : 700 }}>
                    {check === true ? `✓ ${t.codeOk}` : check === false ? `⚠ ${t.codeBad}` : t.creditCodeHint}
                  </span>
                </label>
                {field("legalRepName", `${t.legalRep} (${t.optional})`, "")}
                {/* patch-license-expiry: until when the license is valid (reminder 7 days before; frozen 10 days after it expires) */}
                <div data-testid="license-expiry">
                  <span style={label}>{t.licenseExpiry} <span style={{ color: C.red }}>*</span></span>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <input type="date" value={form.licenseNoExpiry ? "" : form.licenseExpiresOn} disabled={form.licenseNoExpiry} min={server.licenseExpiresOn && server.licenseExpiresOn < todayIso() ? server.licenseExpiresOn : todayIso()} max="2100-12-31"
                      onChange={set("licenseExpiresOn")} aria-label={t.licenseExpiry}
                      style={{ ...input, ...mono, width: 190, opacity: form.licenseNoExpiry ? 0.5 : 1, borderColor: !form.licenseNoExpiry && form.licensePhotoUrl && !form.licenseExpiresOn ? C.amber : undefined }} />
                    {(() => {
                      const L = server.license;
                      const same = !form.licenseNoExpiry && form.licenseExpiresOn === (server.licenseExpiresOn || "") && !server.licenseNoExpiry;
                      if (!L || L.status === "none" || (!same && !(form.licenseNoExpiry && server.licenseNoExpiry))) return null;
                      const [txt, fg, bg] = L.status === "no_expiry" ? [t.licNoExpiry, C.gaugeInk, C.gaugeBg]
                        : L.status === "valid" ? [t.licValid(L.daysLeft), C.gaugeInk, C.gaugeBg]
                        : L.status === "soon" ? [L.daysLeft === 0 ? t.licToday : t.licSoon(L.daysLeft), C.amberInk, C.amberBg]
                        : L.status === "frozen" ? [t.licFrozen, C.redInk, C.redBg]
                        : [L.overdue ? t.licOverdue : t.licExpired(new Date(`${L.freezeOn}T00:00:00`).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" })), C.redInk, C.redBg];
                      return <span data-testid="license-state" style={{ ...font, fontSize: 12, fontWeight: 800, color: fg, background: bg, borderRadius: 999, padding: "5px 11px", lineHeight: 1.4 }}>{txt}</span>;
                    })()}
                  </div>
                  <label style={{ ...font, display: "inline-flex", alignItems: "center", gap: 8, marginTop: 8, fontSize: 12.5, fontWeight: 600, color: C.ink, cursor: "pointer" }}>
                    <input type="checkbox" checked={Boolean(form.licenseNoExpiry)} onChange={(e) => { const on = e.target.checked; setSavedAt(null); setForm((f) => ({ ...f, licenseNoExpiry: on })); }} style={{ width: 16, height: 16, accentColor: C.navy }} />
                    {t.noExpiry}
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* patch-verify-swap-boxes: the business details in the left column (where the contact person was); it fills the column, so it ends on the same line as Address and location */}
          <div data-testid="business-details" style={{ ...card, flex: 1 }}>
            {head(Building2, t.businessTitle, true)}      {/* patch-verify-contact-required */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12 }}>
                {field("yearFounded", t.yearFounded, "2012", { inputMode: "numeric" })}
                {field("staffCount", t.staffCount, "25", { inputMode: "numeric" })}
                {field("warehouseSizeM2", t.size, "800", { inputMode: "numeric" })}
              </div>
              <CategoryPicker value={form.mainCategories} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainCategories: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-categories */}
              <BrandPicker value={form.mainBrands} onChange={(v) => { setSavedAt(null); setForm((f) => ({ ...f, mainBrands: v })); }} lang={lang} t={t} font={font} />      {/* patch-main-brands */}
            </div>
          </div>

        </div>
        <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          {/* the premises photos */}
          <div style={card}>
            {head(Camera, t.photosTitle, true)}
            {[["outside", t.outside, t.outsideHint], ["inside", t.inside, t.insideHint]].map(([kind, title, hint]) => (
              <div key={kind} style={{ marginBottom: kind === "outside" ? 16 : 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ ...font, fontSize: 13.5, fontWeight: 800, color: C.ink }}>{title}</span>
                  <InfoTip text={hint} />
                  <span style={{ ...font, fontSize: 11.5, color: C.muted }}>{t.max(MAX_PHOTOS)}</span>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                  {form.photos[kind].map((url, i) => photoTile(url, approvedPhoto(url) ? null : () => removePhoto(kind, i)))}      {/* patch-supplier-lock: approved photos stay */}
                  {form.photos[kind].length < MAX_PHOTOS && addTile(kind, t.upload)}
                </div>
              </div>
            ))}
          </div>

          {/* the location */}
          <div style={{ ...card, flex: 1, display: "flex", flexDirection: "column" }}>      {/* patch-verify-swap-boxes: the map fills the box */}
            {head(MapPin, t.locationTitle, true)}
            <label style={{ display: "block", marginBottom: 12 }}>
              <span style={label}>{t.address}</span>
              <textarea value={form.addressText} onChange={set("addressText")} placeholder={t.addressPh} aria-label={t.address} rows={2} style={{ ...input, height: "auto", padding: "10px 12px", resize: "vertical", lineHeight: 1.5 }} />
            </label>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
              <button type="button" onClick={useMyLocation} disabled={locating} style={{ ...font, display: "inline-flex", alignItems: "center", gap: 7, height: 40, padding: "0 14px", borderRadius: 10, border: `1px solid ${C.navy}`, background: C.navy, color: "#fff", fontSize: 13, fontWeight: 800, cursor: locating ? "default" : "pointer" }}>
                <LocateFixed size={15} color={C.signal} /> {locating ? t.locating : t.useMine}
              </button>
              <div style={{ width: 130 }}>{field("latitude", t.lat, "23.129110", { inputMode: "decimal", style: { ...input, ...mono } })}</div>
              <div style={{ width: 130 }}>{field("longitude", t.lng, "113.264385", { inputMode: "decimal", style: { ...input, ...mono } })}</div>
              <label style={{ display: "block", flex: "1 1 240px", minWidth: 0 }}>
                <span style={label}>{t.mapLink}</span>
                <input onChange={fromLink} placeholder={t.mapLinkPh} aria-label={t.mapLink} style={input} />
              </label>
            </div>
            {linkNote && <div style={{ ...font, fontSize: 12, fontWeight: 700, color: linkNote === t.pinSet ? C.gaugeInk : C.amberInk, marginTop: 8 }}>{linkNote}</div>}
            {hasPin && (      /* patch-pin-card: no outside map on the page (OpenStreetMap's needs WebGL and is slow in China): the pin, and buttons that open it in a map app */
              <div data-testid="pin-card" style={{ ...font, flex: "1 1 220px", minHeight: 220, marginTop: 12, borderRadius: 12, border: `1px solid ${C.line}`, background: `linear-gradient(160deg, ${C.canvas}, #fff)`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 18, gap: 10 }}>
                <span style={{ width: 52, height: 52, borderRadius: "50%", background: C.navy, display: "grid", placeItems: "center" }}><MapPin size={26} color={C.signal} /></span>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{lang === "tr" ? "Konumunuz ayarlandı" : lang === "ar" ? "تم تحديد موقعك" : tx(lang, "已设置您的位置", "Your position is set")}</div>
                <div data-testid="pin-coords" style={{ ...mono, fontSize: 14, fontWeight: 700, color: C.navy }}>{lat.toFixed(6)}, {lng.toFixed(6)}</div>
                {form.addressText && <div style={{ fontSize: 12, color: C.muted, maxWidth: 420, lineHeight: 1.45 }}>{form.addressText}</div>}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
                  {[["高德 Amap", `https://uri.amap.com/marker?position=${lng},${lat}&coordinate=wgs84&callnative=0`], ["百度 Baidu", `https://api.map.baidu.com/marker?location=${lat},${lng}&title=Leap&content=Leap&coord_type=wgs84&output=html&src=leap`], ["Google", `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`]].map(([name, href]) => (
                    <a key={name} data-testid="pin-open" href={href} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", height: 34, padding: "0 13px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", color: C.navy, fontSize: 12.5, fontWeight: 800, textDecoration: "none" }}>{name} ↗</a>
                  ))}
                </div>
                <div style={{ fontSize: 11.5, color: C.muted }}>{lang === "tr" ? "İğneyi kontrol etmek için bir harita açın (yeni sekmede)." : lang === "ar" ? "افتح خريطة للتحقق من الدبوس (في تبويب جديد)." : tx(lang, "打开地图核对位置（在新标签页中打开）。", "Open a map to check the pin (opens in a new tab).")}</div>
              </div>
            )}
            {!hasPin && (
              <div data-testid="map-empty" style={{ ...font, flex: "1 1 220px", minHeight: 220, marginTop: 12, borderRadius: 12, border: `1.5px dashed ${C.lineStrong}`, background: C.canvas, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 16, fontSize: 12.5, fontWeight: 600, color: C.muted }}>
                <span><MapPin size={22} color={C.muted} style={{ display: "block", margin: "0 auto 6px" }} />{lang === "tr" ? "Haritada görmek için konumunuzu kullanın veya bir harita bağlantısı yapıştırın." : lang === "ar" ? "استخدم موقعي أو الصق رابط خريطة لرؤية موقعك على الخريطة." : tx(lang, "点击“使用我的位置”或粘贴地图链接，即可在地图上看到您的位置。", "Use my location or paste a map link to see your place on the map.")}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* patch-verify-swap-boxes: the contact person, the width of both columns (where the business details were) */}
      <div data-testid="contact-person" style={card}>
        {head(Phone, t.contactTitle, true, t.phoneHint)}      {/* patch-verify-contact-required */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          {field("contactName", t.contactName, "")}
          {field("contactRole", t.contactRole, "")}
          {field("contactPhone", t.contactPhone, "+86 138 0000 0000", { inputMode: "tel" })}
        </div>
      </div>

      {/* save */}
      <div style={{ position: "sticky", bottom: 0, zIndex: 5, paddingBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, background: C.navy, borderRadius: 14, padding: "12px 14px 12px 18px", boxShadow: "0 10px 30px rgba(7,32,47,0.3)" }}>
          <span style={{ ...font, flex: 1, fontSize: 13, fontWeight: 700, color: error ? "#FFB4AC" : savedAt ? "#8FE0BE" : "#fff" }}>{error || (savedAt ? `✓ ${sentNote ? t.sentForApproval : t.saved}` : t.progress(sentN, keys.length))}</span>
          <button type="button" onClick={save} disabled={saving || Boolean(uploading)} style={{ ...font, height: 42, padding: "0 26px", borderRadius: 10, border: `1px solid ${C.signalDark}`, background: saving ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 14, fontWeight: 800, cursor: saving ? "default" : "pointer", boxShadow: SHADOW.goldRaised }}>
            {saving ? t.saving : t.save}
          </button>
        </div>
      </div>
    </div>
  );
}
