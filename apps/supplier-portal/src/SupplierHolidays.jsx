// patch-supplier-holidays: Settings > Holidays (休假). The supplier adds the days they are closed (at least 3 days ahead, up to 30 days each),
// cancels one that has not started, or ends the current one early. Buyers can still order during a holiday: the delivery time they see includes
// the holiday days, and orders that arrive during it wait for the supplier (the time to accept starts when the holiday ends).
import React, { useEffect, useState } from "react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { useSupplier } from "./supplierContext";
import { getStoredToken, SessionExpiredError, API_BASE_URL } from "./auth";
import { tx, tt, localeOf } from "./i18n";

async function call(method, path, body) {
  const response = await fetch(`${API_BASE_URL}/supplier-holidays${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const err = new Error(data.error || `Request failed (${response.status})`); err.code = data.code; throw err; }
  return data;
}

const DAY = 24 * 3600 * 1000;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export default function SupplierHolidays() {
  const { lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ firstDay: "", lastDay: "", note: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);      // { id, kind: 'cancel' | 'end' }
  const L = (zh, en) => tx(lang, zh, en);
  const day = (iso, withYear = true) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });

  const ERR = {
    dates_required: L("请选择休假的第一天和最后一天。", "Choose the first and the last day of the holiday."),
    dates_order: L("最后一天不能早于第一天。", "The last day cannot be before the first day."),
    too_soon: (d) => L(tt`休假须至少提前 3 天设置。最早可以从 ${d} 开始。`, tt`A holiday must be set at least 3 days before it starts. The earliest first day is ${d}.`),
    too_long: L("每次休假最长 30 天。", "A holiday can be at most 30 days."),
    overlap: L("与另一个休假重叠或相连。请修改那一个。", "This overlaps or touches another holiday. Change that one instead."),
    too_many: L("最多可以设置 10 个未来的休假。", "You can have at most 10 upcoming holidays."),
    note_too_long: L("备注最多 200 个字符。", "The note can be at most 200 characters."),
    started: L("此休假已开始，请使用“提前结束休假”。", 'This holiday has already started. Use "End holiday now".'),
    not_active: L("此休假当前未在进行中。", "This holiday is not running now."),
  };
  const fail = (err) => {
    if (err instanceof SessionExpiredError) return onSessionExpired();
    const e = ERR[err.code];
    setError(typeof e === "function" ? e(data ? day(data.firstPossibleDay) : "") : e || err.message);
  };
  const load = () => call("GET", "/me").then((d) => { setData(d); }).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setError(null); };
  const len = form.firstDay && form.lastDay && form.lastDay >= form.firstDay ? daysBetween(form.firstDay, form.lastDay) + 1 : 0;
  const add = async () => {
    if (!form.firstDay || !form.lastDay) return setError(ERR.dates_required);
    if (form.lastDay < form.firstDay) return setError(ERR.dates_order);
    if (data && form.firstDay < data.firstPossibleDay) return setError(ERR.too_soon(day(data.firstPossibleDay)));
    if (len > 30) return setError(ERR.too_long);
    setBusy("add"); setError(null);
    try { setData(await call("POST", "/me", form)); setForm({ firstDay: "", lastDay: "", note: "" }); } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const act = async (h, kind) => {
    setBusy(h.id); setError(null); setConfirm(null);
    try { setData(await call(kind === "end" ? "POST" : "DELETE", kind === "end" ? `/me/${h.id}/end` : `/me/${h.id}`)); } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const label = { ...font, display: "block", fontSize: 11.5, fontWeight: 700, color: C.muted, margin: "0 0 6px" };
  const input = { ...font, width: "100%", border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 11px", fontSize: 13, outline: "none", boxSizing: "border-box", background: "#fff" };
  const btn = (primary, disabled) => ({ ...font, height: 36, padding: "0 16px", borderRadius: 8, border: primary ? "none" : `1px solid ${C.line}`, background: disabled ? "#D1D5DB" : primary ? C.signal : "#fff", color: primary ? C.onSignal : C.ink, fontSize: 13, fontWeight: 700, cursor: disabled ? "default" : "pointer", whiteSpace: "nowrap" });
  const TONE = { active: [C.redBg, C.redInk, L("休假中", "On holiday now")], upcoming: [C.amberBg, C.amberInk, L("即将开始", "Upcoming")], ended: ["#EEF0F3", C.muted, L("已结束", "Ended")] };
  const list = data ? data.holidays : [];
  const current = list.find((h) => h.status === "active");

  return (
    <div data-testid="supplier-holidays" style={{ display: "flex", flexDirection: "column" }}>
      {current && (
        <div data-testid="holiday-now" style={{ ...font, background: C.redBg, color: C.redInk, padding: "12px 18px", fontSize: 13, fontWeight: 700, borderBottom: `1px solid ${C.line}` }}>
          {L(tt`您正在休假，直到 ${day(current.lastDay)}（含）。期间收到的订单将在 ${day(current.reopensOn)} 开始计算接单时间。`, tt`You are on holiday until ${day(current.lastDay)} (included). Orders that arrive now wait for you: the time to accept them starts on ${day(current.reopensOn)}.`)}
        </div>
      )}
      <div style={{ padding: 18, borderBottom: `1px solid ${C.line}` }}>
        <p style={{ ...font, fontSize: 12.5, color: C.muted, margin: "0 0 14px", lineHeight: 1.6 }}>
          {L("设置您不能接单的日期（例如春节）。休假期间买家仍可下单，显示的送达时间会自动加上您的休假天数；这些订单在休假结束后才需要处理。休假须至少提前 3 天设置，每次最长 30 天。休假开始前收到的订单仍须按时处理。",
            "Set the days you cannot take orders (for example, Chinese New Year). Buyers can still order during your holiday: the delivery time they see includes your holiday days, and those orders wait until you are back. Set a holiday at least 3 days before it starts, up to 30 days each time. Orders received before it starts must still be handled on time.")}
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, alignItems: "end" }}>
          <div style={{ minWidth: 0 }}>
            <label style={label} htmlFor="hol-first">{L("第一天", "First day")}</label>
            <input id="hol-first" data-testid="holiday-first" type="date" value={form.firstDay} min={data ? data.firstPossibleDay : undefined} onChange={set("firstDay")} style={input} />
          </div>
          <div style={{ minWidth: 0 }}>
            <label style={label} htmlFor="hol-last">{L("最后一天", "Last day")}</label>
            <input id="hol-last" data-testid="holiday-last" type="date" value={form.lastDay} min={form.firstDay || (data ? data.firstPossibleDay : undefined)} max={form.firstDay ? addDays(form.firstDay, 29) : undefined} onChange={set("lastDay")} style={input} />
          </div>
          <div style={{ minWidth: 0 }}>
            <label style={label} htmlFor="hol-note">{L("备注（可选）", "Note (optional)")}</label>
            <input id="hol-note" data-testid="holiday-note" value={form.note} maxLength={200} placeholder={L("例如：春节", "e.g. Chinese New Year")} onChange={set("note")} style={input} />
          </div>
          <button type="button" data-testid="holiday-add" onClick={add} disabled={busy === "add" || !data} style={btn(true, busy === "add" || !data)}>
            {busy === "add" ? L("保存中…", "Saving…") : L("添加休假", "Add holiday")}
          </button>
        </div>
        <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 8, minHeight: 16 }}>
          {len > 0 && len <= 30 && (len === 1 ? L(tt`共 1 天 · ${day(addDays(form.lastDay, 1))} 恢复接单`, tt`1 day · back to taking orders on ${day(addDays(form.lastDay, 1))}`) : L(tt`共 ${len} 天 · ${day(addDays(form.lastDay, 1))} 恢复接单`, tt`${len} days · back to taking orders on ${day(addDays(form.lastDay, 1))}`))}
          {!len && data && L(tt`最早可以从 ${day(data.firstPossibleDay)} 开始`, tt`The earliest first day is ${day(data.firstPossibleDay)}`)}
        </div>
        {error && <div role="alert" style={{ ...font, fontSize: 12.5, color: C.red, marginTop: 6 }}>{error}</div>}
      </div>
      <div>
        {data && list.length === 0 && <div style={{ ...font, padding: 22, textAlign: "center", fontSize: 13, color: C.muted }}>{L("还没有设置休假。", "No holidays set yet.")}</div>}
        {!data && !error && <div style={{ ...font, padding: 22, textAlign: "center", fontSize: 13, color: C.muted }}>{L("加载中…", "Loading…")}</div>}
        {list.map((h) => {
          const [bg, ink, word] = TONE[h.status];
          const asking = confirm && confirm.id === h.id;
          return (
            <div key={h.id} data-testid={`holiday-${h.id}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 18px", borderBottom: `1px solid ${C.line}`, flexWrap: "wrap", opacity: h.status === "ended" ? 0.7 : 1 }}>
              <span style={{ ...font, fontSize: 11, fontWeight: 800, padding: "3px 9px", borderRadius: 999, background: bg, color: ink, whiteSpace: "nowrap" }}>{word}</span>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ ...font, fontSize: 13.5, fontWeight: 700, color: C.ink }}>{day(h.firstDay, false)} – {day(h.lastDay)} <span style={{ fontWeight: 600, color: C.muted }}>· {h.days === 1 ? L("1 天", "1 day") : L(tt`${h.days} 天`, tt`${h.days} days`)}</span></div>
                <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 2 }}>
                  {[h.note, h.status === "upcoming" ? (h.startsIn === 1 ? L("1 天后开始", "starts in 1 day") : L(tt`${h.startsIn} 天后开始`, tt`starts in ${h.startsIn} days`)) : null, h.status === "active" ? (h.daysLeft === 1 ? L("还剩 1 天", "1 day left") : L(tt`还剩 ${h.daysLeft} 天`, tt`${h.daysLeft} days left`)) : null, h.byLeap ? L("由 Leap 设置", "set by Leap") : null].filter(Boolean).join(" · ")}
                </div>
              </div>
              {h.status !== "ended" && !asking && (
                <button type="button" data-testid={`holiday-${h.status === "active" ? "end" : "cancel"}-${h.id}`} disabled={busy === h.id} onClick={() => setConfirm({ id: h.id, kind: h.status === "active" ? "end" : "cancel" })} style={btn(false, busy === h.id)}>
                  {h.status === "active" ? L("提前结束休假", "End holiday now") : L("取消此休假", "Cancel this holiday")}
                </button>
              )}
              {asking && (
                <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ ...font, fontSize: 12.5, fontWeight: 700, color: C.ink }}>{confirm.kind === "end" ? L("今天开始恢复接单？", "Take orders again from now?") : L("取消此休假？", "Cancel this holiday?")}</span>
                  <button type="button" data-testid={`holiday-confirm-${h.id}`} onClick={() => act(h, confirm.kind)} style={btn(true, false)}>{L("确定", "Yes")}</button>
                  <button type="button" onClick={() => setConfirm(null)} style={btn(false, false)}>{L("返回", "No")}</button>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
