import React, { useEffect, useRef, useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { Camera, X } from "lucide-react";
import { API_BASE_URL, SessionExpiredError, uploadEvidencePhoto } from "./auth";
import { useLang } from "./langContext";
import UploadDonut from "./UploadDonut";      // patch-hub-checkout-fixes

// The "Shipping cost" step (migration 127): once the parcel is packed, before it is shipped to the buyer, the hub enters what it paid the
// carrier, in its own currency. The hub never sees the planned cost, nor an amount after saving: only whether it may ship. A parcel dearer
// than planned needs a photo of it with its size and weight written on it, then waits for Leap's approval. Same as the hub app's
// lib/features/shipment/shipping_cost_card.dart.
const C = { ink: "#14171C", line: "#E4E6EA", card: "#FFFFFF", muted: "#6B7280", signal: "#F9B317", gauge: "#1E9D6B", gaugeBg: "#E4F5EC", amber: "#B9791F", amberBg: "#FCEFD8", red: "#C0362C", redBg: "#FBE7E5" };
const body = { fontFamily: "'Inter', sans-serif" };
const disp = { fontFamily: "'Barlow Condensed', sans-serif" };

const TEXT = {
  zh: {
    title: "运费", hint: "请填写您实际支付给承运商的运费。保存后才能发货给买家。",
    amount: "实际支付的运费", currency: "币种", carrier: "承运商", carrierPlaceholder: "例如 Aramex", receipt: "收据照片（可选）",
    save: "发送运费", saving: "发送中…",      // patch-parcel-cost-order
    cleared: "运费已记录。可以发货。", waiting: "运费已发送给 Leap 审核。请先不要发货：审核通过后会通知您。",
    needsPhoto: "Leap 需要包裹照片：请拍摄包裹，并在包裹上写明尺寸（长×宽×高）和重量。", parcelPhoto: "包裹照片（写明尺寸和重量），1 至 4 张", sendPhoto: "发送照片",
    shipLater: "运费通过后，才会显示“已发货给买家”步骤。",
    change: "✎ 修改金额", changeTitle: "修改金额", changeHint: "新金额会再次发送给 Leap 审核。", changeHintCleared: "如果新金额超出预算，将发送给 Leap 审核，审核通过前不能发货。",
    newAmount: "新金额", why: "原因（可选）", whyPlaceholder: "例如：承运商给了折扣", sendChange: "发送新金额", cancel: "取消", errSame: "这是相同的金额。",
    sentBack: "Leap 要求您重新填写运费。", note: "说明：", noteFrom: "Leap 的说明：", nextShip: "下一步：点击“已发货给买家”并填写运单号。",
    errAmount: "请填写大于 0 的运费。", errCarrier: "请填写承运商。", errPhoto: "请先拍摄包裹照片。", addPhoto: "添加照片", only: "金额仅 Leap 管理员可见。",
  },
  en: {
    title: "Shipping cost", hint: "Enter what you paid the carrier for this parcel. It can be shipped to the buyer once it is saved.",
    amount: "What you paid the carrier", currency: "Currency", carrier: "Carrier", carrierPlaceholder: "for example Aramex", receipt: "Receipt photo (optional)",
    save: "Send the cost", saving: "Sending…",      // patch-parcel-cost-order
    cleared: "Cost recorded. You can ship this parcel.", waiting: "Sent to Leap to check. Do not ship this parcel yet: you will see here when you can.",
    needsPhoto: "Leap asks for photos of the parcel with its size (L×W×H) and weight written on it.", parcelPhoto: "Parcel photos (size and weight written on it), 1 to 4", sendPhoto: "Send the photos",
    shipLater: "The “Shipped to buyer” step opens once the cost is cleared.",
    change: "✎ Change the amount", changeTitle: "Change the amount", changeHint: "It goes to Leap again with the new amount. Leap sees both amounts.", changeHintCleared: "If the new amount is over budget, it goes to Leap and you cannot ship until Leap approves.",
    newAmount: "New amount", why: "Why (optional)", whyPlaceholder: "for example: the carrier gave a discount", sendChange: "Send the new amount", cancel: "Cancel", errSame: "That is the same amount.",
    sentBack: "Leap asked you to enter the shipping cost again.", note: "Note:", noteFrom: "Note from Leap:", nextShip: "Next: press “Shipped to buyer” and enter the tracking number.",
    errAmount: "Enter what you paid, a number above 0.", errCarrier: "Enter the carrier.", errPhoto: "Take the parcel photo first.", addPhoto: "Add photo", only: "Only Leap's admins see the amounts.",
  },
};

async function call(token, shipmentId, body) {
  const response = await fetch(`${API_BASE_URL}/parcel-costs/hub/${encodeURIComponent(shipmentId)}`, body
    ? { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }
    : { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function OnePhoto({ photo, onPick, onRemove, busy, label, pct }) {
  if (photo) {
    return (
      <div style={{ position: "relative", width: 80, height: 80 }}>
        <img src={`${API_BASE_URL}${photo}`} alt="" style={{ width: 80, height: 80, objectFit: "cover", borderRadius: 8, border: `1px solid ${C.line}` }} />
        <button type="button" onClick={onRemove} style={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%", border: "none", background: C.red, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><X size={12} /></button>
      </div>
    );
  }
  return (
    <label style={{ width: 80, height: 80, borderRadius: 8, border: `1.5px dashed ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, cursor: "pointer", color: C.muted }}>
      {busy ? <UploadDonut pct={typeof pct === "number" ? pct : undefined} /> : <Camera size={20} />}
      <span style={{ fontSize: 10, ...body }}>{label}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" style={{ display: "none" }} disabled={busy} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onPick(f); }} />
    </label>
  );
}

/** `onChange(mayShip)` tells the page whether "Shipped to buyer" may be pressed. */
export default function ShippingCostCard({ shipmentId, token, onChange, onSessionExpired }) {
  const { lang } = useLang();
  const x = TEXT[lang] || TEXT.en;
  const [status, setStatus] = useState(null);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("");
  const [carrier, setCarrier] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [parcelPhotos, setParcelPhotos] = useState([]);      // patch-parcel-cost-order: 1 to 4
  const [busyPhoto, setBusyPhoto] = useState(null);
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);      // patch-parcel-cost-change
  const [newAmount, setNewAmount] = useState("");
  const [newCurrency, setNewCurrency] = useState("");
  const [why, setWhy] = useState("");
  const [error, setError] = useState(null);

  const take = (s) => { setStatus(s); onChange?.(!!s.mayShip); if (!currency) setCurrency(s.lastCurrency || "USD"); };
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired?.(); setError(err.message); };
  useEffect(() => { call(token, shipmentId).then(take).catch(fail); }, [shipmentId]); // eslint-disable-line react-hooks/exhaustive-deps
  // read again every 5 seconds, so Leap's approval (or a request to enter it again) appears by itself; what is being typed is not touched
  const shown = useRef("");
  shown.current = JSON.stringify(status);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return;
      call(token, shipmentId).then((s) => { if (JSON.stringify(s) !== shown.current) take(s); }).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [shipmentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const [sentPct, setSentPct] = useState(null);      // patch-hub-checkout-fixes: how much of the photo is sent (the donut)
  const upload = async (which, file) => {
    setBusyPhoto(which); setError(null); setSentPct(null);
    try { const r = await uploadEvidencePhoto(token, file, setSentPct); if (which === "receipt") setReceipt(r.url); else setParcelPhotos((list) => [...list, r.url].slice(0, 4)); } catch (err) { fail(err); } finally { setBusyPhoto(null); setSentPct(null); }
  };
  const save = async () => {
    const value = Number(String(amount).replace(",", "."));
    if (!(value > 0)) return setError(x.errAmount);
    if (!carrier.trim()) return setError(x.errCarrier);
    setSaving(true); setError(null);
    try { take(await call(token, shipmentId, { amount: value, currency, carrier: carrier.trim(), receiptPhoto: receipt || undefined })); } catch (err) { fail(err); } finally { setSaving(false); }
  };
  const sendPhoto = async () => {
    if (parcelPhotos.length === 0) return setError(x.errPhoto);
    setSaving(true); setError(null);
    try { take(await call(token, shipmentId, { parcelPhotos })); setParcelPhotos([]); } catch (err) { fail(err); } finally { setSaving(false); }
  };

  const sendChange = async () => {      // patch-parcel-cost-change
    const value = Number(String(newAmount).replace(",", "."));
    if (!(value > 0)) return setError(x.errAmount);
    setSaving(true); setError(null);
    try { const next = await call(token, shipmentId, { change: true, amount: value, currency: newCurrency || currency, why: why.trim() || undefined }); take({ currencies: status.currencies, lastCurrency: status.lastCurrency, ...next }); setChanging(false); setNewAmount(""); setWhy(""); }
    catch (err) { fail(err); } finally { setSaving(false); }
  };

  if (!status) return null;
  const label = { ...body, fontSize: 11.5, fontWeight: 700, color: C.muted, margin: "14px 0 6px", display: "block" };
  const input = { ...body, width: "100%", boxSizing: "border-box", borderRadius: 8, border: `1px solid ${C.line}`, padding: "10px 12px", fontSize: 13, background: "#fff" };
  const banner = (bg, color, text) => <div data-testid="shipping-cost-state" style={{ ...body, fontSize: 13, fontWeight: 600, color, background: bg, borderRadius: 8, padding: "11px 12px" }}>{text}</div>;
  const editing = status.state === "missing" || status.state === "sent_back";

  return (
    <div data-testid="shipping-cost-card" style={{ background: C.card, border: status.mayShip ? `2px solid ${C.gauge}` : `1px solid ${C.signal}`, borderRadius: 12, padding: 18 }}>
      <div style={{ ...disp, fontSize: 17, fontWeight: 700, color: C.ink, marginBottom: 4 }}>{x.title}</div>
      {status.mayShip && (      // patch-hub-checkout-fixes: hard to miss: a big green tick, the message, and what to do next
        <div data-testid="shipping-cost-state" role="status" style={{ ...body, display: "flex", gap: 12, alignItems: "center", background: C.gaugeBg, border: `2px solid ${C.gauge}`, borderRadius: 12, padding: 14 }}>
          <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: "50%", background: C.gauge, color: "#fff", fontSize: 22, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>✓</span>
          <span><b style={{ display: "block", fontSize: 16, color: "#14532D" }}>{x.cleared}</b><span style={{ fontSize: 12.5, color: "#14532D" }}>{x.nextShip}</span></span>
        </div>
      )}
      {status.state === "waiting" && banner(C.amberBg, "#5C4306", `⏸ ${x.waiting}`)}
      {status.state === "sent_back" && (      // patch-hub-checkout-fixes: the request and Leap's note on two lines
        <div data-testid="shipping-cost-state" style={{ ...body, marginBottom: 6, fontSize: 13, fontWeight: 600, color: C.red, background: C.redBg, borderRadius: 8, padding: "11px 12px", lineHeight: 1.5 }}>
          <div>{x.sentBack}</div>
          {status.adminNote && <div data-testid="shipping-cost-note" style={{ marginTop: 8, background: "#fff", border: "1px solid #EBC2BD", borderRadius: 7, padding: "8px 10px", color: C.ink, fontWeight: 500 }}><b style={{ color: C.red }}>{x.noteFrom}</b> {status.adminNote}</div>}
        </div>
      )}

      {status.state === "needs_photo" && (
        <>
          {banner(C.amberBg, "#5C4306", x.needsPhoto)}
          {status.adminNote && <div data-testid="shipping-cost-note" style={{ ...body, marginTop: 8, fontSize: 13, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 7, padding: "8px 10px", color: C.ink }}><b>{x.noteFrom}</b> {status.adminNote}</div>}
          <span style={label}>{x.parcelPhoto.toUpperCase()}</span>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {parcelPhotos.map((url) => <OnePhoto key={url} photo={url} label={x.addPhoto} onPick={() => {}} onRemove={() => setParcelPhotos((list) => list.filter((u) => u !== url))} />)}
            {parcelPhotos.length < 4 && <OnePhoto photo={null} busy={busyPhoto === "parcel"} pct={sentPct} label={x.addPhoto} onPick={(f) => upload("parcel", f)} onRemove={() => {}} />}
          </div>
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginTop: 10 }}>{error}</div>}
          <button type="button" onClick={sendPhoto} disabled={saving} style={{ ...body, width: "100%", marginTop: 14, padding: "12px 16px", borderRadius: 9, border: "none", background: saving ? "#D1D5DB" : "#0B3146", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{saving ? x.saving : x.sendPhoto}</button>
        </>
      )}

      {editing && (
        <>
          <div style={{ ...body, fontSize: 12.5, color: C.muted, margin: "4px 0 2px" }}>{x.hint}</div>
          <div data-hub-costgrid="" style={{ display: "grid", gridTemplateColumns: "1.3fr 0.8fr 1.3fr", gap: 10 }}>      {/* patch-hub-mobile-tablet */}
            <div><span style={label}>{x.amount.toUpperCase()}</span><input aria-label={x.amount} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={input} /></div>
            <div><span style={label}>{x.currency.toUpperCase()}</span>
              <select aria-label={x.currency} value={currency} onChange={(e) => setCurrency(e.target.value)} style={input}>{(status.currencies || ["USD"]).map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div><span style={label}>{x.carrier.toUpperCase()}</span><input aria-label={x.carrier} value={carrier} placeholder={x.carrierPlaceholder} onChange={(e) => setCarrier(e.target.value)} style={input} /></div>
          </div>
          <span style={label}>{x.receipt.toUpperCase()}</span>
          <OnePhoto photo={receipt} busy={busyPhoto === "receipt"} pct={sentPct} label={x.addPhoto} onPick={(f) => upload("receipt", f)} onRemove={() => setReceipt(null)} />
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginTop: 10 }}>{error}</div>}
          <button type="button" onClick={save} disabled={saving} style={{ ...body, width: "100%", marginTop: 14, padding: "12px 16px", borderRadius: 9, border: "none", background: saving ? "#D1D5DB" : "#0B3146", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{saving ? x.saving : x.save}</button>
          <div style={{ ...body, fontSize: 11, color: C.muted, marginTop: 8 }}>{x.only}</div>
        </>
      )}
      {status.canChange && !changing && (      // patch-parcel-cost-change: until the parcel is shipped
        <button type="button" data-testid="cost-change" onClick={() => { setChanging(true); setError(null); setNewCurrency(currency); }} style={{ ...body, marginTop: 12, padding: "9px 14px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{x.change}</button>
      )}
      {status.canChange && changing && (
        <div data-testid="cost-change-form" style={{ marginTop: 12, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, background: "#FAFAFA" }}>
          <div style={{ ...body, fontWeight: 800, fontSize: 13.5 }}>{x.changeTitle}</div>
          <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>{status.state === "cleared" ? x.changeHintCleared : x.changeHint}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 0.8fr", gap: 10 }}>
            <div><span style={label}>{x.newAmount.toUpperCase()}</span><input aria-label={x.newAmount} inputMode="decimal" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} style={input} /></div>
            <div><span style={label}>{x.currency.toUpperCase()}</span>
              <select aria-label={x.currency} value={newCurrency || currency} onChange={(e) => setNewCurrency(e.target.value)} style={input}>{(status.currencies || [currency || "USD"]).map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
          </div>
          <span style={label}>{x.why.toUpperCase()}</span><input aria-label={x.why} value={why} placeholder={x.whyPlaceholder} onChange={(e) => setWhy(e.target.value)} style={input} />
          {error && <div role="alert" style={{ ...body, fontSize: 12.5, color: C.red, marginTop: 10 }}>{error}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" onClick={sendChange} disabled={saving} style={{ ...body, flex: "1 1 180px", padding: "11px 14px", borderRadius: 9, border: "none", background: saving ? "#D1D5DB" : "#0B3146", color: "#fff", fontWeight: 700, fontSize: 13.5, cursor: saving ? "default" : "pointer" }}>{saving ? x.saving : x.sendChange}</button>
            <button type="button" onClick={() => { setChanging(false); setError(null); }} style={{ ...body, padding: "11px 14px", borderRadius: 9, border: `1px solid ${C.line}`, background: "#fff", fontWeight: 700, fontSize: 13.5, cursor: "pointer" }}>{x.cancel}</button>
          </div>
        </div>
      )}
      {!status.mayShip && <div data-testid="shipping-cost-ship-later" style={{ ...body, fontSize: 12, color: C.muted, marginTop: 12, borderTop: `1px dashed ${C.line}`, paddingTop: 10 }}>{x.shipLater}</div>}      {/* patch-parcel-cost-order */}
    </div>
  );
}
