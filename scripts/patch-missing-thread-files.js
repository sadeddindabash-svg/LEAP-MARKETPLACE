#!/usr/bin/env node
/**
 * The storefront's return-case page (app/returns/[id]/page.tsx) imports three files that were never created, so the production build stops
 * ("Module not found"). On your PC "npm run dev" only builds a page when it is opened, which is why it did not show before.
 * Creates them, with the same look as the support ticket page: components/MessageThread.tsx, components/usePolled.ts, lib/support.ts.
 *   node scripts/patch-missing-thread-files.js            dry run
 *   node scripts/patch-missing-thread-files.js --write    applies it
 */
const DATA = {"created": [{"file": "apps/web-storefront/components/MessageThread.tsx", "what": "The conversation pieces of a return case: email gate, status pill, messages, reply box", "text": "\"use client\";\n\nimport { useState } from \"react\";\nimport { useT } from \"@/components/LangProvider\";\n\n// patch-missing-thread-files: the conversation pieces of a return case (the same look as a support ticket's page).\n\n/** A guest without the email in the address is asked for it. */\nexport function EmailGate({ prompt, onSubmit }: { prompt: string; onSubmit: (email: string) => void }) {\n  const t = useT();\n  const [email, setEmail] = useState(\"\");\n  return (\n    <form noValidate onSubmit={(e) => { e.preventDefault(); if (email.trim()) onSubmit(email.trim()); }} className=\"grid max-w-md gap-3 rounded-[14px] border border-line bg-white p-5\">\n      <p className=\"text-sm text-muted\">{prompt}</p>\n      <label className=\"grid gap-1 text-sm font-semibold\">{t(\"email_label\")}<input type=\"email\" dir=\"ltr\" value={email} onChange={(e) => setEmail(e.target.value)} className=\"rounded-lg border border-line px-3 py-2 text-[15px]\" /></label>\n      <button type=\"submit\" className=\"justify-self-start rounded-lg bg-signal px-5 py-2 font-semibold text-on-signal\">{t(\"view_button\")}</button>\n    </form>\n  );\n}\n\n/** The status as a pill: green once finished. */\nexport function StatusPill({ label, done = false }: { label: string; done?: boolean }) {\n  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${done ? \"bg-[#e3f4ea] text-[#1e7a4f]\" : \"bg-[#fff4d6] text-navy\"}`}>{label}</span>;\n}\n\n/** The messages: the buyer's on one side, Leap's on the other. */\nexport function MessageThread({ messages }: { messages: { senderRole: string; message: string; createdAt?: string }[] }) {\n  return (\n    <ul className=\"grid gap-3\">\n      {messages.map((msg, i) => (\n        <li key={`${msg.createdAt ?? \"\"}-${i}`} className={`flex ${msg.senderRole === \"buyer\" ? \"justify-end\" : \"justify-start\"}`}>\n          <p dir=\"auto\" className={`max-w-[75%] whitespace-pre-wrap rounded-[14px] px-4 py-2.5 text-[15px] ${msg.senderRole === \"buyer\" ? \"bg-gauge text-white\" : \"bg-signal text-on-signal\"}`}>{msg.message}</p>\n        </li>\n      ))}\n    </ul>\n  );\n}\n\n/** The reply box. onSend may throw: the error is shown and the text is kept. */\nexport function ReplyForm({ onSend }: { onSend: (text: string) => Promise<void> }) {\n  const t = useT();\n  const [reply, setReply] = useState(\"\");\n  const [sending, setSending] = useState(false);\n  const [error, setError] = useState<string | null>(null);\n  async function send(e: React.FormEvent) {\n    e.preventDefault();\n    const text = reply.trim();\n    if (!text || sending) return;\n    setSending(true); setError(null);\n    try { await onSend(text); setReply(\"\"); }\n    catch (err) { setError(err instanceof Error ? err.message : String(err)); }\n    finally { setSending(false); }\n  }\n  return (\n    <>\n      <form onSubmit={send} className=\"mt-6 flex gap-2\">\n        <input aria-label={t(\"type_message\")} placeholder={t(\"type_message\")} value={reply} onChange={(e) => setReply(e.target.value)} className=\"min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-[15px]\" />\n        <button type=\"submit\" disabled={sending} className=\"rounded-lg bg-signal px-5 py-2 font-semibold text-on-signal disabled:opacity-60\">{sending ? t(\"sending\") : t(\"send_button\")}</button>\n      </form>\n      {error && <p role=\"alert\" className=\"mt-2 text-sm font-semibold text-[#a12a21]\">{error}</p>}\n    </>\n  );\n}\n"}, {"file": "apps/web-storefront/components/usePolled.ts", "what": "Loads a page's data and refreshes it every few seconds while open", "text": "\"use client\";\n\nimport { useCallback, useEffect, useRef, useState } from \"react\";\nimport { useAutoRefresh } from \"@/components/useAutoRefresh\";\n\n/**\n * patch-missing-thread-files: loads `load()` once, then again every `intervalMs` while the page is open and visible (quietly: a failed\n * refresh keeps what is shown). `loading` is true only until the first answer; `error` is the first load's error; `reload()` loads now.\n */\nexport function usePolled<T>(load: () => Promise<T>, intervalMs: number, enabled = true): { data: T | null; error: Error | null; loading: boolean; reload: () => Promise<void> } {\n  const [data, setData] = useState<T | null>(null);\n  const [error, setError] = useState<Error | null>(null);\n  const [loading, setLoading] = useState(true);\n  const latest = useRef(load);\n  latest.current = load;\n  const reload = useCallback(async () => {\n    try { setData(await latest.current()); setError(null); }\n    catch (err) { setError(err instanceof Error ? err : new Error(String(err))); }\n    finally { setLoading(false); }\n  }, []);\n  useEffect(() => { if (enabled) void reload(); }, [enabled, load, reload]);\n  useAutoRefresh(async () => { setData(await latest.current()); }, { intervalMs, enabled });\n  return { data, error, loading, reload };\n}\n"}, {"file": "apps/web-storefront/lib/support.ts", "what": "How often an open conversation refreshes (5 seconds)", "text": "// patch-missing-thread-files: how often an open conversation (support ticket, return case) refreshes itself, like the app.\nexport const CONVERSATION_POLL_MS = 5_000;\n"}], "replaced": [], "anchored": []};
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-missing-thread-files`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Check the build on your PC: cd apps\\web-storefront ; npm run build");
