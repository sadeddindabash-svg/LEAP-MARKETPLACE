// patch-supplier-search-logo: the top bar's search (this supplier's own products, orders and returns, as it types) and the photo menu
// (change logo / photo, company settings, language, sign out).
import React, { useState, useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { useSupplier } from "./supplierContext";
import { getStoredToken, SessionExpiredError, uploadProductImage, API_BASE_URL } from "./auth";

import { tx, tt, withLangs, localeOf, ENABLED_LANGS, LANG_NAMES } from "./i18n";
async function call(method, path, payload) {
  const response = await fetch(`${API_BASE_URL}/supplier${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
const src = (u) => (/^(https?:|data:|blob:)/.test(u) ? u : `${API_BASE_URL}${u.startsWith("/") ? "" : "/"}${u}`);
const useOutside = (open, ref, close) => useEffect(() => {
  if (!open) return undefined;
  const h = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
  document.addEventListener("mousedown", h);
  return () => document.removeEventListener("mousedown", h);
}, [open]); // eslint-disable-line react-hooks/exhaustive-deps

function Highlight({ text, q }) {
  const s = String(text || "");
  const i = q ? s.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return s;
  return <>{s.slice(0, i)}<mark style={{ background: "#FDE7A6", borderRadius: 3, padding: "0 1px", color: "inherit" }}>{s.slice(i, i + q.length)}</mark>{s.slice(i + q.length)}</>;
}
const ago = (t, lang) => {
  if (!t) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 60) return tx(lang, tt`${m} 分钟前`, tt`${m} min ago`);
  if (m < 48 * 60) return tx(lang, tt`${Math.round(m / 60)} 小时前`, tt`${Math.round(m / 60)} h ago`);
  return tx(lang, tt`${Math.round(m / 1440)} 天前`, tt`${Math.round(m / 1440)} d ago`);
};

/** The search box in the top bar. */
export function SupplierSearch() {
  const { t, lang } = useLang();
  const { onSearchGo, onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const zh = lang === "zh";
  const L = (a, b) => tx(lang, a, b);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef(null);
  const input = useRef(null);
  useOutside(open, box, () => setOpen(false));
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return undefined; }
    setBusy(true);
    const id = setTimeout(() => {
      call("GET", `/me/search?q=${encodeURIComponent(term)}`)
        .then((r) => { setRes(r); setActive(0); })
        .catch((err) => { if (err instanceof SessionExpiredError && onSessionExpired) onSessionExpired(); setRes({ products: [], orders: [], returns: [], error: err.message }); })
        .finally(() => setBusy(false));
    }, 250);
    return () => clearTimeout(id);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = res ? [
    ...res.products.map((p) => ({ kind: "product", id: p.id, p })),
    ...res.orders.map((o) => ({ kind: "order", subOrderId: o.subOrderId, o })),
    ...res.returns.map((r) => ({ kind: "return", id: r.id, r })),
  ] : [];
  const go = (hit) => { if (!hit) return; setOpen(false); setQ(""); if (input.current) input.current.blur(); if (onSearchGo) onSearchGo(hit); };
  const onKey = (e) => {
    if (e.key === "Escape") { setOpen(false); e.currentTarget.blur(); return; }
    if (!hits.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    if (e.key === "Enter") { e.preventDefault(); go(hits[active]); }
  };
  const statusName = (s) => (t.statusOrder && t.statusOrder[s]) || String(s || "").replace(/_/g, " ");
  const pill = (text, fg, bg) => <span style={{ ...font, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px", color: fg, background: bg, whiteSpace: "nowrap" }}>{text}</span>;
  const group = (label, n) => <div style={{ ...font, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted, padding: "10px 14px 4px" }}>{label} ({n})</div>;
  const term = q.trim();
  let i = -1;
  const row = (hit, children) => {
    i += 1; const idx = i;
    return (
      <div key={`${hit.kind}-${hit.id || hit.subOrderId}`} role="option" aria-selected={idx === active} onMouseEnter={() => setActive(idx)} onMouseDown={(e) => { e.preventDefault(); go(hit); }}
        style={{ ...font, display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", cursor: "pointer", fontSize: 13, color: C.ink, background: idx === active ? "#FFF8E5" : "transparent" }}>{children}</div>
    );
  };
  return (
    <div ref={box} style={{ position: "relative" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, height: 40, boxSizing: "border-box", background: open ? "#fff" : "rgba(255,255,255,0.08)", border: open ? `2px solid ${C.signal}` : "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: "0 12px", width: open ? 320 : 240, transition: "width 160ms ease" }}>
        <Search size={15} color={open ? C.muted : C.onNavyMuted} />
        <input ref={input} data-testid="supplier-search" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
          placeholder={t.searchPlaceholder} aria-label={t.searchPlaceholder} role="combobox" aria-expanded={open && term.length >= 2} data-leap-plain=""
          style={{ ...font, flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 12.5, color: open ? C.ink : "#fff" }} />
        {open && q && <button type="button" aria-label={L("清除", "Clear")} onMouseDown={(e) => { e.preventDefault(); setQ(""); }} style={{ border: "none", background: "none", color: C.muted, cursor: "pointer", fontSize: 14 }}>×</button>}
      </div>
      {open && term.length >= 2 && (
        <div role="listbox" data-testid="supplier-search-results" style={{ position: "absolute", insetInlineEnd: 0, top: 46, zIndex: 50, width: 380, maxHeight: 460, overflowY: "auto", background: "#fff", borderRadius: 14, boxShadow: "0 14px 40px rgba(11,49,70,0.25)", paddingBottom: 6 }}>
          {busy && !res && <div style={{ ...font, padding: 16, fontSize: 12.5, color: C.muted }}>{L("搜索中…", "Searching…")}</div>}
          {res && hits.length === 0 && <div style={{ ...font, padding: 16, fontSize: 12.5, color: C.muted }}>{res.error || L(tt`没有找到“${term}”`, tt`Nothing found for “${term}”`)}</div>}
          {res && res.products.length > 0 && group(L("商品", "Products"), res.products.length)}
          {res && res.products.map((p) => row({ kind: "product", id: p.id }, <>
            {p.photo ? <img src={src(p.photo)} alt="" style={{ width: 34, height: 34, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} /> : <span style={{ width: 34, height: 34, borderRadius: 8, background: "#EEF0F3", flexShrink: 0 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><Highlight text={zh && p.nameZh ? p.nameZh : p.name} q={term} /></div>
              <div style={{ fontSize: 11.5, color: C.muted }}>{p.oemNumber ? <>OEM <Highlight text={p.oemNumber} q={term} /> · </> : null}{L("库存", "stock")} {p.stock}</div>
            </div>
            {p.status !== "active" ? pill(p.status === "translating" ? L("审核中", "in review") : L("未上架", "not on sale"), C.muted, "#EEF0F3") : Number(p.stock) <= 0 ? pill(L("缺货", "out of stock"), C.red, "#FBE7E5") : null}
          </>))}
          {res && res.orders.length > 0 && group(L("订单", "Orders"), res.orders.length)}
          {res && res.orders.map((o) => row({ kind: "order", subOrderId: o.subOrderId }, <>
            <span style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 12.5 }}><Highlight text={o.orderId} q={term} /></span>
            <div style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><Highlight text={zh ? o.itemsZh : o.items} q={term} /> · {ago(o.placedAt, lang)}</div>
            {pill(statusName(o.status), o.status === "pending" ? "#8A5A00" : o.status === "cancelled" ? C.muted : "#1E7A4F", o.status === "pending" ? "#FFF1D6" : o.status === "cancelled" ? "#EEF0F3" : "#E3F4EA")}
          </>))}
          {res && res.returns.length > 0 && group(L("退货/售后", "Returns"), res.returns.length)}
          {res && res.returns.map((r) => row({ kind: "return", id: r.id }, <>
            <span style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 12.5 }}><Highlight text={r.id} q={term} /></span>
            <div style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><Highlight text={r.items} q={term} /> · {r.orderId}</div>
          </>))}
          {res && hits.length > 0 && <div style={{ ...font, borderTop: "1px solid #EEF0F3", marginTop: 6, padding: "8px 14px 2px", fontSize: 11, color: C.muted }}>{L("↑↓ 选择 · Enter 打开 · Esc 关闭", "↑↓ choose · Enter opens · Esc closes")}</div>}
        </div>
      )}
    </div>
  );
}

function LogoDialog({ onClose }) {
  const { lang } = useLang();
  const { profile, onProfileChanged, onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const L = (a, b) => tx(lang, a, b);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);
  const save = async (url) => {
    setBusy(true); setError(null);
    try { const r = await call("PUT", "/me/logo", { url }); if (onProfileChanged) onProfileChanged({ logoUrl: r.logoUrl }); onClose(); }
    catch (err) { if (err instanceof SessionExpiredError && onSessionExpired) return onSessionExpired(); setError(err.message); }
    finally { setBusy(false); }
  };
  const pick = async (file) => {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const form = new FormData(); form.append("image", file);
      const response = await fetch(`${API_BASE_URL}/uploads/product-image?purpose=logo`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}` }, body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || L("上传失败", "Upload failed"));
      await save(data.url);
    } catch (err) { setError(err.message); setBusy(false); }
  };
  const logo = profile && profile.logoUrl;
  const btn = (label, bg, color, onClick, testId, border = "none") => (
    <button type="button" data-testid={testId} disabled={busy} onClick={onClick} style={{ ...font, height: 38, padding: "0 14px", borderRadius: 9, border, background: busy ? "#E5E7EB" : bg, color, fontSize: 13, fontWeight: 800, cursor: busy ? "default" : "pointer" }}>{label}</button>
  );
  return (
    <div role="dialog" aria-modal="true" onMouseDown={onClose} style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(11,23,36,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onMouseDown={(e) => e.stopPropagation()} style={{ ...font, width: 420, maxWidth: "100%", background: "#fff", borderRadius: 14, padding: 20, fontSize: 13, lineHeight: 1.55, color: C.ink, boxShadow: "0 20px 50px rgba(11,49,70,0.3)" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: C.navy || "#0B3146" }}>{L("更换标志 / 头像", "Change logo / photo")}</div>
        <div style={{ display: "flex", gap: 14, alignItems: "center", margin: "14px 0" }}>
          <span style={{ width: 84, height: 84, borderRadius: "50%", flexShrink: 0, background: logo ? `center / cover no-repeat url("${src(logo)}")` : C.signal, color: C.onSignal, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30, fontWeight: 800 }}>{logo ? "" : ((profile && profile.name) || "?").charAt(0)}</span>
          <div style={{ color: C.muted, fontSize: 12.5 }}>{L("正方形图片，至少 200 × 200 像素（JPG、PNG、WebP）。显示在您的门户中，Leap 也能看到；买家看不到您的公司名称或标志。", "A square picture, at least 200 × 200 px (JPG, PNG, WebP). It is shown in your portal and to Leap; buyers never see your company name or logo.")}</div>
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; pick(f); }} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {btn(busy ? L("上传中…", "Uploading…") : L("选择图片", "Choose a picture"), C.signal, C.onSignal, () => fileRef.current && fileRef.current.click(), "logo-choose")}
          {logo && btn(L("移除", "Remove"), "#fff", C.ink, () => save(null), "logo-remove", `1px solid ${C.line}`)}
          {btn(L("取消", "Cancel"), "#fff", C.ink, onClose, "logo-cancel", `1px solid ${C.line}`)}
        </div>
        {error && <div role="alert" style={{ marginTop: 10, color: C.red, fontSize: 12.5 }}>{error}</div>}
      </div>
    </div>
  );
}

/** The photo and name in the top bar: a menu. */
export function AccountMenu() {
  const { t, lang, toggle, setLang } = useLang();
  const { profile, currentUser, onLogout, onGoPage } = useSupplier();
  const font = useBodyFont();
  const L = (a, b) => tx(lang, a, b);
  const [open, setOpen] = useState(false);
  const [logoOpen, setLogoOpen] = useState(false);
  const ref = useRef(null);
  useOutside(open, ref, () => setOpen(false));
  const name = profile ? profile.name : "";
  const logo = profile && profile.logoUrl;
  const avatar = (size) => (
    <span style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, background: logo ? `center / cover no-repeat url("${src(logo)}")` : C.signal, color: C.onSignal, boxShadow: "0 0 0 3px rgba(249,179,23,0.25)", display: "flex", alignItems: "center", justifyContent: "center", ...font, fontWeight: 800, fontSize: Math.round(size / 3) }}>{logo ? "" : (name.charAt(0) || "?")}</span>
  );
  const item = (label, onClick, color, testId) => (
    <button type="button" data-testid={testId} onClick={() => { setOpen(false); onClick(); }} style={{ ...font, display: "block", width: "100%", textAlign: "start", border: "none", background: "transparent", padding: "9px 14px", fontSize: 13, color: color || C.ink, cursor: "pointer" }}>{label}</button>
  );
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" data-testid="account-menu" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", padding: "3px 10px 3px 3px", borderRadius: 999, background: open ? "rgba(255,255,255,0.14)" : "transparent", border: "1px solid transparent" }}>
        <span style={{ position: "relative" }}>
          {avatar(38)}
          <span aria-hidden="true" style={{ position: "absolute", insetInlineEnd: -3, bottom: -3, width: 16, height: 16, borderRadius: "50%", background: "#fff", fontSize: 9, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 1px 3px rgba(0,0,0,0.3)" }}>📷</span>
        </span>
        <span style={{ textAlign: "start" }}>
          <span style={{ ...font, display: "block", fontSize: 12.5, fontWeight: 700, color: "#fff" }}><bdi>{name}</bdi></span>
          <span style={{ ...font, display: "block", fontSize: 10.5, color: C.onNavyMuted }}>{t.role} ▾</span>
        </span>
      </button>
      {open && (
        <div role="menu" style={{ position: "absolute", insetInlineEnd: 0, top: 50, zIndex: 50, width: 250, background: "#fff", borderRadius: 14, boxShadow: "0 14px 40px rgba(11,49,70,0.25)", padding: "6px 0" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 14px 10px", borderBottom: "1px solid #EEF0F3" }}>
            {avatar(44)}
            <div style={{ minWidth: 0 }}><div style={{ ...font, fontWeight: 800, fontSize: 13.5, color: C.ink }}><bdi>{name}</bdi></div><div style={{ ...font, fontSize: 11.5, color: C.muted, overflow: "hidden", textOverflow: "ellipsis" }}>{(currentUser && currentUser.email) || (profile && profile.contactEmail) || ""}</div></div>
          </div>
          {item(`📷 ${L("更换标志 / 头像", "Change logo / photo")}`, () => setLogoOpen(true), null, "menu-logo")}
          {item(`⚙ ${L("公司设置", "Company settings")}`, () => onGoPage && onGoPage("settings"), null, "menu-settings")}
          {ENABLED_LANGS.filter((l) => l !== lang).map((l) => <React.Fragment key={l}>{item(`🌐 ${LANG_NAMES[l]}`, () => (setLang ? setLang(l) : toggle && toggle()), null, `menu-lang-${l}`)}</React.Fragment>)}
          <div style={{ borderTop: "1px solid #EEF0F3", marginTop: 4 }} />
          {item(`↪ ${L("退出登录", "Sign out")}`, () => onLogout && onLogout(), C.red, "menu-logout")}
        </div>
      )}
      {logoOpen && <LogoDialog onClose={() => setLogoOpen(false)} />}
    </div>
  );
}
