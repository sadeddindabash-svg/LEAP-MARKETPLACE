import React, { useEffect, useMemo, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";

// patch-best-match: Products > ⚙ Sorting: how "Best match" sorts the products buyers see. Every product gets points; the highest comes first.
// Laid out like the other rules pages (steps on the left, "Try it" and "In plain words" on the right). Try it uses the real live products
// with the rules as they are on the page (not saved yet).
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", gold: "#F9B317", red: "#C0362C", redBg: "#FBE1DE", green: "#0E5C40", greenBg: "#DDF3E8", soft: "#F1F3F5" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };
const mono = { fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace" };

async function call(method, path, body, onSessionExpired) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && onSessionExpired) { onSessionExpired(); throw new Error("Your session has ended."); }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// [field, label, min, max, step]
const STEPS = [
  { n: 1, title: "How well it matches the search", desc: "Only when the buyer typed a search. The best one of these counts (not added up); extra words in the name take a little off.", rows: [
    ["oe", "The exact OE / part number", 0, 5000, 50], ["exact", "The name is the search, word for word", 0, 5000, 25], ["start", "The name starts with the search", 0, 5000, 25],
    ["words", "Every word of the search is in the name", 0, 5000, 25], ["near", "Found another way (a near spelling, the seller's name)", 0, 5000, 25]] },
  { n: 2, title: "The buyer's car", desc: "The car of \"Shopping for\" (the buyer's main car in the garage). It does not hide other parts, it brings this car's up.", rows: [
    ["car", "Fits the buyer's car, that year", 0, 5000, 25], ["model", "Fits the same model, another year", 0, 5000, 25]] },
  { n: 3, title: "Ready to sell", desc: "", oos: true, rows: [["stock", "In stock", 0, 1000, 10], ["fast", "Arrives sooner: per day under 10 (when the delivery time is known)", 0, 100, 1]] },
  { n: 4, title: "Quality", desc: "", rows: [
    ["photo", "Each photo (up to 4)", 0, 200, 5], ["video", "Has a video", 0, 500, 5], ["star", "Rating: per star above 3 (with 3+ reviews)", 0, 500, 5],
    ["sold", "Sold: per order in the last 90 days (up to 10)", 0, 200, 1], ["verified", "Verified seller", 0, 500, 5]] },
  { n: 5, title: "New products get a start", desc: "So a new product is not stuck at the bottom: the points fade day by day.", days: true, rows: [["newBoost", "Points on its first day", 0, 1000, 10]] },
  { n: 6, title: "The first supplier bonus", desc: "The supplier who won the bonus for a car model: their parts for it.", bonus: true, rows: [] },
];

export function sortPlainWords(r) {
  return [
    `A search: the exact OE number first (+${r.oe}), then a name that is the search (+${r.exact}), starts with it (+${r.start}) or has all its words (+${r.words}).`,
    `Parts for the buyer's car +${r.car} (the same model, another year +${r.model}).`,
    r.outOfStock === "bottom" ? "Out-of-stock parts go to the bottom." : r.outOfStock === "hide" ? "Out-of-stock parts are hidden." : "Out of stock makes no difference.",
    `Photos (+${r.photo} each), a video (+${r.video}), good ratings, sales and a verified seller (+${r.verified}) add points.`,
    `A new product starts with +${r.newBoost}, gone after ${r.newDays} days.`,
    r.bonusMode === "first" ? "The first supplier bonus puts the winner's parts first." : `The first supplier bonus is +${r.bonus} points.`,
    "Same points: the newer product first, then the cheaper.",
    "\"Newest\" and the price sorts are not changed.",
  ];
}

export function SortRulesCard({ onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [err, setErr] = useState(null);
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call("GET", "/catalog/sort-rules", null, onSessionExpired).then((r) => { setSaved(r); setForm(r); }).catch((e) => setErr(e.message));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = useMemo(() => form && saved && Object.keys(form).some((k) => k !== "updatedAt" && form[k] !== saved[k]), [form, saved]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const rulesOnly = (f) => { const { updatedAt, ...rest } = f; return rest; };      // eslint-disable-line no-unused-vars
  const tryIt = async () => {
    setBusy(true); setErr(null);
    try { setPreview(await call("POST", "/catalog/sort-rules/preview", { rules: rulesOnly(form), search: q }, onSessionExpired)); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const save = async () => {
    setState("Saving…"); setErr(null);
    try { const r = await call("PUT", "/catalog/sort-rules", rulesOnly(form), onSessionExpired); setSaved(r); setForm(r); setState("Saved. Buyers see the new order within a minute."); }
    catch (e) { setErr(e.message); setState(""); }
  };
  if (err && !form) return <div role="alert" style={{ ...font, color: K.red }}>{err}</div>;
  if (!form) return <div style={{ ...font, color: K.muted }}>Loading…</div>;

  const chip = (on, label, onClick, testid) => (
    <button type="button" data-testid={testid} aria-pressed={on} onClick={onClick}
      style={{ ...font, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "4px 11px", cursor: "pointer", border: `1px solid ${on ? K.ink : K.line}`, background: on ? K.ink : "#fff", color: on ? "#fff" : K.ink }}>{label}</button>
  );
  const num = ([k, label, min, max, step]) => (
    <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "8px 0", borderTop: `1px dashed ${K.line}`, fontSize: 13 }}>
      <label htmlFor={`sr-${k}`} style={{ fontWeight: 700, flex: "1 1 260px" }}>{label}</label>
      <span style={{ ...mono, fontWeight: 800, color: K.navy, minWidth: 56, textAlign: "right" }}>+{form[k]}</span>
      <input id={`sr-${k}`} type="number" min={min} max={max} step={step} value={form[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))}
        style={{ ...mono, width: 84, minHeight: 32, border: `1px solid ${K.line}`, borderRadius: 8, padding: "0 8px", fontSize: 13 }} />
      <span style={{ fontSize: 11, color: K.muted }}>({min} to {max})</span>
    </div>
  );
  return (
    <div style={{ ...font, display: "grid", gridTemplateColumns: "minmax(0,1fr) 340px", gap: 18, alignItems: "start" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: K.navy }}>How "Best match" sorts products</div>
          <span style={{ fontSize: 12, fontWeight: 800, color: K.green, background: K.greenBg, borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
        </div>
        {STEPS.map((st) => (
          <div key={st.n} style={{ display: "grid", gridTemplateColumns: "34px 1fr", gap: 12, marginBottom: 14 }}>
            <div style={{ width: 30, height: 30, borderRadius: "50%", background: K.navy, color: K.gold, fontWeight: 900, display: "grid", placeItems: "center", fontSize: 14 }}>{st.n}</div>
            <div style={{ background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: "14px 18px" }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>{st.title}</div>
              {st.desc && <div style={{ color: K.muted, fontSize: 12.5, margin: "3px 0 6px" }}>{st.desc}</div>}
              {st.oos && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", fontSize: 13 }}>
                  <span style={{ fontWeight: 700, flex: "1 1 260px" }}>Out of stock</span>
                  {chip(form.outOfStock === "bottom", "at the bottom", () => set("outOfStock", "bottom"), "oos-bottom")}
                  {chip(form.outOfStock === "hide", "hidden", () => set("outOfStock", "hide"), "oos-hide")}
                  {chip(form.outOfStock === "normal", "no difference", () => set("outOfStock", "normal"), "oos-normal")}
                </div>
              )}
              {st.rows.map(num)}
              {st.days && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", borderTop: `1px dashed ${K.line}`, fontSize: 13 }}>
                  <span style={{ fontWeight: 700, flex: "1 1 260px" }}>Gone after</span>
                  {[14, 30, 60].map((d) => chip(form.newDays === d, `${d} days`, () => set("newDays", d), `days-${d}`))}
                </div>
              )}
              {st.bonus && (
                <>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", fontSize: 13 }}>
                    <span style={{ fontWeight: 700, flex: "1 1 260px" }}>The winner's parts for its model</span>
                    {chip(form.bonusMode === "first", "always first", () => set("bonusMode", "first"), "bonus-first")}
                    {chip(form.bonusMode === "points", "points", () => set("bonusMode", "points"), "bonus-points")}
                  </div>
                  {form.bonusMode === "points" && num(["bonus", "Points", 0, 5000, 25])}
                </>
              )}
            </div>
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: "34px 1fr", gap: 12 }}>
          <div style={{ width: 30, height: 30, borderRadius: "50%", background: K.navy, color: K.gold, fontWeight: 900, display: "grid", placeItems: "center", fontSize: 14 }}>7</div>
          <div style={{ background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: "14px 18px", fontSize: 13 }}>
            <div style={{ fontSize: 15, fontWeight: 800 }}>Ties, and where it is used</div>
            <div style={{ padding: "8px 0" }}><b>Same points:</b> the newer product first, then the cheaper.</div>
            <div style={{ padding: "8px 0", borderTop: `1px dashed ${K.line}` }}><b>Used by:</b> "Best match" on the website's Products page and in the app, and the category, brand and car pages. "Newest", the price sorts and the home page's "Newest products" are not changed.</div>
          </div>
        </div>
      </div>
      <div style={{ position: "sticky", top: 16 }}>
        <div style={{ background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Try it <span style={{ fontSize: 11.5, color: K.muted, fontWeight: 600 }}>· your live products, with the rules on this page</span></div>
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <input aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") tryIt(); }} placeholder="A search (or empty)"
              style={{ ...font, flex: 1, minHeight: 34, border: `1px solid ${K.line}`, borderRadius: 9, padding: "0 10px", fontSize: 13 }} />
            <button type="button" data-testid="sort-try" onClick={tryIt} disabled={busy} style={{ ...font, minHeight: 34, borderRadius: 9, border: "none", background: K.navy, color: "#fff", fontWeight: 800, fontSize: 12.5, padding: "0 12px", cursor: "pointer" }}>{busy ? "…" : "Show"}</button>
          </div>
          {preview && (
            <div data-testid="sort-preview" style={{ marginTop: 8 }}>
              <div style={{ fontSize: 11.5, color: K.muted }}>{preview.count} found · ▲▼ = places moved from today's order (oldest first)</div>
              {preview.items.map((x, i) => {
                const d = x.wasPlace - (i + 1);
                return (
                  <div key={x.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "7px 0", borderTop: `1px solid ${K.soft}` }}>
                    <span style={{ width: 22, height: 22, borderRadius: "50%", background: K.soft, fontSize: 11, fontWeight: 900, display: "grid", placeItems: "center", flex: "none" }}>{i + 1}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 700 }}>{x.name}
                      <span style={{ display: "block", fontWeight: 600, color: K.muted, fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.oemNumber || "—"} · {x.why.join(" · ") || "—"}</span></span>
                    <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "1px 5px", background: d > 0 ? K.greenBg : d < 0 ? K.redBg : K.soft, color: d > 0 ? K.green : d < 0 ? K.red : K.muted }}>{d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : "="}</span>
                    <span style={{ ...mono, fontWeight: 800, fontSize: 12 }}>{Math.round(x.points)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div style={{ background: "#fff", border: `1px solid ${K.line}`, borderRadius: 14, padding: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>In plain words</div>
          <ol data-testid="sort-plain" style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, lineHeight: 1.55 }}>{sortPlainWords(form).map((t) => <li key={t}>{t}</li>)}</ol>
          {err && <div role="alert" style={{ color: K.red, fontSize: 12.5, marginTop: 8 }}>{err}</div>}
          <button type="button" data-testid="sort-save" disabled={!dirty} onClick={save}
            style={{ ...font, width: "100%", marginTop: 10, minHeight: 40, border: "none", borderRadius: 10, background: dirty ? "#1E9D6B" : "#D1D5DB", color: "#fff", fontWeight: 800, cursor: dirty ? "pointer" : "default" }}>Save</button>
          <div style={{ fontSize: 11.5, color: K.muted, textAlign: "center", marginTop: 6 }}>{state || (saved && saved.updatedAt ? `Last saved ${new Date(saved.updatedAt).toLocaleString()}` : "")}</div>
        </div>
      </div>
    </div>
  );
}
