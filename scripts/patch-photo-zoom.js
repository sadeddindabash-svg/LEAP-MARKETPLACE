#!/usr/bin/env node
/* patch-photo-zoom (admin, Products > Photos to check): the mouse on one of a card's three pictures opens a big copy (520 x 520) beside the card,
 *   zoomed toward the mouse; it opens on the side that has room, and closes when the mouse leaves. The pictures in the cards keep their size.
 *   Needs patch-photo-backgrounds. Admin only: push and deploy.
 *   node scripts/patch-photo-zoom.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-photo-zoom";
const FILES = [
{
"path": "apps/admin-dashboard/src/ProductPhotos.jsx",
"edits": [
{
"old": "// Server: /product-photos/admin/* (services/api/src/modules/productPhotos).\nimport React, { useEffect, useState } from \"react\";\nimport { C, body, disp } from \"./theme\";",
"new": "// Server: /product-photos/admin/* (services/api/src/modules/productPhotos).\nimport React, { useEffect, useRef, useState } from \"react\";\nimport { C, body, disp } from \"./theme\";"
},
{
"old": "\nfunction CheckCard({ it, backgrounds, busy, onDecide }) {\n  const [choice, setChoice] = useState(\"own\");",
"new": "\n// patch-photo-zoom: the mouse on one of the three pictures opens a big copy (520 x 520) beside the card, zoomed 2 times toward the mouse; it opens on\n// the side of the card that has room (over the card when neither has), and closes when the mouse leaves the picture\nconst ZOOM_SIDE = 520;\nfunction CheckCard({ it, backgrounds, busy, onDecide }) {\n  const [zoom, setZoom] = useState(null);      // { url, label, x, y, left } while the mouse is on a picture\n  const cardRef = useRef(null);\n  const [choice, setChoice] = useState(\"own\");"
},
{
"old": "  const btn = { ...body, flex: 1, border: \"none\", borderRadius: 9, padding: \"9px 10px\", fontWeight: 800, fontSize: 12.5, cursor: \"pointer\" };\n  const pic = (url, label, n, gold) => (\n    <div style={{ minWidth: 0 }}>\n      <div style={{ position: \"relative\", aspectRatio: \"1\", borderRadius: 10, overflow: \"hidden\", background: \"#eef2f6\", border: gold ? `3px solid ${C.signal}` : `1px solid ${C.line}` }}>\n        {url ? <img src={url} alt={label} style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", display: \"block\" }} /> : <div style={{ ...body, fontSize: 12, color: C.muted, display: \"grid\", placeItems: \"center\", height: \"100%\" }}>Making it…</div>}",
"new": "  const btn = { ...body, flex: 1, border: \"none\", borderRadius: 9, padding: \"9px 10px\", fontWeight: 800, fontSize: 12.5, cursor: \"pointer\" };\n  const hover = (url, label) => (e) => {\n    if (!url || !cardRef.current) return;\n    const box = e.currentTarget.getBoundingClientRect(); const card = cardRef.current.getBoundingClientRect();\n    const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));\n    const room = (typeof window !== \"undefined\" ? window.innerWidth : 1600) - card.right;\n    const left = room >= ZOOM_SIDE + 16 ? card.width + 12 : card.left >= ZOOM_SIDE + 16 ? -(ZOOM_SIDE + 12) : Math.max(0, (card.width - ZOOM_SIDE) / 2);\n    setZoom({ url, label, x, y, left });\n  };\n  const pic = (url, label, n, gold) => (\n    <div style={{ minWidth: 0 }}>\n      <div data-testid=\"photo-zoom-target\" onMouseMove={hover(url, label)} onMouseLeave={() => setZoom(null)}\n        style={{ position: \"relative\", aspectRatio: \"1\", borderRadius: 10, overflow: \"hidden\", background: \"#eef2f6\", cursor: url ? \"zoom-in\" : \"default\", border: gold ? `3px solid ${C.signal}` : `1px solid ${C.line}` }}>\n        {url ? <img src={url} alt={label} style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", display: \"block\" }} /> : <div style={{ ...body, fontSize: 12, color: C.muted, display: \"grid\", placeItems: \"center\", height: \"100%\" }}>Making it…</div>}"
},
{
"old": "  return (\n    <div data-testid=\"photo-check-card\" style={{ background: \"#fff\", borderRadius: 14, border: `1px solid ${C.line}`, overflow: \"hidden\" }}>\n      <div style={{ display: \"flex\", gap: 8, alignItems: \"center\", padding: \"10px 12px\", borderBottom: `1px solid ${C.line}` }}>\n        <div style={{ flex: 1, minWidth: 0 }}>",
"new": "  return (\n    <div ref={cardRef} data-testid=\"photo-check-card\" style={{ position: \"relative\", background: \"#fff\", borderRadius: 14, border: `1px solid ${C.line}` }}>\n      {zoom && (\n        <div data-testid=\"photo-zoom\" aria-hidden=\"true\" style={{ position: \"absolute\", top: 10, left: zoom.left, width: ZOOM_SIDE, height: ZOOM_SIDE, zIndex: 50, pointerEvents: \"none\", background: \"#fff\", borderRadius: 14, border: `1px solid ${C.line}`, boxShadow: \"0 20px 50px rgba(7,32,47,0.35)\", overflow: \"hidden\" }}>\n          <img src={zoom.url} alt=\"\" style={{ width: \"100%\", height: \"100%\", objectFit: \"contain\", display: \"block\", transform: \"scale(2)\", transformOrigin: `${zoom.x * 100}% ${zoom.y * 100}%` }} />\n          <span style={{ position: \"absolute\", left: 10, top: 10, ...body, fontSize: 11.5, fontWeight: 800, borderRadius: 999, padding: \"3px 10px\", background: \"rgba(11,49,70,0.85)\", color: \"#fff\" }}>{zoom.label}</span>\n        </div>\n      )}\n      <div style={{ display: \"flex\", gap: 8, alignItems: \"center\", padding: \"10px 12px\", borderBottom: `1px solid ${C.line}`, borderRadius: \"14px 14px 0 0\" }}>\n        <div style={{ flex: 1, minWidth: 0 }}>"
}
]
},
{
"path": "apps/admin-dashboard/src/ProductPhotos.test.jsx",
"edits": [
{
"old": "    expect(JSON.parse(calls.find(([, o]) => o.method === \"POST\")[1].body)).toEqual({ action: \"keep\" });\n  });\n});\n",
"new": "    expect(JSON.parse(calls.find(([, o]) => o.method === \"POST\")[1].body)).toEqual({ action: \"keep\" });\n  });\n  it(\"the mouse on a picture opens a big zoomed copy beside the card (patch-photo-zoom), and leaving closes it\", async () => {\n    const calls = []; mock(calls);\n    render(<PhotosToCheck />);\n    await screen.findByTestId(\"photo-check-card\");\n    expect(screen.queryByTestId(\"photo-zoom\")).toBeNull();\n    const target = screen.getAllByTestId(\"photo-zoom-target\")[0];\n    fireEvent.mouseMove(target, { clientX: 10, clientY: 10 });\n    const big = screen.getByTestId(\"photo-zoom\");\n    expect(big.querySelector(\"img\").getAttribute(\"src\")).toMatch(/\\/uploads\\/a\\.webp$/);\n    expect(big.querySelector(\"img\").style.transform).toBe(\"scale(2)\");\n    expect(big.textContent).toContain(\"Supplier's photo\");\n    fireEvent.mouseLeave(target);\n    expect(screen.queryByTestId(\"photo-zoom\")).toBeNull();\n  });\n});\n"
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
