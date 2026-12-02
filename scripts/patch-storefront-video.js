#!/usr/bin/env node
/**
 * Storefront: the supplier's video on the product page (patch-storefront-video), part 2 of patch-buyer-video-muted. API + storefront.
 *  - The gallery: the video is the last one, after the photos (the first photo stays first); its thumbnail has a play mark.
 *  - It plays inside the large frame, looping, with full screen. "Buyers see it muted" ticked (the default): no sound, and the sound
 *    cannot be turned on; unticked: the normal player (starts muted, the buyer can turn the sound on).
 *  - API: the buyer's product (GET /catalog/products/:id) sends videoUrl.
 *   node scripts/patch-storefront-video.js            dry run
 *   node scripts/patch-storefront-video.js --write    applies it
 */
const DATA = {"created": [], "replaced": [{"file": "apps/web-storefront/components/ProductGallery.tsx", "what": "the gallery shows the video after the photos", "done": "patch-storefront-video", "from": ["\"use client\";\n\nimport { useState } from \"react\";\nimport SafeImage from \"@/components/SafeImage\";\nimport { useLang, useT } from \"./LangProvider\";\n\n/** The photos of a part: one large, arrows to go through them, a thumbnail for each, and the arrow keys. Nothing is swapped to a placeholder unless there are no photos at all. */\nexport default function ProductGallery({ images, alt }: { images: string[]; alt: string }) {\n  const t = useT();\n  const lang = useLang();\n  const [index, setIndex] = useState(0);\n  const count = images.length;\n  const go = (to: number) => setIndex(((to % count) + count) % count);\n\n  if (count === 0) {\n    return <div className=\"grid aspect-square place-items-center rounded-lg border border-line bg-white text-muted\">{t(\"no_photo\")}</div>;\n  }\n  const status = t(\"photo_n_of_m\", { n: index + 1, total: count });\n  // The arrow keys follow the reading direction: in Arabic the right arrow goes back.\n  const onKeyDown = (e: React.KeyboardEvent) => {\n    const forward = lang === \"ar\" ? \"ArrowLeft\" : \"ArrowRight\";\n    const back = lang === \"ar\" ? \"ArrowRight\" : \"ArrowLeft\";\n    if (e.key === forward) { e.preventDefault(); go(index + 1); }\n    if (e.key === back) { e.preventDefault(); go(index - 1); }\n  };\n\n  return (\n    <div role=\"group\" aria-roledescription=\"carousel\" aria-label={alt} onKeyDown={onKeyDown}>\n      <div data-fly-source=\"\" className=\"relative aspect-square overflow-hidden rounded-lg border border-line bg-white\">\n        <SafeImage src={images[index]} alt={`${alt} (${status})`} fill sizes=\"(min-width: 768px) 50vw, 100vw\" priority={index === 0} className=\"object-cover\" unoptimized />\n        {count > 1 && (\n          <>\n            <button type=\"button\" onClick={() => go(index - 1)} aria-label={t(\"previous_photo\")} className=\"absolute start-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white\">\n              <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M15 6l-6 6 6 6\" /></svg>\n            </button>\n            <button type=\"button\" onClick={() => go(index + 1)} aria-label={t(\"next_photo\")} className=\"absolute end-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white\">\n              <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M9 6l6 6-6 6\" /></svg>\n            </button>\n          </>\n        )}\n      </div>\n      <p aria-live=\"polite\" className=\"sr-only\">{status}</p>\n      {count > 1 && (\n        <ul className=\"mt-3 grid grid-cols-5 gap-2\">\n          {images.slice(0, 10).map((url, i) => (\n            <li key={url}>\n              <button type=\"button\" onClick={() => setIndex(i)} aria-label={t(\"photo_n_of_m\", { n: i + 1, total: count })} aria-current={i === index ? \"true\" : undefined}\n                className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-white ${i === index ? \"border-navy\" : \"border-line\"}`}>\n                <SafeImage src={url} alt=\"\" fill sizes=\"96px\" className=\"object-cover\" unoptimized />\n              </button>\n            </li>\n          ))}\n        </ul>\n      )}\n    </div>\n  );\n}\n"], "text": "\"use client\";\n\nimport { useState } from \"react\";\nimport SafeImage from \"@/components/SafeImage\";\nimport { useLang, useT } from \"./LangProvider\";\n\n/** The photos of a part: one large, arrows to go through them, a thumbnail for each, and the arrow keys. Nothing is swapped to a placeholder unless there are no photos at all.\n *  patch-storefront-video: the supplier's video is the last one (after the photos): its thumbnail has a play mark; it plays inside the large frame,\n *  looping, with full screen. muted (the product's \"Buyers see it muted\", on by default): no sound, and the sound cannot be turned on. */\nexport default function ProductGallery({ images, alt, video = null }: { images: string[]; alt: string; video?: { url: string; muted: boolean } | null }) {\n  const t = useT();\n  const lang = useLang();\n  const [index, setIndex] = useState(0);\n  const photos = images.length;\n  const count = photos + (video ? 1 : 0);\n  const go = (to: number) => setIndex(((to % count) + count) % count);\n  const isVideo = video !== null && index === photos;\n  const videoLabel = lang === \"ar\" ? \"فيديو\" : \"Video\";\n\n  if (count === 0) {\n    return <div className=\"grid aspect-square place-items-center rounded-lg border border-line bg-white text-muted\">{t(\"no_photo\")}</div>;\n  }\n  const status = isVideo ? `${videoLabel} (${index + 1} / ${count})` : t(\"photo_n_of_m\", { n: index + 1, total: count });\n  // The arrow keys follow the reading direction: in Arabic the right arrow goes back.\n  const onKeyDown = (e: React.KeyboardEvent) => {\n    if ((e.target as HTMLElement).tagName === \"VIDEO\") return;      // the video's own keys (play, seek) stay its own\n    const forward = lang === \"ar\" ? \"ArrowLeft\" : \"ArrowRight\";\n    const back = lang === \"ar\" ? \"ArrowRight\" : \"ArrowLeft\";\n    if (e.key === forward) { e.preventDefault(); go(index + 1); }\n    if (e.key === back) { e.preventDefault(); go(index - 1); }\n  };\n  // muted: put the sound back off whenever the player's own button turns it on\n  const keepMuted = (e: React.SyntheticEvent<HTMLVideoElement>) => { if (video?.muted && !e.currentTarget.muted) e.currentTarget.muted = true; };\n\n  return (\n    <div role=\"group\" aria-roledescription=\"carousel\" aria-label={alt} onKeyDown={onKeyDown}>\n      <div data-fly-source=\"\" className={`relative aspect-square overflow-hidden rounded-lg border border-line ${isVideo ? \"bg-black\" : \"bg-white\"}`}>\n        {isVideo && video ? (\n          <>\n            <video key={video.url} data-testid=\"product-video\" src={video.url} autoPlay muted loop playsInline controls preload=\"metadata\"\n              controlsList=\"nodownload noplaybackrate\" disablePictureInPicture onVolumeChange={keepMuted} onPlay={keepMuted}\n              aria-label={`${alt} (${videoLabel})`} className=\"absolute inset-0 h-full w-full object-contain\" />\n            {video.muted && <span aria-hidden=\"true\" className=\"pointer-events-none absolute end-3 top-3 rounded-lg bg-black/55 px-2 py-0.5 text-xs font-extrabold text-white\">🔇</span>}\n          </>\n        ) : (\n          <SafeImage src={images[index]} alt={`${alt} (${status})`} fill sizes=\"(min-width: 768px) 50vw, 100vw\" priority={index === 0} className=\"object-cover\" unoptimized />\n        )}\n        {count > 1 && (\n          <>\n            <button type=\"button\" onClick={() => go(index - 1)} aria-label={t(\"previous_photo\")} className=\"absolute start-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white\">\n              <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M15 6l-6 6 6 6\" /></svg>\n            </button>\n            <button type=\"button\" onClick={() => go(index + 1)} aria-label={t(\"next_photo\")} className=\"absolute end-3 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy shadow hover:bg-white\">\n              <svg aria-hidden=\"true\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" strokeWidth=\"2\" strokeLinecap=\"round\" strokeLinejoin=\"round\" className=\"rtl:rotate-180\"><path d=\"M9 6l6 6-6 6\" /></svg>\n            </button>\n          </>\n        )}\n      </div>\n      <p aria-live=\"polite\" className=\"sr-only\">{status}</p>\n      {count > 1 && (\n        <ul className=\"mt-3 grid grid-cols-5 gap-2\">\n          {images.slice(0, video ? 9 : 10).map((url, i) => (\n            <li key={url}>\n              <button type=\"button\" onClick={() => setIndex(i)} aria-label={t(\"photo_n_of_m\", { n: i + 1, total: count })} aria-current={i === index ? \"true\" : undefined}\n                className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-white ${i === index ? \"border-navy\" : \"border-line\"}`}>\n                <SafeImage src={url} alt=\"\" fill sizes=\"96px\" className=\"object-cover\" unoptimized />\n              </button>\n            </li>\n          ))}\n          {video && (\n            <li key=\"video\">\n              <button type=\"button\" data-testid=\"product-video-thumb\" onClick={() => setIndex(photos)} aria-label={videoLabel} aria-current={isVideo ? \"true\" : undefined}\n                className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 bg-black ${isVideo ? \"border-navy\" : \"border-line\"}`}>\n                <video src={`${video.url}#t=0.5`} muted playsInline preload=\"metadata\" aria-hidden=\"true\" tabIndex={-1} className=\"pointer-events-none absolute inset-0 h-full w-full object-cover\" />\n                <span aria-hidden=\"true\" className=\"absolute inset-0 grid place-items-center\">\n                  <span className=\"grid size-8 place-items-center rounded-full bg-signal text-[12px] text-navy shadow\">▶</span>\n                </span>\n              </button>\n            </li>\n          )}\n        </ul>\n      )}\n    </div>\n  );\n}\n"}], "anchored": [{"file": "services/api/src/modules/catalog/routes.js", "what": "the buyer's product sends its video", "done": "patch-storefront-video", "pairs": [["      videoMuted: rows[0].video_muted !== false,      // patch-buyer-video-muted: the storefront plays the video with no sound\n", "      videoUrl: rows[0].video_url || null,      // patch-storefront-video: the supplier's video (the storefront shows it after the photos)\n      videoMuted: rows[0].video_muted !== false,      // patch-buyer-video-muted: the storefront plays the video with no sound\n", false]]}, {"file": "apps/web-storefront/app/products/[id]/page.tsx", "find": "<ProductGallery images={product.images.map(resolveImageUrl)} alt={product.name} />", "what": "the product page gives the gallery its video", "done": "patch-storefront-video", "pairs": [["<ProductGallery images={product.images.map(resolveImageUrl)} alt={product.name} />", "<ProductGallery images={product.images.map(resolveImageUrl)} alt={product.name}\n            video={(() => { const v = product as { videoUrl?: string | null; videoMuted?: boolean }; return v.videoUrl ? { url: resolveImageUrl(v.videoUrl), muted: v.videoMuted !== false } : null; })()} />      {/* patch-storefront-video: the video after the photos */}", false]]}]};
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

// patch-storefront-video: the product page's folder: app/products/[id]/page.tsx, or wherever the page that draws <ProductGallery> is
for (const e of DATA.anchored) {
  if (!e.find || fs.existsSync(path.join(root, e.file))) continue;
  const walk = (dir) => { let out = []; for (const d of fs.readdirSync(dir, { withFileTypes: true })) { if (d.name === 'node_modules' || d.name === '.next') continue; const p = path.join(dir, d.name); if (d.isDirectory()) out = out.concat(walk(p)); else if (d.name === 'page.tsx') out.push(p); } return out; };
  const base = path.join(root, 'apps/web-storefront/app');
  const hits = fs.existsSync(base) ? walk(base).filter((p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').includes(e.find) || fs.readFileSync(p, 'utf8').includes(e.done)) : [];
  if (hits.length === 1) e.file = path.relative(root, hits[0]).split(path.sep).join('/');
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
    if (c.before !== null) fs.writeFileSync(`${p}.before-patch-storefront-video`, c.before);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, c.after);
    console.log(`${c.before === null ? 'created ' : 'patched '}  ${c.file}: ${c.what}`);
  } else console.log(`would     ${c.file}: ${c.what}`);
}
if (!write && plan.length) console.log('\nDry run only. Add --write to apply.');
if (write && plan.length) console.log("\nDone. Then: cd apps\\web-storefront, npm run build (it must pass), cd ..\\.., push and deploy as usual (the API restarts with the deploy).");
