import React, { useEffect, useRef, useState } from "react";
import { PackageSearch, Check } from "lucide-react";
import { C, body, disp, mono } from "./theme";
import { usePhotoPass, withPass } from "./PhotoMark";
import { sideOfZh, SIDE_WORD } from "./sideSwap";

// patch-moderation-filters: Moderation redesigned (design confirmed with the person via mockup).
//  - ModerationCard2: every card the same size; tags, what is missing and the buttons sit in fixed places (they were above and below the card)
//  - ModerationFilterPanel: 12 kinds of filters with a count beside each choice (the counts come from the server, for the whole waiting list)
//  - ModerationToolbar: sort, normal or compact cards, saved views (Leap's and the admin's own, kept in this browser)
//  - ModerationActiveFilters: the filters that are on, each with ✕, and "Clear all"

export const MOD_SORTS = [
  ["old", "Oldest first"], ["newest", "Newest first"], ["ready", "Ready to approve first"], ["missing", "Most missing first"],
  ["priceHi", "Price: high to low"], ["priceLo", "Price: low to high"], ["supplier", "Supplier A to Z"], ["oem", "OEM number"],
];
export const MOD_VIEWS = [
  ["Quick wins", { status: ["ready"], texts: ["copied"] }],
  ["Ready to approve", { status: ["ready"] }],
  ["Waiting over 30 days", { date: ["older"] }],
  ["Other side is live", { twin: ["live"] }],
  ["Needs photos", { missing: ["photos"] }],
];
const MISSING_WORD = { price: "Price", category: "Category", part: "Part", photos: "Photos", video: "Video" };
const VIEWS_KEY = "leap.moderationViews";
const BROWSE_KEY = "leap.moderationBrowse";

/** The filters, sort and card size the admin last used (this browser only). */
export function loadBrowse() {
  try { const v = JSON.parse(localStorage.getItem(BROWSE_KEY) || "{}"); return { f: v.f && typeof v.f === "object" ? v.f : {}, sort: typeof v.sort === "string" ? v.sort : "old", size: v.size === "small" ? "small" : "big" }; }
  catch { return { f: {}, sort: "old", size: "big" }; }
}
export function saveBrowse(v) { try { localStorage.setItem(BROWSE_KEY, JSON.stringify(v)); } catch { /* private mode */ } }
const loadViews = () => { try { const v = JSON.parse(localStorage.getItem(VIEWS_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => x && typeof x.name === "string" && x.f) : []; } catch { return []; } };

/** True when no filter is on. */
export const noFilter = (f) => !Object.entries(f || {}).some(([k, v]) => (Array.isArray(v) ? v.length : v !== "" && v != null && (k === "priceMin" || k === "priceMax")));
const sameFilter = (a, b) => {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  const norm = (v) => (Array.isArray(v) ? JSON.stringify([...v].sort()) : v === "" || v == null ? "" : String(v));
  return [...keys].every((k) => norm((a || {})[k]) === norm((b || {})[k]));
};

const pill = (bg, color) => ({ ...body, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "3px 8px", background: bg, color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: "0 1 auto", minWidth: 0 });
const daysOf = (t) => Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 86400000));
const money = (n, cur) => `${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur === "CNY" ? "RMB" : cur || ""}`.trim();
const line = { ...body, fontSize: 12, color: C.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", padding: "0 12px", lineHeight: "18px", height: 18 };

/** The tags of a card: what the admin should know first. */
export function tagsOf(m) {
  const t = [];
  if (m.matchedIn) t.push(["Found in: " + m.matchedIn, "#FFF4CC", "#6B4E00", "matched-in"]);
  if (m.spotCheck) t.push(["● Spot check · already live", C.navy, "#fff", "spot-check"]);
  if (m.supplierAnswered) t.push(["↩ Supplier answered", C.torqueBg, C.torqueInk, "supplier-answered"]);
  if (m.textsCopied) t.push([`Copied from the ${m.textsCopied.side || "other"} side`, C.torqueBg, C.torqueInk, "texts-copied"]);
  if (m.textsAuto) t.push(["Auto · check", C.torqueBg, C.torqueInk, "texts-auto"]);
  (m.autoProblems || []).forEach((p) => t.push(["⚠ " + p, C.amberBg, C.amberInk, "auto-problem"]));
  (m.flags || []).forEach((f) => t.push(["⚠ " + f, C.amberBg, C.amberInk, "flag"]));
  return t;
}

/** One product waiting in Moderation. All cards are the same height. */
export function ModerationCard2({ m, apiBase, picked, onToggle, onReview, onReject, busy, active, compact }) {
  usePhotoPass();
  const url = m.images && m.images[0];
  const src = url ? withPass(url.startsWith("http") ? url : `${apiBase}${url}`) : null;
  const tags = tagsOf(m);
  const shown = tags.slice(0, 2);
  const missing = m.missing || [];
  const days = daysOf(m.submittedAt);
  const side = sideOfZh(m.nameZh);
  const cars = (m.makes || []).join(", ");
  const name = m.nameZh || m.name;
  const ready = !missing.length;
  const rows = compact ? "auto 24px 36px 18px 18px 26px 20px 1fr auto" : "auto 26px 38px 18px 18px 18px 28px 22px 1fr auto";
  return (
    <div data-testid="moderation-card" style={{ position: "relative", height: compact ? 360 : 432, display: "grid", gridTemplateRows: rows, rowGap: 4, background: "#fff", border: `1px solid ${active || picked ? C.signal : C.line}`, borderRadius: 14, overflow: "hidden", boxShadow: active || picked ? `0 0 0 2px ${C.signal}` : "0 1px 2px rgba(0,0,0,0.04)" }}>
      <div style={{ position: "relative", aspectRatio: compact ? "16 / 11" : "4 / 3", background: C.canvas, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {src ? <img src={src} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <PackageSearch size={30} color={C.muted} />}
        {m.oemNumber && <span style={{ ...mono, position: "absolute", left: 8, top: 8, maxWidth: "70%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 10.5, fontWeight: 800, color: C.signal, background: C.navyDeep, borderRadius: 6, padding: "2px 7px" }}>OEM {m.oemNumber}</span>}
        <span data-testid="card-age" style={{ ...body, position: "absolute", left: 8, bottom: 8, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: days > 30 ? C.redBg : C.amberBg, color: days > 30 ? C.redInk : C.amberInk }}>{days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`}</span>
        <span style={{ ...body, position: "absolute", right: 8, bottom: 8, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: "rgba(7,32,47,0.75)", color: "#fff" }}>{(m.images || []).length} photo{(m.images || []).length === 1 ? "" : "s"}{m.videoUrl ? " · video" : ""}</span>
        <label title={`Select ${name}`} onClick={(e) => e.stopPropagation()} style={{ position: "absolute", right: 8, top: 8, width: 26, height: 26, borderRadius: 7, boxSizing: "border-box", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", background: picked ? C.signal : "rgba(255,255,255,0.95)", border: `1.5px solid ${picked ? C.signalDark : C.lineStrong}` }}>
          <input type="checkbox" aria-label={`Select ${name}`} checked={Boolean(picked)} onChange={onToggle} style={{ position: "absolute", opacity: 0, width: "100%", height: "100%", margin: 0, cursor: "pointer" }} />
          {picked && <Check size={15} color={C.onSignal} strokeWidth={3} />}
        </label>
      </div>
      <div data-testid="card-tags" title={tags.map((t) => t[0]).join("\n")} style={{ display: "flex", gap: 4, padding: "4px 12px 0", overflow: "hidden", alignItems: "center" }}>
        {shown.length ? shown.map(([t, bg, color, id]) => <span key={id + t} data-testid={id} style={pill(bg, color)}>{t}</span>) : <span style={{ ...body, fontSize: 11, color: C.muted }}>No notes</span>}
        {tags.length > 2 && <span style={{ ...pill(C.goldTint, "#6B4E00"), flex: "none" }}>+{tags.length - 2}</span>}
      </div>
      <div title={name} style={{ ...disp, padding: "0 12px", fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.35, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{name}</div>
      <div style={{ ...line, color: m.nameEn ? C.ink : C.redInk, fontStyle: m.nameEn ? "normal" : "italic" }}>{m.nameEn || "No English name yet"}</div>
      <div style={line}>{m.supplierName || "—"}</div>
      {!compact && <div style={line}>{[cars || "No car yet", side ? SIDE_WORD[side.side] : null].filter(Boolean).join(" · ")}</div>}
      <div style={{ padding: "2px 12px 0" }}>
        {ready
          ? <span data-testid="card-complete" style={{ ...body, display: "block", fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "4px 8px", background: C.gaugeBg, color: C.gaugeInk, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.spotCheck ? "✓ Already live" : "✓ Everything is there"}</span>
          : <span data-testid="card-missing" title={`Missing: ${missing.map((x) => MISSING_WORD[x] || x).join(", ")}`} style={{ ...body, display: "block", fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "4px 8px", background: C.redBg, color: C.redInk, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>✕ Missing: {missing.map((x) => MISSING_WORD[x] || x).join(" · ")}</span>}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "0 12px" }}>
        <span style={{ ...disp, fontSize: 13, fontWeight: 800, color: m.price ? C.ink : C.redInk, whiteSpace: "nowrap" }}>{m.price ? money(m.price, m.currencyCode) : "No price"}</span>
        <span style={{ ...body, fontSize: 11.5, color: C.muted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{[m.categoryName || m.category || "No category", m.part].filter(Boolean).join(" · ")}</span>
      </div>
      <div />
      <div style={{ display: "flex", gap: 6, padding: "9px 12px", borderTop: `1px solid ${C.line}`, background: C.surfaceHigh }}>
        <button type="button" disabled={busy} onClick={onReview} aria-label="Review & Approve" data-testid={ready ? "card-approve" : "card-fix"}
          style={{ ...body, flex: 1, height: 32, borderRadius: 8, border: "none", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", cursor: busy ? "default" : "pointer", background: ready ? C.gaugeBg : C.amberBg, color: ready ? C.gaugeInk : C.amberInk }}>
          {ready ? "✓ Approve" : `Fix ${missing.length} missing`}
        </button>
        <button type="button" disabled={busy} onClick={onReject} aria-label="Reject"
          style={{ ...body, flex: 1, height: 32, borderRadius: 8, border: "none", fontSize: 12, fontWeight: 800, whiteSpace: "nowrap", cursor: busy ? "default" : "pointer", background: C.redBg, color: C.redInk }}>Reject</button>
      </div>
    </div>
  );
}

const box = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14 };
const OPEN_FIRST = ["status", "missing"];

/** The filter panel: every filter with how many products match each choice. */
export function ModerationFilterPanel({ facets, value, onChange }) {
  const [open, setOpen] = useState(() => new Set(OPEN_FIRST));
  const [find, setFind] = useState("");
  const [price, setPrice] = useState({ min: value.priceMin ?? "", max: value.priceMax ?? "" });
  useEffect(() => { setPrice({ min: value.priceMin ?? "", max: value.priceMax ?? "" }); }, [value.priceMin, value.priceMax]);
  const commitPrice = () => {
    const n = (v) => (String(v).trim() === "" || !Number.isFinite(Number(v)) ? undefined : Math.max(0, Number(v)));
    const next = { ...value, priceMin: n(price.min), priceMax: n(price.max) };
    if (next.priceMin === undefined) delete next.priceMin;
    if (next.priceMax === undefined) delete next.priceMax;
    if (next.priceMin !== value.priceMin || next.priceMax !== value.priceMax) onChange(next);
  };
  const toggle = (id) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const set = (f, v, on) => {
    const cur = value[f.id] || [];
    const next = f.kind === "one" ? (on ? [v] : []) : on ? [...cur, v] : cur.filter((x) => x !== v);
    onChange({ ...value, [f.id]: next });
  };
  return (
    <aside data-testid="moderation-filter-panel" aria-label="Filters" style={{ ...box, padding: "6px 0", position: "sticky", top: 12, maxHeight: "calc(100vh - 24px)", overflowY: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px 6px" }}>
        <span style={{ ...disp, fontSize: 14, fontWeight: 800, color: C.ink }}>Filters</span>
        {!noFilter(value) && <button type="button" data-testid="filters-clear" onClick={() => onChange({})} style={{ ...body, border: 0, background: "none", color: C.torqueInk, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>Clear all</button>}
      </div>
      {!facets && <div style={{ ...body, fontSize: 12.5, color: C.muted, padding: "8px 14px" }}>Loading the filters…</div>}
      {(facets || []).map((f) => {
        const on = f.kind === "range" ? (value.priceMin != null || value.priceMax != null ? 1 : 0) : (value[f.id] || []).length;
        const isOpen = open.has(f.id) || on > 0;
        let opts = f.options || [];
        if (f.id === "supplier" && find.trim()) opts = opts.filter((o) => String(o.label).toLowerCase().includes(find.trim().toLowerCase()));
        return (
          <div key={f.id} style={{ borderTop: `1px solid ${C.line}`, padding: "0 14px" }}>
            <button type="button" aria-expanded={isOpen} data-testid={`filter-${f.id}`} onClick={() => toggle(f.id)}
              style={{ ...body, width: "100%", display: "flex", alignItems: "center", gap: 8, border: 0, background: "none", padding: "10px 0", fontSize: 13, fontWeight: 800, color: C.ink, cursor: "pointer", textAlign: "left" }}>
              <span style={{ flex: 1 }}>{f.title}</span>
              {on > 0 && <span style={{ ...body, fontSize: 11, fontWeight: 800, background: C.navy, color: C.signal, borderRadius: 999, padding: "0 7px" }}>{on}</span>}
              <span aria-hidden="true" style={{ color: C.muted }}>{isOpen ? "▾" : "▸"}</span>
            </button>
            {isOpen && f.kind === "range" && (
              <div style={{ display: "flex", gap: 6, alignItems: "center", paddingBottom: 10 }}>
                <input aria-label="Lowest price" inputMode="decimal" placeholder={f.min != null ? String(Math.floor(f.min)) : "Min"} value={price.min} onChange={(e) => setPrice((p) => ({ ...p, min: e.target.value.replace(/[^\d.]/g, "") }))} onBlur={commitPrice} onKeyDown={(e) => { if (e.key === "Enter") commitPrice(); }}
                  style={{ ...body, width: "100%", padding: "7px 9px", border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 13 }} />
                <span style={{ ...body, fontSize: 12, color: C.muted }}>to</span>
                <input aria-label="Highest price" inputMode="decimal" placeholder={f.max != null ? String(Math.ceil(f.max)) : "Max"} value={price.max} onChange={(e) => setPrice((p) => ({ ...p, max: e.target.value.replace(/[^\d.]/g, "") }))} onBlur={commitPrice} onKeyDown={(e) => { if (e.key === "Enter") commitPrice(); }}
                  style={{ ...body, width: "100%", padding: "7px 9px", border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 13 }} />
              </div>
            )}
            {isOpen && f.kind !== "range" && (
              <div style={{ paddingBottom: 8 }}>
                {f.id === "supplier" && (f.options || []).length > 8 && (
                  <input aria-label="Find a supplier" placeholder="Find a supplier" value={find} onChange={(e) => setFind(e.target.value)}
                    style={{ ...body, width: "100%", boxSizing: "border-box", padding: "7px 10px", border: `1px solid ${C.line}`, borderRadius: 8, fontSize: 13, marginBottom: 4 }} />
                )}
                {opts.map((o) => {
                  const checked = (value[f.id] || []).includes(o.value);
                  return (
                    <label key={o.value} data-testid={`opt-${f.id}-${o.value}`} style={{ ...body, display: "flex", alignItems: "center", gap: 8, minHeight: 30, fontSize: 13, color: C.ink, cursor: "pointer", opacity: o.count || checked ? 1 : 0.45 }}>
                      <input type={f.kind === "one" ? "radio" : "checkbox"} name={`mf-${f.id}`} checked={checked}
                        onChange={(e) => set(f, o.value, f.kind === "one" ? true : e.target.checked)} onClick={(e) => { if (f.kind === "one" && checked) { e.preventDefault(); set(f, o.value, false); } }}
                        style={{ width: 16, height: 16, accentColor: C.navy, flex: "none", margin: 0 }} />
                      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={o.label}>{o.label}</span>
                      <span style={{ fontSize: 12, color: C.muted }}>{o.count}</span>
                    </label>
                  );
                })}
                {!opts.length && <div style={{ ...body, fontSize: 12, color: C.muted, padding: "4px 0" }}>Nothing here.</div>}
              </div>
            )}
          </div>
        );
      })}
    </aside>
  );
}

/** Sort, card size and the saved views. */
export function ModerationToolbar({ sort, onSort, size, onSize, value, onChange }) {
  const [mine, setMine] = useState(loadViews);
  const [naming, setNaming] = useState(null);
  const inputRef = useRef(null);
  useEffect(() => { if (naming != null && inputRef.current) inputRef.current.focus(); }, [naming != null]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (list) => { setMine(list); try { localStorage.setItem(VIEWS_KEY, JSON.stringify(list)); } catch { /* private mode */ } };
  const save = () => { const name = (naming || "").trim().slice(0, 40); if (!name) return; keep([...mine.filter((v) => v.name !== name), { name, f: value }]); setNaming(null); };
  const chip = (on) => ({ ...body, border: `1px solid ${on ? C.navy : C.line}`, background: on ? C.navy : "#fff", color: on ? "#fff" : C.ink, borderRadius: 999, padding: "5px 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" });
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <select aria-label="Sort" data-testid="moderation-sort" value={sort} onChange={(e) => onSort(e.target.value)}
          style={{ ...body, minHeight: 38, border: `1px solid ${C.line}`, borderRadius: 10, background: "#fff", padding: "0 10px", fontWeight: 700, fontSize: 13 }}>
          {MOD_SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <div role="group" aria-label="Card size" style={{ display: "flex", border: `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden", background: "#fff" }}>
          {[["big", "Normal"], ["small", "Compact"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={size === id} data-testid={`size-${id}`} onClick={() => onSize(id)}
              style={{ ...body, border: 0, minHeight: 36, padding: "0 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", background: size === id ? C.navy : "transparent", color: size === id ? "#fff" : C.muted }}>{label}</button>
          ))}
        </div>
      </div>
      <div data-testid="moderation-views" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ ...body, fontSize: 12, fontWeight: 800, color: C.muted }}>Saved views:</span>
        {MOD_VIEWS.map(([name, f]) => <button key={name} type="button" aria-pressed={sameFilter(f, value)} onClick={() => onChange(sameFilter(f, value) ? {} : f)} style={chip(sameFilter(f, value))}>{name}</button>)}
        {mine.map((v) => (
          <span key={v.name} style={{ ...chip(sameFilter(v.f, value)), display: "inline-flex", alignItems: "center", gap: 6, padding: "0 4px 0 12px" }}>
            <button type="button" aria-pressed={sameFilter(v.f, value)} onClick={() => onChange(sameFilter(v.f, value) ? {} : v.f)} style={{ ...body, border: 0, background: "none", color: "inherit", fontWeight: 700, fontSize: 12.5, padding: "5px 0", cursor: "pointer" }}>{v.name}</button>
            <button type="button" aria-label={`Delete the view ${v.name}`} onClick={() => keep(mine.filter((x) => x.name !== v.name))} style={{ border: 0, background: "rgba(0,0,0,0.08)", color: "inherit", borderRadius: "50%", width: 20, height: 20, fontSize: 11, cursor: "pointer" }}>✕</button>
          </span>
        ))}
        {naming == null
          ? <button type="button" data-testid="view-save" disabled={noFilter(value)} title={noFilter(value) ? "Pick some filters first" : ""} onClick={() => setNaming("")} style={{ ...chip(false), borderStyle: "dashed", opacity: noFilter(value) ? 0.5 : 1 }}>＋ Save this view</button>
          : (
            <span style={{ display: "inline-flex", gap: 6 }}>
              <input ref={inputRef} aria-label="Name of the view" placeholder="Name of the view" value={naming} maxLength={40} onChange={(e) => setNaming(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setNaming(null); }}
                style={{ ...body, padding: "5px 10px", border: `1px solid ${C.line}`, borderRadius: 999, fontSize: 12.5 }} />
              <button type="button" data-testid="view-save-ok" onClick={save} style={chip(true)}>Save</button>
              <button type="button" onClick={() => setNaming(null)} style={chip(false)}>Cancel</button>
            </span>
          )}
      </div>
    </div>
  );
}

/** The filters that are on, each with ✕, how many match, and "Clear all". */
export function ModerationActiveFilters({ facets, value, onChange, q, onClearSearch, matched, total }) {
  const chips = [];
  for (const f of facets || []) {
    if (f.kind === "range") {
      if (value.priceMin != null || value.priceMax != null) chips.push([`Price ${value.priceMin ?? 0} to ${value.priceMax ?? "any"}`, () => { const n = { ...value }; delete n.priceMin; delete n.priceMax; onChange(n); }]);
      continue;
    }
    for (const v of value[f.id] || []) {
      const o = (f.options || []).find((x) => x.value === v);
      chips.push([`${f.title}: ${o ? o.label : v}`, () => onChange({ ...value, [f.id]: (value[f.id] || []).filter((x) => x !== v) })]);
    }
  }
  if (q) chips.push([`Search: ${q}`, onClearSearch]);
  return (
    <div data-testid="moderation-active" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", minHeight: 28 }}>
      <span style={{ ...body, fontSize: 13, color: C.muted, marginRight: 4 }}><b style={{ color: C.ink }}>{matched}</b>{total != null && total !== matched ? ` of ${total}` : ""} {matched === 1 ? "matches" : "match"}</span>
      {chips.map(([t, off]) => (
        <span key={t} style={{ ...body, display: "inline-flex", alignItems: "center", gap: 6, background: C.goldTint, color: "#6B4E00", borderRadius: 999, padding: "3px 5px 3px 11px", fontSize: 12, fontWeight: 800 }}>
          {t}<button type="button" aria-label={`Remove ${t}`} onClick={off} style={{ border: 0, background: "rgba(0,0,0,0.08)", color: "inherit", borderRadius: "50%", width: 20, height: 20, fontSize: 11, cursor: "pointer" }}>✕</button>
        </span>
      ))}
      {chips.length > 0 && <button type="button" data-testid="active-clear" onClick={() => { onChange({}); if (q) onClearSearch(); }} style={{ ...body, border: 0, background: "none", color: C.torqueInk, fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>Clear all</button>}
    </div>
  );
}
