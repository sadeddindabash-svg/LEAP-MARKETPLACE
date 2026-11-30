import React from "react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";

import { tx, tt, withLangs, localeOf } from "./i18n";
const T = withLangs({
  zh: { title: "重量和尺寸", from: (name) => `来自零件「${name}」`, weight: "重量", length: "长度", width: "宽度", height: "高度", hint: "无需填写。", rest: "其余由 Leap 补充。" },
  en: { title: "Weight and size", from: (name) => `From the part ${name}`, weight: "Weight", length: "Length", width: "Width", height: "Height", hint: "You do not need to enter them.", rest: "Leap will add the rest." },
});

/** Shown instead of the four weight and size inputs when the product's PART (the sub-category) has them (set by the admin). Read-only. */
/** square: the 320 x 320 box beside the product details (Add product), the four values in 2 x 2. */
// patch-addform-layout: fill = as tall as its box (Add product), the four values in one line; a value not set yet shows —.
export default function PartShippingBlock({ part, shipping, square = false, fill = false }) {
  const font = useBodyFont();
  const { lang } = useLang();
  const t = T[lang];
  const name = lang === "zh" ? (part.nameZh || part.nameEn) : (lang === "ar" && part.nameAr) || (lang === "tr" && part.nameTr) || part.nameEn;
  const val = (v, unit) => (v === null || v === undefined ? "—" : `\u2066${v} ${unit}\u2069`);      // patch-lang-currency-fixes: "30 cm" stays in that order in Arabic
  const cell = (label, value) => (
    <div style={fill ? { background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "8px 6px", minWidth: 0 } : undefined}>
      <div style={{ ...font, fontSize: fill ? 11 : 12, fontWeight: 700, color: C.muted, ...(fill ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } : {}) }} title={label}>{label}</div>
      <div style={{ ...font, fontSize: 14, fontWeight: 700, color: C.ink, marginTop: 3 }}>{value}</div>
    </div>
  );
  return (
    <div data-testid="part-shipping" style={{ ...(fill ? { width: "100%", height: "100%", boxSizing: "border-box" } : square ? { width: "100%", height: "100%", boxSizing: "border-box" } : { gridColumn: "1 / -1" }), border: `1px solid ${C.line}`, borderRadius: 10, background: "#F9FAFB", padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ ...font, fontSize: 13, fontWeight: 700, color: C.ink }}>{t.title}</div>
        <span data-testid="part-from" style={{ ...font, fontSize: 11.5, fontWeight: 700, color: "#1E3F9A", background: C.torqueBg, borderRadius: 999, padding: "3px 10px" }}>{t.from(name)}</span>
      </div>
      <div style={fill ? { flex: 1, display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6, alignContent: "center" } : square ? { flex: 1, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridTemplateRows: "repeat(2, minmax(0, 1fr))", gap: 10 } : { display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
        {cell(t.weight, val(shipping.weightKg, "kg"))}
        {cell(t.length, val(shipping.lengthCm, "cm"))}
        {cell(t.width, val(shipping.widthCm, "cm"))}
        {cell(t.height, val(shipping.heightCm, "cm"))}
      </div>
      <div style={{ ...font, fontSize: 12, color: fill ? "#9FB4C3" : "#4B5563" }}>{t.hint}{shipping.complete === false ? ` ${t.rest}` : ""}</div>
    </div>
  );
}
