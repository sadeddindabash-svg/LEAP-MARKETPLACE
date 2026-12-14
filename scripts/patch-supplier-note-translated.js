#!/usr/bin/env node
/* patch-supplier-note-translated (migration 202): Leap's note to a supplier arrives in the supplier's own language.
 *   Admin > Suppliers > Applications > "Ask for more info" / "Reject" (and freeze / unfreeze notes): the note the admin types is translated
 *   (DeepL, already connected) into the supplier's language: Chinese, Turkish or Arabic. English suppliers get it as written.
 *   - The admin sees "The supplier will read (Chinese): …" under the message box before sending.
 *   - The supplier's bell, email and the portal banner show the translation first, with "Leap 原文（英文）: <the English>" under it.
 *   - If translation is not available, the note is sent as written (as today). Apply AFTER patch-bulk-same-oe-names (same routes file).
 *   node scripts/patch-supplier-note-translated.js            dry run
 *   node scripts/patch-supplier-note-translated.js --write    applies it
 */
const DONE = 'Then build the admin portal and the supplier portal, push and deploy (the deploy runs migration 202).';
const M = "patch-supplier-note-translated";
const FILES = [
{
"path": "services/api/src/modules/supplier/routes.js",
"edits": [
{
"old": "\n/** Tells the supplier's users (bell and email). Never throws: a failed notice must not undo the decision.\n *  patch-supplier-emails: in the supplier's own language (Chinese, English, Turkish or Arabic), with a short English copy under it. */\nasync function tellSupplierOfDecision(supplier, status, message) {\n  try {\n    const { decisionEmail, supplierEmailLang } = require('../email/supplierEmails');\n    const mail = decisionEmail({ lang: supplierEmailLang(supplier), status, message });\n    const { rows: users } = await db.query(\"SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL\", [supplier.id]);\n    const body = [mail.body, message ? `Leap: ${message}` : null].filter(Boolean).join(' | ');\n    for (const u of users) {",
"new": "\n/** patch-supplier-note-translated: Leap's note in the supplier's own language (Chinese, Turkish or Arabic), machine-translated.\n *  English suppliers, no note, or translation not set up / failing: null (the note goes as written). */\nasync function localNote(supplier, message) {\n  if (!message) return null;\n  const { supplierEmailLang } = require('../email/supplierEmails');\n  const lang = supplierEmailLang(supplier);\n  if (!lang || lang === 'en') return null;\n  try {\n    const { translateMany, isConfigured } = require('../shared/machineTranslate');\n    if (!isConfigured()) return null;\n    const [text] = await translateMany([message], null, lang);\n    return text && text.trim() && text.trim() !== message.trim() ? { lang, text: text.trim() } : null;\n  } catch (err) {\n    console.warn('[supplier note] translation failed (the original is sent):', err.message);\n    return null;\n  }\n}\nconst NOTE_ORIGINAL = { zh: 'Leap 原文（英文）', tr: \"Leap'in orijinal metni\", ar: 'نص Leap الأصلي' };\n\n/** Tells the supplier's users (bell and email). Never throws: a failed notice must not undo the decision.\n *  patch-supplier-emails: in the supplier's own language (Chinese, English, Turkish or Arabic), with a short English copy under it. */\nasync function tellSupplierOfDecision(supplier, status, message) {\n  try {\n    const { decisionEmail, supplierEmailLang } = require('../email/supplierEmails');\n    // patch-supplier-note-translated: the note in the supplier's language first, Leap's original under it\n    const local = await localNote(supplier, message);\n    if (local && ['more_info', 'rejected'].includes(status)) {\n      await db.query('UPDATE suppliers SET review_message_local = $2, review_message_lang = $3 WHERE id = $1 AND review_message = $4', [supplier.id, local.text, local.lang, message]);\n    }\n    const shown = local ? `${local.text}\\n\\n${NOTE_ORIGINAL[local.lang] || 'Original'}: ${message}` : message;\n    const mail = decisionEmail({ lang: supplierEmailLang(supplier), status, message: shown });\n    const { rows: users } = await db.query(\"SELECT id, email FROM users WHERE supplier_id = $1 AND role = 'supplier' AND disabled_at IS NULL\", [supplier.id]);\n    const body = [mail.body, message ? `Leap: ${local ? local.text : message}` : null].filter(Boolean).join(' | ');\n    for (const u of users) {"
},
{
"old": "  }\n}\n\nrouter.patch('/:id/verify', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {",
"new": "  }\n}\n\n// POST /supplier/:id/note-preview { message } -- patch-supplier-note-translated: what the supplier will read, before Leap sends it\nrouter.post('/:id/note-preview', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {\n  try {\n    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';\n    const { rows } = await db.query('SELECT id, country, portal_language FROM suppliers WHERE id = $1', [req.params.id]);\n    if (rows.length === 0) return res.status(404).json({ error: 'Supplier not found' });\n    const { supplierEmailLang } = require('../email/supplierEmails');\n    const lang = supplierEmailLang(rows[0]);\n    const local = message ? await localNote(rows[0], message) : null;\n    res.json({ lang, text: local ? local.text : null, translated: Boolean(local) });\n  } catch (err) {\n    next(err);\n  }\n});\n\nrouter.patch('/:id/verify', requireAuth, requireRole('admin'), requirePageAccess('suppliers'), async (req, res, next) => {"
},
{
"old": "    const { rows } = await db.query(\n      `UPDATE suppliers SET verification_status = $1, review_message = $3, reviewed_at = now() WHERE id = $2 RETURNING *`,\n      [status, req.params.id, status === 'verified' ? null : (message || null)]",
"new": "    const { rows } = await db.query(\n      `UPDATE suppliers SET verification_status = $1, review_message = $3, review_message_local = NULL, review_message_lang = NULL, reviewed_at = now() WHERE id = $2 RETURNING *`,      // patch-supplier-note-translated: the translation follows\n      [status, req.params.id, status === 'verified' ? null : (message || null)]"
},
{
"old": "    const { rows } = await db.query(\n      `SELECT s.verification_status, s.review_message, s.reviewed_at, s.signup_source, s.agreement_version, u.email,\n         EXISTS (SELECT 1 FROM supplier_payout_methods m WHERE m.supplier_id = s.id) AS has_payout_method,",
"new": "    const { rows } = await db.query(\n      `SELECT s.verification_status, s.review_message, s.review_message_local, s.reviewed_at, s.signup_source, s.agreement_version, u.email,\n         EXISTS (SELECT 1 FROM supplier_payout_methods m WHERE m.supplier_id = s.id) AS has_payout_method,"
},
{
"old": "    res.json({\n      status: r.verification_status, reviewMessage: r.review_message, reviewedAt: r.reviewed_at, signupSource: r.signup_source, agreementVersion: r.agreement_version,\n      email: r.email, hasPayoutMethod: r.has_payout_method, productCount: r.product_count,",
"new": "    res.json({\n      status: r.verification_status, reviewMessage: r.review_message, reviewMessageLocal: r.review_message_local || null, reviewedAt: r.reviewed_at,      // patch-supplier-note-translated signupSource: r.signup_source, agreementVersion: r.agreement_version,\n      email: r.email, hasPayoutMethod: r.has_payout_method, productCount: r.product_count,"
}
]
},
{
"path": "services/api/db/migrations/202_supplier_note_translated.sql",
"create": "-- patch-supplier-note-translated: Leap's note to a supplier (ask for more information, reject, freeze) in the supplier's own language,\n-- machine-translated (DeepL / Google); the original stays in review_message. Safe to run twice.\nALTER TABLE suppliers ADD COLUMN IF NOT EXISTS review_message_local text;\nALTER TABLE suppliers ADD COLUMN IF NOT EXISTS review_message_lang text;\n"
},
{
"path": "apps/admin-dashboard/src/SupplierApplications.jsx",
"edits": [
{
"old": "import { TrustBadge } from \"./SupplierVerificationCard\";\n",
"new": "import { TrustBadge } from \"./SupplierVerificationCard\";\nimport { API_BASE_URL, getStoredToken } from \"./auth\";      // patch-supplier-note-translated: the preview of the translated note\n"
},
{
"old": "  useEffect(() => { setDecision(null); }, [open && open.id]); // eslint-disable-line react-hooks/exhaustive-deps\n",
"new": "  useEffect(() => { setDecision(null); }, [open && open.id]); // eslint-disable-line react-hooks/exhaustive-deps\n  // patch-supplier-note-translated: what the supplier will read (in Chinese, Turkish or Arabic), a moment after typing stops\n  const [notePreview, setNotePreview] = useState(null);      // { lang, text, translated } | { loading } | null\n  const noteText = decision ? decision.text.trim() : '';\n  useEffect(() => {\n    if (!open || !noteText) { setNotePreview(null); return undefined; }\n    let live = true;\n    const timer = setTimeout(() => {\n      setNotePreview({ loading: true });\n      fetch(`${API_BASE_URL}/supplier/${open.id}/note-preview`, { method: \"POST\", headers: { Authorization: `Bearer ${getStoredToken()}`, \"Content-Type\": \"application/json\" }, body: JSON.stringify({ message: noteText }) })\n        .then((r) => (r.ok ? r.json() : null)).then((d) => { if (live) setNotePreview(d); }).catch(() => { if (live) setNotePreview(null); });\n    }, 700);\n    return () => { live = false; clearTimeout(timer); };\n  }, [open && open.id, noteText]); // eslint-disable-line react-hooks/exhaustive-deps\n  const LANG_NAME = { zh: \"Chinese\", tr: \"Turkish\", ar: \"Arabic\", en: \"English\" };\n"
},
{
"old": "                  style={{ ...body, fontSize: 13, padding: \"8px 10px\", borderRadius: 10, border: `1px solid ${C.lineStrong}`, resize: \"vertical\" }} />\n                <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{decision.status === \"rejected\" ? \"Rejecting takes this supplier's products off sale. \" : \"\"}The supplier is told in the portal and by email (Chinese and English).</div>\n                <div style={{ display: \"flex\", gap: 8 }}>",
"new": "                  style={{ ...body, fontSize: 13, padding: \"8px 10px\", borderRadius: 10, border: `1px solid ${C.lineStrong}`, resize: \"vertical\" }} />\n                {notePreview && (notePreview.loading || notePreview.lang) && (\n                  <div data-testid=\"note-preview\" style={{ ...body, fontSize: 12.5, background: C.goldTint || \"#FEF6E0\", borderRadius: 10, padding: \"8px 10px\", color: C.ink }}>\n                    {notePreview.loading ? \"Translating…\"\n                      : notePreview.translated ? <><b>The supplier will read ({LANG_NAME[notePreview.lang] || notePreview.lang}):</b><div dir={notePreview.lang === \"ar\" ? \"rtl\" : \"auto\"} style={{ marginTop: 4, whiteSpace: \"pre-wrap\" }}>{notePreview.text}</div><div style={{ marginTop: 4, fontSize: 11, color: C.muted }}>Your English is shown under it.</div></>\n                      : notePreview.lang === \"en\" ? \"This supplier reads English: your note is sent as written.\"\n                      : \"Translation is not available right now: your note will be sent as written.\"}\n                  </div>\n                )}\n                <div style={{ ...body, fontSize: 11.5, color: C.muted }}>{decision.status === \"rejected\" ? \"Rejecting takes this supplier's products off sale. \" : \"\"}The supplier is told in the portal and by email, in their own language; your note is translated for them, with your original under it.</div>\n                <div style={{ display: \"flex\", gap: 8 }}>"
}
]
},
{
"path": "apps/admin-dashboard/src/SupplierNotePreview.test.jsx",
"create": "// patch-supplier-note-translated: before sending \"Ask for more info\", the admin sees what the supplier will read in their language\nimport React from \"react\";\nimport { render, screen, fireEvent, waitFor } from \"@testing-library/react\";\nimport SupplierApplications from \"./SupplierApplications\";\n\nconst sup = { id: \"lcn\", name: \"GZ Parts\", country: \"China\", verificationStatus: \"pending\", createdAt: \"2026-12-01\", verification: { sent: 5, required: 5 }, listingCount: 0 };\nbeforeEach(() => {\n  global.fetch = vi.fn(async (url, o) => {\n    const { message } = JSON.parse(o.body);\n    return new Response(JSON.stringify({ lang: \"zh\", translated: true, text: `[zh] ${message}` }), { status: 200, headers: { \"Content-Type\": \"application/json\" } });\n  });\n});\n\ndescribe(\"Ask for more info: the translated note\", () => {\n  it(\"CRITICAL: shows the Chinese the supplier will read, then sends the admin's English\", async () => {\n    const onDecide = vi.fn();\n    render(<SupplierApplications suppliers={[sup]} onDecide={onDecide} onOpenSupplier={() => {}} />);\n    fireEvent.click(screen.getByTestId(\"application-row-lcn\"));\n    fireEvent.click(screen.getByRole(\"button\", { name: /Ask for more info/ }));\n    fireEvent.change(screen.getByLabelText(\"Message to the supplier\"), { target: { value: \"Please send a clearer licence photo.\" } });\n    const box = await screen.findByTestId(\"note-preview\", {}, { timeout: 3000 });\n    await waitFor(() => expect(box.textContent).toMatch(/The supplier will read \\(Chinese\\):\\s*\\[zh\\] Please send a clearer licence photo\\./), { timeout: 3000 });\n    expect(global.fetch.mock.calls[0][0]).toMatch(/\\/supplier\\/lcn\\/note-preview$/);\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Send the request\" }));\n    expect(onDecide).toHaveBeenCalledWith(\"lcn\", \"more_info\", \"Please send a clearer licence photo.\");\n  });\n});\n"
},
{
"path": "apps/supplier-portal/src/ApplicationBanner.jsx",
"edits": [
{
"old": "        {app && app.reviewMessage && state !== \"pending\" && (\n          <div data-testid=\"application-message\" style={{ marginTop: 8, padding: \"8px 12px\", background: \"#fff\", border: `1px solid ${tone.line}`, borderRadius: 8, color: \"#14171C\", whiteSpace: \"pre-wrap\" }}>{app.reviewMessage}</div>\n        )}",
"new": "        {app && app.reviewMessage && state !== \"pending\" && (\n          <div data-testid=\"application-message\" style={{ marginTop: 8, padding: \"8px 12px\", background: \"#fff\", border: `1px solid ${tone.line}`, borderRadius: 8, color: \"#14171C\", whiteSpace: \"pre-wrap\" }}>\n            {/* patch-supplier-note-translated: Leap's note in the portal's language, the original under it */}\n            {app.reviewMessageLocal || app.reviewMessage}\n            {app.reviewMessageLocal && <div data-testid=\"application-message-original\" style={{ marginTop: 6, fontSize: 11.5, color: \"#6B7280\" }}>{({ zh: \"Leap 原文（英文）\", tr: \"Leap'in orijinal metni\", ar: \"نص Leap الأصلي\" })[lang] || \"Leap's original\"}: {app.reviewMessage}</div>}\n          </div>\n        )}"
}
]
},
{
"path": "apps/supplier-portal/src/ApplicationNote.test.jsx",
"create": "// patch-supplier-note-translated: the supplier reads Leap's note in their language, Leap's original under it\nimport React from \"react\";\nimport { render, screen } from \"@testing-library/react\";\nimport { LangContext } from \"./langContext\";\nimport ApplicationBanner from \"./ApplicationBanner\";\n\nconst app = (extra) => ({ status: \"more_info\", reviewMessage: \"Please send a clearer licence photo.\", reviewedAt: \"2026-12-14\", email: \"a@b.c\", hasPayoutMethod: false, productCount: 0, documents: { sent: 3, required: 5, missing: [] }, ...extra });\nconst mount = (a, lang = \"zh\") => {\n  global.fetch = vi.fn(async () => new Response(JSON.stringify(a), { status: 200, headers: { \"Content-Type\": \"application/json\" } }));\n  return render(<LangContext.Provider value={{ lang }}><ApplicationBanner status=\"more_info\" onGo={() => {}} /></LangContext.Provider>);\n};\ndescribe(\"Leap's note in the supplier's language\", () => {\n  it(\"CRITICAL: the Chinese first, the English original under it\", async () => {\n    mount(app({ reviewMessageLocal: \"请发送更清晰的营业执照照片。\" }));\n    const m = await screen.findByTestId(\"application-message\");\n    expect(m.textContent.startsWith(\"请发送更清晰的营业执照照片。\")).toBe(true);\n    expect(screen.getByTestId(\"application-message-original\").textContent).toBe(\"Leap 原文（英文）: Please send a clearer licence photo.\");\n  });\n  it(\"no translation: the note as written, nothing under it\", async () => {\n    mount(app({ reviewMessageLocal: null }));\n    expect((await screen.findByTestId(\"application-message\")).textContent).toBe(\"Please send a clearer licence photo.\");\n    expect(screen.queryByTestId(\"application-message-original\")).toBeNull();\n  });\n});\n"
}
];

const fs = require('fs'); const path = require('path');
const WRITE = process.argv.includes('--write'); const ROOT = path.resolve(__dirname, '..');
const out = []; let failed = false; const todo = [];
for (const f of FILES) {
  const full = path.join(ROOT, f.path);
  if (f.create != null) {
    if (fs.existsSync(full)) { const cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); if (cur === f.create) { out.push(`already   ${f.path}`); continue; } failed = true; out.push(`REFUSED   ${f.path}: a different file is already there, so nothing was changed. Send this file.`); continue; }
    todo.push({ full, text: f.create, crlf: false }); out.push(`create    ${f.path}`); continue;
  }
  if (!fs.existsSync(full)) { failed = true; out.push(`REFUSED   ${f.path}: the file is missing, so nothing was changed.`); continue; }
  const raw = fs.readFileSync(full, 'utf8'); const crlf = raw.includes('\r\n'); let t = raw.replace(/\r\n/g, '\n');
  if (t.includes(M)) { out.push(`already   ${f.path}`); continue; }
  let bad = null;
  for (const e of f.edits) { const n = t.split(e.old).length - 1; if (n !== 1) { bad = e.old.split('\n').find((l) => l.trim()) || e.old; break; } t = t.replace(e.old, () => e.new); }
  if (bad) { failed = true; out.push(`REFUSED   ${f.path}: this part was not found: "${bad.trim().slice(0, 120)}", so nothing was changed. Send this file.`); continue; }
  todo.push({ full, text: t, crlf }); out.push(`change    ${f.path} (${f.edits.length} edits)`);
}
console.log(out.join('\n'));
if (failed) { console.log('\nNothing was changed, because of the problem(s) above.'); process.exit(1); }
if (WRITE) for (const x of todo) { fs.mkdirSync(path.dirname(x.full), { recursive: true }); fs.writeFileSync(x.full, x.crlf ? x.text.replace(/\n/g, '\r\n') : x.text); }
console.log(WRITE ? (todo.length ? '\nDone. ' + DONE : '\nNothing to do: already applied.') : '\nDry run: nothing written. Add --write to apply.');
