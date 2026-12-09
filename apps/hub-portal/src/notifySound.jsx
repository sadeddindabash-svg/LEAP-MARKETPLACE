// patch-notify-sound: a short chime when something new arrives while the portal is open.
//   strong (3 rising notes): a new order (supplier), a new order (admin), a new parcel on its way (hub)
//   soft (2 notes): anything else (a notification, a message, a return, a payout, ...)
// Made in code (Web Audio), no sound file and no outside service. Browsers allow sound only after the person has tapped or clicked the
// page once; the first tap unlocks it. "Sound on / off" is saved on the account (GET/PUT /notifications/me/sound), so turning it off on
// one device turns it off on every device of that person, phone pushes included.
import React, { useEffect, useRef, useState } from "react";

const KEY = "leap_notify_sound";
let ctx = null;
function audio() {
  try {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}
if (typeof window !== "undefined") {
  const wake = () => { audio(); };
  ["pointerdown", "keydown", "touchstart"].forEach((e) => window.addEventListener(e, wake, { passive: true, capture: true }));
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
/** Plays the chime now (true when it could play). */
export function playChime(strong) {
  const c = audio();
  if (!c || c.state !== "running") return false;
  const t = c.currentTime + 0.02;
  if (strong) {
    note(c, 784, t, 0.32, 0.32);
    note(c, 1047, t + 0.14, 0.32, 0.32);
    note(c, 1319, t + 0.28, 0.6, 0.34);
  } else {
    note(c, 880, t, 0.3, 0.16);
    note(c, 1175, t + 0.12, 0.45, 0.14);
  }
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
    if (v) { audio(); setTimeout(() => playChime(false), 60); }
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
