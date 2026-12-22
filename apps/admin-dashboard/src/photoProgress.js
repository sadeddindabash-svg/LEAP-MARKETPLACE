// patch-photo-progress: while a photo loads, its box shows a donut that fills with the percentage (the same donut as the video upload).
// How: when a photo from another address (the API's /uploads, cloud storage) appears on the page, this downloads it itself so it can count the bytes,
// paints the donut as the photo's background, then shows the downloaded photo. A photo that is already in the browser's cache shows at once.
// When the server does not say the size, the donut turns without a number. If the download cannot be read here (a server without CORS, a
// blocked address), the photo simply loads the normal way. Photos from this site itself, pictures being picked (blob:/data:), and photos
// with several sizes (srcset) are left alone. A photo marked data-leap-plain="1" (or inside such an element) is never touched.
const GAP = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const NAVY = "#0B3146", GOLD = "#F9B317", TRACK = "#DDE3E9", BG = "#EEF1F4";
const LEN = 2 * Math.PI * 19;

function donut(pct) {
  const known = typeof pct === "number";
  const arc = known
    ? `<circle cx='22' cy='22' r='19' fill='none' stroke='${GOLD}' stroke-width='4' stroke-linecap='round' stroke-dasharray='${((LEN * pct) / 100).toFixed(1)} ${LEN.toFixed(1)}' transform='rotate(-90 22 22)'/>`
    : `<circle cx='22' cy='22' r='19' fill='none' stroke='${GOLD}' stroke-width='4' stroke-linecap='round' stroke-dasharray='28 ${LEN.toFixed(1)}'><animateTransform attributeName='transform' type='rotate' from='0 22 22' to='360 22 22' dur='0.9s' repeatCount='indefinite'/></circle>`;
  const text = known ? `<text x='22' y='26' text-anchor='middle' font-family='Inter,Arial,sans-serif' font-size='11' font-weight='800' fill='${NAVY}'>${pct}%</text>` : "";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'><circle cx='22' cy='22' r='19' fill='none' stroke='${TRACK}' stroke-width='4'/>${arc}${text}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
/** The turning donut without a number, as a CSS background (for photos this file does not download itself). */
export const SPINNING_DONUT = donut(null);

const SAVED = new WeakMap();
function paint(img, pct) {
  const s = img.style;
  if (!SAVED.has(img)) SAVED.set(img, [s.backgroundImage, s.backgroundColor, s.backgroundRepeat, s.backgroundPosition, s.backgroundSize]);
  s.backgroundImage = donut(pct); s.backgroundColor = BG; s.backgroundRepeat = "no-repeat"; s.backgroundPosition = "center"; s.backgroundSize = "min(44px, 70%) auto";
}
function unpaint(img) {
  const v = SAVED.get(img);
  if (!v) return;
  const s = img.style;
  [s.backgroundImage, s.backgroundColor, s.backgroundRepeat, s.backgroundPosition, s.backgroundSize] = v;
  SAVED.delete(img);
}

const DONE = new Map();      // photo address -> blob: address of the downloaded photo
const SIZE = new Map();
const JOBS = new Map();      // photo address -> { pct, imgs }
const BAD_ORIGINS = new Set();      // addresses that cannot be downloaded here (no CORS): load those the normal way
const LIMIT = 80 * 1024 * 1024;
let kept = 0;

function remember(url, blobUrl, bytes) {
  DONE.set(url, blobUrl); SIZE.set(url, bytes); kept += bytes;
  for (const [k, v] of DONE) {
    if (kept <= LIMIT || DONE.size <= 1) break;
    if (k === url) continue;
    DONE.delete(k); kept -= SIZE.get(k) || 0; SIZE.delete(k);
    if (!document.querySelector(`img[src="${v}"]`)) URL.revokeObjectURL(v);
  }
}

function wanted(img) {
  if (img.hasAttribute("srcset") || img.closest("[data-leap-plain='1']")) return null;
  const raw = img.getAttribute("src");
  if (!raw || /^(data|blob):/i.test(raw)) return null;
  let u;
  try { u = new URL(raw, window.location.href); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.origin === window.location.origin || BAD_ORIGINS.has(u.origin)) return null;
  if (img.dataset.leapPlainUrl === u.href) return null;
  return u.href;
}

function show(img, url, blobUrl) {
  const done = () => { img.removeEventListener("load", done); img.removeEventListener("error", failed); unpaint(img); };
  const failed = () => {      // the downloaded photo would not show (a page rule against blob: photos): the normal way
    img.removeEventListener("load", done); img.removeEventListener("error", failed);
    if (blobUrl && img.dataset.leapFrom === url) { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }
    unpaint(img);
  };
  img.addEventListener("load", done); img.addEventListener("error", failed);
  if (blobUrl) img.src = blobUrl;
  else { const plain = withPass(url); img.dataset.leapPlainUrl = plain; img.src = plain; }      // patch-portal-clean-photos: with the pass
}

async function download(url, job) {
  let blobUrl = null;
  try {
    await askPass();      // patch-portal-clean-photos
    const res = await fetch(withPass(url), { mode: "cors", credentials: "omit" });
    if (!res.ok || !res.body) throw new Error("not readable");
    const type = res.headers.get("content-type") || "";
    if (type && !/^image\//i.test(type)) throw new Error("not a photo");
    const total = Number(res.headers.get("content-length")) || 0;
    const reader = res.body.getReader();
    const chunks = []; let got = 0; let last = -1;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      if (total > 0) {
        const pct = Math.min(99, Math.floor((got * 100) / total));
        if (pct !== last) { last = pct; job.pct = pct; for (const im of job.imgs) if (im.dataset.leapFrom === url) paint(im, pct); }
      }
    }
    blobUrl = URL.createObjectURL(new Blob(chunks, { type: type || "image/jpeg" }));
    remember(url, blobUrl, got);
  } catch (err) {
    if (err instanceof TypeError) { try { BAD_ORIGINS.add(new URL(url).origin); } catch { /* ignore */ } }      // CORS or network: that address loads the normal way from now on
  }
  JOBS.delete(url);
  for (const im of job.imgs) if (im.dataset.leapFrom === url) show(im, url, blobUrl);
}

function near(img) {
  const r = img.getBoundingClientRect();
  return r.bottom > -300 && r.top < window.innerHeight + 300;
}

// patch-photo-thumbs: a photo from the API's /uploads shown small (a list thumbnail) is asked for as a small copy (?w=120|240|480, a WebP made
// once by the server), chosen from the size the photo really takes on the screen, sharp on high-density screens. A photo shown big (a zoom,
// a viewer), a photo whose size is not known yet, and a photo inside data-leap-full="1" keep the full original.
const THUMB_SIZES = [120, 240, 480];
let API_ORIGIN = "";
try { API_ORIGIN = new URL(import.meta.env.VITE_API_BASE_URL || "http://localhost:4000").origin; } catch { /* none */ }
function smaller(img, url) {
  if (img.closest("[data-leap-full='1']")) return url;
  let u;
  try { u = new URL(url); } catch { return url; }
  if (u.search || u.hash || !/^\/uploads\/(?!p\/)[A-Za-z0-9._\/-]+\.(png|jpe?g|webp)$/i.test(u.pathname)) return url;
  if (!(u.origin === API_ORIGIN || /^api(-cn)?\./i.test(u.hostname))) return url;
  const r = img.getBoundingClientRect();
  const side = Math.max(r.width, r.height);
  if (!(side > 0)) return url;
  const need = side * Math.min(window.devicePixelRatio || 1, 3) * 1.15;
  const w = THUMB_SIZES.find((s) => s >= need);
  if (!w) return url;
  u.searchParams.set("w", String(w));
  return u.href;
}

// patch-portal-clean-photos: the Leap mark is for the storefront and the app only. Inside the portals (admin, supplier, hub) product photos
// come without it: a signed-in person gets a pass from the API (GET /photo-mark/pass, 24 hours; a supplier's pass is for their own products
// only), and every product photo of the API's /uploads is asked for with it (?k=). Without a pass (signed out, or the API says no), as before.
let PASS = null; let passAt = 0; let passWait = null; let passToken = () => null;
function askPass() {
  const token = passToken();
  if (!token || !API_ORIGIN) return Promise.resolve();
  if (PASS && Date.now() - passAt < 12 * 3600 * 1000) return Promise.resolve();
  if (!passWait) {
    const stop = new Promise((r) => setTimeout(r, 4000));      // never hold the photos longer than this
    passWait = Promise.race([stop, fetch(`${API_ORIGIN}/photo-mark/pass`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.pass) { PASS = d.pass; passAt = Date.now(); } }).catch(() => {})])
      .finally(() => { passWait = null; });
  }
  return passWait;
}
function isOurPhoto(u) { return (u.origin === API_ORIGIN || /^api(-cn)?\./i.test(u.hostname)) && /^\/uploads\/(?!p\/)/.test(u.pathname); }
function withoutPass(url) {
  try { const u = new URL(url); if (!u.searchParams.has("k")) return url; u.searchParams.delete("k"); return u.href; } catch { return url; }
}
function withPass(url) {
  if (!PASS) return url;
  try { const u = new URL(url); if (!isOurPhoto(u) || u.searchParams.has("g")) return url; u.searchParams.set("k", PASS); return u.href; } catch { return url; }
}

let lazy = null;
function handle(img, force = false) {
  const asked = wanted(img);
  if (!asked) return;
  const first = withoutPass(asked);      // patch-portal-clean-photos: a page that added the pass itself still gets the small copy
  const url = smaller(img, first);      // patch-photo-thumbs: the small copy when the photo is shown small
  if (img.dataset.leapFrom === url) return;
  if (img.complete && img.naturalWidth > 0) return;      // already shown (from the cache)
  if (DONE.has(url)) { img.dataset.leapFrom = url; img.src = DONE.get(url); return; }
  if (!force && img.loading === "lazy" && !near(img)) {
    if (lazy) lazy.observe(img);
    return;
  }
  img.dataset.leapFrom = url;
  let job = JOBS.get(url);
  paint(img, job && typeof job.pct === "number" ? job.pct : null);
  img.src = GAP;      // stops the browser's own download of it: this one counts the bytes
  if (!job) { job = { pct: null, imgs: new Set() }; JOBS.set(url, job); job.imgs.add(img); download(url, job); }
  else job.imgs.add(img);
}

export function installPhotoProgress({ getToken } = {}) {      // patch-portal-clean-photos: getToken = the portal's sign-in, for the pass
  if (typeof window === "undefined" || window.__leapPhotoProgress) return;
  window.__leapPhotoProgress = true;
  if (typeof getToken === "function") passToken = () => { try { return getToken(); } catch { return null; } };
  if (!window.fetch || !window.ReadableStream || !window.MutationObserver || !window.URL || !URL.createObjectURL) return;
  if ("IntersectionObserver" in window) {
    lazy = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { lazy.unobserve(e.target); handle(e.target, true); }
    }, { rootMargin: "300px" });
  }
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.tagName === "IMG") handle(node);
    else if (node.querySelectorAll) node.querySelectorAll("img").forEach((im) => handle(im));
  };
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "attributes") { if (r.target.tagName === "IMG") handle(r.target); }
      else r.addedNodes.forEach(scan);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
  scan(document.body);
}
