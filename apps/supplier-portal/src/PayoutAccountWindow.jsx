// patch-payout-window: Finance › Payout account opens in a window over the page (full screen on a phone), design B confirmed with the person via
// mockup: every field has a label, and a supplier paid in yuan fills two tabs, "1 · Bank account" and "2 · Alipay 支付宝" (both are needed).
// The same window adds the first account and changes it later. Esc or ✕ closes it; Save stays at the bottom.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ChevronLeft, Landmark, Check } from "lucide-react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { tx } from "./i18n";
import { useScreen } from "./responsive";
import { API_BASE_URL, getStoredToken, uploadProductImage } from "./auth";

const say = (lang, zh, en, trS, ar) => (lang === "tr" ? trS : lang === "ar" ? ar : tx(lang, zh, en));
const fileUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
const ALI = "#1677FF";

function Field({ label, required, optional, full, children }) {
  const font = useBodyFont();
  return (
    <label style={{ ...font, display: "flex", flexDirection: "column", gap: 5, minWidth: 0, gridColumn: full ? "1 / -1" : undefined }}>
      <span style={{ fontSize: 11.5, fontWeight: 800, color: C.muted }}>{label}{required && <span style={{ color: C.red, marginInlineStart: 3 }}>*</span>}{optional && <span style={{ fontWeight: 600, color: "#9AA1AC", marginInlineStart: 4 }}>{optional}</span>}</span>
      {children}
    </label>
  );
}
const inputStyle = (mono) => ({ height: 42, boxSizing: "border-box", width: "100%", border: `1px solid ${C.line}`, borderRadius: 10, padding: "0 12px", fontSize: 14, background: "#fff", color: C.ink, ...(mono ? { fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.02em" } : {}) });

export default function PayoutAccountWindow({ isNew, china, bankName, setBankName, accountNumber, setAccountNumber, accountHolderName, setAccountHolderName, cn, setCn, locked, errorMessage, isSaving, onSave, onClose }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const phone = useScreen() === "phone";
  const [tab, setTab] = useState(1);
  const [up, setUp] = useState(false);
  const [upErr, setUpErr] = useState(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // a missing Alipay detail sends the supplier to the Alipay tab, a missing bank detail to the bank tab
  useEffect(() => {
    if (!china || !errorMessage) return;
    const bankDone = bankName.trim() && accountNumber.trim() && accountHolderName.trim() && cn.accountType;
    setTab(bankDone ? 2 : 1);
  }, [errorMessage]); // eslint-disable-line react-hooks/exhaustive-deps
  const setC = (k) => (e) => setCn({ ...cn, [k]: e.target.value });
  const upload = async (file) => {
    if (!file) return;
    setUp(true); setUpErr(null);
    try { const { url } = await uploadProductImage(getStoredToken(), file); setCn({ ...cn, alipayQrUrl: url }); }
    catch (e) { setUpErr(e.message); } finally { setUp(false); }
  };
  const bankOk = Boolean(bankName.trim() && accountNumber.trim() && accountHolderName.trim() && (!china || cn.accountType));
  const aliOk = Boolean(cn.alipayAccount && cn.alipayName && cn.alipayQrUrl);
  const title = isNew ? say(lang, "添加收款账户", "Add payout account", "Ödeme hesabı ekle", "إضافة حساب الدفع") : say(lang, "收款账户", "Payout account", "Ödeme hesabı", "حساب الدفع");
  const subtitle = say(lang, "Leap 将款项打入此账户", "Where Leap sends your money", "Leap'in paranızı gönderdiği yer", "حيث يرسل Leap أموالك");
  const grid = { display: "grid", gridTemplateColumns: phone ? "1fr" : "1fr 1fr", gap: "10px 12px" };
  const section = (children) => <div style={{ background: "#fff", border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 16px" }}>{children}</div>;
  const secHead = (n, text, sub, color = C.navy) => (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 800, color }}><span style={{ width: 22, height: 22, borderRadius: "50%", background: color, color: color === ALI ? "#fff" : C.signal, display: "grid", placeItems: "center", fontSize: 11 }}>{n}</span>{text}</div>
      <div style={{ fontSize: 12, color: C.muted, margin: "2px 0 10px" }}>{sub}</div>
    </>
  );
  const seg = (k, label) => (
    <button type="button" key={k} onClick={() => setCn({ ...cn, accountType: k })} aria-pressed={cn.accountType === k}
      style={{ ...font, flex: 1, height: 40, border: 0, fontSize: 13, fontWeight: 800, cursor: "pointer", background: cn.accountType === k ? C.navy : "#fff", color: cn.accountType === k ? "#fff" : C.navy }}>{label}</button>
  );

  const bank = section(<>
    {secHead("1", say(lang, "银行账户", "Bank account", "Banka hesabı", "الحساب البنكي"), say(lang, "公司名下的账户，或法定代表人本人的账户。", "The account in your company's name, or the legal representative's.", "Şirketiniz adına veya yasal temsilci adına olan hesap.", "الحساب باسم شركتك أو باسم الممثل القانوني."))}
    <div style={grid}>
      {china && (
        <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 800, color: C.muted }}>{say(lang, "账户类型", "Account type", "Hesap türü", "نوع الحساب")}<span style={{ color: C.red, marginInlineStart: 3 }}>*</span></span>
          <div data-testid="payout-account-type" style={{ display: "flex", border: `1px solid ${C.line}`, borderRadius: 10, overflow: "hidden" }}>
            {seg("company", say(lang, "对公账户", "对公 · Company account", "Şirket hesabı", "حساب شركة"))}
            {seg("personal", say(lang, "个人账户", "个人 · Personal account", "Şahsi hesap", "حساب شخصي"))}
          </div>
          {cn.accountType === "personal" && <div style={{ fontSize: 11.5, color: C.amberInk }}>{say(lang, "个人账户须为营业执照上的法定代表人本人。", "A personal account must be in the name of the legal representative on your business license.", "Şahsi hesap, ticaret sicilindeki yasal temsilci adına olmalıdır.", "يجب أن يكون الحساب الشخصي باسم الممثل القانوني في رخصتك التجارية.")}</div>}
        </div>
      )}
      <Field label={say(lang, "银行名称", "Bank name", "Banka adı", "اسم البنك")} required><input data-testid="payout-bank-name" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder={china ? "招商银行" : ""} style={inputStyle()} /></Field>
      {china
        ? <Field label={say(lang, "开户支行", "Branch 开户支行", "Şube 开户支行", "الفرع 开户支行")}><input value={cn.branchName} onChange={setC("branchName")} placeholder={say(lang, "例如：广州白云支行", "e.g. Guangzhou Baiyun branch", "ör. Guangzhou Baiyun şubesi", "مثلًا فرع قوانغتشو بايون")} style={inputStyle()} /></Field>
        : <span />}
      <Field label={say(lang, "账号", "Account number", "Hesap numarası", "رقم الحساب")} required full><input data-testid="payout-account-number" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} inputMode={china ? "numeric" : undefined} style={inputStyle(true)} /></Field>
      <Field label={say(lang, "账户持有人姓名", "Account holder name", "Hesap sahibinin adı", "اسم صاحب الحساب")} required full={!china}><input data-testid="payout-holder" value={accountHolderName} onChange={(e) => setAccountHolderName(e.target.value)} style={inputStyle()} /></Field>
      {china && <Field label={say(lang, "联行号", "Bank code 联行号", "Banka kodu 联行号", "رمز البنك 联行号")} optional={say(lang, "（选填）", "(optional)", "(isteğe bağlı)", "(اختياري)")}><input value={cn.bankCode} onChange={setC("bankCode")} inputMode="numeric" style={inputStyle(true)} /></Field>}
    </div>
  </>);

  const alipay = section(<>
    {secHead("支", say(lang, "支付宝收款", "Alipay 支付宝", "Alipay 支付宝", "Alipay 支付宝"), say(lang, "Leap 可以通过银行转账或支付宝付款给您，两者都需要填写。", "Leap pays you by bank transfer or Alipay, so both are needed.", "Leap size banka havalesi veya Alipay ile öder, bu yüzden ikisi de gereklidir.", "يدفع لك Leap بالتحويل البنكي أو Alipay، لذلك كلاهما مطلوب."), ALI)}
    <div style={grid}>
      <Field label={say(lang, "支付宝账号", "Alipay account", "Alipay hesabı", "حساب Alipay")} required><input data-testid="payout-alipay-account" value={cn.alipayAccount} onChange={setC("alipayAccount")} placeholder={say(lang, "手机号或邮箱", "Phone or email", "Telefon veya e-posta", "هاتف أو بريد")} style={inputStyle()} /></Field>
      <Field label={say(lang, "支付宝实名", "Real name on Alipay", "Alipay'deki gerçek ad", "الاسم الحقيقي على Alipay")} required><input data-testid="payout-alipay-name" value={cn.alipayName} onChange={setC("alipayName")} placeholder={say(lang, "公司名或法定代表人", "Company or legal representative", "Şirket veya yasal temsilci", "الشركة أو الممثل القانوني")} style={inputStyle()} /></Field>
      <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 5 }}>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: C.muted }}>{say(lang, "收款码", "Payment code 收款码", "Ödeme kodu 收款码", "رمز الدفع 收款码")}<span style={{ color: C.red, marginInlineStart: 3 }}>*</span></span>
        <div style={{ display: "flex", gap: 12, alignItems: "center", padding: 10, border: "1.5px dashed #B7D4FF", borderRadius: 12, background: "#F5F9FF" }}>
          {cn.alipayQrUrl
            ? <img data-testid="payout-alipay-qr" src={fileUrl(cn.alipayQrUrl)} alt="" style={{ width: 76, height: 76, objectFit: "contain", borderRadius: 10, background: "#fff", border: `1px solid ${C.line}`, flex: "none" }} />
            : <span style={{ width: 76, height: 76, borderRadius: 10, background: "#fff", border: `1px solid ${C.line}`, display: "grid", placeItems: "center", color: C.muted, fontSize: 26, flex: "none" }}>▦</span>}
          <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5, minWidth: 0 }}>
            <b style={{ display: "block", color: C.ink, fontSize: 13 }}>{say(lang, "您的支付宝收款码", "Your Alipay payment code", "Alipay ödeme kodunuz", "رمز الدفع في Alipay")}</b>
            {say(lang, "在支付宝 App：首页 › 收钱 › 保存图片，然后在这里上传。", "In the Alipay app: Home › 收钱 (Receive) › save the picture, then upload it here.", "Alipay uygulamasında: Ana sayfa › 收钱 (Para al) › resmi kaydedin, sonra buraya yükleyin.", "في تطبيق Alipay: الرئيسية › 收钱 (استلام) › احفظ الصورة، ثم ارفعها هنا.")}
            <div><label style={{ ...font, display: "inline-block", marginTop: 6, border: "1px solid #B7D4FF", color: ALI, background: "#fff", borderRadius: 9, padding: "6px 12px", fontWeight: 800, fontSize: 12.5, cursor: up ? "default" : "pointer" }}>
              {up ? "…" : cn.alipayQrUrl ? say(lang, "更换图片", "Change the picture", "Resmi değiştir", "تغيير الصورة") : say(lang, "上传图片", "Upload the picture", "Resmi yükle", "رفع الصورة")}
              <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files && e.target.files[0])} />
            </label></div>
          </div>
        </div>
        {upErr && <div style={{ fontSize: 12, color: C.red }}>{upErr}</div>}
      </div>
    </div>
  </>);

  const tabBtn = (n, label, ok) => (
    <button type="button" data-testid={`payout-tab-${n}`} aria-pressed={tab === n} onClick={() => setTab(n)}
      style={{ ...font, flex: 1, border: `1px solid ${C.line}`, borderBottom: "none", background: "#fff", borderRadius: "12px 12px 0 0", padding: "11px 8px", fontWeight: 800, fontSize: 13, color: tab === n ? C.navy : C.muted, boxShadow: tab === n ? `inset 0 3px 0 ${C.signal}` : "none", cursor: "pointer", display: "flex", gap: 8, alignItems: "center", justifyContent: "center" }}>
      {label}{ok && <span style={{ width: 18, height: 18, borderRadius: "50%", background: C.gaugeBg, color: C.gaugeInk, display: "grid", placeItems: "center" }}><Check size={11} /></span>}
    </button>
  );

  return createPortal(
    <div data-testid="payout-edit-window" data-payout-edit={phone ? "phone" : "window"} role="dialog" aria-modal="true" aria-label={title}
      onMouseDown={(e) => { if (!phone && e.target === e.currentTarget) onClose(); }}
      style={phone ? { ...font, position: "fixed", inset: 0, zIndex: 1200, background: "#F7F9FB", display: "flex", flexDirection: "column", color: C.ink }
        : { ...font, position: "fixed", inset: 0, zIndex: 1200, background: "rgba(7,32,47,0.45)", display: "grid", placeItems: "center", padding: 16, color: C.ink }}>
      <style>{"[data-payout-edit] input:focus { outline: none; border-color: #0B3146 !important; box-shadow: 0 0 0 3px rgba(11,49,70,.1); } [data-payout-edit=phone] input { font-size: 16px !important; min-height: 44px; }"}</style>
      <div style={phone ? { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } : { width: 600, maxWidth: "100%", maxHeight: "calc(100vh - 32px)", display: "flex", flexDirection: "column", background: "#fff", borderRadius: 18, overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,.35)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: phone ? "12px 12px" : "16px 20px", background: `linear-gradient(120deg, ${C.navyDeep}, ${C.navy})`, color: "#fff" }}>
          {phone
            ? <button type="button" aria-label={tx(lang, "返回", "Back")} onClick={onClose} style={{ width: 36, height: 36, border: "none", background: "none", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}><ChevronLeft size={22} color="#fff" /></button>
            : <span style={{ width: 36, height: 36, borderRadius: 10, background: "rgba(248,177,27,.16)", display: "grid", placeItems: "center" }}><Landmark size={18} color={C.signal} /></span>}
          <div style={{ minWidth: 0 }}><b style={{ fontSize: 17 }}>{title}</b><span style={{ display: "block", fontSize: 12, color: "#b9c8d3", marginTop: 2 }}>{subtitle}</span></div>
          {!phone && <button type="button" aria-label={tx(lang, "关闭", "Close")} onClick={onClose} style={{ marginInlineStart: "auto", width: 34, height: 34, borderRadius: 9, border: "1px solid rgba(255,255,255,.25)", background: "transparent", display: "grid", placeItems: "center", cursor: "pointer" }}><X size={17} color="#fff" /></button>}
        </div>
        {china && <div style={{ display: "flex", gap: 6, padding: phone ? "12px 12px 0" : "12px 20px 0", background: "#F7F9FB" }}>
          {tabBtn(1, say(lang, "1 · 银行账户", "1 · Bank account", "1 · Banka hesabı", "1 · الحساب البنكي"), bankOk)}
          {tabBtn(2, say(lang, "2 · 支付宝", "2 · Alipay 支付宝", "2 · Alipay 支付宝", "2 · Alipay 支付宝"), aliOk)}
        </div>}
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: phone ? 12 : "16px 20px", background: "#F7F9FB", display: "flex", flexDirection: "column", gap: 14 }}>
          {locked && <div style={{ background: "#FFF4D6", color: C.amberInk, borderRadius: 10, padding: "9px 12px", fontSize: 12.5, lineHeight: 1.5, fontWeight: 600 }}>🔒 {say(lang, "更改账户需要 Leap 审核；在此之前结算款仍打入当前账户，我们也会发邮件通知您。", "A new account is checked by Leap first. Until then payouts go to the current account, and we email you.", "Yeni hesap önce Leap tarafından kontrol edilir. O zamana kadar ödemeler mevcut hesaba gider ve size e-posta göndeririz.", "يتحقق Leap من الحساب الجديد أولًا. حتى ذلك الحين تذهب المدفوعات إلى الحساب الحالي، وسنرسل لك بريدًا.")}</div>}
          {(!china || tab === 1) && bank}
          {china && tab === 2 && alipay}
        </div>
        {errorMessage && <div role="alert" style={{ padding: phone ? "8px 12px 0" : "8px 20px 0", background: "#fff", fontSize: 12.5, color: C.red, fontWeight: 600 }}>{errorMessage}</div>}
        <div style={{ display: "flex", gap: 10, alignItems: "center", padding: phone ? "10px 12px 18px" : "12px 20px", borderTop: errorMessage ? "none" : `1px solid ${C.line}`, background: "#fff" }}>
          {!phone && <span style={{ fontSize: 12, color: C.muted, marginInlineEnd: "auto" }}>{say(lang, "带 * 的都需要填写。", "All fields with * are needed.", "* işaretli alanlar gereklidir.", "الحقول التي عليها * مطلوبة.")}</span>}
          {!phone && <button type="button" data-testid="payout-cancel" onClick={onClose} style={{ ...font, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 13.5, cursor: "pointer", color: C.ink }}>{tx(lang, "取消", "Cancel")}</button>}
          {china && tab === 1 && !aliOk && bankOk
            ? <button type="button" data-testid="payout-next" onClick={() => setTab(2)} style={{ ...font, flex: phone ? 1 : "none", background: C.navy, color: "#fff", border: "none", borderRadius: 10, padding: "10px 20px", fontWeight: 900, fontSize: 13.5, cursor: "pointer" }}>{say(lang, "下一步：支付宝 ›", "Next: Alipay ›", "Sonraki: Alipay ›", "التالي: Alipay ›")}</button>
            : <button type="button" data-testid="payout-save" disabled={isSaving} onClick={onSave} style={{ ...font, flex: phone ? 1 : "none", background: isSaving ? "#D1D5DB" : C.signal, color: C.onSignal, border: "none", borderRadius: 10, padding: "10px 20px", fontWeight: 900, fontSize: 13.5, cursor: isSaving ? "default" : "pointer", boxShadow: isSaving ? "none" : "0 6px 16px rgba(248,177,27,.35)" }}>{isSaving ? "…" : say(lang, "保存账户", "Save account", "Hesabı kaydet", "حفظ الحساب")}</button>}
        </div>
      </div>
    </div>,
    document.body
  );
}
