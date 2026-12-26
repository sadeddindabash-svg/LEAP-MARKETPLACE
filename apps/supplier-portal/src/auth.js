import { apiError, apiMessage } from "./serverMessages";
// Points at services/api. Override at build time with
// VITE_API_BASE_URL=https://your-deployed-api npm run build
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";

const TOKEN_STORAGE_KEY = "leap_supplier_token";

export function saveToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}
export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export class SessionExpiredError extends Error {}

export async function login(email, password) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  if (!response.ok) { const err = apiError(data.error || "Login failed"); err.code = data.code; throw err; }      // patch-supplier-signup: the code (email_not_verified)
  return data; // { token, user }
}

export async function getCurrentUser(token) {
  const response = await fetch(`${API_BASE_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw apiError("Session expired or invalid");
  return response.json();
}

async function authedGet(path, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

async function authedMutate(method, path, token, body) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Supplier-facing endpoints (SUP-001–022) ----------------

export function fetchMySupplierProfile(token) {
  return authedGet("/supplier/me", token);
}

// patch-supplier-mass-ready: the list is reloaded every 5 seconds; with the version of the last answer the API sends nothing (204) when nothing changed,
// and the same list is returned again (so the screen does not redraw).
let productsCache = null;      // { token, version, data }
export async function fetchMyProducts(token) {
  const have = productsCache && productsCache.token === token ? productsCache : null;
  const response = await fetch(`${API_BASE_URL}/supplier/me/products${have ? `?v=${encodeURIComponent(have.version)}` : ""}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  if (response.status === 204 && have) return have.data;
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  const version = response.headers.get("X-Products-Version");
  productsCache = version ? { token, version, data } : null;
  return data;
}

export function createProduct(token, product) {
  return authedMutate("POST", "/supplier/me/products", token, product);
}

// ---------------- Part requests (Leap Supplier only) ----------------

export function fetchPartRequestQueue(token) {
  return authedGet("/quote-requests/supplier/queue", token);
}
export function fetchPartRequestDetail(token, id) {
  return authedGet(`/quote-requests/supplier/${id}`, token);
}
export function sendPartRequestQuote(token, id) {
  return authedMutate("POST", `/quote-requests/supplier/${id}/send-quote`, token, {});
}

// ---------------- Structured fitment cascade (Brand -> Model -> Generation -> Engine/Transmission) ----------------

export async function fetchBrands() {
  const response = await fetch(`${API_BASE_URL}/fitment/brands`);
  if (!response.ok) throw apiError(`Failed to load brands (${response.status})`);
  return response.json();
}

export async function fetchModelsForBrand(brandId) {
  const response = await fetch(`${API_BASE_URL}/fitment/brands/${brandId}/models`);
  if (!response.ok) throw apiError(`Failed to load models (${response.status})`);
  return response.json();
}

export async function fetchGenerationsForModel(modelId) {
  const response = await fetch(`${API_BASE_URL}/fitment/models/${modelId}/generations`);
  if (!response.ok) throw apiError(`Failed to load generations (${response.status})`);
  return response.json();
}

// The versions (trims) of a generation, for the optional Versions step of a product's fitment.
export async function fetchVersionsForGeneration(generationId) {
  const response = await fetch(`${API_BASE_URL}/fitment/generations/${generationId}/versions`);
  if (!response.ok) throw apiError(`Failed to load versions (${response.status})`);
  return response.json();
}

export async function fetchEnginesForGeneration(generationId) {
  const response = await fetch(`${API_BASE_URL}/fitment/generations/${generationId}/engines`);
  if (!response.ok) throw apiError(`Failed to load engines (${response.status})`);
  return response.json();
}

export async function fetchTransmissionsForGeneration(generationId) {
  const response = await fetch(`${API_BASE_URL}/fitment/generations/${generationId}/transmissions`);
  if (!response.ok) throw apiError(`Failed to load transmissions (${response.status})`);
  return response.json();
}

// ---------------- Product image upload ----------------
// Real upload to the backend's local-disk storage (see
// services/api/src/modules/uploads/routes.js for the honest note about
// why it's local disk, not real object storage, for now).

export async function uploadProductImage(token, file) {
  const formData = new FormData();
  formData.append("image", file);
  const response = await fetch(`${API_BASE_URL}/uploads/product-image?purpose=product`, {      // patch-supplier-photos-100 (patch-bulk-no-years): product photos from 100 px
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Upload failed (${response.status})`);
  return data; // { url, width, height }
}

export async function uploadProductVideo(token, file) {
  const formData = new FormData();
  formData.append("video", file);
  const response = await fetch(`${API_BASE_URL}/uploads/product-video`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Upload failed (${response.status})`);
  return data; // { url, durationSeconds }
}

export async function fetchProductRequirements() {
  const response = await fetch(`${API_BASE_URL}/catalog/product-requirements`);
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

export async function fetchAttributeDefinitions() {
  const response = await fetch(`${API_BASE_URL}/catalog/attribute-definitions`);
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

export function updateProduct(token, productId, updates) {
  return authedMutate("PATCH", `/supplier/me/products/${productId}`, token, updates);
}

// Real bulk price update (new) -- closes a real gap: there was no way
// to adjust multiple real products' prices at once before this, only
// one at a time via EditProductModal above.
export function bulkUpdateProductPrices(token, productIds, adjustmentType, adjustmentValue) {
  return authedMutate("PATCH", "/supplier/me/products/bulk-price-update", token, { productIds, adjustmentType, adjustmentValue });
}

// Bulk edit: { productIds, priceAdjustment?: { type: "percent"|"flat", value }, stockQuantity?, lowStockThreshold? } (anything left out is unchanged).
export function bulkUpdateProducts(token, payload) {
  return authedMutate("PATCH", "/supplier/me/products/bulk-update", token, payload);
}

// patch-supplier-lists-light: reloaded every 5 seconds; with the last version the API answers 204 when nothing changed, and the same list is returned again
let ordersCache = null;      // { token, version, data }
export async function fetchMyOrders(token) {
  const have = ordersCache && ordersCache.token === token ? ordersCache : null;
  const response = await fetch(`${API_BASE_URL}/supplier/me/orders${have ? `?v=${encodeURIComponent(have.version)}` : ""}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  if (response.status === 204 && have) return have.data;
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  const version = response.headers.get("X-Orders-Version");
  ordersCache = version ? { token, version, data } : null;
  return data;
}

export function fetchMyOverview(token) {
  return authedGet("/supplier/me/overview", token);
}

export function updateSubOrder(token, subOrderId, updates) {
  return authedMutate("PATCH", `/supplier/me/orders/${subOrderId}`, token, updates);
}
// A NEW order is answered: accepted (the same steps as before) or refused with a reason (out_of_stock | price_changed | discontinued | cannot_ship_in_time | other, which needs a note).
// patch-part-offers: Leap's offers of a part the supplier doesn't list yet (accept with price, stock and days to ship, or decline)
export function fetchPartOffers(token) { return authedGet("/supplier/me/orders/offers", token); }
export function acceptPartOffer(token, offerId, body) { return authedMutate("POST", `/supplier/me/orders/offers/${offerId}/accept`, token, body); }
export function declinePartOffer(token, offerId) { return authedMutate("POST", `/supplier/me/orders/offers/${offerId}/decline`, token, {}); }
export function acceptSubOrder(token, subOrderId) {
  return authedMutate("POST", `/supplier/me/orders/${subOrderId}/accept`, token, {});
}
export function refuseSubOrder(token, subOrderId, { reason, note, prices, days }) {      // patch-refusal-requests: prices [{ productId, price }], days 1-10
  return authedMutate("POST", `/supplier/me/orders/${subOrderId}/refuse`, token, { reason, note, prices, days });
}

// The supplier's own return address (migration 092): where the inspection hub sends a faulty unit back to.
// null until they have entered one; saving replaces it.
// patch-supplier-verification (migration 152): the documents that show Leap this is a real shop or warehouse
export function fetchMyVerification(token) {
  return authedGet("/supplier/me/verification", token);
}
export function saveMyVerification(token, form) {
  return authedMutate("PUT", "/supplier/me/verification", token, form);
}
export function fetchMyReturnAddress(token) {
  return authedGet("/supplier/me/return-address", token);
}
export function saveMyReturnAddress(token, { contactName, phone, address }) {
  return authedMutate("PUT", "/supplier/me/return-address", token, { contactName, phone, address });
}

// Fault cases (migration 091): "can you replace this faulty item?" -- the supplier's own cases only.
export function fetchMyFaultCases(token) {
  return authedGet("/fault-cases/supplier/me", token);
}
export function answerFaultCase(token, id, { canReplace, eta, note }) {
  return authedMutate("POST", `/fault-cases/supplier/me/${id}/answer`, token, { canReplace, eta, note });
}

export function fetchMyReturnCases(token) {
  return authedGet("/returns/supplier/me", token);
}

export function fetchMyReturnCaseById(token, caseId) {
  return authedGet(`/returns/supplier/me/${caseId}`, token);
}

export function replyToReturnCase(token, caseId, message) {
  return authedMutate("POST", `/returns/supplier/me/${caseId}/messages`, token, { message });
}

// patch-returns-supplier-answer (migration 147): after checking the buyer's photos, the supplier accepts the return or says why not
export function answerMyReturnCase(token, caseId, answer, note, extra = {}) {      // patch-flags-simple: extra = { part, buyer, eta } for a hub flag
  return authedMutate("POST", `/returns/supplier/me/${caseId}/answer`, token, { answer, note, ...extra });
}

// ---------------- Real category + part reference lists (new) ----------------
// A supplier now picks a real Part from a real list scoped to the
// Category they picked, per the confirmed requirement, rather than
// typing free text — these are public (no auth) since the mobile app
// reads them too.

export async function fetchCategories() {
  const response = await fetch(`${API_BASE_URL}/catalog/categories`);
  if (!response.ok) throw apiError(`Failed to load categories (${response.status})`);
  return response.json();
}

export async function fetchPartsForCategory(categoryId) {
  const response = await fetch(`${API_BASE_URL}/catalog/categories/${categoryId}/parts`);
  if (!response.ok) throw apiError(`Failed to load parts (${response.status})`);
  return response.json();
}

// ---------------- Real supplier <-> platform messaging (new) ----------------
// Bidirectional auto-translation (Chinese <-> English) -- see
// services/api/src/modules/supplier-messages/translate.js for the full
// honest state of the translation integration itself.

export function fetchMyMessages(token) {
  return authedGet("/supplier-messages/me", token);
}

// Real supplier payout method (migration 034).
// The supplier's own real money picture (ready to be paid, in the return window, paid out so far,
// commission rates, payout history) -- see services/api/src/modules/supplierFinance/queries.js.
export function fetchMyFinance(token) {
  return authedGet("/supplier/me/finance", token);
}

export function fetchMyPayoutMethod(token) {
  return authedGet("/supplier/me/payout-method", token);
}

// patch-payout-fields-sent: every field is sent -- the Chinese bank details (company / personal account, branch, bank code) and the
// Alipay too. Before, only the first three were sent, so the server always answered "Choose the account type: company or personal."
export function updateMyPayoutMethod(token, { bankName, accountNumber, accountHolderName, ...more } = {}) {
  return authedMutate("PUT", "/supplier/me/payout-method", token, { bankName, accountNumber, accountHolderName, ...more });
}

// patch-supplier-currency: the portal language the supplier chose (Leap's messages are translated into it)
export function saveMyLanguage(token, language) {
  return authedMutate("PATCH", "/supplier/me/language", token, { language });
}

export function sendMyMessage(token, text) {
  return authedMutate("POST", "/supplier-messages/me", token, { text });
}

// ---------------- Real notifications (new) ----------------
// Triggered by real order changes and message/ticket replies -- see
// services/api/src/modules/notifications/ for the 4 real trigger
// points. The SAME real endpoints the buyer mobile app uses -- a
// supplier is a real user (role='supplier'), scoped to their own
// req.user.sub the same way, no separate backend needed.

export function fetchMyNotifications(token) {
  return authedGet("/notifications/me", token);
}

export async function fetchUnreadNotificationCount(token) {
  const data = await authedGet("/notifications/me/unread-count", token);
  return data.count;
}

export function markNotificationRead(token, id) {
  return authedMutate("PATCH", `/notifications/me/${id}/read`, token, {});
}

// authedMutate always parses the response as JSON, but this real
// endpoint returns 204 No Content (an empty body) -- calling
// response.json() on that would throw. A dedicated function, not
// authedMutate, matching how a 204 is handled elsewhere in this project.
export async function markAllNotificationsRead(token) {
  const response = await fetch(`${API_BASE_URL}/notifications/me/read-all`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  if (response.status !== 204) throw apiError(`Request failed (${response.status})`);
}

// ---------------- Real bulk product import (new) ----------------
// See services/api/src/modules/supplier/routes.js for the full real
// backend design.

// patch-pick-lists: the lists of the bulk template's dropdowns
export async function fetchTemplateLists(token) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/template-lists`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

// patch-supplier-bulk-cars
export function checkBulkCars(token, cars) { return authedMutate("POST", "/supplier/me/products/bulk-import/cars", token, { cars }); }
export function updatePriceStock(token, items) { return authedMutate("PATCH", "/supplier/me/products/price-stock", token, { items }); }

// patch-category-from-name: the categories the supplier chose in "Add from a file", remembered for the words of the names (best effort)
export async function learnCategoryWords(token, words) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/category-words`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ words }),
  });
  if (!response.ok) throw apiError(`Request failed (${response.status})`);
  return response.json();
}

export async function bulkImportProducts(token, payload) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/bulk-import`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

// Bulk upload: each item name's category and part class (found from the name), and the catalog for the dropdowns. Saves nothing.
export async function matchBulkItemNames(token, names, oemNumbers = [], fitment = null) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/bulk-import/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ names, oemNumbers, fitment }),
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data; // { catalog, results: [{ state, category, part, candidates }], existingOemNumbers: [OE keys this supplier already has] }
}

export async function fetchMyDrafts(token) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/drafts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  if (!response.ok) throw apiError(`Failed to load drafts (${response.status})`);
  return response.json();
}

// A product Leap rejected, fixed and sent back for review (name, category/part, OE number, price, photos, video).
export function fetchMyProductsFitmentForExport(token) {      // the Products export, sheet 2 (one row per product and car)
  return authedGet("/supplier/me/products/export-fitment", token);
}

export async function resubmitRejectedProduct(token, productId, payload) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/${productId}/resubmit`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

// patch-smart-import: "Add from a file": one file read by Leap into products for review (nothing is saved). Reading a big PDF takes a while.
// patch-import-progress: sent with XMLHttpRequest so the browser reports how much of the file is sent;
// onProgress({ phase: 'send', fraction }) while sending, then onProgress({ phase: 'read' }) once Leap has it all and reads it.
// patch-import-file-pieces: a file over 20 MB goes in pieces of 20 MB (Cloudflare and the web server refuse one big upload, which the
// browser showed as "Network error"); Leap joins them and reads the file. A piece that fails is sent again once; Leap busy: wait and retry.
const IMPORT_PART_BYTES = 20 * 1024 * 1024;
function sendImportPiece(token, form, onSent) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/supplier/me/products/import-file/part`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    if (xhr.upload) xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onSent(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status === 401) return reject(new SessionExpiredError(apiMessage("Your session has expired. Please log in again.")));
      let data = {}; try { data = JSON.parse(xhr.responseText || "{}"); } catch { data = {}; }
      if (xhr.status < 200 || xhr.status >= 300) { const err = apiError(data.error || `Request failed (${xhr.status})`); err.retry = xhr.status >= 500; return reject(err); }
      resolve(data);
    };
    xhr.onerror = () => { const err = apiError("Network error. Check your connection and try again."); err.retry = true; reject(err); };
    xhr.send(form);
  });
}
async function readImportFileInPieces(token, file, onProgress, forCar = null) {      // patch-opp-add-choice: + forCar
  const uploadId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  const total = Math.ceil(file.size / IMPORT_PART_BYTES);
  for (let i = 0; i < total; i += 1) {
    const start = i * IMPORT_PART_BYTES;
    const piece = file.slice(start, Math.min(file.size, start + IMPORT_PART_BYTES));
    for (let attempt = 0; ; attempt += 1) {
      const form = new FormData();
      form.append("uploadId", uploadId);
      form.append("index", String(i));
      form.append("total", String(total));
      form.append("file", piece, `${file.name}.part${i}`);
      try {
        await sendImportPiece(token, form, (f) => { if (onProgress) onProgress({ phase: "send", fraction: (start + f * piece.size) / file.size }); });
        break;
      } catch (err) {
        if (!err.retry || attempt >= 1) throw err;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  }
  if (onProgress) onProgress({ phase: "read" });
  for (let wait = 0; ; wait += 1) {
    const response = await fetch(`${API_BASE_URL}/supplier/me/products/import-file/finish`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ uploadId, total, name: file.name, ...(forCar && forCar.text ? { forCar: forCar.text, forCarYears: forCar.years || "" } : {}) }) });
    if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
    const data = await response.json().catch(() => ({}));
    if (response.status === 503 && data.code === "busy" && wait < 12) { await new Promise((r) => setTimeout(r, 10000)); continue; }      // Leap is reading another big file: up to 2 minutes
    if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
    return data;
  }
}
export function readImportFile(token, file, onProgress, forCar = null) {      // patch-opp-add-choice: forCar { text, years }: rows of the file that name no car get this car
  if (file.size > IMPORT_PART_BYTES) return readImportFileInPieces(token, file, onProgress, forCar);      // patch-import-file-pieces
  const form = new FormData();
  if (forCar && forCar.text) { form.append("forCar", forCar.text); form.append("forCarYears", forCar.years || ""); }
  form.append("file", file, file.name);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/supplier/me/products/import-file`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress({ phase: "send", fraction: e.loaded / e.total }); };
      xhr.upload.onload = () => onProgress({ phase: "read" });
    }
    xhr.onload = () => {
      if (xhr.status === 401) return reject(new SessionExpiredError(apiMessage("Your session has expired. Please log in again.")));
      let data = {}; try { data = JSON.parse(xhr.responseText || "{}"); } catch { data = {}; }
      if (xhr.status < 200 || xhr.status >= 300) return reject(apiError(data.error || `Request failed (${xhr.status})`));
      resolve(data);
    };
    xhr.onerror = () => reject(apiError("Network error. Check your connection and try again."));
    xhr.send(form);
  });
}
// patch-smart-import: the cars of the files that Leap's car list doesn't have: Leap is told
export async function sendMissingCars(token, cars) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/import-file/missing-cars`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ cars }) });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}

// patch-product-photos: Products › Photos to improve (the photos too small for Leap to improve) and the upload of a better one
export async function fetchPhotosToImprove(token) {
  const response = await fetch(`${API_BASE_URL}/product-photos/supplier`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}
export async function replaceProductPhoto(token, jobId, file) {
  const form = new FormData(); form.append("photo", file);
  const response = await fetch(`${API_BASE_URL}/product-photos/supplier/${encodeURIComponent(jobId)}/replace`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const err = apiError(data.error || `Request failed (${response.status})`); err.code = data.code; err.width = data.width; err.height = data.height; throw err; }
  return data;
}

// patch-supplier-delete-products: Bulk edit > Delete (only when Leap allowed it). The check changes nothing; the delete needs confirm.
async function deletePost(path, token, body) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}
export function checkDeleteProducts(token, ids) { return deletePost("delete-check", token, { ids }); }
export function deleteMyProducts(token, ids) { return deletePost("delete", token, { ids, confirm: true }); }

export async function completeDraftProduct(token, productId, payload) {
  const response = await fetch(`${API_BASE_URL}/supplier/me/products/${productId}/complete`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (response.status === 401) throw new SessionExpiredError(apiMessage("Your session has expired. Please log in again."));
  const data = await response.json();
  if (!response.ok) throw apiError(data.error || `Request failed (${response.status})`);
  return data;
}
