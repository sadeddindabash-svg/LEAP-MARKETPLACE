import React, { useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { API_BASE_URL, SessionExpiredError } from "./auth";
import { useLang } from "./langContext";

// The delivery address label, the same PDF the hub app shares (GET /hub/me/shipments/:id/address-label, made by the server from the ENGLISH
// address). "Print" opens the print window for it; "Download" saves it.
const C = { ink: "#14171C", line: "#E4E6EA", signal: "#0B3146", muted: "#636B78" };
const body = { fontFamily: "'Inter', sans-serif" };
const TEXT = {
  zh: { print: "打印地址标签", download: "下载 PDF", preparing: "准备中…" },
  en: { print: "Print address label", download: "Download PDF", preparing: "Preparing…" },
};

async function fetchLabel(token, shipmentId) {
  const response = await fetch(`${API_BASE_URL}/hub/me/shipments/${encodeURIComponent(shipmentId)}/address-label`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return URL.createObjectURL(await response.blob());
}

export default function AddressLabelButtons({ shipmentId, orderId, token, onError, onSessionExpired }) {
  const { lang } = useLang();
  const x = TEXT[lang] || TEXT.en;
  const [busy, setBusy] = useState(null);      // "print" | "download" while the PDF is being made

  const run = async (which) => {
    setBusy(which); onError && onError(null);
    try {
      const url = await fetchLabel(token, shipmentId);
      if (which === "download") {
        const a = document.createElement("a");
        a.href = url; a.download = `LEAP-address-${orderId || shipmentId}.pdf`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else {
        // the PDF in a hidden frame, then the browser's print window for it; if the browser will not print a frame, the PDF opens in a new tab
        const frame = document.createElement("iframe");
        frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
        frame.src = url;
        frame.onload = () => {
          try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { window.open(url, "_blank"); }
          setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
        };
        document.body.appendChild(frame);
      }
    } catch (err) {
      if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired();
      onError && onError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const button = (primary) => ({
    ...body, flex: 1, height: 40, borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontWeight: 700, fontSize: 13,
    cursor: busy ? "default" : "pointer", background: "#fff", border: primary ? `1.5px solid ${C.signal}` : `1px solid ${C.line}`, color: primary ? C.signal : C.ink, opacity: busy ? 0.7 : 1,
  });
  // patch-photo-progress: Print and Download as icons (the words show on hover, and for screen readers)
  const icon = {
    ...body, width: 44, height: 44, borderRadius: 10, display: "inline-flex", alignItems: "center", justifyContent: "center",
    cursor: busy ? "default" : "pointer", background: "#fff", border: `1.5px solid ${C.signal}`, color: C.signal, opacity: busy ? 0.6 : 1,
  };
  const spin = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#DDE3E9" strokeWidth="3" /><circle cx="12" cy="12" r="9" fill="none" stroke="#F9B317" strokeWidth="3" strokeLinecap="round" strokeDasharray="14 60"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" /></circle></svg>;
  return (
    <div data-testid="address-label-buttons" style={{ display: "flex", gap: 8, marginTop: 14 }}>
      <button type="button" disabled={!!busy} onClick={() => run("print")} style={icon} title={x.print} aria-label={busy === "print" ? x.preparing : x.print}>
        {busy === "print" ? spin : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></svg>}
      </button>
      <button type="button" disabled={!!busy} onClick={() => run("download")} style={icon} title={x.download} aria-label={busy === "download" ? x.preparing : x.download}>
        {busy === "download" ? spin : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></svg>}
      </button>
    </div>
  );
}
