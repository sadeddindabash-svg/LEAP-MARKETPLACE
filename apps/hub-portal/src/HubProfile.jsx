import React, { useRef, useState } from "react";
// patch-flags-simple: the hub person as a person (photo, name, email), and their own profile photo in Settings.
import { API_BASE_URL, getStoredToken, uploadAvatarPhoto, setMyAvatar } from "./auth";
import { useHub } from "./hubContext";
import { useLang } from "./langContext";

const photoSrc = (url) => (!url ? null : /^(https?:|data:|blob:)/.test(url) ? url : `${API_BASE_URL}${url}`);
const initialsOf = (label) => String(label || "?").replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

/** A round photo, or the initials on navy when there is none. */
export function PersonAvatar({ person, size = 28, ring = "0 0 0 2px #fff, 0 0 0 3px #E4E6EA" }) {
  const [broken, setBroken] = useState(false);
  const src = person && person.avatarUrl && !broken ? photoSrc(person.avatarUrl) : null;
  if (src) return <img src={src} alt="" onError={() => setBroken(true)} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0, boxShadow: ring }} />;
  return <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #1F5574, #0B3146)", color: "#fff", fontSize: Math.round(size * 0.38), fontWeight: 800, boxShadow: ring }}>{initialsOf(person && (person.name || person.email))}</span>;
}

/** Photo, name and email in one line (who did a step). */
export function PersonLine({ person, size = 24 }) {
  if (!person || !(person.name || person.email)) return null;
  return (
    <span data-testid="person-line" style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0, fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" }}>
      <PersonAvatar person={person} size={size} />
      <span style={{ minWidth: 0, lineHeight: 1.25 }}>
        <span style={{ display: "block", fontSize: 12, fontWeight: 800, color: "#14171C", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{person.name || person.email}</span>
        {person.name && person.email && <span style={{ display: "block", fontSize: 11, color: "#636B78", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{person.email}</span>}
      </span>
    </span>
  );
}

const TEXT = {
  zh: { title: "头像", hint: "您的头像会显示在您完成的每个步骤旁，平台和供应商都能看到（供应商看不到您的邮箱）。", upload: "上传照片", change: "更换照片", remove: "删除", saving: "上传中…" },
  en: { title: "Profile photo", hint: "Your photo shows beside every step you do. Leap and suppliers see it (suppliers do not see your email).", upload: "Upload photo", change: "Change photo", remove: "Remove", saving: "Uploading…" },
};

/** Hub > Settings: the person's own photo. */
export function HubProfilePhoto() {
  const { currentUser, onUserChange, onSessionExpired } = useHub();
  const { lang } = useLang();
  const x = TEXT[lang] || TEXT.en;
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async (url) => {
    await setMyAvatar(getStoredToken(), url);
    if (onUserChange) onUserChange({ avatarUrl: url });
  };
  const pick = async (file) => {
    if (!file) return;
    setBusy(true); setError(null);
    try { const up = await uploadAvatarPhoto(getStoredToken(), file); await save(up.url); }
    catch (err) { if (err && err.name === "SessionExpiredError" && onSessionExpired) return onSessionExpired(); setError(err.message); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const remove = async () => {
    setBusy(true); setError(null);
    try { await save(null); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const font = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
  const btn = (gold) => ({ ...font, minHeight: 44, padding: "0 16px", borderRadius: 10, fontSize: 13.5, fontWeight: 800, cursor: busy ? "default" : "pointer", border: gold ? "none" : "1px solid #CFD4DB", background: gold ? "#F9B317" : "#fff", color: gold ? "#0B3146" : "#A82E25", display: "inline-flex", alignItems: "center" });
  return (
    <div data-testid="hub-profile-photo" style={{ ...font, maxWidth: 560, margin: "24px auto 0", background: "#fff", border: "1px solid #E4E6EA", borderRadius: 14, padding: 18, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", boxSizing: "border-box", width: "calc(100% - 24px)" }}>
      <PersonAvatar person={currentUser} size={64} />
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: "#14171C" }}>{x.title}</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#14171C", marginTop: 2 }}>{currentUser?.name || ""} <span style={{ fontWeight: 500, color: "#636B78" }}>{currentUser?.email}</span></div>
        <div style={{ fontSize: 12, color: "#636B78", marginTop: 4, lineHeight: 1.45 }}>{x.hint}</div>
        {error && <div role="alert" style={{ fontSize: 12.5, color: "#A82E25", marginTop: 6 }}>{error}</div>}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <label style={btn(true)}>
          {busy ? x.saving : currentUser?.avatarUrl ? x.change : x.upload}
          <input ref={fileRef} type="file" accept="image/*" disabled={busy} onChange={(e) => pick(e.target.files && e.target.files[0])} style={{ display: "none" }} />
        </label>
        {currentUser?.avatarUrl && <button type="button" disabled={busy} onClick={remove} style={btn(false)}>{x.remove}</button>}
      </div>
    </div>
  );
}
