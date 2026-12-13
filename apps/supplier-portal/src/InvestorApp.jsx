import React, { useEffect, useState } from "react";
import { API_BASE_URL, getStoredToken, saveToken } from "./auth";
// patch-investor-premium: the font is part of the portal's own files (no outside font service), so it also loads where Google is blocked.
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";

// patch-investors (migration 198): what an investor sees after signing in to the supplier portal. Read only, Arabic first (English switch).
// Only the warehouse's published numbers and its sales through LEAP: never customers' details, never other investors.
// patch-investor-screens: one view for computer, tablet and phone.
// patch-investor-arabic: in Arabic everything is Arabic: dates, period names (worked out from the period's last day), part names (Arabic name
// typed by the warehouse or the product's), the project's Arabic name, Arabic digits.
//   computer (1024+): side menu with words, four numbers in a row, tables, the chart beside the notices;
//   tablet (640–1023): a slim icon menu, two numbers per row, tables;
//   phone (under 640): a bottom bar (Summary, Distributions, Sales, Reports, More); "More" opens Inventory, Purchases, Notices, Sign out;
//   tables become cards. The summary starts with a banner (capital, shares, %, how far into the term) and a monthly sales chart.
// patch-investor-sales-profit: reports show sales, the estimated profit (sales × the %), the costs and the actual profit (no product costs);
//   Inventory is live from the warehouse's products; no Purchases section.
// patch-investor-premium: dark luxury look: near-black, soft gold glow, glass cards, gold numbers, a ring for the days left in the term,
//   a smooth line chart of monthly sales and a floating bottom bar on the phone. The invitation page matches.
// InvestorAccept: the page the invitation email opens (?investor=...): choose a password, then the investor is signed in.
const C = { bg: "#0B0D11", panel: "#0E1116", ink: "#F1ECE2", muted: "#8D8A84", line: "rgba(255,255,255,.07)", soft: "rgba(255,255,255,.06)", gold: "#EBCB8B", gold2: "#C69A4C", goldBg: "rgba(235,203,139,.10)", goldLine: "rgba(235,203,139,.25)",
  green: "#7FD3A2", greenBg: "rgba(110,200,150,.12)", amber: "#EBCB8B", amberBg: "rgba(235,203,139,.12)", red: "#F0978D", redBg: "rgba(240,120,110,.12)", blue: "#A9C1EC", blueBg: "rgba(140,170,230,.12)" };
const font = { fontFamily: "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, system-ui, sans-serif" };

const W = {
  ar: { sum: "الملخص", dist: "التوزيعات", sales: "المبيعات", monthly: "التقارير", stock: "المخزون", purchases: "المشتريات", estimated: (p) => `الربح التقديري (${p}٪ من المبيعات)`, actual: "الربح الفعلي", liveStock: "المخزون الآن", liveNote: "مباشر من منتجات المستودع · يتحدّث تلقائياً", pieces: "عدد القطع", kindsN: "الأصناف", valueAt: "القيمة بسعر البيع", waitingShip: "بانتظار الشحن", outStock: "نفد", valueNote: "القيمة = الكمية × سعر البيع في المستودع. لا تظهر التكاليف.", monthsOf: "من التقارير الشهرية:", docs: "الإشعارات", more: "المزيد",
    hello: "مرحباً", ro: "للاطلاع فقط", upd: "آخر تحديث", cap: "رأس مالك", shares: "الحصص", ofCap: "من رأس المال", ofProfit: "من صافي الربح", term: "المدة", daysLeft: (n) => `متبقٍ ${n} يوماً`, ended: "انتهت المدة", notStarted: "لم تبدأ بعد", leftLbl: "يوماً متبقية", acct: "حساب المستثمر", lastN: (n) => `آخر ${n} أشهر`,
    earned: "أرباحك حتى الآن", paidW: "مصروف", estW: "تقديري", current: "الفترة الحالية", est: "تقديري · غير معتمد", appr: "معتمد", paid: "مصروف", yours: "نصيبك", lastMonth: "مبيعات آخر شهر", vsPrev: (p) => `${p > 0 ? "+" : ""}${p}% عن الشهر السابق`,
    chart: "المبيعات الشهرية", none: "لم يُنشر شيء بعد.", off: "لا يوجد وصول للمستثمرين حالياً.", pausedH: "وصولك متوقف مؤقتاً", pausedD: "أوقف المستودع وصولك مؤقتاً. حصصك محفوظة. للاستفسار تواصل مع المستودع.", stoppedH: "انتهى وصولك", stoppedD: "لم يعد لديك وصول لهذا المشروع. للاستفسار تواصل مع المستودع أو LEAP.", offd: "تم إيقاف الوصول لهذا الحساب أو للمستودع. تواصل مع المستودع أو LEAP.",
    part: "القطعة", qty: "الكمية", date: "التاريخ", op: "العملية", amount: "المبلغ لليب", col: "التحصيل", collected: "محصّل", waiting: "بانتظار التحصيل", cancelled: "ملغى", noCust: "لا تظهر بيانات العملاء",
    avail: "متاح", res: "محجوز", sold: "مباع", ret: "مرتجع", dmg: "تالف", val: "القيمة", age: "العمر", days: "يوماً", slow: "راكد", invoice: "الفاتورة", freight: "الشحن والتخليص", landed: "للقطعة", total: "الإجمالي",
    sales2: "المبيعات", cogs: "تكلفة القطع المباعة", gross: "مجمل الربح", rent: "الإيجار", salaries: "الرواتب (إجمالي)", operations: "التشغيل", equipment: "استهلاك التجهيزات", other: "مصاريف أخرى", net: "صافي النتيجة",
    costs: "مصروفات المستودع", invPart: "نصيب المستثمرين", perShare: "نصيب الحصة", fromMonths: "من التقارير الشهرية المنشورة", logout: "تسجيل الخروج", lang: "English",
    note: "الربح ورأس المال غير مضمونين. الأرقام التقديرية قد تتغير عند الإقفال. لا تشمل التوزيعات رد رأس المال.", published: "نُشر", kinds: { monthly: "تقرير شهري", stock: "جرد", purchases: "مشتريات", half_year: "إقفال نصف سنوي" }, distPaid: "صُرف التوزيع", loading: "جارٍ التحميل…", sar: "ريال" },
  en: { sum: "Summary", dist: "Distributions", sales: "Sales", monthly: "Reports", stock: "Inventory", purchases: "Purchases", estimated: (p) => `Estimated profit (${p}% of sales)`, actual: "Actual profit", liveStock: "Stock now", liveNote: "Live from the warehouse's products · updates by itself", pieces: "Pieces", kindsN: "Items", valueAt: "Value at selling price", waitingShip: "Waiting to ship", outStock: "out of stock", valueNote: "Value = quantity × the warehouse's selling price. No costs are shown.", monthsOf: "From the monthly reports:", docs: "Notices", more: "More",
    hello: "Hello", ro: "Read only", upd: "Updated", cap: "Your capital", shares: "Shares", ofCap: "of the capital", ofProfit: "of the net profit", term: "Term", daysLeft: (n) => `${n} days left`, ended: "Term ended", notStarted: "Not started yet", leftLbl: "days left", acct: "Investor account", lastN: (n) => `Last ${n} months`,
    earned: "Your profit so far", paidW: "paid", estW: "estimated", current: "Current period", est: "Estimated · not approved", appr: "Approved", paid: "Paid", yours: "Yours", lastMonth: "Last month's sales", vsPrev: (p) => `${p > 0 ? "+" : ""}${p}% vs the month before`,
    chart: "Monthly sales", none: "Nothing published yet.", off: "No investor access right now.", pausedH: "Your access is paused", pausedD: "The warehouse has paused your access for now. Your shares are kept. Ask the warehouse if you have questions.", stoppedH: "Your access has ended", stoppedD: "You no longer have access to this project. Ask the warehouse or LEAP if you have questions.", offd: "Access is off for this account or this warehouse. Ask the warehouse or LEAP.",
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

const ORDER = ["sum", "dist", "sales", "monthly", "stock", "docs"];      // patch-investor-sales-profit: no Purchases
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
.inv-app{display:flex;height:100vh;height:100dvh;overflow:hidden;color:${C.ink};color-scheme:dark;background:radial-gradient(70% 45% at 85% -5%,rgba(235,203,139,.07),rgba(11,13,17,0) 70%),${C.bg};-webkit-font-smoothing:antialiased}
.inv-side{background:${C.panel};color:#A7A39B;display:flex;flex-direction:column;flex:none;overflow-y:auto;border-inline-end:1px solid rgba(255,255,255,.06)}
.inv-brand{display:flex;align-items:center;gap:10px}
.inv-mark{width:34px;height:34px;flex:none;border-radius:10px;display:grid;place-items:center;font-weight:700;font-size:14px;background:linear-gradient(135deg,#F3D9A0,${C.gold2});color:${C.bg};box-shadow:0 6px 18px rgba(235,203,139,.18)}
.inv-logo{color:${C.gold};font-weight:700;letter-spacing:.16em;font-size:15px;line-height:1.2}
.inv-logo small{display:block;font-size:10.5px;color:#6E6B66;letter-spacing:0;font-weight:400}
.inv-nav{display:flex;align-items:center;gap:10px;border:0;background:none;color:inherit;border-radius:12px;cursor:pointer;font-weight:600;text-align:start;width:100%;font-family:inherit;transition:background .15s,color .15s}
.inv-nav svg{flex:none;opacity:.85}
.inv-nav:hover{color:${C.ink};background:rgba(255,255,255,.03)}
.inv-nav.on{background:rgba(230,190,110,.10);color:${C.gold}}
.inv-foot{margin-top:auto;border-top:1px solid rgba(255,255,255,.06);font-size:11.5px;color:#6E6B66}
.inv-main{flex:1;overflow:auto;display:flex;flex-direction:column;min-width:0}
.inv-head{display:flex;align-items:center;gap:12px;position:sticky;top:0;z-index:3;background:rgba(11,13,17,.78);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid ${C.line}}
.inv-hi{font-size:12.5px;color:${C.muted}}
.inv-title{font-weight:700;color:${C.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.inv-pill{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:3px 10px;font-size:11.5px;font-weight:600;white-space:nowrap}
.inv-chip{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:600;border:1px solid ${C.goldLine};color:${C.gold};background:rgba(235,203,139,.06);white-space:nowrap}
.inv-ib{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:${C.ink};border-radius:999px;padding:5px 13px;font-weight:600;cursor:pointer;white-space:nowrap;font-family:inherit;font-size:12.5px;min-height:34px;transition:border-color .15s}
.inv-ib:hover{border-color:${C.goldLine}}
.inv-gold{background:linear-gradient(180deg,#FFF3D6,#D9B26A);-webkit-background-clip:text;background-clip:text;color:transparent}
.inv-hero{position:relative;overflow:hidden;border-radius:24px;padding:24px 26px;margin-bottom:16px;color:#F6EEDC;border:1px solid rgba(235,203,139,.22);background:radial-gradient(90% 120% at 90% 0%,rgba(235,203,139,.20),rgba(11,13,17,0) 60%),linear-gradient(180deg,#15181F,#0F1217)}
.inv-hero::before{content:"";position:absolute;inset:0 0 auto 0;height:1px;background:linear-gradient(90deg,rgba(235,203,139,0),rgba(235,203,139,.55),rgba(235,203,139,0))}
.inv-hero .k{color:#9C978D;font-size:12.5px}
.inv-hero .big{font-size:42px;font-weight:700;line-height:1.15;margin-top:2px}
.inv-hero .big small{font-size:18px;font-weight:600;color:#9C978D;margin-inline-start:6px;-webkit-text-fill-color:#9C978D}
.inv-hero .row{display:flex;flex-wrap:wrap;gap:30px;margin-top:16px}
.inv-hero .row b{display:block;font-size:19px;font-weight:700}
.inv-hero .dates{margin-top:12px;color:#9C978D;font-size:12px}
.inv-hero .txt{padding-inline-end:150px}
.inv-ring{position:absolute;inset-inline-end:28px;top:22px;width:118px;height:118px}
.inv-ring svg{width:100%;height:100%;display:block}
.inv-ring .c{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font-size:11px;color:#9C978D;line-height:1.3;padding:0 12px}
.inv-ring .c b{display:block;font-size:20px;color:#F6EEDC}
.inv-grid{display:grid;gap:14px;margin-bottom:16px}
.inv-kpi,.inv-card,.inv-half{background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.02));border:1px solid ${C.line};box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.inv-kpi{border-radius:20px;padding:16px 18px}
.inv-kpi .k{color:${C.muted};font-size:12px}.inv-kpi .v{font-size:22px;font-weight:700;margin-top:2px}.inv-kpi .s{color:${C.muted};font-size:11.5px;margin-top:4px}
.inv-card{border-radius:20px;padding:18px 20px;margin-bottom:16px}
.inv-card h3{margin:0 0 12px;font-size:14.5px;font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.inv-card h3 .sub{font-size:12px;font-weight:400;color:${C.muted}}
.inv-r{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid ${C.line};font-size:13.5px}
.inv-r.t{font-weight:700;border-bottom:0;color:${C.gold}}
.inv-halves{display:grid;gap:14px}
.inv-half{border-radius:20px;padding:16px 18px}
.inv-half .y{font-size:26px;font-weight:700;margin:6px 0 8px}
.inv-app table{border-collapse:collapse;width:100%}
.inv-app th,.inv-app td{padding:10px 8px;border-bottom:1px solid ${C.line};text-align:start;font-size:13px}
.inv-app th{color:${C.muted};font-size:11.5px;font-weight:600;white-space:nowrap}
.inv-app tbody tr:hover td{background:rgba(255,255,255,.02)}
.inv-list .it{border:1px solid ${C.line};border-radius:16px;padding:12px 13px;margin-bottom:8px;background:rgba(255,255,255,.03)}
.inv-list .t1{display:flex;justify-content:space-between;gap:8px;font-weight:600;font-size:13.5px}
.inv-list .t2{display:flex;justify-content:space-between;gap:8px;color:${C.muted};font-size:12.5px;margin-top:4px;align-items:center}
.inv-chart{height:150px;position:relative}
.inv-chart svg{width:100%;height:100%;overflow:visible;display:block}
.inv-months{display:flex;justify-content:space-between;font-size:11px;color:${C.muted};margin-top:8px}
.inv-nt{display:flex;gap:10px;padding:9px 0;border-bottom:1px solid ${C.line};font-size:13px;align-items:flex-start}
.inv-nt:last-child{border-bottom:0}
.inv-nt i{width:8px;height:8px;border-radius:50%;background:${C.gold};box-shadow:0 0 10px rgba(235,203,139,.6);margin-top:7px;flex:none}
.inv-nt small{display:block;color:${C.muted};font-size:11.5px}
.inv-note{color:${C.muted};font-size:12px;line-height:1.6}
.inv-seg{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.inv-seg button{border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:${C.ink};border-radius:999px;padding:6px 13px;font-weight:600;font-size:12.5px;cursor:pointer;font-family:inherit}
.inv-seg button.on{background:linear-gradient(135deg,#F3D9A0,${C.gold2});border-color:transparent;color:${C.bg}}
.inv-bottom{position:fixed;inset:auto 12px calc(12px + env(safe-area-inset-bottom)) 12px;border-radius:22px;background:rgba(20,23,30,.85);border:1px solid rgba(255,255,255,.08);box-shadow:0 12px 30px rgba(0,0,0,.4);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:7px 6px;display:flex;justify-content:space-around;z-index:5}
.inv-bottom button{border:0;background:none;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10.5px;font-weight:600;color:${C.muted};cursor:pointer;min-width:56px;padding:5px 2px;border-radius:14px;font-family:inherit}
.inv-bottom button.on{color:${C.gold};background:rgba(235,203,139,.12)}
.inv-sheet{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:6;backdrop-filter:blur(2px)}
.inv-sheet .pan{position:absolute;inset:auto 0 0 0;background:#14171D;border-top:1px solid ${C.goldLine};border-radius:24px 24px 0 0;padding:10px 14px calc(24px + env(safe-area-inset-bottom));color:${C.ink}}
.inv-sheet .grab{width:40px;height:4px;border-radius:4px;background:rgba(255,255,255,.18);margin:0 auto 10px}
.inv-sheet .inv-nav{padding:14px 10px;font-size:15px;border-bottom:1px solid ${C.line};border-radius:0}
.inv-sheet .inv-nav.on{background:rgba(235,203,139,.08);color:${C.gold}}
.m-computer .inv-side{width:232px;padding:22px 14px;gap:4px}
.m-computer .inv-brand{padding:2px 10px 22px}
.m-computer .inv-nav{padding:10px 12px;font-size:14px}
.m-computer .inv-foot{padding:12px 12px 2px}
.m-computer .inv-head{padding:16px 30px}
.m-computer .inv-title{font-size:22px}
.m-computer .inv-body{padding:20px 30px 30px;max-width:1240px;width:100%}
.m-computer .inv-grid{grid-template-columns:repeat(4,1fr)}
.m-computer .inv-halves{grid-template-columns:1fr 1fr}
.m-computer .inv-two{display:grid;grid-template-columns:1.35fr 1fr;gap:14px}
.m-tablet .inv-side{width:80px;padding:16px 8px;align-items:center;gap:4px}
.m-tablet .inv-brand{padding:0 0 16px}
.m-tablet .inv-logo,.m-tablet .inv-foot{display:none}
.m-tablet .inv-nav{flex-direction:column;gap:4px;padding:9px 4px;font-size:10.5px;text-align:center;justify-content:center;line-height:1.2}
.m-tablet .inv-head{padding:14px 20px}
.m-tablet .inv-title{font-size:19px}
.m-tablet .inv-body{padding:18px 20px 24px}
.m-tablet .inv-grid{grid-template-columns:repeat(2,1fr)}
.m-tablet .inv-halves{grid-template-columns:1fr 1fr}
.m-phone .inv-head{padding:14px 16px 10px}
.m-phone .inv-title{font-size:18px}
.m-phone .inv-body{padding:12px 14px 110px}
.m-phone .inv-hero{border-radius:20px;padding:18px}
.m-phone .inv-hero .txt{padding-inline-end:96px}
.m-phone .inv-hero .big{font-size:30px}
.m-phone .inv-hero .row{gap:18px;margin-top:20px}
.m-phone .inv-hero .row b{font-size:16px}
.m-phone .inv-ring{width:84px;height:84px;top:16px;inset-inline-end:16px}
.m-phone .inv-ring .c{font-size:9.5px;padding:0 8px}
.m-phone .inv-ring .c b{font-size:15px}
.m-phone .inv-grid{grid-template-columns:1fr 1fr;gap:10px}
.m-phone .inv-kpi{padding:12px 13px;border-radius:18px}
.m-phone .inv-kpi .v{font-size:17px}
.m-phone .inv-card{padding:16px;border-radius:18px}
.m-phone .inv-halves{grid-template-columns:1fr}
`;

const RING = 2 * Math.PI * 52;

// The monthly sales as a smooth gold line with a soft fill; the newest month glows. In Arabic the newest month is on the left end (read right to left).
function SalesLine({ values, labels, rtl }) {
  const w = 600; const h = 140; const pad = 10;
  const hi = Math.max(...values); const lo = Math.min(...values);
  const span = hi - lo || Math.max(1, hi) * 0.2;
  const top = hi + span * 0.15; const bottom = Math.max(0, lo - span * 0.35);
  const n = values.length;
  const pts = values.map((v, i) => { const f = n === 1 ? 0.5 : i / (n - 1); return [(rtl ? 1 - f : f) * w, pad + (1 - (v - bottom) / (top - bottom || 1)) * (h - pad * 2)]; });
  let line = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < n; i += 1) { const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i]; const mx = (x0 + x1) / 2; line += ` C${mx.toFixed(1)} ${y0.toFixed(1)} ${mx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`; }
  const area = n > 1 ? `${line} L${pts[n - 1][0].toFixed(1)} ${h} L${pts[0][0].toFixed(1)} ${h} Z` : "";
  const last = pts[n - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={labels.join(" · ")}>
      <defs><linearGradient id="inv-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.gold} stopOpacity=".35" /><stop offset="1" stopColor={C.gold} stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="#fff" strokeOpacity=".07" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />)}
      {area && <path d={area} fill="url(#inv-area)" />}
      {n > 1 && <path d={line} fill="none" stroke={C.gold} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="10" fill="transparent"><title>{labels[i]}</title></circle>)}
      <ellipse cx={last[0]} cy={last[1]} rx="12" ry="12" fill={C.gold} opacity=".18" />
      <ellipse cx={last[0]} cy={last[1]} rx="5" ry="5" fill={C.gold} />
    </svg>
  );
}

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
  // patch-investor-manage: an open page checks every minute, so a pause or a stop shows without signing in again
  useEffect(() => { const id = setInterval(() => { if (document.hidden) return; get("/me").then(setDash).catch((e) => { if (e.status === 401) onLogout(); else if (e.status === 403) setError(e); }); }, 60000); return () => clearInterval(id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab === "sum") { load("monthly", "/me/publications?kind=monthly"); load("docs", "/me/publications"); }
    else if (tab === "sales") load("sales", "/me/sales");
    else if (tab === "monthly") load(tab, `/me/publications?kind=${tab}`);
    else if (tab === "stock") get("/me/stock").then((d) => setList((c) => ({ ...c, stock: d }))).catch((e) => { if (e.status === 401) onLogout(); else setError(e); });      // patch-investor-sales-profit: fresh each time
    else if (tab === "docs") load("docs", "/me/publications");
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (k) => { setTab(k); setSheet(false); try { document.querySelector(".inv-main").scrollTop = 0; } catch { /* fine */ } };
  const switchLang = () => { const l = ar ? "en" : "ar"; setLang(l); try { localStorage.setItem("leap_investor_lang", l); } catch { /* not kept */ } };
  const cur = dash ? dash.program.currency : "";
  const proj = dash ? (ar && dash.program.projectNameAr ? dash.program.projectNameAr : dash.program.projectName) : "";
  const curTxt = cur === "SAR" ? t.sar : cur;
  const money = (x) => `${nf(x)} ${curTxt}`;
  const pill = (bg, fg, text) => <span className="inv-pill" style={{ background: bg, color: fg }}>{text}</span>;
  const r = (a, b, bold) => <div key={a} className={`inv-r${bold ? " t" : ""}`}><span>{a}</span><span>{b}</span></div>;
  const statusPill = (s) => pill(s === "collected" ? C.greenBg : s === "cancelled" ? C.soft : C.amberBg, s === "collected" ? C.green : s === "cancelled" ? C.muted : C.amber, t[s]);

  let body;
  // patch-investor-manage: paused or ended access has its own message
  if (error && error.status === 403) {
    const k = error.code === "investor_paused" ? ["⏸", t.pausedH, t.pausedD] : error.code === "investor_stopped" ? ["⏹", t.stoppedH, t.stoppedD] : ["🔒", t.off, t.offd];
    body = <div className="inv-card" data-testid="investor-access-off" style={{ textAlign: "center", maxWidth: 520, margin: "40px auto", padding: "28px 24px" }}><div style={{ fontSize: 30, marginBottom: 6 }}>{k[0]}</div><h3 style={{ justifyContent: "center", color: C.gold, fontSize: 18 }}>{k[1]}</h3><div className="inv-note" style={{ fontSize: 13.5 }}>{k[2]}</div><button type="button" className="inv-ib" style={{ marginTop: 16 }} onClick={onLogout}>{t.logout}</button></div>;
  }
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
    const lastM = months[months.length - 1];
    const prevM = months[months.length - 2];
    const change = lastM && prevM && Number(prevM.data.sales) > 0 ? Math.round(((Number(lastM.data.sales) - Number(prevM.data.sales)) / Number(prevM.data.sales)) * 100) : null;
    const monthName = (m) => { try { return new Date(`${m.periodEnd}T12:00:00`).toLocaleDateString(ar ? "ar-SA-u-ca-gregory" : "en-GB", { month: ar ? "long" : "short" }); } catch { return m.periodLabel; } };
    body = <>
      <div className="inv-hero" data-testid="investor-hero">
        {start && end && <div className="inv-ring" aria-label={termText}>
          <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="rgba(235,203,139,.15)" strokeWidth="7" />{pct > 0 && <circle cx="60" cy="60" r="52" fill="none" stroke="url(#inv-ring-gold)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(RING * pct) / 100} ${RING}`} transform="rotate(-90 60 60)" />}<defs><linearGradient id="inv-ring-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F3D9A0" /><stop offset="1" stopColor={C.gold2} /></linearGradient></defs></svg>
          <div className="c"><div>{now >= start && left > 0 ? <><b>{nf(left, 0)}</b>{t.leftLbl}</> : termText}</div></div>
        </div>}
        <div className="txt"><div className="k">{t.cap}</div><div className="big inv-gold">{nf(dash.me.capital)}<small>{curTxt}</small></div></div>
        <div className="row">
          <div><span className="k">{t.shares}</span><b>{nf(dash.me.shares, 0)} / {nf(p.totalShares, 0)}</b></div>
          <div><span className="k">{t.ofCap}</span><b>{nf(dash.me.pctOfCapital)}%</b></div>
          <div><span className="k">{t.ofProfit}</span><b>{nf(dash.me.pctOfProfit, 3)}%</b></div>
        </div>
        {start && end && <div className="dates">{t.term}: {dateTxt(p.startsOn)} {ar ? "←" : "→"} {dateTxt(p.endsOn)}</div>}
      </div>
      <div className="inv-grid">
        <div className="inv-kpi"><div className="k">{t.earned}</div><div className="v inv-gold">{money(apprSum + estSum)}</div><div className="s">{nf(paidSum)} {t.paidW}{estSum ? ` · ${nf(estSum)} ${t.estW}` : ""}</div></div>
        <div className="inv-kpi"><div className="k">{lastHalf ? periodTxt(lastHalf, "half_year") : t.dist}</div><div className="v inv-gold">{lastHalf ? money(lastHalf.yours) : "—"}</div><div className="s">{lastHalf ? (lastHalf.status === "paid" ? pill(C.greenBg, C.green, `${t.paid} ${dateTxt(lastHalf.paidOn)}`) : pill(C.blueBg, C.blue, t.appr)) : t.none}</div></div>
        <div className="inv-kpi"><div className="k">{t.current}</div><div className="v inv-gold">{dash.estimate ? money(dash.estimate.yours) : "—"}</div><div className="s">{dash.estimate ? pill(C.amberBg, C.amber, t.est) : t.none}</div></div>
        <div className="inv-kpi"><div className="k">{t.lastMonth}{lastM ? ` · ${periodTxt(lastM, "monthly")}` : ""}</div><div className="v inv-gold">{lastM ? money(lastM.data.sales) : "—"}</div><div className="s">{change != null ? t.vsPrev(nf(change, 0)) : ""}</div></div>
      </div>
      <div className="inv-two">
        <div className="inv-card"><h3>{t.chart}{months.length > 1 && <span className="sub">{t.lastN(nf(months.length, 0))}</span>}</h3>{months.length === 0 ? <div className="inv-note">{t.none}</div> : (
          <div data-testid="investor-chart"><div className="inv-chart"><SalesLine values={months.map((m) => Number((m.data || {}).sales || 0))} labels={months.map((m) => `${periodTxt(m, "monthly")}: ${money(m.data.sales)}`)} rtl={ar} /></div>
            <div className="inv-months">{months.map((m) => <span key={m.id}>{monthName(m)}</span>)}</div></div>)}</div>
        <div className="inv-card"><h3>{t.docs}</h3>{(list.docs || []).length === 0 ? <div className="inv-note">{t.none}</div> : (list.docs || []).slice(0, 3).map((d) => <div className="inv-nt" key={d.id}><i /><div>{t.kinds[d.kind]} · {periodTxt(d)}<small>{dateTxt(d.publishedAt)}</small></div></div>)}</div>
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
          {h.estimated != null ? <>{r(t.sales2, money(h.sales))}{r(t.estimated(nf(dash.program.profitOnSalesPct || 30)), money(h.estimated))}</> : <>{r(t.cogs, money(h.cogs))}{r(t.gross, money(h.gross))}</>}{r(t.costs, `− ${money(h.costs)}`)}{r(h.estimated != null ? t.actual : t.net, money(h.net), 1)}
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
    else if (tab === "stock") {      // patch-investor-sales-profit: live from the products
      const st = pubs;
      const name = (x) => (ar && x.nameAr) || x.name;
      const qty = (x) => <>{nf(x.available, 0)}{x.available <= 0 && <> {pill(C.redBg, C.red, t.outStock)}</>}</>;
      body = <div data-testid="investor-stock">
        <div className="inv-grid"><div className="inv-kpi"><div className="k">{t.pieces}</div><div className="v inv-gold">{nf(st.pieces, 0)}</div></div><div className="inv-kpi"><div className="k">{t.kindsN}</div><div className="v inv-gold">{nf(st.kinds, 0)}</div></div><div className="inv-kpi"><div className="k">{t.valueAt}</div><div className="v inv-gold">{money(st.value)}</div></div><div className="inv-kpi"><div className="k">{t.outStock}</div><div className="v inv-gold">{nf(st.outOfStock, 0)}</div></div></div>
        <div className="inv-card"><h3>{t.liveStock}<span className="sub">{t.liveNote}</span></h3>
          {st.items.length === 0 ? <div className="inv-note">{t.none}</div> : <Table phone={phone} rows={st.items} cols={{ title: name, value: (x) => `${nf(x.value)} ${x.currency === "SAR" ? t.sar : x.currency}`, meta: (x) => <>{t.avail} {qty(x)} · {t.waitingShip} {nf(x.waiting, 0)}</>, tag: null,
            full: [[name, t.part], [qty, t.avail], [(x) => nf(x.waiting, 0), t.waitingShip], [(x) => `${nf(x.value)} ${x.currency === "SAR" ? t.sar : x.currency}`, t.val]] }} />}
          <div className="inv-note" style={{ marginTop: 8 }}>{t.valueNote}</div></div></div>;
    } else if (tab === "sales") {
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
        body = <>{seg}<div className="inv-card"><h3>{periodTxt(latest)}</h3>{r(t.sales2, money(d.sales))}{d.estimated != null ? r(t.estimated(nf(d.profitPct || 30)), money(d.estimated)) : <>{r(t.cogs, `− ${money(d.cogs)}`)}{r(t.gross, money(d.gross), 1)}</>}{r(t.rent, `− ${money(d.rent)}`)}{r(t.salaries, `− ${money(d.salaries)}`)}{r(t.operations, `− ${money(d.operations)}`)}{r(t.equipment, `− ${money(d.equipment)}`)}{Number(d.other) > 0 && r(t.other, `− ${money(d.other)}`)}{r(d.estimated != null ? t.actual : t.net, money(d.net), 1)}{d.estimated != null && <>{r(`${t.invPart} ${nf(d.investorProfitPct || dash.program.investorProfitPct)}%`, money(d.investorsPart))}{r(`${t.yours} (${nf(dash.me.shares, 0)} / ${nf(dash.program.totalShares, 0)})`, money(Number(d.perShare || 0) * Number(dash.me.shares)), 1)}</>}{d.note && <div className="inv-note" style={{ marginTop: 8 }}>{(ar && d.noteAr) || d.note}</div>}</div></>;
      }
    }
  }

  const moreOn = !BOTTOM.includes(tab);
  return (
    <div className={`inv-app m-${screen}`} dir={ar ? "rtl" : "ltr"} lang={lang} data-testid="investor-app" data-screen={screen} style={font}>
      <style>{CSS}</style>
      {!phone && <nav className="inv-side" aria-label={t.sum}>
        <div className="inv-brand"><div className="inv-mark">L</div><div className="inv-logo">LEAP<small>{t.acct}</small></div></div>
        {ORDER.map((k) => <button key={k} type="button" className={`inv-nav${tab === k ? " on" : ""}`} aria-current={tab === k ? "page" : undefined} onClick={() => go(k)}><Icon k={k} size={screen === "tablet" ? 20 : 18} /><span>{t[k]}</span></button>)}
        <div className="inv-foot">🔒 {t.ro}</div>
      </nav>}
      <div className="inv-main">
        <header className="inv-head">
          <div style={{ flex: 1, minWidth: 0 }}><div className="inv-hi">{t.hello}{dash && (!ar || /[\u0600-\u06FF]/.test(dash.name)) ? ` ${dash.name.split(" ")[0]}` : ""}</div>{dash && <div className="inv-title">{proj}{phone || ar || !dash.supplierName ? "" : <span className="inv-hi"> · {dash.supplierName}</span>}</div>}</div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
            {/* patch-investor-no-readonly: no "Read only" badge at the top */}
            {screen === "computer" && dash && dash.lastUpdate && <span className="inv-chip">{t.upd} {dateTxt(dash.lastUpdate)}</span>}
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
          {["stock", "docs"].map((k) => <button key={k} type="button" className={`inv-nav${tab === k ? " on" : ""}`} onClick={() => go(k)}><Icon k={k} /><span>{t[k]}</span></button>)}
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
  const input = { ...font, height: 46, border: "1px solid rgba(255,255,255,.12)", borderRadius: 12, padding: "0 14px", fontSize: 15, width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,.04)", color: C.ink, outline: "none" };
  return (
    <div dir={ar ? "rtl" : "ltr"} lang={lang} style={{ ...font, minHeight: "100vh", colorScheme: "dark", color: C.ink, background: `radial-gradient(60% 50% at 80% 0%, rgba(235,203,139,.12), rgba(11,13,17,0) 70%), ${C.bg}`, display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ position: "relative", overflow: "hidden", background: "linear-gradient(180deg, #15181F, #0F1217)", border: "1px solid rgba(235,203,139,.22)", boxShadow: "0 30px 80px rgba(0,0,0,.5)", borderRadius: 24, padding: 28, width: "min(440px, 100%)", boxSizing: "border-box" }} data-testid="investor-accept">
        <div style={{ position: "absolute", insetInline: 0, top: 0, height: 1, background: "linear-gradient(90deg, rgba(235,203,139,0), rgba(235,203,139,.6), rgba(235,203,139,0))" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}><div style={{ width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", fontWeight: 700, background: `linear-gradient(135deg, #F3D9A0, ${C.gold2})`, color: C.bg }}>L</div><b style={{ fontSize: 15, letterSpacing: "0.16em", color: C.gold }}>LEAP</b></div>
          <button type="button" onClick={() => setLang(ar ? "en" : "ar")} style={{ ...font, border: "1px solid rgba(255,255,255,.12)", background: "rgba(255,255,255,.03)", color: C.ink, borderRadius: 999, padding: "5px 13px", cursor: "pointer", fontSize: 12.5 }}>{ar ? "English" : "العربية"}</button></div>
        {!info && !error && <div style={{ color: C.muted, marginTop: 16 }}>{ar ? "جارٍ التحميل…" : "Loading…"}</div>}
        {info && <>
          <h1 style={{ fontSize: 22, margin: "20px 0 6px", fontWeight: 700 }}>{ar ? `أهلاً ${info.name}` : `Welcome, ${info.name}`}</h1>
          <p style={{ color: C.muted, fontSize: 14, margin: "0 0 14px", lineHeight: 1.6 }}>{ar ? `تمت دعوتك لمتابعة «${info.projectNameAr || info.projectName}» (${info.shares} حصة). اختر كلمة مرور لحسابك (${info.email}).` : `${info.supplierName} invites you to follow “${info.projectName}” (${info.shares} shares). Choose a password for your account (${info.email}).`}</p>
          <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600, marginBottom: 12, color: C.muted }}>{ar ? "كلمة المرور (12 حرفاً على الأقل)" : "Password (at least 12 characters)"}<input aria-label="Password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} style={input} /></label>
          <label style={{ display: "grid", gap: 6, fontSize: 13, fontWeight: 600, marginBottom: 16, color: C.muted }}>{ar ? "أعد كتابتها" : "Type it again"}<input aria-label="Password again" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} style={input} /></label>
          <button type="button" data-testid="accept-invite" disabled={!ok || busy} onClick={accept} style={{ ...font, width: "100%", minHeight: 48, border: 0, borderRadius: 14, background: ok ? `linear-gradient(135deg, #F3D9A0, ${C.gold2})` : "rgba(255,255,255,.06)", color: ok ? C.bg : C.muted, fontWeight: 700, fontSize: 15, cursor: ok ? "pointer" : "default", boxShadow: ok ? "0 10px 30px rgba(235,203,139,.2)" : "none" }}>{busy ? "…" : ar ? "إنشاء الحساب والدخول" : "Create the account and sign in"}</button>
          <p style={{ color: C.muted, fontSize: 12, marginTop: 12, lineHeight: 1.6 }}>{ar ? "ستطّلع على أرقام المستودع فقط، دون أي تعديل. الربح ورأس المال غير مضمونين." : "You will only see the warehouse's numbers, without changing anything. Profit and capital are not guaranteed."}</p>
        </>}
        {error && <div role="alert" style={{ background: C.redBg, color: C.red, borderRadius: 10, padding: "10px 12px", fontSize: 13.5, marginTop: 14 }}>{error}</div>}
      </div>
    </div>
  );
}
