import React, { useEffect, useRef, useState } from "react";
// patch-hub-camera-scan: scan with the phone's or tablet's camera (the QR on the supplier's label, a courier's tracking barcode).
// The browser's own barcode reader is used where it has one (Chrome with Google services); everywhere else -- Huawei phones, iPhone, iPad --
// the @zxing/browser library reads the camera picture (loaded only when the camera opens). No live camera (blocked, or not offered by the
// browser): "Take a photo instead" reads a photo. The camera needs HTTPS and the person's permission the first time.
import { useLang } from "./langContext";

const TEXT = {
  zh: {
    parcel: ["扫描包裹二维码", "对准供应商标签上的二维码"], tracking: ["扫描运单条码", "对准快递面单上的条码"],
    starting: "正在打开相机…", denied: "相机已被禁止。请在浏览器设置中允许此网站使用相机，或改为拍照识别。",
    nocamera: "此浏览器无法在这里打开相机。请改为拍照识别，或手动输入。", error: "无法打开相机。请改为拍照识别，或手动输入。",
    photo: "拍照识别", type: "手动输入", light: "手电筒", close: "关闭", reading: "正在识别…", notFound: "照片里没有找到条码，请靠近一些再拍。",
  },
  en: {
    parcel: ["Scan the parcel QR", "Point at the QR on the supplier's label"], tracking: ["Scan the tracking barcode", "Point at the barcode on the courier label"],
    starting: "Opening the camera…", denied: "The camera is blocked. Allow the camera for this site in the browser settings, or take a photo instead.",
    nocamera: "This browser can't open the camera here. Take a photo instead, or type it.", error: "The camera could not be opened. Take a photo instead, or type it.",
    photo: "Take a photo instead", type: "Type it instead", light: "Light", close: "Close", reading: "Reading…", notFound: "No code found in the photo. Move closer and try again.",
  },
};
const FORMATS = ["qr_code", "code_128", "code_39", "code_93", "ean_13", "ean_8", "upc_a", "upc_e", "itf", "codabar", "data_matrix", "pdf417"];

/** A touch device (phone or tablet): where the camera buttons are shown. Not in the test runner. */
export const canUseCamera = () => typeof window !== "undefined" && !/jsdom/i.test(navigator.userAgent || "") && ((navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window);

async function nativeDetector() {
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) return null;
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const formats = FORMATS.filter((f) => supported.includes(f));
    return formats.includes("qr_code") ? new window.BarcodeDetector({ formats }) : null;
  } catch { return null; }
}

/** Full-screen camera. onResult(text) once a code is read; onClose() to go back (and type it). */
export default function HubScanner({ purpose = "parcel", onResult, onClose }) {
  const { lang } = useLang();
  const x = TEXT[lang] || TEXT.en;
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const stopRef = useRef(null);
  const torchRef = useRef(null);
  const doneRef = useRef(false);
  const [state, setState] = useState("starting");      // starting | live | denied | nocamera | error
  const [torch, setTorch] = useState(null);           // null: no light on this camera; false / true
  const [photoNote, setPhotoNote] = useState(null);

  const stop = () => { try { if (stopRef.current) stopRef.current(); } catch { /* already stopped */ } stopRef.current = null; };
  const finish = (text) => {
    const value = String(text || "").trim();
    if (doneRef.current || !value) return;
    doneRef.current = true;
    try { if (navigator.vibrate) navigator.vibrate(60); } catch { /* no vibration */ }
    stop();
    onResult(value);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || window.isSecureContext === false) { setState("nocamera"); return; }
      const constraints = { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } };
      try {
        const detector = await nativeDetector();
        if (detector) {
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          const video = videoRef.current;
          video.srcObject = stream;
          await video.play().catch(() => {});
          let stopped = false;
          const track = stream.getVideoTracks()[0];
          stopRef.current = () => { stopped = true; stream.getTracks().forEach((t) => t.stop()); };
          try { if (track && track.getCapabilities && track.getCapabilities().torch) { torchRef.current = (on) => track.applyConstraints({ advanced: [{ torch: on }] }); setTorch(false); } } catch { /* no light */ }
          setState("live");
          const tick = async () => {
            if (stopped || doneRef.current) return;
            try { const codes = await detector.detect(video); if (codes && codes[0] && codes[0].rawValue) return finish(codes[0].rawValue); } catch { /* frame not ready */ }
            setTimeout(tick, 180);
          };
          tick();
          return;
        }
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(constraints, videoRef.current, (result) => { if (result) finish(result.getText()); });
        if (cancelled || doneRef.current) { controls.stop(); return; }
        stopRef.current = () => controls.stop();
        if (typeof controls.switchTorch === "function") { torchRef.current = (on) => controls.switchTorch(on); setTorch(false); }
        setState("live");
      } catch (err) {
        if (cancelled) return;
        const name = err && err.name;
        setState(name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError" ? "denied" : name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError" ? "nocamera" : "error");
        console.warn("[scan] camera could not start:", name, err && err.message);
      }
    })();
    return () => { cancelled = true; stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const readPhoto = async (file) => {
    if (!file) return;
    setPhotoNote(x.reading);
    const url = URL.createObjectURL(file);
    try {
      const detector = await nativeDetector();
      if (detector && window.createImageBitmap) {
        const codes = await detector.detect(await createImageBitmap(file));
        if (codes && codes[0] && codes[0].rawValue) return finish(codes[0].rawValue);
      }
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const result = await new BrowserMultiFormatReader().decodeFromImageUrl(url);
      if (result) return finish(result.getText());
      setPhotoNote(x.notFound);
    } catch {
      setPhotoNote(x.notFound);
    } finally {
      URL.revokeObjectURL(url);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleLight = async () => { if (!torchRef.current) return; try { await torchRef.current(!torch); setTorch(!torch); } catch { setTorch(null); } };
  const wide = purpose === "tracking";
  const [title, hint] = x[purpose] || x.parcel;
  const font = { fontFamily: "'Manrope', 'Noto Sans SC', sans-serif" };
  const pill = { ...font, minHeight: 48, padding: "0 18px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.35)", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: 14, fontWeight: 800, cursor: "pointer" };
  const corner = (pos) => ({ position: "absolute", width: 34, height: 34, borderColor: "#F9B317", borderStyle: "solid", borderWidth: 0, ...pos });
  return (
    <div role="dialog" aria-label={title} data-testid="hub-scanner" style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#000", color: "#fff", display: "flex", flexDirection: "column", ...font }}>
      <style>{"@keyframes hubScanLine{0%{top:6%}50%{top:90%}100%{top:6%}}"}</style>
      <video ref={videoRef} playsInline muted autoPlay style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: state === "live" ? 1 : 0 }} />
      <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", gap: 12, padding: "calc(12px + env(safe-area-inset-top)) 14px 12px", background: "linear-gradient(rgba(0,0,0,0.7), rgba(0,0,0,0))" }}>
        <button type="button" onClick={() => { stop(); onClose(); }} aria-label={x.close} style={{ width: 44, height: 44, borderRadius: 12, border: "none", background: "rgba(255,255,255,0.16)", color: "#fff", fontSize: 22, cursor: "pointer", flexShrink: 0 }}>✕</button>
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 800 }}>{title}</div><div style={{ fontSize: 12.5, color: "#C7D5DF" }}>{hint}</div></div>
        {torch !== null && <button type="button" onClick={toggleLight} aria-pressed={torch} style={{ ...pill, minHeight: 40, background: torch ? "#F9B317" : "rgba(0,0,0,0.45)", color: torch ? "#0B3146" : "#fff" }}>{x.light}</button>}
      </div>
      <div style={{ position: "relative", zIndex: 2, flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        {state === "live" ? (
          <div style={{ position: "relative", width: wide ? "min(86vw, 520px)" : "min(68vw, 300px)", height: wide ? "min(30vw, 170px)" : "min(68vw, 300px)", boxShadow: "0 0 0 100vmax rgba(0,0,0,0.45)", borderRadius: 14 }}>
            <span style={corner({ top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 })} />
            <span style={corner({ top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 })} />
            <span style={corner({ bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 })} />
            <span style={corner({ bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 })} />
            <span style={{ position: "absolute", left: "6%", right: "6%", height: 2, background: "#F9B317", boxShadow: "0 0 10px #F9B317", animation: "hubScanLine 2.2s ease-in-out infinite" }} />
          </div>
        ) : (
          <div role="status" style={{ maxWidth: 340, textAlign: "center", fontSize: 15, lineHeight: 1.5, fontWeight: 600 }}>{state === "starting" ? x.starting : x[state]}</div>
        )}
      </div>
      <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "12px 16px calc(20px + env(safe-area-inset-bottom))", background: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.7))" }}>
        {photoNote && <div role="status" style={{ fontSize: 13.5, fontWeight: 700, color: "#FDE7A8", textAlign: "center" }}>{photoNote}</div>}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <label style={{ ...pill, display: "inline-flex", alignItems: "center", background: state === "live" ? "rgba(0,0,0,0.45)" : "#F9B317", color: state === "live" ? "#fff" : "#0B3146", border: "none" }}>
            {x.photo}
            <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={(e) => readPhoto(e.target.files && e.target.files[0])} style={{ display: "none" }} />
          </label>
          <button type="button" onClick={() => { stop(); onClose(); }} style={pill}>{x.type}</button>
        </div>
      </div>
    </div>
  );
}

/** The small camera button beside a box (shown on phones and tablets only). */
export function CameraButton({ onClick, label, style }) {
  if (!canUseCamera()) return null;
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} data-testid="camera-button"
      style={{ width: 42, height: 42, flexShrink: 0, borderRadius: 10, border: "none", background: "#F9B317", color: "#0B3146", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", ...style }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" /></svg>
    </button>
  );
}
