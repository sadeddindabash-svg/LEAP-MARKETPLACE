import React, { useEffect, useState } from "react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken } from "./auth";
import { tx, localeOf } from "./i18n";

// patch-supplier-gaps (migration 175): "Leap is hiring". The car models of the supplier's Main brands that buyers want and nobody (or almost
// nobody) sells on Leap: no supplier yet · few parts · missing categories, plus the models Leap marks as hiring. With the demand behind each
// (buyers with the car in their garage, searches naming it in 30 days, quote requests in 90 days), "Add parts for this model" (the product
// form with the brand and model chosen) and "I can supply this" (Leap is told). OpportunitiesBox is the small version on the dashboard.
const say = (lang, zh, en, tr, ar) => (lang === "tr" ? tr : lang === "ar" ? ar : tx(lang, zh, en));
async function api(method, path, body) {
  const r = await fetch(`${API_BASE_URL}/supplier-gaps${path}`, { method, headers: { Authorization: `Bearer ${getStoredToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}
const nameOf = (lang, x) => (lang === "zh" && x.nameZh) || (lang === "ar" && x.nameAr) || x.name;
const catName = (lang, c) => (c ? (lang === "zh" && c.nameZh) || (lang === "ar" && c.nameAr) || (lang === "tr" && c.nameTr) || c.nameEn : "");
const navyGrad = `linear-gradient(120deg, ${C.navyDeep}, ${C.navy} 60%, ${C.navySoft})`;

function useGaps() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = () => api("GET", "/me").then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  return { data, error, setData, reload: load };
}

// patch-overview-box-text: the dashboard turns the usual dark text (C.ink) white and the grey (C.muted) pale for its navy boxes; this box is
// white, so it uses its own navy and grey (the car names were invisible)
const INK = "#0B3146";
const MUTED = "#5B6470";
export function OpportunitiesBox({ onOpen, onPickBrands }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const { data } = useGaps();
  if (!data) return null;
  const shell = { ...font, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 13, padding: "12px 16px", boxShadow: "0 1px 2px rgba(11,49,70,0.06)" };
  if (!data.mainBrands.length) {
    return (
      <div data-testid="opportunities-box" style={{ ...shell, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", border: `2px dashed ${C.lineStrong}` }}>
        <div style={{ flex: "1 1 300px", fontSize: 13, color: MUTED }}><b style={{ color: INK }}>🔍 {say(lang, "Leap 正在寻找的车型", "Leap is looking for", "Leap'in aradığı modeller", "تبحث Leap عن")}</b><br />{say(lang, "选择您供应配件的汽车品牌，我们会告诉您买家需要哪些车型。", "Pick the car brands you sell parts for, and we'll show you which models buyers want.", "Parça sattığınız araç markalarını seçin, alıcıların hangi modelleri aradığını gösterelim.", "اختر ماركات السيارات التي تبيع قطعها، وسنريك الموديلات التي يطلبها المشترون.")}</div>
        <button type="button" onClick={onPickBrands} style={{ ...font, height: 34, padding: "0 14px", borderRadius: 9, border: "none", background: C.signal, color: C.onSignal, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>{say(lang, "选择主营品牌", "Pick my main brands", "Ana markalarımı seç", "اختر ماركاتي الرئيسية")}</button>
      </div>
    );
  }
  const top = data.brands.flatMap((b) => b.models.map((m) => ({ ...m, brandLabel: nameOf(lang, b) }))).slice(0, 3);
  if (!top.length) return null;
  return (
    <div data-testid="opportunities-box" style={shell}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <b style={{ fontSize: 14, color: INK }}>🔍 {say(lang, "Leap 正在寻找的车型", "Leap is looking for", "Leap'in aradığı modeller", "تبحث Leap عن")}</b>
        <button type="button" onClick={onOpen} style={{ ...font, marginInlineStart: "auto", border: "none", background: "none", color: C.torque, fontWeight: 800, fontSize: 12.5, cursor: "pointer" }}>{say(lang, `查看全部 ${data.totals.models} 个 →`, `See all ${data.totals.models} →`, `Tümünü gör (${data.totals.models}) →`, `عرض الكل (${data.totals.models}) ←`)}</button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
        {top.map((m) => (
          <div key={m.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
            <KindPill lang={lang} m={m} small />
            <span style={{ fontWeight: 700, color: INK }}>{m.brandLabel} {nameOf(lang, m)}</span>
            {m.demand.garage > 0 && <span style={{ color: MUTED }}>· {say(lang, `${m.demand.garage} 位买家`, `${m.demand.garage} buyers`, `${m.demand.garage} alıcı`, `${m.demand.garage} مشترٍ`)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

function KindPill({ lang, m, small = false }) {
  const pad = small ? "1px 8px" : "2px 9px";
  if (m.hiring) return <span style={{ display: "inline-flex", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: pad, background: C.signal, color: C.onSignal, whiteSpace: "nowrap" }}>★ {say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف")}</span>;
  const [text, bg, fg] = m.kind === "none" ? [say(lang, "暂无供应商", "No supplier yet", "Henüz tedarikçi yok", "لا يوجد مورد بعد"), C.redBg, C.redInk]
    : m.kind === "few" ? [say(lang, `配件很少 · ${m.parts}`, `Few parts · ${m.parts}`, `Az parça · ${m.parts}`, `قطع قليلة · ${m.parts}`), C.amberBg, C.amberInk]
    : [say(lang, "缺少类别", "Missing categories", "Eksik kategoriler", "فئات ناقصة"), C.torqueBg, C.torqueInk];
  return <span style={{ display: "inline-flex", fontSize: 11, fontWeight: 800, borderRadius: 999, padding: pad, background: bg, color: fg, whiteSpace: "nowrap" }}>{text}</span>;
}

export default function OpportunitiesPage({ onAddParts, onPickBrands }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const { data, error, setData } = useGaps();
  const [filter, setFilter] = useState("all");
  const [openLead, setOpenLead] = useState(null);
  const [leadText, setLeadText] = useState("");
  const [sending, setSending] = useState(false);
  const [leadError, setLeadError] = useState(null);
  const [weeklySaving, setWeeklySaving] = useState(false);      // patch-supplier-gaps-2

  if (error) return <div role="alert" style={{ ...font, padding: 24, color: C.redInk }}>{error}</div>;
  if (!data) return <div style={{ ...font, padding: 24, color: C.muted }}>…</div>;
  const catById = Object.fromEntries((data.categories || []).map((c) => [c.id, c]));
  const t = data.totals;
  const sendLead = async (m) => {
    setSending(true); setLeadError(null);
    try {
      const r = await api("POST", "/me/leads", { modelId: m.id, message: leadText.trim() || undefined });
      setData((d) => ({ ...d, brands: d.brands.map((b) => ({ ...b, models: b.models.map((x) => (x.id === m.id ? { ...x, leadSentAt: r.sentAt } : x)) })) }));
      setOpenLead(null); setLeadText("");
    } catch (e) { setLeadError(e.message); } finally { setSending(false); }
  };
  // patch-supplier-gaps-2: the weekly "new gaps" email on / off
  const setWeekly = async (on) => {
    setWeeklySaving(true);
    try { await api("PUT", "/me/settings", { weeklyEmail: on }); setData((d) => ({ ...d, weeklyEmail: on })); } catch (e) { setLeadError(e.message); } finally { setWeeklySaving(false); }
  };
  const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString(localeOf(lang), { day: "numeric", month: "short", year: "numeric" }) : "");
  const bonusOffered = data.brands.some((b) => b.models.some((m) => m.hiring && m.hiring.bonus));
  const bonusBox = (bonusOffered || (data.bonusesWon || []).length > 0) && (
    <div data-testid="bonus-box" style={{ border: `2px dashed ${C.signal}`, background: "#FFF8E5", borderRadius: 14, padding: "14px 16px", display: "flex", gap: 16, flexWrap: "wrap" }}>
      {bonusOffered && (
        <div style={{ flex: "1 1 340px" }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: C.ink }}>⭐ {say(lang, "首位供应商奖励", "First supplier bonus", "İlk tedarikçi ödülü", "مكافأة أول مورد")}</div>
          <div style={{ fontSize: 13, color: C.ink, marginTop: 4, lineHeight: 1.6 }}>{say(lang, "在带有 ⭐ 的车型上第一个上架配件，您的该车型配件将在一段时间内优先展示给买家（在搜索结果和该车型的配件列表中排在最前）。",
            "Be the first to put a live part on a model marked ⭐, and your parts for that model are shown first to buyers for a while (at the top of searches and of that car's parts).",
            "⭐ işaretli bir modelde ilk canlı parçayı siz koyun; o modeldeki parçalarınız bir süre alıcılara önce gösterilsin (aramaların ve o aracın parçalarının en üstünde).",
            "كن أول من يضع قطعة متاحة لموديل عليه ⭐، فتُعرض قطعك لهذا الموديل أولاً للمشترين لفترة (في أعلى نتائج البحث وقطع تلك السيارة).")}</div>
          <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4 }}>{say(lang, "每个车型只有一位获奖者。从您的第一件配件上架开始计算。", "One winner per model. It starts when your first part goes live.", "Model başına bir kazanan. İlk parçanız yayına girdiğinde başlar.", "فائز واحد لكل موديل. تبدأ عند نشر أول قطعة لك.")}</div>
        </div>
      )}
      {(data.bonusesWon || []).length > 0 && (
        <div style={{ flex: "1 1 260px" }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, color: C.gaugeInk }}>🏆 {say(lang, "您的奖励", "Your bonuses", "Ödülleriniz", "مكافآتك")}</div>
          {data.bonusesWon.map((w) => <div key={w.modelId} style={{ fontSize: 13, marginTop: 4 }}><b>{w.label}</b> · {say(lang, `优先展示至 ${fmtDay(w.endsAt)}`, `shown first until ${fmtDay(w.endsAt)}`, `${fmtDay(w.endsAt)} tarihine kadar önce gösterilir`, `تُعرض أولاً حتى ${fmtDay(w.endsAt)}`)}</div>)}
        </div>
      )}
    </div>
  );
  const match = (m) => filter === "all" || (filter === "hire" ? Boolean(m.hiring) : m.kind === filter);
  const chips = [["all", say(lang, "全部", "All", "Tümü", "الكل"), t.models, null], ["hire", say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف"), t.hiring, C.signal],
    ["none", say(lang, "暂无供应商", "No supplier yet", "Henüz tedarikçi yok", "لا يوجد مورد بعد"), t.none, C.red], ["few", say(lang, "配件很少", "Few parts", "Az parça", "قطع قليلة"), t.few, C.amber],
    ["cat", say(lang, "缺少类别", "Missing categories", "Eksik kategoriler", "فئات ناقصة"), t.cat, C.torque]];

  const header = (
    <div style={{ background: navyGrad, color: "#fff", borderRadius: 14, padding: "18px 20px" }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: C.signal }}>{say(lang, "机会 · 您的主营品牌", "Opportunities · your main brands", "Fırsatlar · ana markalarınız", "فرص · ماركاتك الرئيسية")}</div>
      <div style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.25, marginTop: 4 }}>
        {t.models === 0 ? say(lang, "您的品牌目前没有空缺：每个车型都有供应商。", "No gaps in your brands right now: every model has suppliers.", "Markalarınızda şu an boşluk yok: her modelin tedarikçisi var.", "لا توجد فجوات في ماركاتك الآن: لكل موديل موردون.")
          : say(lang, `您的品牌中有 ${t.models} 个车型需要更多配件`, `${t.models} models in your brands need more parts on Leap`, `Markalarınızda ${t.models} model için Leap'te daha fazla parça gerekiyor`, `${t.models} موديلاً في ماركاتك تحتاج قطعاً أكثر على Leap`)}
      </div>
      <div style={{ fontSize: 13, color: C.onNavyMuted, marginTop: 4 }}>
        {say(lang, "根据您的主营品牌：", "Based on your main brands: ", "Ana markalarınıza göre: ", "بناءً على ماركاتك الرئيسية: ")}{data.mainBrands.join(", ")}
        {data.unmatched.length > 0 && <span> · {say(lang, `未在 Leap 车型库中找到：${data.unmatched.join("、")}`, `not in Leap's vehicle list: ${data.unmatched.join(", ")}`, `Leap araç listesinde yok: ${data.unmatched.join(", ")}`, `غير موجودة في قائمة سيارات Leap: ${data.unmatched.join("، ")}`)}</span>}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        {[[t.none, say(lang, "暂无供应商", "no supplier", "tedarikçi yok", "بلا مورد")], [t.few + t.cat, say(lang, "配件少或缺类别", "few parts or categories", "az parça / kategori", "قطع أو فئات قليلة")], [t.buyers.toLocaleString(), say(lang, "位买家拥有这些车", "buyers with these cars", "bu araçlara sahip alıcı", "مشترٍ يملكون هذه السيارات")], [t.hiring, say(lang, "Leap 正在招募", "Leap is hiring", "Leap arıyor", "Leap توظّف")]].map(([n, l]) => (
          <div key={l} style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 10, padding: "7px 12px" }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 18, fontWeight: 800 }}>{n}</div>
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase", color: C.onNavyMuted }}>{l}</div>
          </div>
        ))}
      </div>
    </div>
  );

  if (!data.mainBrands.length) {
    return (
      <div style={{ ...font, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ border: `2px dashed ${C.lineStrong}`, borderRadius: 14, padding: 28, textAlign: "center", background: "#fff" }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: C.ink }}>{say(lang, "还没有主营品牌", "No main brands yet", "Henüz ana marka yok", "لا توجد ماركات رئيسية بعد")}</div>
          <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>{say(lang, "选择您供应配件的汽车品牌，我们会告诉您买家需要哪些车型。", "Pick the car brands you sell parts for, and we'll show you which models buyers want.", "Parça sattığınız araç markalarını seçin, alıcıların hangi modelleri aradığını gösterelim.", "اختر ماركات السيارات التي تبيع قطعها، وسنريك الموديلات التي يطلبها المشترون.")}</div>
          <button type="button" onClick={onPickBrands} style={{ ...font, marginTop: 12, height: 38, padding: "0 18px", borderRadius: 9, border: "none", background: C.signal, color: C.onSignal, fontSize: 13, fontWeight: 800, cursor: "pointer" }}>{say(lang, "选择主营品牌", "Pick my main brands", "Ana markalarımı seç", "اختر ماركاتي الرئيسية")}</button>
        </div>
      </div>
    );
  }

  const stat = (n, label) => (
    <div style={{ background: C.canvas, borderRadius: 8, padding: "5px 6px", textAlign: "center" }}>
      <div style={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 800, fontSize: 14, color: C.ink }}>{n}</div>
      <div style={{ fontSize: 10, color: C.muted }}>{label}</div>
    </div>
  );
  const maxGarage = Math.max(1, ...data.brands.flatMap((b) => b.models.map((m) => m.demand.garage)));

  return (
    <div data-testid="opportunities-page" style={{ ...font, padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      {header}
      {bonusBox}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        {chips.map(([id, label, n, dot]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
            style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: `1px solid ${filter === id ? C.navy : C.line}`, background: filter === id ? C.navy : "#fff", color: filter === id ? "#fff" : C.ink, fontSize: 12, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
            {dot && <span style={{ width: 8, height: 8, borderRadius: "50%", background: dot }} />}{label} <span style={{ opacity: 0.75 }}>{n}</span>
          </button>
        ))}
        <span style={{ marginInlineStart: "auto", fontSize: 12, color: C.muted }}>{say(lang, "按需求排序", "Sorted by demand", "Talebe göre sıralı", "مرتبة حسب الطلب")} · <button type="button" onClick={onPickBrands} style={{ ...font, border: "none", background: "none", padding: 0, color: C.torque, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>{say(lang, "修改主营品牌", "Change main brands", "Ana markaları değiştir", "تغيير الماركات الرئيسية")}</button></span>
      </div>
      {data.brands.map((b) => {
        const list = b.models.filter(match);
        if (!list.length) return null;
        return (
          <div key={b.id}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              {b.photoUrl ? <img src={/^https?:/.test(b.photoUrl) ? b.photoUrl : `${API_BASE_URL}${b.photoUrl}`} alt="" style={{ width: 30, height: 30, objectFit: "contain", background: "#fff", borderRadius: 8, border: `1px solid ${C.line}` }} /> : null}
              <b style={{ fontSize: 16, color: C.ink }}>{nameOf(lang, b)}</b><span style={{ fontSize: 12, color: C.muted }}>{list.length}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: 12 }}>
              {list.map((m) => (
                <div key={m.id} data-testid="gap-card" style={{ position: "relative", background: m.hiring ? "#FFFCF2" : "#fff", border: m.hiring ? `2px solid ${C.signal}` : `1px solid ${C.line}`, borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
                  <div><div style={{ fontSize: 14, fontWeight: 800, color: C.ink }}>{nameOf(lang, b)} {nameOf(lang, m)}</div><div style={{ fontSize: 12, color: C.muted }}>{m.years}</div></div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {m.hiring && <KindPill lang={lang} m={m} />}
                    <KindPill lang={lang} m={{ ...m, hiring: null, kind: m.kind === "ok" ? "cat" : m.kind }} />
                    {m.hiring && m.hiring.bonus && <span style={{ fontSize: 11, fontWeight: 800, color: C.onSignal, background: C.signal, borderRadius: 999, padding: "2px 9px" }}>⭐ {say(lang, `首位供应商奖励 · ${m.hiring.bonus.days} 天`, `First supplier bonus · ${m.hiring.bonus.days} days`, `İlk tedarikçi ödülü · ${m.hiring.bonus.days} gün`, `مكافأة أول مورد · ${m.hiring.bonus.days} يوماً`)}</span>}
                    {m.bonusWon && m.bonusWon.active && <span style={{ fontSize: 11, fontWeight: 800, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "2px 9px" }}>🏆 {say(lang, `您的奖励至 ${fmtDay(m.bonusWon.endsAt)}`, `Your bonus until ${fmtDay(m.bonusWon.endsAt)}`, `Ödülünüz ${fmtDay(m.bonusWon.endsAt)} tarihine kadar`, `مكافأتك حتى ${fmtDay(m.bonusWon.endsAt)}`)}</span>}
                    {m.mine > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: C.gaugeInk, background: C.gaugeBg, borderRadius: 999, padding: "2px 9px" }}>{say(lang, `您有 ${m.mine} 件`, `You have ${m.mine}`, `Sizde ${m.mine}`, `لديك ${m.mine}`)}</span>}
                  </div>
                  {(m.kind === "cat" || m.kind === "few" || (m.hiring && m.hiring.categories.length > 0)) && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      {(m.hiring && m.hiring.categories.length ? m.hiring.categories.map((id) => ({ id, n: (m.categories.find((c) => c.id === id) || {}).n || 0 })) : m.categories).map((c) => (
                        <span key={c.id} style={{ fontSize: 10.5, fontWeight: 700, borderRadius: 6, padding: "1px 6px", background: c.n ? C.gaugeBg : C.redBg, color: c.n ? C.gaugeInk : C.redInk, textDecoration: c.n ? "none" : "line-through" }}>{catName(lang, catById[c.id]) || c.id}</span>
                      ))}
                    </div>
                  )}
                  {m.hiring && m.hiring.note && <div style={{ fontSize: 12, color: C.amberInk, fontWeight: 600 }}>“{m.hiring.note}” · Leap</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                    {stat(m.demand.garage, say(lang, "🚗 车库", "🚗 in garages", "🚗 garajda", "🚗 في المرائب"))}
                    {stat(m.demand.searches, say(lang, "🔍 搜索 30天", "🔍 searches 30 d", "🔍 arama 30 g", "🔍 بحث 30 يوماً"))}
                    {stat(m.demand.quotes, say(lang, "📝 询价", "📝 quotes", "📝 teklif", "📝 طلبات سعر"))}
                  </div>
                  {m.demand.emptySearches > 0 && <div style={{ fontSize: 11.5, fontWeight: 700, color: C.redInk }}>🔍 {say(lang, `${m.demand.emptySearches} 次搜索没有结果（30 天）`, `${m.demand.emptySearches} searches found nothing (30 days)`, `${m.demand.emptySearches} arama sonuç vermedi (30 gün)`, `${m.demand.emptySearches} عملية بحث بلا نتائج (30 يوماً)`)}</div>}
                  <div style={{ height: 6, borderRadius: 99, background: "#E8EBEF", overflow: "hidden" }} title="demand"><div style={{ height: "100%", width: `${Math.round((m.demand.garage / maxGarage) * 100)}%`, background: C.red }} /></div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: "auto" }}>
                    <button type="button" onClick={() => onAddParts && onAddParts({ brandId: b.id, modelId: m.id })} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: "none", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>＋ {say(lang, "为此车型添加配件", "Add parts for this model", "Bu modele parça ekle", "أضف قطعاً لهذا الموديل")}</button>
                    {m.leadSentAt ? <span style={{ fontSize: 11.5, fontWeight: 700, color: C.gaugeInk, alignSelf: "center" }}>✓ {say(lang, "已告知 Leap", "Leap was told", "Leap'e bildirildi", "تم إبلاغ Leap")} · {new Date(m.leadSentAt).toLocaleDateString(localeOf(lang))}</span>
                      : <button type="button" onClick={() => { setOpenLead(m.id); setLeadText(""); setLeadError(null); }} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{say(lang, "我能供应", "I can supply this", "Bunu tedarik edebilirim", "أستطيع توفيره")}</button>}
                  </div>
                  {openLead === m.id && (
                    <div style={{ borderTop: `1px dashed ${C.line}`, paddingTop: 8 }}>
                      <textarea value={leadText} onChange={(e) => setLeadText(e.target.value)} rows={2} maxLength={500} placeholder={say(lang, "选填：您有什么配件（例如：刹车片，库存 300）", "Optional: what you have (e.g. brake pads, 300 in stock)", "İsteğe bağlı: elinizde ne var (ör. fren balatası, 300 stok)", "اختياري: ما لديك (مثلاً: فحمات فرامل، 300 في المخزون)")}
                        style={{ ...font, width: "100%", boxSizing: "border-box", border: `1px solid ${C.line}`, borderRadius: 8, padding: "7px 9px", fontSize: 13 }} />
                      {leadError && <div style={{ fontSize: 12, color: C.redInk }}>{leadError}</div>}
                      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                        <button type="button" disabled={sending} onClick={() => sendLead(m)} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: "none", background: C.navy, color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>{sending ? "…" : say(lang, "告诉 Leap", "Tell Leap", "Leap'e bildir", "أبلغ Leap")}</button>
                        <button type="button" onClick={() => setOpenLead(null)} style={{ ...font, height: 32, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.line}`, background: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>{say(lang, "取消", "Cancel", "Vazgeç", "إلغاء")}</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {/* patch-supplier-gaps-2: the weekly email */}
      <label data-testid="weekly-email" style={{ display: "flex", gap: 10, alignItems: "center", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "10px 14px", cursor: "pointer", fontSize: 13 }}>
        <input type="checkbox" checked={data.weeklyEmail !== false} disabled={weeklySaving} onChange={(e) => setWeekly(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.navy }} />
        <span><b>{say(lang, "每周邮件：您的品牌中的新空缺", "Weekly email: new gaps in your brands", "Haftalık e-posta: markalarınızdaki yeni boşluklar", "بريد أسبوعي: فجوات جديدة في ماركاتك")}</b><br /><span style={{ color: C.muted, fontSize: 12 }}>{say(lang, "每周一，仅在有新内容时发送。", "Mondays, only when there is something new.", "Pazartesi, yalnızca yeni bir şey olduğunda.", "كل اثنين، فقط عند وجود جديد.")}</span></span>
      </label>
      <div style={{ fontSize: 11.5, color: C.muted }}>{say(lang, "需求：车库 = 买家保存了这辆车；搜索 = 30 天内提到该车型的搜索；询价 = 90 天内的询价请求。我们不会显示其他供应商的名称。",
        "Demand: garages = buyers who saved this car; searches = searches naming the model in the last 30 days; quotes = quote requests in the last 90 days. Other suppliers' names are never shown.",
        "Talep: garaj = bu aracı kaydeden alıcılar; arama = son 30 günde modeli anan aramalar; teklif = son 90 gündeki teklif talepleri. Diğer tedarikçilerin adları gösterilmez.",
        "الطلب: المرائب = مشترون حفظوا هذه السيارة؛ البحث = عمليات بحث تذكر الموديل خلال 30 يوماً؛ طلبات السعر = خلال 90 يوماً. لا تُعرض أسماء الموردين الآخرين.")}</div>
    </div>
  );
}
