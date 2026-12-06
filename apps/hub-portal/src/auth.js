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

export function fetchMyShipments(token) {
  return authedGet("/hub/me/shipments", token);
}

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
export async function uploadAvatarPhoto(token, file) {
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

export async function uploadEvidencePhoto(token, file, onProgress) {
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
