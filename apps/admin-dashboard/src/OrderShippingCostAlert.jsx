import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { getStoredToken, API_BASE_URL } from "./auth";

/**
 * patch-hub-checkout-fixes: on the admin order page, a yellow bar while one of the order's parcels has a shipping cost waiting for the admin
 * (dearer than planned: waiting for the hub's parcel photo, or for approval). The button opens Financial > Shipping costs, where it is decided.
 * Admins without the Shipping costs page see nothing (the server answers 403). Checked again every 20 seconds while the page is open.
 */
const money = (amount, currency) => `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function OrderShippingCostAlert({ orderId, onOpen }) {
  const [parcels, setParcels] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.hidden) return;
      fetch(`${API_BASE_URL}/parcel-costs/order/${encodeURIComponent(orderId)}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
        .then((r) => (r.ok ? r.json() : { waiting: [] }))
        .then((data) => { if (alive) setParcels(Array.isArray(data.waiting) ? data.waiting : []); })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 20000);
    return () => { alive = false; clearInterval(timer); };
  }, [orderId]);
  if (parcels.length === 0) return null;
  return (
    <div style={{ padding: "16px 20px 0" }}>
      {parcels.map((p) => (
        <div key={p.id} data-testid="order-shipping-cost-alert" role="status"
          style={{ ...body, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, background: "#FFF6E0", border: `1.5px solid ${C.signal}`, borderRadius: 12, padding: "12px 14px", marginBottom: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: "#7A5300" }}>🚚 Shipping cost needs you</div>
            <div style={{ fontSize: 12.5, color: "#5C4306", marginTop: 2, lineHeight: 1.45 }}>
              {p.state === "needs_photo"
                ? "The hub's cost for this parcel is higher than planned. It waits for the hub's photo of the parcel (size and weight written on it), then for your approval."
                : "The hub's cost for this parcel is higher than planned and waits for your approval."}
              {" · "}{[p.hubName, p.carrier, money(p.amount, p.currency), p.differenceUsd > 0 ? `$${Number(p.differenceUsd).toFixed(2)} over plan` : null].filter(Boolean).join(" · ")}
            </div>
          </div>
          <button type="button" data-testid="open-shipping-costs" onClick={onOpen}
            style={{ ...body, flex: "none", border: "none", borderRadius: 9, padding: "9px 14px", background: C.signal, color: C.onSignal, fontWeight: 800, fontSize: 13, cursor: "pointer" }}>
            Open in Financial › Shipping costs →
          </button>
        </div>
      ))}
    </div>
  );
}
