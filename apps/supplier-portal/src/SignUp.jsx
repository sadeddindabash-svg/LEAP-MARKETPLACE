import React, { useEffect, useMemo, useState } from "react";
import { API_BASE_URL, login } from "./auth";
import { useLang } from "./langContext";
import { apiMessage } from "./serverMessages";

import { tx, tt, withLangs, localeOf, nextLangLabel } from "./i18n";
import LangChips from "./components/LangChips";      // patch-lang-currency-fixes
// patch-supplier-signup: a new supplier makes its own account (Chinese / English), confirms its email with a 6-digit code, then is
// signed in (the portal then asks for two-step sign-in, as for everyone). Its products stay hidden until Leap approves the company.
const COPY = withLangs({
  zh: {
    title: "注册供应商账户", intro: "向 40 个国家的买家销售汽车配件。免费加入。",
    company: "公司名称", country: "国家/地区", choose: "请选择", contact: "联系人", email: "邮箱", phone: "手机 / 微信（选填）",
    password: "密码（至少 12 个字符）", password2: "再次输入密码", agree: "我已阅读并同意", agreement: "《供应商协议》",
    create: "注册", creating: "正在注册…", back: "已有账户？返回登录", mismatch: "两次输入的密码不一致。",
    codeTitle: "验证邮箱", codeText: (e, m) => `我们已向 ${e} 发送 6 位验证码，${m} 分钟内有效。请查看收件箱和垃圾邮件。`,
    confirm: "确认", confirming: "正在确认…", resend: "重新发送验证码", resent: "已发送新的验证码。", wait: (s) => `${s} 秒后可重新发送`, wrongEmail: "邮箱填错了？返回修改",
    pausedTitle: "Leap 暂不接受来自该国家/地区的供应商。", pausedText: "请留下邮箱，开放后我们会把注册链接发给您。", notify: "开放时通知我", notifying: "正在提交…",
    notified: "谢谢！开放注册后我们会发邮件通知您。",
  },
  en: {
    title: "Create a supplier account", intro: "Sell car parts to buyers in 40 countries. Free to join.",
    company: "Company name", country: "Country / region", choose: "Choose", contact: "Contact name", email: "Email", phone: "Phone / WeChat (optional)",
    password: "Password (at least 12 characters)", password2: "Password again", agree: "I have read and agree to the", agreement: "Supplier Agreement",
    create: "Create account", creating: "Creating…", back: "Already have an account? Sign in", mismatch: "The two passwords are not the same.",
    codeTitle: "Check your email", codeText: (e, m) => `We sent a 6-digit code to ${e}. It is valid for ${m} minutes. Look in the inbox and in spam.`,
    confirm: "Confirm", confirming: "Confirming…", resend: "Send a new code", resent: "A new code is on its way.", wait: (s) => `New code possible in ${s} s`, wrongEmail: "Wrong email? Go back",
    pausedTitle: "Leap is not accepting suppliers from this country yet.", pausedText: "Leave your email and we will send you the sign-up link when we open.", notify: "Notify me when you open", notifying: "Sending…",
    notified: "Thank you! We will email you when sign-ups open for your country.",
  },
});
// patch-supplier-countries: every country and territory (ISO 3166). The English name is what is saved; the Chinese name comes from the
// browser (Intl.DisplayNames). The usual supplier countries are listed first.
const COUNTRY_LIST = [
  ["AF","Afghanistan"],["AX","Åland Islands"],["AL","Albania"],["DZ","Algeria"],["AS","American Samoa"],["AD","Andorra"],["AO","Angola"],["AI","Anguilla"],["AQ","Antarctica"],["AG","Antigua and Barbuda"],
  ["AR","Argentina"],["AM","Armenia"],["AW","Aruba"],["AU","Australia"],["AT","Austria"],["AZ","Azerbaijan"],["BS","Bahamas"],["BH","Bahrain"],["BD","Bangladesh"],["BB","Barbados"],
  ["BY","Belarus"],["BE","Belgium"],["BZ","Belize"],["BJ","Benin"],["BM","Bermuda"],["BT","Bhutan"],["BO","Bolivia"],["BQ","Caribbean Netherlands"],["BA","Bosnia and Herzegovina"],["BW","Botswana"],
  ["BV","Bouvet Island"],["BR","Brazil"],["IO","British Indian Ocean Territory"],["BN","Brunei"],["BG","Bulgaria"],["BF","Burkina Faso"],["BI","Burundi"],["CV","Cape Verde"],["KH","Cambodia"],["CM","Cameroon"],
  ["CA","Canada"],["KY","Cayman Islands"],["CF","Central African Republic"],["TD","Chad"],["CL","Chile"],["CN","China"],["CX","Christmas Island"],["CC","Cocos (Keeling) Islands"],["CO","Colombia"],["KM","Comoros"],
  ["CG","Congo"],["CD","DR Congo"],["CK","Cook Islands"],["CR","Costa Rica"],["CI","Côte d'Ivoire"],["HR","Croatia"],["CU","Cuba"],["CW","Curaçao"],["CY","Cyprus"],["CZ","Czech Republic"],
  ["DK","Denmark"],["DJ","Djibouti"],["DM","Dominica"],["DO","Dominican Republic"],["EC","Ecuador"],["EG","Egypt"],["SV","El Salvador"],["GQ","Equatorial Guinea"],["ER","Eritrea"],["EE","Estonia"],
  ["SZ","Eswatini"],["ET","Ethiopia"],["FK","Falkland Islands"],["FO","Faroe Islands"],["FJ","Fiji"],["FI","Finland"],["FR","France"],["GF","French Guiana"],["PF","French Polynesia"],["TF","French Southern Territories"],
  ["GA","Gabon"],["GM","Gambia"],["GE","Georgia"],["DE","Germany"],["GH","Ghana"],["GI","Gibraltar"],["GR","Greece"],["GL","Greenland"],["GD","Grenada"],["GP","Guadeloupe"],
  ["GU","Guam"],["GT","Guatemala"],["GG","Guernsey"],["GN","Guinea"],["GW","Guinea-Bissau"],["GY","Guyana"],["HT","Haiti"],["HM","Heard and McDonald Islands"],["VA","Vatican City"],["HN","Honduras"],
  ["HK","Hong Kong"],["HU","Hungary"],["IS","Iceland"],["IN","India"],["ID","Indonesia"],["IR","Iran"],["IQ","Iraq"],["IE","Ireland"],["IM","Isle of Man"],["IL","Israel"],
  ["IT","Italy"],["JM","Jamaica"],["JP","Japan"],["JE","Jersey"],["JO","Jordan"],["KZ","Kazakhstan"],["KE","Kenya"],["KI","Kiribati"],["KP","North Korea"],["KR","South Korea"],
  ["XK","Kosovo"],["KW","Kuwait"],["KG","Kyrgyzstan"],["LA","Laos"],["LV","Latvia"],["LB","Lebanon"],["LS","Lesotho"],["LR","Liberia"],["LY","Libya"],["LI","Liechtenstein"],
  ["LT","Lithuania"],["LU","Luxembourg"],["MO","Macau"],["MG","Madagascar"],["MW","Malawi"],["MY","Malaysia"],["MV","Maldives"],["ML","Mali"],["MT","Malta"],["MH","Marshall Islands"],
  ["MQ","Martinique"],["MR","Mauritania"],["MU","Mauritius"],["YT","Mayotte"],["MX","Mexico"],["FM","Micronesia"],["MD","Moldova"],["MC","Monaco"],["MN","Mongolia"],["ME","Montenegro"],
  ["MS","Montserrat"],["MA","Morocco"],["MZ","Mozambique"],["MM","Myanmar"],["NA","Namibia"],["NR","Nauru"],["NP","Nepal"],["NL","Netherlands"],["NC","New Caledonia"],["NZ","New Zealand"],
  ["NI","Nicaragua"],["NE","Niger"],["NG","Nigeria"],["NU","Niue"],["NF","Norfolk Island"],["MK","North Macedonia"],["MP","Northern Mariana Islands"],["NO","Norway"],["OM","Oman"],["PK","Pakistan"],
  ["PW","Palau"],["PS","Palestine"],["PA","Panama"],["PG","Papua New Guinea"],["PY","Paraguay"],["PE","Peru"],["PH","Philippines"],["PN","Pitcairn Islands"],["PL","Poland"],["PT","Portugal"],
  ["PR","Puerto Rico"],["QA","Qatar"],["RE","Réunion"],["RO","Romania"],["RU","Russia"],["RW","Rwanda"],["BL","Saint Barthélemy"],["SH","Saint Helena"],["KN","Saint Kitts and Nevis"],["LC","Saint Lucia"],
  ["MF","Saint Martin"],["PM","Saint Pierre and Miquelon"],["VC","Saint Vincent and the Grenadines"],["WS","Samoa"],["SM","San Marino"],["ST","São Tomé and Príncipe"],["SA","Saudi Arabia"],["SN","Senegal"],["RS","Serbia"],["SC","Seychelles"],
  ["SL","Sierra Leone"],["SG","Singapore"],["SX","Sint Maarten"],["SK","Slovakia"],["SI","Slovenia"],["SB","Solomon Islands"],["SO","Somalia"],["ZA","South Africa"],["GS","South Georgia and South Sandwich Islands"],["SS","South Sudan"],
  ["ES","Spain"],["LK","Sri Lanka"],["SD","Sudan"],["SR","Suriname"],["SJ","Svalbard and Jan Mayen"],["SE","Sweden"],["CH","Switzerland"],["SY","Syria"],["TW","Taiwan"],["TJ","Tajikistan"],
  ["TZ","Tanzania"],["TH","Thailand"],["TL","Timor-Leste"],["TG","Togo"],["TK","Tokelau"],["TO","Tonga"],["TT","Trinidad and Tobago"],["TN","Tunisia"],["TR","Turkey"],["TM","Turkmenistan"],
  ["TC","Turks and Caicos Islands"],["TV","Tuvalu"],["UG","Uganda"],["UA","Ukraine"],["AE","United Arab Emirates"],["GB","United Kingdom"],["US","United States"],["UM","U.S. Outlying Islands"],["UY","Uruguay"],["UZ","Uzbekistan"],
  ["VU","Vanuatu"],["VE","Venezuela"],["VN","Vietnam"],["VG","British Virgin Islands"],["VI","U.S. Virgin Islands"],["WF","Wallis and Futuna"],["EH","Western Sahara"],["YE","Yemen"],["ZM","Zambia"],["ZW","Zimbabwe"],
];
const COMMON_COUNTRIES = ["CN", "HK", "TW", "JP", "KR", "TH", "MY", "IN", "TR", "AE", "SA", "JO", "DE", "IT", "US"];
/** [{ en, label }] in the chosen language: the common ones first, then all the others in alphabetical order. */
function countryOptions(lang) {
  let zhName = null;
  const ZH = { HK: "中国香港", MO: "中国澳门", TW: "中国台湾" };
  try { const dn = new Intl.DisplayNames(["zh-Hans"], { type: "region" }); zhName = (code) => ZH[code] || dn.of(code); } catch { /* an old browser: English only */ }
  // patch-i18n-2: Turkish (and later Arabic) names from the browser, the English one beside them
  if (lang !== "zh" && lang !== "en") { try { const dl = new Intl.DisplayNames([localeOf(lang)], { type: "region" }); zhName = (code) => dl.of(code); } catch { zhName = null; } }
  const label = ([code, en]) => (lang !== "en" && zhName ? `${zhName(code)} · ${en}` : en);
  const byCode = new Map(COUNTRY_LIST.map((c) => [c[0], c]));
  const common = COMMON_COUNTRIES.map((code) => byCode.get(code)).map((c) => ({ en: c[1], label: label(c) }));
  const rest = COUNTRY_LIST.filter((c) => !COMMON_COUNTRIES.includes(c[0])).map((c) => ({ en: c[1], label: label(c), key: lang !== "en" && zhName ? zhName(c[0]) : c[1] }))
    .sort((a, b) => a.key.localeCompare(b.key, lang === "zh" ? "zh-Hans-u-co-pinyin" : localeOf(lang)));
  return { common, rest };
}
const S = {
  page: { display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", background: "radial-gradient(circle at 20% 10%, #1F5574, #0B3146 45%, #07202F)", padding: 16 },
  card: { width: 420, maxWidth: "100%", background: "#FFFFFF", border: "1px solid #07202F", borderRadius: 16, padding: 28, boxShadow: "0 16px 40px rgba(0,0,0,0.35)", boxSizing: "border-box" },
  title: { fontSize: 22, fontWeight: 800, color: "#0B3146", marginBottom: 4 },
  hint: { fontSize: 12.5, color: "#6B7280", lineHeight: 1.5, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: 700, color: "#6B7280", display: "block", margin: "10px 0 5px" },
  input: { width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid #E4E6EA", fontSize: 13, fontFamily: "inherit", background: "#fff" },
  btn: (busy) => ({ width: "100%", marginTop: 16, padding: "11px 16px", borderRadius: 8, border: "none", background: busy ? "#D1D5DB" : "#F9B317", color: "#0B3146", fontWeight: 800, fontSize: 14, cursor: busy ? "default" : "pointer", fontFamily: "inherit" }),
  link: { background: "none", border: "none", color: "#0B3146", fontWeight: 700, fontSize: 12.5, textDecoration: "underline", cursor: "pointer", padding: 0, fontFamily: "inherit" },
  error: { background: "#FBE7E5", color: "#C0362C", fontSize: 12.5, padding: "8px 10px", borderRadius: 8, marginTop: 12 },
  ok: { background: "#E3F4EA", color: "#1E7A4F", fontSize: 12.5, padding: "8px 10px", borderRadius: 8, marginTop: 12 },
};

async function post(path, body) {
  const response = await fetch(`${API_BASE_URL}/supplier-signup${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let data = {};
  try { data = await response.json(); } catch { /* empty */ }
  if (!response.ok) { const err = new Error(apiMessage(data.error || `Request failed (${response.status})`)); err.code = data.code; throw err; }
  return data;
}

/** startWithCode: { email, password } when an unconfirmed supplier tried to sign in: the code step opens straight away. */
export default function SignUp({ onBack, onSignedIn, startWithCode = null }) {
  const { lang, toggle } = useLang();
  const c = COPY[lang] || COPY.en;
  const font = { fontFamily: tx(lang, "'Noto Sans SC', sans-serif", "'Inter', sans-serif") };
  const [form, setForm] = useState({ companyName: "", country: "", contactName: "", email: startWithCode?.email || "", phone: "", password: startWithCode?.password || "", password2: "", agree: false });
  const [step, setStep] = useState(startWithCode ? "code" : "form");
  const countries = useMemo(() => countryOptions(lang), [lang]);      // patch-supplier-countries
  const [minutes, setMinutes] = useState(30);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [, tick] = useState(0);
  // patch-supplier-emails: countries whose sign-ups Leap has paused (Turkey until its bank account is ready): they join a waiting list
  const [openInfo, setOpenInfo] = useState({ paused: [], countryCurrency: {} });
  const [waitlisted, setWaitlisted] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`${API_BASE_URL}/supplier-signup/open`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (live && d && Array.isArray(d.paused)) setOpenInfo({ paused: d.paused, countryCurrency: d.countryCurrency || {} }); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const countryPaused = !!form.country && openInfo.paused.includes(openInfo.countryCurrency[form.country] || "CNY");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const waitLeft = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));
  useEffect(() => {      // the "new code in .. s" countdown
    if (!waitUntil) return undefined;
    const id = setInterval(() => { tick((n) => n + 1); if (Date.now() >= waitUntil) clearInterval(id); }, 1000);
    return () => clearInterval(id);
  }, [waitUntil]);

  const create = async (e) => {
    e.preventDefault(); setError(null);
    if (form.password !== form.password2) return setError(c.mismatch);
    setBusy(true);
    try {
      const r = await post("", { ...form, lang });
      setMinutes(r.codeMinutes || 30); setStep("code"); setWaitUntil(Date.now() + 60000);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const joinWaitlist = async (e) => {
    e.preventDefault(); setError(null); setBusy(true);
    try { await post("", { waitlist: true, companyName: form.companyName, country: form.country, email: form.email, lang }); setWaitlisted(true); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const confirm = async (e) => {
    e.preventDefault(); setError(null); setBusy(true);
    try {
      await post("/verify", { email: form.email, code });
      if (form.password) {
        const data = await login(form.email, form.password);
        if (data.token && data.user) return onSignedIn(data.token, data.user);
      }
      onBack(form.email);      // confirmed: sign in with the password (when the page was reopened, it is not kept)
    } catch (err) { setError(err.message); setBusy(false); }
  };
  // opened from the sign-in page: the first code may have expired, so a new one is sent straight away (at most one a minute)
  useEffect(() => {
    if (!startWithCode) return;
    post("/resend", { email: startWithCode.email }).then(() => setWaitUntil(Date.now() + 60000)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const resend = async () => {
    setError(null); setNote(null);
    try { await post("/resend", { email: form.email }); setNote(c.resent); setWaitUntil(Date.now() + 60000); } catch (err) { setError(err.message); }
  };

  const langButton = (
    <LangChips style={{ float: "inline-end" }} />
  );

  if (step === "code") {
    return (
      <div style={{ ...S.page, ...font }}>
        <form onSubmit={confirm} style={S.card} data-testid="supplier-signup-code">
          {langButton}
          <div style={S.title}>{c.codeTitle}</div>
          <div style={S.hint}>{c.codeText(form.email, minutes)}</div>
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" aria-label={c.codeTitle}
            style={{ ...S.input, fontSize: 24, letterSpacing: 8, textAlign: "center", fontWeight: 800 }} />
          {error && <div style={S.error} role="alert">{error}</div>}
          {note && <div style={S.ok}>{note}</div>}
          <button type="submit" disabled={busy || code.length !== 6} style={S.btn(busy || code.length !== 6)}>{busy ? c.confirming : c.confirm}</button>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, gap: 10, flexWrap: "wrap" }}>
            {waitLeft > 0 ? <span style={{ fontSize: 12.5, color: "#6B7280" }}>{c.wait(waitLeft)}</span> : <button type="button" onClick={resend} style={S.link}>{c.resend}</button>}
            <button type="button" onClick={() => (startWithCode ? onBack(form.email) : setStep("form"))} style={S.link}>{c.wrongEmail}</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div style={{ ...S.page, ...font }}>
      <form onSubmit={countryPaused ? joinWaitlist : create} style={S.card} data-testid="supplier-signup">
        {langButton}
        <div style={S.title}>{c.title}</div>
        <div style={S.hint}>{c.intro}</div>
        <label style={S.label} htmlFor="su-company">{c.company}</label>
        <input id="su-company" required value={form.companyName} onChange={set("companyName")} style={S.input} autoComplete="organization" />
        <label style={S.label} htmlFor="su-country">{c.country}</label>
        <select id="su-country" required value={form.country} onChange={set("country")} style={S.input}>
          <option value="">{c.choose}</option>
          <optgroup label={tx(lang, "常用", "Common")}>
            {countries.common.map((o) => <option key={o.en} value={o.en}>{o.label}</option>)}
          </optgroup>
          <optgroup label={tx(lang, "全部国家和地区", "All countries and regions")}>
            {countries.rest.map((o) => <option key={o.en} value={o.en}>{o.label}</option>)}
          </optgroup>
        </select>
        {countryPaused && (
          <div data-testid="signup-paused">
            <div style={{ background: "#FDF3DC", borderInlineStart: "4px solid #F9B317", borderRadius: 10, padding: "12px 14px", fontSize: 13, lineHeight: 1.55, color: "#33414F", marginTop: 12 }}>
              <b>{c.pausedTitle}</b><br />{c.pausedText}
            </div>
            <label style={S.label} htmlFor="su-wl-email">{c.email}</label>
            <input id="su-wl-email" type="email" required value={form.email} onChange={set("email")} style={S.input} autoComplete="email" />
            {error && <div style={S.error} role="alert">{error}</div>}
            {waitlisted ? <div style={S.ok} role="status">{c.notified}</div>
              : <button type="submit" disabled={busy} style={S.btn(busy)}>{busy ? c.notifying : c.notify}</button>}
            <div style={{ textAlign: "center", marginTop: 14 }}><button type="button" onClick={() => onBack(null)} style={S.link}>{c.back}</button></div>
          </div>
        )}
        {!countryPaused && <>
        <label style={S.label} htmlFor="su-contact">{c.contact}</label>
        <input id="su-contact" required value={form.contactName} onChange={set("contactName")} style={S.input} autoComplete="name" />
        <label style={S.label} htmlFor="su-email">{c.email}</label>
        <input id="su-email" type="email" required value={form.email} onChange={set("email")} style={S.input} autoComplete="email" />
        <label style={S.label} htmlFor="su-phone">{c.phone}</label>
        <input id="su-phone" value={form.phone} onChange={set("phone")} style={S.input} autoComplete="tel" />
        <label style={S.label} htmlFor="su-pw">{c.password}</label>
        <input id="su-pw" type="password" required minLength={12} value={form.password} onChange={set("password")} style={S.input} autoComplete="new-password" />
        <label style={S.label} htmlFor="su-pw2">{c.password2}</label>
        <input id="su-pw2" type="password" required minLength={12} value={form.password2} onChange={set("password2")} style={S.input} autoComplete="new-password" />
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 14, fontSize: 12.5, color: "#33414F", cursor: "pointer" }}>
          <input type="checkbox" checked={form.agree} onChange={set("agree")} style={{ marginTop: 2 }} />
          <span>{c.agree} <a href="/supplier-agreement.html" target="_blank" rel="noopener noreferrer" style={{ color: "#0B3146", fontWeight: 700 }}>{c.agreement}</a></span>
        </label>
        {error && <div style={S.error} role="alert">{error}</div>}
        <button type="submit" disabled={busy || !form.agree} style={S.btn(busy || !form.agree)}>{busy ? c.creating : c.create}</button>
        <div style={{ textAlign: "center", marginTop: 14 }}><button type="button" onClick={() => onBack(null)} style={S.link}>{c.back}</button></div>
        </>}
      </form>
    </div>
  );
}
