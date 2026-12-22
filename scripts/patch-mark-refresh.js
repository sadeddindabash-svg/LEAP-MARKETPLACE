#!/usr/bin/env node
/* patch-mark-refresh (website + admin): the website keeps its resized photos at least one day instead of a year, so a change to the Leap mark
 *   reaches the website within a day by itself. Admin: "Repeated across" shows the logo only, so the "Logo + leapautoparts.com" choice is hidden
 *   for it. Push and deploy. Once after this deploy, clear the website's old resized photos (see the reply).
 *   node scripts/patch-mark-refresh.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-mark-refresh";
const FILES = [
{
"path": "apps/web-storefront/next.config.ts",
"edits": [
{
"old": "    formats: [\"image/webp\"],\n    minimumCacheTTL: 31536000,\n  },",
"new": "    formats: [\"image/webp\"],\n    // patch-mark-refresh: the resized photos are kept at least ONE day (was a year), so a change to the Leap mark on photos reaches the website\n    // within a day. Photos the server marks as unchanging (all but product photos with the mark) are still kept a year.\n    minimumCacheTTL: 86400,\n  },"
}
]
},
{
"path": "apps/admin-dashboard/src/PhotoMark.test.jsx",
"edits": [
{
"old": "    fireEvent.change(screen.getByLabelText(\"Strength\"), { target: { value: \"30\" } });\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Logo + leapautoparts.com\" }));\n    expect(screen.getByText(/Repeated across: your logo with leapautoparts.com, 30% strong/)).toBeTruthy();\n    await waitFor(() => expect(calls.some(([u]) => /preview\\?.*style=tile.*strength=30/.test(u))).toBe(true), { timeout: 2000 });\n    expect(calls.some(([u]) => /preview\\?.*list=1/.test(u))).toBe(true);\n    expect(calls.some(([u]) => /preview\\?style=off$/.test(u))).toBe(true);\n    fireEvent.click(screen.getByTestId(\"photo-mark-save\"));\n    await waitFor(() => expect(calls.some(([, o]) => o.method === \"PATCH\")).toBe(true));\n    expect(JSON.parse(calls.find(([, o]) => o.method === \"PATCH\")[1].body)).toEqual({ style: \"tile\", withUrl: true, strength: 30, size: \"m\", corner: \"br\", onLists: true });\n    expect(await screen.findByText(/Saved\\. Buyers see the change within a day/)).toBeTruthy();",
"new": "    fireEvent.change(screen.getByLabelText(\"Strength\"), { target: { value: \"30\" } });\n    expect(screen.queryByRole(\"button\", { name: \"Logo + leapautoparts.com\" })).toBeNull();      // patch-mark-refresh: the repeated mark is the logo only\n    expect(screen.getByText(/Repeated across: your logo, 30% strong/)).toBeTruthy();\n    await waitFor(() => expect(calls.some(([u]) => /preview\\?.*style=tile.*strength=30/.test(u))).toBe(true), { timeout: 2000 });\n    expect(calls.some(([u]) => /preview\\?.*list=1/.test(u))).toBe(true);\n    expect(calls.some(([u]) => /preview\\?style=off$/.test(u))).toBe(true);\n    fireEvent.click(screen.getByTestId(\"photo-mark-save\"));\n    await waitFor(() => expect(calls.some(([, o]) => o.method === \"PATCH\")).toBe(true));\n    expect(JSON.parse(calls.find(([, o]) => o.method === \"PATCH\")[1].body)).toEqual({ style: \"tile\", withUrl: false, strength: 30, size: \"m\", corner: \"br\", onLists: true });\n    expect(await screen.findByText(/Saved\\. Buyers see the change within a day/)).toBeTruthy();"
},
{
"old": "    expect(screen.queryByRole(\"button\", { name: \"Top left\" })).toBeNull();\n  });",
"new": "    expect(screen.queryByRole(\"button\", { name: \"Top left\" })).toBeNull();\n    fireEvent.click(screen.getByRole(\"button\", { name: \"Logo + leapautoparts.com\" }));\n    expect(screen.getByText(/in the middle: your logo with leapautoparts.com/)).toBeTruthy();\n  });"
}
]
},
{
"path": "apps/admin-dashboard/src/PhotoMark.jsx",
"edits": [
{
"old": "  const words = [\n    !on ? \"No mark: every photo is sent clean.\" : `${STYLE_NAME[draft.style]}${draft.style === \"corner\" ? ` (${CORNER_NAME[draft.corner]})` : \"\"}: your logo${draft.withUrl ? \" with leapautoparts.com\" : \"\"}, ${draft.strength}% strong.`,\n    on && `On product page photos and downloads${draft.onLists ? \", and on list photos\" : \"; list photos stay clean\"}. WhatsApp previews always have it; tiny photos (cart) never.`,",
"new": "  const words = [\n    !on ? \"No mark: every photo is sent clean.\" : `${STYLE_NAME[draft.style]}${draft.style === \"corner\" ? ` (${CORNER_NAME[draft.corner]})` : \"\"}: your logo${draft.withUrl && draft.style !== \"tile\" ? \" with leapautoparts.com\" : \"\"}, ${draft.strength}% strong.`,\n    on && `On product page photos and downloads${draft.onLists ? \", and on list photos\" : \"; list photos stay clean\"}. WhatsApp previews always have it; tiny photos (cart) never.`,"
},
{
"old": "      {ctl(\"Mark\", <>{chip(\"style\", \"corner\", STYLE_NAME.corner)}{chip(\"style\", \"centre\", STYLE_NAME.centre)}{chip(\"style\", \"tile\", STYLE_NAME.tile)}{chip(\"style\", \"off\", \"Off\")}</>)}\n      {on && ctl(\"Shows\", <>{chip(\"withUrl\", false, \"Your logo\")}{chip(\"withUrl\", true, \"Logo + leapautoparts.com\")}</>)}\n      {on && ctl(\"Strength\", <><input type=\"range\" aria-label=\"Strength\" min={10} max={70} step={5} value={draft.strength} onChange={(e) => set(\"strength\", Number(e.target.value))} style={{ width: 160 }} /><b>{draft.strength}%</b>{hint(\"how see-through it is (10 to 70)\")}</>)}",
"new": "      {ctl(\"Mark\", <>{chip(\"style\", \"corner\", STYLE_NAME.corner)}{chip(\"style\", \"centre\", STYLE_NAME.centre)}{chip(\"style\", \"tile\", STYLE_NAME.tile)}{chip(\"style\", \"off\", \"Off\")}</>)}\n      {on && draft.style !== \"tile\" && ctl(\"Shows\", <>{chip(\"withUrl\", false, \"Your logo\")}{chip(\"withUrl\", true, \"Logo + leapautoparts.com\")}</>)}{/* patch-mark-refresh: the repeated mark is the logo only */}\n      {on && ctl(\"Strength\", <><input type=\"range\" aria-label=\"Strength\" min={10} max={70} step={5} value={draft.strength} onChange={(e) => set(\"strength\", Number(e.target.value))} style={{ width: 160 }} /><b>{draft.strength}%</b>{hint(\"how see-through it is (10 to 70)\")}</>)}"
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
