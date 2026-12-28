import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken, fetchCategories, fetchPartsForCategory } from "./auth";
import { swapSides } from "./sideSwap";      // patch-side-twin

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
  if (!m.supplierAnswered && !m.textsCopied && !m.matchedIn) return null;
  return (
    <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
      {m.matchedIn && <span data-testid="matched-in" style={pill("#FFF4CC", "#6B4E00")}>Found in: {m.matchedIn}</span>}      {/* patch-moderation-search */}
      {m.supplierAnswered && <span data-testid="supplier-answered" style={pill(K.blueBg, K.blue)}>↩ Supplier answered</span>}
      {m.textsCopied && <span data-testid="texts-copied" style={{ ...pill(K.blueBg, K.blue), whiteSpace: "normal" }}>Names copied from the {m.textsCopied.side || "other"} side · check and approve</span>}      {/* patch-side-twin */}
    </div>
  );
}

/** Under a card that misses something: what, the category and part to fill in, and "Ask the supplier". */
export function MissingBox({ m, onSessionExpired, onChanged, onAsk, onAddPhotos }) {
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
          {missing.includes("photos") && onAddPhotos && <button type="button" data-testid="add-photos-open" style={btn("ghost")} onClick={() => onAddPhotos(m)}>＋ Photos</button>}      {/* patch-moderation-add-photos: opens the review window at the photo box */}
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
  const missingClass = missing.includes("category") || missing.includes("part");
  const [cats, setCats] = useState([]);
  const [parts, setParts] = useState([]);
  const [cat, setCat] = useState(m.category || "");
  const [guess, setGuess] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [adding, setAdding] = useState(false);      // patch-moderation-guess: the "Add this part to Categories" form
  const [photosSaved, setPhotosSaved] = useState(0);      // patch-moderation-add-photos: photos the admin just added (the box stays, green)
  // patch-category-change: the category and part always show, and "Change" corrects them even when the supplier or Leap already chose
  const [editing, setEditing] = useState(false);
  const [pickPart, setPickPart] = useState("");
  const [learned, setLearned] = useState(false);
  const needsClass = missingClass || editing;      // patch-category-change: the lists show when something is missing, or after "Change"
  useEffect(() => { setCat(m.category || ""); setSetNow(null); setErr(null); setGuess(null); setAdding(false); setPhotosSaved(0); setEditing(false); setPickPart(""); setLearned(false); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!needsClass) return;
    fetchCategories().then((c) => setCats(Array.isArray(c) ? c : [])).catch(() => setErr("Could not load the categories."));
    call("GET", `/catalog/products/${encodeURIComponent(m.id)}/moderation-suggest`, null, onSessionExpired).then(setGuess).catch(() => setGuess(null));
  }, [m.id, needsClass]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setParts([]); if (needsClass && cat) fetchPartsForCategory(cat).then((p) => setParts(Array.isArray(p) ? p : [])).catch(() => setErr("Could not load the parts.")); }, [cat, needsClass]);
  if (!missing.length && !setNow && !photosSaved && (m.spotCheck || !m.category || !m.part)) return null;      // patch-category-change: shown for every waiting product (a spot check is already live: changed on the product page)
  const save = async (category, part) => {
    if (!category || !part) return;
    setBusy(true); setErr(null);
    try {
      const d = await call("PATCH", `/catalog/products/${encodeURIComponent(m.id)}/moderation-classify`, { category, part }, onSessionExpired);
      setSetNow({ category: d.category, part: d.part });
      if (editing || (m.category && m.part)) setLearned(true);      // patch-category-change
      setEditing(false); setPickPart("");
      onChanged({ category: d.category, part: d.part, categoryName: (cats.find((c) => c.id === d.category) || {}).nameEn || undefined, missing: d.missing || [] });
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
        {ok ? `✓ ${photosSaved ? `${photosSaved} photo${photosSaved === 1 ? "" : "s"} added by you: nothing is missing` : setNow ? `${catName(setNow.category)} › ${setNow.part}: nothing is missing` : "Nothing is missing"}`
          : `It still needs ${missing.map((x) => ({ price: "a price", category: "a category", part: "a part", photos: "the photos", video: "a video" }[x] || x)).join(", ")}`}
      </div>
      {!missingClass && !editing && (setNow || (m.category && m.part)) && (      /* patch-category-change */
        <div data-testid="class-now" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: K.muted }}>Category and part:</span>
          <span data-testid="class-path" style={{ fontSize: 14, fontWeight: 800, color: K.ink }}>{setNow ? `${catName(setNow.category)} › ${setNow.part}` : `${m.categoryName || catName(m.category)} › ${m.part}`}</span>
          <span data-testid="class-by" style={pill(setNow ? K.greenBg : K.blueBg, setNow ? K.green : K.blue)}>{setNow ? "changed by you" : "set by the supplier or Leap"}</span>
          <button type="button" data-testid="class-change" style={{ ...btn("ghost"), marginLeft: "auto" }} onClick={() => { setCat((setNow && setNow.category) || m.category || ""); setPickPart((setNow && setNow.part) || m.part || ""); setLearned(false); setErr(null); setEditing(true); }}>Change</button>
        </div>
      )}
      {learned && !editing && <div data-testid="class-learned" style={{ fontSize: 12, color: K.green, marginTop: 6 }}>Saved. Leap will choose this part next time for names like this one.</div>}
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
              <select id={`rc-part-${m.id}`} value={editing ? pickPart : ""} disabled={!cat || busy} onChange={(e) => (editing ? setPickPart(e.target.value) : save(cat, e.target.value))} style={sel}>      {/* patch-category-change */}
                <option value="">{busy ? "Saving…" : "Choose a part…"}</option>
                {parts.map((p) => <option key={p.id} value={p.nameEn}>{p.nameEn}</option>)}
              </select>
            </div>
            {!rest.length && !editing && <button type="button" data-testid="review-ask" style={btn("ghost")} onClick={() => onAsk(m)}>Ask the supplier…</button>}
          </div>
          {editing && (      /* patch-category-change */
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
              <button type="button" data-testid="class-cancel" style={btn("ghost")} disabled={busy} onClick={() => { setEditing(false); setPickPart(""); setAdding(false); setErr(null); }}>Cancel</button>
              <button type="button" data-testid="class-save" style={btn("go")} disabled={busy || !cat || !pickPart} onClick={() => save(cat, pickPart)}>{busy ? "Saving…" : "Save"}</button>
            </div>
          )}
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
      {rest.includes("photos") && <AddPhotos m={m} onSessionExpired={onSessionExpired} onSaved={(d) => { setPhotosSaved((d.images || []).length); onChanged({ images: d.images, missing: d.missing || [] }); }} />}      {/* patch-moderation-add-photos */}
      {rest.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, fontSize: 12.5, color: K.ink }}>
          <span>{rest.includes("photos") ? "Or let the supplier send " : "The supplier must send "}{rest.map((x) => ({ price: "the price", photos: "the photos", video: "the video" }[x] || x)).join(", ")}.</span>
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

/** patch-moderation-add-photos: the admin adds the photos of a product that waits for review without any (design confirmed with the person via
 *  mockup). Each photo is uploaded as soon as it is chosen (same size rule as a supplier's photos), shown small, can be moved (← →) or removed
 *  (×); the first is the main photo. "Save photos" puts them on the product; "Missing: Photos" clears and Approve turns on. */
const MAX_ADD_PHOTOS = 4;
let photoKey = 0;
async function uploadProductPhoto(file, onSessionExpired) {
  const form = new FormData();
  form.append("image", file);
  const r = await fetch(`${API_BASE_URL}/uploads/product-image?purpose=product`, { method: "POST", headers: { Authorization: `Bearer ${getStoredToken()}` }, body: form });
  if (r.status === 401) { onSessionExpired && onSessionExpired(); throw new Error("Your session has expired. Please log in again."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Upload failed (${r.status})`);
  return d;
}
const photoSrc = (u) => (/^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
export function AddPhotos({ m, onSessionExpired, onSaved }) {
  const [pics, setPics] = useState([]);      // { key, preview, url, err, busy }
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const inputRef = React.useRef(null);
  const had = (m.images || []).length;      // photos it already has (when fewer than needed)
  useEffect(() => { setPics([]); setErr(null); }, [m.id]);
  useEffect(() => () => pics.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const addFiles = (list) => {
    const files = Array.from(list || []).filter((f) => /^image\//.test(f.type));
    if (!files.length) return;
    setErr(null);
    const room = MAX_ADD_PHOTOS - had - pics.length;
    if (files.length > room) setErr(`At most ${MAX_ADD_PHOTOS} photos${had ? `: it already has ${had}` : ""}.`);
    const added = files.slice(0, Math.max(0, room)).map((f) => ({ key: ++photoKey, file: f, preview: URL.createObjectURL(f), url: null, err: null, busy: true }));
    if (!added.length) return;
    setPics((cur) => [...cur, ...added]);
    added.forEach((p) => {
      uploadProductPhoto(p.file, onSessionExpired)
        .then((d) => setPics((now) => now.map((x) => (x.key === p.key ? { ...x, url: d.url, busy: false } : x))))
        .catch((e) => setPics((now) => now.map((x) => (x.key === p.key ? { ...x, err: e.message, busy: false } : x))));
    });
  };
  const move = (i, d) => setPics((cur) => { const n = [...cur]; const j = i + d; if (j < 0 || j >= n.length) return cur; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const remove = (i) => setPics((cur) => { const n = [...cur]; const [x] = n.splice(i, 1); if (x && x.preview) URL.revokeObjectURL(x.preview); return n; });
  const uploading = pics.some((p) => p.busy);
  const bad = pics.some((p) => p.err);
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const d = await call("PUT", `/catalog/products/${encodeURIComponent(m.id)}/moderation-photos`, { images: pics.map((p) => p.url) }, onSessionExpired);
      setPics([]);
      onSaved(d);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const tbtn = { ...font, border: "none", background: "#F1F4F7", borderRadius: 7, width: 30, height: 28, fontWeight: 800, color: K.ink, cursor: "pointer" };
  return (
    <div data-testid="add-photos" style={{ ...font, marginTop: 8 }}>
      {had + pics.length < MAX_ADD_PHOTOS && (
        <div data-testid="add-photos-drop"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragEnter={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer && e.dataTransfer.files); }}
          style={{ border: `2px dashed ${over ? K.navy : "#9FB3C4"}`, background: over ? "#F4F8FB" : "#fff", borderRadius: 12, padding: 16, textAlign: "center" }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: K.ink }}>Add the photos yourself</div>
          <div style={{ fontSize: 12, color: K.muted, marginTop: 2 }}>Drop photos here, or choose them. JPG, PNG or WebP, up to {MAX_ADD_PHOTOS} photos. The LEAP mark is put on them automatically, as on every product photo.</div>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden data-testid="add-photos-input" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <button type="button" style={{ ...btn("ink"), marginTop: 10 }} onClick={() => inputRef.current && inputRef.current.click()}>Choose photos…</button>
        </div>
      )}
      {pics.length > 0 && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 10, marginTop: 10 }}>
            {pics.map((p, i) => (
              <div key={p.key} data-testid="add-photo-thumb" style={{ position: "relative", border: `1px solid ${p.err ? "#F0C9C4" : K.line}`, borderRadius: 10, background: "#fff", overflow: "hidden" }}>
                <img src={p.preview || (p.url ? photoSrc(p.url) : "")} alt="" style={{ display: "block", width: "100%", aspectRatio: "1", objectFit: "contain", background: "#F3F5F7", opacity: p.busy ? 0.5 : 1 }} />
                {i === 0 && !p.err && <span style={{ position: "absolute", left: 6, top: 6, background: K.navy, color: K.gold, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "1px 8px" }}>Main</span>}
                {p.busy && <span style={{ position: "absolute", right: 6, top: 6, background: "#fff", color: K.muted, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "1px 8px" }}>Uploading…</span>}
                {p.err && <div role="alert" style={{ position: "absolute", inset: "auto 0 34px 0", background: "rgba(192,54,44,.92)", color: "#fff", fontSize: 10.5, fontWeight: 700, padding: "4px 6px" }}>{p.err}</div>}
                <div style={{ display: "flex", justifyContent: "space-between", padding: 4 }}>
                  <button type="button" aria-label="Move left" style={{ ...tbtn, opacity: i === 0 ? 0.35 : 1 }} disabled={i === 0 || busy} onClick={() => move(i, -1)}>←</button>
                  <button type="button" aria-label="Remove" style={tbtn} disabled={busy} onClick={() => remove(i)}>×</button>
                  <button type="button" aria-label="Move right" style={{ ...tbtn, opacity: i === pics.length - 1 ? 0.35 : 1 }} disabled={i === pics.length - 1 || busy} onClick={() => move(i, 1)}>→</button>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <span style={{ fontSize: 12, color: K.muted }}>{pics.length} photo{pics.length === 1 ? "" : "s"}{bad ? " · remove the photo with a problem first" : uploading ? " · uploading…" : ""}</span>
            <button type="button" style={{ ...btn("ghost"), marginLeft: "auto" }} disabled={busy} onClick={() => { pics.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)); setPics([]); }}>Remove all</button>
            <button type="button" data-testid="add-photos-save" style={btn("go")} disabled={busy || uploading || bad || !pics.length} onClick={save}>{busy ? "Saving…" : "Save photos"}</button>
          </div>
        </>
      )}
      {err && <div role="alert" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

/** patch-side-twin: the other side of this part (Left ↔ Right, Front ↔ Rear) waiting in Moderation gets the same English and Arabic names and
 *  descriptions with only the side words changed (design confirmed with the person via mockup). The swapped words are marked so they can be
 *  checked at a glance. The copy never approves the other side by itself: it waits marked "Names copied … check and approve", or "Approve both".
 *  "Do this every time I approve" (kept in this browser) copies on Confirm Approval when there is one twin an admin has not written. */
const AUTO_KEY = "leap.sideTwin.auto";
const readAuto = () => { try { return localStorage.getItem(AUTO_KEY) !== "0"; } catch { return true; } };
function Marked({ text, kind, dir }) {
  const { text: out, changed } = swapSides(text || "", kind);
  const parts = []; let at = 0;
  changed.forEach(([a, b], i) => { if (a > at) parts.push(out.slice(at, a)); parts.push(<mark key={i} style={{ background: "#FFE9A8", borderRadius: 3, padding: "0 2px", color: "inherit" }}>{out.slice(a, b)}</mark>); at = b; });
  parts.push(out.slice(at));
  return <div dir={dir} style={{ padding: "8px 10px", fontSize: 12.5 }}>{out ? parts : <span style={{ color: K.muted }}>(empty)</span>}</div>;
}
export function SideTwinBox({ m, texts, onSessionExpired, onCopied, onApproveBoth, autoRef, busy, onFill }) {
  const [info, setInfo] = useState(null);
  const [pick, setPick] = useState(null);
  const [auto, setAuto] = useState(readAuto);
  const [state, setState] = useState(null);      // { copied: data } | { ask: true } | { saving: true }
  const [err, setErr] = useState(null);
  useEffect(() => {
    let live = true; setInfo(null); setPick(null); setState(null); setErr(null);
    call("GET", `/catalog/products/${encodeURIComponent(m.id)}/side-twin`, null, onSessionExpired)
      .then((d) => { if (live) { setInfo(d); setPick(d.twins && d.twins.length === 1 ? d.twins[0].id : null); } }).catch(() => { if (live) setInfo(null); });
    return () => { live = false; };
  }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const twin = info && info.twins ? info.twins.find((t) => t.id === pick) : null;
  const copy = async (overwrite = false) => {
    if (!twin) return null;
    setErr(null); setState({ saving: true });
    try {
      const d = await call("POST", `/catalog/products/${encodeURIComponent(m.id)}/copy-to-twin`, { twinId: twin.id, ...texts, overwrite }, onSessionExpired);
      setState({ copied: d }); onCopied && onCopied(twin.id, d);
      return d;
    } catch (e) {
      if (/already wrote/.test(e.message)) { setState({ ask: true }); return null; }
      setErr(e.message); setState(null); return null;
    }
  };
  useEffect(() => {
    if (!autoRef) return undefined;
    autoRef.current = { productId: m.id, run: async () => (auto && info && info.twins && info.twins.length === 1 && !info.twins[0].written && !(state && state.copied) && texts.nameEn && texts.nameAr ? copy(false) : null) };
    return () => { if (autoRef.current && autoRef.current.productId === m.id) autoRef.current = null; };
  });
  if (!info || !info.kind) return null;
  const liveBox = info.live && info.live.length > 0 && onFill ? <LiveTwinBox key={m.id} info={info} texts={texts} onFill={onFill} /> : null;      // patch-side-live
  if (!info.twins || !info.twins.length) return liveBox;
  const copied = state && state.copied;
  const rows = [["English name", "nameEn", "ltr"], ["English description", "descriptionEn", "ltr"], ["Arabic name", "nameAr", "rtl"], ["Arabic description", "descriptionAr", "rtl"]];
  const cell = { padding: "8px 10px", fontSize: 12.5, borderBottom: `1px solid ${K.line}` };
  const head = { ...cell, background: "#F7F9FB", fontWeight: 800, fontSize: 11.5, color: K.muted };
  const twinMissing = copied ? copied.missing || [] : (twin && twin.missing) || [];
  return (
    <>
    {liveBox}
    <div data-testid="side-twin" style={{ ...font, marginTop: 14, borderRadius: 12, padding: 14, border: `1px solid ${copied ? "#B7E3CC" : "#BFD3EA"}`, background: copied ? "#F1FBF5" : "#F4F8FD" }}>
      <div style={{ fontSize: 15, fontWeight: 800, color: copied ? K.green : K.navy }}>
        {copied ? `✓ ${info.otherSide} side filled in` : `The ${info.otherSide} side is also waiting in Moderation`}
      </div>
      {info.twins.length > 1 && !copied && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 6, fontSize: 12.5 }}>
          <span style={{ color: K.muted }}>Which one is the {info.otherSide.toLowerCase()} side?</span>
          {info.twins.map((t) => (
            <button key={t.id} type="button" onClick={() => setPick(t.id)} style={{ ...btn(pick === t.id ? "ink" : "ghost"), minHeight: 28 }}>{t.oemNumber || t.nameZh}</button>
          ))}
        </div>
      )}
      {twin && (
        <>
          <div style={{ fontSize: 12.5, color: K.muted, marginTop: 2 }}>{twin.nameEn || twin.nameZh} · {twin.oemNumber || "no part no."} · {twin.nameZh} · same supplier</div>
          <div data-testid="side-twin-compare" style={{ display: "grid", gridTemplateColumns: "120px minmax(0,1fr) minmax(0,1fr)", border: `1px solid ${K.line}`, borderRadius: 10, overflow: "hidden", background: "#fff", marginTop: 10 }}>
            <div style={head} /><div style={head}>{info.otherSide} side now</div><div style={head}>{copied ? "Now (copied)" : "After copying"}</div>
            {rows.map(([label, f, dir]) => (
              <React.Fragment key={f}>
                <div style={{ ...cell, fontWeight: 700, color: K.muted, fontSize: 11.5 }}>{label}</div>
                <div dir={dir} style={{ ...cell, color: "#7B8590" }}>{twin[f] || "(empty)"}</div>
                <div style={{ borderBottom: `1px solid ${K.line}` }}><Marked text={texts[f]} kind={info.kind} dir={dir} /></div>
              </React.Fragment>
            ))}
          </div>
          {state && state.ask && (
            <div role="alert" style={{ marginTop: 10, fontSize: 12.5, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span>An admin already wrote the names of the {info.otherSide.toLowerCase()} side. Replace them with these?</span>
              <button type="button" style={btn("no")} onClick={() => copy(true)}>Replace</button>
              <button type="button" style={btn("ghost")} onClick={() => setState(null)}>Keep theirs</button>
            </div>
          )}
          {!copied && !(state && state.ask) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
                <input type="checkbox" data-testid="side-twin-auto" checked={auto} onChange={(e) => { setAuto(e.target.checked); try { localStorage.setItem(AUTO_KEY, e.target.checked ? "1" : "0"); } catch { /* none */ } }} style={{ width: 18, height: 18 }} />
                Do this every time I approve a part whose other side is waiting
              </label>
              <button type="button" data-testid="side-twin-copy" style={{ ...btn("ink"), marginLeft: "auto" }} disabled={busy || (state && state.saving) || !texts.nameEn || !texts.nameAr}
                onClick={() => copy(false)}>{state && state.saving ? "Copying…" : `Copy to the ${info.otherSide} side`}</button>
            </div>
          )}
          {copied && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10, fontSize: 12.5 }}>
              <span style={{ color: K.green, fontWeight: 700 }}>It waits in the list as "Names copied from the {info.side} side · check and approve".</span>
              {twinMissing.length > 0 && <span style={{ color: K.red }}>The {info.otherSide.toLowerCase()} side still needs {twinMissing.join(", ")}.</span>}
              <button type="button" data-testid="side-twin-approve-both" style={{ ...btn("go"), marginLeft: "auto" }} disabled={busy || twinMissing.length > 0}
                onClick={() => onApproveBoth && onApproveBoth(twin.id, copied)}>Approve both</button>
            </div>
          )}
        </>
      )}
      {err && <div role="alert" style={{ color: K.red, fontSize: 12.5, marginTop: 6 }}>{err}</div>}
    </div>
    </>
  );
}

/** patch-moderation-search: the search box above the Moderation list (design confirmed with the person via mockup). The search runs on the server
 *  over every waiting product: part number (dashes and spaces do not matter), English, Arabic and Chinese names, car and supplier.
 *  "/" anywhere on the page jumps to it; Esc clears it. */
export function ModerationSearch({ value, onChange, q, shown, total, busy }) {
  const ref = React.useRef(null);
  useEffect(() => {
    const key = (e) => {
      const t = e.target; const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing) { e.preventDefault(); ref.current && ref.current.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <div data-testid="moderation-search" style={{ ...font }}>
      <div style={{ position: "relative" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={K.muted} strokeWidth="2.2" aria-hidden="true" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)" }}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input ref={ref} type="search" value={value} aria-label="Search in Moderation" data-testid="moderation-search-input" autoComplete="off"
          placeholder="Search: part number, name (English, عربي, 中文), car or supplier"
          onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onChange(""); } }}
          style={{ ...font, width: "100%", height: 46, border: "1.5px solid #C9D3DD", borderRadius: 12, padding: "0 44px 0 42px", fontSize: 15, background: "#fff", boxSizing: "border-box" }} />
        {value && <button type="button" aria-label="Clear the search" onClick={() => { onChange(""); ref.current && ref.current.focus(); }}
          style={{ ...font, position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "#EEF1F5", borderRadius: 999, width: 28, height: 28, fontWeight: 800, color: K.muted, cursor: "pointer" }}>×</button>}
      </div>
      <div data-testid="moderation-search-result" style={{ fontSize: 12.5, color: K.muted, marginTop: 6 }}>
        {q ? (busy ? "Searching…" : <><b style={{ color: K.ink }}>{total}</b> waiting {total === 1 ? "product matches" : "products match"} "<b style={{ color: K.ink }}>{q}</b>"{total > shown ? ` (the first ${shown} are shown)` : ""}</>)
          : <>Press <b>/</b> to search · <b>Esc</b> clears it</>}
      </div>
    </div>
  );
}

/** patch-side-live: the other side of this part is already live on the website (design confirmed with the person via mockup): its English and Arabic
 *  names and descriptions, with only the side words changed, can fill this window's four fields. Nothing is saved until the admin approves or
 *  presses "Save, approve later"; "Put mine back" undoes it. */
function LiveTwinBox({ info, texts, onFill }) {
  const [pick, setPick] = useState(info.live[0].id);
  const [mine, setMine] = useState(null);
  const tw = info.live.find((x) => x.id === pick) || info.live[0];
  const rows = [["English name", "nameEn", "ltr"], ["English description", "descriptionEn", "ltr"], ["Arabic name", "nameAr", "rtl"], ["Arabic description", "descriptionAr", "rtl"]];
  const cell = { padding: "8px 10px", fontSize: 12.5, borderBottom: `1px solid ${K.line}` };
  const head = { ...cell, background: "#F7F9FB", fontWeight: 800, fontSize: 11.5, color: K.muted };
  const use = () => {
    const out = {};
    rows.forEach(([, f]) => { out[f] = tw[f] ? swapSides(tw[f], info.kind).text : texts[f] || ""; });
    setMine({ ...texts }); onFill(out);
  };
  return (
    <div data-testid="side-live" style={{ ...font, marginTop: 14, borderRadius: 12, padding: 14, border: "1px solid #B7E3CC", background: "#F1FBF5" }}>
      <div style={{ fontSize: 15, fontWeight: 800, color: K.green }}>{mine ? `✓ Filled in from the ${info.otherSide} side` : `The ${info.otherSide} side is already live: use its names?`}</div>
      {info.live.length > 1 && !mine && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 6, fontSize: 12.5 }}>
          <span style={{ color: K.muted }}>Which one?</span>
          {info.live.map((t) => <button key={t.id} type="button" onClick={() => setPick(t.id)} style={{ ...btn(pick === t.id ? "ink" : "ghost"), minHeight: 28 }}>{t.oemNumber || t.nameZh}</button>)}
        </div>
      )}
      <div style={{ fontSize: 12.5, color: K.muted, marginTop: 2 }}>{tw.nameEn || tw.nameZh} · {tw.oemNumber || "no part no."} · {tw.nameZh} · live on the website</div>
      <div data-testid="side-live-compare" style={{ display: "grid", gridTemplateColumns: "120px minmax(0,1fr) minmax(0,1fr)", border: `1px solid ${K.line}`, borderRadius: 10, overflow: "hidden", background: "#fff", marginTop: 10 }}>
        <div style={head} /><div style={head}>{info.otherSide} side (live)</div><div style={head}>For this {info.side} part</div>
        {rows.map(([label, f, dir]) => (
          <React.Fragment key={f}>
            <div style={{ ...cell, fontWeight: 700, color: K.muted, fontSize: 11.5 }}>{label}</div>
            <div dir={dir} style={{ ...cell, color: "#7B8590" }}>{tw[f] || "(empty)"}</div>
            <div style={{ borderBottom: `1px solid ${K.line}` }}>{tw[f] ? <Marked text={tw[f]} kind={info.kind} dir={dir} /> : <div style={{ padding: "8px 10px", fontSize: 12.5, color: K.muted }}>(keeps yours)</div>}</div>
          </React.Fragment>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12, fontSize: 12.5 }}>
        {!mine ? (
          <>
            <span style={{ color: K.muted }}>Only fills the fields above. Nothing is saved until you approve or press "Save, approve later".</span>
            <button type="button" data-testid="side-live-use" style={{ ...btn("ink"), marginLeft: "auto" }} disabled={!tw.nameEn && !tw.nameAr} onClick={use}>Use the {info.otherSide} side's names</button>
          </>
        ) : (
          <>
            <span style={{ color: K.green, fontWeight: 700 }}>Check the fields, then approve.</span>
            <button type="button" data-testid="side-live-undo" style={{ ...btn("ghost"), marginLeft: "auto" }} onClick={() => { onFill(mine); setMine(null); }}>Put mine back</button>
          </>
        )}
      </div>
    </div>
  );
}
