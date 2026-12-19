// patch-rise-motion: style A "rise & gold glow", shared by Overview, Products and Opportunities.
// patch-rise-slow: "slow & smooth": a box rises in 1.4 s, the next starts 0.22 s later (cards 0.12 s), numbers count in 2 s, the hover lift takes 0.55 s.
export const RISE_MS = 1400;
export const BOX_GAP_MS = 220;
export const CARD_GAP_MS = 120;
export const COUNT_MS = 2000;
// A box rises softly into place (700 ms); cards one after another, 60 ms apart, only those on the screen. On hover: a small lift and a thin gold
// edge with a warm glow. Nothing moves when the computer is set to reduce motion.
export function reduceMotion() {
  return typeof window === "undefined" || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function rise(el, delay = 0) {
  if (!el || !el.animate) return;
  el.animate([{ opacity: 0, transform: "translateY(18px) scale(0.98)" }, { opacity: 1, transform: "none" }], { duration: RISE_MS, delay, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" });
}

export function onScreen(el) {
  const r = el.getBoundingClientRect();
  return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

// rises the cards that are on the screen, one after another; returns how many
export function riseCards(cards, start = 0, step = CARD_GAP_MS) {
  let k = 0;
  for (const c of cards) {
    if (!onScreen(c)) continue;
    rise(c, start + k * step);
    k += 1;
  }
  return k;
}

export function hoverCss(sel) {
  return `@media (prefers-reduced-motion: no-preference){${sel}{transition:transform .55s cubic-bezier(.2,.8,.2,1),box-shadow .55s}${sel}:hover{transform:translateY(-6px);box-shadow:0 0 0 1px rgba(249,179,23,.6),0 18px 36px -10px rgba(249,179,23,.35),0 10px 24px rgba(11,49,70,.2)!important}}`;
}
