#!/usr/bin/env node
/* patch-review-window (admin, Catalog moderation): Review and Reject open a floating window over the product cards, where you are (the page no
 *   longer scrolls down to a panel). In the window: Reject / Back to review, ‹ › for the previous or next product, "3 of 12", and ✕.
 *   After an approval or a rejection the next product opens by itself (the list refreshes quietly behind it).
 *   ✕, Cancel, Escape or a click outside close it, and the list is where it was. Admin only: push and deploy.
 *   node scripts/patch-review-window.js --write
 */
const DONE = 'Then push and deploy.';
const M = "patch-review-window";
const FILES = [
{
"path": "apps/admin-dashboard/src/App.jsx",
"edits": [
{
"old": "      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Request failed (${res.status})`); }\n      cancelReview();\n      load();\n    } catch (err) {",
"new": "      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Request failed (${res.status})`); }\n      const next = nextAfter(productId);      // patch-review-window: the next product opens by itself\n      cancelReview();\n      setQueue((q) => q.filter((x) => x.id !== productId)); refreshQuietly();      // patch-review-window: no \"loading\" flash behind the window\n      if (next) openAt(next);\n    } catch (err) {"
},
{
"old": "      await moderateProduct(getStoredToken(), productId, \"reject\", { rejectionReasons: reasons, rejectionNote: note || undefined });\n      setRejectingId(null);\n      load();\n    } catch (err) {",
"new": "      await moderateProduct(getStoredToken(), productId, \"reject\", { rejectionReasons: reasons, rejectionNote: note || undefined });\n      const next = nextAfter(productId);      // patch-review-window: the next product opens by itself\n      setRejectingId(null);\n      setQueue((q) => q.filter((x) => x.id !== productId)); refreshQuietly();      // patch-review-window: no \"loading\" flash behind the window\n      if (next) openAt(next);\n    } catch (err) {"
},
{
"old": "\n  // patch-product-cards: the review (or the reject reasons) opens under the cards: bring it into view\n  const reviewPanelRef = useRef(null);\n  useEffect(() => {\n    if ((reviewingId || rejectingId) && reviewPanelRef.current && reviewPanelRef.current.scrollIntoView) reviewPanelRef.current.scrollIntoView({ behavior: \"smooth\", block: \"nearest\" });\n  }, [reviewingId, rejectingId]);\n  const toggleSelected = (id) => {",
"new": "\n  // patch-review-window: the review (or the reject reasons) opens in a floating window over the cards, where the admin is: the page does not scroll.\n  // ‹ › move to the previous or next product without closing; after an approval or a rejection the next product opens by itself;\n  // ✕, Cancel, Escape or a click outside close it, and the list is where it was.\n  const reviewPanelRef = useRef(null);\n  const openId = reviewingId || rejectingId;\n  const closeWindow = () => { cancelReview(); setRejectingId(null); };\n  const openAt = (m) => { setRejectingId(null); if (m) openReview(m); else cancelReview(); };\n  const stepTo = (delta) => {\n    const i = queue.findIndex((x) => x.id === openId);\n    if (i < 0 || queue.length < 2) return;\n    openAt(queue[(i + delta + queue.length) % queue.length]);\n  };\n  const refreshQuietly = () => fetchModerationQueue(getStoredToken()).then(setQueue).catch((err) => { if (err instanceof SessionExpiredError) onSessionExpired(); });\n  const nextAfter = (id) => { const i = queue.findIndex((x) => x.id === id); return i < 0 ? null : (queue[i + 1] || null); };\n  useEffect(() => {\n    if (!openId) return undefined;\n    const onKey = (e) => { if (e.key === \"Escape\") closeWindow(); };\n    window.addEventListener(\"keydown\", onKey);\n    return () => window.removeEventListener(\"keydown\", onKey);\n  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps\n  const toggleSelected = (id) => {"
},
{
"old": "          const isReviewing = reviewingId === m.id;\n          return (\n            <Card key={m.id}>\n              <div ref={reviewPanelRef} style={{ display: \"flex\", gap: 12, alignItems: \"center\", padding: \"14px 16px 12px\" }}>\n                {m.images && m.images.length > 0 ? (",
"new": "          const isReviewing = reviewingId === m.id;\n          const at = queue.findIndex((x) => x.id === m.id);\n          const navBtn = { ...body, width: 34, height: 34, borderRadius: \"50%\", border: `1px solid ${C.line}`, background: \"#fff\", cursor: \"pointer\", fontSize: 16, fontWeight: 700, color: C.ink, display: \"inline-flex\", alignItems: \"center\", justifyContent: \"center\", flex: \"none\" };\n          return (\n            /* patch-review-window: a floating window over the cards */\n            <div key={m.id} data-testid=\"review-window\" onMouseDown={(e) => { if (e.target === e.currentTarget) closeWindow(); }}\n              style={{ position: \"fixed\", inset: 0, zIndex: 1000, background: \"rgba(7,32,47,0.5)\", display: \"flex\", alignItems: \"center\", justifyContent: \"center\", padding: 24 }}>\n            <div role=\"dialog\" aria-modal=\"true\" aria-label={`${isReviewing ? \"Review\" : \"Reject\"}: ${m.nameZh || m.name}`}\n              style={{ width: \"min(960px, 100%)\", maxHeight: \"92vh\", overflowY: \"auto\", borderRadius: 18, boxShadow: \"0 30px 70px rgba(0,0,0,0.4)\", background: \"#fff\" }}>\n            <Card>\n              <div ref={reviewPanelRef} style={{ display: \"flex\", gap: 12, alignItems: \"center\", padding: \"14px 16px 12px\", position: \"sticky\", top: 0, zIndex: 2, background: \"#fff\", borderBottom: `1px solid ${C.line}` }}>\n                {m.images && m.images.length > 0 ? ("
},
{
"old": "                  <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>{m.supplierName} · {m.category} · {m.part} · OEM {m.oemNumber} · submitted {new Date(m.submittedAt).toLocaleDateString()}</div>\n                </div>",
"new": "                  <div style={{ ...body, fontSize: 12, color: C.muted, marginTop: 2 }}>{m.supplierName} · {m.category} · {m.part} · OEM {m.oemNumber} · submitted {new Date(m.submittedAt).toLocaleDateString()}</div>\n                </div>\n                {/* patch-review-window: switch between review and reject, move to the previous / next product, close */}\n                <div style={{ marginInlineStart: \"auto\", display: \"flex\", alignItems: \"center\", gap: 8, flex: \"none\" }}>\n                  {isReviewing\n                    ? <button type=\"button\" data-testid=\"review-window-reject\" onClick={() => { setReviewingId(null); setRejectingId(m.id); }} style={{ ...body, padding: \"7px 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", color: C.red, fontSize: 12.5, fontWeight: 700, cursor: \"pointer\" }}>Reject</button>\n                    : <button type=\"button\" data-testid=\"review-window-back\" onClick={() => openAt(m)} style={{ ...body, padding: \"7px 12px\", borderRadius: 8, border: `1px solid ${C.line}`, background: \"#fff\", color: C.ink, fontSize: 12.5, fontWeight: 700, cursor: \"pointer\" }}>Back to review</button>}\n                  <button type=\"button\" aria-label=\"Previous product\" data-testid=\"review-window-prev\" disabled={queue.length < 2} onClick={() => stepTo(-1)} style={navBtn}>‹</button>\n                  <span style={{ ...body, fontSize: 12.5, fontWeight: 700, color: C.muted, whiteSpace: \"nowrap\" }}>{at + 1} of {queue.length}</span>\n                  <button type=\"button\" aria-label=\"Next product\" data-testid=\"review-window-next\" disabled={queue.length < 2} onClick={() => stepTo(1)} style={navBtn}>›</button>\n                  <button type=\"button\" aria-label=\"Close\" data-testid=\"review-window-close\" onClick={closeWindow} style={navBtn}>✕</button>\n                </div>"
},
{
"old": "            </Card>\n          );",
"new": "            </Card>\n            </div>\n            </div>\n          );"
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
