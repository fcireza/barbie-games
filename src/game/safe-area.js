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

// Reads the page buttons inside `container` and returns the strip to keep free, in canvas units.
export function measureReserve(container, canvas) {
  const lefts = ['.pause-toggle', '.fs-toggle']
    .map((selector) => container.querySelector(selector))
    .filter(Boolean)
    .map((el) => el.getBoundingClientRect().left);
  const rect = canvas.getBoundingClientRect();
  return reservedRight({
    canvasW: canvas.width,
    clientW: rect.width,
    canvasLeft: rect.left,
    buttonsLeft: lefts.length ? Math.min(...lefts) : NaN,
  });
}
