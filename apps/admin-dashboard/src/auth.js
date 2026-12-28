// Points at services/api. Override at build time with
// VITE_API_BASE_URL=https://your-deployed-api npm run build
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";

const TOKEN_STORAGE_KEY = "leap_admin_token";

export function saveToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}
export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function login(email, password) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Login failed");
  return data; // { token, user }
}

export async function getCurrentUser(token) {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Session expired or invalid");
  return response.json();
}

/** Thrown when a request fails specifically because the token is missing/expired/invalid — lets callers distinguish "log in again" from other errors. */
export class SessionExpiredError extends Error {}

async function authedGet(path, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401) {
    throw new SessionExpiredError("Your session has expired. Please log in again.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

async function authedMutate(method, path, token, body) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (response.status === 401) {
    throw new SessionExpiredError("Your session has expired. Please log in again.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Admins see every order (server-side scoping — see services/api/src/modules/order/routes.js).
// patch-admin-launch-ready: read every 5 seconds by the Orders page and the Overview: one shared copy, and the API answers 204 when nothing changed
let ordersCache = null;      // { token, version, data }
export async function fetchOrders(token) {
  const have = ordersCache && ordersCache.token === token ? ordersCache : null;
  const response = await fetch(`${API_BASE_URL}/order${have ? `?v=${encodeURIComponent(have.version)}` : ""}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204 && have) return have.data;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  const version = response.headers.get("X-Orders-Version");
  ordersCache = version ? { token, version, data } : null;
  return data;
}

export function fetchOrderById(token, orderId) {
  return authedGet(`/order/${orderId}`, token);
}

export function fetchSuppliers(token) {
  return authedGet("/supplier", token);
}

// Real supplier detail view (new) -- closes a real gap: there was no
// way to view a single specific supplier's real profile + real
// product listings at all before this.
export function fetchSupplierById(token, supplierId) {
  return authedGet(`/supplier/${supplierId}`, token);
}

// patch-products-go-live: the list holds at most 100 (spot checks first, then the oldest); list.total = how many wait in all
// patch-moderation-filters: opts { f (the filters), sort, offset, limit } page through the whole waiting list; data.total is how many match
const modQuery = (q, opts = {}) => {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (opts.f && Object.keys(opts.f).length) p.set("f", JSON.stringify(opts.f));
  if (opts.sort && opts.sort !== "old") p.set("sort", opts.sort);
  if (opts.offset) p.set("offset", String(opts.offset));
  if (opts.limit) p.set("limit", String(opts.limit));
  const s = p.toString();
  return s ? `?${s}` : "";
};
export async function fetchModerationQueue(token, q, opts = {}) {      // patch-moderation-search: q searches every waiting product
  const response = await fetch(`${API_BASE_URL}/catalog/moderation-queue${modQuery(q, opts)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  const total = Number(response.headers.get("X-Total-Count"));
  if (Array.isArray(data)) data.total = Number.isFinite(total) && (total > 0 || response.headers.get("X-Total-Count") != null) ? total : data.length;      // patch-moderation-filters: 0 is a real count
  return data;
}

// patch-moderation-filters: the counts beside every filter of Moderation, for the same search and filters
export async function fetchModerationFacets(token, q, f) {
  const response = await fetch(`${API_BASE_URL}/catalog/moderation-queue/facets${modQuery(q, { f })}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function moderateProduct(token, productId, action, translation = {}) {
  const response = await fetch(`${API_BASE_URL}/catalog/products/${productId}/moderate`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, nameEn: translation.nameEn, descriptionEn: translation.descriptionEn, nameAr: translation.nameAr, descriptionAr: translation.descriptionAr, attributes: translation.attributes, rejectionReasons: translation.rejectionReasons, rejectionNote: translation.rejectionNote }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real bulk approve/reject (new) -- see catalog/routes.js's real
// bulk-moderate endpoint for why bulk approve still requires a real
// reviewed translation per item, and why this is best-effort
// (per-item results) rather than all-or-nothing.
export async function bulkModerateProducts(token, items) {
  const response = await fetch(`${API_BASE_URL}/catalog/products/bulk-moderate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ items }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export function fetchTickets(token) {
  return authedGet("/support/tickets", token);
}

// Refused orders (a supplier refused a new order) and orders nobody answered in 24 hours.
export function fetchSupplierResponses(token, filter = "open") {
  return authedGet(`/supplier-responses?filter=${encodeURIComponent(filter)}`, token);
}
export function fetchResponseAlternatives(token, subOrderId) {
  return authedGet(`/supplier-responses/${subOrderId}/alternatives`, token);
}
export function reassignSupplierResponse(token, subOrderId, items) {
  return authedMutate("POST", `/supplier-responses/${subOrderId}/reassign`, token, { items });
}
export function markResponseHandled(token, subOrderId, note) {
  return authedMutate("POST", `/supplier-responses/${subOrderId}/handled`, token, { note });
}
// patch-refusal-requests: Leap's decision on a refusal; the staff list; the open refusals of one order; Financial > Refunds
export function decideRefusal(token, subOrderId, body) { return authedMutate("POST", `/supplier-responses/${subOrderId}/decide`, token, body); }
export function fetchRefusalStaff(token) { return authedGet("/supplier-responses/staff", token); }
export function fetchOrderRefusals(token, orderId) { return authedGet(`/supplier-responses/order/${encodeURIComponent(orderId)}`, token); }
export function fetchRefunds(token) { return authedGet("/refunds", token); }
export function refundsAction(token, action, body) { return authedMutate("POST", `/refunds/${action}`, token, body); }
export function saveRefundSettings(token, body) { return authedMutate("PUT", "/refunds/settings", token, body); }
export async function downloadRefundsFile(token, keys) {
  const response = await fetch(`${API_BASE_URL}/refunds/export.xlsx?keys=${encodeURIComponent((keys || []).join(","))}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) { let msg = `Download failed (${response.status})`; try { msg = (await response.json()).error || msg; } catch { /* not JSON */ } throw new Error(msg); }
  const blob = await response.blob();
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") || "");
  return { blob, filename: name ? name[1] : "leap-refunds.xlsx", rows: Number(response.headers.get("X-Refund-Rows") || 0), skipped: Number(response.headers.get("X-Refund-Skipped") || 0) };
}
// An order a supplier did not answer in 24 hours: the shop's rules, the order's history, the other suppliers that can take it, send again, move.
export function fetchNoAnswerRules(token) { return authedGet("/supplier-responses/no-answer-rules", token); }
export function saveNoAnswerRules(token, rules) { return authedMutate("PUT", "/supplier-responses/no-answer-rules", token, rules); }
// The orders waiting for their supplier's first answer right now (Orders > Rules > step 1 preview).
export function fetchWaitingOrders(token) { return authedGet("/supplier-responses/waiting-orders", token); }
export function fetchResponseHistory(token, subOrderId) { return authedGet(`/supplier-responses/${subOrderId}/history`, token); }
export function fetchResponseCandidates(token, subOrderId) { return authedGet(`/supplier-responses/${subOrderId}/candidates`, token); }
// patch-part-offers: offer a part to a supplier who doesn't list it (same country only)
export function fetchOfferSuppliers(token, subOrderId) { return authedGet(`/supplier-responses/${subOrderId}/offer-suppliers`, token); }
export function createPartOffer(token, subOrderId, supplierId) { return authedMutate("POST", `/supplier-responses/${subOrderId}/offers`, token, { supplierId }); }
export function withdrawPartOffer(token, offerId) { return authedMutate("POST", `/supplier-responses/offers/${offerId}/withdraw`, token, {}); }
export function decidePartOfferPrice(token, offerId, accept) { return authedMutate("POST", `/supplier-responses/offers/${offerId}/price-check`, token, { accept }); }
export function resendSupplierResponse(token, subOrderId) { return authedMutate("POST", `/supplier-responses/${subOrderId}/resend`, token, {}); }
export function moveSupplierResponse(token, subOrderId, items) { return authedMutate("POST", `/supplier-responses/${subOrderId}/move`, token, { items }); }
export function markResponseRefunded(token, subOrderId, reference) { return authedMutate("POST", `/supplier-responses/${subOrderId}/refunded`, token, { reference }); }
// Cancellations (migration 145): every cancelled part with who / when / why and its refund; Leap cancelling an order or some of its parts.
export function fetchCancellations(token) { return authedGet("/order-cancellations", token); }
export function markCancellationRefunded(token, subOrderId, reference) { return authedMutate("POST", `/order-cancellations/${subOrderId}/refunded`, token, { reference }); }
export function retryCancellationRefund(token, subOrderId) { return authedMutate("POST", `/order-cancellations/${subOrderId}/retry`, token, {}); }
export function adminCancelOrder(token, orderId, { subOrderIds, reason, note }) { return authedMutate("POST", `/order/${encodeURIComponent(orderId)}/admin-cancel`, token, { subOrderIds, reason, note }); }

export function fetchTicketById(token, ticketId) {
  return authedGet(`/support/tickets/${ticketId}`, token);
}

export async function replyToTicket(token, ticketId, message) {
  const response = await fetch(`${API_BASE_URL}/support/tickets/${ticketId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updateTicketStatus(token, ticketId, status) {
  const response = await fetch(`${API_BASE_URL}/support/tickets/${ticketId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export function fetchReturnCases(token) {
  return authedGet("/returns", token);
}

export function fetchOverview(token) {
  return authedGet("/overview", token);
}

export function fetchReturnCaseById(token, caseId) {
  return authedGet(`/returns/${caseId}`, token);
}

export function replyToReturnCaseBuyer(token, caseId, message) {
  return authedMutate("POST", `/returns/${caseId}/buyer-messages`, token, { message });
}

// patch-returns-conversations (migration 149): the conversation with the hub that found the problem
export function replyToReturnCaseHub(token, caseId, message) {
  return authedMutate("POST", `/returns/${caseId}/hub-messages`, token, { message });
}

export function replyToReturnCaseSupplier(token, caseId, message) {
  return authedMutate("POST", `/returns/${caseId}/supplier-messages`, token, { message });
}

// patch-returns-flow (migration 146): approve with the refund and where the part goes; the part received (back to stock); the refund by hand / again
export function approveReturnCase(token, caseId, { amount, sendBack, hubId, refundWhen, note, costBearer, overruleReason }) {
  return authedMutate("POST", `/returns/${caseId}/approve`, token, { amount, sendBack, hubId, refundWhen, note, costBearer, overruleReason });
}
// patch-returns-supplier-followup (migration 150): after a refusal, ask the supplier to look again
export function askSupplierAgain(token, caseId, note) {
  return authedMutate("POST", `/returns/${caseId}/ask-supplier-again`, token, { note });
}
export function markReturnReceived(token, caseId, condition) {
  return authedMutate("POST", `/returns/${caseId}/received`, token, { condition });
}
export function markReturnRefunded(token, caseId, reference) {
  return authedMutate("POST", `/returns/${caseId}/refunded`, token, { reference });
}
export function retryReturnRefund(token, caseId) {
  return authedMutate("POST", `/returns/${caseId}/retry-refund`, token, {});
}

export function createTicketForOrder(token, orderId) {
  return authedMutate("POST", `/support/tickets/for-order/${orderId}`, token, {});
}

export function updateReturnCaseStatus(token, caseId, status) {
  return authedMutate("PATCH", `/returns/${caseId}`, token, { status });
}

// patch-admin-forgot-password: asks for a reset email (the same answer whether or not the email has an account)
export async function requestPasswordReset(email) {
  const response = await fetch(`${API_BASE_URL}/auth/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
  if (!response.ok && response.status !== 429) throw new Error("Request failed");
}

export async function verifySupplier(token, supplierId, status, message) {      // patch-supplier-signup: status 'more_info', and a message to the supplier
  const response = await fetch(`${API_BASE_URL}/supplier/${supplierId}/verify`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(message ? { status, message } : { status }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updateSupplierCountry(token, supplierId, country, countryAr) {
  const response = await fetch(`${API_BASE_URL}/supplier/${supplierId}/country`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ country, countryAr }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

async function deliveryRulesGet(path, token) {
  const response = await fetch(`${API_BASE_URL}/delivery-rules${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
async function deliveryRulesMutate(method, path, token, body) {
  const response = await fetch(`${API_BASE_URL}/delivery-rules${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export const fetchCountriesList = (token) => deliveryRulesGet("/countries", token);
export const fetchDeliverySettings = (token) => deliveryRulesGet("/settings", token);
export const saveDeliverySettings = (token, settings) => deliveryRulesMutate("PUT", "/settings", token, settings);
export const previewDelivery = (token, input) => deliveryRulesMutate("POST", "/preview", token, input);
export const fetchWarehouseCountries = (token) => deliveryRulesGet("/warehouse-countries", token);
export const fetchCountryGroups = (token) => deliveryRulesGet("/country-groups", token);
export const createCountryGroup = (token, name, nameAr) => deliveryRulesMutate("POST", "/country-groups", token, { name, nameAr });
export const deleteCountryGroup = (token, id) => deliveryRulesMutate("DELETE", `/country-groups/${id}`, token);
export const addCountryGroupMember = (token, groupId, isoCode) => deliveryRulesMutate("POST", `/country-groups/${groupId}/members`, token, { isoCode });
export const removeCountryGroupMember = (token, groupId, isoCode) => deliveryRulesMutate("DELETE", `/country-groups/${groupId}/members/${isoCode}`, token);

export const fetchDeliveryRules = (token) => deliveryRulesGet("", token);
export const createDeliveryRule = (token, rule) => deliveryRulesMutate("POST", "", token, rule);
export const updateDeliveryRule = (token, id, rule) => deliveryRulesMutate("PATCH", `/${id}`, token, rule);
export const deleteDeliveryRule = (token, id) => deliveryRulesMutate("DELETE", `/${id}`, token);
// patch-fast-delivery: Faster delivery for heavy parts
export const fetchFastDeliverySettings = (token) => deliveryRulesGet("/fast-settings", token);
export const saveFastDeliverySettings = (token, s) => deliveryRulesMutate("PUT", "/fast-settings", token, s);
export const reorderDeliveryRules = (token, orderedIds) => deliveryRulesMutate("POST", "/reorder", token, { orderedIds });

// ---------------- Fitment cascade management (Brand -> Model -> Generation -> Engine/Transmission) ----------------
// GETs are public (no auth needed to browse), but every write below is admin-only.

export async function fetchBrands() {
  const response = await fetch(`${API_BASE_URL}/fitment/brands`);
  if (!response.ok) throw new Error(`Failed to load brands (${response.status})`);
  return response.json();
}
export async function fetchModelsForBrand(brandId) {
  const response = await fetch(`${API_BASE_URL}/fitment/brands/${brandId}/models`);
  if (!response.ok) throw new Error(`Failed to load models (${response.status})`);
  return response.json();
}
export async function fetchGenerationsForModel(modelId) {
  const response = await fetch(`${API_BASE_URL}/fitment/models/${modelId}/generations`);
  if (!response.ok) throw new Error(`Failed to load generations (${response.status})`);
  return response.json();
}
export async function fetchEnginesForGeneration(generationId) {
  const response = await fetch(`${API_BASE_URL}/fitment/generations/${generationId}/engines`);
  if (!response.ok) throw new Error(`Failed to load engines (${response.status})`);
  return response.json();
}
export async function fetchTransmissionsForGeneration(generationId) {
  const response = await fetch(`${API_BASE_URL}/fitment/generations/${generationId}/transmissions`);
  if (!response.ok) throw new Error(`Failed to load transmissions (${response.status})`);
  return response.json();
}

async function fitmentMutate(method, path, token, body) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.debugMessage || data.error || `Request failed (${response.status})`);
  return data;
}

export const createBrand = (token, name, nameAr, photoUrl, nameZh) => fitmentMutate("POST", "/fitment/brands", token, { name, nameAr, nameZh, photoUrl });
export const deleteBrand = (token, id) => fitmentMutate("DELETE", `/fitment/brands/${id}`, token);
export const fetchVinWmiCodes = (token) => authedGet("/fitment/vin-wmi-codes", token);
export const saveVinWmiCode = (token, wmiPrefix, make, country) => fitmentMutate("POST", "/fitment/vin-wmi-codes", token, { wmiPrefix, make, country });
export const deleteVinWmiCode = (token, wmiPrefix) => fitmentMutate("DELETE", `/fitment/vin-wmi-codes/${wmiPrefix}`, token);
export const fetchVinModelPatterns = (token) => authedGet("/fitment/vin-model-patterns", token);
export const saveVinModelPattern = (token, prefix, brand, model, type, yearMin, yearMax) =>
  fitmentMutate("POST", "/fitment/vin-model-patterns", token, { prefix, brand, model, type, yearMin, yearMax });
export const deleteVinModelPattern = (token, prefix) => fitmentMutate("DELETE", `/fitment/vin-model-patterns/${prefix}`, token);
export const bulkUploadVinModelPatterns = (token, rows) => fitmentMutate("POST", "/fitment/vin-model-patterns/bulk-upload", token, { rows });
export const resolveVinModelPatternConflict = (token, wmi, chosenBrand, prefix, model, year, type) =>
  fitmentMutate("POST", "/fitment/vin-model-patterns/resolve-conflict", token, { wmi, chosenBrand, prefix, model, year, type });
// A model takes its English, Arabic and Chinese names (no photo).
export const createModel = (token, brandId, name, nameAr, nameZh) => fitmentMutate("POST", `/fitment/brands/${brandId}/models`, token, { name, nameAr, nameZh });
export const deleteModel = (token, id) => fitmentMutate("DELETE", `/fitment/models/${id}`, token);
export const updateModelPhoto = (token, id, photoUrl) => fitmentMutate("PATCH", `/fitment/models/${id}/photo`, token, { photoUrl });

// Real, new -- edit the name fields of any of the 7 levels, at any
// time. Photo/id/sortOrder are unaffected by these -- each stays on
// its own separate endpoint.
export const updateCategory = (token, id, nameEn, nameAr) => fitmentMutate("PATCH", `/catalog/categories/${id}`, token, { nameEn, nameAr });
// `shipping` ({ weightKg, lengthCm, widthCm, heightCm }) is optional: left out, only the names change; sent, all four are validated and saved together. A rename also
// renames the part on the products that have it (they refer to it by name).
export const updatePart = (token, id, nameEn, nameAr, shipping) => fitmentMutate("PATCH", `/catalog/parts/${id}`, token, { nameEn, nameAr, ...(shipping || {}) });
export const updateBrand = (token, id, name, nameAr, nameZh) => fitmentMutate("PATCH", `/fitment/brands/${id}`, token, { name, nameAr, ...(nameZh ? { nameZh } : {}) });
export const updateModel = (token, id, name, nameAr, nameZh) => fitmentMutate("PATCH", `/fitment/models/${id}`, token, { name, nameAr, ...(nameZh ? { nameZh } : {}) });
export const updateGeneration = (token, id, name, yearStart, yearEnd) => fitmentMutate("PATCH", `/fitment/generations/${id}`, token, { name, yearStart, yearEnd });
export const updateEngine = (token, id, name) => fitmentMutate("PATCH", `/fitment/engines/${id}`, token, { name });
export const updateTransmission = (token, id, name) => fitmentMutate("PATCH", `/fitment/transmissions/${id}`, token, { name });
// Add a vehicle YEAR to a model: only the year (English digits, e.g. 2021) and its photo, both required (the server refuses anything else). The year is
// stored as a one-year entry named by it. Older entries with a range of years are still edited with updateGeneration.
export const createYear = (token, modelId, year, photoUrl) =>
  fitmentMutate("POST", `/fitment/models/${modelId}/generations`, token, { year, photoUrl });
// Add or replace the photo of an existing year (also how years created before the year photo existed get one).
export const updateGenerationPhoto = (token, id, photoUrl) => fitmentMutate("PATCH", `/fitment/generations/${id}/photo`, token, { photoUrl });
export const deleteGeneration = (token, id) => fitmentMutate("DELETE", `/fitment/generations/${id}`, token);
// The level under a Year: versions (name, engine, seats, photo), written in English, Arabic and Chinese.
export async function fetchVersionsForGeneration(generationId) {
  const response = await fetch(`${API_BASE_URL}/fitment/generations/${generationId}/versions`);
  if (!response.ok) throw new Error(`Failed to load versions (${response.status})`);
  return response.json();
}
// `fields`: { name, nameAr, nameZh, engine, engineAr, engineZh, seats } (and photoUrl when adding)
export const createVersion = (token, generationId, fields) => fitmentMutate("POST", `/fitment/generations/${generationId}/versions`, token, fields);
export const updateVersion = (token, id, fields) => fitmentMutate("PATCH", `/fitment/versions/${id}`, token, fields);
export const updateVersionPhoto = (token, id, photoUrl) => fitmentMutate("PATCH", `/fitment/versions/${id}/photo`, token, { photoUrl });
export const deleteVersion = (token, id) => fitmentMutate("DELETE", `/fitment/versions/${id}`, token);
// The Excel import of vehicle data (see the server's modules/vehicleImport). The preview writes nothing; the import sends the file again and saves everything or nothing.
// A refusal that comes with a full explanation (the file has problems) carries it in `error.payload`.
async function sendVehicleImport(path, token, file, mode, replacePictures = false) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("mode", mode);
  formData.append("replacePictures", replacePictures ? "1" : "0");        // "use the pictures in this file for vehicles that already exist"
  const response = await fetch(`${API_BASE_URL}/fitment/import/${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: formData });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) { const error = new Error(data.error || `Request failed (${response.status})`); error.payload = data; throw error; }
  return data;
}
export const previewVehicleImport = (token, file, mode = "skip", replacePictures = false) => sendVehicleImport("preview", token, file, mode, replacePictures);
export const commitVehicleImport = (token, file, mode = "skip", replacePictures = false) => sendVehicleImport("commit", token, file, mode, replacePictures);
// The pictures nothing uses (left behind by earlier imports): look, then remove (the server asks for the explicit confirm).
async function unusedPicturesCall(method, path, token) {
  const response = await fetch(`${API_BASE_URL}/fitment/import/${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(method === "POST" ? { "Content-Type": "application/json" } : {}) }, body: method === "POST" ? JSON.stringify({ confirm: true }) : undefined });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const fetchUnusedPictures = (token) => unusedPicturesCall("GET", "unused-pictures", token);
export const removeUnusedPictures = (token) => unusedPicturesCall("POST", "unused-pictures/remove", token);
export async function downloadVehicleImportTemplate(token) {
  const response = await fetch(`${API_BASE_URL}/fitment/import/template`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Could not download the template (${response.status})`);
  return response.blob();
}
/** The vehicle data as an Excel file: one brand (brandId) or all brands (null). Returns { blob, fileName }. */
export async function downloadVehicleExport(token, brandId) {
  const query = brandId ? `?brandId=${encodeURIComponent(brandId)}` : "";
  const response = await fetch(`${API_BASE_URL}/fitment/export${query}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) {
    let message = `Could not download the vehicle data (${response.status})`;
    try { const data = await response.json(); if (data.error) message = data.error; } catch { /* not JSON */ }
    throw new Error(message);
  }
  const match = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") || "");
  return { blob: await response.blob(), fileName: match ? match[1] : "Leap_Vehicles.xlsx" };
}

export const createEngine = (token, generationId, name) => fitmentMutate("POST", `/fitment/generations/${generationId}/engines`, token, { name });
export const deleteEngine = (token, id) => fitmentMutate("DELETE", `/fitment/engines/${id}`, token);
export const createTransmission = (token, generationId, name) => fitmentMutate("POST", `/fitment/generations/${generationId}/transmissions`, token, { name });
export const deleteTransmission = (token, id) => fitmentMutate("DELETE", `/fitment/transmissions/${id}`, token);

// ---------------- Inspection hubs (new — Supplier -> Hub -> Buyer) ----------------

export async function fetchHubLocations() {
  const response = await fetch(`${API_BASE_URL}/hub/locations`);
  if (!response.ok) throw new Error(`Failed to load hubs (${response.status})`);
  return response.json();
}

export const createHubLocation = (token, name, region, address) => fitmentMutate("POST", "/hub/locations", token, { name, region, address });
export const deleteHubLocation = (token, id) => fitmentMutate("DELETE", `/hub/locations/${id}`, token);
export const assignHubToSubOrder = (token, subOrderId, hubId) => fitmentMutate("PATCH", `/hub/assign/${subOrderId}`, token, { hubId });
export const assignDirectToSubOrder = (token, subOrderId) => fitmentMutate("PATCH", `/hub/assign/${subOrderId}`, token, { direct: true });      // patch-route-choice

// ---------------- Pricing engine (new — real Leap/Bank/Shipping/etc. fee equation) ----------------

export async function fetchFeeComponents(token) {
  const response = await fetch(`${API_BASE_URL}/pricing/fee-components`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load fee components (${response.status})`);
  return response.json();
}

export const createFeeComponent = (token, name, type, value, sortOrder) => fitmentMutate("POST", "/pricing/fee-components", token, { name, type, value, sortOrder });
export const updateFeeComponent = (token, id, updates) => fitmentMutate("PATCH", `/pricing/fee-components/${id}`, token, updates);
export const deleteFeeComponent = (token, id) => fitmentMutate("DELETE", `/pricing/fee-components/${id}`, token);
export const moveFeeComponent = (token, id, direction) => fitmentMutate("POST", `/pricing/fee-components/${id}/move`, token, { direction });

// Confirmed with the person through several rounds of design (formula
// structure, wildcard rules, overlap semantics) -- the admin-
// controlled bulk discount-rules engine.
export async function fetchDiscountRules(token) {
  const response = await fetch(`${API_BASE_URL}/catalog/discount-rules`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load discount rules (${response.status})`);
  return response.json();
}
export const createDiscountRule = (token, rule) => fitmentMutate("POST", "/catalog/admin/discount-rules", token, rule);
// Pricing > Discount rules > Rules: how a discount price is held in the basket and at checkout (migration 143).
export function fetchDiscountHoldRules(token) { return authedGet("/admin/discount-hold/rules", token); }
export function saveDiscountHoldRules(token, rules) { return authedMutate("PUT", "/admin/discount-hold/rules", token, rules); }
export function fetchDiscountHoldEvents(token, limit = 30) { return authedGet(`/admin/discount-hold/events?limit=${limit}`, token); }
export const updateDiscountRule = (token, id, rule) => fitmentMutate("PATCH", `/catalog/admin/discount-rules/${id}`, token, rule);
export const deleteDiscountRule = (token, id) => fitmentMutate("DELETE", `/catalog/admin/discount-rules/${id}`, token);
export async function fetchLoyaltyTiers(token) {
  const response = await fetch(`${API_BASE_URL}/pricing/loyalty-tiers`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load loyalty tiers (${response.status})`);
  return response.json();
}
export const createLoyaltyTier = (token, tier) => fitmentMutate("POST", "/pricing/loyalty-tiers", token, tier);
export const updateLoyaltyTier = (token, id, tier) => fitmentMutate("PATCH", `/pricing/loyalty-tiers/${id}`, token, tier);
export const deleteLoyaltyTier = (token, id) => fitmentMutate("DELETE", `/pricing/loyalty-tiers/${id}`, token);

export async function fetchFxRate(token) {
  const response = await fetch(`${API_BASE_URL}/pricing/fx-rate`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load FX rate (${response.status})`);
  return response.json();
}

export const updateFxRate = (token, pair, rate) => fitmentMutate("PATCH", "/pricing/fx-rate", token, { pair, rate });

// Real automatic/manual FX rate mode toggle (migration 028).
export async function fetchFxRateMode(token) {
  const response = await fetch(`${API_BASE_URL}/pricing/fx-rate-mode`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load FX rate mode (${response.status})`);
  return response.json();
}

export const updateFxRateMode = (token, mode) => fitmentMutate("PATCH", "/pricing/fx-rate-mode", token, { mode });

// patch-preview-restyle: + supplierCurrency (the supplier's price in its own money: CNY, SAR or TRY)
export async function previewPricing(token, { supplierCostCny, weightKg, lengthCm, widthCm, heightCm, destinationIsoCode, warehouseCountry, supplierCurrency }) {
  const response = await fetch(`${API_BASE_URL}/pricing/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ supplierCostCny, weightKg, lengthCm, widthCm, heightCm, destinationIsoCode, warehouseCountry, supplierCurrency }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Flagged shipments (new — the real answer to "where do I find a flagged issue") ----------------

// patch-flags-simple: one decision on a flag, and the flag rules
export async function decideFlag(token, shipmentId, decision) {
  const response = await fetch(`${API_BASE_URL}/fault-cases/decide/${shipmentId}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(decision || {}) });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Could not save the decision (${response.status})`);
  return data;
}
export async function fetchFlagRules(token) {
  const response = await fetch(`${API_BASE_URL}/fault-cases/rules`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Could not load the flag rules (${response.status})`);
  return data;
}
export async function saveFlagRules(token, rules) {
  const response = await fetch(`${API_BASE_URL}/fault-cases/rules`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(rules || {}) });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Could not save the flag rules (${response.status})`);
  return data;
}

export async function fetchFlaggedShipments(token) {
  const response = await fetch(`${API_BASE_URL}/hub/flagged`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load flagged shipments (${response.status})`);
  return response.json();
}

// ---------------- Product categories & parts (new — real reference lists a supplier picks from) ----------------

export async function fetchCategories() {
  const response = await fetch(`${API_BASE_URL}/catalog/categories`);
  if (!response.ok) throw new Error(`Failed to load categories (${response.status})`);
  return response.json();
}

export async function fetchAdminProducts(token, { search, page, supplierId, brand, year, weightMin, weightMax, volumeMin, volumeMax, sortBy, sortDir, groupBy, status } = {}) {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (page) params.set("page", page);
  if (supplierId) params.set("supplierId", supplierId);
  if (brand) params.set("brand", brand);
  if (year) params.set("year", year);
  if (weightMin !== undefined && weightMin !== "") params.set("weightMin", weightMin);
  if (weightMax !== undefined && weightMax !== "") params.set("weightMax", weightMax);
  if (volumeMin !== undefined && volumeMin !== "") params.set("volumeMin", volumeMin);
  if (volumeMax !== undefined && volumeMax !== "") params.set("volumeMax", volumeMax);
  if (sortBy) params.set("sortBy", sortBy);
  if (sortDir) params.set("sortDir", sortDir);
  if (groupBy) params.set("groupBy", groupBy);
  if (status) params.set("status", status);          // "hidden": the products that were hidden (Reject), which are in no other list
  const response = await fetch(`${API_BASE_URL}/catalog/admin/products?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function fetchAdminProductDetail(token, id) {
  const response = await fetch(`${API_BASE_URL}/catalog/admin/products/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updateAdminProduct(token, id, patch) {
  const response = await fetch(`${API_BASE_URL}/catalog/admin/products/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(patch),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Confirmed with the person: the admin-configurable product-
// submission requirements (photo count, whether photos/video are
// mandatory, max video duration) -- GET is public (no token needed,
// matching the backend's own real design), PATCH is admin-only.
// Admin > All products > Delete (see the server's catalog/productDelete.js): the check changes nothing; the deletion needs confirm: true for one product and the typed sentence for several.
async function productDeleteCall(path, token, body) {
  const response = await fetch(`${API_BASE_URL}/catalog/admin/products/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const checkProductDelete = (token, ids) => productDeleteCall("delete-check", token, { ids });
export const deleteProducts = (token, ids, confirm) => productDeleteCall("delete", token, { ids, confirm });
// Hidden products go back to the moderation queue (not straight to live).
export const sendProductsToReview = (token, ids) => productDeleteCall("send-to-review", token, { ids });
// Categories: what still uses a category, and removing it together with its products (see the server's catalog/categoryRemove.js).
async function categoryCall(method, id, path, token, body) {
  const response = await fetch(`${API_BASE_URL}/catalog/admin/categories/${encodeURIComponent(id)}/${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const fetchCategoryInUse = (token, id) => categoryCall("GET", id, "in-use", token);
export const removeCategoryWithProducts = (token, id, confirm) => categoryCall("POST", id, "remove", token, { confirm });
// The same for a sub-category (Categories > a category > its sub-categories).
async function partCall(method, id, path, token, body) {
  const response = await fetch(`${API_BASE_URL}/catalog/admin/parts/${encodeURIComponent(id)}/${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const fetchPartInUse = (token, id) => partCall("GET", id, "in-use", token);
export const removePartWithProducts = (token, id, confirm) => partCall("POST", id, "remove", token, { confirm });
export async function fetchProductRequirements() {
  const response = await fetch(`${API_BASE_URL}/catalog/product-requirements`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function fetchAttributeDefinitions() {
  const response = await fetch(`${API_BASE_URL}/catalog/attribute-definitions`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updateProductRequirements(token, patch) {
  const response = await fetch(`${API_BASE_URL}/catalog/admin/product-requirements`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(patch),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function createCategory(token, id, nameEn, nameAr, photoUrl, sortOrder) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ id, nameEn, nameAr, photoUrl, sortOrder }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real image upload (new) -- reuses the same shared, general-purpose
// POST /uploads/product-image endpoint suppliers/hub staff/buyers
// already use (now also admin, migration 046's own comment on the
// backend side), since the actual work (validate, save, return a URL)
// is identical regardless of what the photo is evidence of.
export async function uploadImage(token, file) {
  const formData = new FormData();
  formData.append("image", file);
  const response = await fetch(`${API_BASE_URL}/uploads/product-image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Upload failed (${response.status})`);
  return data; // { url, width, height, storage }
}

// Photos of VEHICLES (brand, year, version) and of CATEGORIES go through this door: the shortest side must be at least 400 px (bigger is fine). Every other photo
// (products, parts, payment methods...) keeps using uploadImage above, with its 800 px minimum.
export async function uploadCatalogImage(token, file) {
  const formData = new FormData();
  formData.append("image", file);
  const response = await fetch(`${API_BASE_URL}/fitment/catalog-image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Upload failed (${response.status})`);
  return data; // { url, width, height, storage }
}

export async function deleteCategory(token, id) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) { const error = new Error(data.error || `Request failed (${response.status})`); error.payload = data; throw error; }          // payload.inUse = products still use it
  return data;
}

export async function fetchPartsForCategory(categoryId) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories/${categoryId}/parts`);
  if (!response.ok) throw new Error(`Failed to load parts (${response.status})`);
  return response.json();
}

// `shipping` = { weightKg, lengthCm, widthCm, heightCm }: required, the shipping cost of every product with this part uses it (backend migration 104).
export async function createPart(token, categoryId, nameEn, nameAr, sortOrder, photoUrl, shipping) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories/${categoryId}/parts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ nameEn, nameAr, sortOrder, photoUrl, ...(shipping || {}) }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real, new -- lets an admin replace a category's photo at any time,
// not just at creation.
export async function updateCategoryPhoto(token, id, photoUrl) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories/${id}/photo`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ photoUrl }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real, new -- same real capability as updateCategoryPhoto, for a part.
export async function updatePartPhoto(token, id, photoUrl) {
  const response = await fetch(`${API_BASE_URL}/catalog/parts/${id}/photo`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ photoUrl }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real, new -- 7 reorder endpoints (categories, parts, and all 5
// vehicle data levels), plus brand photo editing. Same established
// fitmentMutate one-liner pattern already used for the proven
// fee-component move endpoint above.
export const moveCategory = (token, id, direction) => fitmentMutate("POST", `/catalog/categories/${id}/move`, token, { direction });
export const movePart = (token, id, direction) => fitmentMutate("POST", `/catalog/parts/${id}/move`, token, { direction });
export const moveBrand = (token, id, direction) => fitmentMutate("POST", `/fitment/brands/${id}/move`, token, { direction });
export const moveModel = (token, id, direction) => fitmentMutate("POST", `/fitment/models/${id}/move`, token, { direction });
export const moveGeneration = (token, id, direction) => fitmentMutate("POST", `/fitment/generations/${id}/move`, token, { direction });
export const moveEngine = (token, id, direction) => fitmentMutate("POST", `/fitment/engines/${id}/move`, token, { direction });
export const moveTransmission = (token, id, direction) => fitmentMutate("POST", `/fitment/transmissions/${id}/move`, token, { direction });
export const updateBrandPhoto = (token, id, photoUrl) => fitmentMutate("PATCH", `/fitment/brands/${id}/photo`, token, { photoUrl });

export async function deletePart(token, id) {
  const response = await fetch(`${API_BASE_URL}/catalog/parts/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) { const error = new Error(data.error || `Request failed (${response.status})`); error.payload = data; throw error; }          // payload.inUse = products still use it
  return data;
}

// ---------------- Real supplier <-> platform messaging (new) ----------------
// Bidirectional auto-translation (Chinese <-> English) -- see
// services/api/src/modules/supplier-messages/translate.js for the full
// honest state of the translation integration itself.

export async function fetchSupplierMessagesInbox(token) {
  const response = await fetch(`${API_BASE_URL}/supplier-messages/admin`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load inbox (${response.status})`);
  return response.json();
}

export async function fetchSupplierMessageThread(token, supplierId) {
  const response = await fetch(`${API_BASE_URL}/supplier-messages/admin/${supplierId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load messages (${response.status})`);
  return response.json();
}

export async function sendSupplierMessage(token, supplierId, text) {
  const response = await fetch(`${API_BASE_URL}/supplier-messages/admin/${supplierId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ text }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Real promo codes / promotions engine (new) ----------------
// Admin-created event/campaign codes, alongside real referral-generated
// codes -- same underlying system, see
// services/api/src/modules/promo-codes/routes.js.

export async function fetchPromoCodes(token) {
  const response = await fetch(`${API_BASE_URL}/promo-codes`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load promo codes (${response.status})`);
  return response.json();
}

export async function createPromoCode(token, payload) {
  const response = await fetch(`${API_BASE_URL}/promo-codes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updatePromoCode(token, code, updates) {
  const response = await fetch(`${API_BASE_URL}/promo-codes/${code}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(updates),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function deletePromoCode(token, code) {
  const response = await fetch(`${API_BASE_URL}/promo-codes/${code}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Real admin team & permissions (new, owner-only) ----------------
// See services/api/src/modules/admin-users/routes.js for the full real
// backend implementation.

export async function fetchAdminUsers(token) {
  const response = await fetch(`${API_BASE_URL}/admin-users`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load admin users (${response.status})`);
  return response.json();
}

export async function createAdminUser(token, payload) {
  const response = await fetch(`${API_BASE_URL}/admin-users`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updateAdminPermissions(token, id, allowedPages, access) {      // patch-team-access: + access (role, levels)
  const response = await fetch(`${API_BASE_URL}/admin-users/${id}/permissions`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(access ? { allowedPages, access } : { allowedPages }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function deleteAdminUser(token, id) {
  const response = await fetch(`${API_BASE_URL}/admin-users/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Real payouts + return window (new) ----------------
// See services/api/src/modules/payouts/routes.js and
// services/api/src/modules/platform-settings/routes.js for the full
// real backend design.

export async function fetchPayoutsOwed(token) {
  const response = await fetch(`${API_BASE_URL}/payouts/owed`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load payouts owed (${response.status})`);
  return response.json();
}

// Real supplier payout method (migration 034) -- shown alongside the
// amount owed so an admin can actually see (or confirm the real
// absence of) where the money is supposed to go.
export async function fetchSupplierPayoutMethod(token, supplierId) {
  const response = await fetch(`${API_BASE_URL}/supplier/${supplierId}/payout-method`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load payout method (${response.status})`);
  return response.json();
}

export async function fetchPayoutHistory(token) {
  const response = await fetch(`${API_BASE_URL}/payouts`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load payout history (${response.status})`);
  return response.json();
}

export async function recordPayout(token, supplierId, notes) {
  const response = await fetch(`${API_BASE_URL}/payouts`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ supplierId, notes }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function fetchReturnWindow(token) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/return-window`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load return window (${response.status})`);
  return response.json();
}

export async function updateReturnWindow(token, returnWindowDays) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/return-window`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ returnWindowDays }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function fetchReceiptFooter(token) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/receipt-footer`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load receipt footer (${response.status})`);
  return response.json();
}

export async function updateReceiptFooter(token, footerNoteEn, footerNoteAr) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/receipt-footer`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ footerNoteEn, footerNoteAr }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// The moving announcement line at the top of the website's HOME page. Reading is public (the website shows it to every visitor); saving needs an admin.
export async function fetchAnnouncements() {
  const response = await fetch(`${API_BASE_URL}/platform-settings/announcements`);
  if (!response.ok) throw new Error(`Failed to load the announcements (${response.status})`);
  return response.json();
}

export async function updateAnnouncements(token, announcements) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/announcements`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ announcements }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real "send test email" (new) -- lets an admin verify real SMTP
// configuration works without waiting for a real customer event
// (order, shipment, payout) to trigger a real transactional email
// first.
export async function sendTestEmail(token) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/test-email`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function updateCategoryCommission(token, categoryId, commissionPercent) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories/${categoryId}/commission`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ commissionPercent }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Real product reviews (new) ----------------
// See services/api/src/modules/reviews/routes.js for the full real
// backend design.

export async function fetchPendingReviews(token) {
  const response = await fetch(`${API_BASE_URL}/reviews/pending`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load pending reviews (${response.status})`);
  return response.json();
}

export async function moderateReview(token, reviewId, action) {
  const response = await fetch(`${API_BASE_URL}/reviews/${reviewId}/moderate`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real review flagging/reporting (migration 033).
export async function fetchFlaggedReviews(token) {
  const response = await fetch(`${API_BASE_URL}/reviews/flagged`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load flagged reviews (${response.status})`);
  return response.json();
}

export async function dismissReviewFlags(token, reviewId) {
  const response = await fetch(`${API_BASE_URL}/reviews/${reviewId}/dismiss-flags`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export async function fetchRequireVerifiedPurchase(token) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/require-verified-purchase-for-reviews`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load setting (${response.status})`);
  return response.json();
}

export async function updateRequireVerifiedPurchase(token, requireVerifiedPurchase) {
  const response = await fetch(`${API_BASE_URL}/platform-settings/require-verified-purchase-for-reviews`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ requireVerifiedPurchase }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Real audit log of admin actions (migration 036) -- owner-only.
export async function fetchAuditLog(token, { action, startDate, endDate } = {}) {
  const params = new URLSearchParams();
  if (action) params.set('action', action);
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const qs = params.toString();
  const response = await fetch(`${API_BASE_URL}/admin/audit-log${qs ? `?${qs}` : ''}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load audit log (${response.status})`);
  return response.json();
}

// Real supplier analytics -- an admin picks any one real supplier to
// view (confirmed scope: not a platform-wide aggregate).
export async function fetchSupplierAnalytics(token, supplierId) {
  const response = await fetch(`${API_BASE_URL}/supplier/${supplierId}/analytics`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Failed to load supplier analytics (${response.status})`);
  }
  return response.json();
}

// Real hub workload/capacity dashboard (migration 042).
export async function fetchHubWorkload(token) {
  const response = await fetch(`${API_BASE_URL}/hub/workload`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Failed to load hub workload (${response.status})`);
  }
  return response.json();
}

export async function updateHubCapacity(token, hubId, dailyCapacity) {
  const response = await fetch(`${API_BASE_URL}/hub/locations/${hubId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ dailyCapacity }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Failed to update capacity (${response.status})`);
  return data;
}

// Real hub performance metrics -- average time per stage transition.
export async function fetchHubPerformance(token) {
  const response = await fetch(`${API_BASE_URL}/hub/performance`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Failed to load hub performance (${response.status})`);
  }
  return response.json();
}

// ---------------- Real global search (new — closes a real gap: the TopBar's search box was 100% decorative before this) ----------------

export async function searchAdmin(token, query) {
  const response = await fetch(`${API_BASE_URL}/admin/search?q=${encodeURIComponent(query)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Search failed (${response.status})`);
  return response.json();
}

// Real, new -- payment methods, per-country activation. All reuse the
// same real fitmentMutate helper already used for categories/fitment.
export const fetchPaymentMethods = (token) => fitmentMutate("GET", "/payment-methods", token);
export const fetchAvailableCountries = (token) => fitmentMutate("GET", "/payment-methods/available-countries", token);
export const fetchAvailableProviders = (token) => fitmentMutate("GET", "/payment-methods/available-providers", token);
export const createPaymentMethod = (token, nameEn, nameAr, photoUrl, providerId) => fitmentMutate("POST", "/payment-methods", token, { nameEn, nameAr, photoUrl, providerId });
export const updatePaymentMethod = (token, id, nameEn, nameAr, providerId) => fitmentMutate("PATCH", `/payment-methods/${id}`, token, { nameEn, nameAr, providerId });
export const updatePaymentMethodPhoto = (token, id, photoUrl) => fitmentMutate("PATCH", `/payment-methods/${id}/photo`, token, { photoUrl });
export const movePaymentMethod = (token, id, direction) => fitmentMutate("POST", `/payment-methods/${id}/move`, token, { direction });
export const activatePaymentMethodCountry = (token, id, countryCode) => fitmentMutate("POST", `/payment-methods/${id}/countries/${countryCode}`, token);
export const deactivatePaymentMethodCountry = (token, id, countryCode) => fitmentMutate("DELETE", `/payment-methods/${id}/countries/${countryCode}`, token);
export const deletePaymentMethod = (token, id) => fitmentMutate("DELETE", `/payment-methods/${id}`, token);
export const setPaymentMethodActive = (token, id, isActive) => fitmentMutate("PATCH", `/payment-methods/${id}/active`, token, { isActive });
export const bulkSetPaymentMethodCountries = (token, id, action) => fitmentMutate("POST", `/payment-methods/${id}/countries-bulk`, token, { action });

// Real, new -- payment provider credentials (the real "set up page"
// system, separate from payment_methods' own display/catalog layer).
export const fetchPaymentProviders = (token) => fitmentMutate("GET", "/payment-providers", token);
export const savePaymentProviderCredentials = (token, providerId, values) => fitmentMutate("PUT", `/payment-providers/${providerId}`, token, values);
export const deletePaymentProviderCredentials = (token, providerId) => fitmentMutate("DELETE", `/payment-providers/${providerId}`, token);

// ---------------- Hub staff accounts (migration 089) ----------------
// Backs the "Hub staff" section on the Hubs page. See
// services/api/src/modules/hub-staff/routes.js for the rules.

async function hubStaffRequest(method, path, token, body) {
  const response = await fetch(`${API_BASE_URL}/hub-staff${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Hub staff request failed (${response.status})`);
  return data;
}

export const fetchHubStaff = (token) => hubStaffRequest("GET", "", token);
// Create / reset return { staff, temporaryPassword } -- the password is shown once.
export const createHubStaff = (token, { email, name, hubId }) => hubStaffRequest("POST", "", token, { email, name, hubId });
export const updateHubStaff = (token, id, changes) => hubStaffRequest("PATCH", `/${id}`, token, changes);
export const setHubStaffDisabled = (token, id, disabled) => hubStaffRequest("POST", `/${id}/${disabled ? "disable" : "enable"}`, token);
export const resetHubStaffPassword = (token, id) => hubStaffRequest("POST", `/${id}/reset-password`, token);

// Fault cases (migration 091): a REAL fault on a flagged shipment. See services/api/src/modules/faultCases.
async function faultCaseRequest(path, token, body) {
  const response = await fetch(`${API_BASE_URL}/fault-cases${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body || {}),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
export const openFaultCase = (token, { shipmentId, items, costBearer, notes, overruleReason }) => faultCaseRequest("", token, overruleReason ? { shipmentId, items, costBearer, notes, overruleReason } : { shipmentId, items, costBearer, notes });
export const confirmFaultRefund = (token, caseId, amount) => faultCaseRequest(`/${caseId}/confirm-refund`, token, { amount });
export const markFaultRefunded = (token, caseId, reference) => faultCaseRequest(`/${caseId}/mark-refunded`, token, { reference });
// Closes a stuck case by hand, with a written reason that is kept on the record (migration 098).
export const closeFaultCase = (token, caseId, note) => faultCaseRequest(`/${caseId}/close`, token, { note });
// When LEAP bears the cost of a fault (migration 097): releases what the supplier is owed for the ORIGINAL order, plus the local shipping charges the admin types.
export const releaseSupplierPayment = (token, caseId, { localShippingAmount, note }) => faultCaseRequest(`/${caseId}/release-supplier-payment`, token, { localShippingAmount, note });

// Resolving a flagged hub shipment (migration 090). Returns the updated shipment plus what happened
// to the linked return case: { returnCase: { id, status, updated } | null }.
export async function resolveFlaggedShipment(token, id, { resolution, resolutionNotes }) {
  const response = await fetch(`${API_BASE_URL}/hub/flagged/${id}/resolve`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ resolution, resolutionNotes }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Failed to resolve the flag (${response.status})`);
  return data;
}

// A supplier's return address (migration 092): where the inspection hub sends a faulty unit back to. null until entered.
// The supplier maintains their own; an admin can read and correct any supplier's.
// patch-supplier-verification (migration 152): what the supplier sent to be trusted, Leap's checklist and private notes
export function fetchSupplierVerification(token, supplierId) {
  return authedGet(`/supplier/${encodeURIComponent(supplierId)}/verification`, token);
}
export function setSupplierVerificationCheck(token, supplierId, item, checked) {
  return authedMutate("PUT", `/supplier/${encodeURIComponent(supplierId)}/verification/checks`, token, { item, checked });
}
export function saveSupplierVerificationNotes(token, supplierId, notes) {
  return authedMutate("PUT", `/supplier/${encodeURIComponent(supplierId)}/verification/notes`, token, { notes });
}
export function fetchSupplierReturnAddress(token, supplierId) {
  return authedGet(`/supplier/${supplierId}/return-address`, token);
}
export async function saveSupplierReturnAddress(token, supplierId, { contactName, phone, address }) {
  const response = await fetch(`${API_BASE_URL}/supplier/${supplierId}/return-address`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ contactName, phone, address }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Failed to save the return address (${response.status})`);
  return data;
}

// An admin corrects the ENGLISH version of an order's delivery address (migration 094): what the inspection hub reads and prints. The address
// the buyer typed is never changed. Every field must be written in English letters (the server refuses Arabic).
export async function updateOrderAddressEnglish(token, orderId, { recipientName, country, city, streetAddress, state }) {
  const response = await fetch(`${API_BASE_URL}/order/${orderId}/address-english`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ recipientName, country, city, streetAddress, state }),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Failed to save the English address (${response.status})`);
  return data;
}

// An admin confirms a REPLACEMENT for a faulty unit (migration 095): creates a free order for the buyer, "<original>-R1", that the supplier ships
// to the inspection hub. Needs the supplier to have said they can replace it.
export async function confirmFaultReplacement(token, caseId) {
  const response = await fetch(`${API_BASE_URL}/fault-cases/${caseId}/confirm-replacement`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({}),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Failed to confirm the replacement (${response.status})`);
  return data;
}

// patch-team-access: roles the owner saved (Settings -> Team -> "Save as a role…")
export async function fetchAdminRoles(token) {
  const response = await fetch(`${API_BASE_URL}/admin-users/roles`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  if (!response.ok) throw new Error(`Failed to load roles (${response.status})`);
  return response.json();
}
export async function saveAdminRole(token, role) {
  const response = await fetch(`${API_BASE_URL}/admin-users/roles`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(role),
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
