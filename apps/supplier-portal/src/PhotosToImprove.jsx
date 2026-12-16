// patch-product-photos: Products › Photos to improve. Leap puts every product photo on a grey background by itself;
// only the photos too small to improve (or where no part was found, or that an admin sent back) are listed here, each with an upload button.
import React, { useEffect, useState } from "react";
import { C, useBodyFont } from "./theme";
import { useLang } from "./langContext";
import { API_BASE_URL, getStoredToken, fetchPhotosToImprove, replaceProductPhoto, SessionExpiredError } from "./auth";

const T = {
  zh: {
    improved: "Leap 已为您改进的照片（灰色背景，1000 × 1000）", waiting: "需要更清晰的照片", tips: "好照片：至少 800 × 800 · 配件完整清晰 · 实际发货的配件。背景和文字由 Leap 处理。",
    small: "照片太小，无法改进。", nopart: "照片中找不到配件。", asked: "Leap 请您换一张照片。", upload: "上传新照片", uploading: "正在上传…", none: "没有需要改进的照片。谢谢！",
    done: (n) => `已上传“${n}”的新照片。Leap 几分钟内会处理背景。`, tooSmall: (w, h, m) => `这张照片是 ${w} × ${h}，至少需要 ${m} × ${m}，最好 800 × 800 以上。`, need: "请上传至少 800 × 800 的照片",
  },
  en: {
    improved: "Photos Leap improved for you (grey background, 1000 × 1000)", waiting: "Need a better photo", tips: "A good photo: at least 800 × 800 · the whole part, sharp · the part you really send. Leap takes care of the background and writing.",
    small: "Too small to improve.", nopart: "No part could be found in this photo.", asked: "Leap asks you for another photo.", upload: "Upload a new photo", uploading: "Uploading…", none: "No photo needs improving. Thank you!",
    done: (n) => `New photo for "${n}" uploaded. Leap puts it on grey in a few minutes.`, tooSmall: (w, h, m) => `This photo is ${w} × ${h}. It must be at least ${m} × ${m}; 800 × 800 or more is best.`, need: "Upload one of at least 800 × 800",
  },
};
const src = (u) => (!u ? "" : /^https?:/i.test(u) ? u : `${API_BASE_URL}${u}`);

export default function PhotosToImprove({ onChanged, onSessionExpired }) {
  const { lang } = useLang();
  const t = lang === "zh" ? T.zh : T.en;
  const body = useBodyFont();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const fail = (err) => { if (err instanceof SessionExpiredError) return onSessionExpired && onSessionExpired(); setError(err.message); };
  const load = () => fetchPhotosToImprove(getStoredToken()).then(setData).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const upload = async (it, file) => {
    if (!file) return;
    setBusy(it.id); setError(null); setMsg(null);
    try {
      await replaceProductPhoto(getStoredToken(), it.id, file);
      setData((d) => ({ ...d, items: d.items.filter((x) => x.id !== it.id) }));
      setMsg(t.done(it.name)); if (onChanged) onChanged();
    } catch (err) {
      if (err.code === "too_small" && err.width) return fail(new Error(t.tooSmall(err.width, err.height, data.minPx)));
      fail(err);
    } finally { setBusy(null); }
  };
  const kpi = (n, label, color) => (
    <div style={{ borderRadius: 14, padding: "14px 16px", color: "#fff", background: `linear-gradient(150deg, ${C.navy}, #174a63)` }}>
      <div style={{ fontSize: 26, fontWeight: 800, color }}>{n}</div><div style={{ fontSize: 12.5, color: "#b9cdd8" }}>{label}</div>
    </div>
  );
  if (!data) return <div style={{ ...body, color: C.muted }}>{error || "…"}</div>;
  return (
    <div data-testid="photos-to-improve" style={body}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14, marginBottom: 14 }}>
        {kpi(data.improved, t.improved, "#7be0ad")}
        {kpi(data.items.length, t.waiting, "#ffd77a")}
      </div>
      <div style={{ background: "#fff", borderRadius: 12, padding: "10px 14px", fontSize: 13, marginBottom: 14, border: `1px solid ${C.line}` }}>{t.tips}</div>
      {error && <div role="alert" style={{ padding: "9px 12px", borderRadius: 8, background: C.redBg, color: C.red, fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>{error}</div>}
      {msg && <div role="status" style={{ padding: "9px 12px", borderRadius: 8, background: "#e5f6ee", color: "#14603e", fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>{msg}</div>}
      {data.items.length === 0 ? <div style={{ color: C.muted, fontSize: 13 }}>{t.none}</div> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
          {data.items.map((it) => (
            <div key={it.id} data-testid="photo-improve-card" style={{ background: "#fff", borderRadius: 14, padding: 12, border: `1px solid ${C.line}` }}>
              <div style={{ fontSize: 14, fontWeight: 800 }}>{it.name}</div>
              <div style={{ fontSize: 12, color: C.muted, marginBottom: 8 }}>{it.oe ? `OE ${it.oe}` : " "}</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div style={{ position: "relative", aspectRatio: "1", borderRadius: 10, overflow: "hidden", background: "#eef2f6" }}>
                  <img src={src(it.url)} alt={it.name} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
                  {it.width && <span style={{ position: "absolute", right: 6, bottom: 6, fontSize: 11, fontWeight: 800, borderRadius: 6, padding: "2px 6px", background: C.redBg, color: C.red }}>{it.width}×{it.height}</span>}
                </div>
                <div style={{ display: "grid", placeItems: "center", textAlign: "center", border: "2px dashed #c9d2da", borderRadius: 10, background: "#fafbfc", color: C.muted, fontSize: 12.5, padding: 10 }}>
                  {it.reason === "asked" ? t.asked : it.reason === "nopart" ? t.nopart : t.small}<br /><br />{t.need}
                </div>
              </div>
              <label style={{ display: "inline-flex", marginTop: 10, borderRadius: 9, padding: "8px 13px", fontSize: 12.5, fontWeight: 800, cursor: busy === it.id ? "wait" : "pointer", background: C.signal, color: C.onSignal }}>
                {busy === it.id ? t.uploading : t.upload}
                <input type="file" accept="image/jpeg,image/png,image/webp" data-testid="photo-improve-file" disabled={busy === it.id} style={{ display: "none" }} onChange={(e) => upload(it, e.target.files && e.target.files[0])} />
              </label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
