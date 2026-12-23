// The select screen of Kart Racer, one choice at a time: first the driver, then the car, then the track. Pure: where each thing is on
// the 960 x 540 canvas and what a key or a tap means; hud.js draws it and main.js applies it. The driver is chosen on the pick screen the
// games share (../pet-picker.js), which lies over the free band of the first step.
//
//   STEPS -> the steps in order. BAND -> { top, bottom } of the free band.
//   boxesOf(step) -> { steps, cards, back, next, mode }: what the step shows (null: not there).
//   hitSelect(step, point) -> { kind: 'step' | 'card' | 'back' | 'next' | 'mode', i } or null.
//   moveCard(i, key) -> the card reached from card i with an arrow key: left and right go through all of them, up and down change the row.
export const STEPS = ['racer', 'vehicle', 'track'];
export const BAND = { top: 122, bottom: 470 };
export const CARDS = 6;
const COLS = 3;

const grid = (i) => ({ x: 60 + (i % COLS) * 284, y: 122 + Math.floor(i / COLS) * 160, w: 272, h: 150 });
const steps = STEPS.map((_, i) => ({ x: 164 + i * 214, y: 70, w: 204, h: 42 }));
const cards = Array.from({ length: CARDS }, (_, i) => grid(i));
const back = { x: 60, y: 446, w: 200, h: 62 };
const next = { x: 628, y: 446, w: 272, h: 62 };
const mode = { x: 274, y: 446, w: 340, h: 62 };

export function boxesOf(step) {
  if (step === 'racer') return { steps, cards: null, back: null, next: null, mode: null };
  return { steps, cards, back, next, mode: step === 'track' ? mode : null };
}

const inside = (b, p) => Boolean(b) && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
export function hitSelect(step, p) {
  const boxes = boxesOf(step);
  for (const kind of ['back', 'next', 'mode']) if (inside(boxes[kind], p)) return { kind, i: 0 };
  for (const [kind, list] of [['card', boxes.cards ?? []], ['step', boxes.steps]]) {
    const i = list.findIndex((b) => inside(b, p));
    if (i >= 0) return { kind, i };
  }
  return null;
}

export function moveCard(i, key) {
  if (key === 'arrowleft') return (i + CARDS - 1) % CARDS;
  if (key === 'arrowright') return (i + 1) % CARDS;
  if (key === 'arrowup' || key === 'arrowdown') return (i + COLS) % CARDS;
  return i;
}
