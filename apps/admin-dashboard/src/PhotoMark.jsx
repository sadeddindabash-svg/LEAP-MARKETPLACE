// patch-photo-mark: Settings > Product photos > "Leap mark on photos". The mark is added when a photo is sent (the photos on the server stay clean),
// only on product photos. Clean: admins and hub staff, the photo-checking page, and Google's feed (its address carries a key; see below).
// Server: /photo-mark/admin (services/api/src/modules/uploads/mark.js). Starts off.
import React, { useEffect, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function call(method, path, data) {
  const r = await fetch(`${API_BASE_URL}/photo-mark/admin${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: data ? JSON.stringify(data) : undefined });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
  return d;
}
const FIELDS = ["style", "withUrl", "strength", "size", "corner", "onLists", "colour"];      // patch-mark-colour: + colour
const COLOUR_NAME = { white: "White", gold: "Golden yellow", edge: "Golden yellow, dark edge" };
const STYLE_NAME = { corner: "Small, in a corner", centre: "Large, faint, in the middle", tile: "Repeated across", off: "Off" };
const CORNER_NAME = { tl: "top left", tr: "top right", bl: "bottom left", br: "bottom right" };

/** A picture from the server that needs the sign-in (the preview), as an object URL. Waits 400 ms after the last change. */
function usePreview(query) {
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!query) return undefined;
    let alive = true; let made = null;
    setBusy(true);
    const t = setTimeout(() => {
      fetch(`${API_BASE_URL}/photo-mark/admin/preview?${query}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
        .then((r) => (r.ok ? r.blob() : null)).then((b) => { if (alive) { if (b) { made = URL.createObjectURL(b); setUrl(made); } else setUrl(""); setBusy(false); } })
        .catch(() => { if (alive) setBusy(false); });
    }, 400);
    return () => { alive = false; clearTimeout(t); if (made) setTimeout(() => URL.revokeObjectURL(made), 2000); };
  }, [query]);
  return { url, busy };
}

export default function PhotoMark({ onSessionExpired }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(null);
  const [copied, setCopied] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setState(err.message); };
  useEffect(() => {
    call("GET", "").then((d) => {
      if (!d || !STYLE_NAME[d.style] || !d.feeds) throw new Error("The mark settings could not be read.");      // a strange answer never breaks the page
      setSaved(d); setDraft(d);
    }).catch(fail);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const q = (extra) => (draft ? new URLSearchParams({ style: draft.style, withUrl: draft.withUrl ? "1" : "0", strength: String(draft.strength), size: draft.size, corner: draft.corner, onLists: draft.onLists ? "1" : "0", colour: draft.colour || "white", ...extra }).toString() : null);
  const big = usePreview(q({}));
  const list = usePreview(q({ list: "1" }));
  const plain = usePreview(draft ? "style=off" : null);      // what Google gets: the same photo, no mark
  if (!draft) return <div data-testid="photo-mark" style={box}>{state ? <span style={{ ...body, color: C.red }}>{state}</span> : <span style={{ ...body, color: C.muted }}>Loading…</span>}</div>;
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const changed = FIELDS.some((k) => draft[k] !== saved[k]);
  const save = () => {
    const n = Number(draft.strength);
    if (!Number.isInteger(n) || n < 10 || n > 70) return setState("Strength must be from 10 to 70.");
    setState("Saving…");
    call("PATCH", "", Object.fromEntries(FIELDS.map((k) => [k, draft[k]])))
      .then((d) => { setSaved(d); setDraft(d); setState("Saved. Buyers see the change within a day, or at once after you purge Cloudflare's cache."); }).catch(fail);
  };
  const newKey = () => {
    if (!window.confirm("Make a new feed key? The old feed addresses stop working at once: put the new ones in Google Merchant Center.")) return;
    call("POST", "/new-key").then((d) => { setSaved((s) => ({ ...s, feeds: d.feeds })); setDraft((s) => ({ ...s, feeds: d.feeds })); setState("New key made. Update the feed addresses in Merchant Center."); }).catch(fail);
  };
  const copy = (which) => { try { navigator.clipboard.writeText(saved.feeds[which]); setCopied(which); setTimeout(() => setCopied(null), 1500); } catch { /* none */ } };
  const chip = (k, v, label) => (
    <button key={String(v)} type="button" aria-pressed={draft[k] === v} onClick={() => set(k, v)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "4px 10px", cursor: "pointer", border: `1px solid ${draft[k] === v ? C.navy : C.line}`, background: draft[k] === v ? C.navy : "#fff", color: draft[k] === v ? "#fff" : C.ink }}>{label}</button>
  );
  const ctl = (label, content) => <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5 }}><b style={{ minWidth: 170 }}>{label}</b>{content}</div>;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const pic = (p, label, sub, testid) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...body, fontSize: 11.5, fontWeight: 800, margin: "0 0 4px", display: "flex", justifyContent: "space-between", gap: 6 }}><span>{label}</span><span style={{ color: C.muted, fontWeight: 600 }}>{sub}</span></div>
      <div data-testid={testid} style={{ position: "relative", aspectRatio: "1", borderRadius: 9, overflow: "hidden", background: "#eef2f6", border: `1px solid ${C.line}` }}>
        {p.url ? <img src={p.url} alt={label} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", opacity: p.busy ? 0.6 : 1 }} />
          : <div style={{ ...body, fontSize: 11.5, color: C.muted, display: "grid", placeItems: "center", height: "100%", padding: 8, textAlign: "center" }}>{p.url === "" ? "No product photo to show yet." : "Loading…"}</div>}
      </div>
    </div>
  );
  const on = draft.style !== "off";
  const words = [
    !on ? "No mark: every photo is sent clean." : `${STYLE_NAME[draft.style]}${draft.style === "corner" ? ` (${CORNER_NAME[draft.corner]})` : ""}: your logo${draft.withUrl && draft.style !== "tile" ? " with leapautoparts.com" : ""}${draft.style !== "corner" ? ` in ${COLOUR_NAME[draft.colour || "white"].toLowerCase()}` : ""}, ${draft.strength}% strong.`,
    on && `On product page photos and downloads${draft.onLists ? ", and on list photos" : "; list photos stay clean"}. WhatsApp previews always have it; tiny photos (cart) never.`,
    "Only product photos: category pictures, brand logos, backgrounds and review photos stay clean.",
    "Clean for admins and hub staff, on Photos to check, and for Google's feed.",
  ].filter(Boolean);
  return (
    <div data-testid="photo-mark" style={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ ...disp, fontSize: 14.5, fontWeight: 800 }}>Leap mark on photos</span>
        <span style={{ ...body, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: saved.style === "off" ? "#eef1f4" : "#e3f6ea", color: saved.style === "off" ? C.muted : C.gauge }}>{saved.style === "off" ? "Off" : `● On: ${STYLE_NAME[saved.style].toLowerCase()}`}</span>
      </div>
      <div style={{ ...body, fontSize: 12, color: C.muted, margin: "2px 0 8px" }}>Added when a photo is sent: your photos on the server stay clean, and a change here changes every product photo at once.</div>
      {ctl("Mark", <>{chip("style", "corner", STYLE_NAME.corner)}{chip("style", "centre", STYLE_NAME.centre)}{chip("style", "tile", STYLE_NAME.tile)}{chip("style", "off", "Off")}</>)}
      {on && draft.style !== "corner" && ctl("Colour", <>{["white", "gold", "edge"].map((c) => (
        <button key={c} type="button" aria-pressed={draft.colour === c} onClick={() => set("colour", c)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "4px 10px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${draft.colour === c ? C.navy : C.line}`, background: draft.colour === c ? C.navy : "#fff", color: draft.colour === c ? "#fff" : C.ink }}>
          <span aria-hidden="true" style={{ width: 13, height: 13, borderRadius: 4, display: "inline-block", background: c === "white" ? "#fff" : "#F5B014", border: c === "edge" ? "2px solid #0B2A3C" : "1px solid rgba(0,0,0,.25)" }} />{COLOUR_NAME[c]}
        </button>
      ))}{hint("the corner mark is always the round gold logo")}</>)}{/* patch-mark-colour */}
      {on && draft.style !== "tile" && ctl("Shows", <>{chip("withUrl", false, "Your logo")}{chip("withUrl", true, "Logo + leapautoparts.com")}</>)}{/* patch-mark-refresh: the repeated mark is the logo only */}
      {on && ctl("Strength", <><input type="range" aria-label="Strength" min={10} max={70} step={5} value={draft.strength} onChange={(e) => set("strength", Number(e.target.value))} style={{ width: 160 }} /><b>{draft.strength}%</b>{hint("how see-through it is (10 to 70)")}</>)}
      {on && ctl("Size", <>{chip("size", "s", "Small")}{chip("size", "m", "Medium")}{chip("size", "l", "Large")}</>)}
      {on && draft.style === "corner" && ctl("Corner", <>{["tl", "tr", "bl", "br"].map((c) => chip("corner", c, CORNER_NAME[c][0].toUpperCase() + CORNER_NAME[c].slice(1)))}</>)}
      {on && ctl("Photos in lists", <>{chip("onLists", true, "With the mark")}{chip("onLists", false, "Without")}{hint("the 480 px cards: home, search, rows")}</>)}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, margin: "10px 0" }}>
        {pic(big, "Product page", "1000 px", "mark-preview-page")}
        {pic(list, "In a list", "480 px", "mark-preview-list")}
        {pic(plain, "What Google gets", "no mark", "mark-preview-google")}
      </div>
      <ol style={{ ...body, fontSize: 12.5, margin: "0 0 8px", paddingLeft: 18 }}>{words.map((w) => <li key={w} style={{ margin: "3px 0" }}>{w}</li>)}</ol>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" data-testid="photo-mark-save" disabled={!changed} onClick={save} style={{ ...body, border: "none", borderRadius: 9, padding: "8px 16px", fontWeight: 800, fontSize: 13, cursor: changed ? "pointer" : "default", background: changed ? C.signal : "#e9edf1", color: changed ? C.onSignal : "#99a3ad" }}>Save</button>
        <span style={{ ...body, fontSize: 12, color: state && /Saving|Saved|New key/.test(state) ? C.muted : C.red }}>{state || (saved.savedAt ? `Last saved ${new Date(saved.savedAt).toLocaleString()}` : "Not changed yet: off.")}</span>
      </div>
      <div style={{ marginTop: 12, borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
        <div style={{ ...body, fontSize: 13, fontWeight: 800 }}>Google Shopping</div>
        <div style={{ ...body, fontSize: 12, color: C.muted, margin: "2px 0 6px" }}>
          Google refuses products whose photos have a watermark. Give Google Merchant Center these feed addresses: with the key, Google gets every photo without the mark. Each photo link in the feed carries its own code, so the clean photos cannot be guessed.
        </div>
        {on && <div role="alert" style={{ ...body, fontSize: 12, background: "#fff6dc", color: "#7a5200", borderRadius: 8, padding: "7px 10px", marginBottom: 6 }}>Put these addresses in Merchant Center before turning the mark on (once). The old addresses without the key give Google the photos with the mark.</div>}
        {[["en", "English feed"], ["ar", "Arabic feed"]].map(([k, l]) => (
          <div key={k} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "4px 0" }}>
            <b style={{ ...body, fontSize: 12.5, minWidth: 100 }}>{l}</b>
            <code data-testid={`feed-${k}`} style={{ fontSize: 11.5, background: "#f1f3f5", borderRadius: 6, padding: "3px 7px", wordBreak: "break-all" }}>{saved.feeds[k]}</code>
            <button type="button" onClick={() => copy(k)} style={{ ...body, fontSize: 11.5, fontWeight: 700, borderRadius: 7, padding: "3px 9px", cursor: "pointer", border: `1px solid ${C.line}`, background: "#fff" }}>{copied === k ? "Copied" : "Copy"}</button>
          </div>
        ))}
        <button type="button" onClick={newKey} style={{ ...body, marginTop: 6, fontSize: 11.5, fontWeight: 700, borderRadius: 7, padding: "4px 10px", cursor: "pointer", border: `1px solid ${C.line}`, background: "#fff", color: C.red }}>Make a new key</button>
        <span style={{ ...body, fontSize: 11.5, color: C.muted, marginLeft: 8 }}>only if an address leaks; then update it in Merchant Center</span>
      </div>
    </div>
  );
}
const box = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", margin: "0 0 12px 56px" };

/** patch-photo-mark: a 24-hour pass so the admin's photo pages show photos without the mark. */
let pass = null; let passAt = 0; let asking = null;      // patch-moderation-classify: asking = the request on its way
export function usePhotoPass() {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (pass && Date.now() - passAt < 12 * 3600 * 1000) return undefined;
    let alive = true;
    // patch-moderation-classify: one request for all the cards of a page (they ask at the same moment)
    if (!asking) asking = fetch(`${API_BASE_URL}/photo-mark/admin/pass`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.pass) { pass = d.pass; passAt = Date.now(); } }).catch(() => {}).finally(() => { asking = null; });
    asking.then(() => { if (alive && pass) redraw((x) => x + 1); });
    return () => { alive = false; };
  }, []);
  return pass;
}
/** A photo address with the pass added (photos under /uploads only). */
export function withPass(url) {
  if (!url || !pass || !/\/uploads\//.test(url) || /\/uploads\/p\//.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}k=${pass}`;
}
