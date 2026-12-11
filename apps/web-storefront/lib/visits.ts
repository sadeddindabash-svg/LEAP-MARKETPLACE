// patch-visitors: LEAP's own visit counting for Admin > Visitors (services/api: POST /visitors/track). Nothing is sent before the visitor
// answers the notice (components/Analytics.tsx, "We use cookies to count visits..."); after "No, thanks" nothing is ever sent.
// What is sent: a random id kept on this browser (no name, email or phone in it), what they did (page, search, product, cart, share, share
// opened, checkout, order) and where the visit came from (Google, a shared link, an email...). The API looks up the country itself; the
// signed-in buyer is known from the sign-in the store already has. Counting never gets in the way of shopping: every error is ignored.
export type VisitKind = "page" | "search" | "product" | "cart" | "share" | "share_open" | "checkout" | "order";
export type VisitEvent = { kind: VisitKind; path?: string; title?: string; query?: string; productId?: string; orderId?: string; channel?: string; quantity?: number };

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");
const CHOICE_KEY = "leap_cookie_choice";      // the same answer as the cookie notice
const ID_KEY = "leap_visitor_id";
const SOURCE_KEY = "leap_visit_source";
const MAX_WAITING = 60;
let waiting: (VisitEvent & { at: string })[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function choice(): "granted" | "denied" | null {
  try { const c = localStorage.getItem(CHOICE_KEY); return c === "granted" || c === "denied" ? c : null; } catch { return null; }
}

function visitorId(): string | null {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id || !/^[a-z0-9]{16}$/.test(id)) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => (b % 36).toString(36)).join("").padEnd(16, "0").slice(0, 16);
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch { return null; }
}

/** Where this visit came from, worked out once per visit (browser tab session): a shared link, an ad, an email, Google, another site, or direct. */
export function sourceOf(url: URL, referrer: string, ownHost: string): string {
  const p = url.searchParams;
  const utm = (p.get("utm_source") || "").toLowerCase();
  if (p.get("s")) return "share";
  if ((p.get("utm_medium") || "").toLowerCase() === "email" || /mail|newsletter/.test(utm)) return "email";
  if (p.get("gclid") || p.get("gbraid") || p.get("wbraid") || (p.get("utm_medium") || "").toLowerCase() === "cpc") return "ads";
  const known: [RegExp, string][] = [[/google/, "google"], [/bing/, "bing"], [/facebook|fb\.|^fb/, "facebook"], [/instagram/, "instagram"], [/tiktok/, "tiktok"], [/snapchat/, "snapchat"],
    [/^(x\.com|t\.co|twitter)/, "x"], [/youtube|youtu\.be/, "youtube"], [/whatsapp|wa\.me/, "whatsapp"], [/telegram|t\.me/, "telegram"]];
  for (const [re, name] of known) if (re.test(utm)) return name;
  if (p.get("fbclid")) return "facebook";
  let host = "";
  try { host = referrer ? new URL(referrer).hostname.replace(/^www\./, "").toLowerCase() : ""; } catch { host = ""; }
  if (!host || host === ownHost.replace(/^www\./, "").toLowerCase()) return "direct";
  for (const [re, name] of known) if (re.test(host)) return name;
  return "other";
}

function source(): string {
  try {
    const saved = sessionStorage.getItem(SOURCE_KEY);
    if (saved) return saved;
    const s = sourceOf(new URL(window.location.href), document.referrer, window.location.hostname);
    sessionStorage.setItem(SOURCE_KEY, s);
    return s;
  } catch { return "direct"; }
}

function signInToken(): string | null {
  try {
    const m = document.cookie.match(/(?:^|;\s*)leap_auth_token=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  } catch { return null; }
}

function send() {
  timer = null;
  if (choice() !== "granted" || waiting.length === 0) return;
  const id = visitorId();
  if (!id) { waiting = []; return; }
  const events = waiting.splice(0, 25);
  const token = signInToken();
  try {
    fetch(`${API}/visitors/track`, {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ visitorId: id, platform: "web", source: source(), events }),
    }).catch(() => { /* counting must never get in the way */ });
  } catch { /* ignored */ }
  if (waiting.length) timer = setTimeout(send, 500);
}

/** Counts one thing the visitor did (kept until they answer the notice; dropped if they say no). */
export function countVisit(e: VisitEvent) {
  if (typeof window === "undefined") return;
  const c = choice();
  if (c === "denied") return;
  waiting.push({ ...e, at: new Date().toISOString() });
  if (waiting.length > MAX_WAITING) waiting = waiting.slice(-MAX_WAITING);
  if (c === "granted" && !timer) timer = setTimeout(send, waiting.length >= 10 ? 0 : 1500);
}

/** Called when the visitor answers the notice: "granted" sends what was waiting, "denied" forgets it. */
export function visitChoiceMade(value: "granted" | "denied") {
  if (value === "denied") { waiting = []; if (timer) { clearTimeout(timer); timer = null; } return; }
  if (!timer) timer = setTimeout(send, 0);
}

/** Sends what is waiting now (the tab is being hidden or closed). */
export function sendVisitsNow() {
  if (timer) { clearTimeout(timer); timer = null; }
  send();
}

/** The product id in a product page's address (/products/<id>/<name>, with or without /ar in front), or null. */
export function productIdOfPath(path: string): string | null {
  const m = path.match(/\/products\/([^/?#]+)/);
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}

/** The address kept for a page: the path, and only the search words (q) of the query, never anything else (it could hold a code or a token). */
export function pathForVisit(url: URL): string {
  const q = url.searchParams.get("q");
  return `${url.pathname}${q ? `?q=${encodeURIComponent(q.slice(0, 100))}` : ""}`.slice(0, 300);
}
