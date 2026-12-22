import React, { useState } from "react";
import { useLang } from "./langContext";
import { tx } from "./i18n";
import { getStoredToken, SessionExpiredError, updatePriceStock } from "./auth";

// patch-supplier-bulk-cars: Products -> "Price & stock file" (mockup "Mass product listing", tab 4). Download every product as a file,
// change Price and Stock in Excel or WPS, upload it back, see what changes, apply. Nothing else changes, so nothing goes back to review.
const loadExcelJS = () => import("exceljs").then((m) => m.default || m);
const N = { navy: "#0B3146", gold: "#F9B317", ink: "#14171C", muted: "#636B78", line: "#E4E6EA", red: "#B42318", redBg: "#FBE7E5", green: "#127A4B", greenBg: "#E6F5EE", amber: "#8A5A12", amberBg: "#FDF3E1" };
const HEAD = ["ID", "OE Number / OE编号", "Item / 商品", "Cars / 车型", "Price / 价格", "Stock / 库存 (0-100)"];
const yearsOf = (ys) => { const s = [...new Set(ys)].sort((a, b) => a - b); if (!s.length) return ""; return s[0] === s[s.length - 1] ? `${s[0]}` : `${s[0]}-${s[s.length - 1]}`; };
function carsText(p) {
  const g = new Map();
  (p.fitment || []).forEach((f) => { const k = `${f.brand} ${f.model}`; if (!g.has(k)) g.set(k, []); g.get(k).push(Number(f.year)); });
  return [...g.entries()].map(([k, ys]) => `${k} ${yearsOf(ys)}`).join("; ");
}
const cellText = (v) => (v && typeof v === "object" ? String(v.result ?? v.text ?? (Array.isArray(v.richText) ? v.richText.map((t) => t.text).join("") : "")) : String(v ?? "")).trim();

export default function PriceStockPanel({ products, onDone }) {
  const { lang } = useLang();
  const L = (zh, en) => tx(lang, zh, en);
  const [changes, setChanges] = useState(null);      // [{ p, price, stock }]
  const [unknown, setUnknown] = useState(0);
  const [bad, setBad] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [waiting, setWaiting] = useState(0);      // patch-moderation-everything
  const [confirmDrop, setConfirmDrop] = useState(false);

  const download = async () => {
    setError(null);
    try {
      const ExcelJS = await loadExcelJS();
      const wb = new ExcelJS.Workbook();
      const sh = wb.addWorksheet("Price & stock", { views: [{ state: "frozen", ySplit: 1 }] });
      sh.columns = [26, 20, 36, 36, 14, 16].map((width) => ({ width }));
      sh.addRow(HEAD);
      sh.getRow(1).eachCell((c, i) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i >= 5 ? "FF1E7A52" : "FF17365D" } }; });
      products.forEach((p) => sh.addRow([p.id, p.oemNumber || "", p.nameZh || p.name || "", carsText(p), Number(p.price), Number(p.stockQuantity ?? 0)]));
      const buf = await wb.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const a = document.createElement("a"); a.href = url; a.download = `Leap_${L("价格库存", "price-stock")}_${new Date().toISOString().slice(0, 10)}.xlsx`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) { setError(err.message); }
  };

  const upload = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError(null); setDone(null); setChanges(null); setBad([]); setConfirmDrop(false);
    try {
      const ExcelJS = await loadExcelJS();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const sh = wb.worksheets[0];
      const byId = new Map(products.map((p) => [p.id, p]));
      const out = []; const wrong = []; let missing = 0;
      sh.eachRow((row, n) => {
        if (n === 1) return;
        const id = cellText(row.getCell(1).value);
        if (!id) return;
        const p = byId.get(id);
        if (!p) { missing += 1; return; }
        const price = Number(cellText(row.getCell(5).value));
        const stock = Number(cellText(row.getCell(6).value));
        if (!(price > 0) || !Number.isInteger(stock) || stock < 0 || stock > 100) { wrong.push(n); return; }
        if (Math.abs(price - Number(p.price)) > 0.0001 || stock !== Number(p.stockQuantity ?? 0)) out.push({ p, price, stock });
      });
      setChanges(out); setUnknown(missing); setBad(wrong);
    } catch (err) { setError(L("无法读取此文件，请确认它是从这里下载的 .xlsx 文件。", "Couldn't read this file: use the .xlsx downloaded here.")); }
  };

  const bigDrops = (changes || []).filter((c) => c.price < Number(c.p.price) * 0.5);
  const apply = async () => {
    if (bigDrops.length && !confirmDrop) { setConfirmDrop(true); return; }
    setBusy(true); setError(null);
    try {
      const r = await updatePriceStock(getStoredToken(), changes.map((c) => ({ id: c.p.id, price: c.price, stockQuantity: c.stock })));
      setDone(r.updated); setWaiting(r.pricesWaitingForLeap || 0); setChanges(null); setConfirmDrop(false);      // patch-moderation-everything: + the live prices waiting for Leap
      if (onDone) onDone();
    } catch (err) {
      if (err instanceof SessionExpiredError) { setError(err.message); return; }
      setError(err.message);
    } finally { setBusy(false); }
  };

  const box = { background: "#fff", border: `1px solid ${N.line}`, borderRadius: 14, padding: 16, marginBottom: 14 };
  const btn = (gold) => ({ minHeight: 40, padding: "0 16px", borderRadius: 10, border: gold ? "none" : "1px solid #CFD4DB", background: gold ? N.gold : "#fff", color: N.navy, fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "inherit" });
  return (
    <div data-testid="price-stock" style={{ fontFamily: "inherit", color: N.ink }}>
      <div style={box}>
        <div style={{ fontWeight: 800, color: N.navy, marginBottom: 4 }}>{L("1. 下载您的全部商品", "1. Download all your products")}</div>
        <div style={{ fontSize: 12.5, color: N.muted, marginBottom: 10 }}>{L(`共 ${products.length} 个商品。只修改「价格」和「库存」两列，不要修改 ID 列。`, `${products.length} products. Change only the Price and Stock columns; don't change the ID column.`)}</div>
        <button type="button" onClick={download} style={btn(true)}>{L("下载价格库存文件", "Download the price & stock file")}</button>
      </div>
      <div style={box}>
        <div style={{ fontWeight: 800, color: N.navy, marginBottom: 4 }}>{L("2. 上传修改后的文件", "2. Upload the changed file")}</div>
        <div style={{ fontSize: 12.5, color: N.muted, marginBottom: 10 }}>{L("库存为 0 的商品买家无法下单，直到补货。价格和库存的修改不需要重新审核。", "A product with stock 0 can't be ordered until restocked. Price and stock changes need no review.")}</div>
        <label style={{ ...btn(false), display: "inline-flex", alignItems: "center" }}>
          {L("选择 .xlsx 文件", "Choose the .xlsx file")}
          <input type="file" accept=".xlsx" onChange={upload} style={{ display: "none" }} data-testid="price-stock-file" />
        </label>
      </div>
      {error && <div role="alert" style={{ background: N.redBg, color: N.red, borderRadius: 10, padding: 10, fontSize: 13, marginBottom: 12 }}>{error}</div>}
      {done !== null && <div role="status" style={{ background: N.greenBg, color: N.green, borderRadius: 10, padding: 10, fontSize: 13, fontWeight: 700, marginBottom: 12 }}>✓ {L(`已更新 ${done} 个商品`, `${done} products updated`)}{waiting > 0 && <div data-testid="prices-wait-for-leap" style={{ fontWeight: 600, marginTop: 4 }}>{L(`其中 ${waiting} 个上架商品的新价格需 Leap 批准后生效（库存已更新）。`, `${waiting} new prices of live products go live once Leap approves them (their stock is updated).`)}</div>}</div>}
      {changes && (
        <div style={box}>
          <div style={{ fontWeight: 800, color: N.navy, marginBottom: 6 }}>{L(`将修改 ${changes.length} 个商品`, `${changes.length} products will change`)}</div>
          {(unknown > 0 || bad.length > 0) && (
            <div style={{ fontSize: 12.5, color: N.amber, background: N.amberBg, borderRadius: 8, padding: 8, marginBottom: 8 }}>
              {unknown > 0 && L(`${unknown} 行的 ID 不是您的商品，已忽略。`, `${unknown} rows have an ID that is not one of your products: ignored. `)}
              {bad.length > 0 && L(`第 ${bad.slice(0, 8).join("、")} 行的价格或库存无效（价格 > 0，库存 0–100），已忽略。`, `Rows ${bad.slice(0, 8).join(", ")} have a wrong price or stock (price > 0, stock 0-100): ignored.`)}
            </div>
          )}
          {changes.length > 0 && (
            <div style={{ overflowX: "auto", maxHeight: 420, overflowY: "auto", border: `1px solid ${N.line}`, borderRadius: 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead><tr>{[L("OE 编号", "OE number"), L("商品", "Item"), L("价格", "Price"), L("库存", "Stock")].map((h) => <th key={h} style={{ textAlign: "left", padding: "8px 10px", background: "#FAFBFC", borderBottom: `1px solid ${N.line}`, fontSize: 11, color: N.muted }}>{h}</th>)}</tr></thead>
                <tbody>
                  {changes.slice(0, 500).map((c) => (
                    <tr key={c.p.id}>
                      <td style={{ padding: "7px 10px", borderBottom: `1px solid ${N.line}`, fontFamily: "'JetBrains Mono', monospace" }}>{c.p.oemNumber}</td>
                      <td style={{ padding: "7px 10px", borderBottom: `1px solid ${N.line}` }}>{c.p.nameZh || c.p.name}</td>
                      <td style={{ padding: "7px 10px", borderBottom: `1px solid ${N.line}` }}>{c.price !== Number(c.p.price) ? <><s style={{ color: N.muted }}>{Number(c.p.price)}</s> <b>{c.price}</b>{c.price < Number(c.p.price) * 0.5 && <span style={{ color: N.red, fontWeight: 800 }}> ↓{Math.round(100 - (100 * c.price) / Number(c.p.price))}%</span>}</> : c.price}</td>
                      <td style={{ padding: "7px 10px", borderBottom: `1px solid ${N.line}` }}>{c.stock !== Number(c.p.stockQuantity ?? 0) ? <><s style={{ color: N.muted }}>{Number(c.p.stockQuantity ?? 0)}</s> <b>{c.stock}</b>{c.stock === 0 && <span style={{ color: N.amber, fontWeight: 800 }}> {L("缺货：无法下单", "out of stock")}</span>}</> : c.stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {confirmDrop && <div role="alert" style={{ background: N.redBg, color: N.red, borderRadius: 8, padding: 8, fontSize: 12.5, marginTop: 10 }}>{L(`${bigDrops.length} 个商品的价格降低超过 50%。确定吗？再次点击「应用」确认。`, `${bigDrops.length} prices drop by more than 50%. Sure? Press Apply again to confirm.`)}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" onClick={apply} disabled={busy || changes.length === 0} style={btn(true)} data-testid="price-stock-apply">{busy ? L("正在应用…", "Applying…") : L(`应用 ${changes.length} 项修改`, `Apply ${changes.length} changes`)}</button>
            <button type="button" onClick={() => { setChanges(null); setConfirmDrop(false); }} style={btn(false)}>{L("取消", "Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
