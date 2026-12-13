import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken, saveToken } from "./auth";

// patch-investors (migration 198): what an investor sees after signing in to the supplier portal. Read only, Arabic first (English switch).
// Only the warehouse's published numbers and its sales through LEAP: never customers' details, never other investors.
// InvestorAccept: the page the invitation email opens (?investor=...): choose a password, then the investor is signed in.
const C = { navy: "#0B3146", gold: "#F9B317", ink: "#14171C", muted: "#636B78", line: "#E4E6EA", soft: "#EEF2F6", bg: "#F4F6F8", green: "#13714B", greenBg: "#E3F4EC", amber: "#8A5A12", amberBg: "#FBF0DC", red: "#C0362C", redBg: "#FBEDEC", blueBg: "#E8F0FB", blue: "#1D4E89" };
const font = { fontFamily: "'Inter', 'Noto Sans Arabic', sans-serif" };
const card = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px", marginBottom: 14 };
const pill = (bg, fg) => ({ display: "inline-block", fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: bg, color: fg, whiteSpace: "nowrap" });

const W = {
  ar: { sum: "ملخص الاستثمار", purchases: "المشتريات والتكاليف", stock: "المخزون والجرد", sales: "المبيعات والتحصيل", monthly: "التقارير المالية", dist: "الأرباح والتوزيعات", docs: "الإشعارات والوثائق",
    hello: "مرحباً", ro: "للاطلاع فقط", upd: "آخر تحديث", shares: "حصصك", cap: "رأس مالك", ofCap: "من رأس المال", ofProfit: "من صافي الربح", term: "المدة",
    est: "تقديري (غير معتمد)", appr: "معتمد", paid: "مصروف", yours: "نصيبك", none: "لم يُنشر شيء بعد.", off: "لا يوجد وصول للمستثمرين حالياً.", offd: "تم إيقاف الوصول لهذا الحساب أو للمستودع. تواصل مع المستودع أو LEAP.",
    part: "القطعة", qty: "الكمية", date: "التاريخ", op: "رقم العملية", amount: "المبلغ لليب", col: "التحصيل", collected: "محصّل", waiting: "بانتظار التحصيل", cancelled: "ملغى", noCust: "لا تظهر بيانات العملاء",
    avail: "متاح", res: "محجوز", sold: "مباع", ret: "مرتجع", dmg: "تالف", val: "القيمة", age: "العمر (يوم)", invoice: "فاتورة الشراء", freight: "الشحن والتخليص", landed: "التكلفة الواصلة للقطعة", total: "الإجمالي",
    sales2: "المبيعات", cogs: "تكلفة القطع المباعة", gross: "مجمل الربح", rent: "الإيجار", salaries: "الرواتب (إجمالي)", operations: "التشغيل", equipment: "استهلاك التجهيزات", other: "مصاريف أخرى", net: "صافي النتيجة",
    costs: "مصروفات المستودع", invPart: "نصيب المستثمرين", perShare: "نصيب الحصة", current: "الفترة الحالية", fromMonths: "من التقارير الشهرية المنشورة", logout: "تسجيل الخروج", lang: "English",
    note: "الربح ورأس المال غير مضمونين. الأرقام التقديرية قد تتغير عند الإقفال. لا تشمل التوزيعات رد رأس المال.", published: "نُشر", kinds: { monthly: "تقرير شهري", stock: "جرد", purchases: "مشتريات", half_year: "إقفال نصف سنوي" }, distPaid: "صُرف التوزيع", loading: "جارٍ التحميل…" },
  en: { sum: "Summary", purchases: "Purchases and costs", stock: "Inventory and counts", sales: "Sales and collection", monthly: "Financial reports", dist: "Profits and distributions", docs: "Notices and documents",
    hello: "Hello", ro: "Read only", upd: "Last update", shares: "Your shares", cap: "Your capital", ofCap: "of the capital", ofProfit: "of the net profit", term: "Term",
    est: "Estimated (not approved)", appr: "Approved", paid: "Paid", yours: "Yours", none: "Nothing published yet.", off: "No investor access right now.", offd: "Access is off for this account or this warehouse. Ask the warehouse or LEAP.",
    part: "Part", qty: "Qty", date: "Date", op: "Operation", amount: "Amount to Leap", col: "Collection", collected: "Collected", waiting: "Waiting", cancelled: "Cancelled", noCust: "Customers' details are never shown",
    avail: "Available", res: "Reserved", sold: "Sold", ret: "Returned", dmg: "Damaged", val: "Value", age: "Age (days)", invoice: "Invoice", freight: "Freight and clearing", landed: "Landed cost each", total: "Total",
    sales2: "Sales", cogs: "Cost of parts sold", gross: "Gross profit", rent: "Rent", salaries: "Salaries (total)", operations: "Operations", equipment: "Equipment wear", other: "Other costs", net: "Net result",
    costs: "Warehouse costs", invPart: "Investors' part", perShare: "Per share", current: "Current period", fromMonths: "from the published monthly reports", logout: "Sign out", lang: "العربية",
    note: "Profit and capital are not guaranteed. Estimated numbers can change at the close. Distributions do not include your capital back.", published: "Published", kinds: { monthly: "Monthly report", stock: "Stock count", purchases: "Purchases", half_year: "Half-year close" }, distPaid: "Distribution paid", loading: "Loading…" },
};

async function get(path) {
  const res = await fetch(`${API_BASE_URL}/investors${path}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; e.code = data.code; throw e; }
  return data;
}

function Table({ cols, rows }) {
  return (
    <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 560 }}>
      <thead><tr>{cols.map(([, l]) => <th key={l} style={{ fontSize: 12, color: C.muted, textAlign: "start", padding: 7, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" }}>{l}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{cols.map(([f, l]) => <td key={l} style={{ fontSize: 13.5, padding: 7, borderBottom: `1px solid ${C.line}` }}>{f(r)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export default function InvestorApp({ onLogout }) {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem("leap_investor_lang") || "ar"; } catch { return "ar"; } });
  const t = W[lang];
  const nf = (x, d = 2) => Number(x || 0).toLocaleString(lang === "ar" ? "ar-SA" : "en-US", { maximumFractionDigits: d });
  const [tab, setTab] = useState("sum");
  const [dash, setDash] = useState(null);
  const [list, setList] = useState({});
  const [error, setError] = useState(null);
  useEffect(() => { get("/me").then(setDash).catch((e) => { if (e.status === 401) onLogout(); else setError(e); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const path = tab === "sales" ? "/me/sales" : ["purchases", "stock", "monthly"].includes(tab) ? `/me/publications?kind=${tab}` : tab === "docs" ? "/me/publications" : null;
    if (!path || list[tab]) return;
    get(path).then((d) => setList((cur) => ({ ...cur, [tab]: d }))).catch((e) => { if (e.status === 401) onLogout(); else setError(e); });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const switchLang = () => { const l = lang === "ar" ? "en" : "ar"; setLang(l); try { localStorage.setItem("leap_investor_lang", l); } catch { /* not kept */ } };
  const cur = dash ? dash.program.currency : "";
  const money = (x) => `${nf(x)} ${cur === "SAR" && lang === "ar" ? "ريال" : cur}`;
  const r = (a, b, bold) => <div key={a} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 13.5, fontWeight: bold ? 900 : 500 }}><span>{a}</span><span>{b}</span></div>;
  const pubs = list[tab];
  const latest = pubs && pubs[0];

  let body;
  if (error && error.status === 403) body = <div style={card}><div style={{ fontSize: 16, fontWeight: 800 }}>{t.off}</div><div style={{ color: C.muted, fontSize: 13.5 }}>{t.offd}</div></div>;
  else if (!dash) body = <div style={{ color: C.muted }}>{error ? error.message : t.loading}</div>;
  else if (tab === "sum" || tab === "dist") {
    const halves = dash.halves || [];
    body = <>
      {tab === "sum" && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 14 }}>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{t.shares}</div><div style={{ fontSize: 22, fontWeight: 900 }}>{nf(dash.me.shares, 0)}</div><div style={{ fontSize: 12, color: C.muted }}>{nf(dash.me.shares, 0)} × {money(dash.program.shareValue)}</div></div>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{t.cap}</div><div style={{ fontSize: 22, fontWeight: 900 }}>{money(dash.me.capital)}</div><div style={{ fontSize: 12, color: C.muted }}>{nf(dash.me.pctOfCapital)}% {t.ofCap}</div></div>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{t.ofProfit}</div><div style={{ fontSize: 22, fontWeight: 900 }}>{nf(dash.me.pctOfProfit, 3)}%</div></div>
        <div style={card}><div style={{ fontSize: 12.5, color: C.muted, fontWeight: 700 }}>{t.term}</div><div style={{ fontSize: 15, fontWeight: 900 }}>{dash.program.startsOn} – {dash.program.endsOn}</div></div>
      </div>}
      <div style={card} data-testid="investor-distributions">
        <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>{t.dist}</div>
        {halves.length === 0 && !dash.estimate && <div style={{ color: C.muted, fontSize: 13.5 }}>{t.none}</div>}
        {halves.map((h) => <div key={h.periodLabel} style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "6px 0" }}><b>{h.periodLabel}</b><span style={pill(h.status === "paid" ? C.greenBg : C.blueBg, h.status === "paid" ? C.green : C.blue)}>{h.status === "paid" ? `${t.paid} · ${h.paidOn}` : t.appr}</span></div>
          {tab === "dist" && <>{r(t.cogs, money(h.cogs))}{r(t.gross, money(h.gross))}{r(t.costs, `− ${money(h.costs)}`)}{r(t.net, money(h.net), 1)}{r(`${t.invPart} ${nf(dash.program.investorProfitPct)}%`, money(h.investorsPart))}{r(`${t.perShare} (÷ ${nf(dash.program.totalShares, 0)})`, money(h.perShare))}</>}
          {r(`${t.yours} (${nf(dash.me.shares, 0)})`, money(h.yours), 1)}
        </div>)}
        {dash.estimate && <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "6px 0" }}><b>{t.current}</b><span style={pill(C.amberBg, C.amber)}>{t.est}</span></div>
          {tab === "dist" && <>{r(`${t.net} (${t.fromMonths})`, money(dash.estimate.net))}{r(t.invPart, money(dash.estimate.investorsPart))}{r(t.perShare, money(dash.estimate.perShare))}</>}
          {r(`${t.yours} (${nf(dash.me.shares, 0)})`, money(dash.estimate.yours), 1)}
        </div>}
        <div style={{ fontSize: 12.5, color: C.muted, marginTop: 8 }}>{t.note}</div>
      </div>
    </>;
  } else if (!pubs) body = <div style={{ color: C.muted }}>{error ? error.message : t.loading}</div>;
  else if (tab === "sales") body = <div style={card}><div style={{ fontSize: 16, fontWeight: 800 }}>{t.sales}</div><div style={{ fontSize: 12.5, color: C.muted, marginBottom: 8 }}>🔒 {t.noCust}</div>
    {pubs.length === 0 ? <div style={{ color: C.muted }}>{t.none}</div> : <Table rows={pubs} cols={[[(x) => x.operation, t.op], [(x) => String(x.date).slice(0, 10), t.date], [(x) => x.items.map((i) => `${i.name} ×${i.qty}`).join("، "), t.part], [(x) => money(x.amount), t.amount],
      [(x) => <span style={pill(x.status === "collected" ? C.greenBg : x.status === "cancelled" ? "#EEEFF1" : C.amberBg, x.status === "collected" ? C.green : x.status === "cancelled" ? C.muted : C.amber)}>{t[x.status]}</span>, t.col]]} />}</div>;
  else if (tab === "docs") body = <div style={card}><div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>{t.docs}</div>
    {pubs.length === 0 ? <div style={{ color: C.muted }}>{t.none}</div> : pubs.map((p) => <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 13.5 }}>
      <span>{t.kinds[p.kind]} · {p.periodLabel}{p.paidOn ? ` · ${t.distPaid} ${p.paidOn}` : ""}</span><span style={{ color: C.muted }}>{t.published} {String(p.publishedAt || "").slice(0, 10)}</span></div>)}</div>;
  else if (!latest) body = <div style={card}><div style={{ fontSize: 16, fontWeight: 800 }}>{t[tab]}</div><div style={{ color: C.muted, fontSize: 13.5 }}>{t.none}</div></div>;
  else {
    const d = latest.data || {};
    const picker = pubs.length > 1 && <select aria-label="Period" value={latest.id} onChange={(e) => setList((c) => ({ ...c, [tab]: [c[tab].find((x) => String(x.id) === e.target.value), ...c[tab].filter((x) => String(x.id) !== e.target.value)] }))} style={{ height: 34, borderRadius: 8, border: `1.5px solid ${C.line}`, padding: "0 8px" }}>{pubs.map((p) => <option key={p.id} value={p.id}>{p.periodLabel}</option>)}</select>;
    const head = <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}><div style={{ fontSize: 16, fontWeight: 800 }}>{t[tab]} · {latest.periodLabel}</div>{picker}</div>;
    if (tab === "monthly") body = <div style={card}>{head}{r(t.sales2, money(d.sales))}{r(t.cogs, `− ${money(d.cogs)}`)}{r(t.gross, money(d.gross), 1)}{r(t.rent, `− ${money(d.rent)}`)}{r(t.salaries, `− ${money(d.salaries)}`)}{r(t.operations, `− ${money(d.operations)}`)}{r(t.equipment, `− ${money(d.equipment)}`)}{Number(d.other) > 0 && r(t.other, `− ${money(d.other)}`)}{r(t.net, money(d.net), 1)}{d.note && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 8 }}>{d.note}</div>}</div>;
    else if (tab === "stock") body = <div style={card}>{head}<Table rows={d.rows || []} cols={[[(x) => x.part, t.part], [(x) => nf(x.available, 0), t.avail], [(x) => nf(x.reserved, 0), t.res], [(x) => nf(x.sold, 0), t.sold], [(x) => nf(x.returned, 0), t.ret], [(x) => nf(x.damaged, 0), t.dmg], [(x) => money(x.value), t.val], [(x) => (x.ageDays >= 90 ? <span style={pill(C.amberBg, C.amber)}>{nf(x.ageDays, 0)}</span> : nf(x.ageDays, 0)), t.age]]} />{r(t.total, money(d.total), 1)}{d.note && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 8 }}>{d.note}</div>}</div>;
    else body = <div style={card}>{head}<Table rows={d.rows || []} cols={[[(x) => x.date, t.date], [(x) => x.part, t.part], [(x) => nf(x.qty, 0), t.qty], [(x) => money(x.invoice), t.invoice], [(x) => money(x.freight), t.freight], [(x) => money(x.landedEach), t.landed]]} />{r(t.total, money(d.total), 1)}{d.note && <div style={{ fontSize: 12.5, color: C.muted, marginTop: 8 }}>{d.note}</div>}</div>;
  }

  const tabs = ["sum", "purchases", "stock", "sales", "monthly", "dist", "docs"];
  return (
    <div dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} data-testid="investor-app" style={{ ...font, minHeight: "100vh", background: C.bg, color: C.ink, display: "flex", flexWrap: "wrap" }}>
      <nav style={{ background: `linear-gradient(180deg, #07202F, ${C.navy})`, color: "#C9D6E0", padding: "16px 10px", width: 230, minHeight: "100vh", flex: "0 0 auto" }} className="investor-nav">
        <div style={{ color: "#fff", fontWeight: 900, fontSize: 19, letterSpacing: "0.04em", padding: "4px 12px 16px" }}>LEAP</div>
        {tabs.map((k) => <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
          style={{ ...font, display: "block", width: "100%", textAlign: "start", background: tab === k ? "rgba(249,179,23,0.16)" : "none", border: 0, color: tab === k ? "#fff" : "inherit", padding: "10px 12px", borderRadius: 9, fontWeight: 700, fontSize: 14, cursor: "pointer", boxShadow: tab === k ? `inset ${lang === "ar" ? "-3px" : "3px"} 0 0 ${C.gold}` : "none" }}>{t[k]}</button>)}
      </nav>
      <main style={{ flex: "1 1 320px", padding: "18px clamp(12px, 3vw, 28px)", minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14 }}>
          <div><div style={{ fontSize: 19, fontWeight: 900 }}>{t.hello}{dash ? ` ${dash.name.split(" ")[0]}` : ""}</div>{dash && <div style={{ fontSize: 12.5, color: C.muted }}>{dash.program.projectName} · {dash.supplierName}</div>}</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={pill(C.blueBg, C.blue)}>🔒 {t.ro}</span>
            {dash && dash.lastUpdate && <span style={{ fontSize: 12, color: C.muted }}>{t.upd}: {String(dash.lastUpdate).slice(0, 10)}</span>}
            <button type="button" onClick={switchLang} style={{ ...font, minHeight: 34, borderRadius: 999, border: `1.5px solid ${C.line}`, background: "#fff", padding: "0 12px", fontWeight: 700, cursor: "pointer" }}>{t.lang}</button>
            <button type="button" onClick={onLogout} style={{ ...font, minHeight: 34, borderRadius: 999, border: `1.5px solid ${C.line}`, background: "#fff", padding: "0 12px", fontWeight: 700, cursor: "pointer" }}>{t.logout}</button>
          </div>
        </div>
        {body}
      </main>
      <style>{"@media (max-width: 760px) { .investor-nav { width: 100% !important; min-height: 0 !important; display: flex; overflow-x: auto; gap: 4px; } .investor-nav > div { display: none; } .investor-nav button { white-space: nowrap; width: auto !important; } }"}</style>
    </div>
  );
}

export function InvestorAccept({ token, onDone }) {
  const [lang, setLang] = useState("ar");
  const ar = lang === "ar";
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch(`${API_BASE_URL}/investors/invite/${encodeURIComponent(token)}`).then(async (r) => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "error"); setInfo(d); }).catch((e) => setError(e.message));
  }, [token]);
  const ok = pw.length >= 12 && pw === pw2;
  const accept = async () => {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`${API_BASE_URL}/investors/invite/${encodeURIComponent(token)}/accept`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "error");
      saveToken(d.token); onDone(d.token, d.user);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const input = { ...font, height: 42, border: `1.5px solid ${C.line}`, borderRadius: 10, padding: "0 12px", fontSize: 15, width: "100%", boxSizing: "border-box" };
  return (
    <div dir={ar ? "rtl" : "ltr"} style={{ ...font, minHeight: "100vh", background: `linear-gradient(135deg, #07202F, ${C.navy} 55%, #1F5574)`, display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ background: "#fff", borderRadius: 18, padding: 26, width: "min(440px, 100%)" }} data-testid="investor-accept">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b style={{ fontSize: 20, letterSpacing: "0.04em", color: C.navy }}>LEAP</b>
          <button type="button" onClick={() => setLang(ar ? "en" : "ar")} style={{ ...font, border: `1.5px solid ${C.line}`, background: "#fff", borderRadius: 999, padding: "4px 12px", cursor: "pointer" }}>{ar ? "English" : "العربية"}</button></div>
        {!info && !error && <div style={{ color: C.muted, marginTop: 16 }}>{ar ? "جارٍ التحميل…" : "Loading…"}</div>}
        {info && <>
          <h1 style={{ fontSize: 20, margin: "14px 0 4px" }}>{ar ? `أهلاً ${info.name}` : `Welcome, ${info.name}`}</h1>
          <p style={{ color: C.muted, fontSize: 14, margin: "0 0 14px", lineHeight: 1.6 }}>{ar ? `دعاك ${info.supplierName} لمتابعة «${info.projectName}» (${info.shares} حصة). اختر كلمة مرور لحسابك (${info.email}).` : `${info.supplierName} invites you to follow “${info.projectName}” (${info.shares} shares). Choose a password for your account (${info.email}).`}</p>
          <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, marginBottom: 10 }}>{ar ? "كلمة المرور (12 حرفاً على الأقل)" : "Password (at least 12 characters)"}<input aria-label="Password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} style={input} /></label>
          <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 700, marginBottom: 14 }}>{ar ? "أعد كتابتها" : "Type it again"}<input aria-label="Password again" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={input} /></label>
          <button type="button" data-testid="accept-invite" disabled={!ok || busy} onClick={accept} style={{ ...font, width: "100%", minHeight: 46, border: 0, borderRadius: 12, background: ok ? C.gold : C.line, color: ok ? C.navy : C.muted, fontWeight: 900, fontSize: 15, cursor: ok ? "pointer" : "default" }}>{busy ? "…" : ar ? "إنشاء الحساب والدخول" : "Create the account and sign in"}</button>
          <p style={{ color: C.muted, fontSize: 12, marginTop: 12, lineHeight: 1.6 }}>{ar ? "ستطّلع على أرقام المستودع فقط، دون أي تعديل. الربح ورأس المال غير مضمونين." : "You will only see the warehouse's numbers, without changing anything. Profit and capital are not guaranteed."}</p>
        </>}
        {error && <div role="alert" style={{ background: C.redBg, color: C.red, borderRadius: 10, padding: "10px 12px", fontSize: 13.5, marginTop: 14 }}>{error}</div>}
      </div>
    </div>
  );
}
