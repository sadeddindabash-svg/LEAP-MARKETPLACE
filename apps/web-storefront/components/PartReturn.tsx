"use client";

// patch-return-limits: on the order page, a part with a return shows the return's steps (Filed / Approved / Part received / Refunded /
// Completed) with "View return" and "Cancel return" (only while Leap has not decided), instead of "Request a return". A part that cannot be
// asked for again, a buyer whose returns are closed, the warning before the limit and "Leap checks first" are explained here too.
import { useState } from "react";
import Link from "@/components/LocLink";
import { useLang } from "@/components/LangProvider";
import { cancelReturnCase, type OrderWho, type PartReturnCase, type PartReturnNotice } from "@/lib/api";

const W = {
  en: {
    ret: "Return", filed: "Filed", approved: "Approved", received: "Part received", refunded: "Refunded", completed: "Completed", rejected: "Rejected",
    st: { awaiting: "Waiting for Leap", in_progress: "Leap is checking", approved: "Approved", rejected: "Rejected", completed: "Completed" } as Record<string, string>,
    view: "View return", cancel: "Cancel return", sure: "Cancel this return?", sureNote: "You can ask again for this part only a limited number of times.", keep: "Keep it", yes: "Yes, cancel it",
    cancelled: "Return cancelled.", again: (d: string) => `You can cancel a return again from ${d}. Need help now? Write to Leap from View return.`,
    noCancel: "This return cannot be cancelled here. Write to Leap from View return.", check: "Leap checks this return before it is accepted.",
    asked: "You already asked to return this part. If something is wrong with it, contact Leap support.",
    blocked: "Returns are closed on this account. If a part is wrong or damaged, contact Leap support.",
    warn: (n: number, choice: boolean, year: boolean) => `This would be your return number ${n}${choice ? " by your choice" : ""}${year ? " in 12 months" : ""}. From your next one, Leap checks each return before it is accepted, and may refuse it.${choice ? " Returns because the part was wrong or damaged are not counted." : ""}`,
    checkNote: (n: number, choice: boolean, year: boolean) => `Leap checks your returns before they are accepted, because you returned ${n} part(s)${choice ? " by choice" : ""}${year ? " in the last 12 months" : ""}. You can still ask; Leap answers within 48 hours.`,
  },
  ar: {
    ret: "إرجاع", filed: "تم الطلب", approved: "تمت الموافقة", received: "استلمنا القطعة", refunded: "تم الاسترداد", completed: "اكتمل", rejected: "مرفوض",
    st: { awaiting: "بانتظار Leap", in_progress: "Leap تراجع الطلب", approved: "تمت الموافقة", rejected: "مرفوض", completed: "اكتمل" } as Record<string, string>,
    view: "عرض الإرجاع", cancel: "إلغاء الإرجاع", sure: "إلغاء هذا الإرجاع؟", sureNote: "يمكنك طلب إرجاع هذه القطعة مرة أخرى لعدد محدود من المرات فقط.", keep: "إبقاء الطلب", yes: "نعم، ألغِه",
    cancelled: "تم إلغاء الإرجاع.", again: (d: string) => `يمكنك إلغاء إرجاع مرة أخرى ابتداءً من ${d}. تحتاج مساعدة الآن؟ راسل Leap من صفحة الإرجاع.`,
    noCancel: "لا يمكن إلغاء هذا الإرجاع هنا. راسل Leap من صفحة الإرجاع.", check: "تراجع Leap هذا الإرجاع قبل قبوله.",
    asked: "سبق أن طلبت إرجاع هذه القطعة. إذا كان بها خلل، تواصل مع دعم Leap.",
    blocked: "الإرجاع مغلق على هذا الحساب. إذا كانت القطعة خاطئة أو تالفة، تواصل مع دعم Leap.",
    warn: (n: number, choice: boolean, year: boolean) => `سيكون هذا الإرجاع رقم ${n}${choice ? " باختيارك" : ""}${year ? " خلال 12 شهرًا" : ""}. ابتداءً من الإرجاع التالي، تراجع Leap كل إرجاع قبل قبوله وقد ترفضه.${choice ? " لا تُحتسب الإرجاعات بسبب قطعة خاطئة أو تالفة." : ""}`,
    checkNote: (n: number, choice: boolean, year: boolean) => `تراجع Leap إرجاعاتك قبل قبولها، لأنك أرجعت ${n} قطعة${choice ? " باختيارك" : ""}${year ? " خلال آخر 12 شهرًا" : ""}. ما زال بإمكانك الطلب، وسترد Leap خلال 48 ساعة.`,
  },
};

const day = (lang: "en" | "ar", iso: string) => new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { day: "numeric", month: "short" }).format(new Date(iso));
const outline = "inline-flex min-h-10 items-center justify-center rounded-[10px] border-[1.5px] border-navy px-4 text-sm font-bold text-navy hover:bg-chalk disabled:opacity-50";
const danger = "inline-flex min-h-10 items-center justify-center rounded-[10px] border-[1.5px] border-[#a12a21] px-4 text-sm font-bold text-[#a12a21] hover:bg-[#fdf2f1] disabled:opacity-50";
const amber = "rounded-[10px] border border-[#f3d48a] bg-[#fff1d6] p-3 text-sm text-[#7a4e00]";
const red = "rounded-[10px] border border-[#f5b5ad] bg-[#fde4e1] p-3 text-sm text-[#a12a21]";

export default function PartReturn({ returnCase, notice, who, onChanged }: { returnCase?: PartReturnCase | null; notice?: PartReturnNotice | null; who: OrderWho; onChanged: () => void }) {
  const lang = useLang() === "ar" ? "ar" : "en";
  const w = W[lang];
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  if (!returnCase) {
    if (!notice) return null;
    const choice = notice.countMode !== "all"; const year = notice.period !== "life";
    const text = notice.kind === "asked_too_often" ? w.asked : notice.kind === "blocked" ? w.blocked
      : notice.kind === "warn" ? w.warn(notice.number ?? 0, choice, year) : w.checkNote(notice.counted ?? 0, choice, year);
    return <p data-testid="part-return-notice" className={`mt-4 ${notice.kind === "warn" ? amber : red}`}>{text}</p>;
  }

  const rc = returnCase;
  const rejected = rc.status === "rejected";
  const decided = ["approved", "completed"].includes(rc.status);
  const steps: { label: string; done: boolean; bad?: boolean }[] = [
    { label: w.filed, done: true },
    { label: w.approved, done: decided },
    ...(rc.sendBack !== false ? [{ label: w.received, done: Boolean(rc.receivedAt) }] : []),
    { label: w.refunded, done: Boolean(rc.refundedAt) || (decided && !(Number(rc.refundAmount) > 0)) },
    { label: rejected ? w.rejected : w.completed, done: rc.status === "completed", bad: rejected },
  ];
  const guestQuery = who.guestEmail ? `?guestEmail=${encodeURIComponent(who.guestEmail)}` : "";
  const doCancel = async () => {
    setBusy(true); setMsg(null);
    try { await cancelReturnCase(rc.id, who); setConfirm(false); setMsg({ kind: "ok", text: w.cancelled }); onChanged(); }
    catch (e) { setMsg({ kind: "error", text: e instanceof Error && e.message ? e.message : w.noCancel }); }
    finally { setBusy(false); }
  };
  return (
    <div data-testid="part-return" className="mt-4 rounded-[12px] border border-line bg-[#f7f9fb] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-extrabold text-navy">↩ {w.ret} <span className="font-plate" dir="ltr">{rc.id}</span></p>
        <span className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${rejected ? "bg-[#fde4e1] text-[#a12a21]" : rc.status === "completed" ? "bg-[#ddf5ea] text-[#0f6b47]" : "bg-[#fff1d6] text-[#7a4e00]"}`}>{w.st[rc.status] ?? rc.status}</span>
      </div>
      <ol className="flex items-start" aria-label={w.ret}>
        {steps.map((s, i) => (
          <li key={s.label} className="flex min-w-0 flex-1 flex-col items-start" aria-current={!s.done && (i === 0 || steps[i - 1].done) ? "step" : undefined}>
            <div className="flex w-full items-center">
              <span className={`grid size-6 flex-none place-items-center rounded-full text-xs font-extrabold ${s.bad ? "bg-[#a12a21] text-white" : s.done ? "bg-[#1e9d6b] text-white" : "border-[1.5px] border-[#c9cfd6] bg-white text-muted"}`}>{s.bad ? "✕" : s.done ? "✓" : i + 1}</span>
              {i < steps.length - 1 && <span className={`mx-1.5 h-0.5 flex-1 ${steps[i + 1].done ? "bg-[#1e9d6b]" : "bg-[#dfe3e8]"}`} />}
            </div>
            <span className={`mt-1.5 pe-1 text-xs font-bold leading-tight ${s.done || s.bad ? "text-ink" : "text-muted"}`}>{s.label}</span>
          </li>
        ))}
      </ol>
      {rc.needsCheck && ["awaiting", "in_progress"].includes(rc.status) && <p className={`mt-3 ${amber}`}>{w.check}</p>}
      {rc.cancelAgainAt && <p data-testid="cancel-again-at" className={`mt-3 ${amber}`}>{w.again(day(lang, rc.cancelAgainAt))}</p>}
      {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`mt-3 text-sm font-semibold ${msg.kind === "error" ? "text-[#a12a21]" : "text-[#0f6b49]"}`}>{msg.text}</p>}
      {confirm ? (
        <div role="alertdialog" aria-label={w.sure} className="mt-3 rounded-[10px] border border-[#e6b8b3] bg-[#fdf2f1] p-3">
          <p className="font-bold">{w.sure}</p>
          <p className="mb-3 text-sm text-muted">{w.sureNote}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={outline} disabled={busy} onClick={() => setConfirm(false)}>{w.keep}</button>
            <button type="button" className={danger} disabled={busy} onClick={doCancel}>{w.yes}</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {rc.canCancel && <button type="button" className={danger} disabled={busy} onClick={() => setConfirm(true)}>{w.cancel}</button>}
          {!rc.canCancel && !rc.cancelAgainAt && rc.cancelNotAllowed && <span className="self-center text-xs text-muted">{w.noCancel}</span>}
          <Link href={`/returns/${encodeURIComponent(rc.id)}${guestQuery}`} className={outline}>{w.view}</Link>
        </div>
      )}
    </div>
  );
}
