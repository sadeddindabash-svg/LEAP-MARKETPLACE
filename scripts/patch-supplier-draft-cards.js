#!/usr/bin/env node
/**
 * Supplier portal > Products > My Drafts as cards (the same look as the product cards).
 *  - A card: photo (or "No photo yet"), Needs completion / Rejected, name, category / part, OEM number and what it still needs
 *    (or when it was rejected, why, and Leap's note), the price, and Complete / Fix and resubmit (the same forms as before).
 *  - Above: All / Rejected / Needs completion (with counts) and a search by name or OEM number.
 *  - Chinese and English. No API change.
 *   node scripts/patch-supplier-draft-cards.js            dry run
 *   node scripts/patch-supplier-draft-cards.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "apps/supplier-portal/src/App.jsx", "what": "My Drafts: the drafts as cards (the same look as Products), with a search; (the search); (the filter: pills and a search); (the cards)", "done": "  const [draftQuery, setDraftQuery] = useState('');      // patch-supplier-draft-cards: search by name or OEM number", "pairs": [["  const [filter, setFilter] = useState('all');      // all | rejected | incomplete\n", "  const [filter, setFilter] = useState('all');      // all | rejected | incomplete\n  const [draftQuery, setDraftQuery] = useState('');      // patch-supplier-draft-cards: search by name or OEM number\n  const [draftCats, setDraftCats] = useState({});      // the category names for the cards (a draft keeps the category id)\n  useEffect(() => { fetchCategories().then((list) => setDraftCats(Object.fromEntries((Array.isArray(list) ? list : []).map((c) => [c.id, c])))).catch(() => {}); }, []);\n", false], ["  const shown = drafts.filter((d) => filter === 'all' || (filter === 'rejected' ? d.rejected : !d.rejected));\n", "  const draftNeedle = draftQuery.trim().toLowerCase();\n  const shown = drafts.filter((d) => filter === 'all' || (filter === 'rejected' ? d.rejected : !d.rejected))\n    .filter((d) => !draftNeedle || [d.name, d.nameZh, d.oemNumber].some((s) => s && String(s).toLowerCase().includes(draftNeedle)));\n", false], ["          <div data-testid=\"drafts-filter\" style={{ display: 'flex', gap: 6, padding: '6px 8px 10px' }}>\n            {[['all', cascadeLabel('全部', 'All'), drafts.length], ['rejected', cascadeLabel('被拒绝', 'Rejected'), rejectedCount], ['incomplete', cascadeLabel('待完善', 'Needs completion'), drafts.length - rejectedCount]].map(([key, label, n]) => (\n              <button key={key} onClick={() => setFilter(key)} style={{ ...font, padding: '6px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: `1px solid ${filter === key ? C.navy : C.line}`, background: filter === key ? C.ink : '#fff', color: filter === key ? '#fff' : (key === 'rejected' && n > 0 ? C.red : C.ink) }}>{label} ({n})</button>\n            ))}\n          </div>\n        )}\n", "          <div data-testid=\"drafts-filter\" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '6px 8px 12px' }}>\n            <span role=\"group\" style={{ display: 'inline-flex', background: '#fff', border: `1px solid ${C.line}`, borderRadius: 999, padding: 3, gap: 2 }}>\n              {[['all', cascadeLabel('全部', 'All'), drafts.length], ['rejected', cascadeLabel('被拒绝', 'Rejected'), rejectedCount], ['incomplete', cascadeLabel('待完善', 'Needs completion'), drafts.length - rejectedCount]].map(([key, label, n]) => (\n                <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key} style={{ ...font, padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: 'none', whiteSpace: 'nowrap', background: filter === key ? C.navy : 'transparent', color: filter === key ? '#fff' : (key === 'rejected' && n > 0 ? C.red : C.muted) }}>{label} ({n})</button>\n              ))}\n            </span>\n            <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, height: 36, boxSizing: 'border-box', border: `1px solid ${C.line}`, borderRadius: 10, padding: '0 12px', width: 300, maxWidth: '100%', background: '#fff' }}>\n              <Search size={14} color={C.muted} />\n              <input value={draftQuery} onChange={(e) => setDraftQuery(e.target.value)} placeholder={cascadeLabel('按名称或 OEM 编号搜索…', 'Search by name or OEM number…')} aria-label={cascadeLabel('搜索草稿', 'Search drafts')} style={{ ...font, border: 'none', outline: 'none', background: 'none', fontSize: 12.5, width: '100%', color: C.ink }} />\n            </span>\n          </div>\n        )}\n", false], ["        {loadState === 'ready' && shown.map((d, i) => (\n          <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, padding: '12px 14px', borderBottom: i < shown.length - 1 ? `1px solid ${C.line}` : 'none' }}>\n            <div style={{ flex: 1, minWidth: 0 }}>\n              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>\n                <span style={{ ...font, fontWeight: 700, fontSize: 13 }}>{d.name}</span>\n                {d.rejected && <span style={{ ...font, fontSize: 11, fontWeight: 700, color: C.red, background: C.redBg, borderRadius: 6, padding: '2px 7px' }}>{cascadeLabel('已拒绝', 'Rejected')}</span>}\n              </div>\n              <div style={{ ...font, fontSize: 11.5, color: C.muted, marginTop: 2 }}>\n                {d.oemNumber}{d.rejected\n                  ? <> · {cascadeLabel('拒绝于 ', 'Rejected on ')}{d.rejectedAt ? new Date(d.rejectedAt).toLocaleDateString(uiLocale()) : ''}</>\n                  : d.missing.filter((m) => m !== 'dimensions' && m !== 'position').length > 0 && <> · {cascadeLabel('缺少：', 'Needs: ')}{d.missing.filter((m) => m !== 'dimensions' && m !== 'position').map(draftMissingText).join(cascadeLabel('、', ', '))}</>}\n              </div>\n              {d.rejected && (\n                <div style={{ ...font, fontSize: 12.5, color: C.ink, marginTop: 6 }}>\n                  <b style={{ color: C.red }}>{cascadeLabel('拒绝原因：', 'Why: ')}</b>{rejectionReasonsText(d.rejectionReasons, lang)}\n                </div>\n              )}\n              {d.rejected && d.rejectionNote && <div style={{ ...font, fontSize: 12, color: C.muted, marginTop: 3 }}>{cascadeLabel('说明：', 'Note: ')}{d.rejectionNote}</div>}\n            </div>\n            <button onClick={() => setEditingId(d.id)} style={{ ...font, padding: '7px 14px', borderRadius: 8, border: 'none', background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>\n              {d.rejected ? cascadeLabel('修改并重新提交', 'Fix and resubmit') : cascadeLabel('完善', 'Complete')}\n            </button>\n          </div>\n        ))}\n      </div>\n    </Card>", "        {loadState === 'ready' && drafts.length > 0 && shown.length === 0 && (\n          <div style={{ padding: 24, textAlign: 'center', ...font, fontSize: 13, color: C.muted }}>{cascadeLabel('没有符合条件的草稿。', 'No draft matches.')}</div>\n        )}\n        {/* patch-supplier-draft-cards: the drafts as cards (photo, name, what it still needs or why it was rejected, Complete / Fix and resubmit) */}\n        {loadState === 'ready' && shown.length > 0 && (\n          <div data-testid=\"drafts-grid\" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14, padding: '0 8px 8px' }}>\n            {shown.map((d) => {\n              const needs = d.missing.filter((m) => m !== 'dimensions' && m !== 'position');\n              const img = d.images && d.images[0];\n              const catRow = draftCats[d.category];\n              const cat = [d.category && (catRow ? (lang === 'zh' ? catRow.nameZh || catRow.nameEn : catRow.nameEn) : d.category), d.part].filter(Boolean).join(' / ');\n              return (\n                <div key={d.id} data-testid=\"draft-card\" style={{ display: 'flex', flexDirection: 'column', background: '#fff', border: `1px solid ${d.rejected ? '#F3C9C5' : C.line}`, borderRadius: 14, boxShadow: '0 1px 2px rgba(11,49,70,0.05)' }}>\n                  <div style={{ position: 'relative', aspectRatio: '4 / 3', background: C.canvas, borderRadius: '14px 14px 0 0', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>\n                    {img ? <img src={img.startsWith('http') ? img : `${API_BASE_URL}${img}`} alt=\"\" loading=\"lazy\" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />\n                      : <span style={{ ...font, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, fontSize: 11.5, color: C.muted }}><ImagePlus size={24} color={C.muted} />{cascadeLabel('还没有照片', 'No photo yet')}</span>}\n                    <span style={{ ...font, position: 'absolute', left: 10, bottom: 8, fontSize: 11, fontWeight: 800, borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap', color: d.rejected ? C.redInk : C.amberInk, background: d.rejected ? C.redBg : C.amberBg }}>{d.rejected ? cascadeLabel('已拒绝', 'Rejected') : cascadeLabel('待完善', 'Needs completion')}</span>\n                  </div>\n                  <div style={{ ...font, padding: '10px 12px', flex: 1, minWidth: 0 }}>\n                    <div style={{ fontSize: 13.5, fontWeight: 800, color: C.ink, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{d.name}</div>\n                    {cat && <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cat}</div>}\n                    <div style={{ fontSize: 11.5, color: C.muted, marginTop: 4 }}>\n                      {d.oemNumber}{d.rejected\n                        ? <> · {cascadeLabel('拒绝于 ', 'Rejected on ')}{d.rejectedAt ? new Date(d.rejectedAt).toLocaleDateString(uiLocale()) : ''}</>\n                        : needs.length > 0 && <> · {cascadeLabel('缺少：', 'Needs: ')}{needs.map(draftMissingText).join(cascadeLabel('、', ', '))}</>}\n                    </div>\n                    {d.rejected && (\n                      <div style={{ fontSize: 12, color: C.ink, marginTop: 6, background: C.redBg, borderRadius: 8, padding: '6px 8px' }}>\n                        <b style={{ color: C.redInk }}>{cascadeLabel('拒绝原因：', 'Why: ')}</b>{rejectionReasonsText(d.rejectionReasons, lang)}\n                        {d.rejectionNote && <div style={{ fontSize: 11.5, color: C.muted, marginTop: 3 }}>{cascadeLabel('说明：', 'Note: ')}{d.rejectionNote}</div>}\n                      </div>\n                    )}\n                  </div>\n                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderTop: `1px solid ${C.line}`, background: C.surfaceHigh, borderRadius: '0 0 14px 14px' }}>\n                    {Number(d.price) > 0 && <span style={{ ...font, fontSize: 14, fontWeight: 800, color: C.ink, whiteSpace: 'nowrap' }}>{d.currencyCode === 'CNY' ? '¥' : '$'}{Number(d.price).toFixed(2)} <span style={{ fontSize: 10.5, color: C.muted }}>{d.currencyCode === 'CNY' ? 'RMB' : d.currencyCode}</span></span>}\n                    <button onClick={() => setEditingId(d.id)} style={{ ...font, marginLeft: 'auto', padding: '7px 14px', borderRadius: 8, border: `1px solid ${C.signalDark}`, background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>\n                      {d.rejected ? cascadeLabel('修改并重新提交', 'Fix and resubmit') : cascadeLabel('完善', 'Complete')}\n                    </button>\n                  </div>\n                </div>\n              );\n            })}\n          </div>\n        )}\n      </div>\n    </Card>", false]]}]};
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const write = process.argv.includes('--write');
const plan = [];
let problems = 0;
const once = (s, a) => s.split(a).length === 2;
const read = (file) => { const p = path.join(root, file); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; };
function edit(file, what, done, change) {
  const s = read(file);
  if (s === null) { console.log(`MISSING   ${file}: not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; return; }
  if (s.replace(/\r\n/g, '\n').includes(done)) { console.log(`already   ${file}: ${what}`); return; }
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const out = change(s.replace(/\r\n/g, '\n'));
  if (typeof out !== 'string') { console.log(`REFUSED   ${file}: ${out && out.why ? out.why : 'its text is not what this patch expects'}, so nothing was changed. Send this file.`); problems++; return; }
  plan.push({ file, what, before: s, after: out.replace(/\n/g, eol) });
}

for (const e of DATA.created) {
  const p = path.join(root, e.file);
  if (e.base64) {      // a picture: written as it is
    const bytes = Buffer.from(e.base64, 'base64');
    if (fs.existsSync(p)) {
      if (fs.readFileSync(p).equals(bytes)) { console.log(`already   ${e.file}: ${e.what}`); continue; }
      console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
    }
    if (!fs.existsSync(path.dirname(p))) { console.log(`MISSING   ${path.dirname(e.file)}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
    plan.push({ file: e.file, what: e.what, before: null, after: bytes });
    continue;
  }
  if (fs.existsSync(p)) {
    if (fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === e.text) { console.log(`already   ${e.file}: ${e.what}`); continue; }
    console.log(`REFUSED   ${e.file}: a different file with this name is already there, so nothing was changed. Send this file.`); problems++; continue;
  }
  // a new folder (services/api/src/modules/draftPhotos) is made, but only inside one that is already there
  if (!fs.existsSync(path.dirname(path.dirname(p)))) { console.log(`MISSING   ${path.dirname(path.dirname(e.file))}: folder not found. Run this from D:\\LEAP-MARKETPLACE.`); problems++; continue; }
  plan.push({ file: e.file, what: e.what, before: null, after: e.text });
}
for (const e of DATA.replaced || []) {
  edit(e.file, e.what, e.done, (s) => (e.from.includes(s) ? e.text : { why: 'it is not the version this patch expects (send this file)' }));
}
for (const e of DATA.anchored) {
  // a test file: changed when it is there and as expected, otherwise left as it is (it does not stop the patch)
  if (e.optional) {
    const s = read(e.file);
    if (s === null) { console.log(`skipped   ${e.file}: not found (a test file; nothing to do)`); continue; }
    const n = s.replace(/\r\n/g, '\n');
    if (!n.includes(e.done) && (e.pairs.some(([a, , all]) => all !== 'maybe' && all !== 'alts' && !once(n, a)) || (e.block && (!n.includes(e.block.from) || !n.includes(e.block.to))))) { console.log(`skipped   ${e.file}: not as expected, left as it is (${e.what})`); continue; }
  }
  edit(e.file, e.what, e.done, (s) => {
    let out = s;
    for (const [a, b, all] of e.pairs) {
      if (all === 'alts') { const hit = a.find(([x]) => once(out, x)); if (!hit) return { why: `this part was not found: "${a[a.length - 1][0].split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(hit[0], () => hit[1]); continue; }
      if (all === 'maybe') { if (once(out, a)) out = out.replace(a, () => b); continue; }
      if (all) { if (!out.includes(a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.split(a).join(b); continue; } if (!once(out, a)) return { why: `this part was not found: "${a.split('\n').find((l) => l.trim()).trim().slice(0, 90)}"` }; out = out.replace(a, () => b); }
    for (const [re, rep, min] of e.regex || []) { const r = new RegExp(re, 'g'); const n = (out.match(r) || []).length; if (n < min) return { why: `this part was not found: "${re.replace(/\\/g, '').slice(0, 70)}"` }; out = out.replace(r, rep); }
    if (e.region) {
      const r = e.region; const i = out.indexOf(r.from); const j = i < 0 ? -1 : out.indexOf(r.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${r.from.trim().slice(0, 60)}" was not found` };
      const seg = out.slice(i, j);
      if (r.must && !seg.includes(r.must)) return { why: `"${r.must}" was not found in the part starting "${r.from.trim().slice(0, 60)}"` };
      const changed = seg.replace(new RegExp(r.find, 'g'), r.repl);
      if (changed === seg) return { why: `nothing to change in the part starting "${r.from.trim().slice(0, 60)}"` };
      out = out.slice(0, i) + changed + out.slice(j);
    }
    if (e.block) {
      const i = out.indexOf(e.block.from); const j = i < 0 ? -1 : out.indexOf(e.block.to, i);
      if (i < 0 || j < 0) return { why: `the part starting "${e.block.from.trim().slice(0, 60)}" was not found` };
      out = out.slice(0, i) + e.block.text + out.slice(e.block.includeTo ? j + e.block.to.length : j);
    }
    return out;
  });
}
if (DATA.mount) edit('services/api/src/index.js', DATA.mount.what, DATA.mount.done, (s) => {
  const m = s.match(/\n([ \t]*)app\.use\('\/payouts', payoutsRoutes\);[^\n]*/);
  if (!m) return { why: "the line app.use('/payouts', payoutsRoutes); was not found" };
  const at = m.index + m[0].length;
  return s.slice(0, at) + `\n${m[1]}${DATA.mount.line}` + s.slice(at);
});
if (problems > 0) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
for (const c of plan) {
  if (write) {
    const p = path.join(root, c.file);
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-supplier-draft-cards`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Reload the supplier portal page.");
