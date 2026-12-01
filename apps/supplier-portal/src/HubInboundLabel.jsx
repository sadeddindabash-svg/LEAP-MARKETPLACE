import React, { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { API_BASE_URL } from "./auth";
import { useLang } from "./langContext";
import { useSupplier } from "./supplierContext";

import { tx, tt, withLangs, localeOf } from "./i18n";
// The supplier -> hub label: a 4×4 in (100×100 mm) SQUARE, smaller than the buyer's 4×6 in delivery label so the hub's label covers it
// completely, with a black "HUB USE ONLY" spine (patch-labels-redesign), so a delivery driver never takes it for the delivery label. No buyer details on it.
// The QR opens API_BASE_URL/h/<hub shipment>: the hub's scanner reads the number at the end and opens the parcel; any other phone gets a page
// saying "this is not the delivery label" (services/api/src/modules/hubCode/page.js).
export const hubCodeUrl = (hubShipmentId) => `${String(API_BASE_URL).replace(/\/$/, "")}/h/${hubShipmentId}`;

const TEXT = withLangs({
  zh: { hint: "打印此标签（10×10 厘米）并贴在包裹上。质检中心到货扫码；之后会用派送标签将其覆盖。", print: "打印标签" },
  en: { hint: "Print this label (10×10 cm) and stick it on the parcel. The hub scans it on arrival, then covers it with the delivery label.", print: "Print label" },
});

// patch-labels-redesign: design B "black spine" (chosen by the person from the mockups). A thick black spine down the left side reads
// HUB USE ONLY (seen from across the room, so no driver takes it for the delivery label); the QR as big as the label allows; the order
// number in a black bar; the hub, the supplier and the tracking number small; "cover with the delivery label" at the foot, in English,
// Chinese and Arabic. Drawn with real elements (not backgrounds), so it prints even when the browser does not print backgrounds.
function Label({ order, supplierName, px }) {
  const s = px / 384;      // the label is drawn at 384 px (4 in at 96 dpi) and scaled
  const f = (n) => `${n * s}px`;
  const zh = { fontFamily: "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif" };
  const ar = { fontFamily: "'Noto Sans Arabic', 'Segoe UI', Tahoma, sans-serif", direction: "rtl", unicodeBidi: "isolate" };
  const black = { background: "#000", color: "#fff", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" };
  const spine = 58;
  return (
    <div className="hub-label" style={{ position: "relative", width: px, height: px, background: "#fff", color: "#000", fontFamily: "Inter, Arial, sans-serif", WebkitPrintColorAdjust: "exact", printColorAdjust: "exact", boxSizing: "border-box", display: "flex", overflow: "hidden", border: `${f(1)} solid #000` }}>
      <div style={{ ...black, width: f(spine), flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", whiteSpace: "nowrap", fontWeight: 900, fontSize: f(19), letterSpacing: "0.14em" }}>HUB USE ONLY</div>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", padding: `${f(11)} ${f(12)} ${f(9)}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: f(7) }}>
          <span style={{ ...black, width: f(26), height: f(26), borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: f(7), flexShrink: 0 }}>LEAP</span>
          <span style={{ fontWeight: 800, fontSize: f(9.5), letterSpacing: "0.06em" }}>LEAP INSPECTION · <span style={zh}>仅限质检中心</span></span>
        </div>
        <div style={{ display: "flex", justifyContent: "center", margin: `${f(10)} 0 ${f(6)}` }}>
          <QRCodeSVG value={hubCodeUrl(order.hubShipmentId)} size={Math.round(170 * s)} level="M" marginSize={0} />
        </div>
        <div style={{ textAlign: "center", fontWeight: 900, fontSize: f(14) }}>SCAN ON ARRIVAL · <span style={zh}>到货扫码</span></div>
        <div style={{ ...black, textAlign: "center", fontWeight: 800, fontSize: f(19), padding: `${f(3)} ${f(6)}`, margin: `${f(7)} 0`, borderRadius: f(5), wordBreak: "break-all", fontFamily: "'JetBrains Mono', Consolas, monospace" }}>{order.orderId}</div>
        <div style={{ fontSize: f(9), lineHeight: 1.4 }}>
          <b>To</b> {order.hubName || "Leap inspection hub"}{order.hubAddress ? <span style={{ ...zh }}> · {String(order.hubAddress).replace(/\n+/g, " · ")}</span> : null}
          {supplierName ? <><br /><b>From</b> <span style={zh}>{supplierName}</span></> : null}
          {order.trackingNumber ? <><br /><b style={zh}>运单号</b> <span style={{ fontFamily: "'JetBrains Mono', Consolas, monospace", fontWeight: 700 }}>{order.trackingNumber}</span></> : null}
        </div>
        <div style={{ marginTop: "auto", borderTop: `${f(1.5)} solid #000`, paddingTop: f(4), fontSize: f(8.5), fontWeight: 800, lineHeight: 1.35 }}>
          Not a delivery label: cover it with the delivery label · <span style={zh}>发货前用派送标签覆盖</span> · <span style={ar}>ليس ملصق توصيل</span>
        </div>
      </div>
    </div>
  );
}

export default function HubInboundLabel({ order }) {
  const { lang } = useLang();
  const x = TEXT[lang] || TEXT.en;
  const supplier = useSupplier() || {};
  const supplierName = (supplier.profile && supplier.profile.name) || "";
  const printRef = useRef(null);

  const print = () => {
    if (!printRef.current) return;
    const w = window.open("", "_blank", "width=480,height=520");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${String(order.orderId).replace(/[<>&"]/g, "")}</title>
      <style>@page { size: 4in 4in; margin: 0 } html, body { margin: 0; padding: 0 } * { -webkit-print-color-adjust: exact; print-color-adjust: exact }</style>
      </head><body>${printRef.current.innerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);      // fonts and the QR are in place first
  };

  return (
    <div data-testid="hub-inbound-label" style={{ padding: 16 }}>
      <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 12, lineHeight: 1.5 }}>{x.hint}</div>
      <div style={{ display: "flex", justifyContent: "center" }}><Label order={order} supplierName={supplierName} px={300} /></div>
      {/* the print copy: the real size, 4 in */}
      <div ref={printRef} style={{ position: "absolute", insetInlineStart: -10000, top: 0 }} aria-hidden="true"><Label order={order} supplierName={supplierName} px={384} /></div>
      <button type="button" onClick={print}
        style={{ width: "100%", marginTop: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11, borderRadius: 8, border: "1px solid #E4E6EA", background: "#fff", color: "#14171C", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
        🖨 {x.print}
      </button>
    </div>
  );
}
