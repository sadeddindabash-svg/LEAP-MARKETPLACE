// patch-supplier-delete-products: Products › Bulk edit › Delete, for a supplier Leap allowed to delete its own products.
// First Leap checks the ticked products (nothing changes), and the window shows what will happen to each:
//   deleted completely (never sold) · removed from the shop but kept in old orders (sold, orders finished) · can't be deleted (a buyer is waiting).
// The supplier ticks "I understand this can't be undone" and presses Delete. The server checks again before deleting.
import React, { useEffect, useState } from "react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { getStoredToken, checkDeleteProducts, deleteMyProducts, SessionExpiredError } from "./auth";

const T = {
  zh: {
    title: (n) => `删除 ${n} 个商品？`, checking: "正在检查…", gone: "将被完全删除", goneSub: "从未售出。商品和照片都会删除。",
    retire: "从店铺移除，保留在旧订单中", retireSub: "以前售出过，相关订单都已完成。买家将看不到它，旧订单仍会显示这个配件。",
    held: "无法删除：有买家在等待", heldSub: "请先完成订单。您可以把库存设为 0，这样其他人就不会再购买。",
    order: "订单", missing: "已不在您的店铺中", understand: "我明白删除后无法恢复。", cancel: "取消", close: "关闭",
    del: (n) => `删除 ${n} 个`, deleting: "正在删除…", stage: { "to pay": "待付款", "to ship": "待发货", shipped: "运输中", "delivered, return period not over": "已送达，退货期未结束", "return open": "退货处理中", dispute: "问题处理中" },
  },
  en: {
    title: (n) => `Delete ${n} product${n === 1 ? "" : "s"}?`, checking: "Checking…", gone: "Deleted completely", goneSub: "Never sold. Removed with their photos.",
    retire: "Removed from your shop, kept in old orders", retireSub: "Sold before and all those orders are finished. Buyers won't see them any more; their old orders still show the part.",
    held: "Can't be deleted: a buyer is waiting", heldSub: "Finish the order first. You can set the stock to 0 so nobody else buys it.",
    order: "order", missing: "No longer in your shop", understand: "I understand that deleting can't be undone.", cancel: "Cancel", close: "Close",
    del: (n) => `Delete ${n}`, deleting: "Deleting…", stage: {},
  },
};

export default function DeleteProductsDialog({ productIds, onClose, onDeleted, onSessionExpired }) {
  const { lang } = useLang();
  const t = lang === "zh" ? T.zh : T.en;
  const body = useBodyFont();
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); setBusy(false); };
  useEffect(() => { checkDeleteProducts(getStoredToken(), productIds).then(setPlan).catch(fail); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const gone = plan ? plan.deletable.filter((p) => !p.keepsHistory) : [];
  const retire = plan ? plan.deletable.filter((p) => p.keepsHistory) : [];
  const held = plan ? plan.held : [];
  const can = gone.length + retire.length;
  const go = () => {
    setBusy(true); setError(null);
    deleteMyProducts(getStoredToken(), [...gone, ...retire].map((p) => p.id)).then((r) => onDeleted(r)).catch(fail);
  };
  const stage = (s) => t.stage[s] || s;
  const group = (tone, title, sub, list, testid, withOrders = false) => list.length === 0 ? null : (
    <div data-testid={testid} style={{ border: `1px solid ${C.line}`, borderRadius: 12, marginBottom: 12, overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", fontWeight: 800, fontSize: 13.5, color: tone[0], background: tone[1] }}><span>{title}</span><span>{list.length}</span></div>
      <div style={{ padding: "8px 14px 0", fontSize: 12.5, color: C.muted }}>{sub}</div>
      <ul style={{ margin: "6px 0 10px", padding: "0 14px 0 30px", fontSize: 13, maxHeight: 180, overflowY: "auto" }}>
        {list.map((p) => (
          <li key={p.id} style={{ margin: "2px 0" }}>{p.name}
            {withOrders && p.orders && p.orders.length > 0 && <span style={{ color: C.muted }}> ({p.orders.slice(0, 3).map((o) => `${t.order} ${o.orderId} · ${stage(o.stage)}`).join(", ")}{p.orders.length > 3 ? " …" : ""})</span>}
          </li>
        ))}
      </ul>
    </div>
  );
  const btn = { ...body, border: "none", borderRadius: 9, padding: "9px 16px", fontSize: 13, fontWeight: 800, cursor: "pointer" };
  return (
    <div role="dialog" aria-modal="true" aria-label={t.title(productIds.length)} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(7,22,32,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ ...body, background: "#fff", borderRadius: 16, width: "min(640px, 100%)", maxHeight: "90vh", overflow: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)", color: C.ink }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "16px 20px", borderBottom: `1px solid ${C.line}`, fontWeight: 800, fontSize: 16.5 }}>
          <i style={{ width: 4, height: 20, borderRadius: 2, background: C.red }} />{t.title(productIds.length)}
        </div>
        <div style={{ padding: "16px 20px" }}>
          {!plan && !error && <div style={{ color: C.muted, fontSize: 13 }}>{t.checking}</div>}
          {plan && (
            <>
              {group([C.red, C.redBg], t.gone, t.goneSub, gone, "delete-gone")}
              {group(["#46525e", "#eef2f6"], t.retire, t.retireSub, retire, "delete-retire")}
              {group([C.amber, C.amberBg], t.held, t.heldSub, held, "delete-held", true)}
              {plan.missing && plan.missing.length > 0 && <div style={{ fontSize: 12.5, color: C.muted, marginBottom: 10 }}>{t.missing}: {plan.missing.length}</div>}
              {can > 0 && (
                <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginTop: 4, cursor: "pointer" }}>
                  <input type="checkbox" data-testid="delete-understand" checked={ok} onChange={(e) => setOk(e.target.checked)} /> {t.understand}
                </label>
              )}
            </>
          )}
          {error && <div role="alert" style={{ marginTop: 10, padding: "9px 12px", borderRadius: 8, background: C.redBg, color: C.red, fontSize: 12.5, fontWeight: 700 }}>{error}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "12px 20px", borderTop: `1px solid ${C.line}` }}>
          <button type="button" onClick={onClose} disabled={busy} style={{ ...btn, background: "#fff", border: `1px solid ${C.line}`, color: C.ink }}>{plan && can === 0 ? t.close : t.cancel}</button>
          {plan && can > 0 && (
            <button type="button" data-testid="delete-confirm" onClick={go} disabled={!ok || busy}
              style={{ ...btn, background: C.red, color: "#fff", opacity: !ok || busy ? 0.45 : 1, cursor: !ok || busy ? "not-allowed" : "pointer" }}>
              {busy ? t.deleting : t.del(can)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
