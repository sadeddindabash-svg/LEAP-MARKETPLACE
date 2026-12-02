// patch-admin-changes-waiting: show the admin that a supplier's change (bank account or documents) is waiting for approval.
// GET /supplier-changes/waiting lists them (account numbers as the last 4 digits only). Used by the Suppliers page (yellow line, filters,
// card chips), the Overview "Needs you" list and the bell (through the side-menu counts), and Finance > Payouts (a warning before paying).
import React, { useEffect, useState } from "react";
import { C, body } from "./theme";
import { API_BASE_URL, getStoredToken } from "./auth";

export async function fetchWaitingChanges(token = getStoredToken()) {
  const res = await fetch(`${API_BASE_URL}/supplier-changes/waiting`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`waiting changes: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.items) ? data.items : [];
}

/** { supplierId: { bank: item|null, verification: item|null, oldestAt } } */
export function changesBySupplier(list) {
  const out = {};
  for (const it of list || []) {
    const e = out[it.supplierId] || (out[it.supplierId] = { bank: null, verification: null, oldestAt: it.createdAt });
    e[it.kind === "bank" ? "bank" : "verification"] = it;
    if (new Date(it.createdAt) < new Date(e.oldestAt)) e.oldestAt = it.createdAt;
  }
  return out;
}

export function waitedFor(t) {
  if (!t) return "";
  const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} days`;
}

// Which list the Suppliers page opens with (set by the Overview, the bell or Payouts just before going there)
let focusNext = null;
export const setSuppliersFocus = (f) => { focusNext = f || null; };
export const takeSuppliersFocus = () => { const f = focusNext; focusNext = null; return f; };

/** After opening a supplier: switch its page to the tab with the waiting change (Money for a bank account, Documents & trust for
 *  documents) and bring the change into view. Quiet when it is not found. */
export function revealWaitingChange(kind) {
  if (typeof document === "undefined") return;
  const tabSel = kind === "bank" ? '[data-testid="tab-money"]' : '[data-testid="tab-docs"]';
  const sels = kind === "bank" ? ['[data-testid="bank-change-pending"]', '[data-testid="dossier-bank"]'] : ['[data-testid="change-pending"]'];
  let tries = 0; let clickedTab = false;
  const step = () => {
    tries += 1;
    if (!clickedTab) { const tab = document.querySelector(tabSel); if (tab) { tab.click(); clickedTab = true; } }
    const el = clickedTab || tries > 6 ? sels.map((x) => document.querySelector(x)).find(Boolean) : null;
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (tries < 30) setTimeout(step, 150);
  };
  setTimeout(step, 150);
}

const itemText = (it) => (it.kind === "bank" ? "New bank account" : it.items ? `New ${it.items}` : "Document change");

/** The yellow line at the top of the Suppliers page. */
export function WaitingChangesBanner({ list, onShow }) {
  const bank = list.filter((x) => x.kind === "bank").length;
  const docs = list.length - bank;
  const oldest = list.reduce((m, x) => (!m || new Date(x.createdAt) < new Date(m) ? x.createdAt : m), null);
  return (
    <div data-testid="changes-waiting-banner" style={{ ...body, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", background: "linear-gradient(120deg, #FFF6E0, #FFF1D6)", border: "1px solid #F3D48A", borderRadius: 12, padding: "10px 14px" }}>
      <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 8, background: C.signal, color: C.navy, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900 }}>✎</span>
      <div style={{ minWidth: 0 }}>
        <b style={{ color: C.navy, fontSize: 13.5 }}>{list.length} {list.length === 1 ? "change is" : "changes are"} waiting for your approval</b>
        <div style={{ fontSize: 12, color: C.muted }}>
          {[bank ? `${bank} bank ${bank === 1 ? "account" : "accounts"}` : "", docs ? `${docs} ${docs === 1 ? "document change" : "document changes"}` : "", oldest ? `oldest ${waitedFor(oldest)}` : ""].filter(Boolean).join(" · ")}
          {bank ? " · payouts keep going to the current account until you decide" : ""}
        </div>
      </div>
      <button type="button" data-testid="changes-waiting-show" onClick={onShow}
        style={{ ...body, marginLeft: "auto", height: 32, padding: "0 14px", borderRadius: 8, border: "none", background: C.signal, color: C.navy, fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}>Show them</button>
    </div>
  );
}

/** On a supplier card: what is waiting and for how long. w = changesBySupplier(...)[id] */
export function WaitingChips({ w }) {
  const chip = (it, bank) => (
    <span key={it.id} data-testid={bank ? "bank-change-chip" : "doc-change-chip"} title={bank ? `${it.newAccount ? `${it.newAccount.bankName} •••• ${it.newAccount.last4}` : "New account"}: open the supplier to approve or reject. Payouts go to the current account until then.` : "Open the supplier to approve or reject"}
      style={{ ...body, display: "inline-flex", alignItems: "center", fontSize: 10.5, fontWeight: 800, whiteSpace: "nowrap", borderRadius: 999, padding: "3px 9px",
        color: bank ? "#B42318" : "#8A5A00", background: bank ? "#FDE4E1" : "#FFF1D6", border: `1px solid ${bank ? "#F5B5AD" : "#F0D9A8"}` }}>
      {bank ? "🏦" : "✎"} {itemText(it)} to approve · {waitedFor(it.createdAt)}
    </span>
  );
  return <>{w.bank && chip(w.bank, true)}{w.verification && chip(w.verification, false)}</>;
}

/** Finance > Payouts: the suppliers owed money that asked for a new bank account. */
export function PayoutChangesWarning({ owed, onOpenSupplier }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () => fetchWaitingChanges().then((l) => { if (alive) setList(l.filter((x) => x.kind === "bank")); }).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const owedIds = new Set((owed || []).map((o) => String(o.supplierId)));
  const shown = list.filter((x) => owedIds.has(String(x.supplierId)));
  if (!shown.length) return null;
  return (
    <div data-testid="payout-bank-change-warning" style={{ ...body, marginBottom: 16, border: "1.5px solid #F5B5AD", background: "#FDE4E1", borderRadius: 12, padding: "10px 14px", color: "#B42318", fontSize: 12.5, lineHeight: 1.55 }}>
      <b style={{ fontSize: 13 }}>⚠ {shown.length === 1 ? "A supplier you owe asked" : `${shown.length} suppliers you owe asked`} for a new bank account</b>
      {shown.map((x) => (
        <div key={x.id} style={{ marginTop: 4 }}>
          <b>{x.supplierName}</b>: the new account{x.newAccount ? ` (${x.newAccount.bankName} •••• ${x.newAccount.last4})` : ""} is waiting for approval ({waitedFor(x.createdAt)}).
          {" "}A payout recorded now goes to the account in use{x.currentAccount ? ` (${x.currentAccount.bankName} •••• ${x.currentAccount.last4})` : ""}.
          {onOpenSupplier && <> <button type="button" onClick={() => { revealWaitingChange("bank"); onOpenSupplier(x.supplierId); }} style={{ ...body, border: "none", background: "none", padding: 0, color: "#B42318", fontWeight: 800, textDecoration: "underline", cursor: "pointer", fontSize: 12.5 }}>Review the change →</button></>}
        </div>
      ))}
    </div>
  );
}
