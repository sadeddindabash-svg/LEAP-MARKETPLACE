// patch-team-access: what each team member can see and do (Settings -> Team).
// A member's access = allowedPages (the pages she can open) + access.levels:
//   "<page>": "view" | "edit"          (no entry = edit)
//   "<page>.<tab>": "hidden" | "view" | "edit"   (no entry = the page's level)
// The server checks the page level on every request (reading needs view, changing needs edit). The tab levels are applied by the portal.
import { createContext, useContext } from "react";

// the pages whose tabs can be set one by one (the ids are the tabs' own ids in App.jsx)
export const PAGE_TABS = {
  deliveryRules: [["flow", "How it works"], ["rules", "Delivery rules"], ["groups", "Destination country groups"]],
  vehicleData: [["brands", "Brands"], ["import", "Import from Excel"], ["export", "Download Excel"], ["wmi", "VIN WMI"], ["patterns", "VIN model patterns"]],
  hubs: [["workload", "Hub workload & capacity"], ["performance", "Hub performance"], ["hubs", "Add hub"], ["staff", "Add hub staff"]],
  categories: [["categories", "Categories"], ["import", "Import from Excel"], ["edit", "Edit details"], ["photos", "Photos"]],
  pricing: [["fx", "Exchange rates"], ["fees", "Fee components"], ["preview", "Preview calculator"], ["local", "Local sales"], ["gulf", "Saudi → Gulf"], ["discounts", "Discount rules"], ["loyalty", "Loyalty tiers"]],
  settings: [["audit", "Audit log"], ["signInHelp", "Sign-in help"], ["commission", "Commission"], ["returnWindow", "Return window"], ["freeShipping", "Free shipping"],
    ["receiptFooter", "Receipt footer"], ["announcements", "Announcements"], ["homePictures", "Home pictures"], ["tierPhotos", "Tiers Photos"], ["homeText", "Home text"],
    ["homeBanner", "Home banner"], ["footerText", "Footer text"], ["socialLinks", "Social links"], ["legalPages", "Legal pages"], ["supplierLanguages", "Languages"],
    ["supplierTexts", "Supplier portal texts"], ["emailTest", "Email test"], ["productPhotos", "Product photos"]],
};

const ALIASES = { allProducts: ["allProducts", "products"], products: ["products", "allProducts"] };
const isOwnerLike = (user) => !user || user.isOwner || user.allowedPages === "all";

export function pageLevel(user, page) {
  if (isOwnerLike(user)) return "edit";
  const ids = ALIASES[page] || [page];
  const allowed = (user.allowedPages || []).filter((p) => ids.includes(p));
  if (!allowed.length) return "hidden";
  const levels = (user.access && user.access.levels) || {};
  return allowed.some((p) => levels[p] !== "view") ? "edit" : "view";
}

export function tabLevel(user, page, tab) {
  const pl = pageLevel(user, page);
  if (pl === "hidden" || isOwnerLike(user)) return pl;
  const levels = (user.access && user.access.levels) || {};
  const t = levels[`${page}.${tab}`];
  if (t === "hidden") return "hidden";
  if (t === "view") return "view";
  if (t === "edit") return pl;
  return pl;
}

// handed down by the shell: who is looking (the member during a preview), which page, and the tab that page shows
export const AccessContext = createContext({ user: null, page: null, setActiveTab: () => {} });
export function useAccess() {
  const ctx = useContext(AccessContext);
  return {
    ...ctx,
    canSeeTab: (tab, page = ctx.page) => !ctx.user || !page || !PAGE_TABS[page] || tabLevel(ctx.user, page, tab) !== "hidden",
    levelOfTab: (tab, page = ctx.page) => (!ctx.user || !page ? "edit" : PAGE_TABS[page] ? tabLevel(ctx.user, page, tab) : pageLevel(ctx.user, page)),
  };
}

// ready-made roles (a starting point; the owner can change any tick after choosing one)
export const BUILTIN_ROLES = {
  "Photo editor": { pages: ["allProducts", "categories"], levels: { allProducts: "edit", categories: "edit", "categories.categories": "view", "categories.import": "hidden", "categories.edit": "hidden", "categories.photos": "edit" } },
  "Catalogue editor": { pages: ["allProducts", "moderation", "categories", "vehicleData"], levels: { allProducts: "edit", moderation: "edit", categories: "edit", vehicleData: "edit" } },
  Support: { pages: ["overview", "orders", "returns", "tickets", "supplierMessages", "reviews"], levels: { overview: "view", orders: "view", returns: "view", tickets: "edit", supplierMessages: "edit", reviews: "view" } },
  Operations: { pages: ["overview", "orders", "flagged", "returns", "hubs", "deliveryRules"], levels: { overview: "view", orders: "edit", flagged: "edit", returns: "edit", hubs: "view", deliveryRules: "view" } },
  Finance: { pages: ["overview", "orders", "payouts", "profits", "refunds", "shippingCosts", "pricing", "suppliers"], levels: { overview: "view", orders: "view", payouts: "edit", profits: "edit", refunds: "edit", shippingCosts: "edit", pricing: "edit", suppliers: "view" } },
};

// ---- the guard: during a preview nothing is sent that changes something; on a "view" page or tab neither ----
const guard = { preview: false, viewOnly: false, installed: false, apiBase: "" };
const READ = ["GET", "HEAD", "OPTIONS"];
function refuse() {
  const message = guard.preview ? "This is a preview: nothing can be changed." : "You can only view this page.";
  try { window.dispatchEvent(new CustomEvent("leap:access-refused", { detail: message })); } catch { /* old browser */ }
  return message;
}
function install() {
  if (guard.installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  guard.installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
    const api = !guard.apiBase || url.startsWith(guard.apiBase);
    if (api && (guard.preview || guard.viewOnly) && !READ.includes(method)) {
      const error = refuse();
      return Promise.resolve(new Response(JSON.stringify({ error }), { status: 403, headers: { "Content-Type": "application/json" } }));
    }
    if (api && guard.preview) {
      const headers = new Headers((init && init.headers) || (input && input.headers) || {});
      headers.set("X-Leap-Preview", "1");
      return original(input, { ...init, headers });
    }
    return original(input, init);
  };
  if (window.XMLHttpRequest) {
    const open = window.XMLHttpRequest.prototype.open;
    const send = window.XMLHttpRequest.prototype.send;
    window.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.__leapMethod = String(method || "GET").toUpperCase();
      this.__leapUrl = String(url || "");
      return open.call(this, method, url, ...rest);
    };
    window.XMLHttpRequest.prototype.send = function (...args) {
      const api = !guard.apiBase || this.__leapUrl.startsWith(guard.apiBase);
      if (api && guard.preview) { try { this.setRequestHeader("X-Leap-Preview", "1"); } catch { /* not open */ } }
      if (api && (guard.preview || guard.viewOnly) && !READ.includes(this.__leapMethod)) {
        refuse();
        const self = this;
        setTimeout(() => { try { self.abort(); } catch { /* already done */ } }, 0);
        return undefined;
      }
      return send.apply(this, args);
    };
  }
}
export function setAccessGuard({ preview, viewOnly, apiBase }) {
  if (apiBase) guard.apiBase = apiBase;
  if (preview !== undefined) guard.preview = Boolean(preview);
  if (viewOnly !== undefined) guard.viewOnly = Boolean(viewOnly);
  if (guard.preview || guard.viewOnly) install();
}
