// patch-supplier-sees-delivery: on a supplier's order that ships STRAIGHT to the buyer, what happened at the door:
// delivered (when, who received it, the tracking number, when Leap pays for it) or the latest "couldn't deliver" with its reason.
// The delivery photos, the buyer's code and the location stay with Leap.
import React from "react";
import { C, useBodyFont } from "./theme";
import { Card } from "./components/ui";
import { useLang } from "./langContext";

const W = {
  en: {
    dTitle: "Delivered to the buyer", dSub: "Nothing more to do for this order.", when: "Delivered", who: "Received by", tracking: "Tracking", pay: "Payment",
    fTitle: "The courier couldn't deliver", fSub: "Leap and the courier arrange the next try. Help if you can.", tried: "Tried", reason: "Reason",
    priv: "Leap keeps the delivery photos, the buyer's code and the location. Ask Leap if you need proof.",
    recv: { buyer: "The buyer", family: "The buyer's family", reception: "Reception" },
    why: { not_home: "Not home / no answer", wrong_address: "Wrong or incomplete address", refused: "The buyer refused the parcel", other: "Other" },
    paid: (n) => `Paid (payout #${n})`, owed: "Due now: in Leap's next payout", hold: "On hold (a return or a check is open)", due: (d) => `Expected about ${d}`,
    later: { after_return_window: "Paid after the return window", after_delivery: "Paid after delivery" },
  },
  zh: {
    dTitle: "已送达买家", dSub: "此订单无需再做任何操作。", when: "送达时间", who: "签收人", tracking: "运单号", pay: "付款",
    fTitle: "快递员未能送达", fSub: "Leap 会与快递员安排下一次派送。如能协助请配合。", tried: "尝试时间", reason: "原因",
    priv: "送达照片、买家验证码和位置由 Leap 保存。如需凭证请联系 Leap。",
    recv: { buyer: "买家本人", family: "买家家人", reception: "前台" },
    why: { not_home: "买家不在 / 无人应答", wrong_address: "地址错误或不完整", refused: "买家拒收", other: "其他" },
    paid: (n) => `已付款（付款单 #${n}）`, owed: "已到期：将包含在 Leap 下一次付款中", hold: "暂缓（有退货或审核未完成）", due: (d) => `预计约 ${d}`,
    later: { after_return_window: "退货期结束后付款", after_delivery: "送达后付款" },
  },
  ar: {
    dTitle: "تم التسليم إلى المشتري", dSub: "لا شيء آخر مطلوب لهذا الطلب.", when: "وقت التسليم", who: "استلمه", tracking: "رقم التتبع", pay: "الدفع",
    fTitle: "تعذّر على المندوب التسليم", fSub: "تتولى ليب والمندوب ترتيب المحاولة التالية. ساعد إن استطعت.", tried: "وقت المحاولة", reason: "السبب",
    priv: "تحتفظ ليب بصور التسليم ورمز المشتري والموقع. اطلب من ليب إذا احتجت إثباتًا.",
    recv: { buyer: "المشتري", family: "عائلة المشتري", reception: "الاستقبال" },
    why: { not_home: "غير موجود / لا يرد", wrong_address: "العنوان خاطئ أو غير مكتمل", refused: "رفض المشتري استلام الطرد", other: "سبب آخر" },
    paid: (n) => `تم الدفع (دفعة رقم ${n})`, owed: "مستحق الآن: ضمن دفعة ليب القادمة", hold: "معلّق (يوجد إرجاع أو فحص مفتوح)", due: (d) => `متوقع حوالي ${d}`,
    later: { after_return_window: "يُدفع بعد انتهاء مهلة الإرجاع", after_delivery: "يُدفع بعد التسليم" },
  },
  tr: {
    dTitle: "Alıcıya teslim edildi", dSub: "Bu sipariş için yapılacak başka bir şey yok.", when: "Teslim", who: "Teslim alan", tracking: "Takip", pay: "Ödeme",
    fTitle: "Kurye teslim edemedi", fSub: "Leap ve kurye bir sonraki denemeyi ayarlar. Yardım edebilirseniz edin.", tried: "Deneme", reason: "Neden",
    priv: "Teslimat fotoğrafları, alıcının kodu ve konum Leap'te kalır. Kanıt gerekirse Leap'e sorun.",
    recv: { buyer: "Alıcı", family: "Alıcının ailesi", reception: "Resepsiyon" },
    why: { not_home: "Evde yok / cevap yok", wrong_address: "Yanlış veya eksik adres", refused: "Alıcı paketi reddetti", other: "Diğer" },
    paid: (n) => `Ödendi (ödeme #${n})`, owed: "Vadesi geldi: Leap'in bir sonraki ödemesinde", hold: "Beklemede (açık bir iade veya kontrol var)", due: (d) => `Tahmini ${d}`,
    later: { after_return_window: "İade süresinden sonra ödenir", after_delivery: "Teslimattan sonra ödenir" },
  },
};
const LOCALE = { en: "en-GB", zh: "zh-CN", ar: "ar-SA", tr: "tr-TR" };

export function paymentText(p, w, lang) {
  if (!p) return null;
  if (p.state === "paid" || p.state === "recover" || p.state === "recovered") return p.payoutId ? w.paid(p.payoutId) : null;
  if (p.state === "owed") return w.owed;
  if (p.state === "on_hold") return w.hold;
  if (p.dueAt) return w.due(new Date(p.dueAt).toLocaleDateString(LOCALE[lang] || "en-GB", { day: "numeric", month: "short", year: "numeric" }));
  return w.later[p.term] || null;
}

export function DeliveryResultCard({ order }) {
  const { lang } = useLang();
  const font = useBodyFont();
  const d = order && order.directShip ? order.delivery : null;
  if (!d || (!d.delivered && !d.attempt)) return null;
  const w = W[lang] || W.en;
  const when = (t) => (t ? new Date(t).toLocaleString(LOCALE[lang] || "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
  const ok = d.delivered;
  const rows = ok
    ? [[w.when, when(d.deliveredAt)], [w.who, w.recv[d.receivedBy] || null], [w.tracking, order.trackingNumber || null], [w.pay, paymentText(d.payment, w, lang)]]
    : [[w.tried, when(d.attempt.at)], [w.reason, w.why[d.attempt.reason] || w.why.other], [w.tracking, order.trackingNumber || null]];
  return (
    <Card>
      <div data-testid={ok ? "delivery-delivered" : "delivery-attempt"} style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <div aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 99, flexShrink: 0, display: "grid", placeItems: "center", color: "#fff", fontSize: 22, fontWeight: 800, background: ok ? C.gauge : C.amber }}>{ok ? "✓" : "!"}</div>
          <div>
            <div style={{ ...font, fontSize: 17, fontWeight: 800, color: C.ink }}>{ok ? w.dTitle : w.fTitle}</div>
            <div style={{ ...font, fontSize: 13, color: C.muted }}>{ok ? w.dSub : w.fSub}</div>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "6px 16px", ...font, fontSize: 13.5 }}>
          {rows.filter(([, v]) => v).map(([k, v]) => <React.Fragment key={k}><span style={{ color: C.muted }}>{k}</span><span style={{ color: C.ink, fontWeight: 600 }}>{v}</span></React.Fragment>)}
        </div>
        <div style={{ ...font, fontSize: 12, color: C.muted, borderTop: `1px dashed ${C.line}`, paddingTop: 10 }}>🔒 {w.priv}</div>
      </div>
    </Card>
  );
}
