// patch-part-offers: Orders > "Offers from Leap": a part this supplier doesn't list yet (confirmed with the person via mockup).
// The supplier sees the part (names, OEM number, photo, quantity), never Leap's or another supplier's price. Accept = price, stock and
// days to ship; the part is then added to their products (live) and the order is theirs (or Leap checks a price above its limit).
import React, { useEffect, useState } from "react";
import { C } from "./theme";
import { useLang } from "./langContext";
import { tx, tt } from "./i18n";
import { useAutoRefresh, setIfChanged } from "./autoRefresh";
import { getStoredToken, SessionExpiredError, fetchPartOffers, acceptPartOffer, declinePartOffer } from "./auth";

const left = (iso, lang) => { const ms = new Date(iso).getTime() - Date.now(); if (!(ms > 0)) return tx(lang, "已超时", "time is up"); const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); return tx(lang, tt`剩余 ${h} 小时 ${m} 分`, tt`${h} h ${m} min left`); };
const input = { width: "100%", boxSizing: "border-box", marginTop: 5, border: `1px solid ${C.line || "#E4E6EA"}`, borderRadius: 10, padding: "9px 11px", font: "inherit", fontSize: 14, fontWeight: 700, background: "#fff" };

function OfferCard({ offer, lang, onDone, onSessionExpired }) {
  const [form, setForm] = useState(() => Object.fromEntries(offer.items.map((i) => [i.productId, { price: "", stock: String(i.quantity) }])));
  const [days, setDays] = useState("3");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (id, k, v) => setForm((f) => ({ ...f, [id]: { ...f[id], [k]: v } }));
  const ready = offer.items.every((i) => Number(form[i.productId].price) > 0 && Number(form[i.productId].stock) >= i.quantity) && Number(days) >= 1;
  const run = async (call, okText) => {
    setBusy(true); setError(null);
    try { const r = await call(); onDone(typeof okText === "function" ? okText(r) : okText); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); }
    finally { setBusy(false); }
  };
  const accept = () => run(() => acceptPartOffer(getStoredToken(), offer.id, { items: offer.items.map((i) => ({ productId: i.productId, price: Number(form[i.productId].price), stock: Number(form[i.productId].stock) })), shipDays: Number(days) }),
    (r) => (r && r.status === "accepted"
      ? tx(lang, tt`✓ 已接受：订单 ${offer.orderId} 归您了，请在 ${days} 天内备货发货。该配件已加入您的产品（已上架）。`, tt`✓ Accepted: order ${offer.orderId} is yours. Prepare and ship it within ${days} days. The part is now in your products, live.`)
      : tx(lang, tt`已发送给 Leap：Leap 将核对您的价格，并尽快通知您（订单 ${offer.orderId}）。`, tt`Sent to Leap: Leap checks your price and tells you soon (order ${offer.orderId}).`)));
  const decline = () => run(() => declinePartOffer(getStoredToken(), offer.id), tx(lang, tt`已拒绝订单 ${offer.orderId}，无需其他操作。`, tt`Declined order ${offer.orderId}. Nothing more to do.`));
  return (
    <div data-testid={`part-offer-${offer.id}`} style={{ border: `2px solid ${C.signal}`, borderRadius: 16, overflow: "hidden", background: "#fff", marginBottom: 12 }}>
      <div style={{ background: `linear-gradient(120deg, ${C.navyDeep || "#0B3146"}, ${C.navy})`, color: "#fff", padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div><b style={{ fontSize: 15 }}>{tx(lang, "Leap 的新报价：您尚未上架的配件", "New offer from Leap: a part you don't list yet")}</b><br /><span style={{ fontSize: 12, color: "#b9c8d3" }}>{tx(lang, tt`订单 ${offer.orderId} · 请回复以接单`, tt`Order ${offer.orderId} · answer to keep it`)}</span></div>
        <span data-testid={`part-offer-left-${offer.id}`} style={{ background: "#FFF4D6", color: "#7a4e00", borderRadius: 999, padding: "4px 11px", fontWeight: 800, fontSize: 12.5 }}>⏱ {left(offer.respondBy, lang)}</span>
      </div>
      {offer.items.map((i) => (
        <div key={i.productId} style={{ padding: "14px 16px", display: "grid", gridTemplateColumns: "96px 1fr", gap: 14, borderBottom: `1px solid ${C.line || "#E4E6EA"}` }}>
          {i.photo ? <img src={i.photo} alt="" style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 12, background: "#eef0f3" }} /> : <div style={{ width: 96, height: 96, borderRadius: 12, background: "#eef0f3" }} />}
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "3px 10px", fontSize: 13.5 }}>
              <span style={{ color: C.muted }}>{tx(lang, "配件", "Part")}</span><b>{i.name}</b>
              {i.nameEn && i.nameEn !== i.name && <><span style={{ color: C.muted }}>English</span><b>{i.nameEn}</b></>}
              <span style={{ color: C.muted }}>{tx(lang, "OEM 编号", "OEM number")}</span><b>{i.oemNumber}</b>
              {i.position && <><span style={{ color: C.muted }}>{tx(lang, "位置", "Position")}</span><b>{i.position}</b></>}
              <span style={{ color: C.muted }}>{tx(lang, "数量", "Quantity")}</span><b>{i.quantity}</b>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, marginTop: 10 }}>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: C.muted }}>{tx(lang, "您的单价 (¥)", "Your price per piece (¥)")}
                <input data-testid={`part-offer-price-${offer.id}-${i.productId}`} inputMode="decimal" value={form[i.productId].price} onChange={(e) => set(i.productId, "price", e.target.value)} style={input} /></label>
              <label style={{ fontSize: 11.5, fontWeight: 800, color: C.muted }}>{tx(lang, "您的库存", "Stock you have")}
                <input data-testid={`part-offer-stock-${offer.id}-${i.productId}`} inputMode="numeric" value={form[i.productId].stock} onChange={(e) => set(i.productId, "stock", e.target.value)} style={input} /></label>
            </div>
          </div>
        </div>
      ))}
      <div style={{ padding: "12px 16px", display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", background: "#FAFBFC" }}>
        <label style={{ fontSize: 11.5, fontWeight: 800, color: C.muted, width: 140 }}>{tx(lang, "发货天数", "Days to ship")}
          <input data-testid={`part-offer-days-${offer.id}`} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} style={input} /></label>
        <div style={{ fontSize: 12.5, color: C.muted, flex: 1, minWidth: 220, lineHeight: 1.45 }}>{tx(lang, "接受后，该配件将以您的价格和库存加入您的产品并上架，名称、照片和适配车型不变。", "If you accept, this part is added to your products with your price and stock, and goes live with the same names, photos and cars.")}</div>
        <button data-testid={`part-offer-decline-${offer.id}`} disabled={busy} onClick={decline} style={{ border: `1px solid ${C.line || "#E4E6EA"}`, background: "#fff", borderRadius: 11, padding: "11px 16px", fontWeight: 700, fontSize: 13.5, cursor: "pointer" }}>{tx(lang, "拒绝", "Decline")}</button>
        <button data-testid={`part-offer-accept-${offer.id}`} disabled={busy || !ready} onClick={accept} style={{ border: "none", background: C.signal, color: C.onSignal, borderRadius: 11, padding: "11px 18px", fontWeight: 800, fontSize: 13.5, cursor: ready ? "pointer" : "not-allowed", opacity: ready ? 1 : 0.6 }}>{tx(lang, "接受订单", "Accept the order")}</button>
      </div>
      {error && <div role="alert" style={{ padding: "0 16px 12px", color: C.red, fontSize: 13 }}>{error}</div>}
    </div>
  );
}

export default function PartOffers({ onSessionExpired }) {
  const { lang } = useLang();
  const [offers, setOffers] = useState([]);
  const [message, setMessage] = useState(null);
  const load = () => fetchPartOffers(getStoredToken()).then((d) => setOffers(Array.isArray(d) ? d.filter((o) => o && o.id != null && Array.isArray(o.items)) : [])).catch((err) => { if (err instanceof SessionExpiredError && onSessionExpired) onSessionExpired(); });
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => fetchPartOffers(getStoredToken()).then((d) => setIfChanged(setOffers)(Array.isArray(d) ? d.filter((o) => o && o.id != null && Array.isArray(o.items)) : [])));
  if (offers.length === 0 && !message) return null;
  return (
    <div data-testid="part-offers" style={{ marginBottom: 16 }}>
      {message && <div role="status" data-testid="part-offers-message" style={{ borderRadius: 12, padding: "11px 14px", marginBottom: 12, fontSize: 13.5, background: "#E9F7F0", color: "#0d4f36" }}>{message}</div>}
      {offers.map((o) => <OfferCard key={o.id} offer={o} lang={lang} onSessionExpired={onSessionExpired} onDone={(t) => { setMessage(t); load(); }} />)}
    </div>
  );
}
