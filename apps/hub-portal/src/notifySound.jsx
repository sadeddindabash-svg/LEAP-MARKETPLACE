// patch-notify-sound: a short chime when something new arrives while the portal is open.
//   strong (3 rising notes): a new order (supplier), a new order (admin), a new parcel on its way (hub)
//   soft (2 notes): anything else (a notification, a message, a return, a payout, ...)
// Made in code (Web Audio), no sound file and no outside service. Browsers allow sound only after the person has tapped or clicked the
// page once; the first tap unlocks it. "Sound on / off" is saved on the account (GET/PUT /notifications/me/sound), so turning it off on
// one device turns it off on every device of that person, phone pushes included.
import React, { useEffect, useRef, useState } from "react";

// patch-notify-sound-phone: phones (iPhone Safari, Android Chrome) allow sound only after a real tap (touchend / click, not just a
// touch-down), and an iPhone mutes Web Audio when its ring switch is on silent. So the two chimes are made once as small sound files
// (WAV, made here in code) and played with <audio>, unlocked by the first tap; Web Audio stays as the fallback.
const KEY = "leap_notify_sound";
function wavUrl(notes) {
  const rate = 22050;
  const len = Math.ceil(rate * Math.max(...notes.map(([, at, dur]) => at + dur + 0.05)));
  const data = new Float32Array(len);
  for (const [freq, at, dur, vol] of notes) {
    const s0 = Math.floor(at * rate);
    const n = Math.floor(dur * rate);
    for (let i = 0; i < n && s0 + i < len; i++) {
      const t = i / rate;
      const env = Math.min(1, t / 0.015) * Math.exp(-4.2 * t / dur);
      data[s0 + i] += Math.sin(2 * Math.PI * freq * t) * vol * env;
    }
  }
  const buf = new ArrayBuffer(44 + len * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + len * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
const STRONG = [[784, 0, 0.32, 0.55], [1047, 0.14, 0.32, 0.55], [1319, 0.28, 0.6, 0.6]];
const SOFT = [[880, 0, 0.3, 0.35], [1175, 0.12, 0.45, 0.3]];
let els = null;
function elements() {
  if (els) return els;
  try {
    if (typeof Audio === "undefined") return null;
    els = { strong: new Audio(wavUrl(STRONG)), soft: new Audio(wavUrl(SOFT)), unlocked: false };
    Object.values(els).forEach((a) => { if (a && a.preload !== undefined) { a.preload = "auto"; a.setAttribute("playsinline", ""); } });
  } catch { els = null; }
  return els;
}
let ctx = null;
function audio() {
  try {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}
/** Called inside a tap or a click: unlocks both ways of playing sound. */
function unlock() {
  audio();
  const e = elements();
  if (!e || e.unlocked) return;
  [e.strong, e.soft].forEach((a) => {
    try {
      a.muted = true;
      const p = a.play();
      const done = () => { try { a.pause(); a.currentTime = 0; a.muted = false; } catch { /* nothing */ } };
      if (p && p.then) p.then(() => { done(); e.unlocked = true; }).catch(done); else { done(); e.unlocked = true; }
    } catch { /* nothing */ }
  });
}
if (typeof window !== "undefined") {
  ["touchend", "pointerup", "click", "keydown"].forEach((ev) => window.addEventListener(ev, unlock, { passive: true, capture: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx && ctx.state !== "running") ctx.resume().catch(() => {}); });
}
function note(c, freq, start, dur, vol) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.05);
}
function playWebAudio(strong) {
  const c = audio();
  if (!c) return;
  const go = () => {
    const t = c.currentTime + 0.02;
    (strong ? STRONG : SOFT).forEach(([f, at, dur, vol]) => note(c, f, t + at, dur, vol * 0.6));
  };
  if (c.state === "running") go(); else c.resume().then(() => { if (c.state === "running") go(); }).catch(() => {});
}
/** Plays the chime now: the sound file first (works on phones), Web Audio if the file cannot play. */
export function playChime(strong) {
  const e = elements();
  const a = e && (strong ? e.strong : e.soft);
  if (a) {
    try {
      a.muted = false;
      a.currentTime = 0;
      const p = a.play();
      if (p && p.catch) p.catch(() => playWebAudio(strong));
      return true;
    } catch { /* fall back */ }
  }
  playWebAudio(strong);
  return true;
}

// one setting shared by every part of the page
let current = null;
const subs = new Set();
function readLocal() { try { return localStorage.getItem(KEY) !== "0"; } catch { return true; } }
function setLocal(v) { current = v; try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* not kept: fine */ } subs.forEach((f) => f(v)); }
let loadedFor = null;

/** [on, setOn]: the person's "Sound" choice (on unless they turned it off). */
export function useSoundSetting(apiBase, token) {
  const [on, setOn] = useState(() => (current == null ? readLocal() : current));
  useEffect(() => { subs.add(setOn); return () => { subs.delete(setOn); }; }, []);
  useEffect(() => {
    if (!token || loadedFor === token) return;
    loadedFor = token;
    fetch(`${apiBase}/notifications/me/sound`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && typeof d.sound === "boolean") setLocal(d.sound); })
      .catch(() => {});
  }, [apiBase, token]);
  const change = (v) => {
    setLocal(v);
    if (v) playChime(false);      // patch-notify-sound-phone: played inside the tap, so a phone allows it
    if (token) {
      fetch(`${apiBase}/notifications/me/sound`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ sound: v }) }).catch(() => {});
    }
  };
  return [on, change];
}

let lastPlayed = 0;
/** Chimes when `total` (anything waiting) or `urgent` (new orders / parcels) goes up. Quiet for the first seconds after the page opens. */
export function useNotifySound(total, urgent, on) {
  const prev = useRef(null);
  const born = useRef(Date.now());
  useEffect(() => {
    if (total == null || urgent == null) return;
    const p = prev.current;
    prev.current = { total, urgent };
    if (!p || !on || Date.now() - born.current < 6000) return;
    const strong = urgent > p.urgent;
    if (!strong && !(total > p.total)) return;
    const now = Date.now();
    if (now - lastPlayed < 3000) return;
    lastPlayed = now;
    playChime(strong);
  }, [total, urgent, on]);
}

const SPEAKER = "M11 5 6 9H2v6h4l5 4V5z";
/** A round button with a speaker (on) or a crossed speaker (off). */
export function SoundToggle({ on, onChange, dark = false, size = 40, labelOn = "Sound on", labelOff = "Sound off" }) {
  return (
    <button type="button" data-testid="sound-toggle" aria-pressed={on} aria-label={on ? labelOn : labelOff} title={on ? labelOn : labelOff} onClick={() => onChange(!on)}
      style={{ position: "relative", width: size, height: size, boxSizing: "border-box", flex: "none", borderRadius: 10, cursor: "pointer", display: "grid", placeItems: "center", padding: 0,
        background: dark ? "rgba(255,255,255,0.08)" : "#fff", border: `1px solid ${dark ? "rgba(255,255,255,0.16)" : "#E4E6EA"}`, color: dark ? "#fff" : "#14171C" }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={SPEAKER} />
        {on ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M19 5a10 10 0 0 1 0 14" /></> : <><path d="m22 9-6 6" /><path d="m16 9 6 6" /></>}
      </svg>
    </button>
  );
}

/** A switch row: "Notification sound" with On / Off. */
export function SoundSwitchRow({ on, onChange, title, hint, font = {} }) {
  return (
    <div data-testid="sound-row" style={{ ...font, display: "flex", alignItems: "center", gap: 12, padding: "12px 12px" }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>{title}</span>
        {hint && <span style={{ display: "block", fontSize: 11.5, color: "#636B78", marginTop: 2 }}>{hint}</span>}
      </span>
      <button type="button" role="switch" aria-checked={on} aria-label={title} onClick={() => onChange(!on)}
        style={{ width: 42, height: 24, borderRadius: 999, border: "none", padding: 0, cursor: "pointer", position: "relative", background: on ? "#1E9D6B" : "#D1D5DB", flex: "none" }}>
        <span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: "50%", background: "#fff", transition: "left .15s" }} />
      </button>
    </div>
  );
}
