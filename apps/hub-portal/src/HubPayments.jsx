import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";
import { useLang } from "./langContext";

// patch-shippers: Settings > Payments: what Leap owes this hub for the shipping it paid (the amounts it entered itself), each statement and
// whether it is paid (with the reference). Only when Leap registered the hub as a shipper (Admin > Payouts > Shippers).
const C = { ink: "#14171C", line: "#E4E6EA", muted: "#6B7280", gauge: "#1E9D6B", gaugeBg: "#E4F5EC", amberBg: "#FCEFD8", amberInk: "#7A5300" };
const body = { fontFamily: "'Inter', sans-serif" };
const T = {
  zh: { title: "付款", owed: "Leap 应付给您的金额", none: "暂无付款记录。", period: "期间", parcels: "包裹", amount: "金额", toPay: "待付款", paid: "已付款", ref: "参考号", sched: { daily: "每天付款", weekly: "每周付款（周五结算）", monthly: "每月付款" }, note: "仅包含您自己填写的运费，按包裹计。" },
  en: { title: "Payments", owed: "What Leap owes you", none: "No statement yet.", period: "Period", parcels: "Parcels", amount: "Amount", toPay: "To pay", paid: "Paid", ref: "ref", sched: { daily: "Paid daily", weekly: "Paid weekly (Friday)", monthly: "Paid monthly" }, note: "Only the shipping amounts you entered yourself, per parcel." },
};
const money = (n, c) => `${c} ${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function HubPayments({ onSessionExpired }) {
  const { lang } = useLang();
  const x = T[lang] || T.en;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    fetch(`${API_BASE_URL}/shippers/hub/me`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
      .then(async (r) => { if (r.status === 401) throw new SessionExpiredError("expired"); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `Error ${r.status}`); setData(d); })
      .catch((e) => { if (e instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(e.message); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (error || !data || !data.registered) return null;
  return (
    <div data-testid="hub-payments" style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: 18, margin: "0 0 16px" }}>
      <div style={{ ...body, fontSize: 17, fontWeight: 800, color: C.ink }}>{x.title}</div>
      <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 8 }}>{x.owed}</div>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 22, fontWeight: 700, color: C.ink }}>{money(data.owed, data.currency)}</div>
      <div style={{ ...body, fontSize: 12, color: C.muted }}>{x.sched[data.schedule] || ""}</div>
      {data.statements.length === 0 ? <div style={{ ...body, fontSize: 13, color: C.muted, marginTop: 10 }}>{x.none}</div> : (
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 10, ...body, fontSize: 13 }}>
          <thead><tr>{[x.period, x.parcels, x.amount, ""].map((h, i) => <th key={i} style={{ textAlign: i === 2 ? "right" : "left", fontSize: 11, color: C.muted, padding: "6px 4px", borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
          <tbody>{data.statements.map((s) => (
            <tr key={s.id}>
              <td style={{ padding: "7px 4px", borderBottom: `1px solid ${C.line}` }}>{s.label}</td>
              <td style={{ padding: "7px 4px", borderBottom: `1px solid ${C.line}` }}>{s.lines.length}</td>
              <td style={{ padding: "7px 4px", borderBottom: `1px solid ${C.line}`, textAlign: "right", fontFamily: "'JetBrains Mono', monospace" }}>{money(s.total, s.currency)}</td>
              <td style={{ padding: "7px 4px", borderBottom: `1px solid ${C.line}` }}>
                <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 8px", background: s.status === "paid" ? C.gaugeBg : C.amberBg, color: s.status === "paid" ? C.gauge : C.amberInk }}>{s.status === "paid" ? `${x.paid} · ${x.ref} ${s.reference}` : x.toPay}</span>
                {s.status === "paid" && s.receiptUrl && <a href={/^https?:/.test(s.receiptUrl) ? s.receiptUrl : `${API_BASE_URL}${s.receiptUrl}`} target="_blank" rel="noreferrer" style={{ marginLeft: 6, fontSize: 12 }}>🧾</a>}
              </td>
            </tr>))}
          </tbody>
        </table>)}
      <div style={{ ...body, fontSize: 11.5, color: C.muted, marginTop: 8 }}>{x.note}</div>
    </div>
  );
}
