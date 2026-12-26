#!/usr/bin/env node
/* patch-pin-card: OpenStreetMap's embedded map now needs WebGL (and is slow in China), so it is no longer shown.
 *   Supplier portal › Verification: a pin card (the position, the address, buttons that open it in Amap / Baidu / Google in a new tab).
 *   Admin › supplier verification: the map window is removed; the map links next to the position stay.
 *   node scripts/patch-pin-card.js --write
 */
const DONE = 'Then commit, push and deploy.';
const M = "patch-pin-card";
const FILES = [
{
"path": "apps/admin-dashboard/src/SupplierVerificationCard.jsx",
"edits": [
{
"old": "        {docHead(\"Address and map position\", \"location\", waitNote.location ? \"a new address waits\" : null)}\n        <div className=\"sv-two\" style={{ display: \"grid\", gridTemplateColumns: hasPin ? \"minmax(0, 1fr) minmax(0, 1.2fr)\" : \"1fr\", gap: 14, padding: \"14px 16px\", alignItems: \"start\" }}>\n          <div>",
"new": "        {docHead(\"Address and map position\", \"location\", waitNote.location ? \"a new address waits\" : null)}\n        <div className=\"sv-two\" style={{ display: \"grid\", gridTemplateColumns: \"1fr\" /* patch-pin-card */, gap: 14, padding: \"14px 16px\", alignItems: \"start\" }}>\n          <div>"
},
{
"old": "          </div>\n          {hasPin && <iframe title=\"Supplier location\" src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.006},${lat - 0.004},${lng + 0.006},${lat + 0.004}&layer=mapnik&marker=${lat},${lng}`} style={{ width: \"100%\", height: 210, border: `1px solid ${C.line}`, borderRadius: 12 }} />}\n        </div>",
"new": "          </div>\n          {/* patch-pin-card: no OpenStreetMap window here (it needs WebGL now); the links above open the position in a map */}\n        </div>"
}
]
},
{
"path": "apps/supplier-portal/src/PinCard.test.jsx",
"create": "// patch-pin-card: the Verification page shows the pin and map buttons, no outside map window (OpenStreetMap's needs WebGL now)\nimport React from \"react\";\nimport { describe, it, expect, vi } from \"vitest\";\nimport { render, screen, fireEvent } from \"@testing-library/react\";\nvi.mock(\"./auth\", async (orig) => ({ ...(await orig()), getStoredToken: () => \"tok\", fetchMyVerification: vi.fn(async () => ({})) }));\nimport VerificationPage from \"./VerificationPage\";\nimport { LangContext } from \"./langContext\";\n\ndescribe(\"the location box\", () => {\n  it(\"CRITICAL: a pasted link shows the pin card with Amap / Baidu / Google, and no iframe\", async () => {\n    const { container } = render(<LangContext.Provider value={{ lang: \"en\", t: {} }}><VerificationPage /></LangContext.Provider>);\n    expect(await screen.findByTestId(\"map-empty\")).toBeTruthy();\n    fireEvent.change(screen.getByLabelText(\"Or paste a map link (Amap, Baidu, Google)\"), { target: { value: \"https://www.google.com/maps/@23.129110,113.264385,17z\" } });\n    expect((await screen.findByTestId(\"pin-coords\")).textContent).toBe(\"23.129110, 113.264385\");\n    const links = screen.getAllByTestId(\"pin-open\").map((a) => a.getAttribute(\"href\"));\n    expect(links[0]).toContain(\"uri.amap.com/marker?position=113.264385,23.12911\");\n    expect(links[1]).toContain(\"api.map.baidu.com/marker?location=23.12911,113.264385\");\n    expect(links[2]).toContain(\"google.com/maps/search/?api=1&query=23.12911,113.264385\");\n    expect(container.querySelector(\"iframe\")).toBeNull();\n    expect(container.innerHTML).not.toMatch(/openstreetmap/);\n  });\n});\n"
},
{
"path": "apps/supplier-portal/src/VerificationPage.jsx",
"edits": [
{
"old": "            {linkNote && <div style={{ ...font, fontSize: 12, fontWeight: 700, color: linkNote === t.pinSet ? C.gaugeInk : C.amberInk, marginTop: 8 }}>{linkNote}</div>}\n            {hasPin && (\n              <iframe title=\"map\" src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.006},${lat - 0.004},${lng + 0.006},${lat + 0.004}&layer=mapnik&marker=${lat},${lng}`}\n                style={{ width: \"100%\", flex: \"1 1 220px\", minHeight: 220, border: `1px solid ${C.line}`, borderRadius: 12, marginTop: 12 }} />      /* patch-verify-swap-boxes: fills the rest of the box */\n            )}",
"new": "            {linkNote && <div style={{ ...font, fontSize: 12, fontWeight: 700, color: linkNote === t.pinSet ? C.gaugeInk : C.amberInk, marginTop: 8 }}>{linkNote}</div>}\n            {hasPin && (      /* patch-pin-card: no outside map on the page (OpenStreetMap's needs WebGL and is slow in China): the pin, and buttons that open it in a map app */\n              <div data-testid=\"pin-card\" style={{ ...font, flex: \"1 1 220px\", minHeight: 220, marginTop: 12, borderRadius: 12, border: `1px solid ${C.line}`, background: `linear-gradient(160deg, ${C.canvas}, #fff)`, display: \"flex\", flexDirection: \"column\", alignItems: \"center\", justifyContent: \"center\", textAlign: \"center\", padding: 18, gap: 10 }}>\n                <span style={{ width: 52, height: 52, borderRadius: \"50%\", background: C.navy, display: \"grid\", placeItems: \"center\" }}><MapPin size={26} color={C.signal} /></span>\n                <div style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{lang === \"tr\" ? \"Konumunuz ayarlandı\" : lang === \"ar\" ? \"تم تحديد موقعك\" : tx(lang, \"已设置您的位置\", \"Your position is set\")}</div>\n                <div data-testid=\"pin-coords\" style={{ ...mono, fontSize: 14, fontWeight: 700, color: C.navy }}>{lat.toFixed(6)}, {lng.toFixed(6)}</div>\n                {form.addressText && <div style={{ fontSize: 12, color: C.muted, maxWidth: 420, lineHeight: 1.45 }}>{form.addressText}</div>}\n                <div style={{ display: \"flex\", gap: 8, flexWrap: \"wrap\", justifyContent: \"center\", marginTop: 4 }}>\n                  {[[\"高德 Amap\", `https://uri.amap.com/marker?position=${lng},${lat}&coordinate=wgs84&callnative=0`], [\"百度 Baidu\", `https://api.map.baidu.com/marker?location=${lat},${lng}&title=Leap&content=Leap&coord_type=wgs84&output=html&src=leap`], [\"Google\", `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`]].map(([name, href]) => (\n                    <a key={name} data-testid=\"pin-open\" href={href} target=\"_blank\" rel=\"noreferrer\" style={{ display: \"inline-flex\", alignItems: \"center\", height: 34, padding: \"0 13px\", borderRadius: 9, border: `1px solid ${C.line}`, background: \"#fff\", color: C.navy, fontSize: 12.5, fontWeight: 800, textDecoration: \"none\" }}>{name} ↗</a>\n                  ))}\n                </div>\n                <div style={{ fontSize: 11.5, color: C.muted }}>{lang === \"tr\" ? \"İğneyi kontrol etmek için bir harita açın (yeni sekmede).\" : lang === \"ar\" ? \"افتح خريطة للتحقق من الدبوس (في تبويب جديد).\" : tx(lang, \"打开地图核对位置（在新标签页中打开）。\", \"Open a map to check the pin (opens in a new tab).\")}</div>\n              </div>\n            )}"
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
