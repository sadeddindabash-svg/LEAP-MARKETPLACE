"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/components/LocLink";
import { getAuthToken, useAuth } from "@/components/AuthProvider";
import { useLang } from "@/components/LangProvider";
import { useLocRouter } from "@/components/useLocRouter";
import { ApiError, deleteAccountSteps, fetchDeleteCheck, fetchLoyaltyStatus, type DeletionBlocker } from "@/lib/api";

// patch-storefront-delete-steps: deleting the account, the same steps as the app (confirmed with the person for the app):
//  1 What happens (what is erased, what is kept, why you are leaving), 2 Confirm (tick + type DELETE), 3 Verify (password, and the
//  authenticator code when two-factor sign-in is on), then "Your account has been deleted". While an order or a refund is still open,
//  only "Finish these first": the list, "You can come back…" and Back.

const W = {
  en: {
    title: "Delete account", s1: "What happens", s2: "Confirm", s3: "Verify",
    h1: "Before you delete your account", erase: "These are erased for good",
    e1: "Your name, email and phone", e2: "Addresses, garage, wishlist and saved searches", e3: "Your tier and its discount",
    keep: "Kept without your name", k1: "Past orders and invoices (required by law)",
    finish: "Finish these first", block_p: "Your account can't be deleted while you have orders or refunds that are still open.",
    back_later: "You can come back and delete your account once these are finished.", back: "Back",
    order_way: "Order {id} is on its way", order_prep: "Order {id} is being prepared", return_open: "Return for order {id} is still open",
    refund: "Refund for order {id} not paid yet", track: "Track", view: "View",
    why: "Why are you leaving? (optional)", r_cheaper_elsewhere: "I found parts cheaper elsewhere", r_slow_delivery: "Delivery took too long",
    r_no_longer_needed: "I don't need it any more", r_too_many_messages: "Too many messages", r_other: "Other", other_hint: "Tell us more (optional)",
    cont: "Continue", keepbtn: "Keep my account",
    h2: "This can't be undone", p2: "Once deleted, your account and its data can't be brought back, and you can't log in with this email again.",
    tick: "I understand this can't be undone", type: "Type DELETE to confirm",
    h3: "Confirm it's you", p3: "Enter your password to delete your account.", pw: "Password", code: "6-digit code from your authenticator app",
    show: "Show", hide: "Hide",
    del: "Delete my account", wrong_pw: "Incorrect password", wrong_code: "Incorrect authenticator code. Please try again.",
    need_code: "Enter the 6-digit code from your authenticator app.",
    failed: "Could not delete your account. Please try again.", load_failed: "Could not check your orders.", retry: "Try again",
    doneh: "Your account has been deleted", donep: "We're sorry to see you go. You can create a new account at any time.", home: "Back to home",
    loading: "Checking your orders…", signin: "Sign in to delete your account.", signin_btn: "Sign in",
  },
  ar: {
    title: "حذف الحساب", s1: "ماذا سيحدث", s2: "التأكيد", s3: "التحقق",
    h1: "قبل حذف حسابك", erase: "سيُحذف نهائياً",
    e1: "اسمك وبريدك ورقم هاتفك", e2: "العناوين والكراج والمفضلة وعمليات البحث المحفوظة", e3: "عضويتك وخصمها",
    keep: "يُحتفظ به بدون اسمك", k1: "الطلبات والفواتير السابقة (مطلوب قانونياً)",
    finish: "أكمل هذه أولاً", block_p: "لا يمكن حذف حسابك وما زالت لديك طلبات أو مبالغ مستردة مفتوحة.",
    back_later: "يمكنك العودة وحذف حسابك بعد إكمالها.", back: "رجوع",
    order_way: "الطلب {id} في الطريق", order_prep: "الطلب {id} قيد التجهيز", return_open: "إرجاع الطلب {id} ما زال مفتوحاً",
    refund: "استرداد الطلب {id} لم يُدفع بعد", track: "تتبع", view: "عرض",
    why: "لماذا تغادر؟ (اختياري)", r_cheaper_elsewhere: "وجدت قطعاً أرخص في مكان آخر", r_slow_delivery: "التوصيل استغرق وقتاً طويلاً",
    r_no_longer_needed: "لم أعد بحاجة إليه", r_too_many_messages: "رسائل كثيرة", r_other: "سبب آخر", other_hint: "أخبرنا أكثر (اختياري)",
    cont: "متابعة", keepbtn: "الإبقاء على حسابي",
    h2: "لا يمكن التراجع عن هذا", p2: "بعد الحذف لا يمكن استعادة حسابك أو بياناته، ولا يمكنك تسجيل الدخول بهذا البريد مرة أخرى.",
    tick: "أفهم أنه لا يمكن التراجع عن هذا", type: "اكتب حذف للتأكيد",
    h3: "تأكيد هويتك", p3: "أدخل كلمة المرور لحذف حسابك.", pw: "كلمة المرور", code: "رمز من 6 أرقام من تطبيق المصادقة",
    show: "إظهار", hide: "إخفاء",
    del: "حذف حسابي", wrong_pw: "كلمة المرور غير صحيحة", wrong_code: "رمز المصادقة غير صحيح. حاول مرة أخرى.",
    need_code: "أدخل الرمز المكون من 6 أرقام من تطبيق المصادقة.",
    failed: "تعذر حذف حسابك. حاول مرة أخرى.", load_failed: "تعذر التحقق من طلباتك.", retry: "إعادة المحاولة",
    doneh: "تم حذف حسابك", donep: "يؤسفنا رحيلك. يمكنك إنشاء حساب جديد في أي وقت.", home: "العودة إلى الرئيسية",
    loading: "جارٍ التحقق من طلباتك…", signin: "سجّل الدخول لحذف حسابك.", signin_btn: "تسجيل الدخول",
  },
} as const;
type Key = keyof typeof W.en;
const REASONS = ["cheaper_elsewhere", "slow_delivery", "no_longer_needed", "too_many_messages", "other"] as const;

const btn = "flex min-h-12 w-full items-center justify-center rounded-[12px] px-5 text-[15px] font-extrabold disabled:cursor-not-allowed";
const input = "min-h-12 w-full rounded-[12px] border border-line bg-white px-4 text-[15px] text-ink outline-none focus:border-navy";

export default function DeleteAccountPage() {
  const lang = useLang();
  const L = W[lang === "ar" ? "ar" : "en"];
  const tx = (k: Key, id?: string) => (id === undefined ? L[k] : L[k].replace("{id}", id));
  const { user, isLoading, logout } = useAuth();
  const router = useLocRouter();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [blockers, setBlockers] = useState<DeletionBlocker[]>([]);
  const [twoFactor, setTwoFactor] = useState(false);
  const [tierLine, setTierLine] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    const token = getAuthToken();
    if (!token) return;
    setLoading(true); setLoadFailed(false);
    try {
      const check = await fetchDeleteCheck(token);
      setBlockers(Array.isArray(check.blockers) ? check.blockers : []);
      setTwoFactor(check.twoFactorEnabled === true);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
    try {
      const status = await fetchLoyaltyStatus(token);
      const tier = status.currentTier;
      if (tier) {
        const name = (lang === "ar" && tier.nameAr) || tier.name;
        const pct = Number(tier.discountPercentage) || 0;
        setTierLine(pct > 0 ? (lang === "ar" ? `عضويتك ${name} وخصم ${pct}%` : `Your ${name} tier and its ${pct}% discount`) : (lang === "ar" ? `عضويتك ${name}` : `Your ${name} tier`));
      }
    } catch { /* the general line stays */ }
  }, [lang]);

  useEffect(() => { if (user) load(); }, [user, load]);

  const typedOk = typed.trim().toUpperCase() === "DELETE" || typed.trim() === "حذف";
  const canGo = step === 0 ? !loading && !loadFailed && blockers.length === 0
    : step === 1 ? understood && typedOk
    : !busy && password.length > 0 && (!twoFactor || code.trim().length === 6);

  const remove = async () => {
    const token = getAuthToken();
    if (!token || !password) return;
    setBusy(true); setError(null);
    try {
      await deleteAccountSteps(token, password, { code: twoFactor ? code.trim() : undefined, reason: reason ?? undefined, note: reason === "other" ? note.trim() : undefined });
      setDone(true);
    } catch (e) {
      if (e instanceof ApiError && e.code === "deletion_blocked") {
        setBlockers(e.blockers ?? []); setStep(0); setError(null);
      } else if (e instanceof ApiError && e.code === "two_factor_code_wrong") setError(tx("wrong_code"));
      else if (e instanceof ApiError && e.code === "two_factor_code_required") { setTwoFactor(true); setError(tx("need_code")); }
      else if (e instanceof ApiError && e.status === 401) setError(tx("wrong_pw"));
      else setError(tx("failed"));
    } finally {
      setBusy(false);
    }
  };

  const finish = () => { logout(); router.push("/"); };

  if (isLoading) return <div className="mx-auto max-w-xl px-4 py-10" aria-busy="true" />;
  if (done) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-14 text-center" data-testid="delete-done">
        <span className="grid size-[72px] place-items-center rounded-full bg-signal text-on-signal"><svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg></span>
        <h1 className="mt-5 text-2xl font-extrabold text-ink">{tx("doneh")}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{tx("donep")}</p>
        <button type="button" onClick={finish} className={`${btn} mt-8 max-w-sm bg-signal text-on-signal hover:bg-signal-dark`}>{tx("home")}</button>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-2xl font-extrabold text-navy">{tx("title")}</h1>
        <p className="mt-2 text-muted">{tx("signin")}</p>
        <Link href="/login?next=%2Faccount%2Fdelete" className="mt-5 inline-flex min-h-12 items-center rounded-[10px] bg-signal px-6 font-bold text-on-signal">{tx("signin_btn")}</Link>
      </div>
    );
  }

  // ---- while anything is open: only what to finish, and Back
  if (!loading && !loadFailed && blockers.length > 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10" data-testid="delete-blocked">
        <div className="flex flex-col items-center text-center">
          <span className="grid size-[60px] place-items-center rounded-full border border-[#efd6a3] bg-[#fbf0dc] text-[#8a5a12]"><svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l10 18H2zM12 10v5M12 18h.01" /></svg></span>
          <h1 className="mt-3 text-[22px] font-extrabold text-ink">{tx("finish")}</h1>
          <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{tx("block_p")}</p>
        </div>
        <ul className="mt-5 rounded-[14px] border border-[#efd6a3] bg-[#fbf0dc] px-4">
          {blockers.map((b, i) => {
            const isOrder = b.kind === "order";
            const id = String(isOrder ? b.id : b.orderId ?? "");
            const text = isOrder ? tx(b.shipped ? "order_way" : "order_prep", id) : tx(b.refundPending ? "refund" : "return_open", id);
            const href = isOrder ? `/orders/${encodeURIComponent(String(b.id))}/tracking` : `/returns/${encodeURIComponent(String(b.id))}`;
            return (
              <li key={`${b.kind}-${b.id}`} className={`flex items-center gap-3 py-3 ${i ? "border-t border-[#efd6a3]" : ""}`}>
                <span className="min-w-0 flex-1 text-[14.5px] text-ink">{text}</span>
                <Link href={href} className="text-[14px] font-extrabold text-navy underline decoration-signal decoration-2 underline-offset-4">{isOrder ? tx("track") : tx("view")}</Link>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 flex gap-2 text-[14px] leading-relaxed text-muted">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-1 flex-none"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
          {tx("back_later")}
        </p>
        <Link href="/account" className={`${btn} mt-6 bg-signal text-on-signal hover:bg-signal-dark`}>{tx("back")}</Link>
      </div>
    );
  }

  const labels: Key[] = ["s1", "s2", "s3"];
  return (
    <div className="mx-auto max-w-xl px-4 py-8" data-testid="delete-steps">
      <h1 className="sr-only">{tx("title")}</h1>
      {/* the step bar: done steps gold with a tick */}
      <ol className="mb-6 flex items-start justify-center" aria-label={tx("title")}>
        {labels.map((k, i) => (
          <li key={k} className="flex items-start" aria-current={i === step ? "step" : undefined}>
            <span className="flex w-24 flex-col items-center gap-1 text-center">
              <span className={`grid size-7 place-items-center rounded-full text-[13px] font-extrabold ${i <= step ? "bg-signal text-on-signal" : "bg-line text-muted"}`}>
                {i < step ? <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg> : i + 1}
              </span>
              <span className={`text-[12px] ${i === step ? "font-bold text-ink" : "text-muted"}`}>{tx(k)}</span>
            </span>
            {i < 2 && <span aria-hidden="true" className={`mt-3.5 h-0.5 w-8 ${i < step ? "bg-signal" : "bg-line"}`} />}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="grid gap-3">
          <h2 className="text-xl font-extrabold text-ink">{tx("h1")}</h2>
          {loading && <p className="text-sm text-muted">{tx("loading")}</p>}
          {loadFailed && <p className="flex items-center gap-3 text-sm font-semibold text-[#a12a21]">{tx("load_failed")}<button type="button" onClick={load} className="underline">{tx("retry")}</button></p>}
          <div className="rounded-[14px] border border-[#f3c9c5] bg-[#fdf2f1] p-4">
            <p className="text-[13px] font-extrabold uppercase tracking-wide text-[#a12a21]">{tx("erase")}</p>
            {[tx("e1"), tx("e2"), tierLine ?? tx("e3")].map((s) => <p key={s} className="mt-2 flex gap-2 text-[14.5px] text-ink"><span className="w-4 font-extrabold text-[#a12a21]">✕</span>{s}</p>)}
          </div>
          <div className="rounded-[14px] border border-line bg-white p-4">
            <p className="text-[13px] font-extrabold uppercase tracking-wide text-muted">{tx("keep")}</p>
            <p className="mt-2 flex gap-2 text-[14.5px] text-ink"><span className="w-4 font-extrabold text-[#13714b]">✓</span>{tx("k1")}</p>
          </div>
          <fieldset className="rounded-[14px] border border-line bg-white p-4">
            <legend className="px-1 text-[14px] font-bold text-ink">{tx("why")}</legend>
            {REASONS.map((r) => (
              <label key={r} className="flex min-h-10 cursor-pointer items-center gap-3 text-[14.5px] text-ink">
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-[18px] accent-navy" />
                {tx(`r_${r}` as Key)}
              </label>
            ))}
            {reason === "other" && <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} rows={2} placeholder={tx("other_hint")} className={`${input} mt-2 py-3`} />}
          </fieldset>
        </div>
      )}

      {step === 1 && (
        <div className="grid gap-3">
          <div className="flex flex-col items-center text-center">
            <span className="grid size-14 place-items-center rounded-full bg-[#fdf2f1] text-[28px] font-extrabold text-[#c0362c]">!</span>
            <h2 className="mt-3 text-xl font-extrabold text-ink">{tx("h2")}</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{tx("p2")}</p>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-[14px] border border-line bg-white p-4 text-[14.5px] text-ink">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="size-[18px] accent-navy" />
            {tx("tick")}
          </label>
          <label className="grid gap-1.5 text-[13.5px] font-bold text-ink">
            {tx("type")}
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={lang === "ar" ? "حذف" : "DELETE"} className={input} />
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="grid gap-3">
          <h2 className="text-xl font-extrabold text-ink">{tx("h3")}</h2>
          <p className="-mt-1 text-[14px] text-muted">{tx("p3")}</p>
          <label className="grid gap-1.5 text-[13.5px] font-bold text-ink">
            {tx("pw")}
            <span className="relative">
              <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={`${input} pe-20`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 end-3 text-[13px] font-bold text-navy">{showPassword ? tx("hide") : tx("show")}</button>
            </span>
          </label>
          {twoFactor && (
            <label className="grid gap-1.5 text-[13.5px] font-bold text-ink">
              {tx("code")}
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${input} tracking-[0.3em]`} />
            </label>
          )}
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-[14px] font-semibold text-[#a12a21]">{error}</p>}

      <div className="mt-6 grid gap-2">
        <button type="button" disabled={!canGo} data-testid="delete-primary"
          onClick={() => { if (step < 2) { setStep(step + 1); setError(null); } else remove(); }}
          className={`${btn} ${!canGo ? "bg-line text-muted" : step > 0 ? "bg-[#c0362c] text-white hover:bg-[#a12a21]" : "bg-signal text-on-signal hover:bg-signal-dark"}`}>
          {busy ? "…" : step === 2 ? tx("del") : tx("cont")}
        </button>
        <Link href="/account" className={`${btn} border border-line bg-white text-ink hover:bg-chalk`}>{tx("keepbtn")}</Link>
      </div>
    </div>
  );
}
