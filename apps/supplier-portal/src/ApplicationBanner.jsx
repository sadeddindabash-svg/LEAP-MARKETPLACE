import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken } from "./auth";
import { useLang } from "./langContext";

import { tx, tt, withLangs, localeOf } from "./i18n";
// patch-supplier-signup: until Leap approves the company, every page starts with where the application stands and what is left to do.
// Leap's message (more information needed / why not approved) is shown here too. It disappears once the supplier is approved.
const COPY = withLangs({
  zh: {
    pending: ["账户待审核", "您现在就可以完善资料、准备商品。Leap 审核通过您的公司后，商品才会向买家展示（提交资料后通常 1–3 个工作日）。"],
    more_info: ["Leap 需要更多资料", "请按以下说明补充资料，补充后 Leap 会重新审核："],
    rejected: ["申请未通过", "您的商品不会向买家展示。如有疑问，请在消息中心联系 Leap。"],
    steps: [
      ["账户已创建，邮箱已验证", null],
      ["提交公司认证资料", "营业执照、统一社会信用代码、门店/仓库照片、位置"],
      ["收款账户", "Leap 向您付款的账户"],
      ["添加商品（已保存，暂不展示）", "逐个添加或批量导入（Excel）"],
      ["Leap 审核并批准", "结果会通过邮件和通知告诉您"],
    ],
    fill: "去填写", add: "去添加", done: "已完成", sent: (a, b) => `已提交 ${a}/${b}`, products: (n) => `已有 ${n} 个商品`, contact: "联系 Leap",
  },
  en: {
    pending: ["Account under review", "You can already prepare everything. Your products become visible to buyers once Leap approves your company (usually 1–3 working days after you send the details)."],
    more_info: ["Leap needs more information", "Please send what is asked below; Leap then reviews your application again:"],
    rejected: ["Application not approved", "Your products are not shown to buyers. If you have a question, write to Leap in Messages."],
    steps: [
      ["Account created, email confirmed", null],
      ["Company details for verification", "Business licence, credit code, shop / warehouse photos, location"],
      ["Payout account", "Where Leap pays you"],
      ["Add products (saved, not shown yet)", "One by one or bulk import (Excel)"],
      ["Leap reviews and approves", "You are told by email and in your notifications"],
    ],
    fill: "Fill in", add: "Add", done: "Done", sent: (a, b) => `${a} of ${b} sent`, products: (n) => `${n} products so far`, contact: "Write to Leap",
  },
});
const TONE = {
  pending: { bg: "#FFF6DB", line: "#F2D27A", ink: "#7A5A00", icon: "⏳" },
  more_info: { bg: "#FFF1E0", line: "#F0B46A", ink: "#8A4B00", icon: "✉" },
  rejected: { bg: "#FBE7E5", line: "#E8A49D", ink: "#C0362C", icon: "✕" },
};

export default function ApplicationBanner({ status, onGo }) {
  const { lang } = useLang();
  const c = COPY[lang] || COPY.en;
  const [app, setApp] = useState(null);
  useEffect(() => {
    let live = true;
    const load = () => fetch(`${API_BASE_URL}/supplier/me/application`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && d) setApp(d); }).catch(() => {});
    load();
    const id = setInterval(load, 2 * 60 * 1000);      // Leap's decision shows up without signing in again
    return () => { live = false; clearInterval(id); };
  }, [status]);
  const state = (app && app.status) || status;
  if (!TONE[state]) return null;
  const tone = TONE[state];
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
  const docs = app && app.documents;
  const steps = [
    { done: true, note: app ? app.email : null },
    { done: Boolean(docs && docs.required && docs.sent >= docs.required), note: docs ? c.sent(docs.sent, docs.required) : null, go: "settings:verification", label: c.fill },      // patch-banner-links: the documents tab
    { done: Boolean(app && app.hasPayoutMethod), go: "finance:payout", label: c.add },      // patch-banner-links: the payout account is on Finance
    { done: Boolean(app && app.productCount > 0), note: app && app.productCount > 0 ? c.products(app.productCount) : null, go: "products", label: c.add },
    { done: false },
  ];
  const btn = { ...font, border: "1px solid #0B3146", borderRadius: 8, background: "#fff", color: "#0B3146", fontSize: 12, fontWeight: 800, padding: "5px 12px", cursor: "pointer", whiteSpace: "nowrap" };

  return (
    <div data-testid="application-banner" style={{ ...font, padding: "16px 20px 0", display: "flex", flexDirection: "column", gap: 12 }}>
      <div role="status" style={{ background: tone.bg, border: `1px solid ${tone.line}`, borderRadius: 12, padding: "12px 16px", color: tone.ink, fontSize: 13, lineHeight: 1.55 }}>
        <b>{tone.icon} {c[state][0]}.</b> {c[state][1]}
        {app && app.reviewMessage && state !== "pending" && (
          <div data-testid="application-message" style={{ marginTop: 8, padding: "8px 12px", background: "#fff", border: `1px solid ${tone.line}`, borderRadius: 8, color: "#14171C", whiteSpace: "pre-wrap" }}>
            {/* patch-supplier-note-translated: Leap's note in the portal's language, the original under it */}
            {app.reviewMessageLocal || app.reviewMessage}
            {app.reviewMessageLocal && <div data-testid="application-message-original" style={{ marginTop: 6, fontSize: 11.5, color: "#6B7280" }}>{({ zh: "Leap 原文（英文）", tr: "Leap'in orijinal metni", ar: "نص Leap الأصلي" })[lang] || "Leap's original"}: {app.reviewMessage}</div>}
          </div>
        )}
        {state === "rejected" && <div style={{ marginTop: 8 }}><button type="button" style={btn} onClick={() => onGo("messages")}>{c.contact}</button></div>}
      </div>
      {state !== "rejected" && (
        <div style={{ background: "#fff", border: "1px solid #E4E6EA", borderRadius: 12, padding: "4px 16px" }}>
          {steps.map((s, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: i ? "1px dashed #E4E6EA" : "none" }}>
              <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800,
                background: s.done ? "#E3F4EA" : i === steps.findIndex((x) => !x.done) ? "#FFF0C2" : "#EEF0F3", color: s.done ? "#1E7A4F" : "#6B5300" }}>{s.done ? "✓" : i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: "#14171C", fontWeight: 600 }}>{c.steps[i][0]}</div>
                {(s.note || c.steps[i][1]) && <div style={{ fontSize: 11.5, color: "#6B7280" }}>{s.note || c.steps[i][1]}</div>}
              </div>
              {s.go && !s.done && <button type="button" style={btn} onClick={() => onGo(s.go)}>{s.label} ›</button>}
              {s.go && s.done && <span style={{ fontSize: 12, color: "#1E7A4F", fontWeight: 700 }}>{c.done}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
