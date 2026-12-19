#!/usr/bin/env node
/* patch-orders-login-only: the app's Orders tab when not logged in: no "Track an order" (Order ID, Email, Track) and no box icon any more.
 *   Only the moving LEAP logo (it draws itself, as on Home), "Log in to see your orders", the Log in button and "New here? Create an account".
 *   App only (a new build).
 *   node scripts/patch-orders-login-only.js --write
 */
const DONE = 'Then commit and build the app.';
const M = "patch-orders-login-only";
const FILES = [
{
"path": "apps/mobile/lib/features/orders/orders_screen.dart",
"edits": [
{
"old": "import '../../widgets/premium.dart';\n",
"new": "import '../../widgets/premium.dart';\nimport '../../widgets/leap_logo_animation.dart';      // patch-orders-login-only\n"
},
{
"old": "        appBar: AppBar(title: Text(tr(context, 'my_orders'))),\n        body: Padding(\n          padding: const EdgeInsets.all(24),\n          child: Column(\n            crossAxisAlignment: CrossAxisAlignment.stretch,\n            children: [\n              Icon(Icons.inventory_2_outlined, size: 40, color: LeapPalette.of(context).muted),\n              const SizedBox(height: 12),\n              Text(\n                tr(context, 'login_to_see_orders'),\n                textAlign: TextAlign.center,\n                style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 13),\n              ),\n              const SizedBox(height: 16),\n              ElevatedButton(onPressed: () => context.push('/login'), child: Text(tr(context, 'log_in'))),\n              const SizedBox(height: 28),\n              const Divider(),\n              const SizedBox(height: 12),\n              // Real guest order lookup (new) -- see this class's own\n              // header comment for the full real gap this closes,\n              // mirroring the exact same real pattern already\n              // established for Returns.\n              Text(tr(context, 'track_an_order'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),\n              const SizedBox(height: 8),\n              Text(tr(context, 'track_order_hint'), style: TextStyle(color: LeapPalette.of(context).muted, fontSize: 12.5)),\n              const SizedBox(height: 16),\n              TextField(controller: _lookupIdController, decoration: InputDecoration(labelText: tr(context, 'order_id_label'))),\n              const SizedBox(height: 12),\n              TextField(controller: _lookupEmailController, keyboardType: TextInputType.emailAddress, decoration: InputDecoration(labelText: tr(context, 'email_label'))),\n              const SizedBox(height: 12),\n              OutlinedButton(onPressed: _trackOrder, child: Text(tr(context, 'track'))),\n            ],\n          ),",
"new": "        appBar: AppBar(title: Text(tr(context, 'my_orders'))),\n        // patch-orders-login-only: not logged in = only the moving LEAP logo, \"Log in to see your orders\", Log in, and \"Create an account\"\n        // (no \"Track an order\" and no box icon any more)\n        body: Center(\n          child: SingleChildScrollView(\n            padding: const EdgeInsets.fromLTRB(28, 24, 28, 60),\n            child: Column(\n              mainAxisSize: MainAxisSize.min,\n              crossAxisAlignment: CrossAxisAlignment.stretch,\n              children: [\n                const Center(child: LeapLogoAnimation(size: 112)),\n                const SizedBox(height: 22),\n                Text(\n                  isAr ? 'سجّل الدخول لرؤية طلباتك' : 'Log in to see your orders',\n                  textAlign: TextAlign.center,\n                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17),\n                ),\n                const SizedBox(height: 20),\n                ElevatedButton(key: const Key('orders-log-in'), onPressed: () => context.push('/login'), child: Text(tr(context, 'log_in'))),\n                const SizedBox(height: 6),\n                TextButton(\n                  key: const Key('orders-sign-up'),\n                  onPressed: () => context.push('/signup'),\n                  child: Text(\n                    isAr ? 'جديد هنا؟ أنشئ حساباً' : 'New here? Create an account',\n                    style: TextStyle(fontWeight: FontWeight.w700, color: LeapPalette.of(context).signal),\n                  ),\n                ),\n              ],\n            ),\n          ),"
}
]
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
