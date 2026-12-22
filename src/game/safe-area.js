// Keeps canvas HUD text clear of the page's pause and fullscreen buttons, which float over the canvas's top-right.
// No DOM at import time: reservedRight is pure; measureReserve only touches the nodes it is given.
const MAX_SHARE = 0.4; // a small phone must still have a usable HUD

// Canvas units, from the right edge, to keep free of HUD text. All inputs but canvasW are CSS pixels.
export function reservedRight({ canvasW, clientW, canvasLeft, buttonsLeft, margin = 8 }) {
  if (![canvasW, clientW, canvasLeft, buttonsLeft, margin].every(Number.isFinite) || clientW <= 0) return 0;
  if (buttonsLeft >= canvasLeft + clientW) return 0;
  const scale = canvasW / clientW;
  const covered = Math.max(0, canvasW - (buttonsLeft - canvasLeft) * scale);
  return Math.min(canvasW * MAX_SHARE, covered + margin * scale);
}

// True when the button rect really covers part of the canvas rect (both axes); touching edges do not count.
export function overlapsCanvas(button, canvas) {
  const edges = (r) => (r ? [r.left, r.top, r.right, r.bottom] : []);
  const b = edges(button);
  const c = edges(canvas);
  if (b.length !== 4 || c.length !== 4 || ![...b, ...c].every(Number.isFinite)) return false;
  return b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1];
}

// Reads the page buttons inside `container` and returns the strip to keep free, in canvas units.
// Only buttons that overlap the canvas count: in the bar above it (small screens) the reserve is 0.
export function measureReserve(container, canvas) {
  const rect = canvas.getBoundingClientRect();
  const lefts = ['.pause-toggle', '.fs-toggle']
    .map((selector) => container.querySelector(selector))
    .filter(Boolean)
    .map((el) => el.getBoundingClientRect())
    .filter((r) => overlapsCanvas(r, rect))
    .map((r) => r.left);
  return reservedRight({
    canvasW: canvas.logicalWidth ?? canvas.width, // art.js fitCanvas sharpens the backing store; the HUD stays in logical units
    clientW: rect.width,
    canvasLeft: rect.left,
    buttonsLeft: lefts.length ? Math.min(...lefts) : NaN,
  });
}

const MAX_BOTTOM_SHARE = 0.2; // the strip must never swallow the playfield

// Canvas units, from the bottom edge, to keep free of controls under the page's controls strip. Inputs but canvasH are CSS pixels.
export function reservedBottom({ canvasH, clientH, canvasTop, stripTop, margin = 6 }) {
  if (![canvasH, clientH, canvasTop, stripTop, margin].every(Number.isFinite) || clientH <= 0) return 0;
  if (stripTop >= canvasTop + clientH) return 0;
  const scale = canvasH / clientH;
  const covered = Math.max(0, canvasH - (stripTop - canvasTop) * scale);
  return Math.min(canvasH * MAX_BOTTOM_SHARE, covered + margin * scale);
}

// Reads `.game-controls` inside `container`; only a strip that overlaps the canvas counts (on small screens it sits below it).
export function measureReserveBottom(container, canvas) {
  const rect = canvas.getBoundingClientRect();
  const strip = container.querySelector('.game-controls')?.getBoundingClientRect();
  return reservedBottom({
    canvasH: canvas.logicalHeight ?? canvas.height,
    clientH: rect.height,
    canvasTop: rect.top,
    stripTop: overlapsCanvas(strip, rect) ? strip.top : NaN,
  });
}
