#!/usr/bin/env node
/**
 * Moderation and the product page share the names and descriptions (patch-moderation-text-sync). API + admin portal. Needs patch-buyer-video-muted first.
 *  - Moderation opens a review with the English and Arabic names and descriptions already saved (also on the product page); only an empty one
 *    starts from the supplier's original, as before.
 *  - New "Save, approve later": keeps the translation done so far; the product page shows it at once and the product keeps waiting for review.
 *  - Saved on the product page meanwhile: Moderation's save or approval is refused with "changed on the product page a moment ago" and a
 *    "Reload them" button, instead of overwriting it.
 *   node scripts/patch-moderation-text-sync.js            dry run
 *   node scripts/patch-moderation-text-sync.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/catalog/routes.js", "what": "Moderation reads and saves the same names and descriptions as the product page", "done": "patch-moderation-text-sync", "pairs": [["// GET /catalog/moderation-queue — products with status='translating',", "// patch-moderation-text-sync: the product's English and Arabic names and descriptions are ONE copy, shared by Moderation and the admin product page.\n// textVersion = a fingerprint of the four: a save from Moderation made over an older copy is refused (409) instead of overwriting it.\nconst textVersionOf = (r) => require('crypto').createHash('sha1').update(JSON.stringify([r.name || '', r.name_ar || '', r.description || '', r.description_ar || ''])).digest('hex').slice(0, 16);\nasync function textChanged(client, id, textVersion) {\n  if (!textVersion) return false;\n  const { rows } = await client.query('SELECT name, name_ar, description, description_ar FROM products WHERE id = $1', [id]);\n  return rows.length > 0 && textVersionOf(rows[0]) !== String(textVersion);\n}\n\n// GET /catalog/moderation-queue — products with status='translating',", false], ["p.oem_number, p.created_at, p.video_url, p.video_muted,\n", "p.oem_number, p.created_at, p.video_url, p.video_muted,\n        p.name_ar, p.description, p.description_ar,      -- patch-moderation-text-sync: what is saved now\n", false], ["        nameZh: r.name_zh,\n        descriptionZh: r.description_zh,\n", "        nameZh: r.name_zh,\n        descriptionZh: r.description_zh,\n        nameEn: r.name || null, nameAr: r.name_ar || null, descriptionEn: r.description || null, descriptionAr: r.description_ar || null,      // patch-moderation-text-sync\n        textVersion: textVersionOf(r),\n", false], ["// PATCH /catalog/products/:id/moderate  { action: 'approve' | 'reject'", "// patch-moderation-text-sync: PATCH /catalog/products/:id/moderation-text { nameEn?, nameAr?, descriptionEn?, descriptionAr?, textVersion }\n// Moderation's \"Save, approve later\": keeps the translation done so far (the product page shows it at once); the product stays waiting for review.\nrouter.patch('/products/:id/moderation-text', requireAuth, requireRole('admin'), requirePageAccess('moderation'), async (req, res, next) => {\n  try {\n    const { nameEn, nameAr, descriptionEn, descriptionAr, textVersion } = req.body || {};\n    const val = (v, max) => { if (v === undefined) return undefined; if (v !== null && typeof v !== 'string') return false; const t = String(v || '').trim(); return t.length > max ? false : t; };\n    const f = { name: val(nameEn, 200), name_ar: val(nameAr, 200), description: val(descriptionEn, 2000), description_ar: val(descriptionAr, 2000) };\n    if (Object.values(f).some((v) => v === false)) return res.status(400).json({ error: 'A name or description is too long or not text' });\n    if (await textChanged(db, req.params.id, textVersion)) return res.status(409).json({ error: 'These names or descriptions were changed on the product page a moment ago: reload them first.', code: 'text_changed' });\n    const sets = []; const params = [];\n    for (const [col, v] of Object.entries(f)) {\n      if (v === undefined) continue;\n      if (col === 'name' && v === '') continue;      // the product always keeps a name\n      params.push(v === '' ? null : v); sets.push(`${col} = $${params.length}`);\n    }\n    if (!sets.length) return res.status(400).json({ error: 'Nothing to save' });\n    params.push(req.params.id);\n    const { rows } = await db.query(`UPDATE products SET ${sets.join(', ')} WHERE id = $${params.length} AND deleted_at IS NULL RETURNING name, name_ar, description, description_ar`, params);\n    if (!rows.length) return res.status(404).json({ error: 'Product not found' });\n    await logAdminAction(req, 'product_text_saved', 'product', req.params.id, { from: 'moderation' });\n    res.json({ nameEn: rows[0].name, nameAr: rows[0].name_ar, descriptionEn: rows[0].description, descriptionAr: rows[0].description_ar, textVersion: textVersionOf(rows[0]) });\n  } catch (err) {\n    next(err);\n  }\n});\n\n// PATCH /catalog/products/:id/moderate  { action: 'approve' | 'reject'", false], ["rejectionReasons, rejectionNote, videoMuted } = req.body || {};", "rejectionReasons, rejectionNote, videoMuted, textVersion } = req.body || {};", false], ["    const derivedPosition = undefined;      // moderation keeps the product's position (attributes are no longer used)\n", "    const derivedPosition = undefined;      // moderation keeps the product's position (attributes are no longer used)\n    if (action === 'approve' && await textChanged(db, req.params.id, textVersion)) {      // patch-moderation-text-sync\n      return res.status(409).json({ error: 'These names or descriptions were changed on the product page a moment ago: reload them first.', code: 'text_changed' });\n    }\n", false]]}, {"file": "apps/admin-dashboard/src/App.jsx", "what": "Moderation opens with the saved names and descriptions; Save, approve later", "done": "patch-moderation-text-sync", "pairs": [["    setNameEn(m.nameZh || \"\");\n    setDescriptionEn(m.descriptionZh || \"\");\n    setNameAr(\"\");\n    setDescriptionAr(\"\");\n  };\n", "    // patch-moderation-text-sync: what is saved now (also on the product page); only an empty one starts from the supplier's original\n    setNameEn(m.nameEn && m.nameEn !== m.nameZh ? m.nameEn : (m.nameZh || \"\"));\n    setDescriptionEn(m.descriptionEn || m.descriptionZh || \"\");\n    setNameAr(m.nameAr || \"\");\n    setDescriptionAr(m.descriptionAr || \"\");\n    setTextVersion(m.textVersion || null); setTextNote(null);\n  };\n  // patch-moderation-text-sync: \"Save, approve later\"\n  const saveTextOnly = async (productId) => {\n    setActioningId(productId); setErrorMessage(null); setTextNote(null);\n    try {\n      const res = await fetch(`${API_BASE_URL}/catalog/products/${productId}/moderation-text`, { method: \"PATCH\", headers: { \"Content-Type\": \"application/json\", Authorization: `Bearer ${getStoredToken()}` },\n        body: JSON.stringify({ nameEn, nameAr, descriptionEn, descriptionAr, textVersion }) });\n      if (res.status === 401) throw new SessionExpiredError(\"Your session has expired. Please log in again.\");\n      const d = await res.json().catch(() => ({}));\n      if (res.status === 409) { setTextNote({ conflict: true, text: d.error }); return; }\n      if (!res.ok) throw new Error(d.error || `Request failed (${res.status})`);\n      setTextVersion(d.textVersion || null);\n      setQueue((q) => q.map((x) => (x.id === productId ? { ...x, nameEn: d.nameEn, nameAr: d.nameAr, descriptionEn: d.descriptionEn, descriptionAr: d.descriptionAr, textVersion: d.textVersion } : x)));\n      setTextNote({ conflict: false, text: \"✓ Saved: the product page shows it too. It still waits for approval.\" });\n    } catch (err) {\n      if (err instanceof SessionExpiredError) return onSessionExpired();\n      setErrorMessage(err.message);\n    } finally {\n      setActioningId(null);\n    }\n  };\n  // the copy changed elsewhere: load the saved one again (what was typed here is dropped)\n  const reloadText = async (productId) => {\n    try {\n      const list = await fetchModerationQueue(getStoredToken());\n      setQueue(list);\n      const m = list.find((x) => x.id === productId);\n      if (m) openReview(m);\n    } catch (err) {\n      if (err instanceof SessionExpiredError) return onSessionExpired();\n      setErrorMessage(err.message);\n    }\n  };\n", false], ["body: JSON.stringify({ action: \"approve\", nameEn: nameEn.trim(), descriptionEn: descriptionEn.trim() || undefined, nameAr: nameAr.trim(), descriptionAr: descriptionAr.trim() || undefined, videoMuted }) });\n", "body: JSON.stringify({ action: \"approve\", nameEn: nameEn.trim(), descriptionEn: descriptionEn.trim() || undefined, nameAr: nameAr.trim(), descriptionAr: descriptionAr.trim() || undefined, videoMuted, textVersion }) });      // patch-moderation-text-sync: + textVersion\n", false], ["      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Request failed (${res.status})`); }\n", "      if (res.status === 409) { const d = await res.json().catch(() => ({})); setTextNote({ conflict: true, text: d.error }); return; }      // patch-moderation-text-sync\n      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Request failed (${res.status})`); }\n", false], ["                    <div style={{ display: \"flex\", gap: 8, marginTop: 14, justifyContent: \"flex-end\" }}>\n                      <button onClick={cancelReview}", "                    {textNote && (      /* patch-moderation-text-sync */\n                      <div role={textNote.conflict ? \"alert\" : \"status\"} data-testid=\"moderation-text-note\" style={{ ...body, display: \"flex\", alignItems: \"center\", gap: 10, flexWrap: \"wrap\", marginTop: 12, padding: \"8px 12px\", borderRadius: 9, fontSize: 12.5, fontWeight: 700, background: textNote.conflict ? \"#FBF0DC\" : \"#E3F4EC\", color: textNote.conflict ? \"#8A5A12\" : \"#13714B\" }}>\n                        <span>{textNote.text}</span>\n                        {textNote.conflict && <button type=\"button\" onClick={() => reloadText(m.id)} style={{ ...body, marginLeft: \"auto\", padding: \"5px 12px\", borderRadius: 7, border: \"none\", background: C.signal, color: C.onSignal, fontSize: 12, fontWeight: 800, cursor: \"pointer\" }}>Reload them</button>}\n                      </div>\n                    )}\n                    <div style={{ display: \"flex\", gap: 8, marginTop: 14, justifyContent: \"flex-end\" }}>\n                      <button onClick={cancelReview}", false], ["                      <button\n                        disabled={actioningId === m.id}\n                        onClick={() => confirmApproval(m.id)}\n", "                      <button type=\"button\" data-testid=\"moderation-save-text\" disabled={actioningId === m.id} onClick={() => saveTextOnly(m.id)}      /* patch-moderation-text-sync */\n                        style={{ ...body, padding: \"9px 16px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", fontSize: 12.5, fontWeight: 700, cursor: actioningId === m.id ? \"default\" : \"pointer\" }}>Save, approve later</button>\n                      <button\n                        disabled={actioningId === m.id}\n                        onClick={() => confirmApproval(m.id)}\n", false], ["  const [mutedFor, setMutedFor] = useState({});", "  const [textVersion, setTextVersion] = useState(null);      // patch-moderation-text-sync: the copy of the names and descriptions being reviewed\n  const [textNote, setTextNote] = useState(null);      // { conflict, text }\n  const [mutedFor, setMutedFor] = useState({});", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-moderation-text-sync`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\admin-dashboard, npm run build (it must pass), cd ..\\.., push and deploy as usual (the API restarts with the deploy).");
