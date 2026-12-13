// patch-direct-inspection: the photo check before a supplier outside China ships straight to the buyer (services/api/src/modules/directInspection).
// 1. accept the order  2. add the 6 photos and send them  3. Leap approves (or asks for some again)  4. print the delivery label and ship.
import React, { useState, useRef } from "react";
import { C, useBodyFont } from "./theme";
import { Card } from "./components/ui";
import { useLang } from "./langContext";
import { useSupplier } from "./supplierContext";
import { getStoredToken, SessionExpiredError, uploadProductImage, API_BASE_URL } from "./auth";

import { tx, tt, withLangs, localeOf } from "./i18n";
const SLOTS = [
  ["front", "零件正面", "The part, front"],
  ["back", "零件背面", "The part, back"],
  ["part_number", "零件号/标签特写", "Part number / label close-up"],
  ["side", "零件侧面", "The part, from the side"],
  ["in_box", "零件装入包装盒", "The part in its box"],
  ["sealed", "封箱（箱上写订单号）", "The closed box, order number written on it"],
];
const ERRORS_ZH = {
  accept_first: "请先接单，再上传照片。", photos_missing: "请先上传全部 6 张照片。", photos_locked: "照片已提交给 Leap 审核，暂时不能修改。",
  photos_not_approved: "Leap 审核通过照片后才能打印快递面单。", order_cancelled: "此订单已取消。",
};

async function call(method, path, body) {
  const response = await fetch(`${API_BASE_URL}/direct-inspection${path}`, {
    method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${getStoredToken()}` }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const err = new Error(data.error || `Request failed (${response.status})`); err.code = data.code; throw err; }
  return data;
}
const src = (u) => (/^(https?:|data:|blob:)/.test(u) ? u : `${API_BASE_URL}${u.startsWith("/") ? "" : "/"}${u}`);

export function DirectInspectionCard({ order, onUpdated }) {
  const { lang } = useLang();
  const { onSessionExpired } = useSupplier();
  const font = useBodyFont();
  const L = (zh, en) => tx(lang, zh, en);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [note, setNote] = useState("");
  const inputs = useRef({});
  const ins = order.inspection || { status: "draft", photos: {}, redoSlots: [] };
  const photos = ins.photos || {};
  const editable = order.status === "preparing" && (ins.status === "draft" || ins.status === "redo");
  const shipped = order.lockReason === "sent_to_buyer" || order.status === "shipped";
  const count = SLOTS.filter(([k]) => photos[k]).length;

  const run = async (key, fn) => {
    setBusy(key); setError(null);
    try { const inspection = await fn(); if (inspection) onUpdated({ inspection }); }
    catch (err) { if (err instanceof SessionExpiredError) return onSessionExpired(); setError(lang === "zh" && ERRORS_ZH[err.code] ? ERRORS_ZH[err.code] : err.message); }
    finally { setBusy(null); }
  };
  const upload = (slot, file) => run(slot, async () => {
    const { url } = await uploadProductImage(getStoredToken(), file);
    return call("PUT", `/me/${order.subOrderId}/photos/${slot}`, { url });
  });
  const remove = (slot) => run(slot, () => call("PUT", `/me/${order.subOrderId}/photos/${slot}`, { url: null }));
  const submit = () => run("submit", () => call("POST", `/me/${order.subOrderId}/submit`, { note }));
  const printLabel = () => run("label", async () => {
    const response = await fetch(`${API_BASE_URL}/direct-inspection/me/${order.subOrderId}/label`, { headers: { Authorization: `Bearer ${getStoredToken()}` } });
    if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
    if (!response.ok) { const d = await response.json().catch(() => ({})); const err = new Error(d.error || "Could not make the label"); err.code = d.code; throw err; }
    const url = URL.createObjectURL(await response.blob());
    const w = window.open(url, "_blank");
    if (!w) { const a = document.createElement("a"); a.href = url; a.download = `LEAP-address-${order.orderId}.pdf`; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return null;
  });

  const box = (bg, border, children) => <div role="status" style={{ ...font, fontSize: 12.5, lineHeight: 1.55, color: C.ink, background: bg, border: `1px solid ${border}`, borderRadius: 10, padding: "10px 12px" }}>{children}</div>;
  const head = (() => {
    if (shipped) return box(C.gaugeBg, C.gauge, L("已直接发给买家。买家收货时把取件码告诉快递员即可确认送达。", "Shipped straight to the buyer. Delivery is confirmed when the buyer gives the courier their code."));
    if (order.status === "pending") return box("#F5F6F8", C.line, L("这个订单由您直接发给买家（不经过质检中心）。接单后，请上传 6 张照片给 Leap 审核，审核通过后即可打印快递面单并发货。", "You ship this order straight to the buyer (no inspection hub). After you accept it, send Leap 6 photos; once they are approved you print the delivery label and ship."));
    if (ins.status === "submitted") return box(C.amberBg, C.amber, L("照片已提交，正在等待 Leap 审核。审核通过后您会收到通知。", "Photos sent: waiting for Leap's check. You will be told when they are approved."));
    if (ins.status === "approved") return box(C.gaugeBg, C.gauge, <>
      <b>{L("Leap 已审核通过 ✓", "Leap approved your photos ✓")}</b> {order.gulf      // patch-gulf-courier: to a Gulf buyer LEAP's courier collects it (see Shipping)
        ? L("此包裹由 Leap 的快递上门取件，请看上方“发货”中的取件日期。", "LEAP's courier collects this parcel: see the pickup day under Shipping.")
        : L("请打印快递面单贴在箱子上，交给快递，然后在下方填写运单号并标记已发货。", "Print the delivery label, stick it on the box and hand it to the courier, then enter the tracking number below and mark it shipped.")}
      {ins.adminNote && <div style={{ marginTop: 4, color: C.muted }}>{L("Leap 备注：", "Leap's note: ")}{ins.adminNote}</div>}
    </>);
    if (ins.status === "rejected") return box(C.redBg, C.red, <><b>{L("请不要发货。", "Do not ship this order.")}</b> {L("Leap 根据照片无法接受此零件：", "Leap could not accept this part from the photos: ")}{ins.adminNote} {L("Leap 会联系您。", "Leap will contact you.")}</>);
    if (ins.status === "redo") return box(C.amberBg, C.amber, <><b>{L("请重新拍摄标出的照片。", "Please take the marked photos again.")}</b>{ins.adminNote ? ` ${ins.adminNote}` : ""}</>);
    return box("#F5F6F8", C.line, L("发货前请上传以下 6 张照片。Leap 审核通过后即可打印快递面单。", "Before shipping, add these 6 photos. Once Leap approves them you can print the delivery label."));
  })();

  return (
    <Card title={L("发货前照片审核 · 直发买家", "Photo check before shipping · straight to the buyer")}>
      <div data-testid="direct-inspection" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        {head}
        {order.status !== "pending" && !shipped && ins.status !== "rejected" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
            {SLOTS.map(([key, zh, en]) => {
              const url = photos[key];
              const again = (ins.redoSlots || []).includes(key) && !url;
              return (
                <div key={key} style={{ border: `1.5px ${url ? "solid" : "dashed"} ${again ? C.amber : url ? C.line : C.lineStrong || C.line}`, borderRadius: 10, padding: 8, textAlign: "center", background: again ? C.amberBg : "#fff" }}>
                  <button type="button" disabled={!editable || busy !== null} onClick={() => inputs.current[key] && inputs.current[key].click()} aria-label={L(tt`上传：${zh}`, tt`Add photo: ${en}`)}
                    style={{ width: "100%", height: 92, borderRadius: 8, border: "none", padding: 0, overflow: "hidden", background: "#F5F6F8", cursor: editable ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, color: C.muted }}>
                    {busy === key ? <span style={{ ...font, fontSize: 12 }}>{L("上传中…", "Uploading…")}</span> : url ? <img src={src(url)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : "+"}
                  </button>
                  <input ref={(el) => { inputs.current[key] = el; }} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) upload(key, f); }} />
                  <div style={{ ...font, fontSize: 11.5, fontWeight: 600, color: C.ink, marginTop: 6, lineHeight: 1.35 }}>{L(zh, en)} {url ? <span style={{ color: C.gauge }}>✓</span> : <span style={{ color: again ? C.amber : C.red }}>{again ? L("重拍", "again") : L("需要", "needed")}</span>}</div>
                  {url && editable && <button type="button" disabled={busy !== null} onClick={() => remove(key)} style={{ ...font, marginTop: 4, border: "none", background: "none", color: C.muted, fontSize: 11, cursor: "pointer", textDecoration: "underline" }}>{L("删除", "Remove")}</button>}
                </div>
              );
            })}
          </div>
        )}
        {editable && (
          <>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={L("给 Leap 的备注（可选）", "A note for Leap (optional)")}
              style={{ ...font, border: `1px solid ${C.line}`, borderRadius: 8, padding: "9px 10px", fontSize: 12.5 }} />
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button type="button" data-testid="direct-submit" disabled={busy !== null || count < SLOTS.length} onClick={submit}
                style={{ ...font, padding: "10px 16px", borderRadius: 8, border: "none", background: busy !== null || count < SLOTS.length ? "#D1D5DB" : C.signal, color: C.onSignal, fontSize: 13, fontWeight: 700, cursor: busy !== null || count < SLOTS.length ? "default" : "pointer" }}>
                {busy === "submit" ? L("提交中…", "Sending…") : `${L("提交审核", "Send for check")} (${count}/${SLOTS.length})`}
              </button>
              <span style={{ ...font, fontSize: 11.5, color: C.muted }}>{L("照片要清晰，零件号要能看清。", "Clear photos; the part number must be readable.")}</span>
            </div>
          </>
        )}
        {(ins.status === "approved" || shipped) && (
          <button type="button" data-testid="direct-label" disabled={busy !== null} onClick={printLabel}
            style={{ ...font, padding: "10px 16px", borderRadius: 8, border: "none", background: busy !== null ? "#D1D5DB" : C.navy, color: "#fff", fontSize: 13, fontWeight: 700, cursor: busy !== null ? "default" : "pointer", alignSelf: "flex-start" }}>
            {busy === "label" ? L("生成中…", "Making the label…") : L("打印快递面单（买家地址）", "Print the delivery label (buyer's address)")}
          </button>
        )}
        {error && <div role="alert" style={{ ...font, fontSize: 12, color: C.red }}>{error}</div>}
      </div>
    </Card>
  );
}
