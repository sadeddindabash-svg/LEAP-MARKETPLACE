import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken, fetchCategories, fetchPartsForCategory } from "./auth";

// patch-moderation-everything: every product a supplier adds waits here. A product that misses something (price, category/part, photos, video)
// says so on its card and cannot be approved; the admin fills the category and part, or asks the supplier for the rest ("Ask the supplier":
// the product goes back to the supplier and comes back marked "Supplier answered"). The Asked tab lists what Leap is waiting for, and the
// Changes tab a supplier's new price or category/part on a live product (buyers keep the current one until it is approved).
const K = { ink: "#14171C", muted: "#636B78", line: "#E4E6EA", navy: "#0B3146", gold: "#F9B317", red: "#C0362C", redBg: "#FBE1DE", green: "#0E5C40", greenBg: "#DDF3E8", amber: "#8A5A00", amberBg: "#FEF1D6", blue: "#1F4E9A", blueBg: "#E3ECFB" };
const font = { fontFamily: "'Manrope', 'Inter', system-ui, sans-serif" };
const pill = (bg, color) => ({ ...font, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color, whiteSpace: "nowrap" });
const btn = (kind) => ({ ...font, minHeight: 32, padding: "0 12px", borderRadius: 8, fontSize: 12.5, fontWeight: 800, cursor: "pointer",
  border: kind === "ghost" ? `1px solid ${K.line}` : "none", background: kind === "go" ? K.green : kind === "no" ? K.redBg : kind === "ink" ? K.navy : "#fff",
  color: kind === "go" || kind === "ink" ? "#fff" : kind === "no" ? K.red : K.ink });

async function call(method, path, body, onSessionExpired) {
  const res = await fetch(`${API_BASE_URL}${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && onSessionExpired) { onSessionExpired(); throw new Error("Your session has ended."); }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const MISSING_LABEL = { price: "Price", category: "Category", part: "Part", photos: "Photos", video: "Video" };
const ASK_LABEL = { photos: "Photos", price: "Price", video: "Video", category: "Category and part", other: "Something else" };
const money = (v, cur) => (v == null ? "—" : `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${cur || ""}`.trim());
const ago = (t) => { const d = Math.max(0, Date.now() - new Date(t).getTime()); const h = Math.floor(d / 3600000); return h < 1 ? "just now" : h < 48 ? `${h} h ago` : `${Math.floor(h / 24)} days ago`; };

/** All / Complete / Missing something / Supplier answered. */
export function moderationFilter(queue, f) {
  if (f === "complete") return queue.filter((m) => !(m.missing || []).length);
  if (f === "missing") return queue.filter((m) => (m.missing || []).length);
  if (f === "answered") return queue.filter((m) => m.supplierAnswered);
  return queue;
}
export function ModerationFilters({ queue, value, onChange }) {
  const n = (f) => moderationFilter(queue, f).length;
  const items = [["all", "All"], ["complete", "Complete"], ["missing", "Missing something"], ["answered", "Supplier answered"]];
  return (
    <div data-testid="moderation-filters" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {items.map(([id, label]) => (
        <button key={id} type="button" data-testid={`moderation-filter-${id}`} aria-pressed={value === id} onClick={() => onChange(id)}
          style={{ ...font, minHeight: 30, padding: "0 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer", border: `1px solid ${value === id ? K.ink : K.line}`, background: value === id ? K.ink : "#fff", color: value === id ? "#fff" : K.ink }}>
          {label} ({n(id)})
        </button>
      ))}
    </div>
  );
}

/** The labels above a card: Supplier answered, and the price. */
export function ModerationTags({ m }) {
  if (!m.supplierAnswered) return null;
  return <div style={{ display: "flex", gap: 5 }}><span data-testid="supplier-answered" style={pill(K.blueBg, K.blue)}>↩ Supplier answered</span></div>;
}

/** Under a card that misses something: what, the category and part to fill in, and "Ask the supplier". */
export function MissingBox({ m, onSessionExpired, onChanged, onAsk }) {
  const missing = m.missing || [];
  const [open, setOpen] = useState(false);
  const [cats, setCats] = useState([]);
  const [parts, setParts] = useState([]);
  const [cat, setCat] = useState(m.category || "");
  const [part, setPart] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const needsClass = missing.includes("category") || missing.includes("part");
  useEffect(() => { if (open && !cats.length) fetchCategories().then((c) => setCats(Array.isArray(c) ? c : [])).catch(() => setErr("Could not load the categories.")); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPart(""); setParts([]); if (open && cat) fetchPartsForCategory(cat).then((p) => setParts(Array.isArray(p) ? p : [])).catch(() => setErr("Could not load the parts.")); }, [cat, open]);
  if (!missing.length) return null;
  const save = async () => {
    setBusy(true); setErr(null);
    try { const d = await call("PATCH", `/catalog/products/${encodeURIComponent(m.id)}/moderation-classify`, { category: cat, part }, onSessionExpired); setOpen(false); onChanged({ category: d.category, part: d.part, missing: d.missing || [] }); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const sel = { ...font, minHeight: 32, borderRadius: 8, border: `1px solid ${K.line}`, padding: "0 8px", fontSize: 12.5, maxWidth: "100%" };
  return (
    <div data-testid="missing-box" style={{ ...font, border: `1px solid #F0C9C4`, background: "#FFF7F6", borderRadius: 10, padding: "8px 10px", fontSize: 12.5 }}>
      <div style={{ fontWeight: 800, color: K.red }}>Missing: {missing.map((x) => MISSING_LABEL[x] || x).join(", ")}</div>
      <div style={{ color: K.muted, fontSize: 11.5, marginTop: 2 }}>It cannot be approved until this is filled in.</div>
      {open && (
        <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
          <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} style={sel}>
            <option value="">Category…</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nameEn || c.name || c.id}</option>)}
          </select>
          <select aria-label="Part" value={part} disabled={!cat} onChange={(e) => setPart(e.target.value)} style={sel}>
            <option value="">Part…</option>
            {parts.map((p) => <option key={p.id} value={p.nameEn}>{p.nameEn}</option>)}
          </select>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" style={btn("go")} disabled={busy || !cat || !part} onClick={save}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" style={btn("ghost")} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
      {err && <div role="alert" style={{ color: K.red, marginTop: 6 }}>{err}</div>}
      {!open && (
        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
          {needsClass && <button type="button" data-testid="fill-class" style={btn("ghost")} onClick={() => setOpen(true)}>Fill category and part</button>}
          <button type="button" data-testid="ask-supplier" style={btn("ink")} onClick={() => onAsk(m)}>Ask the supplier…</button>
        </div>
      )}
    </div>
  );
}

/** "Ask the supplier": what to send, and a note. The product goes back to the supplier. */
export function AskDialog({ m, onClose, onDone, onSessionExpired }) {
  const start = (m.missing || []).map((x) => (x === "part" ? "category" : x)).filter((x, i, a) => a.indexOf(x) === i && ASK_LABEL[x]);
  const [asks, setAsks] = useState(start.length ? start : ["photos"]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const flip = (a) => setAsks((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a]));
  const send = async () => {
    setBusy(true); setErr(null);
    try { await call("POST", `/catalog/products/${encodeURIComponent(m.id)}/ask-supplier`, { asks, note }, onSessionExpired); onDone(m.id); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <div data-testid="ask-dialog" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(7,32,47,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div role="dialog" aria-modal="true" aria-label="Ask the supplier" style={{ ...font, width: "min(460px, 100%)", background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 30px 70px rgba(0,0,0,0.35)" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: K.navy }}>Ask the supplier</div>
        <div style={{ fontSize: 12.5, color: K.muted, marginTop: 4 }}>{m.supplierName} · {m.nameZh || m.name}. It goes back to them; when they send it, it comes back here marked “Supplier answered”. They are told in Chinese and English.</div>
        <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
          {Object.entries(ASK_LABEL).map(([a, label]) => (
            <label key={a} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" checked={asks.includes(a)} onChange={() => flip(a)} />{label}
            </label>
          ))}
        </div>
        <textarea aria-label="Note for the supplier" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={asks.includes("other") ? "What else should they send? (required)" : "A note for the supplier (optional)"}
          style={{ ...font, width: "100%", boxSizing: "border-box", marginTop: 10, minHeight: 70, borderRadius: 8, border: `1px solid ${K.line}`, padding: 8, fontSize: 12.5 }} />
        {err && <div role="alert" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
          <button type="button" style={btn("ghost")} onClick={onClose}>Cancel</button>
          <button type="button" data-testid="ask-send" style={btn("ink")} disabled={busy || !asks.length || (asks.includes("other") && !note.trim())} onClick={send}>{busy ? "Sending…" : "Send to the supplier"}</button>
        </div>
      </div>
    </div>
  );
}

const row = { ...font, display: "flex", gap: 12, alignItems: "center", padding: "12px 14px", background: "#fff", border: `1px solid ${K.line}`, borderRadius: 12 };
const thumb = (src) => (src ? <img src={`${API_BASE_URL}${src}`} alt="" style={{ width: 48, height: 48, borderRadius: 8, objectFit: "cover", border: `1px solid ${K.line}`, flex: "none" }} />
  : <div style={{ width: 48, height: 48, borderRadius: 8, background: "#F1F3F5", flex: "none" }} />);

/** What Leap asked suppliers for and is still waiting for. */
export function AskedList({ onSessionExpired, onCount }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState({});
  const load = () => call("GET", "/catalog/asked", null, onSessionExpired).then((d) => { setItems(d.items || []); onCount && onCount((d.items || []).length); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const remind = async (id) => { try { await call("POST", `/catalog/products/${encodeURIComponent(id)}/remind`, {}, onSessionExpired); setDone((d) => ({ ...d, [id]: true })); } catch (e) { setErr(e.message); } };
  if (err) return <div role="alert" style={{ ...font, color: K.red, fontSize: 13 }}>{err}</div>;
  if (!items) return <div style={{ ...font, color: K.muted, fontSize: 13 }}>Loading…</div>;
  if (!items.length) return <div style={{ ...font, color: K.muted, fontSize: 13, padding: 24, textAlign: "center", background: "#fff", borderRadius: 12, border: `1px solid ${K.line}` }}>Leap is not waiting for any supplier right now.</div>;
  return (
    <div data-testid="asked-list" style={{ display: "grid", gap: 8 }}>
      {items.map((x) => (
        <div key={x.id} style={row}>
          {thumb(x.image)}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13.5, fontWeight: 800, color: K.ink }}>{x.nameZh || x.name} <span style={{ color: K.muted, fontWeight: 600 }}>· OE {x.oemNumber || "—"}</span></div>
            <div style={{ fontSize: 12, color: K.muted, marginTop: 2 }}>{x.supplierName} · asked {ago(x.askedAt)} for {x.askedFor.map((a) => (ASK_LABEL[a] || a).toLowerCase()).join(", ")}{x.askNote ? ` · “${x.askNote}”` : ""}</div>
          </div>
          {done[x.id] ? <span style={pill(K.greenBg, K.green)}>Reminded ✓</span> : <button type="button" style={btn("ghost")} onClick={() => remind(x.id)}>Remind</button>}
        </div>
      ))}
    </div>
  );
}

/** A supplier's new price or category/part on a live product: approve, or reject with a reason. */
export function ChangesList({ onSessionExpired, onCount }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(null);
  const load = () => call("GET", "/catalog/change-requests", null, onSessionExpired).then((d) => { setItems(d.items || []); onCount && onCount((d.items || []).length); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = async (id, how) => {
    setBusy(id); setErr(null);
    try { await call("POST", `/catalog/change-requests/${id}/${how}`, how === "reject" ? { reason } : {}, onSessionExpired); setRejecting(null); setReason(""); await load(); }
    catch (e) { setErr(e.message); } finally { setBusy(null); }
  };
  if (!items) return err ? <div role="alert" style={{ ...font, color: K.red, fontSize: 13 }}>{err}</div> : <div style={{ ...font, color: K.muted, fontSize: 13 }}>Loading…</div>;
  return (
    <div data-testid="changes-list" style={{ display: "grid", gap: 8 }}>
      <div style={{ ...font, fontSize: 12.5, color: K.muted }}>Buyers keep seeing the current price and category until you approve. Stock changes are not held.</div>
      {err && <div role="alert" style={{ ...font, color: K.red, fontSize: 13 }}>{err}</div>}
      {!items.length && <div style={{ ...font, color: K.muted, fontSize: 13, padding: 24, textAlign: "center", background: "#fff", borderRadius: 12, border: `1px solid ${K.line}` }}>No changes waiting.</div>}
      {items.map((x) => {
        const up = x.price && x.price.to > x.price.from;
        const pct = x.price && x.price.from > 0 ? Math.round(((x.price.to - x.price.from) / x.price.from) * 100) : null;
        return (
          <div key={x.id} data-testid="change-row" style={{ ...row, flexWrap: "wrap" }}>
            {thumb(x.image)}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 800, color: K.ink }}>{x.nameZh || x.name} <span style={{ color: K.muted, fontWeight: 600 }}>· OE {x.oemNumber || "—"}</span></div>
              <div style={{ fontSize: 12, color: K.muted, marginTop: 2 }}>{x.supplierName} · sent {ago(x.sentAt)}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6, fontSize: 12.5 }}>
                {x.price && <span>Price: <s style={{ color: K.muted }}>{money(x.price.from, x.currencyCode)}</s> → <b>{money(x.price.to, x.currencyCode)}</b> <span style={pill(up ? K.amberBg : K.greenBg, up ? K.amber : K.green)}>{pct == null ? "" : `${pct > 0 ? "+" : ""}${pct}%`}</span></span>}
                {x.classification && <span>Part: <s style={{ color: K.muted }}>{x.classification.from.category} · {x.classification.from.part}</s> → <b>{x.classification.to.category} · {x.classification.to.part}</b></span>}
              </div>
            </div>
            {rejecting === x.id ? (
              <div style={{ display: "flex", gap: 6, flexBasis: "100%", alignItems: "center" }}>
                <input aria-label="Why (sent to the supplier)" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Why (sent to the supplier)"
                  style={{ ...font, flex: 1, minHeight: 32, borderRadius: 8, border: `1px solid ${K.line}`, padding: "0 10px", fontSize: 12.5 }} />
                <button type="button" style={btn("no")} disabled={busy === x.id || !reason.trim()} onClick={() => decide(x.id, "reject")}>Reject</button>
                <button type="button" style={btn("ghost")} onClick={() => { setRejecting(null); setReason(""); }}>Cancel</button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" data-testid="change-approve" style={btn("go")} disabled={busy === x.id} onClick={() => decide(x.id, "approve")}>Approve</button>
                <button type="button" style={btn("no")} onClick={() => setRejecting(x.id)}>Reject…</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** patch-moderation-classify: the review window's box: what is missing, the category and part chosen right here (with Leap's guess from the
 *  name: "Use this"), and "Ask the supplier" for the rest. Choosing the part saves both at once; then the box turns green. */
export function ReviewClassify({ m, onSessionExpired, onChanged, onAsk }) {
  const [setNow, setSetNow] = useState(null);      // { category, part } once saved here: the box stays, green
  const missing = (m.missing || []).filter((x) => !(setNow && (x === "category" || x === "part")));      // patch-moderation-guess: green at once, before the list reloads
  const needsClass = missing.includes("category") || missing.includes("part");
  const [cats, setCats] = useState([]);
  const [parts, setParts] = useState([]);
  const [cat, setCat] = useState(m.category || "");
  const [guess, setGuess] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [adding, setAdding] = useState(false);      // patch-moderation-guess: the "Add this part to Categories" form
  useEffect(() => { setCat(m.category || ""); setSetNow(null); setErr(null); setGuess(null); setAdding(false); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!needsClass) return;
    fetchCategories().then((c) => setCats(Array.isArray(c) ? c : [])).catch(() => setErr("Could not load the categories."));
    call("GET", `/catalog/products/${encodeURIComponent(m.id)}/moderation-suggest`, null, onSessionExpired).then(setGuess).catch(() => setGuess(null));
  }, [m.id, needsClass]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setParts([]); if (needsClass && cat) fetchPartsForCategory(cat).then((p) => setParts(Array.isArray(p) ? p : [])).catch(() => setErr("Could not load the parts.")); }, [cat, needsClass]);
  if (!missing.length && !setNow) return null;
  const save = async (category, part) => {
    if (!category || !part) return;
    setBusy(true); setErr(null);
    try {
      const d = await call("PATCH", `/catalog/products/${encodeURIComponent(m.id)}/moderation-classify`, { category, part }, onSessionExpired);
      setSetNow({ category: d.category, part: d.part });
      onChanged({ category: d.category, part: d.part, missing: d.missing || [] });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const catName = (id) => (cats.find((c) => c.id === id) || {}).nameEn || id;
  const rest = missing.filter((x) => x !== "category" && x !== "part");
  const ok = !missing.length;
  const sel = { ...font, width: "100%", minHeight: 36, borderRadius: 9, border: `1px solid ${K.line}`, padding: "0 10px", fontSize: 13, background: "#fff" };
  const label = { ...font, display: "block", fontSize: 12, fontWeight: 700, color: K.muted, marginBottom: 4 };
  // patch-moderation-guess: "found" = one sure part; "close" = up to 3 parts of the list to check; and a part the list does not have can be added
  const picks = guess && guess.state === "found" ? [{ category: guess.category, categoryName: guess.categoryName, part: guess.part }] : guess && (guess.state === "close" || guess.state === "many") ? guess.candidates || [] : [];
  const close = guess && guess.state !== "found";
  return (
    <div data-testid="review-classify" style={{ ...font, marginTop: 12, borderRadius: 10, padding: "12px 14px", border: `1px solid ${ok ? "#B7E3CC" : "#F0C9C4"}`, background: ok ? "#F1FBF5" : "#FFF7F6" }}>
      <div style={{ fontSize: 13.5, fontWeight: 800, color: ok ? K.green : K.red, marginBottom: needsClass || rest.length ? 8 : 0 }}>
        {ok ? `✓ ${setNow ? `${catName(setNow.category)} › ${setNow.part}: nothing is missing` : "Nothing is missing"}`
          : `It still needs ${missing.map((x) => ({ price: "a price", category: "a category", part: "a part", photos: "the photos", video: "a video" }[x] || x)).join(", ")}`}
      </div>
      {needsClass && (
        <>
          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 190 }}>
              <label style={label} htmlFor={`rc-cat-${m.id}`}>Category</label>
              <select id={`rc-cat-${m.id}`} value={cat} disabled={busy} onChange={(e) => setCat(e.target.value)} style={sel}>
                <option value="">Choose a category…</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.nameEn || c.name || c.id}</option>)}
              </select>
            </div>
            <div style={{ flex: 1, minWidth: 190 }}>
              <label style={label} htmlFor={`rc-part-${m.id}`}>Part</label>
              <select id={`rc-part-${m.id}`} value="" disabled={!cat || busy} onChange={(e) => save(cat, e.target.value)} style={sel}>
                <option value="">{busy ? "Saving…" : "Choose a part…"}</option>
                {parts.map((p) => <option key={p.id} value={p.nameEn}>{p.nameEn}</option>)}
              </select>
            </div>
            {!rest.length && <button type="button" data-testid="review-ask" style={btn("ghost")} onClick={() => onAsk(m)}>Ask the supplier…</button>}
          </div>
          {picks.length > 0 && (
            <div data-testid="review-guess" style={{ fontSize: 12, color: K.muted, marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span>{close ? "Close match from your Categories, check it:" : "From the supplier's name, Leap suggests:"}</span>
              {picks.map((g) => (
                <button key={`${g.category}|${g.part}`} type="button" disabled={busy} onClick={() => { setCat(g.category); save(g.category, g.part); }}
                  style={{ ...font, fontSize: 12, fontWeight: 800, borderRadius: 999, padding: "3px 10px", cursor: "pointer", border: `1px solid ${K.green}`, background: "#fff", color: K.green }}>
                  {g.categoryName || g.category} › {g.part}{g.nameZh ? ` (${g.nameZh})` : ""} · Use this
                </button>
              ))}
            </div>
          )}
          {guess && guess.state === "none" && <div style={{ fontSize: 12, color: K.muted, marginTop: 8 }}>Nothing in your Categories is close to this name.</div>}
          {!adding && <button type="button" data-testid="add-part-open" onClick={() => setAdding(true)} style={{ ...font, marginTop: 8, padding: 0, border: "none", background: "none", color: K.blue, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>＋ Not in the list? Add this part to Categories…</button>}
          {adding && <NewPartForm m={m} cats={cats} startCat={cat} words={(guess && guess.words) || ""} onSessionExpired={onSessionExpired} onCancel={() => setAdding(false)}
            onSaved={(d) => { setAdding(false); setSetNow({ category: d.category, part: d.part }); onChanged({ category: d.category, part: d.part, missing: d.missing || [] }); }} />}
        </>
      )}
      {rest.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, fontSize: 12.5, color: K.ink }}>
          <span>The supplier must send {rest.map((x) => ({ price: "the price", photos: "the photos", video: "the video" }[x] || x)).join(", ")}.</span>
          <button type="button" data-testid="review-ask" style={{ ...btn("ink"), marginLeft: "auto" }} onClick={() => onAsk(m)}>Ask the supplier…</button>
        </div>
      )}
      {err && <div role="alert" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

/** patch-moderation-guess: a part Admin > Categories does not have yet, added from the review window with the same rules as Categories
 *  (English and Arabic names, weight and package size for shipping) plus its Chinese name, so Leap's guess finds it from now on. */
const SIDES = [["Universal", "No side"], ["Left; Right", "Left / Right"], ["Front; Rear", "Front / Rear"], ["Front-Left; Front-Right; Rear-Left; Rear-Right", "4 corners"]];
export function NewPartForm({ m, cats, startCat, words, onSessionExpired, onCancel, onSaved }) {
  const name = String(m.nameZh || m.name || "");
  const side = /[左右]/.test(name) ? "Left; Right" : /[前后]/.test(name) ? "Front; Rear" : "Universal";
  const [f, setF] = useState({ category: startCat || "", nameEn: "", nameAr: "", nameZh: words || "", positions: side, weightKg: "", lengthCm: "", widthCm: "", heightCm: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const num = (v) => Number(v) > 0;
  const ready = f.category && f.nameEn.trim() && f.nameAr.trim() && f.nameZh.trim() && num(f.weightKg) && num(f.lengthCm) && num(f.widthCm) && num(f.heightCm);
  const save = async () => {
    setBusy(true); setErr(null);
    try { onSaved(await call("POST", `/catalog/products/${encodeURIComponent(m.id)}/moderation-new-part`, { ...f, weightKg: Number(f.weightKg), lengthCm: Number(f.lengthCm), widthCm: Number(f.widthCm), heightCm: Number(f.heightCm) }, onSessionExpired)); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const inp = { ...font, width: "100%", boxSizing: "border-box", minHeight: 34, borderRadius: 8, border: `1px solid ${K.line}`, padding: "0 9px", fontSize: 13, background: "#fff" };
  const lab = { ...font, display: "block", fontSize: 11.5, fontWeight: 700, color: K.muted, marginBottom: 3 };
  const field = (k, label, extra = {}) => (
    <div style={{ minWidth: 0 }}><label style={lab} htmlFor={`np-${k}-${m.id}`}>{label}</label>
      <input id={`np-${k}-${m.id}`} value={f[k]} onChange={(e) => set(k, e.target.value)} style={inp} {...extra} /></div>
  );
  return (
    <div data-testid="new-part-form" style={{ ...font, marginTop: 10, padding: 12, borderRadius: 10, background: "#fff", border: `1px dashed ${K.blue}` }}>
      <div style={{ fontSize: 13, fontWeight: 800, color: K.navy, marginBottom: 8 }}>Add a part to Categories</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
        <div><label style={lab} htmlFor={`np-cat-${m.id}`}>Category</label>
          <select id={`np-cat-${m.id}`} value={f.category} onChange={(e) => set("category", e.target.value)} style={inp}>
            <option value="">Choose a category…</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nameEn || c.name || c.id}</option>)}
          </select></div>
        {field("nameEn", "English name", { maxLength: 80, placeholder: "e.g. Fog Light Cover" })}
        {field("nameAr", "Arabic name", { maxLength: 80, dir: "rtl" })}
        {field("nameZh", "Chinese name (Leap finds the part by it)", { maxLength: 40 })}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 8, fontSize: 12, fontWeight: 700, color: K.muted }}>
        Sides:
        {SIDES.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={f.positions === v} onClick={() => set("positions", v)}
            style={{ ...font, fontSize: 12, fontWeight: 700, borderRadius: 999, padding: "3px 10px", cursor: "pointer", border: `1px solid ${f.positions === v ? K.ink : K.line}`, background: f.positions === v ? K.ink : "#fff", color: f.positions === v ? "#fff" : K.ink }}>{l}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8, marginTop: 8 }}>
        {field("weightKg", "Weight (kg)", { inputMode: "decimal" })}{field("lengthCm", "Length (cm)", { inputMode: "decimal" })}
        {field("widthCm", "Width (cm)", { inputMode: "decimal" })}{field("heightCm", "Height (cm)", { inputMode: "decimal" })}
      </div>
      <div style={{ fontSize: 11.5, color: K.muted, marginTop: 6 }}>The weight and package size set the shipping cost of every product with this part, as on the Categories page.</div>
      {err && <div role="alert" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
        <button type="button" style={btn("ghost")} onClick={onCancel}>Cancel</button>
        <button type="button" data-testid="add-part-save" style={btn("go")} disabled={!ready || busy} onClick={save}>{busy ? "Adding…" : "Add the part and use it"}</button>
      </div>
    </div>
  );
}
