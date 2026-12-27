// patch-fast-delivery-screens: how a parcel is shipped (Admin › Delivery Rules: each rule's shipping method). A parcel with a part the buyer paid faster
// delivery for goes by that faster method (a box cannot go two ways): a gold "⚡ Faster (buyer paid)" badge; otherwise a blue "Ship by: …".
import React from "react";

const T = {
  en: { fast: "⚡ Faster (buyer paid)", shipBy: "Ship by", fastHint: "Use this method; don't send it by the cheaper one.", stdHint: "Standard delivery.", filter: "⚡ Faster" },
  zh: { fast: "⚡ 加急（买家已付费）", shipBy: "运输方式", fastHint: "请使用此方式发货，不要改用更便宜的方式。", stdHint: "标准运输。", filter: "⚡ 加急" },
};
export const shipText = (lang) => T[lang === "zh" ? "zh" : "en"];

// both names when there are both (the hub reads Chinese; the admin may have typed only one)
function methodName(s, lang) {
  const en = s.shipMethod || ""; const zh = s.shipMethodZh || "";
  if (lang === "zh") return zh && en ? `${zh} ${en}` : zh || en;
  return en && zh ? `${en} ${zh}` : en || zh;
}

/** Whether the parcel goes faster and is still to be shipped (it goes to the top of the list). */
export const fastWaiting = (s) => Boolean(s && s.fast) && !["shipped_to_buyer", "delivered"].includes(s.status);

/** The small tag on a parcel card. Nothing when the parcel has no method and is not faster. */
export function ShipMethodTag({ s, lang, small = false }) {
  if (!s || (!s.fast && !s.shipMethod && !s.shipMethodZh)) return null;
  const x = shipText(lang);
  const name = methodName(s, lang);
  return (
    <span data-testid="ship-method-tag" data-fast={s.fast ? "true" : "false"} style={{
      display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start", borderRadius: 8, fontWeight: 800,
      fontSize: small ? 10.5 : 11.5, padding: small ? "2px 7px" : "3px 9px", marginTop: small ? 4 : 0,
      background: s.fast ? "#F8B11B" : "#E8EEF7", color: s.fast ? "#07202F" : "#1D3F73",
    }}>
      {s.fast ? x.fast : `${x.shipBy}:`}{name ? <span style={{ fontWeight: s.fast ? 800 : 700 }}>{s.fast ? ` · ${name}` : ` ${name}`}</span> : null}
    </span>
  );
}

/** The banner at the top of a parcel's page. */
export function ShipMethodBanner({ shipment, lang }) {
  if (!shipment || (!shipment.fast && !shipment.shipMethod && !shipment.shipMethodZh)) return null;
  const x = shipText(lang);
  const name = methodName(shipment, lang);
  return (
    <div data-testid="ship-method-banner" style={{
      fontSize: 13.5, lineHeight: 1.5, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 4,
      ...(shipment.fast ? { background: "#FFF4D6", border: "1.5px solid #F8B11B", color: "#5B3C00" } : { background: "#E8EEF7", border: "1px solid #C9D6EA", color: "#1D3F73" }),
    }}>
      <div style={{ fontWeight: 900, fontSize: 15 }}>{shipment.fast ? x.fast : x.shipBy}{name ? ` · ${shipment.fast ? `${x.shipBy}: ` : ""}${name}` : ""}</div>
      <div style={{ fontSize: 12.5 }}>{shipment.fast ? x.fastHint : x.stdHint}</div>
    </div>
  );
}
