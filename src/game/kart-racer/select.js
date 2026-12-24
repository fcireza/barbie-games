// The select screen of Kart Racer, one choice at a time: first the driver, then the car, then the track. Pure: where each thing is on
// the 960 x 540 canvas and what a key or a tap means; hud.js draws it and main.js applies it. The driver is chosen on the pick screen the
// games share (../pet-picker.js), which lies over the free band of the first step.
//
//   STEPS -> the steps in order. BAND -> { top, bottom } of the free band.
//   boxesOf(step) -> { steps, cards, back, next, mode, level }: what the step shows (null: not there).
//   hitSelect(step, point) -> { kind: 'step' | 'card' | 'back' | 'next' | 'mode' | 'level', i } or null.
//   RESULT -> { again, choose }: the buttons of the results.
//   moveCard(i, key, count) -> the card reached from card i of `count` with an arrow key: left and right go through all of them, up and down change the row.
export const STEPS = ['racer', 'vehicle', 'track'];
export const BAND = { top: 122, bottom: 470 };
export const CARS = 6;
export const COURSES = 9;
const COLS = 3;

// `count` cards in rows of three over the same height.
const grid = (count) => {
  const rows = count / COLS;
  const h = (310 - 10 * (rows - 1)) / rows;
  return Array.from({ length: count }, (_, i) => ({ x: 60 + (i % COLS) * 284, y: 122 + Math.floor(i / COLS) * (h + 10), w: 272, h }));
};
const steps = STEPS.map((_, i) => ({ x: 164 + i * 214, y: 70, w: 204, h: 42 }));
const cards = { vehicle: grid(CARS), track: grid(COURSES) };
const back = { x: 60, y: 446, w: 150, h: 62 };
const next = { x: 660, y: 446, w: 240, h: 62 };
const level = { x: 220, y: 446, w: 210, h: 62 };
const mode = { x: 440, y: 446, w: 210, h: 62 };
export const RESULT = { choose: { x: 40, y: 448, w: 210, h: 58 }, again: { x: 264, y: 448, w: 316, h: 58 } };
// The results of a race against the clock have their panel in the middle, so the buttons go at the sides.
export const TRIAL_RESULT = { choose: { x: 40, y: 448, w: 210, h: 58 }, again: { x: 660, y: 448, w: 260, h: 58 } };

export function boxesOf(step) {
  if (step === 'racer') return { steps, cards: null, back: null, next: null, mode: null, level: null };
  return { steps, cards: cards[step], back, next, mode: step === 'track' ? mode : null, level: step === 'track' ? level : null };
}

export const inside = (b, p) => Boolean(b) && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
export function hitSelect(step, p) {
  const boxes = boxesOf(step);
  for (const kind of ['back', 'next', 'mode', 'level']) if (inside(boxes[kind], p)) return { kind, i: 0 };
  const tabs = boxes.steps.map((b) => ({ ...b, y: b.y - 26, h: b.h + 34 })); // the finger gets more than what is drawn: 74 units, 50 px on a phone
  for (const [kind, list] of [['card', boxes.cards ?? []], ['step', tabs]]) {
    const i = list.findIndex((b) => inside(b, p));
    if (i >= 0) return { kind, i };
  }
  return null;
}

export function moveCard(i, key, count) {
  if (key === 'arrowleft') return (i + count - 1) % count;
  if (key === 'arrowright') return (i + 1) % count;
  if (key === 'arrowup') return (i + count - COLS) % count;
  if (key === 'arrowdown') return (i + COLS) % count;
  return i;
}
