import React, { useEffect, useState } from "react";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken, SessionExpiredError } from "./auth";
import { Card, Th, Td } from "./components/ui";      // patch-investors-frame: the portal's own cards and table cells

// patch-investors (migration 198): the supplier's "Investors" page. In the menu only while LEAP has turned investors on for this supplier.
// patch-investor-arabic: stock and purchase lines have an optional Arabic name (investors read Arabic); left empty, LEAP takes the Arabic name of
// the product with the same name. Invite investors by email (5–30 shares each, as LEAP set), cancel or resend an invitation, and write the reports investors see: a monthly
// report, a stock count, purchases, a half-year close. A report is a draft until it is sent; LEAP approves it before investors see it.
// patch-investor-sales-profit: two reports only. Monthly: sales come from LEAP orders by themselves; estimated profit = sales × the % LEAP set;
// the warehouse types its costs; actual profit = estimated − costs. Half-year close: adds up the published months. No stock count, no purchases.
// patch-investor-manage: a ⋯ menu on each investor: edit (email only before they sign in), change shares (LEAP approves), pause and resume access,
// stop access (shares freed), give access again, remove (a test or a mistake). Click a name for its history; recent changes under the list.
// patch-investors-page: a new look. A header with the term (ring), money raised, shares left, the profit rates and who holds the shares; a to-do strip
// (last month's report, the half-year close, share changes waiting for LEAP, expired invitations); this month so far; actual profit by month;
// investors as cards with profit paid to date and when they last opened their account; the distributions paid under the reports.
// patch-investors-frame: in the portal's frame like the other pages: the navy page header with folder tabs, full width with 24 px around,
// navy figure cards, sections in the portal's cards (search and invite in the Investors card's title bar), reports in a table.
const C = { navy: "#0B3146", gold: "#F9B317", ink: "#14171C", muted: "#636B78", line: "#E4E6EA", soft: "#EEF2F6", green: "#13714B", greenBg: "#E3F4EC", amber: "#8A5A12", amberBg: "#FBF0DC", red: "#C0362C", redBg: "#FBEDEC" };
const font = { fontFamily: "'Inter', 'Noto Sans Arabic', 'PingFang SC', sans-serif" };
const card = { background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "16px 18px" };
const field = { ...font, height: 38, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "0 10px", background: "#fff", fontSize: 14, minWidth: 0 };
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
  monthly: { rent: "", salaries: "", operations: "", equipment: "", other: "", note: "" },      // patch-investor-sales-profit: sales are automatic
  half_year: { note: "" },
};

export default function InvestorsPage({ onSessionExpired, TopBar = null }) {      // patch-investors-frame: TopBar is the portal's page header (from App.jsx)
  const { lang } = useLang();
  const L = (zh, en, ar) => (lang === "zh" ? zh : lang === "ar" ? ar : en);
  const KIND = { monthly: L("月度报告", "Monthly report", "تقرير شهري"), half_year: L("半年结算", "Half-year close", "إقفال نصف سنوي") };      // patch-investor-sales-profit
  const STATUS = { invited: [L("已邀请", "Invited", "تمت الدعوة"), C.amberBg, C.amber], active: [L("已登录", "Signed in", "سجّل الدخول"), C.greenBg, C.green], stopped: [L("已停止", "Stopped", "موقوف"), "#EEEFF1", C.muted], paused: [L("已暂停", "Paused", "متوقف مؤقتاً"), "#E8F0FB", "#1D4E89"],
    draft: [L("草稿", "Draft", "مسودة"), "#EEEFF1", C.muted], submitted: [L("等待 Leap 审核", "Waiting for LEAP", "بانتظار موافقة LEAP"), C.amberBg, C.amber], published: [L("已发布", "Published", "منشور"), C.greenBg, C.green], rejected: [L("已退回", "Sent back", "أُعيد للتعديل"), C.redBg, C.red] };
  const [v, setV] = useState(null);
  const [tab, setTab] = useState("investors");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [inv, setInv] = useState({ name: "", email: "", shares: "" });
  const [ed, setEd] = useState(null);
  const [preview, setPreview] = useState(null);      // patch-investor-sales-profit: what LEAP counts for the period (sales, or the half's months)
  useEffect(() => {
    if (!ed || !ed.periodEnd) { setPreview(null); return undefined; }
    let live = true; setPreview(null);
    call("GET", `/preview?kind=${ed.kind}&periodEnd=${ed.periodEnd}`).then((d) => { if (live) setPreview(d); }).catch((e) => { if (live) setPreview({ error: e.message }); });
    return () => { live = false; };
  }, [ed && ed.kind, ed && ed.periodEnd]); // eslint-disable-line react-hooks/exhaustive-deps
  const [menu, setMenu] = useState(null);      // patch-investor-manage: the investor whose ⋯ menu is open
  const [dlg, setDlg] = useState(null);        // { kind: "edit" | "shares" | "pause" | "stop" | "remove", x, ...fields }
  const [histOf, setHistOf] = useState(null);
  const [search, setSearch] = useState("");      // patch-investors-page
  const [showInvite, setShowInvite] = useState(false);
  useEffect(() => { if (menu == null) return undefined; const close = () => setMenu(null); document.addEventListener("click", close); return () => document.removeEventListener("click", close); }, [menu]);
  const run = async (fn) => {
    setBusy(true); setErr(null);
    try { const r = await fn(); if (r && r.enabled !== undefined) setV(r); return r; } catch (e) { if (e instanceof SessionExpiredError) { onSessionExpired && onSessionExpired(); return null; } setErr(e.message); return null; } finally { setBusy(false); }
  };
  useEffect(() => { run(() => call("GET", "")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // patch-investors-frame: the page sits in the portal's frame like Orders and Overview: the navy page header with folder tabs, then 24 px around
  const on = Boolean(v && v.enabled);
  const head = TopBar ? <TopBar title={L("投资人", "Investors", "المستثمرون")} subtitle={L("投资人持有仓库利润的份额。每份报告经 Leap 审核后投资人才能看到。", "Investors hold shares in the warehouse's profit. LEAP checks every report before investors see it.", "يملك المستثمرون حصصاً في أرباح المستودع. يراجع LEAP كل تقرير قبل أن يراه المستثمرون.")}
    tabs={on ? { label: L("投资人", "Investors", "المستثمرون"), activeId: tab, onSelect: (k) => { setTab(k); setEd(null); },
      tabs: [{ id: "investors", label: L("投资人", "Investors", "المستثمرون"), count: v.investors.filter((x) => x.status !== "stopped").length }, { id: "reports", label: L("报告与分配", "Reports and distributions", "التقارير والتوزيعات") }] } : undefined} /> : null;
  const frame = (body) => <div style={{ ...font }} dir={lang === "ar" ? "rtl" : "ltr"} data-testid="investors-page">{head}<div style={{ padding: TopBar ? 24 : 0, display: "flex", flexDirection: "column", gap: 20 }}>{body}</div></div>;
  if (!v) return frame(<Card><div style={{ ...font, color: err ? C.red : C.muted, padding: 32, textAlign: "center", fontSize: 13 }}>{err || L("加载中…", "Loading…", "جارٍ التحميل…")}</div></Card>);
  if (!v.enabled) return frame(<div style={{ ...card, ...font }}>{L("投资人功能未开启。", "Investors are not turned on for your account.", "خاصية المستثمرين غير مفعلة لحسابك.")}</div>);
  const p = v.program;
  const left = p.totalShares - v.sharesTaken;
  const lastPub = v.publications.find((x) => x.status === "published");

  const invite = async () => {
    const r = await run(() => call("POST", "/invite", { name: inv.name, email: inv.email, shares: Number(inv.shares) }));
    if (r) { setInv({ name: "", email: "", shares: "" }); setShowInvite(false); }
  };
  // patch-investor-sales-profit: a new report starts on last month (or the half it is in); the period's name is made by LEAP
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const defaultEnd = (kind) => { const d = new Date(); const y = d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); const m = d.getMonth() === 0 ? 12 : d.getMonth(); return kind === "half_year" ? (m <= 6 ? `${y}-06-30` : `${y}-12-31`) : lastDay(y, m); };
  const openEditor = (kind, pub) => setEd(pub ? { id: pub.id, kind: pub.kind, periodLabel: "", periodEnd: pub.periodEnd, data: JSON.parse(JSON.stringify(pub.data)) } : { kind, periodLabel: "", periodEnd: defaultEnd(kind), data: JSON.parse(JSON.stringify(EMPTY[kind])) });
  const saveDraft = async (thenSubmit) => {
    const r = await run(() => call("POST", "/publications", ed));
    if (!r) return;
    if (thenSubmit) await run(() => call("POST", `/publications/${r.id}`, { action: "submit" }));
    setEd(null);
  };
  const setD = (k, val) => setEd({ ...ed, data: { ...ed.data, [k]: val } });

  // patch-investor-manage: the ⋯ menu and the history
  const act = (x, body) => run(() => call("POST", `/investors/${x.id}`, body));
  const menuItems = (x) => {
    const it = [];
    it.push({ k: "edit", icon: "✎", label: L("修改姓名/邮箱", "Edit name / email", "تعديل الاسم / البريد"), hint: x.status === "invited" ? "" : L("登录后邮箱不可更改", "the email is locked after sign-in", "البريد مقفل بعد تسجيل الدخول"), go: () => setDlg({ kind: "edit", x, name: x.name, email: x.email }) });
    if (["invited", "active", "paused"].includes(x.status)) {
      if (x.sharesRequest) it.push({ k: "withdraw", icon: "↶", label: L("撤回份额变更", "Withdraw the share change", "سحب طلب تغيير الحصص"), hint: `${x.shares} → ${x.sharesRequest.shares}`, go: () => act(x, { action: "withdraw_shares" }) });
      else it.push({ k: "shares", icon: "⇅", label: L("更改份额", "Change shares", "تغيير الحصص"), hint: L("需 Leap 批准", "LEAP approves", "بموافقة LEAP"), go: () => setDlg({ kind: "shares", x, shares: String(x.shares), reason: "" }) });
    }
    if (x.status === "invited") {
      it.push({ k: "resend", icon: "↻", label: L("重新发送邀请", "Send the invitation again", "إعادة إرسال الدعوة"), go: () => act(x, { action: "resend" }) });
    }
    it.push("-");
    if (x.status === "active") it.push({ k: "pause", icon: "⏸", label: L("暂停访问", "Pause access", "إيقاف الوصول مؤقتاً"), hint: L("份额保留", "their shares stay theirs", "تبقى حصصه له"), go: () => setDlg({ kind: "pause", x, message: "" }) });
    if (x.status === "paused") it.push({ k: "resume", icon: "▶", label: L("恢复访问", "Resume access", "استئناف الوصول"), go: () => act(x, { action: "resume" }) });
    if (["active", "paused"].includes(x.status)) it.push({ k: "stop", icon: "⏹", label: L("停止访问", "Stop access", "إنهاء الوصول"), hint: L("退出项目，份额释放", "they leave; their shares are freed", "يخرج من المشروع وتتحرر حصصه"), red: true, go: () => setDlg({ kind: "stop", x, reason: "" }) });
    if (x.status === "stopped" && x.signedIn) it.push({ k: "restore", icon: "↺", label: L("重新开放访问", "Give access again", "إعادة الوصول"), go: () => act(x, { action: "restore" }) });
    it.push({ k: "remove", icon: "🗑", label: x.status === "invited" ? L("取消并删除", "Cancel and remove", "إلغاء وحذف") : L("从列表删除", "Remove from the list", "حذف من القائمة"), hint: x.status === "invited" ? L("邀请链接失效", "the link stops working", "يتوقف رابط الدعوة") : L("用于测试或错误", "for a test or a mistake", "لتجربة أو خطأ"), red: true, go: () => setDlg({ kind: "remove", x, confirm: "" }) });
    return it;
  };
  const KINDTXT = { invited: L("已邀请", "Invited", "دُعي"), resent: L("重新发送邀请", "Invitation sent again", "أُعيد إرسال الدعوة"), cancelled: L("邀请已取消", "Invitation cancelled", "أُلغيت الدعوة"), accepted: L("首次登录", "Signed in", "سجّل الدخول"),
    edited: L("资料已修改", "Details changed", "تعديل البيانات"), shares_requested: L("申请更改份额", "Share change asked", "طلب تغيير الحصص"), shares_withdrawn: L("撤回份额变更", "Share change withdrawn", "سُحب طلب الحصص"), shares: L("份额已更改", "Shares changed", "تغيّرت الحصص"),
    shares_rejected: L("份额变更未批准", "Share change not approved", "لم تُعتمد الحصص"), paused: L("已暂停", "Paused", "إيقاف مؤقت"), resumed: L("已恢复", "Resumed", "استئناف"), stopped: L("已停止", "Access stopped", "إنهاء الوصول"), restored: L("重新开放", "Access given again", "إعادة الوصول"), removed: L("已删除", "Removed", "حذف") };
  const kindTxt = (k) => KINDTXT[k] || k;
  const when = (at) => { try { return new Date(at).toLocaleDateString(lang === "zh" ? "zh-CN" : lang === "ar" ? "ar-SA-u-ca-gregory" : "en-GB", { day: "numeric", month: "short" }); } catch { return ""; } };

  const numField = (k, label) => (
    <label key={k} style={{ ...font, display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{label}
      <input type="number" min="0" step="0.01" aria-label={label} value={ed.data[k]} onChange={(e) => setD(k, e.target.value)} style={field} /></label>
  );
  const n = (x) => Number(x) || 0;
  const pv = preview && !preview.error ? preview : null;
  const mCosts = ed && ed.kind === "monthly" ? n(ed.data.rent) + n(ed.data.salaries) + n(ed.data.operations) + n(ed.data.equipment) + n(ed.data.other) : 0;
  const mEst = pv && ed && ed.kind === "monthly" ? pv.estimated : 0;
  const mNet = mEst - mCosts;
  const line = (a, b, opts = {}) => <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "7px 0", borderBottom: opts.last ? 0 : `1px dashed ${C.line}`, fontSize: opts.big ? 15 : 13.5, fontWeight: opts.bold ? 900 : 500, color: opts.color || C.ink }}><span>{a}</span><span>{b}</span></div>;
  const auto = <span style={{ ...pill(C.greenBg, C.green), marginInlineStart: 6 }}>{L("自动", "automatic", "تلقائي")}</span>;

  // patch-investors-page: small helpers for dates and numbers on the page
  const loc = lang === "zh" ? "zh-CN" : lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB";
  const monthShort = (d) => { try { return new Date(`${d.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString(loc, { month: "short", timeZone: "UTC" }); } catch { return d.slice(5, 7); } };
  const monthLong = (d) => { try { return new Date(`${d.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString(loc, { month: "long", year: "numeric", timeZone: "UTC" }); } catch { return d.slice(0, 7); } };
  const short = (x) => { const a = Math.abs(x); const s = a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${Math.round(a / 1e3)}k` : String(Math.round(a)); return x < 0 ? `−${s}` : s; };
  const initials = (name) => String(name || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const ago = (at) => { const ms = Date.now() - new Date(at).getTime(); const d = Math.floor(ms / 864e5); if (!(ms >= 0)) return when(at);
    if (d < 1) { const h = Math.floor(ms / 36e5); return h < 1 ? L("刚刚", "just now", "الآن") : L(`${h} 小时前`, `${h} h ago`, `قبل ${h} ساعة`); }
    if (d < 1.5) return L("昨天", "yesterday", "أمس"); if (d < 14) return L(`${d} 天前`, `${d} days ago`, `قبل ${d} أيام`); return when(at); };
  // patch-investors-page: the program at a glance (term, money raised, who holds the shares), what to do next, this month so far,
  // actual profit by month and the distributions paid. All from the page's data; the month so far is counted by LEAP from the orders.
  const today = (v.monthNow && v.monthNow.today) || new Date().toISOString().slice(0, 10);
  const mDiff = (a, b) => { const [y1, m1] = a.split("-").map(Number); const [y2, m2] = b.split("-").map(Number); return (y2 - y1) * 12 + (m2 - m1); };
  const termMonths = p.startsOn && p.endsOn ? Math.max(1, mDiff(p.startsOn, p.endsOn) + 1) : 0;
  const doneMonths = termMonths ? Math.min(termMonths, Math.max(0, mDiff(p.startsOn, today) + (today >= p.startsOn ? 1 : 0))) : 0;
  const termPct = termMonths ? Math.round((doneMonths / termMonths) * 100) : 0;
  const pubMonths = v.publications.filter((x) => x.kind === "monthly" && x.status === "published").sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : 1));
  const halves = v.publications.filter((x) => x.kind === "half_year" && x.status === "published").sort((a, b) => (a.periodEnd < b.periodEnd ? -1 : 1));
  const paidPerShare = halves.filter((h) => h.paidOn).reduce((s, h) => s + n((h.data || {}).perShare), 0);
  const lastCosts = pubMonths.length ? n((pubMonths[pubMonths.length - 1].data || {}).costs) : 0;
  const mn = v.monthNow;
  const nowNet = mn ? mn.estimated - lastCosts : 0;
  const nowPerShare = Math.max(0, nowNet) * p.investorProfitPct / 100 / (p.totalShares || 1);
  const bars = pubMonths.slice(-7).map((x) => ({ k: x.periodEnd, label: monthShort(x.periodEnd), net: n((x.data || {}).net) }));
  if (mn) bars.push({ k: "now", label: monthShort(today), net: nowNet, est: true });
  const maxBar = Math.max(1, ...bars.map((b) => Math.abs(b.net)));
  const live = v.investors.filter((x) => x.status !== "stopped");
  const COLS = ["#F9B317", "#4F8FE0", "#2BB38A", "#C06BE0", "#F07A5A", "#8FA6BF", "#E0C04F", "#5AC8D8", "#D85A8F", "#7C8BE0"];
  const colOf = (x) => COLS[v.investors.indexOf(x) % COLS.length];
  // to do: last month's report, the half-year close, share changes waiting for LEAP, expired invitations
  const ty = Number(today.slice(0, 4)); const tm = Number(today.slice(5, 7));
  const prevEnd = tm === 1 ? `${ty - 1}-12-31` : lastDay(ty, tm - 1);
  const prevHalfEnd = tm <= 6 ? `${ty - 1}-12-31` : `${ty}-06-30`;
  const nextHalfEnd = tm <= 6 ? `${ty}-06-30` : `${ty}-12-31`;
  const started = (end) => !p.startsOn || p.startsOn <= end;
  const todo = [];
  const pm = v.publications.find((x) => x.kind === "monthly" && x.periodEnd === prevEnd);
  if (started(prevEnd)) {
    if (!pm) todo.push({ k: "month", warn: true, t: L(`${monthLong(prevEnd)} 报告尚未填写`, `${monthLong(prevEnd)} report not written yet`, `تقرير ${monthLong(prevEnd)} لم يُكتب بعد`), s: L("Leap 审核后投资人才能看到", "LEAP checks it before investors see it", "يراجعه LEAP قبل أن يراه المستثمرون"), b: L("填写", "Write it", "اكتبه"), go: () => { setTab("reports"); openEditor("monthly"); } });
    else if (["draft", "rejected"].includes(pm.status)) todo.push({ k: "month", warn: true, t: pm.status === "rejected" ? L(`${monthLong(prevEnd)} 报告被退回`, `${monthLong(prevEnd)} report sent back by LEAP`, `أعاد LEAP تقرير ${monthLong(prevEnd)}`) : L(`${monthLong(prevEnd)} 报告尚未提交`, `${monthLong(prevEnd)} report not sent yet`, `تقرير ${monthLong(prevEnd)} لم يُرسل بعد`), s: pm.adminNote ? `LEAP: ${pm.adminNote}` : L("仍是草稿", "It is still a draft", "ما زال مسودة"), b: L("打开", "Open it", "افتحه"), go: () => { setTab("reports"); openEditor("monthly", pm); } });
    else if (pm.status === "submitted") todo.push({ k: "month", t: L(`${monthLong(prevEnd)} 报告等待 Leap 审核`, `${monthLong(prevEnd)} report is with LEAP`, `تقرير ${monthLong(prevEnd)} لدى LEAP`), s: L("无需操作", "Nothing to do", "لا شيء مطلوب") });
  }
  const ph = v.publications.find((x) => x.kind === "half_year" && x.periodEnd === prevHalfEnd);
  if (started(prevHalfEnd) && !(ph && ph.status === "published")) todo.push({ k: "half", warn: !ph || ["draft", "rejected"].includes(ph.status), t: L(`半年结算（截至 ${prevHalfEnd}）`, `Half-year close to ${prevHalfEnd}`, `الإقفال النصف سنوي حتى ${prevHalfEnd}`), s: !ph ? L("尚未填写", "Not written yet", "لم يُكتب بعد") : ph.status === "submitted" ? L("等待 Leap 审核", "With LEAP", "لدى LEAP") : L("尚未提交", "Not sent yet", "لم يُرسل بعد"), b: ph && ph.status === "submitted" ? null : ph ? L("打开", "Open it", "افتحه") : L("填写", "Write it", "اكتبه"), go: () => { setTab("reports"); if (ph) openEditor("half_year", ph); else setEd({ kind: "half_year", periodLabel: "", periodEnd: prevHalfEnd, data: JSON.parse(JSON.stringify(EMPTY.half_year)) }); } });
  else if (started(nextHalfEnd)) { const from = nextHalfEnd.slice(5, 7) === "06" ? `${ty}-01-01` : `${ty}-07-01`; const inHalf = pubMonths.filter((x) => x.periodEnd >= from && x.periodEnd <= nextHalfEnd).length;
    todo.push({ k: "half", t: L(`下次半年结算：${nextHalfEnd}`, `Next half-year close: ${nextHalfEnd}`, `الإقفال النصف سنوي القادم: ${nextHalfEnd}`), s: L(`本半年已发布 ${inHalf} / 6 个月`, `${inHalf} of 6 months published`, `نُشر ${inHalf} من 6 أشهر`) }); }
  const reqs = v.investors.filter((x) => x.sharesRequest);
  if (reqs.length) todo.push({ k: "shares", t: L(`${reqs.length} 个份额变更等待 Leap`, `${reqs.length} share change${reqs.length > 1 ? "s" : ""} waiting for LEAP`, `${reqs.length} طلب تغيير حصص بانتظار LEAP`), s: reqs.map((x) => `${x.name} ${x.shares} → ${x.sharesRequest.shares}`).join(" · ") });
  const expired = v.investors.filter((x) => x.inviteExpired);
  if (expired.length) todo.push({ k: "expired", warn: true, t: L(`${expired.length} 个邀请已过期`, `${expired.length} invitation${expired.length > 1 ? "s" : ""} expired`, `${expired.length} دعوة منتهية`), s: expired.map((x) => x.name).join(" · "), b: L("重新发送", "Send again", "أعد الإرسال"), go: () => act(expired[0], { action: "resend" }) });
  const [q, setQ] = [search, setSearch];
  const shown = v.investors.filter((x) => !q || `${x.name} ${x.email}`.toLowerCase().includes(q.toLowerCase()));
  const seen = (x) => (x.lastSeenAt ? ago(x.lastSeenAt) : x.signedIn ? L("未记录", "not recorded yet", "غير مسجّل بعد") : L("尚未登录", "not yet", "لم يدخل بعد"));
  const R = 38; const CIRC = 2 * Math.PI * R;
  const navyCard = { position: "relative", overflow: "hidden", background: "linear-gradient(135deg, #07202F, #0B3146 55%, #1F5574)", border: "1px solid #07202F", borderRadius: 14, padding: 20, color: "#fff", minWidth: 0 };
  const navyLabel = { fontSize: 12, fontWeight: 800, letterSpacing: "0.04em", color: C.gold, textTransform: "uppercase" };
  const navyValue = { fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", margin: "10px 0 4px", fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" };
  const navySub = { fontSize: 12, fontWeight: 600, color: "#9FB4C3", lineHeight: 1.5 };

  return frame(<>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }} data-testid="investors-hero">
        <div style={navyCard}>
          <div style={navyLabel}>{L("期限", "Term", "المدة")}</div>
          <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 8 }}>
            {termMonths > 0 && <div style={{ position: "relative", width: 92, height: 92, flex: "none" }} data-testid="term-ring" aria-label={`${termPct}%`}>
              <svg width="92" height="92" style={{ transform: "rotate(-90deg)" }} aria-hidden="true"><circle cx="46" cy="46" r={R} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="9" /><circle cx="46" cy="46" r={R} fill="none" stroke={C.gold} strokeWidth="9" strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - termPct / 100)} /></svg>
              <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", fontSize: 10.5, color: "#9FB4C3", lineHeight: 1.25 }}><div><b style={{ display: "block", fontSize: 19, color: "#fff" }}>{termPct}%</b>{doneMonths} / {termMonths} {L("月", "mo", "شهر")}</div></div>
            </div>}
            <div style={navySub}>{p.startsOn ? <><span style={{ whiteSpace: "nowrap" }}>{p.startsOn} →</span> <span style={{ whiteSpace: "nowrap" }}>{p.endsOn}</span><br /></> : null}{termMonths ? <>{termMonths - doneMonths} {L("个月剩余", "months left", "شهراً متبقية")}<br /></> : null}{lang === "ar" && p.projectNameAr ? p.projectNameAr : p.projectName}</div>
          </div>
        </div>
        <div style={navyCard}>
          <div style={navyLabel}>{L("已募集资金", "Money raised", "المبلغ المجموع")}</div>
          <div style={navyValue} data-testid="money-raised">{p.currency} {fmt(v.sharesTaken * p.shareValue)}</div>
          <div style={navySub}>{v.sharesTaken} / {p.totalShares} {L("份", "shares", "حصة")} × {fmt(p.shareValue)}</div>
          {v.sharesTaken > 0 && <div style={{ display: "flex", height: 8, borderRadius: 9, overflow: "hidden", background: "rgba(255,255,255,.14)", marginTop: 10 }} data-testid="share-bar">
            {live.map((x) => <i key={x.id} title={`${x.name}: ${x.shares}`} style={{ display: "block", height: "100%", width: `${(x.shares / p.totalShares) * 100}%`, background: colOf(x), opacity: x.status === "invited" ? 0.55 : 1 }} />)}
          </div>}
        </div>
        <div style={navyCard}>
          <div style={navyLabel}>{L("剩余份额", "Shares left", "الحصص المتبقية")}</div>
          <div style={navyValue}>{left}</div>
          <div style={navySub}>{p.currency} {fmt(left * p.shareValue)} · {p.minShares}–{p.maxShares} {L("份/人", "shares each", "حصة لكل مستثمر")}</div>
        </div>
        <div style={navyCard}>
          <div style={navyLabel}>{L("利润比例", "Profit rates", "نسب الربح")}</div>
          <div style={navyValue}>{p.profitOnSalesPct == null ? 30 : p.profitOnSalesPct}% · {p.investorProfitPct}%</div>
          <div style={navySub}>{L("销售利润率 · 投资人部分（由 Leap 设定）", "Profit on sales · investors' part (set by LEAP)", "ربح المبيعات · نصيب المستثمرين (يحددها LEAP)")}{paidPerShare > 0 ? ` · ${L("每份已分配", "paid per share so far", "صُرف لكل حصة")} ${p.currency} ${fmt(paidPerShare)}` : ""}</div>
        </div>
      </div>
      {todo.length > 0 && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", }} data-testid="investors-todo">
        {todo.map((t) => <div key={t.k} data-testid={`todo-${t.k}`} style={{ flex: "1 1 240px", background: "#fff", border: `1px solid ${C.line}`, borderInlineStart: `4px solid ${t.warn ? C.gold : C.green}`, borderRadius: 12, padding: "9px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ minWidth: 0 }}><b style={{ display: "block", fontSize: 13.5 }}>{t.t}</b><span style={{ fontSize: 12.5, color: C.muted }}>{t.s}</span></div>
          {t.b && t.go && <button type="button" style={{ ...btn(false), minHeight: 34, borderColor: C.navy, color: C.navy, whiteSpace: "nowrap" }} onClick={t.go}>{t.b}</button>}
        </div>)}
      </div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
        <Card title={L("本月至今", "This month so far", "هذا الشهر حتى الآن")} action={<span style={{ fontSize: 12.5, fontWeight: 700, color: C.muted }}>{monthLong(today)}</span>}><div style={{ padding: "16px 20px" }} data-testid="month-now">

          <div style={{ fontSize: 12.5, color: C.muted }}>{L("按 Leap 订单自动计算：已送达，未取消或拒收，减去仓库承担的退货。", "Counted by LEAP from your orders: delivered, not cancelled or refused, less the returns you bear.", "يحسبه LEAP من طلباتك: المُسلّمة غير الملغاة أو المرفوضة، ناقص المرتجعات التي تتحملها.")}</div>
          {!mn ? <div style={{ color: C.muted, fontSize: 13, marginTop: 10 }}>{L("暂时无法计算。", "Cannot be counted right now.", "تعذّر الحساب الآن.")}</div> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginTop: 10 }}>
            {[[L("销售额", "Sales", "المبيعات"), `${p.currency} ${fmt(mn.sales)}`, `${mn.orders} ${L("个订单", "orders", "طلب")}`, "now-sales"], [`${L("预计利润", "Estimated profit", "الربح التقديري")} (${p.profitOnSalesPct}%)`, `${p.currency} ${fmt(mn.estimated)}`, L("未扣除费用", "before costs", "قبل المصاريف"), "now-est"],
              [L("每份约", "About per share", "تقريباً لكل حصة"), `≈ ${p.currency} ${fmt(Math.round(nowPerShare))}`, pubMonths.length ? L("按上月费用估算", "if costs stay as last report", "إن بقيت المصاريف كآخر تقرير") : L("尚未扣除费用", "no costs counted yet", "دون احتساب المصاريف"), "now-share"]].map(([a, b, c, id]) =>
              <div key={id} style={{ background: "#F6F8FB", borderRadius: 12, padding: "9px 11px", minWidth: 0 }}><span style={{ fontSize: 12, color: C.muted }}>{a}</span><b style={{ display: "block", fontSize: 17, fontWeight: 900 }} data-testid={id}>{b}</b><span style={{ fontSize: 11.5, color: C.muted }}>{c}</span></div>)}
          </div>}
          {mn && mn.otherCurrencyOrders > 0 && <div style={{ fontSize: 12, color: C.amber, marginTop: 8 }}>{mn.otherCurrencyOrders} {L("个订单为其他货币，未计入。", "orders in another currency are not counted.", "طلبات بعملة أخرى لم تُحتسب.")}</div>}
        </div></Card>
        <Card title={L("每月实际利润", "Actual profit by month", "الربح الفعلي شهرياً")}><div style={{ padding: "16px 20px" }} data-testid="profit-chart">

          <div style={{ fontSize: 12.5, color: C.muted }}>{L("已发布的月度报告 · 斜纹 = 本月估算", "Published monthly reports · striped = this month (estimate)", "التقارير الشهرية المنشورة · المخطط = هذا الشهر (تقديري)")}</div>
          {bars.length === 0 ? <div style={{ color: C.muted, fontSize: 13, marginTop: 10 }}>{L("还没有已发布的月度报告。", "No published monthly report yet.", "لا يوجد تقرير شهري منشور بعد.")}</div> :
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 140, marginTop: 10, paddingBottom: 20 }}>
              {bars.map((b) => <div key={b.k} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", position: "relative", minWidth: 0 }} title={`${b.label}: ${p.currency} ${fmt(b.net)}`}>
                <small style={{ fontSize: 10.5, fontWeight: 800, marginBottom: 2, color: b.net < 0 ? C.red : C.ink, whiteSpace: "nowrap" }}>{short(b.net)}</small>
                <i style={{ display: "block", width: "100%", maxWidth: 38, height: `${Math.max(3, (Math.abs(b.net) / maxBar) * 100)}%`, borderRadius: "7px 7px 3px 3px", background: b.est ? "repeating-linear-gradient(45deg, #C9D6E6, #C9D6E6 5px, #E3EBF5 5px, #E3EBF5 10px)" : b.net < 0 ? C.red : C.navy }} />
                <em style={{ position: "absolute", bottom: -19, fontStyle: "normal", fontSize: 11, color: C.muted }}>{b.label}</em>
              </div>)}
            </div>}
        </div></Card>
      </div>

      {!TopBar && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {[["investors", L("投资人", "Investors", "المستثمرون")], ["reports", L("报告与分配", "Reports and distributions", "التقارير والتوزيعات")]].map(([k, l]) => <button key={k} type="button" onClick={() => { setTab(k); setEd(null); }} style={{ ...btn(false), borderRadius: 999, background: tab === k ? C.navy : "#fff", color: tab === k ? "#fff" : C.ink, borderColor: tab === k ? C.navy : C.line }}>{l}</button>)}
      </div>}
      {err && <div role="alert" style={{ ...font, background: C.redBg, color: C.red, borderRadius: 10, padding: "9px 12px", fontSize: 13 }}>{err}</div>}

      {tab === "investors" && <>
        <Card title={<>{L("投资人", "Investors", "المستثمرون")}<span style={{ ...pill(C.gold, C.navy), marginInlineStart: 4 }}>{live.length}</span></>} action={<div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
          {v.investors.length > 3 && <input type="search" aria-label={L("搜索投资人", "Search investors", "ابحث عن مستثمر")} placeholder={L("搜索投资人", "Search investors", "ابحث عن مستثمر")} value={q} onChange={(e) => setQ(e.target.value)} style={{ ...field, width: 220, fontSize: 16 }} />}
          {left <= 0 && <span style={{ fontSize: 12.5, color: C.muted, alignSelf: "center" }}>{L("份额已全部认购", "All shares are taken", "تم تخصيص كل الحصص")}</span>}
          <button type="button" data-testid="open-invite" onClick={() => setShowInvite(!showInvite)} disabled={left <= 0} style={{ ...btn(true), opacity: left <= 0 ? 0.5 : 1 }}>＋ {L("邀请投资人", "Invite an investor", "دعوة مستثمر")}</button>
        </div>}>
        <div style={{ padding: "16px 20px" }}>
        {showInvite && <div style={{ background: "#F6F8FB", border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", marginBottom: 16 }} data-testid="invite-panel">
          <div style={{ fontSize: 16, fontWeight: 800 }}>{L("邀请投资人", "Invite an investor", "دعوة مستثمر")}</div>
          <div style={{ fontSize: 13, color: C.muted, margin: "2px 0 10px" }}>{L("对方会收到邮件来设置密码。他们只能查看仓库数据，不能修改。", "They get an email to choose a password. They only see the warehouse's numbers; they cannot change anything.", "تصله رسالة بريد لاختيار كلمة المرور. يرى أرقام المستودع فقط ولا يستطيع تعديل أي شيء.")}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input aria-label="Full name" placeholder={L("姓名", "Full name", "الاسم الكامل")} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} style={{ ...field, width: 200 }} />
            <input aria-label="Email" type="email" placeholder={L("邮箱", "Email", "البريد الإلكتروني")} value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} style={{ ...field, width: 230 }} />
            <input aria-label="Shares" type="number" min={p.minShares} max={p.maxShares} placeholder={L("份额", "Shares", "الحصص")} value={inv.shares} onChange={(e) => setInv({ ...inv, shares: e.target.value })} style={{ ...field, width: 100 }} />
            <button type="button" data-testid="send-invite" disabled={busy || !inv.name || !inv.email || !inv.shares} onClick={invite} style={{ ...btn(true), opacity: busy || !inv.name || !inv.email || !inv.shares ? 0.5 : 1 }}>{L("发送邀请", "Send invitation", "إرسال الدعوة")}</button>
            <span style={{ fontSize: 12.5, color: C.muted }}>{p.minShares}–{p.maxShares} {L("份", "shares", "حصة")} · {left} {L("份剩余", "left", "متبقية")}{n(inv.shares) > 0 ? ` · ${p.currency} ${fmt(n(inv.shares) * p.shareValue)}` : ""}</span>
          </div>
        </div>}
        {v.investors.length === 0 ? <div style={{ color: C.muted, fontSize: 13 }}>{L("还没有投资人。", "No investors yet.", "لا يوجد مستثمرون بعد.")}</div> : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))", gap: 12 }}>
            {shown.map((x) => { const [l, bg, fg] = STATUS[x.status] || [x.status, "#EEEFF1", C.muted]; const off = x.status === "stopped"; const row = (a, b, id) => <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "3px 0" }}><span style={{ color: C.muted }}>{a}</span><b style={{ textAlign: "end" }} data-testid={id}>{b}</b></div>; return (
              <div key={x.id} data-testid={`investor-row-${x.id}`} style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 16, padding: 14, position: "relative", opacity: off ? 0.7 : 1 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", paddingInlineEnd: 42 }}>
                  <div aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 99, display: "grid", placeItems: "center", fontWeight: 800, color: "#fff", background: off ? "#AEB5C0" : colOf(x), flex: "none" }}>{initials(x.name)}</div>
                  <div style={{ minWidth: 0 }}><button type="button" onClick={() => setHistOf(histOf === x.id ? null : x.id)} style={{ ...font, border: 0, background: "none", padding: 0, fontWeight: 800, color: C.ink, cursor: "pointer", fontSize: 15, textAlign: "start" }}>{x.name}</button>
                    <div style={{ fontSize: 12.5, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.email}</div></div>
                </div>
                <div style={{ position: "absolute", top: 12, insetInlineEnd: 12 }}>
                  <button type="button" aria-label={`${x.name}: ${L("操作", "actions", "إجراءات")}`} data-testid={`investor-menu-${x.id}`} onClick={(e) => { e.stopPropagation(); setMenu(menu === x.id ? null : x.id); }} style={{ ...btn(false), minHeight: 34, width: 36, padding: 0, letterSpacing: 1 }}>⋯</button>
                  {menu === x.id && <div role="menu" onClick={(e) => e.stopPropagation()} style={{ position: "absolute", insetInlineEnd: 0, top: 40, zIndex: 5, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: "0 14px 36px rgba(11,49,70,.18)", minWidth: 240, padding: 6, textAlign: "start" }}>
                    {menuItems(x).map((it, i) => it === "-" ? <hr key={i} style={{ border: 0, borderTop: `1px solid ${C.line}`, margin: "4px 0" }} /> : <button key={it.k} type="button" role="menuitem" data-testid={`do-${it.k}`} onClick={() => { setMenu(null); it.go(); }} style={{ ...font, display: "flex", gap: 10, alignItems: "flex-start", width: "100%", border: 0, background: "none", padding: "8px 10px", borderRadius: 8, cursor: "pointer", textAlign: "start", color: it.red ? C.red : C.ink, fontWeight: 700, fontSize: 13.5 }}><span style={{ width: 18 }}>{it.icon}</span><span>{it.label}{it.hint && <small style={{ display: "block", fontWeight: 400, color: C.muted, fontSize: 11.5 }}>{it.hint}</small>}</span></button>)}
                  </div>}
                </div>
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "9px 0 6px" }}>
                  <span style={pill(bg, fg)}>{l}</span>{x.inviteExpired && <span style={pill(C.redBg, C.red)}>{L("已过期", "expired", "منتهية")}</span>}
                  {x.sharesRequest && <span style={pill(C.amberBg, C.amber)} title={x.sharesRequest.reason}>⇅ {x.shares} → {x.sharesRequest.shares} · {L("等待 Leap", "waiting for LEAP", "بانتظار LEAP")}</span>}
                </div>
                {row(L("份额", "Shares", "الحصص"), `${x.shares} · ${((x.shares / p.totalShares) * 100).toFixed(1)}%`)}
                {row(L("资本", "Capital", "رأس المال"), `${p.currency} ${fmt(x.shares * p.shareValue)}`)}
                {row(L("净利润占比", "Share of net profit", "من صافي الربح"), `${((x.shares / p.totalShares) * p.investorProfitPct).toFixed(2)}%`)}
                {row(L("累计已分配", "Profit paid to date", "الأرباح المصروفة حتى الآن"), paidPerShare > 0 && x.status !== "invited" ? `${p.currency} ${fmt(paidPerShare * x.shares)}` : "—", `paid-${x.id}`)}
                {row(L("最近访问", "Last seen", "آخر دخول"), seen(x), `seen-${x.id}`)}
                <div style={{ height: 6, borderRadius: 9, background: "#EEF1F5", overflow: "hidden", marginTop: 8 }}><i style={{ display: "block", height: "100%", width: `${Math.min(100, (x.shares / (p.maxShares || 1)) * 100)}%`, background: off ? "#AEB5C0" : colOf(x) }} /></div>
                {histOf === x.id && <div style={{ background: "#F8FAFC", borderRadius: 10, padding: "8px 10px", marginTop: 10 }} data-testid={`investor-history-${x.id}`}>
                  <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 4 }}>{L("记录", "History", "السجل")}</div>
                  {(x.history || []).map((h, i) => <div key={i} style={{ fontSize: 12.5, color: "#4A5563", padding: "2px 0" }}>{when(h.at)} · <b>{kindTxt(h.kind)}</b>{h.by ? ` (${h.by === "investor" ? L("投资人", "the investor", "المستثمر") : h.by})` : ""}<span style={{ color: C.muted }}> · {h.detail}</span></div>)}
                </div>}
              </div>); })}
            {shown.length === 0 && <div style={{ color: C.muted, fontSize: 13 }}>{L("没有匹配的投资人。", "No investor matches.", "لا يوجد مستثمر مطابق.")}</div>}
          </div>
        )}
        <div style={{ fontSize: 12.5, color: C.muted, marginTop: 12 }}>{L("点击姓名查看记录。份额变更需 Leap 批准。累计已分配按当前份额计算。", "Click a name for its history. A change of shares goes to LEAP to approve. Profit paid is worked out on today's shares.", "اضغط على الاسم لرؤية السجل. تغيير الحصص يحتاج موافقة LEAP. الأرباح المصروفة محسوبة على الحصص الحالية.")}</div>
        </div></Card>
        {(v.recent || []).length > 0 && <Card title={L("最近变更", "Recent changes", "آخر التغييرات")}><div style={{ padding: "8px 20px 12px" }} data-testid="investors-recent">
          {v.recent.map((h, i) => <div key={i} style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: i < v.recent.length - 1 ? `1px dashed ${C.line}` : 0, fontSize: 13 }}><i style={{ width: 8, height: 8, borderRadius: "50%", background: C.gold, marginTop: 7, flex: "none" }} /><div>{when(h.at)} · <b>{kindTxt(h.kind)}</b><span style={{ color: C.muted }}> · {h.detail}</span></div></div>)}
        </div></Card>}
        {dlg && <InvestorDialog dlg={dlg} setDlg={setDlg} p={p} v={v} L={L} busy={busy} lang={lang} onDo={async (body) => { const r = await run(() => call("POST", `/investors/${dlg.x.id}`, body)); if (r) setDlg(null); }} />}
      </>}

      {tab === "reports" && !ed && <>
        <Card title={<>{L("报告", "Reports", "التقارير")}<span style={{ ...pill(C.gold, C.navy), marginInlineStart: 4 }}>{v.publications.length}</span></>}
          action={<div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{Object.keys(KIND).map((k, i) => <button key={k} type="button" data-testid={`new-${k}`} style={btn(i === 0)} onClick={() => openEditor(k)}>＋ {KIND[k]}</button>)}</div>}>
          <div style={{ fontSize: 12.5, color: C.muted, padding: "10px 20px 0" }}>{L("投资人只能看到 Leap 审核通过后发布的内容。", "Investors see a report only after LEAP approves it.", "لا يرى المستثمرون التقرير إلا بعد موافقة LEAP.")}</div>
          {v.publications.length === 0 ? <div style={{ color: C.muted, fontSize: 13, padding: "14px 20px 18px" }}>{L("还没有报告。", "No reports yet.", "لا توجد تقارير بعد.")}</div> : <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 720 }}>
            <thead><tr><Th>{L("报告", "Report", "التقرير")}</Th><Th align="right">{L("实际利润", "Actual profit", "الربح الفعلي")}</Th><Th align="right">{L("每份", "Per share", "لكل حصة")}</Th><Th>{L("状态", "Status", "الحالة")}</Th><Th /></tr></thead>
            <tbody>{v.publications.map((x) => { const [l, bg, fg] = STATUS[x.status] || [x.status, "#EEEFF1", C.muted]; const d = x.data || {}; return (
              <tr key={x.id} data-testid={`report-row-${x.id}`}>
                <Td><b>{KIND[x.kind]} · {x.periodLabel}</b>{x.adminNote && <div style={{ fontSize: 12.5, color: x.status === "rejected" ? C.red : C.muted }}>LEAP: {x.adminNote}</div>}</Td>
                <Td align="right" style={{ whiteSpace: "nowrap", color: n(d.net) < 0 ? C.red : C.ink, fontWeight: 700 }}>{d.net != null ? `${p.currency} ${fmt(d.net)}` : "—"}</Td>
                <Td align="right" style={{ whiteSpace: "nowrap" }}>{x.kind === "half_year" && d.perShare != null ? `${p.currency} ${fmt(d.perShare)}` : "—"}</Td>
                <Td style={{ whiteSpace: "nowrap" }}><span style={pill(bg, fg)}>{l}</span>{x.paidOn && <span style={{ ...pill(C.greenBg, C.green), marginInlineStart: 4 }}>{L("已支付", "Paid", "تم الصرف")} {x.paidOn}</span>}</Td>
                <Td align="right" style={{ whiteSpace: "nowrap" }}>{["draft", "rejected"].includes(x.status) && <div style={{ display: "inline-flex", gap: 6 }}>
                  <button type="button" style={btn(false)} onClick={() => openEditor(x.kind, x)}>{L("编辑", "Edit", "تعديل")}</button>
                  <button type="button" data-testid="submit-report" style={btn(true)} onClick={() => run(() => call("POST", `/publications/${x.id}`, { action: "submit" }))}>{L("提交 Leap 审核", "Send for approval", "إرسال للموافقة")}</button>
                  <button type="button" style={btn(false)} onClick={() => run(() => call("POST", `/publications/${x.id}`, { action: "delete" }))}>{L("删除", "Delete", "حذف")}</button></div>}</Td>
              </tr>); })}</tbody>
          </table></div>}
        </Card>
        <Card title={L("已分配给投资人", "Distributions to investors", "التوزيعات على المستثمرين")} action={paidPerShare > 0 ? <span style={{ fontSize: 12.5, fontWeight: 700, color: C.muted }}>{L("自开始以来每份已分配", "Paid per share since the start", "المصروف لكل حصة منذ البداية")}: {p.currency} {fmt(paidPerShare)}</span> : null}>
          <div data-testid="distributions">
          {halves.length === 0 ? <div style={{ color: C.muted, fontSize: 13, padding: "14px 20px 18px" }}>{L("还没有已发布的半年结算。", "No published half-year close yet.", "لا يوجد إقفال نصف سنوي منشور بعد.")}</div> : <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%", minWidth: 520 }}>
            <thead><tr><Th>{L("半年", "Half-year", "النصف")}</Th><Th align="right">{L("每份", "Per share", "لكل حصة")}</Th><Th align="right">{L("投资人部分", "Investors' part", "نصيب المستثمرين")}</Th><Th>{L("支付", "Paid", "الصرف")}</Th></tr></thead>
            <tbody>{halves.slice().reverse().map((h) => { const d = h.data || {}; return (
              <tr key={h.id}><Td><b>{h.periodLabel}</b></Td><Td align="right">{p.currency} {fmt(d.perShare)}</Td><Td align="right">{p.currency} {fmt(d.investorsPart)}</Td>
                <Td>{h.paidOn ? <span style={pill(C.greenBg, C.green)}>{L("已支付", "Paid", "تم الصرف")} {h.paidOn}</span> : <span style={pill(C.amberBg, C.amber)}>{L("等待 Leap 支付", "LEAP has not marked it paid", "لم يؤكد LEAP الصرف")}</span>}</Td></tr>); })}</tbody>
          </table></div>}
          {paidPerShare > 0 && <div style={{ fontSize: 13, padding: "10px 20px 14px" }}>{L("自开始以来每份已分配", "Paid per share since the start", "المصروف لكل حصة منذ البداية")}: <b>{p.currency} {fmt(paidPerShare)}</b></div>}
          </div>
        </Card>
      </>}

      {tab === "reports" && ed && (
        <div style={card} data-testid="report-editor">
          <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 10 }}>{KIND[ed.kind]}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12, alignItems: "flex-end" }}>
            {ed.kind === "monthly" ? <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{L("月份", "Month", "الشهر")}
              <input aria-label="Month" type="month" value={(ed.periodEnd || "").slice(0, 7)} onChange={(e) => { const [y, m] = e.target.value.split("-").map(Number); if (y && m) setEd({ ...ed, periodEnd: lastDay(y, m) }); }} style={field} /></label>
              : <>
                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{L("年份", "Year", "السنة")}<input aria-label="Year" type="number" min="2020" max="2100" value={(ed.periodEnd || "").slice(0, 4)} onChange={(e) => setEd({ ...ed, periodEnd: `${e.target.value}-${(ed.periodEnd || "").slice(5) || "06-30"}` })} style={{ ...field, width: 100 }} /></label>
                <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted }}>{L("半年", "Half", "النصف")}<select aria-label="Half" value={(ed.periodEnd || "").slice(5) === "12-31" ? "2" : "1"} onChange={(e) => setEd({ ...ed, periodEnd: `${(ed.periodEnd || "").slice(0, 4)}-${e.target.value === "2" ? "12-31" : "06-30"}` })} style={field}><option value="1">{L("上半年（1–6月）", "First half (January–June)", "النصف الأول (يناير–يونيو)")}</option><option value="2">{L("下半年（7–12月）", "Second half (July–December)", "النصف الثاني (يوليو–ديسمبر)")}</option></select></label>
              </>}
          </div>
          {preview && preview.error && <div role="alert" style={{ background: C.redBg, color: C.red, borderRadius: 10, padding: "9px 12px", fontSize: 13, marginBottom: 10 }}>{preview.error}</div>}
          {!preview && ed.periodEnd && <div style={{ color: C.muted, fontSize: 13 }}>{L("正在计算…", "Counting…", "جارٍ الحساب…")}</div>}
          {ed.kind === "monthly" && pv && <div data-testid="monthly-sums">
            {line(<b>{L("销售额", "Sales", "المبيعات")}{auto}</b>, <b>{fmt(pv.sales)} {p.currency}</b>, { big: true })}
            <details style={{ margin: "2px 0 6px" }}><summary style={{ cursor: "pointer", fontSize: 12.5, color: "#1D4E89", fontWeight: 700 }}>{L(`销售额如何计算（${pv.salesDetail.orders} 个订单）`, `How sales are counted (${pv.salesDetail.orders} orders)`, `كيف تُحسب المبيعات (${pv.salesDetail.orders} طلب)`)}</summary>
              <div style={{ fontSize: 12.5, color: C.muted, padding: "4px 0" }}>
                {line(L("本月已送达的 Leap 订单，按您的价格（不含增值税和 Leap 费用）", "LEAP orders delivered this month, at your own prices (no VAT, no LEAP fee)", "طلبات LEAP المسلَّمة هذا الشهر بأسعارك (بدون ضريبة ولا رسوم LEAP)"), fmt(pv.salesDetail.delivered))}
                {line(L(`− 本月批准的退货（${pv.salesDetail.returnsCount}）`, `− Returns you bear, approved this month (${pv.salesDetail.returnsCount})`, `− المرتجعات على حسابك المعتمدة هذا الشهر (${pv.salesDetail.returnsCount})`), `−${fmt(pv.salesDetail.returns)}`, { last: true })}
                {pv.salesDetail.otherCurrencyOrders > 0 && <div style={{ color: C.amber }}>{L(`${pv.salesDetail.otherCurrencyOrders} 个订单使用其他货币，未计入。`, `${pv.salesDetail.otherCurrencyOrders} order(s) in another currency are not counted.`, `${pv.salesDetail.otherCurrencyOrders} طلب بعملة أخرى غير محسوب.`)}</div>}
                <div>{L("订单在送达的月份计入（沙特时间）。发送审核时会重新计算。", "An order counts in the month it was delivered (Saudi time). Counted again when you send it for approval.", "يُحسب الطلب في شهر تسليمه (بتوقيت السعودية). يُعاد الحساب عند الإرسال للموافقة.")}</div>
              </div></details>
            {line(`${L("预计利润 = 销售额 ×", "Estimated profit = sales ×", "الربح التقديري = المبيعات ×")} ${pv.profitPct}%`, <b>{fmt(pv.estimated)}</b>)}
            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.muted, margin: "12px 0 6px" }}>{L("本月仓库费用", "The warehouse's costs this month", "مصروفات المستودع هذا الشهر")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              {numField("rent", L("租金", "Rent", "الإيجار"))}{numField("salaries", L("工资(总额)", "Salaries (total)", "الرواتب (إجمالي)"))}{numField("operations", L("运营", "Operations", "التشغيل"))}{numField("equipment", L("设备折旧", "Equipment wear", "استهلاك التجهيزات"))}{numField("other", L("其他费用", "Other costs", "مصاريف أخرى"))}
            </div>
            <div style={{ marginTop: 10 }}>{line(L("实际利润 = 预计利润 − 费用", "Actual profit = estimated profit − costs", "الربح الفعلي = الربح التقديري − المصروفات"), <span data-testid="actual-profit" style={{ color: mNet >= 0 ? C.green : C.red }}>{fmt(mNet)} {p.currency}</span>, { bold: true, big: true, last: true })}</div>
            {mNet < 0 && <div style={{ background: C.redBg, color: C.red, borderRadius: 10, padding: "8px 12px", fontSize: 12.5 }}>{L("本月亏损：投资人本月为 0；半年结算会把六个月合并计算。", "A loss this month: the investors get 0 for this month. The half-year close adds the six months together.", "خسارة هذا الشهر: نصيب المستثمرين صفر لهذا الشهر، وإقفال النصف يجمع الأشهر الستة.")}</div>}
          </div>}
          {ed.kind === "half_year" && pv && <div data-testid="half-sums">
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 6 }}>{L("将已发布的月度报告相加：", "Adds up the published monthly reports of this half:", "يجمع التقارير الشهرية المنشورة لهذا النصف:")} {pv.months.length ? pv.months.map((m) => m.periodLabel).join(" · ") : "—"}</div>
            {line(L("销售额", "Sales", "المبيعات"), fmt(pv.sales))}{line(L("预计利润", "Estimated profit", "الربح التقديري"), fmt(pv.estimated))}{line(L("仓库费用", "Warehouse costs", "مصروفات المستودع"), `−${fmt(pv.costs)}`)}
            {line(L("实际利润", "Actual profit", "الربح الفعلي"), `${fmt(pv.net)} ${p.currency}`, { bold: true })}
            {line(`${L("投资人部分", "Investors' part", "نصيب المستثمرين")} ${p.investorProfitPct}%`, fmt(pv.investorsPart))}{line(`${L("每份", "Per share", "نصيب الحصة")} (÷ ${p.totalShares})`, `${fmt(pv.perShare)} ${p.currency}`, { bold: true, last: true })}
            {pv.months.length < 6 && <div style={{ background: C.amberBg, color: C.amber, borderRadius: 10, padding: "8px 12px", fontSize: 12.5, marginTop: 6 }}>{L(`只有 ${pv.months.length} 个月已发布。`, `Only ${pv.months.length} of 6 months are published.`, `${pv.months.length} من ٦ أشهر منشورة فقط.`)}</div>}
          </div>}
          <label style={{ display: "grid", gap: 4, fontSize: 12, fontWeight: 700, color: C.muted, marginTop: 12 }}>{L("备注", "Note", "ملاحظة")}<textarea aria-label="Note" value={ed.data.note || ""} onChange={(e) => setD("note", e.target.value)} rows={2} style={{ ...field, height: "auto", padding: 8 }} /></label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <button type="button" data-testid="save-draft" disabled={busy} style={btn(false)} onClick={() => saveDraft(false)}>{L("保存草稿", "Save draft", "حفظ كمسودة")}</button>
            <button type="button" data-testid="save-submit" disabled={busy} style={btn(true)} onClick={() => saveDraft(true)}>{L("保存并提交 Leap 审核", "Save and send for approval", "حفظ وإرسال للموافقة")}</button>
            <button type="button" style={btn(false)} onClick={() => setEd(null)}>{L("取消", "Cancel", "إلغاء")}</button>
          </div>
        </div>
      )}
  </>);
}

// patch-investor-manage: the dialogs behind the ⋯ menu
function InvestorDialog({ dlg, setDlg, p, v, L, busy, lang, onDo }) {
  const x = dlg.x;
  const set = (k, val) => setDlg({ ...dlg, [k]: val });
  const box = (bg, fg, children) => <div style={{ ...font, background: bg, color: fg, borderRadius: 10, padding: "10px 12px", fontSize: 13, marginTop: 12, lineHeight: 1.5 }}>{children}</div>;
  const lbl = { ...font, display: "grid", gap: 5, fontSize: 12.5, fontWeight: 700, marginTop: 12 };
  const inp = { ...field, height: 40, width: "100%", boxSizing: "border-box" };
  const area = { ...font, border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "8px 10px", fontSize: 14, width: "100%", boxSizing: "border-box", resize: "vertical" };
  const room = Math.min(p.maxShares, p.totalShares - (v.sharesTaken - x.shares));
  let title; let content; let action; let ok = true; let danger = false; let label;
  if (dlg.kind === "edit") {
    const locked = x.status !== "invited";
    title = L(`修改 ${x.name}`, `Edit ${x.name}`, `تعديل ${x.name}`);
    content = <>
      <label style={lbl}>{L("姓名", "Name", "الاسم")}<input aria-label="Investor name" value={dlg.name} onChange={(e) => set("name", e.target.value)} style={inp} /></label>
      <label style={lbl}>{L("邮箱", "Email", "البريد الإلكتروني")}<input aria-label="Investor email" type="email" value={dlg.email} disabled={locked} onChange={(e) => set("email", e.target.value)} style={{ ...inp, background: locked ? "#F4F6F8" : "#fff", color: locked ? C.muted : C.ink }} /></label>
      {locked ? box("#E8F0FB", "#1D4E89", L("此邮箱是投资人的登录账号，这里不能更改。如必须更改，请联系 Leap。", "This email is their sign-in, so it can't be changed here. Ask LEAP if it must change.", "هذا البريد هو حساب دخوله، لذلك لا يمكن تغييره هنا. تواصل مع LEAP إذا لزم تغييره."))
        : box(C.amberBg, C.amber, L("更改邮箱会向新地址发送新的邀请，旧链接失效。", "Changing the email sends a new invitation to the new address; the old link stops working.", "تغيير البريد يرسل دعوة جديدة للعنوان الجديد ويتوقف الرابط القديم."))}
    </>;
    ok = dlg.name.trim().length > 0; label = L("保存", "Save", "حفظ");
    action = () => onDo({ action: "edit", name: dlg.name.trim(), ...(locked ? {} : { email: dlg.email.trim() }) });
  } else if (dlg.kind === "shares") {
    const n = Number(dlg.shares);
    const valid = Number.isInteger(n) && n >= p.minShares && n <= room;
    title = L(`更改 ${x.name} 的份额`, `Change ${x.name}'s shares`, `تغيير حصص ${x.name}`);
    content = <>
      <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>{L("目前", "Now", "الآن")} {x.shares} · {fmt(x.shares * p.shareValue)} {p.currency} · {((x.shares / p.totalShares) * p.investorProfitPct).toFixed(2)}%</div>
      <label style={lbl}>{L("新的份额", "New number of shares", "عدد الحصص الجديد")} <span style={{ fontWeight: 400, color: C.muted }}>({p.minShares}–{room})</span><input aria-label="New shares" type="number" min={p.minShares} max={room} value={dlg.shares} onChange={(e) => set("shares", e.target.value)} style={inp} /></label>
      {box(valid ? C.greenBg : C.redBg, valid ? C.green : C.red, `${dlg.shares || 0} ${L("份", "shares", "حصة")} = ${fmt((n || 0) * p.shareValue)} ${p.currency} · ${(((n || 0) / p.totalShares) * p.investorProfitPct).toFixed(2)}% ${L("净利润", "of the net profit", "من صافي الربح")}`)}
      <label style={lbl}>{L("原因（Leap 和投资人可见）", "Why (LEAP and the investor read this)", "السبب (يقرؤه LEAP والمستثمر)")}<textarea aria-label="Reason" rows={2} value={dlg.reason} onChange={(e) => set("reason", e.target.value)} style={area} /></label>
      {box(C.amberBg, C.amber, L("Leap 批准前不会有任何变化。", "Nothing changes until LEAP approves.", "لا يتغير شيء حتى يوافق LEAP."))}
    </>;
    ok = valid && n !== x.shares && dlg.reason.trim().length >= 4; label = L("发送给 Leap", "Send to LEAP", "إرسال إلى LEAP");
    action = () => onDo({ action: "shares", shares: n, reason: dlg.reason.trim() });
  } else if (dlg.kind === "pause") {
    title = L(`暂停 ${x.name} 的访问？`, `Pause ${x.name}'s access?`, `إيقاف وصول ${x.name} مؤقتاً؟`);
    content = <>
      {box("#E8F0FB", "#1D4E89", L(`在您恢复之前，对方无法打开投资人账户。其 ${x.shares} 份额和利润份额保留。`, `They can't open their investor account until you resume it. Their ${x.shares} shares and their share of the profit stay theirs.`, `لن يتمكن من فتح حسابه حتى تستأنف الوصول. تبقى حصصه (${x.shares}) ونصيبه من الربح له.`))}
      <label style={lbl}>{L("给对方的留言（可选，邮件发送）", "Message to them (optional, sent by email)", "رسالة له (اختياري، تُرسل بالبريد)")}<textarea aria-label="Message" rows={2} value={dlg.message} onChange={(e) => set("message", e.target.value)} style={area} /></label>
    </>;
    label = L("暂停访问", "Pause access", "إيقاف مؤقت"); action = () => onDo({ action: "pause", message: dlg.message.trim() });
  } else if (dlg.kind === "stop") {
    title = L(`停止 ${x.name} 的访问？`, `Stop ${x.name}'s access?`, `إنهاء وصول ${x.name}؟`); danger = true;
    content = <>
      {box(C.redBg, C.red, L(`对方退出项目：不能再登录，其 ${x.shares} 份额释放给他人。请先在 Leap 之外与对方结清款项。`, `They leave the project: they can't sign in any more and their ${x.shares} shares become free for others. Settle their money with them first (outside LEAP).`, `يخرج من المشروع: لن يستطيع الدخول وتتحرر حصصه (${x.shares}) لغيره. سوِّ حسابه المالي معه أولاً (خارج LEAP).`))}
      <label style={lbl}>{L("原因（Leap 和投资人可见）", "Reason (LEAP and the investor read this)", "السبب (يقرؤه LEAP والمستثمر)")}<textarea aria-label="Reason" rows={2} value={dlg.reason} onChange={(e) => set("reason", e.target.value)} style={area} /></label>
    </>;
    ok = dlg.reason.trim().length >= 4; label = L("停止访问", "Stop access", "إنهاء الوصول"); action = () => onDo({ action: "stop", reason: dlg.reason.trim() });
  } else {
    const invited = x.status === "invited";
    title = invited ? L(`取消并删除 ${x.name}？`, `Cancel and remove ${x.name}?`, `إلغاء وحذف ${x.name}؟`) : L(`删除 ${x.name}？`, `Remove ${x.name}?`, `حذف ${x.name}؟`); danger = true;
    content = <>
      {box(C.redBg, C.red, invited ? L("邀请链接失效，该行消失。", "The invitation link stops working and the row disappears.", "يتوقف رابط الدعوة ويختفي السطر.")
        : L("其登录将关闭、份额释放，并从您的列表中消失。用于测试或错误；真实投资人退出请用“停止访问”。", "Their sign-in is closed, their shares are freed and the row disappears from your list. Use this for a test or a mistake; for a real investor who leaves, use Stop access.", "يُغلق دخوله وتتحرر حصصه ويختفي من قائمتك. استخدمه لتجربة أو خطأ؛ أما المستثمر الحقيقي الذي يخرج فاستخدم «إنهاء الوصول»."))}
      {!invited && <label style={lbl}>{L("输入姓名以确认", "Type the name to confirm", "اكتب الاسم للتأكيد")}<input aria-label="Confirm name" placeholder={x.name} value={dlg.confirm} onChange={(e) => set("confirm", e.target.value)} style={inp} /></label>}
      <div style={{ fontSize: 12.5, color: C.muted, marginTop: 10 }}>{L("Leap 保留记录。", "LEAP keeps the record of what happened.", "يحتفظ LEAP بسجل ما حدث.")}</div>
    </>;
    ok = invited || dlg.confirm.trim() === x.name; label = L("删除", "Remove", "حذف"); action = () => onDo({ action: "remove", confirm: dlg.confirm.trim() });
  }
  return (
    <div role="dialog" aria-modal="true" aria-label={title} data-testid="investor-dialog" onClick={(e) => { if (e.target === e.currentTarget) setDlg(null); }} style={{ position: "fixed", inset: 0, background: "rgba(11,49,70,.45)", display: "grid", placeItems: "center", padding: 16, zIndex: 50 }}>
      <div dir={lang === "ar" ? "rtl" : "ltr"} style={{ ...font, background: "#fff", borderRadius: 16, width: "min(480px, 100%)", padding: "20px 22px", maxHeight: "92vh", overflow: "auto", boxSizing: "border-box" }}>
        <div style={{ fontSize: 18, fontWeight: 800 }}>{title}</div>
        {content}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18, flexWrap: "wrap" }}>
          <button type="button" style={btn(false)} onClick={() => setDlg(null)}>{L("取消", "Cancel", "إلغاء")}</button>
          <button type="button" data-testid="dialog-ok" disabled={!ok || busy} onClick={action} style={{ ...btn(!danger), ...(danger ? { background: C.red, color: "#fff", border: "none" } : {}), opacity: !ok || busy ? 0.45 : 1 }}>{label}</button>
        </div>
      </div>
    </div>
  );
}
