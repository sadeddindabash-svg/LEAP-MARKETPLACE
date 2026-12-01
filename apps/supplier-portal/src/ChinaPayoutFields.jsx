import React, { useEffect, useState } from "react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken, uploadProductImage } from "./auth";
import { moneyCurrency } from "./money";
import { tx } from "./i18n";

// patch-china-payouts (migration 178): suppliers paid in yuan give Leap BOTH ways to pay them: the bank account (with the Chinese details:
// company or personal account, branch 开户支行, bank code 联行号) and their Alipay (account, the real name on it, the payment code 收款码).
// Leap pays by bank transfer or Alipay. Finance also lists the payouts paid that way, with the bank / Alipay reference and the receipt.
const say = (lang, zh, en, trS, ar) => (lang === "tr" ? trS : lang === "ar" ? ar : tx(lang, zh, en));
export const isChinaSupplier = () => moneyCurrency() === "CNY";
export const pickCn = (m) => ({
  accountType: (m && m.accountType) || "", branchName: (m && m.branchName) || "", bankCode: (m && m.bankCode) || "",
  alipayAccount: (m && m.alipayAccount) || "", alipayName: (m && m.alipayName) || "", alipayQrUrl: (m && m.alipayQrUrl) || "",
});
/** What is missing before a supplier paid in yuan can save (null = all there). */
export function cnMissing(cn, lang) {
  if (!cn.accountType) return say(lang, "请选择账户类型：对公或个人。", "Choose the account type: company or personal.", "Hesap türünü seçin: şirket veya şahsi.", "اختر نوع الحساب: شركة أو شخصي.");
  if (!cn.alipayAccount || !cn.alipayName || !cn.alipayQrUrl) return say(lang, "请填写支付宝账号、支付宝实名，并上传支付宝收款码。", "Add your Alipay account, the real name on it, and upload your Alipay payment code (收款码).", "Alipay hesabınızı, üzerindeki gerçek adı ekleyin ve Alipay ödeme kodunuzu (收款码) yükleyin.", "أضف حساب Alipay والاسم الحقيقي عليه، وارفع رمز الدفع (收款码).");
  return null;
}
const fileUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : `${API_BASE_URL}${u}`);
const input = { padding: "8px 11px", borderRadius: 8, border: `1px solid ${C.line}`, fontSize: 13, width: "100%", boxSizing: "border-box" };

export function ChinaFields({ value, onChange }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const [up, setUp] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const upload = async (file) => {
    if (!file) return;
    setUp(true); setErr(null);
    try { const { url } = await uploadProductImage(getStoredToken(), file); onChange({ ...value, alipayQrUrl: url }); }
    catch (e) { setErr(e.message); } finally { setUp(false); }
  };
  const seg = (k, label) => (
    <button type="button" key={k} onClick={() => onChange({ ...value, accountType: k })}
      style={{ ...font, flex: 1, padding: "7px 8px", border: 0, fontSize: 12, fontWeight: 800, cursor: "pointer", background: value.accountType === k ? C.navy : "#fff", color: value.accountType === k ? "#fff" : C.navy }}>{label}</button>
  );
  return (
    <div data-testid="china-payout-fields" style={{ ...font, display: "flex", flexDirection: "column", gap: 10 }}>
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.muted, marginBottom: 4 }}>{say(lang, "账户类型", "Account type", "Hesap türü", "نوع الحساب")}</div>
        <div style={{ display: "flex", border: `1px solid ${C.line}`, borderRadius: 8, overflow: "hidden" }}>
          {seg("company", say(lang, "对公账户", "Company account", "Şirket hesabı", "حساب شركة"))}
          {seg("personal", say(lang, "个人账户", "Personal account", "Şahsi hesap", "حساب شخصي"))}
        </div>
        {value.accountType === "personal" && <div style={{ fontSize: 11, color: C.amberInk, marginTop: 4 }}>{say(lang, "个人账户须为营业执照上的法定代表人本人。", "A personal account must be in the name of the legal representative on your business license.", "Şahsi hesap, ticaret sicilinizdeki yasal temsilcinin adına olmalıdır.", "يجب أن يكون الحساب الشخصي باسم الممثل القانوني في رخصتك.")}</div>}
      </div>
      <input placeholder={say(lang, "开户支行（例如：招商银行广州白云支行）", "Branch (开户支行)", "Şube (开户支行)", "الفرع (开户支行)")} value={value.branchName} onChange={set("branchName")} style={input} />
      <input placeholder={say(lang, "联行号（选填）", "Bank code 联行号 (optional)", "Banka kodu 联行号 (isteğe bağlı)", "رمز البنك 联行号 (اختياري)")} value={value.bankCode} onChange={set("bankCode")} inputMode="numeric" style={input} />
      <div style={{ marginTop: 4, paddingTop: 10, borderTop: `1px dashed ${C.line}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 800, color: "#1677FF", marginBottom: 6 }}>
          <i style={{ width: 18, height: 18, borderRadius: 5, background: "#1677FF", color: "#fff", display: "grid", placeItems: "center", fontStyle: "normal", fontSize: 11 }}>支</i>
          {say(lang, "支付宝收款", "Alipay", "Alipay", "Alipay")}
        </div>
        <div style={{ fontSize: 11.5, color: C.muted, marginBottom: 8 }}>{say(lang, "Leap 可以通过银行转账或支付宝付款给您，两者都需要填写。", "Leap pays you by bank transfer or Alipay, so both are needed.", "Leap size banka havalesi veya Alipay ile öder; ikisi de gereklidir.", "تدفع لك Leap بالتحويل البنكي أو Alipay، لذا كلاهما مطلوب.")}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input placeholder={say(lang, "支付宝账号（手机号或邮箱）", "Alipay account (phone or email)", "Alipay hesabı (telefon veya e-posta)", "حساب Alipay (هاتف أو بريد)")} value={value.alipayAccount} onChange={set("alipayAccount")} style={input} />
          <input placeholder={say(lang, "支付宝实名（公司名或法定代表人）", "Real name on Alipay (company or legal representative)", "Alipay'deki gerçek ad (şirket veya yasal temsilci)", "الاسم الحقيقي على Alipay (الشركة أو الممثل القانوني)")} value={value.alipayName} onChange={set("alipayName")} style={input} />
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {value.alipayQrUrl
              ? <img src={fileUrl(value.alipayQrUrl)} alt="" style={{ width: 72, height: 72, objectFit: "contain", border: `1px solid ${C.line}`, borderRadius: 8, background: "#fff" }} />
              : <span style={{ width: 72, height: 72, borderRadius: 8, border: `2px dashed ${C.line}`, display: "grid", placeItems: "center", fontSize: 22, color: C.muted }}>▦</span>}
            <label style={{ ...font, padding: "7px 12px", borderRadius: 8, border: `1px solid #B7D4FF`, color: "#1677FF", fontSize: 12, fontWeight: 800, cursor: up ? "default" : "pointer" }}>
              {up ? "…" : value.alipayQrUrl ? say(lang, "更换收款码", "Change the payment code", "Ödeme kodunu değiştir", "تغيير رمز الدفع") : say(lang, "上传支付宝收款码", "Upload your Alipay payment code (收款码)", "Alipay ödeme kodunu (收款码) yükle", "ارفع رمز الدفع في Alipay (收款码)")}
              <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files && e.target.files[0])} />
            </label>
          </div>
          <div style={{ fontSize: 11, color: C.muted }}>{say(lang, "在支付宝 App：首页 › 收钱 › 保存图片。", "In the Alipay app: Home › 收钱 (Receive) › save the picture.", "Alipay uygulamasında: Ana sayfa › 收钱 (Para al) › resmi kaydedin.", "في تطبيق Alipay: الرئيسية › 收钱 (استلام) › احفظ الصورة.")}</div>
          {err && <div style={{ fontSize: 12, color: C.red }}>{err}</div>}
        </div>
      </div>
    </div>
  );
}

/** The Chinese details and the Alipay under the account in use (Finance > Payout account). */
export function ChinaSummary({ m }) {
  const { lang } = useLang();
  if (!m || !(m.branchName || m.accountType || m.alipayAccount)) {
    return isChinaSupplier() && m
      ? <div data-testid="china-alipay-missing" style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: C.amberBg, color: C.amberInk, fontSize: 12, fontWeight: 700 }}>{say(lang, "请点击“编辑”添加支付宝收款信息，Leap 可通过支付宝付款给您。", "Click Edit to add your Alipay, so Leap can also pay you by Alipay.", "Leap'in size Alipay ile de ödeyebilmesi için Düzenle'ye tıklayıp Alipay'inizi ekleyin.", "اضغط تعديل لإضافة Alipay حتى تتمكن Leap من الدفع لك عبره أيضاً.")}</div>
      : null;
  }
  return (
    <div style={{ marginTop: 6, fontSize: 12, color: C.muted, lineHeight: 1.6 }}>
      {(m.accountType || m.branchName) && <div>{m.accountType === "personal" ? say(lang, "个人账户", "Personal account", "Şahsi hesap", "حساب شخصي") : m.accountType === "company" ? say(lang, "对公账户", "Company account", "Şirket hesabı", "حساب شركة") : ""}{m.branchName ? ` · ${m.branchName}` : ""}{m.bankCode ? ` · 联行号 ${m.bankCode}` : ""}</div>}
      {m.alipayAccount && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
          <i style={{ width: 18, height: 18, borderRadius: 5, background: "#1677FF", color: "#fff", display: "grid", placeItems: "center", fontStyle: "normal", fontSize: 11, flex: "none" }}>支</i>
          <span style={{ color: C.navy, fontWeight: 700 }}>{m.alipayAccount}</span><span>· {m.alipayName}</span>
          {m.alipayQrUrl && <img src={fileUrl(m.alipayQrUrl)} alt="" style={{ width: 28, height: 28, objectFit: "contain", border: `1px solid ${C.line}`, borderRadius: 5, marginInlineStart: "auto" }} />}
        </div>
      )}
    </div>
  );
}

/** Finance: the payouts paid by bank transfer or Alipay, with the reference and the receipt. Hidden when there are none. */
export function PayoutReceipts() {
  const { lang } = useLang();
  const font = useBodyFont();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    fetch(`${API_BASE_URL}/china-payouts/me/receipts`, { headers: { Authorization: `Bearer ${getStoredToken()}` } })
      .then((r) => (r.ok ? r.json() : [])).then((x) => setRows(Array.isArray(x) ? x : [])).catch(() => {});
  }, []);
  if (!rows.length) return null;
  const day = (at) => new Date(at).toLocaleDateString(lang === "zh" ? "zh-CN" : lang === "ar" ? "ar" : lang === "tr" ? "tr-TR" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <div data-testid="payout-receipts" style={{ ...font, background: "#fff", borderRadius: 14, borderTop: `4px solid ${C.navy}`, padding: "14px 16px", boxShadow: "0 1px 2px rgba(11,49,70,0.06), 0 4px 12px rgba(11,49,70,0.06)" }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: C.navy, marginBottom: 8 }}>{say(lang, "付款回单", "Payment receipts", "Ödeme dekontları", "إيصالات الدفع")}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map((r) => (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "8px 10px", borderRadius: 10, background: "#F7F9FB" }}>
            <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "2px 9px", background: C.gaugeBg, color: C.gaugeInk }}>✓ {say(lang, "已付款", "Paid", "Ödendi", "مدفوع")}</span>
            <b style={{ fontFamily: "'JetBrains Mono', monospace", color: C.navy }}>¥{Number(r.amount).toFixed(2)}</b>
            <span style={{ fontSize: 12, color: r.method === "alipay" ? "#1677FF" : C.navy, fontWeight: 800 }}>{r.method === "alipay" ? "支付宝 Alipay" : say(lang, "银行转账", "Bank transfer", "Banka havalesi", "تحويل بنكي")}</span>
            <span style={{ fontSize: 12, color: C.muted }}>{r.to} · {day(r.paidAt)}</span>
            <span style={{ fontSize: 12 }}>{r.method === "alipay" ? say(lang, "转账单号", "Transfer no.", "Transfer no.", "رقم التحويل") : say(lang, "流水号", "Reference", "Referans", "المرجع")} <b style={{ fontFamily: "'JetBrains Mono', monospace" }}>{r.reference}</b></span>
            {r.receiptUrl && <a href={fileUrl(r.receiptUrl)} target="_blank" rel="noreferrer" style={{ marginInlineStart: "auto", fontSize: 12, fontWeight: 800, color: C.torque }}>{say(lang, "查看回单", "View receipt", "Dekontu gör", "عرض الإيصال")}</a>}
          </div>
        ))}
      </div>
    </div>
  );
}
