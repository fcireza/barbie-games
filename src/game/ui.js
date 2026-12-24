// Small pure helpers of the screens drawn on the canvas, shared by Paw Home and Style Chests (and the size of a button by Kart Racer).
import { LOGICAL_W } from './art.js';

// How many canvas units make a button of `cssPx` for the finger, on a canvas shown `clientWidth` wide.
export const controlUnits = (clientWidth, cssPx = 44) => (clientWidth > 0 ? Math.max(cssPx, (cssPx * LOGICAL_W) / clientWidth) : cssPx);

// Replaces {name} with values; unknown names stay as they are.
export const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));

// A button that asks twice: the first tap arms it for a while, the second one fires.
export function tapReset(armedUntil, now, windowMs = 3500) {
  if (armedUntil > now) return { fire: true, armedUntil: 0 };
  return { fire: false, armedUntil: now + windowMs };
}
