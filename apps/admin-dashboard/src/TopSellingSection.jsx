import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { API_BASE_URL, SessionExpiredError, getStoredToken } from "./auth";

// patch-top-selling: Admin > Settings > Top selling. Where the lists show on the website and the app, how they count, and pin or hide.
// The lists come from paid orders per country (services/api/src/modules/topSelling); this page also shows what a buyer of a country sees.
const BASE = `${API_BASE_URL}/admin/top-selling`;
async function answer(response) {
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const fetchTopSelling = (token, country) => fetch(`${BASE}${country ? `?country=${encodeURIComponent(country)}` : ""}`, { headers: { Authorization: `Bearer ${token}` } }).then(answer);
export const saveTopSelling = (token, settings) => fetch(`${BASE}/settings`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(settings) }).then(answer);

const card = { ...body, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px" };
const h3 = { ...body, margin: "0 0 8px", fontSize: 15, fontWeight: 800, color: C.ink };
const row = { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "9px 0", borderTop: `1px dashed ${C.line}` };
const lab = { ...body, flex: "1 1 260px", fontSize: 13.5, fontWeight: 700, color: C.ink };
const small = { display: "block", fontSize: 12, fontWeight: 600, color: C.muted, marginTop: 2 };
const num = { ...body, width: 90, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 10px", fontSize: 14 };

function Toggle({ value, options, onChange, testId }) {
  return (
    <div role="group" data-testid={testId} style={{ display: "inline-flex", border: `1px solid ${C.line}`, borderRadius: 9, overflow: "hidden" }}>
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
          style={{ ...body, border: 0, padding: "7px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", background: value === v ? C.navy : "#fff", color: value === v ? "#fff" : C.ink }}>{label}</button>
      ))}
    </div>
  );
}

const WHERE = [
  ["showHome", "Home: best sellers, top brands, top models", "Website and app"],
  ["showBrand", "Brand pages: the brand's best sellers", ""],
  ["showCar", "My car: top parts for the buyer's car", "The first strip on the home page and the Garage"],
  ["showProduct", "Product page: \"Best seller\" badge and \"Also bought\"", ""],
];
const KIND_WORD = { part: "Part", brand: "Brand", model: "Model" };

export default function TopSellingSection({ onSessionExpired }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [country, setCountry] = useState("");
  const [state, setState] = useState("loading");
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const load = (c) => {
    setState((s) => (s === "ready" ? "refreshing" : "loading"));
    fetchTopSelling(getStoredToken(), c)
      .then((d) => { setData(d); setDraft((x) => x || d.settings); setState("ready"); })
      .catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired && onSessionExpired(); else { setError(err.message); setState("error"); } });
  };
  useEffect(() => { load(country); }, [country]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === "loading" || !draft) return <div style={{ ...body, color: C.muted, fontSize: 13 }}>{state === "error" ? error : "Loading…"}</div>;
  const s = draft;
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const changed = data && JSON.stringify(s) !== JSON.stringify(data.settings);
  const save = async () => {
    setError(null);
    try {
      const { settings } = await saveTopSelling(getStoredToken(), { showHome: s.showHome, showBrand: s.showBrand, showCar: s.showCar, showProduct: s.showProduct, counts: s.counts, period: s.period, minSales: Number(s.minSales), showNumberAbove: Number(s.showNumberAbove), pinned: s.pinned, hidden: s.hidden });
      setDraft(settings); setData((d) => ({ ...d, settings })); setSavedAt(new Date()); load(country);
    } catch (err) { if (err instanceof SessionExpiredError) onSessionExpired && onSessionExpired(); else setError(err.message); }
  };
  const has = (list, kind, id) => list.some((x) => x.kind === kind && x.id === id);
  const flip = (which, kind, item) => set(which, has(s[which], kind, item.id) ? s[which].filter((x) => !(x.kind === kind && x.id === item.id)) : [...s[which], { kind, id: item.id, label: item.label }]);
  const p = data.preview;
  return (
    <div data-testid="top-selling-section" style={{ display: "grid", gap: 14, maxWidth: 960 }}>
      <div style={card}>
        <h3 style={h3}>Where it shows</h3>
        {WHERE.map(([k, label, hint], i) => (
          <div key={k} style={{ ...row, borderTop: i ? row.borderTop : 0 }}>
            <div style={lab}>{label}{hint && <span style={small}>{hint}</span>}</div>
            <Toggle testId={`ts-${k}`} value={s[k]} options={[[true, "On"], [false, "Off"]]} onChange={(v) => set(k, v)} />
          </div>
        ))}
      </div>
      <div style={card}>
        <h3 style={h3}>How it counts</h3>
        <div style={{ ...row, borderTop: 0 }}>
          <div style={lab}>Counts<span style={small}>Until a country has enough orders, product views and add-to-cart count too, and the title says "Popular now". The old website's page views give Top brands and Top models a starting weight.</span></div>
          <Toggle testId="ts-counts" value={s.counts} options={[["blend", "Orders, then views"], ["orders", "Orders only"]]} onChange={(v) => set("counts", v)} />
        </div>
        <div style={row}><div style={lab}>Period<span style={small}>Buyers can still choose another on the website</span></div><Toggle testId="ts-period" value={s.period} options={[["7", "Week"], ["30", "Month"], ["all", "All time"]]} onChange={(v) => set("period", v)} /></div>
        <div style={row}><div style={lab}>Fewest sales before a country has its own list<span style={small}>Below this, the country sees the list of all countries</span></div><input aria-label="Fewest sales" data-testid="ts-min" inputMode="numeric" style={num} value={s.minSales} onChange={(e) => set("minSales", e.target.value.replace(/\D/g, ""))} /></div>
        <div style={row}><div style={lab}>Show the number sold above<span style={small}>Only above this number ("320 sold"), so small numbers never show</span></div><input aria-label="Show the number sold above" data-testid="ts-above" inputMode="numeric" style={num} value={s.showNumberAbove} onChange={(e) => set("showNumberAbove", e.target.value.replace(/\D/g, ""))} /></div>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button type="button" data-testid="ts-save" disabled={!changed} onClick={save} style={{ ...body, minHeight: 40, padding: "0 18px", borderRadius: 10, border: 0, fontWeight: 800, cursor: changed ? "pointer" : "default", background: changed ? C.signal : C.line, color: C.navy }}>Save</button>
        {savedAt && !changed && <span style={{ ...body, fontSize: 12.5, color: C.gaugeInk }}>✓ Saved. The website and app show it within a few minutes.</span>}
        {error && <span role="alert" style={{ ...body, fontSize: 12.5, color: C.redInk }}>{error}</span>}
      </div>
      <div style={card}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
          <h3 style={{ ...h3, margin: 0, flex: 1 }}>What a buyer sees</h3>
          <label style={{ ...body, fontSize: 12.5, color: C.muted, fontWeight: 700 }} htmlFor="ts-country">Country</label>
          <select id="ts-country" data-testid="ts-country" value={country} onChange={(e) => setCountry(e.target.value)} style={{ ...body, minHeight: 36, border: `1px solid ${C.line}`, borderRadius: 8, padding: "0 8px", fontSize: 13 }}>
            <option value="">All countries</option>
            {data.countries.map((c) => <option key={c.iso} value={c.iso}>{c.name} · {c.units} sold</option>)}
          </select>
        </div>
        <div data-testid="ts-scope" style={{ ...body, fontSize: 12.5, color: C.muted, marginBottom: 8 }}>
          {p.scope === "ALL" ? (country ? `${data.countries.find((c) => c.iso === country)?.name || country} has too few sales: it sees the list of all countries.` : "The list of all countries.") : `${p.scopeName} has its own list.`}
          {" "}Title: <b>{p.mode === "best" ? "Best sellers" : "Popular now"}</b>{!p.shown ? " · nothing shows yet (orders only, too few sales)" : ""}. Saved changes show in the preview after Save.
        </div>
        {[["part", "Parts", p.parts], ["brand", "Brands", p.brands], ["model", "Models", p.models]].map(([kind, title, list]) => (
          <div key={kind} style={{ marginTop: 10 }}>
            <div style={{ ...body, fontSize: 12.5, fontWeight: 800, color: C.muted, margin: "0 0 4px" }}>{title}</div>
            {!list.length && <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Nothing yet.</div>}
            {list.slice(0, 10).map((it) => (
              <div key={it.id} data-testid={`ts-row-${kind}`} style={{ display: "grid", gridTemplateColumns: "34px minmax(0,1fr) auto auto", gap: 8, alignItems: "center", padding: "5px 0", borderTop: `1px solid ${C.line}` }}>
                <span style={{ ...body, fontWeight: 800, color: it.rank <= 3 ? C.navy : C.muted }}>{it.rank}</span>
                <span style={{ ...body, fontSize: 13, color: C.ink, overflowWrap: "anywhere" }}>{it.label}<span style={{ color: C.muted, fontSize: 12 }}> · {it.units} sold · {it.score} points</span></span>
                <button type="button" aria-pressed={has(s.pinned, kind, it.id)} onClick={() => flip("pinned", kind, it)} style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "4px 10px", fontSize: 12, fontWeight: 800, cursor: "pointer", background: has(s.pinned, kind, it.id) ? C.goldTint : "#fff" }}>{has(s.pinned, kind, it.id) ? "Pinned" : "Pin"}</button>
                <button type="button" aria-pressed={has(s.hidden, kind, it.id)} onClick={() => flip("hidden", kind, it)} style={{ ...body, border: `1px solid ${C.line}`, borderRadius: 8, padding: "4px 10px", fontSize: 12, fontWeight: 800, cursor: "pointer", background: has(s.hidden, kind, it.id) ? C.redBg : "#fff", color: has(s.hidden, kind, it.id) ? C.redInk : C.ink }}>{has(s.hidden, kind, it.id) ? "Hidden" : "Hide"}</button>
              </div>
            ))}
          </div>
        ))}
        {(s.pinned.length > 0 || s.hidden.length > 0) && (
          <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 10 }}>
            {s.pinned.length > 0 && <div>Pinned first: {s.pinned.map((x) => `${KIND_WORD[x.kind]} ${x.label || x.id}`).join(" · ")}</div>}
            {s.hidden.length > 0 && <div>Hidden: {s.hidden.map((x) => `${KIND_WORD[x.kind]} ${x.label || x.id}`).join(" · ")}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
