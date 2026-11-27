#!/usr/bin/env node
/**
 * The buyer can change their name (mobile app + API).
 *  - API: PATCH /auth/me/name { name }. Spaces trimmed, 2 to 60 characters, Arabic allowed; no '@', web address or < >.
 *  - App: in Account, the name in the header gets a pencil; tap it to open the "Edit name" sheet (English/Arabic), Save updates the account.
 * No migration.
 *   node scripts/patch-edit-name.js            dry run
 *   node scripts/patch-edit-name.js --write    applies it
 */
const DATA = {"created": [], "replaced": [], "anchored": [{"file": "services/api/src/modules/auth/routes.js", "what": "API: PATCH /auth/me/name (the buyer changes their name)", "done": "// patch-edit-name: PATCH /auth/me/name { name } -- the person changes the name shown on their account, receipts and messages.", "pairs": [["router.patch('/me/avatar', requireAuth, async (req, res, next) => {\n", "// patch-edit-name: PATCH /auth/me/name { name } -- the person changes the name shown on their account, receipts and messages.\n// Trimmed, inner spaces made single, 2 to 60 characters; no '@', no web address and no < > (so it cannot pass for an email or a link).\nrouter.patch('/me/name', requireAuth, async (req, res, next) => {\n  try {\n    const raw = (req.body || {}).name;\n    if (typeof raw !== 'string') return res.status(400).json({ error: 'Enter your name.', code: 'name_required' });\n    const name = raw.replace(/[\\u0000-\\u001f\\u007f]/g, '').replace(/\\s+/g, ' ').trim();\n    if (name.length < 2) return res.status(400).json({ error: 'Your name must be at least 2 characters.', code: 'name_too_short' });\n    if (name.length > 60) return res.status(400).json({ error: 'Your name can be at most 60 characters.', code: 'name_too_long' });\n    if (/[@<>]|https?:|www\\./i.test(name)) return res.status(400).json({ error: 'Use letters only for your name, not an email or a link.', code: 'name_invalid' });\n    await db.query('UPDATE users SET name = $1 WHERE id = $2', [name, req.user.sub]);\n    res.json({ name });\n  } catch (err) {\n    next(err);\n  }\n});\n\nrouter.patch('/me/avatar', requireAuth, async (req, res, next) => {\n", false]]}, {"file": "apps/mobile/lib/services/api_client.dart", "what": "App API: change the name", "done": "  // patch-edit-name: change the name on the account. The server's reason comes back with its code (name_too_short, name_too_long, name_invalid).", "pairs": [["  Future<void> updateAvatar(String token, String? avatarUrl) async {\n", "  // patch-edit-name: change the name on the account. The server's reason comes back with its code (name_too_short, name_too_long, name_invalid).\n  Future<void> updateName(String token, String name) async {\n    final response = await _client.patch(\n      Uri.parse('$baseUrl/auth/me/name'),\n      headers: _authHeaders(token),\n      body: jsonEncode({'name': name}),\n    );\n    if (response.statusCode != 200) {\n      Map<String, dynamic>? body;\n      try { body = jsonDecode(response.body) as Map<String, dynamic>; } catch (_) {}\n      throw ApiException(body?['error'] as String? ?? 'Failed to update your name (${response.statusCode})', code: body?['code'] as String?);\n    }\n  }\n\n  Future<void> updateAvatar(String token, String? avatarUrl) async {\n", false]]}, {"file": "apps/mobile/lib/features/account/account_screen.dart", "what": "Account header: a pencil beside the name; tap the name or the pencil to change it; Account header: the change-name sheet", "done": "                // patch-edit-name: tap the name (or the pencil) to change it", "pairs": [["                Text(name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 16)),\n", "                // patch-edit-name: tap the name (or the pencil) to change it\n                InkWell(\n                  borderRadius: BorderRadius.circular(6),\n                  onTap: _editName,\n                  child: Row(\n                    mainAxisSize: MainAxisSize.min,\n                    children: [\n                      Flexible(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 16))),\n                      const SizedBox(width: 6),\n                      Icon(Icons.edit_outlined, size: 15, color: palette.signal),\n                    ],\n                  ),\n                ),\n", false], ["  Future<void> _changePhoto() async {\n", "  // patch-edit-name: a sheet with the name in a box, Save and Cancel; the server's reason shows under the box.\n  Future<void> _editName() async {\n    final auth = context.read<AuthState>();\n    final isAr = context.read<LanguageState>().isArabic;\n    final w = isAr\n        ? {'title': 'تعديل الاسم', 'label': 'الاسم', 'save': 'حفظ', 'cancel': 'إلغاء', 'short': 'يجب أن يكون الاسم حرفين على الأقل.', 'long': 'يمكن أن يكون الاسم 60 حرفاً كحد أقصى.', 'invalid': 'استخدم حروفاً فقط لاسمك، وليس بريداً أو رابطاً.', 'failed': 'تعذر حفظ الاسم. حاول مرة أخرى.', 'saved': 'تم حفظ الاسم'}\n        : {'title': 'Edit name', 'label': 'Name', 'save': 'Save', 'cancel': 'Cancel', 'short': 'Your name must be at least 2 characters.', 'long': 'Your name can be at most 60 characters.', 'invalid': 'Use letters only for your name, not an email or a link.', 'failed': 'Could not save your name. Please try again.', 'saved': 'Name saved'};\n    final controller = TextEditingController(text: (widget.user['name'] as String?) ?? '');\n    final messenger = ScaffoldMessenger.of(context);\n    String? error;\n    bool saving = false;\n    final saved = await showModalBottomSheet<bool>(\n      context: context,\n      isScrollControlled: true,\n      showDragHandle: true,\n      builder: (sheetContext) => StatefulBuilder(\n        builder: (sheetContext, setSheet) {\n          Future<void> save() async {\n            final value = controller.text.replaceAll(RegExp(r'\\s+'), ' ').trim();\n            if (value.length < 2) { setSheet(() => error = w['short']); return; }\n            if (value.length > 60) { setSheet(() => error = w['long']); return; }\n            setSheet(() { saving = true; error = null; });\n            try {\n              await ApiClient().updateName(auth.token!, value);\n              final updatedUser = await ApiClient().getCurrentUser(auth.token!);\n              await auth.updateSession(auth.token!, updatedUser);\n              if (sheetContext.mounted) Navigator.of(sheetContext).pop(true);\n            } on ApiException catch (e) {\n              setSheet(() {\n                saving = false;\n                error = e.code == 'name_too_short' ? w['short'] : e.code == 'name_too_long' ? w['long'] : e.code == 'name_invalid' ? w['invalid'] : w['failed'];\n              });\n            } catch (_) {\n              setSheet(() { saving = false; error = w['failed']; });\n            }\n          }\n          return Padding(\n            padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(sheetContext).viewInsets.bottom),\n            child: Column(\n              mainAxisSize: MainAxisSize.min,\n              crossAxisAlignment: CrossAxisAlignment.stretch,\n              children: [\n                Text(w['title']!, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),\n                const SizedBox(height: 14),\n                TextField(\n                  controller: controller,\n                  autofocus: true,\n                  maxLength: 60,\n                  textCapitalization: TextCapitalization.words,\n                  textInputAction: TextInputAction.done,\n                  onSubmitted: (_) => saving ? null : save(),\n                  decoration: InputDecoration(labelText: w['label'], errorText: error),\n                ),\n                const SizedBox(height: 8),\n                Row(\n                  children: [\n                    Expanded(child: OutlinedButton(onPressed: saving ? null : () => Navigator.of(sheetContext).pop(false), child: Text(w['cancel']!))),\n                    const SizedBox(width: 10),\n                    Expanded(\n                      child: ElevatedButton(\n                        onPressed: saving ? null : save,\n                        child: saving ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(w['save']!),\n                      ),\n                    ),\n                  ],\n                ),\n              ],\n            ),\n          );\n        },\n      ),\n    );\n    if (saved == true) messenger.showSnackBar(SnackBar(content: Text(w['saved']!)));\n  }\n\n  Future<void> _changePhoto() async {\n", false]]}]};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-edit-name`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then restart the API (cd services\\api ; npm run dev) and press R in the flutter run window.");
