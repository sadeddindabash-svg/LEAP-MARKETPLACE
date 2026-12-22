// patch-product-photos: Admin > Settings > Product photos (how a product photo works, as a flow) and Admin > Products > Photos to check.
// patch-photo-backgrounds: every improved photo is checked here; the admin approves it with its own background, plain grey, or a background from
// the library (Settings > Product photos > Backgrounds), keeps the supplier's photo, or rejects it.
// Server: /product-photos/admin/* (services/api/src/modules/productPhotos).
import React, { useEffect, useRef, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";
import PhotoMark, { usePhotoPass, withPass } from "./PhotoMark";      // patch-photo-mark

async function api(path, opts = {}) {
  const r = await fetch(`${API_BASE_URL}/product-photos/admin${path}`, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}`, ...(opts.headers || {}) } });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const src = (u) => withPass(!u ? "" : /^https?:/i.test(u) ? u : `${API_BASE_URL}${u}`);      // patch-photo-mark: with the pass, photos without the mark
const GREYS = ["#F2F3F5", "#ECEEF1", "#E6E8EC", "#DDE1E6"];
const KEYS = ["background", "fillPct", "shadow", "nightOnly", "enlargeCheck", "tinyPx", "remindDays", "tell"];

export function ProductPhotoRules({ onSessionExpired }) {
  const [rules, setRules] = useState(null);
  const [draft, setDraft] = useState(null);
  const [info, setInfo] = useState(null);
  const [state, setState] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setState(err.message); };
  useEffect(() => {
    api("/rules").then((r) => { setRules(r); setDraft(r); }).catch(fail);
    api("/overview").then(setInfo).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!draft) return state ? <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red }}>{state}</div> : <div style={{ ...body, fontSize: 13, color: C.muted, padding: 12 }}>Loading the rules…</div>;
  const changed = KEYS.some((k) => String(draft[k]) !== String(rules[k]));
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setState(null); };
  const chip = (k, v, label, red) => (
    <button key={String(v)} type="button" aria-pressed={draft[k] === v} onClick={() => set(k, v)} style={{ ...body, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "5px 11px", cursor: "pointer", color: draft[k] === v ? "#fff" : C.ink, background: draft[k] === v ? (red ? C.red : C.navy) : "#fff", border: `1px solid ${draft[k] === v ? (red ? C.red : C.navy) : C.line}` }}>{label}</button>
  );
  const num = (k, min, max, step = 1, label) => <input type="number" aria-label={label || k} min={min} max={max} step={step} value={draft[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} style={{ ...body, width: 64, fontSize: 12.5, fontWeight: 800, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", textAlign: "center" }} />;
  const hint = (t) => <span style={{ ...body, fontSize: 11.5, color: C.muted }}>{t}</span>;
  const ctl = (label, content) => <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 0", borderTop: `1px dashed ${C.line}`, ...body, fontSize: 12.5 }}><b style={{ minWidth: 200 }}>{label}</b>{content}</div>;
  const branch = (tone, title, content) => {
    const t = { g: ["#9ed9b7", "#f3fbf6"], r: ["#f2b8b2", "#fff6f5"], y: ["#f6d58c", "#fffaf0"] }[tone];
    return <div style={{ border: `1.5px solid ${t[0]}`, background: t[1], borderRadius: 10, padding: "8px 10px", ...body, fontSize: 12 }}><b style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>{title}</b>{content}</div>;
  };
  const tagGo = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: C.ink, background: C.signal, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const tagEnd = (t) => <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 800, color: "#fff", background: C.gauge, borderRadius: 6, padding: "1px 7px" }}>{t}</span>;
  const step = (n, title, desc, children, last) => (
    <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 34, height: 34, borderRadius: "50%", background: C.navy, color: C.signal, fontWeight: 900, display: "grid", placeItems: "center", ...body }}>{n}</div>
        {!last && <div style={{ width: 3, flex: 1, background: C.line, margin: "4px 0" }} />}
      </div>
      <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ ...body, fontSize: 14.5, fontWeight: 800 }}>{title}</div>
        <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>{desc}</div>
        {children}
      </div>
    </div>
  );
  const save = async () => {
    setState("Saving…");
    try {
      const payload = Object.fromEntries(KEYS.map((k) => [k, ["fillPct", "enlargeCheck", "tinyPx", "remindDays"].includes(k) ? Number(draft[k]) : draft[k]]));
      const r = await api("/rules", { method: "PUT", body: JSON.stringify(payload) }); setRules(r); setDraft(r); setState("Saved. New settings are used for the photos improved from now on.");
    } catch (err) { fail(err); }
  };
  const c = (info && info.counts) || {};
  const queue = (c.waiting || 0) + (c.working || 0) + ((info && info.notScanned) || 0);
  const secs = (info && info.avgSeconds) || 4.5;
  const plain = [
    `Every product photo is improved to 1000 × 1000 with its own background, and the part is also cut out for a ${draft.background} background or one from the library, the part filling ${draft.fillPct}%${draft.shadow ? ", with a soft shadow" : ""}.`,
    "Writing that is not on the part is removed. The original photo is always kept.",
    draft.nightOnly ? "Photos that were there before are done at night (1:00 to 7:00 Riyadh time); new photos within minutes." : "All photos are done any time, one at a time; new photos first.",
    "Nothing goes live by itself: an admin checks every improved photo in Products › Photos to check and chooses its background. Until then the supplier's photo is shown.",
    `Photos Leap is not sure about (unclear cut-out, writing on the part, enlarged more than ${draft.enlargeCheck} times) are marked on the card.`,
    `Photos under ${draft.tinyPx} px, or with no part found, go to the supplier, with a reminder every ${draft.remindDays} day${Number(draft.remindDays) === 1 ? "" : "s"}.`,
    draft.tell === "every" ? "You are told every time a photo needs checking." : draft.tell === "weekly" ? "You get a summary every Monday." : "You are told only when something fails.",
  ];
  return (
    <div data-testid="product-photo-rules" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 18, alignItems: "start", width: "100%" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ ...disp, fontSize: 17, fontWeight: 800 }}>How a product photo works</span>
          <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: "#e3f6ea", borderRadius: 999, padding: "3px 10px" }}>● Every photo checked by an admin</span>
        </div>
        {info && info.models && !info.models.installed && (
          <div role="alert" data-testid="models-missing" style={{ ...body, fontSize: 12.5, color: C.redInk || C.red, background: C.redBg, borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
            The photo models are not installed on the server yet, so no photo is changed. Put {info.models.files.join(" and ")} in /srv/leap/models/photo.
          </div>
        )}
        {step(1, "A photo arrives", "Any way: single product, Add from a file, Bulk edit, the app. Every photo is improved, whatever its size.", <>
          {ctl("Smallest photo accepted", <><b>100 × 100</b>{hint("(the upload rule, unchanged)")}</>)}
          {ctl("Photos that were there before", <>{chip("nightOnly", true, "At night, 1:00 to 7:00")}{chip("nightOnly", false, "Any time")}{hint("New photos: within minutes")}</>)}
        </>)}
        {step(2, "Leap improves it", "On Leap's own server, no outside service. The original is always kept.", <>
          {ctl("Background", <>{GREYS.map((g) => (
            <button key={g} type="button" aria-label={`Background ${g}`} aria-pressed={draft.background === g} onClick={() => set("background", g)} style={{ width: 26, height: 26, borderRadius: 7, cursor: "pointer", background: g, border: `2px solid ${draft.background === g ? C.ink : C.line}` }} />
          ))}<b>{draft.background}</b></>)}
          {ctl("Part size", <>{num("fillPct", 70, 92, 1, "Part size")}{hint("% of the square (70 to 92)")}</>)}
          {ctl("Shadow under the part", <>{chip("shadow", true, "On")}{chip("shadow", false, "Off")}</>)}
          {ctl("Final size", <><b>1000 × 1000</b>{hint("square, part centred")}</>)}
          {ctl("Writing not on the part", <><b>Removed</b>{hint("names, OE numbers, phone numbers, “left/right” lines")}</>)}
        </>)}
        {step(3, "An admin checks it", "Nothing goes live by itself. Until an admin decides, the shop shows the supplier's photo.", (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8 }}>
            {branch("g", "Every improved photo", <>Approve with its own background, plain grey, or a background from the library; or keep the supplier's photo.<br />{tagGo("Products › Photos to check")}</>)}
            {branch("y", "Leap not sure", <>The cut-out is unclear, writing is on the part, or it was enlarged more than {num("enlargeCheck", 1.5, 4, 0.5, "Enlarged more than")} times: marked on the card.<br />{tagGo("Products › Photos to check")}</>)}
            {branch("r", "Can't be saved", <>Under {num("tinyPx", 100, 400, 10, "Too small under")} px, or no part found. The supplier is asked for a new photo, reminded every {num("remindDays", 1, 30, 1, "Remind every")} days.<br />{tagGo("Supplier: Photos to improve")}</>)}
          </div>
        ))}
        <PhotoBackgrounds onSessionExpired={onSessionExpired} />
        <PhotoMark onSessionExpired={onSessionExpired} />{/* patch-photo-mark */}
        {step(4, "What you are told", "Failures always come to you at once.", <>
          {ctl("Report", <>{chip("tell", "every", "Every time")}{chip("tell", "weekly", "Once a week (summary)")}{chip("tell", "fail", "Only when something fails")}</>)}
        </>, true)}
      </div>
      <div style={{ position: "sticky", top: 12, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: 14 }}>
        <div style={{ ...body, fontSize: 13.5, fontWeight: 800, marginBottom: 6 }}>In plain words</div>
        <ol data-testid="photo-rules-plain" style={{ ...body, fontSize: 12.5, margin: "0 0 12px", paddingLeft: 18 }}>{plain.map((t) => <li key={t} style={{ margin: "5px 0" }}>{t}</li>)}</ol>
        {info && (
          <div style={{ ...body, fontSize: 12, background: C.canvas, borderRadius: 10, padding: "8px 10px", marginBottom: 12 }}>
            Improved: <b>{(c.done || 0) + (c.kept || 0)}</b> · In the queue: <b>{queue}</b>{queue > 0 && <> (about {Math.max(1, Math.ceil((queue * secs) / 3600))} h of work)</>}<br />
            Waiting for you: <b>{c.check || 0}</b> · With suppliers: <b>{(c.tiny || 0) + (c.asked || 0)}</b>{c.failed ? <> · Failed: <b style={{ color: C.red }}>{c.failed}</b></> : null}
          </div>
        )}
        <button type="button" data-testid="photo-rules-save" disabled={!changed} onClick={save} style={{ ...body, width: "100%", border: "none", borderRadius: 9, padding: "9px 12px", fontWeight: 800, fontSize: 13, cursor: changed ? "pointer" : "not-allowed", background: C.signal, color: C.onSignal, opacity: changed ? 1 : 0.45 }}>Save</button>
        <div style={{ ...body, fontSize: 11.5, color: state && /Saving|Saved/.test(state) ? C.muted : C.red, marginTop: 8 }}>{state || (rules.updatedAt ? `Last saved ${new Date(rules.updatedAt).toLocaleString()}` : "Last saved: never")}</div>
      </div>
    </div>
  );
}

const WHY = (n) => (n === "writing on the part" ? "Writing on the part was kept. Is it really on the part?" : /^enlarged/.test(n) ? `${n[0].toUpperCase()}${n.slice(1)}: check it is sharp enough.` : /cut-out/.test(n) ? "Cut-out not sure: only its own background can be used." : n);

/** patch-photo-backgrounds: a picture only an admin may see (the preview): fetched with the sign-in, shown from memory */
function useAuthedPicture(path) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!path) { setUrl(null); return undefined; }
    let alive = true; let made = null;
    setUrl(null);
    fetch(`${API_BASE_URL}/product-photos/admin${path}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
      .then((r) => (r.ok ? r.blob() : null)).then((b) => { if (alive && b) { made = URL.createObjectURL(b); setUrl(made); } }).catch(() => {});
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [path]);
  return url;
}

/** patch-photo-backgrounds: Settings > Product photos > Backgrounds (the library the admin chooses from when approving a photo) */
export function PhotoBackgrounds({ onSessionExpired }) {
  const [items, setItems] = useState(null);
  const [name, setName] = useState("");
  const [file, setFile] = useState(null);
  const [state, setState] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setState(err.message); };
  const load = () => api("/backgrounds").then((d) => setItems(d.items)).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => {
    if (!file) return;
    setState("Uploading…");
    try {
      const fd = new FormData(); fd.append("name", name.trim() || file.name.replace(/\.[^.]+$/, "")); fd.append("photo", file);
      const r = await fetch(`${API_BASE_URL}/product-photos/admin/backgrounds`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}` }, body: fd });
      if (r.status === 401) throw new SessionExpiredError("Session expired");
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
      setItems((l) => [...(l || []), d]); setName(""); setFile(null); setState("Added to the library.");
    } catch (err) { fail(err); }
  };
  const toggle = async (b) => { try { const d = await api(`/backgrounds/${b.id}`, { method: "PATCH", body: JSON.stringify({ active: !b.active }) }); setItems((l) => l.map((x) => (x.id === b.id ? d : x))); } catch (err) { fail(err); } };
  const remove = async (b) => {
    if (!window.confirm(`Take "${b.name}" out of the library? Photos already approved on it keep their picture.`)) return;
    try { await api(`/backgrounds/${b.id}`, { method: "DELETE" }); setItems((l) => l.filter((x) => x.id !== b.id)); } catch (err) { fail(err); }
  };
  const on = (items || []).filter((b) => b.active).length;
  return (
    <div data-testid="photo-backgrounds" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 14px", margin: "0 0 12px 56px" }}>
      <div style={{ ...body, fontSize: 14.5, fontWeight: 800 }}>Backgrounds</div>
      <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 10 }}>
        Real photos of real surfaces (concrete, a workbench, cardboard, wood…), at least 500 × 500 px (1000 × 1000 or more is best). When approving a photo you choose one of these, so the shop does not look like one machine made it. Use only photos Leap may use: your own, or free-licence ones (Pixabay, Unsplash, Pexels).
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
        <input aria-label="Background name" placeholder="Name, e.g. Concrete floor" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} style={{ ...body, fontSize: 12.5, border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 9px", width: 210 }} />
        <input aria-label="Background photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files && e.target.files[0] ? e.target.files[0] : null)} style={{ ...body, fontSize: 12 }} />
        <button type="button" disabled={!file} onClick={add} style={{ ...body, border: "none", borderRadius: 9, padding: "8px 13px", fontWeight: 800, fontSize: 12.5, cursor: file ? "pointer" : "not-allowed", background: C.signal, color: C.onSignal, opacity: file ? 1 : 0.5 }}>Add to the library</button>
        <span style={{ ...body, fontSize: 12, color: state && /Uploading|Added/.test(state) ? C.muted : C.red }}>{state}</span>
      </div>
      {!items ? <div style={{ ...body, fontSize: 12.5, color: C.muted }}>Loading…</div> : items.length === 0 ? <div style={{ ...body, fontSize: 12.5, color: C.muted }}>No backgrounds yet. Until you add some, photos can be approved with their own background or plain grey.</div> : (
        <>
          <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 6 }}>{on} of {items.length} switched on</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: 10 }}>
            {items.map((b) => (
              <div key={b.id} data-testid="photo-background" style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 6, opacity: b.active ? 1 : 0.5 }}>
                <img src={src(b.url)} alt={b.name} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 7, display: "block" }} />
                <div style={{ ...body, fontSize: 12, fontWeight: 700, margin: "5px 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={b.name}>{b.name}</div>
                <div style={{ ...body, fontSize: 11, color: C.muted, marginBottom: 5 }}>Used {b.used} time{b.used === 1 ? "" : "s"}</div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" aria-pressed={b.active} onClick={() => toggle(b)} style={{ ...body, flex: 1, fontSize: 11.5, fontWeight: 700, borderRadius: 7, padding: "4px 6px", cursor: "pointer", border: `1px solid ${C.line}`, background: b.active ? C.navy : "#fff", color: b.active ? "#fff" : C.ink }}>{b.active ? "On" : "Off"}</button>
                  <button type="button" aria-label={`Remove ${b.name}`} onClick={() => remove(b)} style={{ ...body, fontSize: 11.5, borderRadius: 7, padding: "4px 7px", cursor: "pointer", border: `1px solid ${C.line}`, background: "#fff", color: C.red }}>✕</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// patch-photo-zoom: the mouse on one of the three pictures opens a big copy (520 x 520) beside the card, zoomed 2 times toward the mouse; it opens on
// the side of the card that has room (over the card when neither has), and closes when the mouse leaves the picture
const ZOOM_SIDE = 520;
function CheckCard({ it, backgrounds, busy, onDecide }) {
  const [zoom, setZoom] = useState(null);      // { url, label, x, y, left } while the mouse is on a picture
  const cardRef = useRef(null);
  const [choice, setChoice] = useState("own");
  const [all, setAll] = useState(false);
  const preview = useAuthedPicture(/^\d+$/.test(choice) ? `/check/${it.id}/preview?background=${choice}` : null);
  const byId = new Map(backgrounds.map((b) => [String(b.id), b]));
  const shown = it.cutoutUrl ? (all ? backgrounds : (it.suggested || []).map((id) => byId.get(String(id))).filter(Boolean)) : [];
  const result = choice === "own" ? src(it.ownBgUrl || it.improvedUrl) : choice === "grey" ? src(it.improvedUrl) : preview;
  const choiceName = choice === "own" ? "original background" : choice === "grey" ? "plain grey" : (byId.get(choice) || {}).name || "background";
  const tag = it.returned ? ["Was approved by Leap", "#fef3c7", "#92400e"] : (it.notes || []).length ? ["Leap not sure", "#fee2e2", "#991b1b"] : ["New", "#e0f2fe", "#075985"];
  const btn = { ...body, flex: 1, border: "none", borderRadius: 9, padding: "9px 10px", fontWeight: 800, fontSize: 12.5, cursor: "pointer" };
  const hover = (url, label) => (e) => {
    if (!url || !cardRef.current) return;
    const box = e.currentTarget.getBoundingClientRect(); const card = cardRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    const room = (typeof window !== "undefined" ? window.innerWidth : 1600) - card.right;
    const left = room >= ZOOM_SIDE + 16 ? card.width + 12 : card.left >= ZOOM_SIDE + 16 ? -(ZOOM_SIDE + 12) : Math.max(0, (card.width - ZOOM_SIDE) / 2);
    setZoom({ url, label, x, y, left });
  };
  const pic = (url, label, n, gold) => (
    <div style={{ minWidth: 0 }}>
      <div data-testid="photo-zoom-target" onMouseMove={hover(url, label)} onMouseLeave={() => setZoom(null)}
        style={{ position: "relative", aspectRatio: "1", borderRadius: 10, overflow: "hidden", background: "#eef2f6", cursor: url ? "zoom-in" : "default", border: gold ? `3px solid ${C.signal}` : `1px solid ${C.line}` }}>
        {url ? <img src={url} alt={label} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} /> : <div style={{ ...body, fontSize: 12, color: C.muted, display: "grid", placeItems: "center", height: "100%" }}>Making it…</div>}
      </div>
      <div style={{ ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, marginTop: 5 }}>{n} · {label}</div>
    </div>
  );
  const opt = (key, label, thumb) => (
    <button key={key} type="button" aria-pressed={choice === key} title={label} onClick={() => setChoice(key)}
      style={{ ...body, width: 74, padding: 3, borderRadius: 10, cursor: "pointer", background: "#fff", border: `2px solid ${choice === key ? C.signal : C.line}`, boxShadow: choice === key ? `0 0 0 2px ${C.navy}` : "none", fontSize: 10.5, fontWeight: 700, color: C.ink }}>
      <span style={{ display: "block", aspectRatio: "1", borderRadius: 7, overflow: "hidden", background: thumb && thumb[0] === "#" ? thumb : "#eef2f6", marginBottom: 3 }}>{thumb && thumb[0] !== "#" && <img src={thumb} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}</span>
      <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
    </button>
  );
  return (
    <div ref={cardRef} data-testid="photo-check-card" style={{ position: "relative", background: "#fff", borderRadius: 14, border: `1px solid ${C.line}` }}>
      {zoom && (
        <div data-testid="photo-zoom" aria-hidden="true" style={{ position: "absolute", top: 10, left: zoom.left, width: ZOOM_SIDE, height: ZOOM_SIDE, zIndex: 50, pointerEvents: "none", background: "#fff", borderRadius: 14, border: `1px solid ${C.line}`, boxShadow: "0 20px 50px rgba(7,32,47,0.35)", overflow: "hidden" }}>
          <img src={zoom.url} alt="" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block", transform: "scale(2)", transformOrigin: `${zoom.x * 100}% ${zoom.y * 100}%` }} />
          <span style={{ position: "absolute", left: 10, top: 10, ...body, fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "3px 10px", background: "rgba(11,49,70,0.85)", color: "#fff" }}>{zoom.label}</span>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "10px 12px", borderBottom: `1px solid ${C.line}`, borderRadius: "14px 14px 0 0" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...body, fontSize: 14, fontWeight: 800 }}>{it.productName}</div>
          <div style={{ ...body, fontSize: 12, color: C.muted }}>{it.supplierName || "—"}{it.oe ? ` · OE ${it.oe}` : ""}{it.uses > 1 ? ` · used by ${it.uses} products` : ""}</div>
        </div>
        <span style={{ ...body, fontSize: 10.5, fontWeight: 800, borderRadius: 6, padding: "2px 7px", background: tag[1], color: tag[2], whiteSpace: "nowrap" }}>{tag[0]}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8, padding: 10 }}>
        {pic(src(it.originalUrl), `Supplier's photo (shown now)${it.width ? `, ${it.width}×${it.height}` : ""}`, 1)}
        {pic(src(it.ownBgUrl || it.improvedUrl), "Improved by Leap, own background", 2)}
        {pic(result, `What buyers will see: ${choiceName}`, 3, true)}
      </div>
      {(it.notes || []).length > 0 && <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.amberInk || C.amber, padding: "0 12px 8px" }}>{it.notes.map((n) => <div key={n}>⚠ {WHY(n)}</div>)}</div>}
      <div style={{ padding: "8px 12px 10px", borderTop: `1px solid ${C.line}` }}>
        <div style={{ ...body, fontSize: 12.5, fontWeight: 800, marginBottom: 6 }}>Background</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "flex-start" }}>
          {opt("own", "Original background", src(it.ownBgUrl || it.improvedUrl))}
          {it.cutoutUrl && opt("grey", "Plain grey", src(it.improvedUrl))}
          {shown.map((b) => opt(String(b.id), b.name, src(b.url)))}
          {it.cutoutUrl && backgrounds.length > shown.length && !all && <button type="button" onClick={() => setAll(true)} style={{ ...body, height: 74, padding: "0 10px", borderRadius: 10, cursor: "pointer", border: `1.5px dashed ${C.line}`, background: "#fff", fontSize: 12, fontWeight: 800, color: C.navy }}>All {backgrounds.length} ›</button>}
        </div>
        {!it.cutoutUrl && <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 6 }}>Leap could not cut this part out clearly, so it keeps its own background.</div>}
      </div>
      <div style={{ display: "flex", gap: 8, padding: "10px 12px", borderTop: `1px solid ${C.line}` }}>
        <button type="button" disabled={busy} onClick={() => onDecide(it, "approve", choice, choiceName)} style={{ ...btn, background: C.gauge, color: "#fff" }}>{choice === "own" ? "Approve with original background" : `Approve on ${choiceName}`}</button>
        <button type="button" disabled={busy} onClick={() => onDecide(it, "keep")} style={{ ...btn, background: "#fff", border: `1px solid ${C.line}`, color: C.ink }}>Use supplier's photo</button>
        <button type="button" disabled={busy} onClick={() => onDecide(it, "ask")} style={{ ...btn, background: "#fff", border: `1px solid ${C.line}`, color: C.red }}>Reject</button>
      </div>
    </div>
  );
}

export function PhotosToCheck({ onSessionExpired }) {
  usePhotoPass();      // patch-photo-mark: the photos here come without the Leap mark
  const [items, setItems] = useState(null);
  const [backgrounds, setBackgrounds] = useState([]);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); };
  const load = () => api("/check").then((d) => { setItems(d.items); setBackgrounds(d.backgrounds || []); }).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = async (it, action, background, choiceName) => {
    setBusy(it.id); setError(null);
    try {
      await api(`/check/${it.id}`, { method: "POST", body: JSON.stringify(action === "approve" ? { action, background } : { action }) });
      setItems((l) => l.filter((x) => x.id !== it.id));
      setDone(action === "approve" ? `Approved: "${it.productName}" shows the photo on ${choiceName}.` : action === "keep" ? `"${it.productName}" keeps the supplier's photo as it was sent.` : `Rejected: "${it.productName}" is on the supplier's list and they were told; their photo stays until they send a new one.`);
    } catch (err) { fail(err); } finally { setBusy(null); }
  };
  const kind = (it) => (it.returned ? "returned" : (it.notes || []).length ? "unsure" : "new");
  const n = { all: (items || []).length, returned: 0, new: 0, unsure: 0 }; (items || []).forEach((it) => { n[kind(it)] += 1; });
  const list = (items || []).filter((it) => filter === "all" || kind(it) === filter);
  return (
    <div data-testid="photos-to-check" style={{ padding: 24 }}>
      <div style={{ ...body, fontSize: 13, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
        <b>Every improved photo waits here; until you decide, the shop shows the supplier's photo.</b> <span style={{ color: C.muted }}>Choose the background (its own, plain grey, or one from the library: Settings › Product photos), then approve. Use supplier's photo = it stays as it was sent. Reject = the supplier is asked for a new one.</span>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {[["all", "All waiting"], ["returned", "Was approved by Leap"], ["new", "New"], ["unsure", "Leap not sure"]].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={{ ...body, fontSize: 12.5, fontWeight: 700, borderRadius: 999, padding: "6px 12px", cursor: "pointer", border: `1px solid ${filter === k ? C.navy : C.line}`, background: filter === k ? C.navy : "#fff", color: filter === k ? "#fff" : C.ink }}>{l} ({n[k]})</button>
        ))}
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 10 }}>{error}</div>}
      {done && <div role="status" style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.gauge, background: "#e5f6ee", borderRadius: 10, padding: "8px 12px", marginBottom: 10 }}>{done}</div>}
      {!items ? <div style={{ ...body, color: C.muted }}>Loading…</div> : list.length === 0 ? <div style={{ ...body, color: C.muted }}>Nothing to check here.</div> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(460px, 1fr))", gap: 16 }}>
          {list.map((it) => <CheckCard key={it.id} it={it} backgrounds={backgrounds} busy={busy === it.id} onDecide={decide} />)}
        </div>
      )}
    </div>
  );
}
