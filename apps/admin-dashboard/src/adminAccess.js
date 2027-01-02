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
    ["homeBanner", "Home banner"], ["topSelling", "Top selling"] /* patch-top-selling */, ["footerText", "Footer text"], ["socialLinks", "Social links"], ["legalPages", "Legal pages"], ["supplierLanguages", "Languages"],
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

// patch-team-functions: the functions inside a page, switched one by one in the matrix (Settings -> Team). [id, name, sensitive]
// The server checks each one (requireFunction). Pages not listed here are switched as a whole (Hidden / View / Use) for now.
export const PAGE_FUNCTIONS = {
  orders: [["assign", "Choose the hub for an order"], ["refusal", "Decide when a supplier refuses or does not answer"], ["inspection", "Direct inspection decision"],
    ["shipTogether", "Ship what is here now (ship together)"], ["address", "Fix the English address"], ["cancel", "Cancel an order", 1], ["refund", "Mark refunded / retry a refund", 1], ["rules", "Change the order rules (⚙ Rules)", 1]],
  returns: [["approve", "Approve / reject / mark received"], ["msg", "Message the buyer, supplier or hub"], ["askAgain", "Ask the supplier again"], ["limits", "Set a buyer's return limit"],
    ["refund", "Send / mark the refund", 1], ["rules", "Change the return rules", 1]],
  refunds: [["send", "Send, fail, put back or mark refunds", 1], ["settings", "Refund settings", 1]],
  payouts: [["pay", "Record a payout (paid)", 1], ["commission", "Change commission rates", 1]],
  hubs: [["assign", "Assign a hub to an order"]],
  // patch-team-functions-2: group 2
  allProducts: [["edit", "Edit name, description, category, fit and size"], ["stock", "Change stock and the low-stock alert"], ["photos", "Replace / add / reorder photos and video"],
    ["photoCheck", "Check a product photo again"], ["hide", "Send a product back to review (hide it)"], ["words", "Category words (name → category)"], ["discounts", "Discount rules"],
    ["delete", "Delete products", 1], ["requirements", "Change product requirements and photo rules", 1]],
  moderation: [["approve", "Approve / reject a product"], ["bulk", "Approve or reject many at once"], ["text", "Correct the text before approving"]],
  categories: [["add", "Add categories and parts"], ["edit", "Edit names and details"], ["photos", "Change category and part photos"], ["order", "Change the order"],
    ["import", "Import from Excel, bulk photos, undo an import"], ["delete", "Delete a category or part", 1]],
  vehicleData: [["add", "Add brands, models, years, versions, engines"], ["edit", "Edit names and details"], ["photos", "Change car photos"], ["order", "Change the order"],
    ["import", "Import from Excel"], ["vin", "VIN codes and model patterns"], ["delete", "Delete a brand, model, year or version", 1]],
};
// may she use this function? (owner: yes; saved before the matrix: every function of her "Use" pages, as before)
export function canDo(user, page, fn) {
  if (isOwnerLike(user)) return true;
  if (pageLevel(user, page) !== "edit") return false;
  const f = user.access && user.access.functions;
  if (!f) return true;
  return f[`${page}.${fn}`] === true;
}
export function useCan() {
  const { user } = useContext(AccessContext);
  return (page, fn) => !user || canDo(user, page, fn);
}
// the requests behind each function (so a forbidden one is stopped in the portal too, with a clear message)
const FUNCTION_URLS = [
  [/\/supplier-responses\/no-answer-rules$/, [["orders", "rules"]]],
  [/\/supplier-responses\/[^/]+\/refunded$/, [["orders", "refund"]]],
  [/\/supplier-responses\/[^/]+\/(decide|resend|move|handled|reassign)$/, [["orders", "refusal"]]],
  [/\/order-cancellations\/[^/]+\/(refunded|retry)$/, [["orders", "refund"]]],
  [/\/order\/[^/]+\/ship-together\/release$/, [["orders", "shipTogether"]]],
  [/\/order\/[^/]+\/admin-cancel$/, [["orders", "cancel"]]],
  [/\/order\/[^/]+\/address-english$/, [["orders", "address"]]],
  [/\/direct-inspection\/admin\//, [["orders", "inspection"]]],
  [/\/hub\/assign\//, [["orders", "assign"], ["hubs", "assign"]]],
  [/\/returns\/rules$/, [["returns", "rules"]]],
  [/\/returns\/[^/]+\/buyer-limit$/, [["returns", "limits"]]],
  [/\/returns\/[^/]+\/(buyer|supplier|hub)-messages$/, [["returns", "msg"]]],
  [/\/returns\/[^/]+\/ask-supplier-again$/, [["returns", "askAgain"]]],
  [/\/returns\/[^/]+\/(refunded|retry-refund)$/, [["returns", "refund"]]],
  [/\/returns\/[^/]+\/(approve|received)$/, [["returns", "approve"]]],
  [/\/returns\/[^/]+$/, [["returns", "approve"]], "PATCH"],
  [/\/refunds\/settings$/, [["refunds", "settings"]]],
  [/\/refunds\/(mark-sent|mark-failed|put-back|mark-refunded)$/, [["refunds", "send"]]],
  [/\/payouts$/, [["payouts", "pay"]], "POST"],
  [/\/catalog\/categories\/[^/]+\/commission$/, [["payouts", "commission"]]],
  // patch-team-functions-2: group 2 (the first match counts, so the narrow ones come first)
  [/\/catalog\/admin\/products\/(delete-check|delete)$/, [["allProducts", "delete"]]],
  [/\/catalog\/admin\/products\/send-to-review$/, [["allProducts", "hide"]]],
  [/\/catalog\/admin\/products\/[^/]+$/, "PRODUCT_FIELDS", "PATCH"],
  [/\/catalog\/admin\/product-requirements$/, [["allProducts", "requirements"]]],
  [/\/product-photos\/admin\/rules$/, [["allProducts", "requirements"]]],
  [/\/product-photos\/admin\/check\//, [["allProducts", "photoCheck"]]],
  [/\/catalog\/admin\/discount-rules/, [["allProducts", "discounts"]]],
  [/\/admin\/discount-hold\/rules$/, [["allProducts", "discounts"]]],
  [/\/supplier\/admin\/category-words/, [["allProducts", "words"]]],
  [/\/catalog\/products\/[^/]+\/moderation-text$/, [["moderation", "text"]]],
  [/\/catalog\/products\/bulk-moderate$/, [["moderation", "bulk"]]],
  [/\/catalog\/products\/[^/]+\/moderate$/, [["moderation", "approve"]]],
  [/\/catalog\/admin\/(categories|parts)\/[^/]+$/, [["categories", "edit"]], "PATCH"],
  [/\/catalog\/admin\/parts\/review$/, [["categories", "edit"]]],
  [/\/catalog\/admin\/(import|cleanup|photos)\//, [["categories", "import"]]],
  [/\/catalog\/admin\/turkish-names/, [["categories", "edit"]]],
  [/\/catalog\/categories\/[^/]+\/parts\/[^/]+\/fix-spelling$/, [["categories", "edit"]]],
  [/\/catalog\/(categories|parts)\/[^/]+\/photo$/, [["categories", "photos"]]],
  [/\/catalog\/(categories|parts)\/[^/]+\/move$/, [["categories", "order"]]],
  [/\/catalog\/(categories|parts)\/[^/]+$/, [["categories", "delete"]], "DELETE"],
  [/\/catalog\/(categories|parts)\/[^/]+$/, [["categories", "edit"]], "PATCH"],
  [/\/catalog\/categories(\/[^/]+\/parts)?$/, [["categories", "add"]], "POST"],
  [/\/fitment\/import\//, [["vehicleData", "import"]]],
  [/\/fitment\/vin-/, [["vehicleData", "vin"]]],
  [/\/fitment\/(brands|models|generations|engines|transmissions|versions)\/[^/]+\/photo$/, [["vehicleData", "photos"]]],
  [/\/fitment\/(brands|models|generations|engines|transmissions|versions)\/[^/]+\/move$/, [["vehicleData", "order"]]],
  [/\/fitment\/(brands|models|generations|engines|transmissions|versions)\/[^/]+$/, [["vehicleData", "delete"]], "DELETE"],
  [/\/fitment\/(brands|models|generations|engines|transmissions|versions)\/[^/]+$/, [["vehicleData", "edit"]], "PATCH"],
  [/\/fitment\/(brands|brands\/[^/]+\/models|models\/[^/]+\/generations|generations\/[^/]+\/(engines|transmissions|versions))$/, [["vehicleData", "add"]], "POST"],
];
// patch-team-functions-2: what each field of an admin product edit needs (the same as the server)
const PRODUCT_FIELDS = { stockQuantity: "stock", lowStockThreshold: "stock", images: "photos", videoUrl: "photos", videoMuted: "photos" };
function forbiddenFunction(url, method, bodyText) {
  if (!guard.user || isOwnerLike(guard.user)) return false;
  const path = String(url).split("?")[0].replace(guard.apiBase, "");
  for (const [re, pairs, only] of FUNCTION_URLS) {
    if (only && only !== method) continue;
    if (!re.test(path)) continue;
    if (pairs === "PRODUCT_FIELDS") {      // patch-team-functions-2: every field sent needs its own function
      let body = {};
      try { body = typeof bodyText === "string" ? JSON.parse(bodyText) : {}; } catch { body = {}; }
      const needed = [...new Set(Object.keys(body || {}).map((k) => PRODUCT_FIELDS[k] || "edit"))];
      return needed.some((fn) => !canDo(guard.user, "allProducts", fn));
    }
    return !pairs.some(([page, fn]) => canDo(guard.user, page, fn));
  }
  return false;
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
const guard = { preview: false, viewOnly: false, installed: false, apiBase: "", user: null };      // patch-team-functions: + user (the functions she may use)
const READ = ["GET", "HEAD", "OPTIONS"];
function refuse(kind) {
  const message = kind === "function" ? "You are not allowed to do this." : guard.preview ? "This is a preview: nothing can be changed." : "You can only view this page.";
  try { window.dispatchEvent(new CustomEvent("leap:access-refused", { detail: message })); } catch { /* old browser */ }
  return message;
}
function install() {
  if (typeof window === "undefined" || typeof window.fetch !== "function" || window.fetch.__leapGuard) return;      // patch-team-functions-2: again if fetch was replaced
  const xhrDone = guard.installed;
  guard.installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
    const api = !guard.apiBase || url.startsWith(guard.apiBase);
    if (api && !READ.includes(method) && !guard.preview && forbiddenFunction(url, method, init && init.body)) {      // patch-team-functions
      const error = refuse("function");
      return Promise.resolve(new Response(JSON.stringify({ error }), { status: 403, headers: { "Content-Type": "application/json" } }));
    }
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
  window.fetch.__leapGuard = true;
  if (window.XMLHttpRequest && !xhrDone) {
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
      const fnBlocked = api && !READ.includes(this.__leapMethod) && !guard.preview && forbiddenFunction(this.__leapUrl, this.__leapMethod, args[0]);      // patch-team-functions
      if (fnBlocked || (api && (guard.preview || guard.viewOnly) && !READ.includes(this.__leapMethod))) {
        refuse(fnBlocked ? "function" : undefined);
        const self = this;
        setTimeout(() => { try { self.abort(); } catch { /* already done */ } }, 0);
        return undefined;
      }
      return send.apply(this, args);
    };
  }
}
export function setAccessGuard({ preview, viewOnly, apiBase, user }) {
  if (apiBase) guard.apiBase = apiBase;
  if (user !== undefined) guard.user = user;      // patch-team-functions
  if (preview !== undefined) guard.preview = Boolean(preview);
  if (viewOnly !== undefined) guard.viewOnly = Boolean(viewOnly);
  if (guard.preview || guard.viewOnly || (guard.user && !isOwnerLike(guard.user) && guard.user.access && guard.user.access.functions)) install();
}
