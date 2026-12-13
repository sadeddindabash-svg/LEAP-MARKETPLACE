import React, { useEffect, useState } from "react";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";

// patch-investors (migration 198): the supplier's "Investors" page. In the menu only while LEAP has turned investors on for this supplier.
// patch-investor-arabic: stock and purchase lines have an optional Arabic name (investors read Arabic); left empty, LEAP takes the Arabic name of
// the product with the same name. Invite investors by email (5–30 shares each, as LEAP set), cancel or resend an invitation, and write the reports investors see: a monthly
// report, a stock count, purchases, a half-year close. A report is a draft until it is sent; LEAP approves it before investors see it.
const C = { navy: "#0B3146", gold: "#F9B317", ink: "#14171C", muted: "#636B78", line: "#E4E6EA", soft: "#EEF2F6", green: "#13714B", greenBg: "#E3F4EC", amber: "#8A5A12", amberBg: "#FBF0DC", red: "#C0362C", redBg: "#FBEDEC" };
const font = { fontFamily: "'Inter', 'Noto Sans Arabic', 'PingFang SC', sans-serif" };
const card = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px", marginBottom: 14 };
const field = { ...font, height: 38, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 10px", background: "#fff", fontSize: 14, minWidth: 0 };
const small = { ...field, height: 32, fontSize: 13, padding: "0 6px", width: 84 };
const btn = (primary) => ({ ...font, minHeight: 38, borderRadius: 10, padding: "0 14px", fontWeight: 800, fontSize: 13, cursor: "pointer", border: primary ? "none" : `1.5px solid ${C.line}`, background: primary ? C.gold : "#fff", color: primary ? C.navy : C.ink });
const pill = (bg, fg) => ({ ...font, display: "inline-block", fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color: fg, whiteSpace: "nowrap" });
const fmt = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });

async function call(method, path, payload) {
  const res = await fetch(`${API_BASE_URL}/investors/supplier${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(payload ? { "Content-Type": "application/json" } : {}) }, body: payload ? JSON.stringify(payload) : undefined });
  if (res.status === 401) throw new SessionExpiredError("expired");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.code = data.code; throw e; }
  return data;
}
/** For the menu: true only while LEAP has turned investors on for this supplier. */
export async function investorsOn() {
  try { const d = await call("GET", ""); return Boolean(d && d.enabled); } catch { return false; }
}

const EMPTY = {
  monthly: { sales: "", cogs: "", rent: "", salaries: "", operations: "", equipment: "", other: "", note: "" },
  half_year: { cogs: "", gross: "", costs: "", note: "" },
  stock: { rows: [{ part: "", partAr: "", available: "", reserved: "", sold: "", returned: "", damaged: "", value: "", ageDays: "" }], note: "" },
  purchases: { rows: [{ date: "", part: "", partAr: "", qty: "", invoice: "", freight: "" }], note: "" },
};

export default function InvestorsPage({ onSessionExpired }) {
  const { lang } = useLang();
  const L = (zh, en, ar) => (lang === "zh" ? zh : lang === "ar" ? ar : en);
  const KIND = { monthly: L("月度报告", "Monthly report", "تقرير شهري"), stock: L("库存盘点", "Stock count", "جرد المخزون"), purchases: L("采购", "Purchases", "المشتريات"), half_year: L("半年结算", "Half-year close", "إقفال نصف سنوي") };
  const STATUS = { invited: [L("已邀请", "Invited", "تمت الدعوة"), C.amberBg, C.amber], active: [L("已登录", "Signed in", "سجّل الدخول"), C.greenBg, C.green], stopped: [L("已停止", "Stopped", "موقوف"), "#EEEFF1", C.muted],
    draft: [L("草稿", "Draft", "مسودة"), "#EEEFF1", C.muted], submitted: [L("等待 Leap 审核", "Waiting for LEAP", "بانتظار موافقة LEAP"), C.amberBg, C.amber], published: [L("已发布", "Published", "منشور"), C.greenBg, C.green], rejected: [L("已退回", "Sent back", "أُعيد للتعديل"), C.redBg, C.red] };
  const [v, setV] = useState(null);
  const [tab, setTab] = useState("investors");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [inv, setInv] = useState({ name: "", email: "", shares: "" });
  const [ed, setEd] = useState(null);
  const run = async (fn) => {
    setBusy(true); setErr(null);
    try { const r = await fn(); if (r && r.enabled !== undefined) setV(r); return r; } catch (e) { if (e instanceof SessionExpiredError) { onSessionExpired && onSessionExpired(); return null; } setErr(e.message); return null; } finally { setBusy(false); }
  };
  useEffect(() => { run(() => call("GET", "")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return <div style={{ ...font, color: C.muted, padding: 20 }}>{err || L("加载中…", "Loading…", "جارٍ التحميل…")}</div>;
  if (!v.enabled) return <div style={{ ...card, ...font }}>{L("投资人功能未开启。", "Investors are not turned on for your account.", "خاصية المستثمرين غير مفعلة لحسابك.")}</div>;
  const p = v.program;
  const left = p.totalShares - v.sharesTaken;
  const lastPub = v.publications.find((x) => x.status === "published");

  const invite = async () => {
    const r = await run(() => call("POST", "/invite", { name: inv.name, email: inv.email, shares: Number(inv.shares) }));
    if (r) setInv({ name: "", email: "", shares: "" });
  };
  const openEditor = (kind, pub) => setEd(pub ? { id: pub.id, kind: pub.kind, periodLabel: pub.periodLabel, periodEnd: pub.periodEnd, data: JSON.parse(JSON.stringify(pub.data)) } : { kind, periodLabel: "", periodEnd: "", data: JSON.parse(JSON.stringify(EMPTY[kind])) });
  const saveDraft = async (thenSubmit) => {
    const r = await run(() => call("POST", "/publications", ed));
    if (!r) return;
    if (thenSubmit) await run(() => call("POST", `/publications/${r.id}`, { action: "submit" }));
    setEd(null);
  };
  const setD = (k, val) => setEd({ ...ed, data: { ...ed.data, [k]: val } });
  const setRow = (i, k, val) => setEd({ ...ed, data: { ...ed.data, rows: ed.data.rows.map((r, j) => (j === i ? { ...r, [k]: val } : r)) } });
  const fill = async () => { const r = await run(() => call("GET", "/stock-fill")); if (r && r.rows) setEd({ ...ed, data: { ...ed.data, rows: r.rows.length ? r.rows : ed.data.rows } }); };

  const numField = (k, label) => (
    <label key={k} style={{ ...font, display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{label}
      <input type="number" min="0" step="0.01" aria-label={label} value={ed.data[k]} onChange={(e) => setD(k, e.target.value)} style={field} /></label>
  );
  const n = (x) => Number(x) || 0;
  const mNet = ed && ed.kind === "monthly" ? n(ed.data.sales) - n(ed.data.cogs) - n(ed.data.rent) - n(ed.data.salaries) - n(ed.data.operations) - n(ed.data.equipment) - n(ed.data.other) : 0;
  const hNet = ed && ed.kind === "half_year" ? n(ed.data.gross) - n(ed.data.costs) : 0;
  const ROWCOLS = ed && ed.kind === "stock"
    ? [["part", L("配件", "Part", "القطعة"), "text"], ["partAr", L("阿拉伯语名称(可选)", "Arabic name (optional)", "الاسم بالعربية (اختياري)"), "text"], ["available", L("可用", "Available", "متاح")], ["reserved", L("预留", "Reserved", "محجوز")], ["sold", L("已售", "Sold", "مباع")], ["returned", L("退货", "Returned", "مرتجع")], ["damaged", L("损坏", "Damaged", "تالف")], ["value", L("价值", "Value", "القيمة")], ["ageDays", L("库龄(天)", "Age (days)", "العمر (يوم)")]]
    : [["date", L("日期", "Date", "التاريخ"), "date"], ["part", L("配件", "Part", "القطعة"), "text"], ["partAr", L("阿拉伯语名称(可选)", "Arabic name (optional)", "الاسم بالعربية (اختياري)"), "text"], ["qty", L("数量", "Qty", "الكمية")], ["invoice", L("采购发票", "Invoice", "فاتورة الشراء")], ["freight", L("运费与清关", "Freight and clearing", "الشحن والتخليص")]];

  return (
    <div style={{ ...font }} dir={lang === "ar" ? "rtl" : "ltr"} data-testid="investors-page">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 14 }}>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{L("已认购份额", "Shares taken", "الحصص المخصصة")}</div><div style={{ fontSize: 22, fontWeight: 900 }}>{v.sharesTaken} / {p.totalShares}</div>
          <div style={{ height: 8, background: C.soft, borderRadius: 99, overflow: "hidden", marginTop: 6 }}><i style={{ display: "block", height: "100%", width: `${Math.min(100, (v.sharesTaken / p.totalShares) * 100)}%`, background: C.gold }} /></div>
          <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{left} {L("份剩余", "left", "متبقية")} · {fmt(v.sharesTaken * p.shareValue)} / {fmt(p.totalShares * p.shareValue)} {p.currency}</div></div>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{L("投资人", "Investors", "المستثمرون")}</div><div style={{ fontSize: 22, fontWeight: 900 }}>{v.investors.filter((x) => x.status !== "stopped").length}</div><div style={{ fontSize: 12, color: C.muted }}>{v.investors.filter((x) => x.status === "active").length} {L("已登录", "signed in", "سجّلوا الدخول")} · {v.investors.filter((x) => x.status === "invited").length} {L("已邀请", "invited", "مدعوون")}</div></div>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{L("期限", "Term", "المدة")}</div><div style={{ fontSize: 16, fontWeight: 900 }}>{p.startsOn} → {p.endsOn}</div><div style={{ fontSize: 12, color: C.muted }}>{p.projectName}</div></div>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{L("最近发布", "Last published", "آخر نشر")}</div><div style={{ fontSize: 16, fontWeight: 900 }}>{lastPub ? lastPub.periodLabel : "—"}</div><div style={{ fontSize: 12, color: C.muted }}>{L("经 Leap 审核", "approved by LEAP", "بموافقة LEAP")}</div></div>
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {[["investors", L("投资人", "Investors", "المستثمرون")], ["reports", L("报告与分配", "Reports and distributions", "التقارير والتوزيعات")]].map(([k, l]) => <button key={k} type="button" onClick={() => { setTab(k); setEd(null); }} style={{ ...btn(false), borderRadius: 999, background: tab === k ? C.navy : "#fff", color: tab === k ? "#fff" : C.ink, borderColor: tab === k ? C.navy : C.line }}>{l}</button>)}
      </div>
      {err && <div role="alert" style={{ ...font, background: C.redBg, color: C.red, borderRadius: 10, padding: "9px 12px", fontSize: 13, marginBottom: 12 }}>{err}</div>}

      {tab === "investors" && <>
        <div style={card}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>{L("邀请投资人", "Invite an investor", "دعوة مستثمر")}</div>
          <div style={{ fontSize: 13, color: C.muted, margin: "2px 0 10px" }}>{L("对方会收到邮件来设置密码。他们只能查看仓库数据，不能修改。", "They get an email to choose a password. They only see the warehouse's numbers; they cannot change anything.", "تصله رسالة بريد لاختيار كلمة المرور. يرى أرقام المستودع فقط ولا يستطيع تعديل أي شيء.")}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input aria-label="Full name" placeholder={L("姓名", "Full name", "الاسم الكامل")} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} style={{ ...field, width: 200 }} />
            <input aria-label="Email" type="email" placeholder={L("邮箱", "Email", "البريد الإلكتروني")} value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} style={{ ...field, width: 230 }} />
            <input aria-label="Shares" type="number" min={p.minShares} max={p.maxShares} placeholder={L("份额", "Shares", "الحصص")} value={inv.shares} onChange={(e) => setInv({ ...inv, shares: e.target.value })} style={{ ...field, width: 100 }} />
            <button type="button" data-testid="send-invite" disabled={busy || !inv.name || !inv.email || !inv.shares} onClick={invite} style={{ ...btn(true), opacity: busy || !inv.name || !inv.email || !inv.shares ? 0.5 : 1 }}>{L("发送邀请", "Send invitation", "إرسال الدعوة")}</button>
            <span style={{ fontSize: 12.5, color: C.muted }}>{p.minShares}–{p.maxShares} {L("份", "shares", "حصة")} · {left} {L("份剩余", "left", "متبقية")}</span>
          </div>
        </div>
        <div style={card}>
          <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>{L("投资人", "Investors", "المستثمرون")}</div>
          {v.investors.length === 0 ? <div style={{ color: C.muted, fontSize: 13 }}>{L("还没有投资人。", "No investors yet.", "لا يوجد مستثمرون بعد.")}</div> : (
            <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 640 }}>
              <thead><tr>{[L("投资人", "Investor", "المستثمر"), L("邮箱", "Email", "البريد"), L("份额", "Shares", "الحصص"), L("资本", "Capital", "رأس المال"), L("净利润占比", "Share of net profit", "من صافي الربح"), L("状态", "Status", "الحالة"), ""].map((h, i) => <th key={i} style={{ fontSize: 12, color: C.muted, textAlign: "start", padding: 7, borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
              <tbody>{v.investors.map((x) => { const [l, bg, fg] = STATUS[x.status]; return (
                <tr key={x.id}><td style={{ padding: 7, borderBottom: `1px solid ${C.line}`, fontWeight: 700, fontSize: 13.5 }}>{x.name}</td><td style={{ padding: 7, borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>{x.email}</td>
                  <td style={{ padding: 7, borderBottom: `1px solid ${C.line}` }}>{x.shares}</td><td style={{ padding: 7, borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>{fmt(x.shares * p.shareValue)} {p.currency}</td>
                  <td style={{ padding: 7, borderBottom: `1px solid ${C.line}`, fontSize: 13 }}>{((x.shares / p.totalShares) * p.investorProfitPct).toFixed(2)}%</td>
                  <td style={{ padding: 7, borderBottom: `1px solid ${C.line}` }}><span style={pill(bg, fg)}>{l}</span>{x.inviteExpired && <span style={{ ...pill(C.redBg, C.red), marginInlineStart: 4 }}>{L("已过期", "expired", "منتهية")}</span>}</td>
                  <td style={{ padding: 7, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" }}>{x.status === "invited" && <>
                    <button type="button" style={btn(false)} onClick={() => run(() => call("POST", `/investors/${x.id}`, { action: "resend" }))}>{L("重新发送", "Send again", "إعادة الإرسال")}</button>{" "}
                    <button type="button" style={btn(false)} onClick={() => run(() => call("POST", `/investors/${x.id}`, { action: "cancel" }))}>{L("取消", "Cancel", "إلغاء")}</button></>}</td></tr>); })}</tbody>
            </table></div>
          )}
          <div style={{ fontSize: 12.5, color: C.muted, marginTop: 8 }}>{L("份额和资本只能按书面协议更改，请联系 Leap。", "Shares change only with the written agreement: ask LEAP.", "تتغير الحصص فقط وفق الاتفاقية المكتوبة: تواصل مع LEAP.")}</div>
        </div>
      </>}

      {tab === "reports" && !ed && <>
        <div style={card}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>{L("新报告", "New report", "تقرير جديد")}</div>
          <div style={{ fontSize: 13, color: C.muted, margin: "2px 0 10px" }}>{L("投资人只能看到 Leap 审核通过后发布的内容。", "Investors see a report only after LEAP approves it.", "لا يرى المستثمرون التقرير إلا بعد موافقة LEAP.")}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{Object.keys(KIND).map((k) => <button key={k} type="button" data-testid={`new-${k}`} style={btn(false)} onClick={() => openEditor(k)}>+ {KIND[k]}</button>)}</div>
        </div>
        <div style={card}>
          <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>{L("报告", "Reports", "التقارير")}</div>
          {v.publications.length === 0 ? <div style={{ color: C.muted, fontSize: 13 }}>{L("还没有报告。", "No reports yet.", "لا توجد تقارير بعد.")}</div> : v.publications.map((x) => { const [l, bg, fg] = STATUS[x.status]; return (
            <div key={x.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center", padding: "9px 0", borderTop: `1px solid ${C.line}` }}>
              <div><b style={{ fontSize: 13.5 }}>{KIND[x.kind]} · {x.periodLabel}</b>{x.adminNote && <div style={{ fontSize: 12.5, color: x.status === "rejected" ? C.red : C.muted }}>LEAP: {x.adminNote}</div>}</div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <span style={pill(bg, fg)}>{l}</span>{x.paidOn && <span style={pill(C.greenBg, C.green)}>{L("已支付", "Paid", "تم الصرف")} {x.paidOn}</span>}
                {["draft", "rejected"].includes(x.status) && <>
                  <button type="button" style={btn(false)} onClick={() => openEditor(x.kind, x)}>{L("编辑", "Edit", "تعديل")}</button>
                  <button type="button" data-testid="submit-report" style={btn(true)} onClick={() => run(() => call("POST", `/publications/${x.id}`, { action: "submit" }))}>{L("提交 Leap 审核", "Send for approval", "إرسال للموافقة")}</button>
                  <button type="button" style={btn(false)} onClick={() => run(() => call("POST", `/publications/${x.id}`, { action: "delete" }))}>{L("删除", "Delete", "حذف")}</button></>}
              </div>
            </div>); })}
        </div>
      </>}

      {tab === "reports" && ed && (
        <div style={card} data-testid="report-editor">
          <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 10 }}>{KIND[ed.kind]}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{L("期间名称", "Period", "الفترة")}<input aria-label="Period" value={ed.periodLabel} onChange={(e) => setEd({ ...ed, periodLabel: e.target.value })} placeholder={ed.kind === "half_year" ? L("2027 上半年", "First half 2027", "النصف الأول 2027") : L("2027年12月", "December 2027", "ديسمبر 2027")} style={{ ...field, width: 220 }} /></label>
            <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{L("期间最后一天", "Last day of the period", "آخر يوم في الفترة")}<input aria-label="Period end" type="date" value={ed.periodEnd} onChange={(e) => setEd({ ...ed, periodEnd: e.target.value })} style={field} /></label>
          </div>
          {ed.kind === "monthly" && <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              {numField("sales", L("销售额", "Sales", "المبيعات"))}{numField("cogs", L("已售配件成本", "Cost of parts sold", "تكلفة القطع المباعة"))}{numField("rent", L("租金", "Rent", "الإيجار"))}
              {numField("salaries", L("工资(总额)", "Salaries (total)", "الرواتب (إجمالي)"))}{numField("operations", L("运营", "Operations", "التشغيل"))}{numField("equipment", L("设备折旧", "Equipment wear", "استهلاك التجهيزات"))}{numField("other", L("其他费用", "Other costs", "مصاريف أخرى"))}
            </div>
            <div style={{ marginTop: 10, fontWeight: 900 }}>{L("净结果", "Net result", "صافي النتيجة")}: <span style={{ color: mNet >= 0 ? C.green : C.red }}>{fmt(mNet)} {p.currency}</span></div>
          </>}
          {ed.kind === "half_year" && <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              {numField("cogs", L("已售配件成本", "Cost of parts sold", "تكلفة القطع المباعة"))}{numField("gross", L("毛利", "Gross profit", "مجمل الربح"))}{numField("costs", L("仓库费用", "Warehouse costs", "مصروفات المستودع"))}
            </div>
            <div style={{ marginTop: 10, fontSize: 13.5, lineHeight: 1.7 }}>
              {L("净利润", "Net profit", "صافي الربح")}: <b>{fmt(hNet)}</b> · {L("投资人部分", "Investors' part", "نصيب المستثمرين")} {p.investorProfitPct}%: <b>{fmt(Math.max(0, hNet) * p.investorProfitPct / 100)}</b> · {L("每份", "Per share", "نصيب الحصة")}: <b>{fmt((Math.max(0, hNet) * p.investorProfitPct / 100) / p.totalShares)}</b> {p.currency}
            </div>
          </>}
          {(ed.kind === "stock" || ed.kind === "purchases") && <>
            {ed.kind === "stock" && <button type="button" style={{ ...btn(false), marginBottom: 8 }} onClick={fill}>{L("从我的产品填入", "Fill from my products", "تعبئة من منتجاتي")}</button>}
            <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 700 }}>
              <thead><tr>{ROWCOLS.map(([k, l]) => <th key={k} style={{ fontSize: 11.5, color: C.muted, textAlign: "start", padding: 4 }}>{l}</th>)}<th /></tr></thead>
              <tbody>{ed.data.rows.map((r, i) => <tr key={i}>{ROWCOLS.map(([k, l, type]) => <td key={k} style={{ padding: 3 }}><input aria-label={`${l} ${i + 1}`} type={type || "number"} dir={k === "partAr" ? "rtl" : undefined} value={r[k] ?? ""} onChange={(e) => setRow(i, k, e.target.value)} style={{ ...small, width: type === "text" ? 200 : type === "date" ? 140 : 84 }} /></td>)}
                <td><button type="button" aria-label="Remove line" style={{ ...btn(false), minHeight: 30, padding: "0 8px" }} onClick={() => setEd({ ...ed, data: { ...ed.data, rows: ed.data.rows.filter((_, j) => j !== i) } })}>×</button></td></tr>)}</tbody>
            </table></div>
            <button type="button" style={{ ...btn(false), marginTop: 8 }} onClick={() => setEd({ ...ed, data: { ...ed.data, rows: [...ed.data.rows, { ...EMPTY[ed.kind].rows[0] }] } })}>+ {L("添加一行", "Add a line", "إضافة سطر")}</button>
          </>}
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted, marginTop: 12 }}>{L("备注", "Note", "ملاحظة")}<textarea aria-label="Note" value={ed.data.note || ""} onChange={(e) => setD("note", e.target.value)} rows={2} style={{ ...field, height: "auto", padding: 8 }} /></label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <button type="button" data-testid="save-draft" disabled={busy} style={btn(false)} onClick={() => saveDraft(false)}>{L("保存草稿", "Save draft", "حفظ كمسودة")}</button>
            <button type="button" data-testid="save-submit" disabled={busy} style={btn(true)} onClick={() => saveDraft(true)}>{L("保存并提交 Leap 审核", "Save and send for approval", "حفظ وإرسال للموافقة")}</button>
            <button type="button" style={btn(false)} onClick={() => setEd(null)}>{L("取消", "Cancel", "إلغاء")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
