// patch-product-photos: Admin > Settings > Product photos (how a product photo works, as a flow) and Admin > Products > Photos to check.
// Server: /product-photos/admin/* (services/api/src/modules/productPhotos).
import React, { useEffect, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

async function api(path, opts = {}) {
  const r = await fetch(`${API_BASE_URL}/product-photos/admin${path}`, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}`, ...(opts.headers || {}) } });
  if (r.status === 401) throw new SessionExpiredError("Session expired");
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const src = (u) => (!u ? "" : /^https?:/i.test(u) ? u : `${API_BASE_URL}${u}`);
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
    `Every product photo is put on a ${draft.background} background, 1000 × 1000, the part filling ${draft.fillPct}%${draft.shadow ? ", with a soft shadow" : ""}.`,
    "Writing that is not on the part is removed. The original photo is always kept.",
    draft.nightOnly ? "Photos that were there before are done at night (1:00 to 7:00 Riyadh time); new photos within minutes." : "All photos are done any time, one at a time; new photos first.",
    "A clean result goes live at once.",
    `If not sure (unclear cut-out, writing on the part, enlarged more than ${draft.enlargeCheck} times), the original stays live and the photo waits in Products › Photos to check, for admins only.`,
    `Photos under ${draft.tinyPx} px, or with no part found, go to the supplier, with a reminder every ${draft.remindDays} day${Number(draft.remindDays) === 1 ? "" : "s"}.`,
    draft.tell === "every" ? "You are told every time a photo needs checking." : draft.tell === "weekly" ? "You get a summary every Monday." : "You are told only when something fails.",
  ];
  return (
    <div data-testid="product-photo-rules" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: 18, alignItems: "start", width: "100%" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <span style={{ ...disp, fontSize: 17, fontWeight: 800 }}>How a product photo works</span>
          <span style={{ ...body, fontSize: 11.5, fontWeight: 800, color: C.gauge, background: "#e3f6ea", borderRadius: 999, padding: "3px 10px" }}>● Fully automatic</span>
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
        {step(3, "Leap checks the result", "Nothing uncertain goes live by itself.", (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 8 }}>
            {branch("g", "Clean result", <>Shown in the shop at once.<br />{tagEnd("Normal photo ✓")}</>)}
            {branch("y", "Not sure", <>The cut-out is unclear, writing is on the part, or it was enlarged more than {num("enlargeCheck", 1.5, 4, 0.5, "Enlarged more than")} times. The original stays in the shop until an admin decides.<br />{tagGo("Products › Photos to check")}</>)}
            {branch("r", "Can't be saved", <>Under {num("tinyPx", 100, 400, 10, "Too small under")} px, or no part found. The supplier is asked for a new photo, reminded every {num("remindDays", 1, 30, 1, "Remind every")} days.<br />{tagGo("Supplier: Photos to improve")}</>)}
          </div>
        ))}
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

const WHY = (n) => (n === "writing on the part" ? "Writing on the part was kept. Is it really on the part?" : /^enlarged/.test(n) ? `${n[0].toUpperCase()}${n.slice(1)}: check it is sharp enough.` : /cut-out/.test(n) ? "Cut-out not sure: the photo was only framed on grey, nothing cut." : n);

export function PhotosToCheck({ onSessionExpired }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); };
  const load = () => api("/check").then((d) => setItems(d.items)).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = async (it, action) => {
    setBusy(it.id); setError(null);
    try {
      await api(`/check/${it.id}`, { method: "POST", body: JSON.stringify({ action }) });
      setItems((l) => l.filter((x) => x.id !== it.id));
      setDone(action === "approve" ? `Approved: "${it.productName}" shows the improved photo.` : action === "keep" ? `"${it.productName}" keeps its original photo, framed on grey.` : `"${it.productName}" is on the supplier's list; they were told.`);
    } catch (err) { fail(err); } finally { setBusy(null); }
  };
  const btn = { ...body, border: "none", borderRadius: 9, padding: "8px 13px", fontWeight: 800, fontSize: 12.5, cursor: "pointer" };
  const box = (url, label, size) => (
    <div style={{ position: "relative", aspectRatio: "1", borderRadius: 10, overflow: "hidden", background: "#eef2f6", border: `1px solid ${C.line}` }}>
      {url && <img src={src(url)} alt={label} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />}
      <span style={{ position: "absolute", left: 6, top: 6, ...body, fontSize: 11, fontWeight: 800, borderRadius: 99, padding: "2px 8px", background: "rgba(15,28,38,.75)", color: "#fff" }}>{label}</span>
      {size && <span style={{ position: "absolute", right: 6, bottom: 6, ...body, fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "2px 6px", background: "#fff" }}>{size}</span>}
    </div>
  );
  return (
    <div data-testid="photos-to-check" style={{ padding: 24 }}>
      <div style={{ ...body, fontSize: 13, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
        <b>Until you decide, the shop keeps showing the original photo.</b> <span style={{ color: C.muted }}>Approve = the improved photo goes live. Keep original = the original stays, framed on grey. Ask supplier = it goes on the supplier's list and they are told.</span>
      </div>
      {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginBottom: 10 }}>{error}</div>}
      {done && <div role="status" style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.gauge, background: "#e5f6ee", borderRadius: 10, padding: "8px 12px", marginBottom: 10 }}>{done}</div>}
      {!items ? <div style={{ ...body, color: C.muted }}>Loading…</div> : items.length === 0 ? <div style={{ ...body, color: C.muted }}>Nothing to check. Every improved photo so far was clean.</div> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
          {items.map((it) => (
            <div key={it.id} data-testid="photo-check-card" style={{ background: "#fff", borderRadius: 14, padding: 12, border: `1px solid ${C.line}` }}>
              <div style={{ ...body, fontSize: 14, fontWeight: 800 }}>{it.productName}</div>
              <div style={{ ...body, fontSize: 12, color: C.muted, marginBottom: 8 }}>{it.supplierName || "—"}{it.oe ? ` · OE ${it.oe}` : ""}{it.uses > 1 ? ` · used by ${it.uses} products` : ""}</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {box(it.originalUrl, "Original (live now)", it.width ? `${it.width}×${it.height}` : null)}
                {box(it.improvedUrl, "Improved", "1000×1000")}
              </div>
              <div style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.amberInk || C.amber, margin: "8px 2px 0" }}>{(it.notes || []).map((n) => <div key={n}>⚠ {WHY(n)}</div>)}</div>
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <button type="button" disabled={busy === it.id} onClick={() => decide(it, "approve")} style={{ ...btn, background: C.signal, color: C.onSignal }}>Approve</button>
                <button type="button" disabled={busy === it.id} onClick={() => decide(it, "keep")} style={{ ...btn, background: "#fff", border: `1px solid ${C.line}`, color: C.ink }}>Keep original</button>
                <button type="button" disabled={busy === it.id} onClick={() => decide(it, "ask")} style={{ ...btn, background: "#fff", border: `1px solid ${C.line}`, color: C.ink }}>Ask supplier</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
