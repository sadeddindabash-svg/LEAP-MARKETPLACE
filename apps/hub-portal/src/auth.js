// Points at services/api. Override at build time with
// VITE_API_BASE_URL=https://your-deployed-api npm run build
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";

const TOKEN_STORAGE_KEY = "leap_hub_token";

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

async function authedGet(path, token) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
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
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// ---------------- Hub staff endpoints (SUP/ADM new — inspection hubs) ----------------

// patch-hub-light-photos: the Board and the Shipments screen both read this every 5 seconds: one shared copy, and with its version the API sends nothing (204)
// when nothing changed. The same list object comes back, so the screen does not redraw.
let shipmentsCache = null;      // { token, version, data }
let shipmentsInFlight = null;
export function fetchMyShipments(token) {
  if (shipmentsInFlight && shipmentsInFlight.token === token) return shipmentsInFlight.promise;
  const have = shipmentsCache && shipmentsCache.token === token ? shipmentsCache : null;
  const promise = (async () => {
    const response = await fetch(`${API_BASE_URL}/hub/me/shipments${have ? `?v=${encodeURIComponent(have.version)}` : ""}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
    if (response.status === 204 && have) return have.data;
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    const version = response.headers.get("X-Shipments-Version");
    shipmentsCache = version ? { token, version, data } : null;
    return data;
  })();
  shipmentsInFlight = { token, promise };
  promise.then(() => { shipmentsInFlight = null; }, () => { shipmentsInFlight = null; });
  return promise;
}
/** After a step is recorded: the next read fetches the whole list again. */
export function forgetShipments() { shipmentsCache = null; }

// patch-returns-flow (migration 146): the returned parts buyers send to this hub, and "Received" (good = back to stock)
// patch-returns-conversations (migration 149): the hub's conversations with Leap about the parcels it flagged
export function fetchHubConversations(token) {
  return authedGet("/returns/hub/me/conversations", token);
}
export function sendHubConversationMessage(token, caseId, message) {
  return authedMutate("POST", `/returns/hub/me/conversations/${caseId}/messages`, token, { message });
}
export function markHubConversationRead(token, caseId) {
  return authedMutate("POST", `/returns/hub/me/conversations/${caseId}/read`, token, {});
}

export function fetchIncomingReturns(token) {
  return authedGet("/returns/hub/me", token);
}
export function markReturnReceivedAtHub(token, caseId, condition) {
  return authedMutate("POST", `/returns/hub/me/${caseId}/received`, token, { condition });
}

export function fetchMyShipmentById(token, shipmentId) {
  return authedGet(`/hub/me/shipments/${shipmentId}`, token);
}

export function recordShipmentEvent(token, shipmentId, { step, notes, photos, trackingNumber, damageType, supplierLabelCovered }) {
  return authedMutate("POST", `/hub/me/shipments/${shipmentId}/events`, token, { step, notes, photos, trackingNumber, damageType, supplierLabelCovered });
}

// Real manual delivery confirmation (migration 027, new) -- the real,
// deliberate fallback when real carrier tracking hasn't confirmed
// delivery. See services/api/src/modules/hub/routes.js's own header
// comment for the full real design.
export function confirmDelivery(token, shipmentId, deliveryNote) {
  return authedMutate("PATCH", `/hub/me/shipments/${shipmentId}/confirm-delivery`, token, { deliveryNote });
}

// ---------------- Evidence photo upload ----------------
// Real upload to the backend's local-disk storage — same endpoint and
// honest limitation as the supplier portal's product photos (see
// services/api/src/modules/uploads/routes.js).

// patch-hub-checkout-fixes: with onProgress(pct), the photo is sent with XMLHttpRequest, which tells how much is sent (fetch cannot): the donut fills.
// patch-flags-simple: the hub person's profile photo (a public picture, 200 px is enough)
export async function uploadAvatarPhoto(token, original) {
  const file = await shrinkPhoto(original);      // patch-hub-avatar-shrink: a full-size phone photo was refused (over 10 MB); the server makes it 200 px anyway
  const formData = new FormData();
  formData.append("image", file);
  const response = await fetch(`${API_BASE_URL}/uploads/product-image?purpose=avatar`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: formData });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Upload failed (${response.status})`);
  return data;
}
export async function setMyAvatar(token, avatarUrl) {
  const response = await fetch(`${API_BASE_URL}/auth/me/avatar`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ avatarUrl }) });
  if (response.status === 401) throw new SessionExpiredError("Your session has expired. Please log in again.");
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Could not save the photo (${response.status})`);
  return data;
}

// patch-hub-light-photos: a phone photo is made smaller before it is sent: at most 2,000 px on the long side (never under 1,000 px on the short side),
// JPEG ~0.85 -- about 0.5 MB instead of 3 to 20 MB. A big Huawei photo was refused (over 10 MB), others were slow on mobile data. A photo
// the browser can't read (HEIC on some phones) is sent as it is.
export async function shrinkPhoto(file) {
  try {
    if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type || "") || typeof document === "undefined") return file;
    const url = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    URL.revokeObjectURL(url);
    const w = img.naturalWidth; const h = img.naturalHeight;
    if (!w || !h) return file;
    let scale = Math.min(1, 2000 / Math.max(w, h));
    if (Math.min(w, h) * scale < 1000) scale = Math.min(1, 1000 / Math.min(w, h));
    if (scale >= 1 && file.size <= 1.5 * 1024 * 1024) return file;      // already small
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], (file.name || "photo").replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export async function uploadEvidencePhoto(token, original, onProgress) {
  const file = await shrinkPhoto(original);      // patch-hub-light-photos
  const formData = new FormData();
  formData.append("image", file);
  if (onProgress && typeof XMLHttpRequest !== "undefined") {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}/uploads/product-image`);
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      if (xhr.upload) xhr.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) onProgress(Math.min(99, Math.floor((e.loaded * 100) / e.total))); };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || "{}"); } catch { /* not JSON */ }
        if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(data.error || `Upload failed (${xhr.status})`));
        onProgress(100);
        resolve(data); // { url, width, height }
      };
      xhr.onerror = () => reject(new Error("Upload failed. Check the connection and try again."));
      xhr.send(formData);
    });
  }
  const response = await fetch(`${API_BASE_URL}/uploads/product-image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Upload failed (${response.status})`);
  return data; // { url, width, height }
}

// Chooses the signed-in person's own password (migration 099). Required first of all of someone who signed in with a TEMPORARY one.
export async function changeMyPassword(token, currentPassword, newPassword) {
  const response = await fetch(`${API_BASE_URL}/auth/me/password`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Could not change the password (${response.status})`);
  return data;
}
