import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken, saveToken } from "./auth";

// patch-investors (migration 198): what an investor sees after signing in to the supplier portal. Read only, Arabic first (English switch).
// Only the warehouse's published numbers and its sales through LEAP: never customers' details, never other investors.
// patch-investor-screens: one view for computer, tablet and phone.
// patch-investor-arabic: in Arabic everything is Arabic: dates, period names (worked out from the period's last day), part names (Arabic name
// typed by the warehouse or the product's), the project's Arabic name, Arabic digits.
//   computer (1024+): side menu with words, four numbers in a row, tables, the chart beside the notices;
//   tablet (640–1023): a slim icon menu, two numbers per row, tables;
//   phone (under 640): a bottom bar (Summary, Distributions, Sales, Reports, More); "More" opens Inventory, Purchases, Notices, Sign out;
//   tables become cards. The summary starts with a banner (capital, shares, %, how far into the term) and a monthly sales chart.
// InvestorAccept: the page the invitation email opens (?investor=...): choose a password, then the investor is signed in.
const C = { navy: "#0B3146", gold: "#F9B317", ink: "#14171C", muted: "#636B78", line: "#E4E6EA", soft: "#EEF2F6", bg: "#F4F6F8", green: "#13714B", greenBg: "#E3F4EC", amber: "#8A5A12", amberBg: "#FBF0DC", red: "#C0362C", redBg: "#FBEDEC", blueBg: "#E8F0FB", blue: "#1D4E89" };
const font = { fontFamily: "'Inter', 'Noto Sans Arabic', sans-serif" };

const W = {
  ar: { sum: "الملخص", dist: "التوزيعات", sales: "المبيعات", monthly: "التقارير", stock: "المخزون", purchases: "المشتريات", docs: "الإشعارات", more: "المزيد",
    hello: "مرحباً", ro: "للاطلاع فقط", upd: "آخر تحديث", cap: "رأس مالك", shares: "الحصص", ofCap: "من رأس المال", ofProfit: "من صافي الربح", term: "المدة", daysLeft: (n) => `متبقٍ ${n} يوماً`, ended: "انتهت المدة", notStarted: "لم تبدأ بعد",
    earned: "أرباحك حتى الآن", paidW: "مصروف", estW: "تقديري", current: "الفترة الحالية", est: "تقديري · غير معتمد", appr: "معتمد", paid: "مصروف", yours: "نصيبك", lastMonth: "مبيعات آخر شهر", vsPrev: (p) => `${p > 0 ? "+" : ""}${p}% عن الشهر السابق`,
    chart: "المبيعات الشهرية", none: "لم يُنشر شيء بعد.", off: "لا يوجد وصول للمستثمرين حالياً.", offd: "تم إيقاف الوصول لهذا الحساب أو للمستودع. تواصل مع المستودع أو LEAP.",
    part: "القطعة", qty: "الكمية", date: "التاريخ", op: "العملية", amount: "المبلغ لليب", col: "التحصيل", collected: "محصّل", waiting: "بانتظار التحصيل", cancelled: "ملغى", noCust: "لا تظهر بيانات العملاء",
    avail: "متاح", res: "محجوز", sold: "مباع", ret: "مرتجع", dmg: "تالف", val: "القيمة", age: "العمر", days: "يوماً", slow: "راكد", invoice: "الفاتورة", freight: "الشحن والتخليص", landed: "للقطعة", total: "الإجمالي",
    sales2: "المبيعات", cogs: "تكلفة القطع المباعة", gross: "مجمل الربح", rent: "الإيجار", salaries: "الرواتب (إجمالي)", operations: "التشغيل", equipment: "استهلاك التجهيزات", other: "مصاريف أخرى", net: "صافي النتيجة",
    costs: "مصروفات المستودع", invPart: "نصيب المستثمرين", perShare: "نصيب الحصة", fromMonths: "من التقارير الشهرية المنشورة", logout: "تسجيل الخروج", lang: "English",
    note: "الربح ورأس المال غير مضمونين. الأرقام التقديرية قد تتغير عند الإقفال. لا تشمل التوزيعات رد رأس المال.", published: "نُشر", kinds: { monthly: "تقرير شهري", stock: "جرد", purchases: "مشتريات", half_year: "إقفال نصف سنوي" }, distPaid: "صُرف التوزيع", loading: "جارٍ التحميل…", sar: "ريال" },
  en: { sum: "Summary", dist: "Distributions", sales: "Sales", monthly: "Reports", stock: "Inventory", purchases: "Purchases", docs: "Notices", more: "More",
    hello: "Hello", ro: "Read only", upd: "Updated", cap: "Your capital", shares: "Shares", ofCap: "of the capital", ofProfit: "of the net profit", term: "Term", daysLeft: (n) => `${n} days left`, ended: "Term ended", notStarted: "Not started yet",
    earned: "Your profit so far", paidW: "paid", estW: "estimated", current: "Current period", est: "Estimated · not approved", appr: "Approved", paid: "Paid", yours: "Yours", lastMonth: "Last month's sales", vsPrev: (p) => `${p > 0 ? "+" : ""}${p}% vs the month before`,
    chart: "Monthly sales", none: "Nothing published yet.", off: "No investor access right now.", offd: "Access is off for this account or this warehouse. Ask the warehouse or LEAP.",
    part: "Part", qty: "Qty", date: "Date", op: "Operation", amount: "Amount to Leap", col: "Collection", collected: "Collected", waiting: "Waiting", cancelled: "Cancelled", noCust: "Customers' details are never shown",
    avail: "Available", res: "Reserved", sold: "Sold", ret: "Returned", dmg: "Damaged", val: "Value", age: "Age", days: "days", slow: "slow", invoice: "Invoice", freight: "Freight and clearing", landed: "each", total: "Total",
    sales2: "Sales", cogs: "Cost of parts sold", gross: "Gross profit", rent: "Rent", salaries: "Salaries (total)", operations: "Operations", equipment: "Equipment wear", other: "Other costs", net: "Net result",
    costs: "Warehouse costs", invPart: "Investors' part", perShare: "Per share", fromMonths: "from the published monthly reports", logout: "Sign out", lang: "العربية",
    note: "Profit and capital are not guaranteed. Estimated numbers can change at the close. Distributions do not include your capital back.", published: "Published", kinds: { monthly: "Monthly report", stock: "Stock count", purchases: "Purchases", half_year: "Half-year close" }, distPaid: "Distribution paid", loading: "Loading…", sar: "SAR" },
};

const ICONS = {
  sum: "M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z",
  dist: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  sales: "M3 3v18h18M7 14l4-4 4 4 5-6",
  monthly: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
  stock: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8",
  purchases: "M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0",
  docs: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};
const Icon = ({ k, size = 20 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={k === "more" ? 3.5 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[k]} /></svg>;

const ORDER = ["sum", "dist", "sales", "monthly", "stock", "purchases", "docs"];
const BOTTOM = ["sum", "dist", "sales", "monthly"];

function useScreen() {
  const get = () => (typeof window === "undefined" ? "computer" : window.innerWidth >= 1024 ? "computer" : window.innerWidth >= 640 ? "tablet" : "phone");
  const [s, setS] = useState(get);
  useEffect(() => { const on = () => setS(get()); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return s;
}

async function get(path) {
  const res = await fetch(`${API_BASE_URL}/investors${path}`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; e.code = data.code; throw e; }
  return data;
}

const CSS = `
.inv-app,.inv-app *,.inv-sheet,.inv-sheet *{box-sizing:border-box}
.inv-app{display:flex;height:100vh;height:100dvh;overflow:hidden;background:${C.bg};color:${C.ink}}
.inv-side{background:linear-gradient(180deg,#07202F,${C.navy});color:#C9D6E0;display:flex;flex-direction:column;flex:none;overflow-y:auto}
.inv-logo{color:#fff;font-weight:900;letter-spacing:.05em}
.inv-nav{display:flex;align-items:center;gap:10px;border:0;background:none;color:inherit;border-radius:10px;cursor:pointer;font-weight:700;text-align:start;width:100%;font-family:inherit}
.inv-nav.on{background:rgba(249,179,23,.16);color:#fff}
.inv-main{flex:1;overflow:auto;display:flex;flex-direction:column;min-width:0}
.inv-head{display:flex;align-items:center;gap:10px;background:#fff;border-bottom:1px solid ${C.line};position:sticky;top:0;z-index:3}
.inv-pill{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:3px 10px;font-size:11.5px;font-weight:800;white-space:nowrap}
.inv-ib{border:1.5px solid ${C.line};background:#fff;border-radius:999px;padding:5px 12px;font-weight:700;cursor:pointer;white-space:nowrap;font-family:inherit;font-size:13px;min-height:34px}
.inv-hero{background:linear-gradient(135deg,#07202F,${C.navy} 60%,#1F5574);color:#fff;border-radius:18px;padding:18px 20px;margin-bottom:14px}
.inv-hero .k{color:#B9C6D0;font-size:12.5px;font-weight:700}
.inv-hero .big{font-size:30px;font-weight:900;line-height:1.15}
.inv-hero .row{display:flex;flex-wrap:wrap;gap:18px;margin-top:12px}
.inv-hero .row div{min-width:100px}
.inv-hero .row b{display:block;font-size:17px}
.inv-prog{height:8px;background:rgba(255,255,255,.15);border-radius:99px;overflow:hidden;margin-top:12px}
.inv-prog i{display:block;height:100%;background:${C.gold}}
.inv-grid{display:grid;gap:12px;margin-bottom:14px}
.inv-kpi{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:13px 14px}
.inv-kpi .k{color:${C.muted};font-size:12px;font-weight:700}.inv-kpi .v{font-size:20px;font-weight:900}.inv-kpi .s{color:${C.muted};font-size:11.5px;margin-top:2px}
.inv-card{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:15px 16px;margin-bottom:14px}
.inv-card h3{margin:0 0 8px;font-size:15.5px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.inv-r{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed ${C.line};font-size:13.5px}
.inv-r.t{font-weight:900;border-bottom:0}
.inv-halves{display:grid;gap:12px}
.inv-half{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:13px 15px}
.inv-half .y{font-size:22px;font-weight:900;margin:4px 0}
.inv-app table{border-collapse:collapse;width:100%}
.inv-app th,.inv-app td{padding:8px;border-bottom:1px solid ${C.line};text-align:start;font-size:13px}
.inv-app th{color:${C.muted};font-size:11.5px;font-weight:700;white-space:nowrap}
.inv-list .it{border:1px solid ${C.line};border-radius:12px;padding:11px 12px;margin-bottom:8px;background:#fff}
.inv-list .t1{display:flex;justify-content:space-between;gap:8px;font-weight:800;font-size:13.5px}
.inv-list .t2{display:flex;justify-content:space-between;gap:8px;color:${C.muted};font-size:12.5px;margin-top:3px;align-items:center}
.inv-bars{display:flex;align-items:flex-end;gap:6px;height:120px;padding-bottom:20px}
.inv-bars div{flex:1;height:100%;background:${C.soft};border-radius:6px 6px 0 0;position:relative}
.inv-bars i{position:absolute;inset:auto 0 0 0;background:${C.gold};border-radius:6px 6px 0 0}
.inv-bars span{position:absolute;bottom:-18px;left:0;right:0;text-align:center;font-size:10.5px;color:${C.muted};white-space:nowrap;overflow:hidden}
.inv-note{color:${C.muted};font-size:12px}
.inv-seg{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.inv-seg button{border:1.5px solid ${C.line};background:#fff;border-radius:999px;padding:5px 12px;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit}
.inv-seg button.on{background:${C.navy};border-color:${C.navy};color:#fff}
.inv-bottom{position:fixed;inset:auto 0 0 0;background:#fff;border-top:1px solid ${C.line};padding:6px 4px calc(8px + env(safe-area-inset-bottom));display:flex;justify-content:space-around;z-index:5}
.inv-bottom button{border:0;background:none;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;font-weight:700;color:${C.muted};cursor:pointer;min-width:58px;padding:4px 0;font-family:inherit}
.inv-bottom button::before{content:"";display:block;width:26px;height:3px;border-radius:3px;margin-bottom:2px;background:transparent}
.inv-bottom button.on{color:${C.navy}}
.inv-bottom button.on::before{background:${C.gold}}
.inv-sheet{position:fixed;inset:0;background:rgba(7,32,47,.4);z-index:6}
.inv-sheet .pan{position:absolute;inset:auto 0 0 0;background:#fff;border-radius:20px 20px 0 0;padding:10px 14px calc(24px + env(safe-area-inset-bottom))}
.inv-sheet .grab{width:40px;height:4px;border-radius:4px;background:${C.line};margin:0 auto 10px}
.inv-sheet .inv-nav{color:${C.ink};padding:13px 10px;font-size:15px;border-bottom:1px solid ${C.line};border-radius:0}
.inv-sheet .inv-nav.on{background:${C.soft}}
.m-computer .inv-side{width:232px;padding:16px 12px}
.m-computer .inv-logo{font-size:20px;padding:4px 10px 18px}
.m-computer .inv-nav{padding:10px 12px;font-size:14px}
.m-computer .inv-nav.on{box-shadow:inset 3px 0 0 ${C.gold}}
[dir=rtl] .m-computer .inv-nav.on{box-shadow:inset -3px 0 0 ${C.gold}}
.m-computer .inv-head{padding:12px 24px}
.m-computer .inv-body{padding:20px 24px;max-width:1240px;width:100%}
.m-computer .inv-grid{grid-template-columns:repeat(4,1fr)}
.m-computer .inv-halves{grid-template-columns:1fr 1fr}
.m-computer .inv-two{display:grid;grid-template-columns:1.3fr 1fr;gap:14px}
.m-tablet .inv-side{width:78px;padding:14px 8px;align-items:center}
.m-tablet .inv-logo{font-size:15px;padding:2px 0 16px}
.m-tablet .inv-nav{flex-direction:column;gap:4px;padding:9px 4px;font-size:10.5px;text-align:center;justify-content:center;line-height:1.2}
.m-tablet .inv-head{padding:12px 18px}
.m-tablet .inv-body{padding:18px}
.m-tablet .inv-grid{grid-template-columns:repeat(2,1fr)}
.m-tablet .inv-halves{grid-template-columns:1fr 1fr}
.m-phone .inv-head{padding:12px 14px 10px}
.m-phone .inv-body{padding:12px 12px 96px}
.m-phone .inv-hero{border-radius:16px;padding:16px}
.m-phone .inv-hero .big{font-size:26px}
.m-phone .inv-grid{grid-template-columns:1fr 1fr;gap:10px}
.m-phone .inv-kpi .v{font-size:17px}
.m-phone .inv-halves{grid-template-columns:1fr}
`;

function Table({ cols, rows, phone }) {
  if (phone) {
    return <div className="inv-list">{rows.map((r, i) => <div className="it" key={i}><div className="t1"><span>{cols.title(r)}</span><span>{cols.value(r)}</span></div><div className="t2"><span>{cols.meta(r)}</span><span>{cols.tag ? cols.tag(r) : null}</span></div></div>)}</div>;
  }
  return (
    <div style={{ overflowX: "auto" }}><table>
      <thead><tr>{cols.full.map(([, l]) => <th key={l}>{l}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{cols.full.map(([f, l]) => <td key={l}>{f(r)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export default function InvestorApp({ onLogout }) {
  const screen = useScreen();
  const phone = screen === "phone";
  const [lang, setLang] = useState(() => { try { return localStorage.getItem("leap_investor_lang") || "ar"; } catch { return "ar"; } });
  const t = W[lang];
  const ar = lang === "ar";
  const nf = (x, d = 2) => Number(x || 0).toLocaleString(ar ? "ar-SA" : "en-US", { maximumFractionDigits: d });
  // patch-investor-arabic: in Arabic, dates, period names, part names and the project's name are all in Arabic
  const asDate = (v) => { if (!v) return null; const s = String(v); const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s); return Number.isNaN(d.getTime()) ? null : d; };
  const dateTxt = (v) => { const d = asDate(v); return d ? d.toLocaleDateString(ar ? "ar-SA-u-ca-gregory-nu-arab" : "en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""; };
  const periodTxt = (p, kind) => {
    const d = asDate(p && p.periodEnd);
    if (!ar || !d) return p ? p.periodLabel : "";
    const k = kind || p.kind;
    const y = d.toLocaleDateString("ar-SA-u-ca-gregory-nu-arab", { year: "numeric" });
    const m = d.getMonth() + 1;
    if (k === "half_year") return `${m <= 6 ? "النصف الأول" : "النصف الثاني"} ${y}`;
    if (k === "stock") return `${["الربع الأول", "الربع الثاني", "الربع الثالث", "الربع الرابع"][Math.floor((m - 1) / 3)]} ${y}`;
    return d.toLocaleDateString("ar-SA-u-ca-gregory-nu-arab", { month: "long", year: "numeric" });
  };
  const partTxt = (row) => (ar && row && (row.partAr || row.nameAr)) || (row && (row.part || row.name)) || "";
  const [tab, setTab] = useState("sum");
  const [sheet, setSheet] = useState(false);
  const [dash, setDash] = useState(null);
  const [list, setList] = useState({});
  const [error, setError] = useState(null);
  const load = (key, path) => { if (list[key]) return; get(path).then((d) => setList((cur) => ({ ...cur, [key]: d }))).catch((e) => { if (e.status === 401) onLogout(); else setError(e); }); };
  useEffect(() => { get("/me").then(setDash).catch((e) => { if (e.status === 401) onLogout(); else setError(e); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab === "sum") { load("monthly", "/me/publications?kind=monthly"); load("docs", "/me/publications"); }
    else if (tab === "sales") load("sales", "/me/sales");
    else if (["purchases", "stock", "monthly"].includes(tab)) load(tab, `/me/publications?kind=${tab}`);
    else if (tab === "docs") load("docs", "/me/publications");
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (k) => { setTab(k); setSheet(false); try { document.querySelector(".inv-main").scrollTop = 0; } catch { /* fine */ } };
  const switchLang = () => { const l = ar ? "en" : "ar"; setLang(l); try { localStorage.setItem("leap_investor_lang", l); } catch { /* not kept */ } };
  const cur = dash ? dash.program.currency : "";
  const proj = dash ? (ar && dash.program.projectNameAr ? dash.program.projectNameAr : dash.program.projectName) : "";
  const money = (x) => `${nf(x)} ${cur === "SAR" ? t.sar : cur}`;
  const pill = (bg, fg, text) => <span className="inv-pill" style={{ background: bg, color: fg }}>{text}</span>;
  const r = (a, b, bold) => <div key={a} className={`inv-r${bold ? " t" : ""}`}><span>{a}</span><span>{b}</span></div>;
  const statusPill = (s) => pill(s === "collected" ? C.greenBg : s === "cancelled" ? "#EEEFF1" : C.amberBg, s === "collected" ? C.green : s === "cancelled" ? C.muted : C.amber, t[s]);

  let body;
  if (error && error.status === 403) body = <div className="inv-card"><h3>{t.off}</h3><div className="inv-note" style={{ fontSize: 13.5 }}>{t.offd}</div></div>;
  else if (!dash) body = <div className="inv-note">{error ? error.message : t.loading}</div>;
  else if (tab === "sum") {
    const p = dash.program;
    const start = p.startsOn ? new Date(`${p.startsOn}T00:00:00`) : null;
    const end = p.endsOn ? new Date(`${p.endsOn}T23:59:59`) : null;
    const now = Date.now();
    const pct = start && end ? Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100)) : 0;
    const left = end ? Math.ceil((end - now) / 86400000) : null;
    const termText = !start || !end ? "" : now < start ? t.notStarted : left <= 0 ? t.ended : t.daysLeft(nf(left, 0));
    const halves = dash.halves || [];
    const paidSum = halves.filter((h) => h.status === "paid").reduce((s, h) => s + Number(h.yours || 0), 0);
    const apprSum = halves.reduce((s, h) => s + Number(h.yours || 0), 0);
    const estSum = dash.estimate ? Number(dash.estimate.yours || 0) : 0;
    const lastHalf = halves[halves.length - 1];
    const months = (list.monthly || []).slice().sort((a, b) => String(a.periodEnd).localeCompare(String(b.periodEnd))).slice(-6);
    const maxSales = Math.max(1, ...months.map((m) => Number((m.data || {}).sales || 0)));
    const lastM = months[months.length - 1];
    const prevM = months[months.length - 2];
    const change = lastM && prevM && Number(prevM.data.sales) > 0 ? Math.round(((Number(lastM.data.sales) - Number(prevM.data.sales)) / Number(prevM.data.sales)) * 100) : null;
    const monthName = (m) => { try { return new Date(`${m.periodEnd}T12:00:00`).toLocaleDateString(ar ? "ar-SA-u-ca-gregory" : "en-GB", { month: "short" }); } catch { return m.periodLabel; } };
    body = <>
      <div className="inv-hero" data-testid="investor-hero">
        <div className="k">{t.cap}</div><div className="big">{money(dash.me.capital)}</div>
        <div className="row">
          <div><span className="k">{t.shares}</span><b>{nf(dash.me.shares, 0)} / {nf(p.totalShares, 0)}</b></div>
          <div><span className="k">{t.ofCap}</span><b>{nf(dash.me.pctOfCapital)}%</b></div>
          <div><span className="k">{t.ofProfit}</span><b>{nf(dash.me.pctOfProfit, 3)}%</b></div>
        </div>
        {start && end && <><div className="inv-prog"><i style={{ width: `${pct}%` }} /></div><div className="k" style={{ marginTop: 6 }}>{t.term}: {dateTxt(p.startsOn)} ← {dateTxt(p.endsOn)}{termText ? ` · ${termText}` : ""}</div></>}
      </div>
      <div className="inv-grid">
        <div className="inv-kpi"><div className="k">{t.earned}</div><div className="v">{money(apprSum + estSum)}</div><div className="s">{nf(paidSum)} {t.paidW}{estSum ? ` · ${nf(estSum)} ${t.estW}` : ""}</div></div>
        <div className="inv-kpi"><div className="k">{lastHalf ? periodTxt(lastHalf, "half_year") : t.dist}</div><div className="v">{lastHalf ? money(lastHalf.yours) : "—"}</div><div className="s">{lastHalf ? (lastHalf.status === "paid" ? pill(C.greenBg, C.green, `${t.paid} ${dateTxt(lastHalf.paidOn)}`) : pill(C.blueBg, C.blue, t.appr)) : t.none}</div></div>
        <div className="inv-kpi"><div className="k">{t.current}</div><div className="v">{dash.estimate ? money(dash.estimate.yours) : "—"}</div><div className="s">{dash.estimate ? pill(C.amberBg, C.amber, t.est) : t.none}</div></div>
        <div className="inv-kpi"><div className="k">{t.lastMonth}{lastM ? ` · ${periodTxt(lastM, "monthly")}` : ""}</div><div className="v">{lastM ? money(lastM.data.sales) : "—"}</div><div className="s">{change != null ? t.vsPrev(nf(change, 0)) : ""}</div></div>
      </div>
      <div className="inv-two">
        <div className="inv-card"><h3>{t.chart}</h3>{months.length === 0 ? <div className="inv-note">{t.none}</div> : (
          <div className="inv-bars" data-testid="investor-chart">{months.map((m) => <div key={m.id} title={`${periodTxt(m, "monthly")}: ${money(m.data.sales)}`}><i style={{ height: `${(Number(m.data.sales || 0) / maxSales) * 100}%` }} /><span>{monthName(m)}</span></div>)}</div>)}</div>
        <div className="inv-card"><h3>{t.docs}</h3>{(list.docs || []).length === 0 ? <div className="inv-note">{t.none}</div> : (list.docs || []).slice(0, 3).map((d) => r(`${t.kinds[d.kind]} · ${periodTxt(d)}`, <span className="inv-note">{dateTxt(d.publishedAt)}</span>))}</div>
      </div>
      <div className="inv-note">{t.note}</div>
    </>;
  } else if (tab === "dist") {
    const halves = dash.halves || [];
    body = <>
      {halves.length === 0 && !dash.estimate && <div className="inv-card"><h3>{t.dist}</h3><div className="inv-note">{t.none}</div></div>}
      <div className="inv-halves" data-testid="investor-distributions">
        {halves.map((h) => <div className="inv-half" key={h.periodLabel}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><b>{periodTxt(h, "half_year")}</b>{h.status === "paid" ? pill(C.greenBg, C.green, `${t.paid} · ${dateTxt(h.paidOn)}`) : pill(C.blueBg, C.blue, t.appr)}</div>
          <div className="y">{money(h.yours)}</div>
          {r(t.cogs, money(h.cogs))}{r(t.gross, money(h.gross))}{r(t.costs, `− ${money(h.costs)}`)}{r(t.net, money(h.net), 1)}
          {r(`${t.invPart} ${nf(dash.program.investorProfitPct)}%`, money(h.investorsPart))}{r(`${t.perShare} (÷ ${nf(dash.program.totalShares, 0)})`, money(h.perShare))}{r(`${t.yours} (${nf(dash.me.shares, 0)})`, money(h.yours), 1)}
        </div>)}
        {dash.estimate && <div className="inv-half">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><b>{t.current}</b>{pill(C.amberBg, C.amber, t.est)}</div>
          <div className="y">{money(dash.estimate.yours)}</div>
          {r(`${t.net} (${t.fromMonths})`, money(dash.estimate.net))}{r(t.invPart, money(dash.estimate.investorsPart))}{r(t.perShare, money(dash.estimate.perShare))}{r(`${t.yours} (${nf(dash.me.shares, 0)})`, money(dash.estimate.yours), 1)}
        </div>}
      </div>
      <p className="inv-note" style={{ marginTop: 12 }}>{t.note}</p>
    </>;
  } else {
    const pubs = list[tab];
    if (!pubs) body = <div className="inv-note">{error ? error.message : t.loading}</div>;
    else if (tab === "sales") {
      body = <div className="inv-card"><h3>{t.sales}{pill(C.blueBg, C.blue, `🔒 ${t.noCust}`)}</h3>
        {pubs.length === 0 ? <div className="inv-note">{t.none}</div> : <Table phone={phone} rows={pubs} cols={{
          title: (x) => x.items.map((i) => `${partTxt(i)} ×${nf(i.qty, 0)}`).join(ar ? "، " : ", "), value: (x) => money(x.amount), meta: (x) => `${x.operation} · ${dateTxt(x.date)}`, tag: (x) => statusPill(x.status),
          full: [[(x) => x.operation, t.op], [(x) => dateTxt(x.date), t.date], [(x) => x.items.map((i) => `${partTxt(i)} ×${nf(i.qty, 0)}`).join(ar ? "، " : ", "), t.part], [(x) => money(x.amount), t.amount], [(x) => statusPill(x.status), t.col]] }} />}</div>;
    } else if (tab === "docs") {
      body = <div className="inv-card"><h3>{t.docs}</h3>{pubs.length === 0 ? <div className="inv-note">{t.none}</div> : pubs.map((p) => r(`${t.kinds[p.kind]} · ${periodTxt(p)}${p.paidOn ? ` · ${t.distPaid} ${dateTxt(p.paidOn)}` : ""}`, <span className="inv-note">{t.published} {dateTxt(p.publishedAt)}</span>))}</div>;
    } else if (pubs.length === 0) {
      body = <div className="inv-card"><h3>{t[tab]}</h3><div className="inv-note">{t.none}</div></div>;
    } else {
      const latest = pubs[0];
      const d = latest.data || {};
      const seg = pubs.length > 1 && <div className="inv-seg">{pubs.slice(0, 6).map((p, i) => <button type="button" key={p.id} className={i === 0 ? "on" : ""} onClick={() => setList((c) => ({ ...c, [tab]: [p, ...c[tab].filter((x) => x.id !== p.id)] }))}>{periodTxt(p)}</button>)}</div>;
      if (tab === "monthly") {
        body = <>{seg}<div className="inv-card"><h3>{periodTxt(latest)}</h3>{r(t.sales2, money(d.sales))}{r(t.cogs, `− ${money(d.cogs)}`)}{r(t.gross, money(d.gross), 1)}{r(t.rent, `− ${money(d.rent)}`)}{r(t.salaries, `− ${money(d.salaries)}`)}{r(t.operations, `− ${money(d.operations)}`)}{r(t.equipment, `− ${money(d.equipment)}`)}{Number(d.other) > 0 && r(t.other, `− ${money(d.other)}`)}{r(t.net, money(d.net), 1)}{d.note && <div className="inv-note" style={{ marginTop: 8 }}>{(ar && d.noteAr) || d.note}</div>}</div></>;
      } else if (tab === "stock") {
        const sum = (k) => (d.rows || []).reduce((s, x) => s + Number(x[k] || 0), 0);
        const ageTag = (x) => (x.ageDays >= 90 ? pill(C.amberBg, C.amber, `${nf(x.ageDays, 0)} ${t.days} · ${t.slow}`) : `${nf(x.ageDays, 0)} ${t.days}`);
        body = <>{seg}
          <div className="inv-grid"><div className="inv-kpi"><div className="k">{t.avail}</div><div className="v">{nf(sum("available"), 0)}</div></div><div className="inv-kpi"><div className="k">{t.res}</div><div className="v">{nf(sum("reserved"), 0)}</div></div><div className="inv-kpi"><div className="k">{t.ret}</div><div className="v">{nf(sum("returned"), 0)}</div></div><div className="inv-kpi"><div className="k">{t.dmg}</div><div className="v">{nf(sum("damaged"), 0)}</div></div></div>
          <div className="inv-card"><h3>{t.stock} · {periodTxt(latest)}<span>{money(d.total)}</span></h3>
            <Table phone={phone} rows={d.rows || []} cols={{ title: partTxt, value: (x) => money(x.value), meta: (x) => `${t.avail} ${nf(x.available, 0)} · ${t.sold} ${nf(x.sold, 0)}`, tag: ageTag,
              full: [[partTxt, t.part], [(x) => nf(x.available, 0), t.avail], [(x) => nf(x.reserved, 0), t.res], [(x) => nf(x.sold, 0), t.sold], [(x) => nf(x.returned, 0), t.ret], [(x) => nf(x.damaged, 0), t.dmg], [(x) => money(x.value), t.val], [ageTag, t.age]] }} />
            {d.note && <div className="inv-note" style={{ marginTop: 8 }}>{(ar && d.noteAr) || d.note}</div>}</div></>;
      } else {
        body = <>{seg}<div className="inv-card"><h3>{t.purchases} · {periodTxt(latest)}<span>{money(d.total)}</span></h3>
          <Table phone={phone} rows={d.rows || []} cols={{ title: partTxt, value: (x) => money(Number(x.invoice) + Number(x.freight)), meta: (x) => `${dateTxt(x.date)} · ${t.qty} ${nf(x.qty, 0)}`, tag: (x) => `${money(x.landedEach)} ${t.landed}`,
            full: [[(x) => dateTxt(x.date), t.date], [partTxt, t.part], [(x) => nf(x.qty, 0), t.qty], [(x) => money(x.invoice), t.invoice], [(x) => money(x.freight), t.freight], [(x) => money(x.landedEach), t.landed]] }} />
          {d.note && <div className="inv-note" style={{ marginTop: 8 }}>{(ar && d.noteAr) || d.note}</div>}</div></>;
      }
    }
  }

  const moreOn = !BOTTOM.includes(tab);
  return (
    <div className={`inv-app m-${screen}`} dir={ar ? "rtl" : "ltr"} lang={lang} data-testid="investor-app" data-screen={screen} style={font}>
      <style>{CSS}</style>
      {!phone && <nav className="inv-side" aria-label={t.sum}>
        <div className="inv-logo">LEAP</div>
        {ORDER.map((k) => <button key={k} type="button" className={`inv-nav${tab === k ? " on" : ""}`} aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}><Icon k={k} size={screen === "tablet" ? 20 : 18} /><span>{t[k]}</span></button>)}
      </nav>}
      <div className="inv-main">
        <header className="inv-head">
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 900, fontSize: phone ? 16 : 18 }}>{t.hello}{dash && (!ar || /[\u0600-\u06FF]/.test(dash.name)) ? ` ${dash.name.split(" ")[0]}` : ""}</div>{dash && <div className="inv-note" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{proj}{phone || ar ? "" : ` · ${dash.supplierName}`}</div>}</div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            {pill(C.blueBg, C.blue, `🔒 ${t.ro}`)}
            {!phone && dash && dash.lastUpdate && <span className="inv-note">{t.upd} {dateTxt(dash.lastUpdate)}</span>}
            <button type="button" className="inv-ib" onClick={switchLang}>{t.lang}</button>
            {!phone && <button type="button" className="inv-ib" onClick={onLogout}>{t.logout}</button>}
          </div>
        </header>
        <div className="inv-body">{body}</div>
      </div>
      {phone && <nav className="inv-bottom" aria-label={t.sum}>
        {BOTTOM.map((k) => <button key={k} type="button" className={tab === k ? "on" : ""} aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}><Icon k={k} size={22} /><span>{t[k]}</span></button>)}
        <button type="button" className={moreOn ? "on" : ""} data-testid="investor-more" onClick={() => setSheet(true)}><Icon k="more" size={22} /><span>{t.more}</span></button>
      </nav>}
      {phone && sheet && <div className="inv-sheet" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
        <div className="pan"><div className="grab" />
          {["stock", "purchases", "docs"].map((k) => <button key={k} type="button" className={`inv-nav${tab === k ? " on" : ""}`} onClick={() => go(k)}><Icon k={k} /><span>{t[k]}</span></button>)}
          <button type="button" className="inv-nav" style={{ color: C.red }} onClick={onLogout}><span>{t.logout}</span></button>
        </div>
      </div>}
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
          <p style={{ color: C.muted, fontSize: 14, margin: "0 0 14px", lineHeight: 1.6 }}>{ar ? `تمت دعوتك لمتابعة «${info.projectNameAr || info.projectName}» (${info.shares} حصة). اختر كلمة مرور لحسابك (${info.email}).` : `${info.supplierName} invites you to follow “${info.projectName}” (${info.shares} shares). Choose a password for your account (${info.email}).`}</p>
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
