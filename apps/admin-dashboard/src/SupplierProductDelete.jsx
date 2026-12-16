// patch-supplier-delete-products: Suppliers > a supplier > Products: may this supplier delete its own products (Bulk edit > Delete in its portal).
// Off until an admin turns it on. The change is written in Activity; each delete the supplier makes shows in Activity and tells the admins.
import React, { useEffect, useState } from "react";
import { C, body, disp } from "./theme";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

export default function SupplierProductDelete({ supplierId, initial, onSessionExpired, onChanged }) {
  const [on, setOn] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { setOn(Boolean(initial)); }, [initial]);
  const toggle = async () => {
    const next = !on; setBusy(true); setError(null);
    try {
      const r = await fetch(`${API_BASE_URL}/supplier/${encodeURIComponent(supplierId)}/product-delete`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: JSON.stringify({ allowed: next }) });
      if (r.status === 401) throw new SessionExpiredError("Session expired");
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
      setOn(Boolean(data.canDeleteProducts)); if (onChanged) onChanged(Boolean(data.canDeleteProducts));
    } catch (err) {
      if (err instanceof SessionExpiredError) { if (onSessionExpired) onSessionExpired(); return; }
      setError(err.message);
    } finally { setBusy(false); }
  };
  return (
    <div data-testid="supplier-product-delete" style={{ background: "#fff", borderRadius: 14, boxShadow: "0 1px 2px rgba(11,49,70,0.06)", marginBottom: 14, overflow: "hidden" }}>
      <div style={{ ...disp, padding: "10px 16px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`, color: "#fff", fontSize: 13.5, fontWeight: 800 }}>
        <span style={{ ...body, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal, marginRight: 10 }}>Products</span>What this supplier may do
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 16px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...body, fontSize: 13.5, fontWeight: 800, color: C.ink }}>Delete their own products</div>
          <div style={{ ...body, fontSize: 12.5, color: C.muted, marginTop: 2 }}>
            {on ? "On: a Delete button in their Bulk edit." : "Off: no Delete button in their Bulk edit."} Products a buyer is still waiting for can never be deleted; sold products stay inside their old orders. Each delete is shown in Activity and you are told.
          </div>
          {error && <div role="alert" style={{ ...body, fontSize: 12, color: C.redInk, marginTop: 6 }}>{error}</div>}
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label="Delete their own products" data-testid="product-delete-switch" disabled={busy} onClick={toggle}
          style={{ position: "relative", width: 46, height: 26, flex: "none", border: "none", borderRadius: 99, cursor: busy ? "wait" : "pointer", background: on ? C.gauge : "#C9D2DA", opacity: busy ? 0.6 : 1 }}>
          <span style={{ position: "absolute", top: 3, left: on ? 23 : 3, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
        </button>
      </div>
    </div>
  );
}
