import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
// LEAP portals design, the same as the admin portal (patch-portals-redesign)
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";      // patch-supplier-more-fixes
import { C, useBodyFont } from "../theme";
import { useScreen } from "../responsive";      // patch-supplier-phone-fixes

/**
 * The common page design of the supplier portal (the same as the admin portal's, in the supplier portal's own color):
 *   1. the header (TopBar in App.jsx): title, description, search, notifications, the admin's name; then a line across the page;
 *   2. under it the page's MAIN TABS (every page has at least one: a page outside any group shows its own name) (FolderTabs): folder tabs joined to the page, at most 7 shown, the rest under "More";
 *   3. inside the page, the BUTTONS that switch what is shown (FilterButtons): one joined strip, every button 40 px high, the number in a square box.
 *
 * The page's tab (its own name) is decided by the shell and handed to the header through PageTabsContext; a page with tabs of its own hands
 * them to its header directly.
 */
export const PageTabsContext = createContext(null);

const TAB_HEIGHT = 40;

// ---- The company logo: one image file, /brand/leap-logo.png in the portal's public folder (the same file in every portal and the apps).
// Until that file is there (or if it cannot load), a simple "L" mark in the portal's color stands in, so nothing ever shows a broken image.
export const LOGO_URL = "/brand/leap-logo.png";
// The logo drawn like an engraving when the portal opens (the same as the sign-in page, the website and the apps); the still logo if it is missing.
const LOGO_ANIMATED_URL = "/brand/leap-logo-animated.svg";
export function BrandLogo({ size = 36, tint = C.signal, label = "" }) {
  const [tried, setTried] = useState(0);      // 0: the animated logo, 1: the still logo, 2: neither could be loaded (the stand-in mark)
  if (tried >= 2) {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" role={label ? "img" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} style={{ flexShrink: 0, display: "block" }}>
        <rect width="40" height="40" rx="11" fill={C.ink} />
        <path d="M12 9h6v16h11v6H12z" fill={tint} />
        <path d="M24 9h6l-5 9h-6z" fill={tint} opacity="0.55" />
      </svg>
    );
  }
  return <img src={tried === 0 ? LOGO_ANIMATED_URL : LOGO_URL} alt={label} width={size} height={size} onError={() => setTried((n) => n + 1)} style={{ width: size, height: size, objectFit: "contain", borderRadius: "50%", flexShrink: 0, display: "block", boxShadow: "0 0 0 2px rgba(255, 255, 255, 0.85)" }} />;      // a thin white ring: the round gold logo stays clear on the gold menu
}

// ---- Motion: when a tab is clicked, its highlight SLIDES from the tab before to the new one (the side menu and the tabs in the pages), and
// what the tab shows fades in. Nothing moves for people whose system asks for less motion.
export const SLIDE_MS = 380;
export const SLIDE_EASE = "cubic-bezier(0.65, 0, 0.25, 1)";
export const lessMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nextFrame = (fn) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : setTimeout(fn, 16));
const cancelFrame = (id) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id));
const LAST_SPOT = new Map();                // each strip's highlight: { spot, from, at }: a newly opened page with the same tabs slides on from there
                                            // (a page that draws its header again while it loads picks up the same slide)
const spotOf = (el) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
const sameSpot = (a, b) => Boolean(a && b) && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/**
 * Where the chosen item inside `boxRef` (the first element matching `selector`) is, for a highlight drawn under it: { x, y, w, h, anim }
 * (anim: slide to it). `watch`: what changes the chosen item. `memoryKey`: remember the spot, so the same strip on the next page slides on.
 * The box must be the items' offsetParent (position: relative).
 */
export function useSlidingMark(boxRef, selector, watch, memoryKey) {
  const [mark, setMark] = useState(null);
  const firstRun = useRef(true);
  const pending = useRef(null);             // a slide about to start: { spot, frame } (the page drawing itself again meanwhile does not stop it)
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    const el = box.querySelector(selector);
    const wasFirst = firstRun.current;
    firstRun.current = false;
    if (!el) { setMark(null); return; }
    const now = spotOf(el);
    const startSlide = (to) => {
      const slide = { spot: to, frame: 0, stopped: false };
      slide.frame = nextFrame(() => { slide.frame = nextFrame(() => { pending.current = null; setMark({ ...to, anim: true }); }); });
      pending.current = slide;
    };
    if (pending.current) {
      if (sameSpot(pending.current.spot, now)) { if (pending.current.stopped) startSlide(now); return; }   // (React's development mode stops and starts the page once)
      cancelFrame(pending.current.frame);
      pending.current = null;
    }
    const prev = wasFirst && memoryKey ? LAST_SPOT.get(memoryKey) : null;
    let before = null;
    if (prev && !sameSpot(prev.spot, now)) { before = prev.spot; LAST_SPOT.set(memoryKey, { spot: now, from: prev.spot, at: Date.now() }); }
    else if (prev && prev.from && Date.now() - prev.at < SLIDE_MS) before = prev.from;
    else if (memoryKey) LAST_SPOT.set(memoryKey, { spot: now });
    if (before && !sameSpot(before, now) && !lessMotion()) {
      setMark({ ...before, anim: false });                          // start where the last page left it, then slide
      startSlide(now);
    } else {
      setMark({ ...now, anim: !wasFirst && !lessMotion() });
    }
  }, watch); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (pending.current) { cancelFrame(pending.current.frame); pending.current.stopped = true; } }, []);
  // the box changes size (the window, the menu collapsing, fonts arriving, a bold label): follow the item
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => {
      const el = box.querySelector(selector);
      if (!el || pending.current) return;                     // a slide is about to start: it goes to the right place itself
      const s = spotOf(el);
      if (memoryKey) LAST_SPOT.set(memoryKey, { ...(LAST_SPOT.get(memoryKey) || {}), spot: s });
      setMark((m) => (sameSpot(m, s) ? m : { ...s, anim: m ? m.anim : false }));
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return mark;
}

/** Fades in what a tab shows: the elements after `el` (a tab strip) in the page. */
export function fadeInAfter(el, { dx = 12, ms = 280 } = {}) {
  if (!el || lessMotion()) return;
  for (let s = el.nextElementSibling; s; s = s.nextElementSibling) {
    if (s.hasAttribute("data-leap-tabbar") || typeof s.animate !== "function") continue;
    s.animate([{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: "none" }], { duration: ms, easing: "ease-out" });
  }
}

export const CONTROL_HEIGHT = 40;           // every button inside a page: the same height

const TONES = {
  ink: { color: C.ink, bg: "#EEF0F3" },
  red: { color: C.red, bg: C.redBg },
  blue: { color: C.torque, bg: C.torqueBg },
  green: { color: C.gauge, bg: C.gaugeBg },
  amber: { color: C.amber, bg: C.amberBg },
};

/** One tab: the label is the button's own text, so the tab's name is exactly its label; an optional number (tab.count) sits in a box beside it. */
function FolderTab({ tab, active, onSelect, marked, dark = false }) {
  const body = useBodyFont();
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => onSelect(tab.id)}
      style={{
        ...body, display: "inline-flex", alignItems: "center", gap: 6, height: TAB_HEIGHT, padding: "0 16px", fontSize: 13, fontWeight: active ? 700 : 600, cursor: "pointer", whiteSpace: "nowrap",
        // patch-folder-tabs (design D): folder tabs. The chosen one is the page's own colour and opens into the page, with a gold top edge;
        // the others are darker folders that light up under the mouse.
        border: "none", borderRadius: "12px 12px 0 0", marginBottom: 0,
        boxShadow: active && !marked ? `inset 0 3px 0 ${C.signal}` : "none",
        background: active ? (marked ? "transparent" : (dark ? C.canvas : C.card)) : (dark ? "rgba(255,255,255,0.06)" : "#E6E9ED"),
        color: active ? (dark ? C.navy : C.ink) : (dark ? C.onNavyMuted : C.muted), position: "relative", zIndex: 1, transition: "color 200ms ease, background 160ms ease",
      }}
    >
      {tab.label}
      {tab.count !== undefined && tab.count !== null && (
        <span aria-hidden="true" data-testid={tab.countTestId} style={{ minWidth: 24, height: 22, padding: "0 6px", boxSizing: "border-box", borderRadius: 6, display: "inline-flex", alignItems: "center", justifyContent: "center",
          fontSize: 11.5, fontWeight: 800, borderRadius: 999, background: dark ? (tab.tone === "red" ? C.red : active ? C.navy : "rgba(255,255,255,0.14)") : active ? (TONES[tab.tone || "ink"].color) : TONES[tab.tone || "ink"].bg, color: dark ? "#fff" : active ? "#fff" : TONES[tab.tone || "ink"].color }}>{tab.count}</span>
      )}
    </button>
  );
}

/**
 * The main tabs under the header. tabs: [{ id, label }]. When there are more than `maxVisible`, the rest go under "More (n)"; the tab that is
 * chosen is always shown (it takes the last visible place when it is one of the others).
 */
export function FolderTabs({ label, tabs, activeId, onSelect, maxVisible = 7, dark = false }) {
  const body = useBodyFont();
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef(null);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setMenuOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [menuOpen]);
  const listRef = useRef(null);
  const barRef = useRef(null);
  const screen = useScreen();      // patch-supplier-phone-fixes: a phone shows every tab, and the chosen one is scrolled into view
  useEffect(() => {
    if (screen === "computer" || !listRef.current || !barRef.current) return;
    const el = listRef.current.querySelector('[role="tab"][aria-selected="true"]');
    const bar = barRef.current;
    if (el && bar.scrollWidth > bar.clientWidth) { const b = bar.getBoundingClientRect(); const r = el.getBoundingClientRect(); if (r.left < b.left + 40 || r.right > b.right - 40) bar.scrollLeft += r.left - b.left - (b.width - r.width) / 2; }
  }, [screen, activeId]);
  // patch-supplier-more-fixes: which sides have tabs out of sight (phone and tablet), so an arrow can show there
  const [edge, setEdge] = useState({ l: false, r: false });
  useEffect(() => {
    const bar = barRef.current;
    if (screen === "computer" || !bar) { setEdge((e) => (e.l || e.r ? { l: false, r: false } : e)); return undefined; }
    const check = () => {
      const max = bar.scrollWidth - bar.clientWidth;
      const rtl = getComputedStyle(bar).direction === "rtl";
      const sl = Math.abs(bar.scrollLeft);
      const atStart = sl <= 4, atEnd = sl >= max - 4;
      const next = max <= 4 ? { l: false, r: false } : { l: rtl ? !atEnd : !atStart, r: rtl ? !atStart : !atEnd };
      setEdge((e) => (e.l === next.l && e.r === next.r ? e : next));
    };
    check();
    bar.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(check) : null;
    if (ro) { ro.observe(bar); if (listRef.current) ro.observe(listRef.current); }
    return () => { bar.removeEventListener("scroll", check); window.removeEventListener("resize", check); if (ro) ro.disconnect(); };
  }, [screen, (tabs || []).length]);
  const tabsKey = (tabs || []).map((t) => `${t.id}:${t.label}:${t.count}`).join("|");
  const mark = useSlidingMark(listRef, '[role="tab"][aria-selected="true"]', [activeId, tabsKey], `tabs:${label}`);
  // what the tab shows fades in when another tab is clicked
  const shownTab = useRef(activeId);
  useLayoutEffect(() => {
    if (shownTab.current === activeId) return;
    shownTab.current = activeId;
    fadeInAfter(barRef.current);
  }, [activeId]);
  if (!tabs || tabs.length === 0) return null;
  if (screen === "phone" && tabs.length === 1) return null;      // patch-supplier-phone-compact: a lone tab repeats the page title
  const most = screen !== "computer" ? tabs.length : maxVisible;      // patch-supplier-phone-fixes
  let visible = tabs.slice(0, most);
  if (tabs.length > most && !visible.some((t) => t.id === activeId)) {
    const chosen = tabs.find((t) => t.id === activeId);
    if (chosen) visible = [...visible.slice(0, most - 1), chosen];
  }
  const shown = new Set(visible.map((t) => t.id));
  const rest = tabs.filter((t) => !shown.has(t.id));
  const pick = (id) => { setMenuOpen(false); onSelect(id); };
  const bar = (
    <div ref={barRef} data-leap-tabbar="" style={dark
      ? { position: "relative", display: "flex", alignItems: "flex-end", gap: 4, padding: "18px 0 0", background: "transparent", borderBottom: "none", flexWrap: "wrap" }
      : { display: "flex", alignItems: "center", gap: 8, padding: "18px 24px 2px", background: "transparent", borderBottom: "none", flexWrap: "wrap" }}>
      <style>{"[data-leap-tabbar] [role=tab][aria-selected=false]:hover{filter:brightness(1.3)}"}</style>{/* patch-folder-tabs: a folder lights up under the mouse */}
      <div ref={listRef} role="tablist" aria-label={label} data-leap-segments={dark ? undefined : ""} style={{ display: "flex", alignItems: "flex-end", gap: 4, flexWrap: "wrap", position: "relative" }}>
        {/* the chosen tab's raised background: one shape that slides to the tab clicked (drawn first, so the labels sit on it) */}
        {mark && dark && (
          <span aria-hidden="true" data-testid="tab-highlight" style={{
            position: "absolute", left: 0, top: 0, width: mark.w, height: mark.h, transform: `translate(${mark.x}px, ${mark.y}px)`, boxSizing: "border-box", pointerEvents: "none",
            border: "none", borderRadius: "12px 12px 0 0", background: C.canvas, boxShadow: `inset 0 3px 0 ${C.signal}`,      // patch-folder-tabs: the chosen folder slides to the tab clicked
            transition: mark.anim ? `transform ${SLIDE_MS}ms ${SLIDE_EASE}, width ${SLIDE_MS}ms ${SLIDE_EASE}` : "none",
          }} />
        )}
        {visible.map((tab) => <FolderTab key={tab.id} tab={tab} active={tab.id === activeId} onSelect={pick} marked={Boolean(dark && mark && mark.w)} dark={dark} />)}
      </div>
      {rest.length > 0 && (
        <div ref={wrapRef} style={{ position: "relative" }}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            style={{ ...body, display: "inline-flex", alignItems: "center", gap: 4, height: TAB_HEIGHT, padding: "0 14px", border: "none", background: "transparent", color: dark ? "#fff" : C.ink, fontSize: 13, fontWeight: 700, cursor: "pointer" }}
          >
            More ({rest.length}) <ChevronDown size={14} />
          </button>
          {menuOpen && (
            <div role="menu" aria-label={`More ${label}`} style={{ position: "absolute", top: "calc(100% + 4px)", insetInlineStart: 0, minWidth: 200, background: C.card, border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 8px 24px rgba(20,23,28,0.12)", padding: 6, zIndex: 30 }}>
              {rest.map((tab) => (
                <button key={tab.id} type="button" role="menuitem" onClick={() => pick(tab.id)}
                  style={{ ...body, display: "block", width: "100%", textAlign: "start", height: CONTROL_HEIGHT, padding: "0 12px", border: "none", borderRadius: 8, background: "transparent", color: C.ink, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
  if (screen === "computer") return bar;
  // patch-supplier-more-fixes: the arrows: a tap slides the tabs most of a screen that way
  const slide = (dir) => { const b = barRef.current; if (b) b.scrollBy({ left: dir * Math.max(120, b.clientWidth * 0.7), behavior: "smooth" }); };
  const fade = dark ? ["rgba(11,49,70,0)", "#0E3850"] : ["rgba(245,246,248,0)", C.canvas];
  const arrow = (side) => (
    <button type="button" data-testid={`tabs-more-${side === "l" ? "left" : "right"}`} aria-label={side === "l" ? "‹" : "›"} onClick={() => slide(side === "l" ? -1 : 1)}
      style={{ position: "absolute", [side === "l" ? "left" : "right"]: 0, top: 18, bottom: 0, width: 52, zIndex: 3, border: "none", padding: 0, cursor: "pointer", display: "flex", alignItems: "center",
        justifyContent: side === "l" ? "flex-start" : "flex-end", background: `linear-gradient(${side === "l" ? "270deg" : "90deg"}, ${fade[0]}, ${fade[1]} 55%)` }}>
      <span style={{ width: 28, height: 28, margin: "0 6px", borderRadius: "50%", background: C.signal, color: C.navy, display: "grid", placeItems: "center", boxShadow: "0 2px 6px rgba(0,0,0,0.3)" }}>
        {side === "l" ? <ChevronLeft size={16} strokeWidth={2.6} /> : <ChevronRight size={16} strokeWidth={2.6} />}
      </span>
    </button>
  );
  return <div data-leap-tabwrap="" style={{ position: "relative" }}>{bar}{edge.l && arrow("l")}{edge.r && arrow("r")}</div>;
}

/** The main tabs of the page's group (from the shell), for the header to show under itself. */
export function useGroupTabs() { return useContext(PageTabsContext); }



/**
 * The buttons inside a page that switch what is shown (All | Open | In progress | Resolved, ...): one joined strip, every button 40 px high, the
 * chosen one white with a gold line under it, the number (when there is one) in a square box. items: [{ id, label, count?, tone?, alert?, countTestId? }]
 * (tone: ink | red | blue | green | amber; alert: the box turns red while something waits). Each is a toggle button (aria-pressed); its name is its label.
 */
export function FilterButtons({ label, items, activeId, onSelect }) {
  const body = useBodyFont();
  return (
    <div role="group" aria-label={label} style={{ display: "inline-flex", flexWrap: "wrap", gap: 8 }}>
      {items.map((item, i) => {
        const active = item.id === activeId;
        const tone = TONES[item.alert ? "red" : item.tone || "ink"];
        const hasCount = item.count !== undefined && item.count !== null;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            title={hasCount ? `${item.label}: ${item.count}` : undefined}
            onClick={() => onSelect(item.id)}
            style={{
              ...body, display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: `0 ${hasCount ? 6 : 16}px 0 16px`, cursor: "pointer",
              border: `1px solid ${active ? C.signalDark : C.lineStrong}`, borderRadius: 999,
              background: active ? C.signal : C.card, boxShadow: active ? "0 1px 0 rgba(255,255,255,0.45) inset, 0 2px 4px rgba(227,159,12,0.35)" : "none",
              color: active ? C.onSignal : C.ink, fontSize: 13, fontWeight: 700, position: "relative",
            }}
          >
            {item.label}
            {hasCount && (
              <span aria-hidden="true" data-testid={item.countTestId} style={{
                minWidth: 26, height: 24, padding: "0 7px", boxSizing: "border-box", borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center",
                fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5, fontWeight: 700,
                background: item.alert ? C.red : active ? "rgba(11,49,70,0.14)" : tone.bg, color: item.alert ? "#fff" : active ? C.onSignal : tone.color,
              }}>{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** A plain button in a page's toolbar (Export, ...): the same 40 px height as everything else. */
export const toolbarButtonStyle = (disabled = false, body = {}) => ({
  ...body, display: "inline-flex", alignItems: "center", gap: 6, height: CONTROL_HEIGHT, padding: "0 16px", borderRadius: 10, border: `1px solid ${C.lineStrong}`,
  background: C.card, color: C.ink, fontSize: 13, fontWeight: 700, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
});
