// patch-smart-import: Products › "Add from a file". The supplier drops the catalogue they already have (Excel .xlsx or .xls, CSV, PDF;
// several files at once). Leap reads each file (OE number, part name and car are the minimum; photos, price, stock, both languages when
// the file has them), finds each car in Leap's car list, and shows everything for review. Saving: a row with a price goes to Leap's review
// like any new product; a row without a price is kept as a draft ("add the price"); a car Leap's list doesn't have is not saved, and Leap
// can be told about it. Nothing is saved until the supplier presses Save.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { C, useBodyFont } from "./theme";
import { Card } from "./components/ui";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken, readImportFile, sendMissingCars, bulkImportProducts, learnCategoryWords, SessionExpiredError } from "./auth";

const PAGE = 100;

// patch-import-example: the example file, made in the browser when asked (the same columns and rows as the example on the page)
const loadExcelJS = () => import("exceljs").then((m) => m.default || m);
export async function downloadExampleFile(t) {
  const ExcelJS = await loadExcelJS();
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet(t.legendMust === "必须有" ? "商品" : "Products");
  const head = [t.minOe, t.minName, t.minCar, t.optYears, t.optPrice, t.optStock];
  sheet.addRow(head);
  t.exRows.forEach((r) => sheet.addRow(r));
  sheet.columns = [{ width: 20 }, { width: 28 }, { width: 24 }, { width: 12 }, { width: 10 }, { width: 10 }];
  const top = sheet.getRow(1);
  top.font = { bold: true };
  top.eachCell((cell, i) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i <= 3 ? "FFFFE9A8" : "FFE8ECF0" } }; });
  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = t.exampleName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** patch-import-example (design A, confirmed with the person via mockup): a small example sheet: the 3 must-have columns in gold. */
function ExampleSheet({ t }) {
  const zh = { fontFamily: "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif" };
  const cell = { border: "1px solid #E3E7EB", padding: "6px 8px", whiteSpace: "nowrap", textAlign: "left" };
  const must = { ...cell, background: "#FFFBEF", fontWeight: 700 };
  const th = { ...cell, background: "#F3F5F7", fontSize: 11.5, color: "#3B4652" };
  const thMust = { ...th, background: "#FFF4D6", color: "#6B4500" };
  const hasHan = (v) => /[\u4e00-\u9fff]/.test(String(v));
  const [busy, setBusy] = useState(false);
  return (
    <div data-testid="import-example" style={{ maxWidth: 900, margin: "18px auto 0" }}>
      <div style={{ border: "1px solid #CFD6DC", borderRadius: 10, overflow: "hidden", background: "#fff" }}>
        <div style={{ background: "#1D6F42", color: "#fff", fontWeight: 800, fontSize: 12, padding: "6px 10px", display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ background: "#fff", color: "#1D6F42", borderRadius: 3, padding: "0 4px", fontSize: 11 }}>X</span>{t.exampleFile}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead><tr>
              <th style={{ ...th, width: 28 }} />
              <th style={thMust}>{t.minOe}</th><th style={thMust}>{t.minName}</th><th style={thMust}>{t.minCar}</th>
              <th style={th}>{t.optYears}</th><th style={th}>{t.optPrice}</th><th style={th}>{t.optStock}</th><th style={th}>{t.optPhoto}</th>
            </tr></thead>
            <tbody>
              {t.exRows.map((r, i) => (
                <tr key={i}>
                  <td style={{ ...th, textAlign: "center", color: "#8A939C", fontSize: 11 }}>{i + 1}</td>
                  {r.slice(0, 3).map((v, k) => <td key={k} style={{ ...must, ...(hasHan(v) ? zh : {}) }}>{v}</td>)}
                  {r.slice(3).map((v, k) => <td key={k} style={cell}>{v}</td>)}
                  <td style={cell}>{i < 2 ? <span aria-hidden="true" style={{ display: "inline-block", width: 26, height: 26, borderRadius: 5, verticalAlign: "middle", background: "#DDE2E7 radial-gradient(ellipse at 50% 55%, #9AA3AD 0 28%, transparent 29%)" }} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div style={{ display: "flex", gap: 14, fontSize: 12, color: C.muted, marginTop: 8, flexWrap: "wrap" }}>
        <span><span style={{ display: "inline-block", width: 11, height: 11, borderRadius: 3, background: "#FFF4D6", border: "1px solid #E9C66B", marginInlineEnd: 5, verticalAlign: -1 }} />{t.legendMust}</span>
        <span><span style={{ display: "inline-block", width: 11, height: 11, borderRadius: 3, background: "#F3F5F7", border: "1px solid #DFE3E7", marginInlineEnd: 5, verticalAlign: -1 }} />{t.legendOpt}</span>
      </div>
      <button type="button" data-testid="import-example-download" disabled={busy}
        onClick={async () => { setBusy(true); try { await downloadExampleFile(t); } finally { setBusy(false); } }}
        style={{ marginTop: 10, background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 13, fontWeight: 800, color: C.navy, textDecoration: "underline", textUnderlineOffset: 3 }}>
        ⬇ {t.downloadExample}
      </button>
    </div>
  );
}
const BATCH = 400;
const T = {
  zh: {
    title: "从文件添加商品", drop: "把您的商品目录拖到这里，或选择文件", dropSub: "可一次选择多个文件。用您自己的格式，不需要模板。", choose: "选择文件",
    formats: "Excel（.xlsx / .xls）· CSV · PDF", min: "每个商品至少需要：", minOe: "OE 编号", minName: "配件名称", minCar: "车型",
    // patch-import-example: the example sheet under the drop box
    alsoUsed: "有的话也会使用：", optPrice: "价格", optStock: "库存", optYears: "年款", optPhoto: "照片", exampleFile: "我的商品目录.xlsx · 示例",
    legendMust: "必须有", legendOpt: "有的话会使用（没有价格的商品保存为草稿）", downloadExample: "下载示例文件（.xlsx）", exampleName: "Leap-示例商品目录.xlsx",
    exRows: [["7105412CRVM200", "后保险杠包角（右侧）", "广汽 GS3 影速", "2023-2026", 225, 10], ["S30-4433010", "左后尾灯", "长安 CS35 Plus", "2019-2022", 580, 4], ["23423432", "空调滤清器壳", "比亚迪 宋 Plus", "", "", ""]],
    also: "文件中有的也会使用：照片、价格、库存、品牌、年款、中英文名称、位置（左/右/前…）。", reading: "正在读取", read: "已读取", failed: "无法读取",
    products: "个商品", photos: "有照片", prices: "有价格", cars: "车型", scanned: "这是扫描版 PDF（图片，没有文字），无法读取。", noTable: "没有找到含 OE 编号和名称的表格。",
    review: "检查商品", all: "全部", needPrice: "需要价格", carMissing: "车型不在 Leap 车型库", inShop: "店铺中已有", dup: "文件中重复",
    photo: "照片", oe: "OE 编号", name: "名称", car: "车型", catPart: "分类 › 部件", price: "价格", stock: "库存", allYears: "全部年份",
    setPrice: "为勾选的商品设置价格", tickShown: "勾选显示的", priceFor: "价格（每件）", apply: "应用", save: "保存", saving: "正在保存…",
    willSave: (a, b) => `将保存 ${a} 个商品（${b} 个没有价格的会保存为草稿）`, notSaved: (n) => `${n} 个商品的车型不在 Leap 车型库，不会保存`,
    doneTitle: "已保存", toReview: "已提交 Leap 审核", drafts: "已存为草稿（在「未发布」中补全）", updated: "已更新价格", unchanged: "店铺中已有，未更改", errors: "未能保存",
    tellLeap: "告诉 Leap 添加这些车型", told: "已告诉 Leap", again: "添加更多文件", prev: "上一页", next: "下一页", fixedOe: "OE 编号中的俄文字母已更正",
    sending: "正在发送文件…", readingIt: "Leap 正在读取…", ready: "完成 ✓", fileOf: (a, b) => `第 ${a} / ${b} 个文件`, filesRead: (n) => `已读取 ${n} 个文件`, steps: ['发送', '读取', '待检查'],      // patch-import-progress
    noFiles: "还没有文件。", page: (a, b) => `第 ${a} / ${b} 页`, none: "没有符合的商品。", dupOf: "与上面的商品相同",
    // patch-exact-fit
    whichYears: "适用哪一代？（文件中没有年款）", whichSub: "为每个车型选择配件适用的一代或几代。不选择的话，买家会看到「卖家未提供年款，请核对 OE 编号」，而不是「确认适配」。",
    parts: (n) => `${n} 个商品`, notSure: "不确定（全部年份）", fromOe: "按 OE 编号（Leap 已有）", fromName: "按名称", confirm: "确认", confirmed: "已确认",
    confirmAll: (n) => `确认全部 ${n} 个名称提示`, chosenAbove: "按上面的选择", notGiven: "全部年份 · 未提供", versionsOf: "版本",
    // patch-category-from-name
    catCheck: "请核对分类", catNone: "没有分类", srcLearned: "✓ 已学习", srcList: "✓ Leap 部件表", srcWord: "✓ 词库", srcYou: "✓ 您的选择", srcFile: "✓ 文件中", srcCheck: "请核对", srcNone: "请选择",
    chooseCat: "— 分类 —", choosePart: "— 部件 —", position: "位置", learnedFor: (w) => `之前为“${w}”选择过`, remember: (w, c, n) => `Leap 会记住：“${w}” → ${c}${n ? ` · 另外 ${n} 行已更新` : ''}`,
    learnNote: "更改任何一行的分类，Leap 会为这些词记住它（对所有供应商有效）。名称相同的其他行会立即跟着改变。",
  },
  en: {
    title: "Add products from a file", drop: "Drop your catalogue here, or choose files", dropSub: "Several files at once are fine. Your own format: no template needed.", choose: "Choose files",
    formats: "Excel (.xlsx / .xls) · CSV · PDF", min: "Needed for each product:", minOe: "OE number", minName: "Part name", minCar: "Car model",
    // patch-import-example: the example sheet under the drop box
    alsoUsed: "Also used if you have them:", optPrice: "Price", optStock: "Stock", optYears: "Years", optPhoto: "Photo", exampleFile: "my-catalogue.xlsx · example",
    legendMust: "Must have", legendOpt: "Used if you have it (a row without a price is kept as a draft)", downloadExample: "Download example file (.xlsx)", exampleName: "Leap-example-catalogue.xlsx",
    exRows: [["7105412CRVM200", "后保险杠包角（右侧）", "GAC GS3 Emzoom", "2023-2026", 225, 10], ["S30-4433010", "Rear taillight, Left", "Changan CS35 Plus", "2019-2022", 580, 4], ["23423432", "空调滤清器壳", "BYD Song Plus", "", "", ""]],
    also: "Also used when the file has them: photos, price, stock, brand, years, English and Chinese names, position (left / right / front…).", reading: "Reading", read: "Read", failed: "Could not read",
    products: "products", photos: "with a photo", prices: "with a price", cars: "Cars", scanned: "This is a scanned PDF (pictures, no text): it can't be read.", noTable: "No table with OE numbers and names was found.",
    review: "Review the products", all: "All", needPrice: "Needs a price", carMissing: "Car not in Leap's list", inShop: "Already in your shop", dup: "Twice in the files",
    photo: "Photo", oe: "OE number", name: "Name", car: "Car", catPart: "Category › Part", price: "Price", stock: "Stock", allYears: "all years",
    setPrice: "Set a price for the ticked rows", tickShown: "Tick the rows shown", priceFor: "Price (each)", apply: "Apply", save: "Save", saving: "Saving…",
    willSave: (a, b) => `${a} products will be saved (${b} without a price as drafts)`, notSaved: (n) => `${n} products are for cars not in Leap's list and won't be saved`,
    doneTitle: "Saved", toReview: "Sent to Leap for review", drafts: "Kept as drafts (finish them in Not published)", updated: "Price updated", unchanged: "Already in your shop, unchanged", errors: "Not saved",
    tellLeap: "Tell Leap to add these cars", told: "Leap has been told", again: "Add more files", prev: "Previous", next: "Next", fixedOe: "Russian letters in the OE number were corrected",
    sending: "Sending the file…", readingIt: "Leap is reading it…", ready: "Done ✓", fileOf: (a, b) => `file ${a} of ${b}`, filesRead: (n) => `${n} files read`, steps: ['Send', 'Read', 'Ready to check'],      // patch-import-progress
    noFiles: "No file yet.", page: (a, b) => `Page ${a} of ${b}`, none: "No product matches.", dupOf: "Same as a product above",
    // patch-exact-fit
    whichYears: "Which generation? (the file gives no years)", whichSub: "Pick the generation(s) the parts of each car are for. Without it, buyers see \"years not given by the seller — check the OE number\" instead of \"Confirmed fit\".",
    parts: (n) => `${n} products`, notSure: "Not sure (all years)", fromOe: "From the OE number (already in Leap)", fromName: "From the name", confirm: "Confirm", confirmed: "Confirmed",
    confirmAll: (n) => `Confirm all ${n} name clues`, chosenAbove: "as chosen above", notGiven: "all years · not given", versionsOf: "versions",
    // patch-category-from-name
    catCheck: "Please check the category", catNone: "No category", srcLearned: "✓ Learned", srcList: "✓ Leap's list", srcWord: "✓ Word list", srcYou: "✓ Your choice", srcFile: "✓ From the file", srcCheck: "Please check", srcNone: "Pick",
    chooseCat: "— category —", choosePart: "— part —", position: "Position", learnedFor: (w) => `chosen before for “${w}”`, remember: (w, c, n) => `Leap will remember: “${w}” → ${c}${n ? ` · ${n} more row${n > 1 ? 's' : ''} updated` : ''}`,
    learnNote: "Change any row's category and Leap remembers it for those words, for every supplier. Other rows with the same words follow straight away.",
  },
};

const imgUrl = (u) => (u && !/^https?:/.test(u) ? `${API_BASE_URL}${u}` : u);
const rowKey = (p) => `${p.oe}|${(p.nameZh || p.nameEn || '').replace(/\s+/g, '')}|${p.car && p.car.ok ? `${p.car.brand}|${p.car.model}|${p.car.years}` : ''}`;

const IMPORT_MAX_MB = 200;      // patch-big-import-files: the same limit as the server

export default function SmartImport({ onSaved, onSessionExpired, forCar = null }) {      // patch-opp-add-choice: forCar { text, years, label } from Opportunities
  const { lang } = useLang();
  const font = useBodyFont();
  const t = T[lang === 'zh' ? 'zh' : 'en'];
  const [files, setFiles] = useState([]);          // [{ name, state: 'reading'|'done'|'error', summary, error }]
  const [rows, setRows] = useState([]);            // every product of every file, in order
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [ticked, setTicked] = useState(() => new Set());
  const [bulkPrice, setBulkPrice] = useState('');
  const [saving, setSaving] = useState(null);      // { done, total }
  const [result, setResult] = useState(null);
  const [told, setTold] = useState(false);
  const [error, setError] = useState(null);
  // patch-exact-fit: the cars the files give no years for (key "brand|model" -> { key, label, count, generations }) and the generation(s) picked for each
  const [groups, setGroups] = useState({});
  const [picked, setPicked] = useState({});      // key -> [generation ids] (none = not sure)
  // patch-category-from-name: Leap's categories and parts (for the lists), the choices to remember, and the last "Leap will remember" note
  const [catalog, setCatalog] = useState([]);
  const [chosen, setChosen] = useState({});      // words -> { category, part }
  const [rememberNote, setRememberNote] = useState('');
  const inputRef = useRef(null);
  const [car, setCar] = useState(forCar && forCar.text ? forCar : null);      // patch-opp-add-choice: the gold tag; ✕ removes it (a normal file)
  // patch-import-progress: the drop box shows a percentage donut while files are sent and read.
  // Each file has an equal share. Sending = the first 40% of a file's share (measured); reading = the other 60%, estimated from the
  // file's size and type (Leap does not report its own progress), stopping at 97% until Leap answers.
  const [prog, setProg] = useState(null);      // { i, n, name, phase: 'send'|'read'|'done', send, readStart, readMs }
  const [, setNow] = useState(0);
  useEffect(() => {
    if (!prog || prog.phase === 'done') return undefined;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [prog]);

  const addFiles = async (list) => {
    const chosen = Array.from(list || []).filter((f) => /\.(xlsx|xls|csv|pdf|txt)$/i.test(f.name));
    if (!chosen.length) return;
    setResult(null); setError(null);
    setFiles((prev) => [...prev, ...chosen.map((f) => ({ name: f.name, state: 'reading' }))]);
    for (const [i, f] of chosen.entries()) {      // one file at a time: the big PDFs take a while
      if ((f.size || 0) > IMPORT_MAX_MB * 1048576) {      // patch-big-import-files: say so straight away, before a long upload
        const mbText = Math.round(f.size / 1048576);
        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'error', error: `This file is ${mbText} MB; the most Leap can read is ${IMPORT_MAX_MB} MB. Split it into smaller files, or make the pictures smaller in Excel: click a picture → Picture Format → Compress Pictures → untick "Apply only to this picture" → choose 150 ppi → OK, then save.` } : x)));
        continue;
      }
      const mb = Math.max(0.3, (f.size || 0) / 1048576);
      const readMs = Math.min(120000, Math.max(1000, (/\.pdf$/i.test(f.name) ? 1500 : /\.csv$/i.test(f.name) ? 300 : 600) * mb));
      setProg({ i, n: chosen.length, name: f.name, phase: 'send', send: 0, readStart: 0, readMs });
      const onProgress = (e) => setProg((p) => (!p || p.i !== i ? p : e.phase === 'send' ? { ...p, send: e.fraction } : p.phase === 'read' ? p : { ...p, phase: 'read', send: 1, readStart: Date.now() }));
      try {
        const r = await readImportFile(getStoredToken(), f, onProgress, car);      // patch-opp-add-choice
        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'done', summary: r.file, problems: r.problems } : x)));
        setGroups((prev) => {      // patch-exact-fit: the same car in several files is one group
          const next = { ...prev };
          for (const g of r.carGroups || []) {
            const old = next[g.key];
            next[g.key] = old ? { ...old, generations: [...old.generations, ...g.generations.filter((x) => !old.generations.some((o) => o.id === x.id))] } : g;
          }
          return next;
        });
        if (Array.isArray(r.catalog) && r.catalog.length) setCatalog(r.catalog);      // patch-category-from-name
        setRows((prev) => {
          const seen = new Set(prev.map(rowKey));
          return [...prev, ...r.products.map((p) => { const k = rowKey(p); const dup = seen.has(k); seen.add(k); return { ...p, dup, price: p.price ?? '', stock: p.stock ?? '' }; })];
        });
      } catch (err) {
        if (err instanceof SessionExpiredError) { setProg(null); if (onSessionExpired) onSessionExpired(); return; }
        setFiles((prev) => prev.map((x) => (x.name === f.name && x.state === 'reading' ? { ...x, state: 'error', error: err.message } : x)));
      }
    }
    setProg({ i: chosen.length - 1, n: chosen.length, name: chosen.length > 1 ? t.filesRead(chosen.length) : chosen[chosen.length - 1].name, phase: 'done' });
    setTimeout(() => setProg((p) => (p && p.phase === 'done' ? null : p)), 900);
  };
  const progPct = () => {
    if (!prog) return 0;
    if (prog.phase === 'done') return 100;
    const local = prog.phase === 'send' ? 40 * Math.min(1, prog.send || 0) : 40 + Math.min(57, 60 * ((Date.now() - prog.readStart) / prog.readMs));
    return Math.min(99, ((prog.i + local / 100) / prog.n) * 100);
  };

  const needPrice = (p) => !(Number(p.price) > 0);
  const counts = useMemo(() => ({
    all: rows.length, needPrice: rows.filter((p) => p.car.ok && !p.dup && needPrice(p)).length, carMissing: rows.filter((p) => !p.car.ok).length,
    inShop: rows.filter((p) => p.inShop).length, dup: rows.filter((p) => p.dup).length,
    catCheck: rows.filter((p) => !p.part && p.partMatch === 'many').length, catNone: rows.filter((p) => !p.part && p.partMatch !== 'many').length,      // patch-category-from-name
  }), [rows]);
  const shown = useMemo(() => rows.map((p, i) => ({ p, i })).filter(({ p }) => (filter === 'all' ? true : filter === 'needPrice' ? p.car.ok && !p.dup && needPrice(p) : filter === 'carMissing' ? !p.car.ok : filter === 'inShop' ? p.inShop : filter === 'catCheck' ? !p.part && p.partMatch === 'many' : filter === 'catNone' ? !p.part && p.partMatch !== 'many' : p.dup)), [rows, filter]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const pageRows = shown.slice(page * PAGE, page * PAGE + PAGE);
  const saveable = rows.filter((p) => p.car.ok && !p.dup && p.oe && (p.nameZh || p.nameEn));
  const missingCars = useMemo(() => { const m = new Map(); for (const p of rows) if (!p.car.ok && p.car.text) m.set(p.car.text.replace(/\s+/g, ' '), (m.get(p.car.text.replace(/\s+/g, ' ')) || 0) + 1); return [...m.entries()].map(([text, count]) => ({ text, count })); }, [rows]);
  const setRow = (i, patch) => setRows((prev) => prev.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const tick = (i) => setTicked((prev) => { const n = new Set(prev); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const applyPrice = () => {
    const v = Number(bulkPrice);
    if (!(v > 0)) return;
    setRows((prev) => prev.map((p, k) => (ticked.has(k) ? { ...p, price: String(v) } : p)));
    setTicked(new Set()); setBulkPrice('');
  };

  // patch-exact-fit: what a row's car is narrowed to: the OE number already in Leap, a name clue the supplier confirmed, or the generation(s) picked for the car above
  const fitOf = (p) => {
    const f = p.fit;
    if (!f) return null;
    if (f.source === 'oe') return { generationIds: f.generationIds, years: f.years || undefined, versions: f.versions || undefined, how: 'oe' };
    if (f.source === 'name' && p.fitOk) {
      const gens = f.generationIds || (f.versions ? Object.keys(f.versions) : null) || picked[f.group] || null;
      if (gens && gens.length) return { generationIds: gens, versions: f.versions || undefined, how: 'name' };
    }
    const g = picked[f.group];
    return g && g.length ? { generationIds: g, how: 'picked' } : null;
  };
  const yearsOfGens = (key, ids) => ((groups[key] && groups[key].generations) || []).filter((g) => (ids || []).map(String).includes(String(g.id))).map((g) => g.years).join(', ');
  const nameClues = rows.filter((p) => p.fit && p.fit.source === 'name' && !p.fitOk);
  const groupList = Object.values(groups);

  // patch-category-from-name: the supplier's category for a row: the rows with the same words follow, and Leap remembers it on save
  const catName = (id) => { const c = catalog.find((x) => x.id === id); return c ? ((lang === 'zh' && c.nameZh) || c.nameEn) : id; };
  const partName = (cid, en) => { const c = catalog.find((x) => x.id === cid); const x = c && c.parts.find((y) => y.nameEn === en); return x ? ((lang === 'zh' && x.nameZh) || x.nameEn) : en; };
  const chooseCat = (i, category, part) => {
    const row = rows[i];
    if (!part) { setRow(i, { category: category || null, part: null, partSource: null, partMatch: 'none' }); return; }
    const words = row.words;
    let more = 0;
    setRows(rows.map((p, k) => {
      if (k === i) return { ...p, category, part, partSource: 'you', partMatch: 'found', position: p.position };
      if (words && p.words === words && (p.category !== category || p.part !== part) && p.partSource !== 'file') { more += 1; return { ...p, category, part, partSource: 'learned', partMatch: 'found', partKey: words }; }
      return p;
    }));
    if (words && words.length >= 2) setChosen((prev) => ({ ...prev, [words]: { category, part } }));
    setRememberNote(t.remember(words || '', `${catName(category)} · ${partName(category, part)}`, more));
  };

  const save = async () => {
    setError(null);
    const items = saveable.map((p) => {
      const name = [p.nameZh || p.nameEn, p.note && p.note.length <= 20 ? p.note : ''].filter(Boolean).join(' ');
      return {
        oemNumber: p.oe, itemName: name, nameZh: p.nameZh ? [p.nameZh, p.note && p.note.length <= 20 ? p.note : ''].filter(Boolean).join(' ') : undefined, nameEn: p.nameEn || undefined,
        price: Number(p.price) > 0 ? Number(p.price) : undefined, stockQuantity: Number.isInteger(Number(p.stock)) && Number(p.stock) >= 1 ? Math.min(100, Number(p.stock)) : undefined,
        car: { brand: p.car.brand, model: p.car.model, years: p.car.years || '' }, fit: (() => { const f = fitOf(p); return f ? { generationIds: f.generationIds, years: f.years, versions: f.versions } : undefined; })(), category: p.category || undefined, part: p.part || undefined, position: p.position || undefined, images: p.photos || [],
      };
    });
    const out = { review: 0, drafts: 0, updated: 0, unchanged: 0, errors: [] };
    setSaving({ done: 0, total: items.length });
    try {
      for (let k = 0; k < items.length; k += BATCH) {
        const part = items.slice(k, k + BATCH);
        const r = await bulkImportProducts(getStoredToken(), { fromFile: true, items: part });
        for (const x of r.results || []) {
          if (!x.success) out.errors.push(`${part[x.index].oemNumber}: ${x.error}`);
          else if (x.status === 'translating') out.review += 1;
          else if (x.status === 'draft') out.drafts += 1;
          else if (x.status === 'updated') out.updated += 1;
          else out.unchanged += 1;
        }
        setSaving({ done: Math.min(items.length, k + BATCH), total: items.length });
      }
      const learn = Object.entries(chosen).map(([words, c]) => ({ words, category: c.category, part: c.part }));      // patch-category-from-name: best effort
      if (learn.length) learnCategoryWords(getStoredToken(), learn).catch(() => {});
      setResult(out); setRows([]); setFiles([]); setTicked(new Set()); setGroups({}); setPicked({}); setChosen({}); setRememberNote('');
      if (onSaved) onSaved();
    } catch (err) {
      if (err instanceof SessionExpiredError) { if (onSessionExpired) onSessionExpired(); return; }
      setError(err.message);
      setResult(out.review + out.drafts + out.updated ? out : null);
    } finally {
      setSaving(null);
    }
  };
  const tell = async () => {
    try { await sendMissingCars(getStoredToken(), missingCars); setTold(true); } catch (err) { if (err instanceof SessionExpiredError) { if (onSessionExpired) onSessionExpired(); return; } setError(err.message); }
  };

  const chip = (on) => ({ ...font, minHeight: 36, padding: '0 12px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', border: `1.5px solid ${on ? C.ink : C.line}`, background: on ? C.ink : '#fff', color: on ? '#fff' : C.ink });
  const btn = (gold) => ({ ...font, minHeight: 40, padding: '0 16px', borderRadius: 10, fontSize: 13.5, fontWeight: 800, cursor: 'pointer', border: gold ? 'none' : `1.5px solid ${C.line}`, background: gold ? C.signal : '#fff', color: C.navy });
  const pill = (bg, fg) => ({ ...font, display: 'inline-block', fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: '2px 9px', background: bg, color: fg, whiteSpace: 'nowrap' });
  const inp = { ...font, height: 32, width: 84, border: `1.5px solid ${C.line}`, borderRadius: 8, padding: '0 8px', fontSize: 14 };
  const reading = files.some((f) => f.state === 'reading');

  return (
    <div style={{ ...font, display: 'flex', flexDirection: 'column', gap: 16 }} data-testid="smart-import">
      {result && <Card title={t.doneTitle}>
        <div style={{ padding: '14px 20px', display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 14 }} data-testid="smart-result">
          <span style={pill(C.gaugeBg, C.gauge)}>{t.toReview}: {result.review}</span>
          <span style={pill(C.amberBg, C.amber)}>{t.drafts}: {result.drafts}</span>
          {result.updated > 0 && <span style={pill('#E8F0FB', '#1D4E89')}>{t.updated}: {result.updated}</span>}
          {result.unchanged > 0 && <span style={pill('#EEF0F3', C.muted)}>{t.unchanged}: {result.unchanged}</span>}
          {result.errors.length > 0 && <div style={{ width: '100%', color: C.red, fontSize: 12.5 }}>{t.errors}: {result.errors.slice(0, 8).join(' · ')}{result.errors.length > 8 ? ` … +${result.errors.length - 8}` : ''}</div>}
        </div>
      </Card>}

      <Card title={t.title}>
        <div style={{ padding: 18 }}>
          {car && <div data-testid="for-car" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>      {/* patch-opp-add-choice */}
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#FDF1D3', color: '#0B3146', border: '1px solid #F2CF73', borderRadius: 999, padding: '5px 8px 5px 12px', fontWeight: 800, fontSize: 13 }}>
              🚗 {lang === 'zh' ? '适用车型：' : 'For this car:'} {car.label || car.text}
              <button type="button" aria-label="remove the car" data-testid="for-car-remove" disabled={Boolean(prog)} onClick={() => setCar(null)} style={{ border: 'none', background: 'rgba(11,49,70,0.1)', color: '#0B3146', borderRadius: 999, width: 22, height: 22, cursor: 'pointer', fontWeight: 800, lineHeight: '22px', padding: 0 }}>✕</button>
            </span>
            <span style={{ fontSize: 12.5, color: C.muted }}>{lang === 'zh' ? '文件中没有写车型的行将使用这辆车；写了车型的行保持不变。' : 'Rows of the file that name no car get this car; rows that name their own car keep it.'}</span>
          </div>}
          <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!prog) addFiles(e.dataTransfer.files); }}
            style={{ border: prog ? '2px solid #BFD8E8' : `2px dashed #B9C6D3`, borderRadius: 14, padding: '24px 16px', textAlign: 'center', background: prog ? '#F7FAFC' : '#FAFBFC', minHeight: 214, display: prog ? 'grid' : 'block', placeItems: 'center' }}>
            {prog ? (() => {      /* patch-import-progress: the donut, while files are sent and read */
              const pct = progPct(); const R = 58; const L = 2 * Math.PI * R; const done = prog.phase === 'done';
              const st = (on, ok) => ({ borderRadius: 99, padding: '3px 10px', fontSize: 12, fontWeight: 700, background: ok ? C.gaugeBg : on ? C.navy : '#EEF0F3', color: ok ? C.gauge : on ? '#fff' : C.muted });
              return (
                <div data-testid="smart-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(pct)} style={{ display: 'flex', alignItems: 'center', gap: 26, textAlign: 'left', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <div style={{ position: 'relative', width: 150, height: 150, flex: 'none' }}>
                    <svg width="150" height="150" style={{ transform: 'rotate(-90deg)' }}>
                      <circle cx="75" cy="75" r={R} fill="none" stroke="#E6ECF1" strokeWidth="14" />
                      <circle cx="75" cy="75" r={R} fill="none" stroke={done ? C.gauge : C.signal} strokeWidth="14" strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset .2s linear' }} />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                      <div style={{ textAlign: 'center' }}><div style={{ fontSize: 30, fontWeight: 800, color: C.navy }}>{Math.floor(pct)}%</div>{prog.n > 1 && !done && <div style={{ fontSize: 11.5, fontWeight: 700, color: C.muted }}>{t.fileOf(prog.i + 1, prog.n)}</div>}</div>
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: C.ink, marginBottom: 4 }}>{done ? t.ready : prog.phase === 'send' ? t.sending : t.readingIt}</div>
                    <div style={{ fontSize: 13, color: C.muted, marginBottom: 10, maxWidth: 420, wordBreak: 'break-all' }}>{prog.name}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span style={st(prog.phase === 'send', prog.phase !== 'send')}>1 · {t.steps[0]}</span>
                      <span style={st(prog.phase === 'read', done)}>2 · {t.steps[1]}</span>
                      <span style={st(false, done)}>3 · {t.steps[2]}</span>
                    </div>
                  </div>
                </div>
              );
            })() : <>
            <div style={{ fontSize: 17, fontWeight: 800, color: C.ink }}>{t.drop}</div>
            {/* patch-products-tidy: no "Several files at once…" line */}
            <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, margin: '10px 0' }}>{t.formats}</div>
            <input ref={inputRef} type="file" multiple accept=".xlsx,.xls,.csv,.pdf" style={{ display: 'none' }} data-testid="smart-file" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            <button type="button" style={btn(true)} disabled={reading || Boolean(saving)} onClick={() => inputRef.current && inputRef.current.click()}>{rows.length ? t.again : t.choose}</button>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginTop: 12, fontSize: 12.5 }}>
              <span style={{ color: C.muted }}>{t.min}</span>{[t.minOe, t.minName, t.minCar].map((x) => <span key={x} style={pill(C.navy, '#fff')}>{x}</span>)}
              <span style={{ color: C.muted, marginInlineStart: 8 }}>{t.alsoUsed}</span>{[t.optPrice, t.optStock, t.optYears, t.optPhoto].map((x) => <span key={x} style={pill('#E8ECF0', '#3B4652')}>{x}</span>)}
            </div>
            {!rows.length && !files.length && <ExampleSheet t={t} />}{/* patch-import-example: until a file is added */}
            {/* patch-products-tidy: no "Also used when the file has them…" line */}
            </>}
          </div>
          {files.length > 0 && <div style={{ display: 'grid', gap: 10, marginTop: 14 }} data-testid="smart-files">
            {files.map((f, k) => <div key={k} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 14px' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <b style={{ fontSize: 14 }}>{f.name}</b>
                {f.state === 'reading' && <span style={pill('#EEF0F3', C.muted)}>{t.reading}…</span>}
                {f.state === 'error' && <span style={pill(C.redBg, C.red)}>{t.failed}: {f.error}</span>}
                {f.state === 'done' && <>
                  <span style={pill('#E8F0FB', '#1D4E89')}>{f.summary.products} {t.products}</span>
                  <span style={pill('#EEF0F3', C.muted)}>{f.summary.photos} {t.photos}</span>
                  <span style={pill(f.summary.prices ? C.gaugeBg : C.amberBg, f.summary.prices ? C.gauge : C.amber)}>{f.summary.prices || 0} {t.prices}</span>
                </>}
              </div>
              {f.state === 'done' && f.summary.scanned && <div style={{ fontSize: 12.5, color: C.red, marginTop: 6 }}>{t.scanned}</div>}
              {f.state === 'done' && !f.summary.scanned && f.summary.noTable && <div style={{ fontSize: 12.5, color: C.red, marginTop: 6 }}>{t.noTable}</div>}
              {f.state === 'done' && (f.problems || []).map((pr, n) => <div key={n} style={{ fontSize: 12.5, color: C.red, marginTop: 6 }}>{pr.error}</div>)}
              {f.state === 'done' && f.summary.cars && f.summary.cars.length > 0 && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, fontSize: 12 }}>
                <span style={{ color: C.muted }}>{t.cars}:</span>
                {f.summary.cars.map((c) => <span key={c.label} style={pill(c.ok ? C.gaugeBg : C.redBg, c.ok ? C.gauge : C.red)}>{c.ok ? '✓' : '⚠'} {c.label.replace(/^✗ /, '').replace(/\s+/g, ' ')} · {c.count}</span>)}
              </div>}
            </div>)}
          </div>}
        </div>
      </Card>

      {rows.length > 0 && groupList.length > 0 && <Card title={t.whichYears}>      {/* patch-exact-fit */}
        <div style={{ padding: '12px 18px 16px', display: 'grid', gap: 14 }} data-testid="smart-groups">
          <div style={{ fontSize: 12.5, color: C.muted }}>{t.whichSub}</div>
          {groupList.map((g) => {
            const sel = picked[g.key] || [];
            const toggle = (id) => setPicked((prev) => { const cur = prev[g.key] || []; return { ...prev, [g.key]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }; });
            return (
              <div key={g.key} data-testid="smart-group" style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 12px' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}><b style={{ fontSize: 14 }}>{g.label}</b><span style={pill('#EEF0F3', C.muted)}>{t.parts(g.count)}</span></div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {g.generations.map((gen) => {
                    const on = sel.includes(gen.id);
                    return (
                      <button key={gen.id} type="button" data-testid="smart-gen" aria-pressed={on} onClick={() => toggle(gen.id)}
                        style={{ ...font, width: 132, padding: 6, borderRadius: 10, cursor: 'pointer', textAlign: 'center', border: `2px solid ${on ? C.navy : C.line}`, background: on ? '#EEF4F8' : '#fff' }}>
                        <div style={{ height: 62, borderRadius: 7, background: '#F3F5F7', display: 'grid', placeItems: 'center', overflow: 'hidden', marginBottom: 4 }}>
                          {gen.photoUrl ? <img src={imgUrl(gen.photoUrl)} alt="" loading="lazy" style={{ maxWidth: '100%', maxHeight: 62, objectFit: 'contain' }} /> : <span style={{ fontSize: 22, color: '#B9C6D3' }}>🚗</span>}
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{on ? '✓ ' : ''}{gen.years}</div>
                        {gen.name && <div style={{ fontSize: 11, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{gen.name}</div>}
                      </button>
                    );
                  })}
                  <button type="button" data-testid="smart-gen-none" aria-pressed={!sel.length} onClick={() => setPicked((prev) => ({ ...prev, [g.key]: [] }))}
                    style={{ ...font, width: 132, minHeight: 96, padding: 6, borderRadius: 10, cursor: 'pointer', border: `2px dashed ${!sel.length ? C.amber : C.line}`, background: !sel.length ? C.amberBg : '#fff', color: !sel.length ? C.amber : C.muted, fontSize: 12.5, fontWeight: 700 }}>{t.notSure}</button>
                </div>
              </div>
            );
          })}
          {nameClues.length > 0 && <div><button type="button" data-testid="smart-confirm-all" style={{ ...btn(false), minHeight: 34 }}
            onClick={() => setRows((prev) => prev.map((p) => (p.fit && p.fit.source === 'name' ? { ...p, fitOk: true } : p)))}>✓ {t.confirmAll(nameClues.length)}</button></div>}
        </div>
      </Card>}

      {rows.length > 0 && <Card title={`${t.review} · ${rows.length}`} action={<button type="button" data-testid="smart-save" style={btn(true)} disabled={!saveable.length || Boolean(saving) || reading} onClick={save}>{saving ? `${t.saving} ${saving.done}/${saving.total}` : t.save}</button>}>
        <div style={{ padding: '12px 18px 0', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {[['all', t.all, counts.all], ['needPrice', t.needPrice, counts.needPrice], ['carMissing', t.carMissing, counts.carMissing], ['inShop', t.inShop, counts.inShop], ['dup', t.dup, counts.dup], ['catCheck', t.catCheck, counts.catCheck], ['catNone', t.catNone, counts.catNone]].filter(([k, , n]) => k === 'all' || n > 0)
            .map(([k, l, n]) => <button key={k} type="button" data-testid={`smart-filter-${k}`} style={chip(filter === k)} onClick={() => { setFilter(k); setPage(0); }}>{l} {n}</button>)}
          <span style={{ flex: 1 }} />
          <button type="button" style={{ ...btn(false), minHeight: 34 }} onClick={() => setTicked(new Set(pageRows.map(({ i }) => i)))}>{t.tickShown}</button>
          <input aria-label={t.priceFor} placeholder={t.priceFor} type="number" min="0.01" step="0.01" value={bulkPrice} onChange={(e) => setBulkPrice(e.target.value)} style={{ ...inp, width: 120 }} />
          <button type="button" data-testid="smart-apply-price" style={{ ...btn(false), minHeight: 34 }} disabled={!ticked.size || !(Number(bulkPrice) > 0)} onClick={applyPrice}>{t.apply} ({ticked.size})</button>
        </div>
        <div style={{ padding: '8px 18px', fontSize: 12.5, color: C.muted }}>
          {t.willSave(saveable.length, saveable.filter(needPrice).length)}{counts.carMissing > 0 && <> · <span style={{ color: C.red }}>{t.notSaved(counts.carMissing)}</span></>}
          {counts.carMissing > 0 && (told ? <span style={{ ...pill(C.gaugeBg, C.gauge), marginInlineStart: 8 }}>✓ {t.told}</span>
            : <button type="button" data-testid="smart-tell" onClick={tell} style={{ ...btn(false), minHeight: 30, marginInlineStart: 8 }}>{t.tellLeap}</button>)}
        </div>
        {error && <div role="alert" style={{ margin: '0 18px 8px', background: C.redBg, color: C.red, borderRadius: 10, padding: '8px 12px', fontSize: 13 }}>{error}</div>}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 980, fontSize: 13 }}>
            <thead><tr>{['', t.photo, t.oe, t.name, t.car, t.catPart, t.price, t.stock].map((h, k) => <th key={k} style={{ fontSize: 11.5, color: C.muted, textAlign: 'start', padding: '8px 10px', borderBottom: `1px solid ${C.line}`, background: '#F8FAFC', whiteSpace: 'nowrap' }}>{h}</th>)}</tr></thead>
            <tbody>
              {pageRows.length === 0 && <tr><td colSpan={8} style={{ padding: 16, color: C.muted }}>{t.none}</td></tr>}
              {pageRows.map(({ p, i }) => <tr key={p.key} data-testid="smart-row" style={{ opacity: p.dup ? 0.55 : 1 }}>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}><input type="checkbox" aria-label={p.oe || ''} checked={ticked.has(i)} onChange={() => tick(i)} /></td>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}>{p.photos && p.photos[0] ? <img src={imgUrl(p.photos[0])} alt="" loading="lazy" style={{ width: 48, height: 48, objectFit: 'contain', borderRadius: 8, background: '#F3F5F7' }} /> : <span style={{ color: C.muted }}>—</span>}{p.photos && p.photos.length > 1 && <div style={{ fontSize: 10.5, color: C.muted }}>+{p.photos.length - 1}</div>}</td>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}`, fontFamily: 'ui-monospace, monospace', fontWeight: 700, whiteSpace: 'nowrap' }}>{p.oe}{p.oeFixed && <div title={t.fixedOe} style={{ fontSize: 10.5, color: C.amber, fontFamily: 'inherit' }}>✎ {t.fixedOe}</div>}</td>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}><b>{p.nameZh || p.nameEn}</b>{p.nameZh && p.nameEn && <div style={{ fontSize: 12, color: C.muted }}>{p.nameEn}</div>}{p.note && <div style={{ fontSize: 11.5, color: C.muted }}>{p.note}</div>}{p.dup && <div style={{ fontSize: 11.5, color: C.amber }}>{t.dupOf}</div>}{p.inShop && <span style={pill('#E8F0FB', '#1D4E89')}>{t.inShop}</span>}</td>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}>{p.car.ok
                  ? <span><span style={{ color: C.gauge, fontWeight: 800 }}>✓</span> {p.car.label}{p.car.allYears && !p.fit && <span style={{ color: C.muted }}> · {t.allYears}</span>}
                    {p.fit && (() => {      /* patch-exact-fit: where the years come from */
                      const f = fitOf(p);
                      if (p.fit.source === 'name' && !p.fitOk) {
                        const yrs = p.fit.generationIds ? yearsOfGens(p.fit.group, p.fit.generationIds) : '';
                        return <div data-testid="smart-fit-clue" style={{ fontSize: 11.5, marginTop: 3, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span style={pill('#E8F0FB', '#1D4E89')}>{t.fromName}: {(p.fit.clues || []).join(' · ')}{yrs ? ` → ${yrs}` : ''}{p.fit.versions ? ` (${t.versionsOf})` : ''}</span>
                          <button type="button" data-testid="smart-fit-confirm" onClick={() => setRow(i, { fitOk: true })} style={{ ...font, fontSize: 11.5, fontWeight: 800, border: `1px solid ${C.gauge}`, color: C.gauge, background: '#fff', borderRadius: 999, padding: '1px 8px', cursor: 'pointer' }}>✓ {t.confirm}</button>
                        </div>;
                      }
                      if (!f) return <div data-testid="smart-fit-none" style={{ marginTop: 3 }}><span style={pill(C.amberBg, C.amber)}>{t.notGiven}</span></div>;
                      const label = f.how === 'oe' ? t.fromOe : f.how === 'name' ? `${t.fromName} · ${t.confirmed}` : t.chosenAbove;
                      return <div data-testid={`smart-fit-${f.how}`} style={{ marginTop: 3 }}><span style={pill(C.gaugeBg, C.gauge)}>✓ {yearsOfGens(p.fit.group, f.generationIds)}{f.versions ? ` (${t.versionsOf})` : ''} · {label}</span></div>;
                    })()}</span>
                  : <span style={pill(C.redBg, C.red)}>⚠ {(p.car.text || '—').replace(/\s+/g, ' ')}</span>}</td>
                <td data-testid="smart-cat" style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}`, fontSize: 12.5, minWidth: 250 }}>      {/* patch-category-from-name */}
                  {catalog.length > 0 ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <select aria-label={`${t.chooseCat} ${p.oe}`} value={p.category || ''} onChange={(e) => chooseCat(i, e.target.value, null)} style={{ ...inp, padding: '3px 4px', fontSize: 12.5, maxWidth: 130 }}>
                      <option value="">{t.chooseCat}</option>
                      {catalog.map((c) => <option key={c.id} value={c.id}>{(lang === 'zh' && c.nameZh) || c.nameEn}</option>)}
                    </select>
                    <select aria-label={`${t.choosePart} ${p.oe}`} value={p.part || ''} disabled={!p.category} onChange={(e) => chooseCat(i, p.category, e.target.value)} style={{ ...inp, padding: '3px 4px', fontSize: 12.5, maxWidth: 170 }}>
                      <option value="">{t.choosePart}</option>
                      {((catalog.find((c) => c.id === p.category) || {}).parts || []).map((x) => <option key={x.nameEn} value={x.nameEn}>{(lang === 'zh' && x.nameZh) || x.nameEn}</option>)}
                    </select>
                  </div> : <span style={{ color: p.part ? C.ink : C.muted }}>{p.part ? `${p.category} › ${p.part}` : '—'}</span>}
                  {!p.part && p.partMatch === 'many' && (p.candidates || []).length > 0 && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                    {p.candidates.map((c) => <button key={`${c.category}|${c.part}`} type="button" data-testid="smart-cat-pick" onClick={() => chooseCat(i, c.category, c.part)}
                      style={{ ...font, fontSize: 11.5, border: `1px solid ${C.amber}`, color: C.amber, background: '#fff', borderRadius: 999, padding: '1px 8px', cursor: 'pointer' }}>{catName(c.category)} · {partName(c.category, c.part)}</button>)}
                  </div>}
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                    {(() => {
                      const src = !p.part ? (p.partMatch === 'many' ? ['srcCheck', C.amberBg, C.amber] : ['srcNone', C.redBg, C.red])
                        : p.partSource === 'you' ? ['srcYou', '#E8F0FB', '#1D4E89'] : p.partSource === 'learned' ? ['srcLearned', '#E8F0FB', '#1D4E89']
                        : p.partSource === 'word' ? ['srcWord', C.gaugeBg, C.gauge] : p.partSource === 'file' || p.partMatch === 'given' ? ['srcFile', '#EEF0F3', '#3D4955'] : ['srcList', '#EEF0F3', '#3D4955'];
                      return <span data-testid={`smart-src-${src[0]}`} style={pill(src[1], src[2])}>{t[src[0]]}</span>;
                    })()}
                    {p.partSource === 'learned' && p.partKey && <span style={{ fontSize: 11, color: C.muted }}>{t.learnedFor(p.partKey)}</span>}
                    {p.position && p.position !== 'Universal' && <span style={{ fontSize: 11.5, color: C.muted }}>{t.position}: <b style={{ color: C.ink }}>{p.position}</b></span>}
                  </div>
                </td>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}><input aria-label={`${t.price} ${p.oe}`} type="number" min="0.01" step="0.01" value={p.price} onChange={(e) => setRow(i, { price: e.target.value })} style={{ ...inp, borderColor: p.car.ok && needPrice(p) ? C.signal : C.line, background: p.car.ok && needPrice(p) ? '#FFFBEF' : '#fff' }} /></td>
                <td style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}` }}><input aria-label={`${t.stock} ${p.oe}`} type="number" min="1" max="100" step="1" value={p.stock} placeholder="1" onChange={(e) => setRow(i, { stock: e.target.value })} style={{ ...inp, width: 64 }} /></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {catalog.length > 0 && <div data-testid="smart-learn-note" style={{ margin: '10px 18px 0', padding: '8px 12px', borderRadius: 10, background: rememberNote ? '#E8F0FB' : '#F3F7FB', border: '1px solid #D9E5F1', fontSize: 12.5, color: '#2B4A66' }}>{rememberNote || t.learnNote}</div>}
        {pages > 1 && <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', padding: '10px 18px' }}>
          <button type="button" style={{ ...btn(false), minHeight: 34 }} disabled={page === 0} onClick={() => setPage(page - 1)}>{t.prev}</button>
          <span style={{ fontSize: 12.5, color: C.muted }}>{t.page(page + 1, pages)}</span>
          <button type="button" style={{ ...btn(false), minHeight: 34 }} disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>{t.next}</button>
        </div>}
      </Card>}
    </div>
  );
}
