// Casa de Patitas garden (S9, S11). Pure: no DOM, the clock and the random are injected. The flower bed grows with the watering can
// and is kept in the save's optional `garden` { day, water } (0..WATER_MAX; an older save reads as an empty bed). It is the
// player's, like the house: `adopt` and `reset` keep it. It gives no hearts and touches no need. The visits are not saved at all.
//
//   gardenOf(state) -> { day, water }, always sane (no valid day -> { day: null, water: 0 })
//   bedOf(state) -> { flowers: 0..BLOOMS, growing: waterings of the next flower, 0..PER_BLOOM - 1 }
//   water(state, now, { tzMin }) -> { state, ok, reason: null|'today', flowers, growing, bloomed }: once per local day (the day key
//       of logic.js); a day already watered, or one before it (a clock set back), answers 'today' with the SAME state
//   visitorOf(now, dog, tzMin) -> the dog that visits now, or null: from VISIT_FROM to VISIT_TO local, one of the two others,
//       alternating by the local day
//   skyOf(hour) -> 'day' | 'sunset' (dusk and dawn) | 'night'
//   butterflyAt(t, box, reduced) -> { x, y } inside `box`; one still place under reduced motion
//   apart(petX, guestX, gap) -> where the visitor stands (normalized floor x) to be `gap` (<= 0.5) or more from the pet: it keeps
//       its place, else its side, else the other side. APART: that distance in pet radii
//   romp(age, centre, gap) -> { pet, guest, running }: the normalized places of the two dogs `age` seconds into playing: one turn
//       round each other (ROMP_RUN_S), then side by side
import { DOGS } from '../look.js';
import { dayKey, localHour } from './logic.js';
import { isDayKey } from './gift.js';

export const BLOOMS = 7;
export const PER_BLOOM = 3;
export const WATER_MAX = BLOOMS * PER_BLOOM;
export const VISIT_FROM = 10;
export const VISIT_TO = 19;
export const APART = 1.7;
export const ROMP_RUN_S = 1.6;
export const ROMP_S = 2.8;
const DAY_MS = 24 * 3600 * 1000;

export function gardenOf(state) {
  const g = state?.garden;
  if (!g || !isDayKey(g.day) || !Number.isFinite(g.water)) return { day: null, water: 0 };
  return { day: g.day, water: Math.min(WATER_MAX, Math.max(0, Math.floor(g.water))) };
}

const bed = (n) => ({ flowers: Math.floor(n / PER_BLOOM), growing: n % PER_BLOOM });
export const bedOf = (state) => bed(gardenOf(state).water);

export function water(state, now, opts) {
  const g = gardenOf(state);
  const today = dayKey(now, opts?.tzMin);
  if (g.day !== null && g.day >= today) return { state, ok: false, reason: 'today', ...bed(g.water), bloomed: false };
  const next = Math.min(WATER_MAX, g.water + 1);
  return { state: { ...state, garden: { day: today, water: next } }, ok: true, reason: null, ...bed(next), bloomed: bed(next).flowers > bed(g.water).flowers };
}

export function visitorOf(now, dog, tzMin) {
  const h = localHour(now, tzMin);
  if (h < VISIT_FROM || h >= VISIT_TO) return null;
  const others = DOGS.filter((d) => d !== dog);
  return others[(Date.parse(dayKey(now, tzMin)) / DAY_MS) % others.length];
}

export const skyOf = (hour) => (hour >= 8 && hour < 18 ? 'day' : hour >= 21 || hour < 6 ? 'night' : 'sunset');

export function butterflyAt(t, box, reduced = false) {
  const s = reduced || !Number.isFinite(t) ? 0 : t;
  return {
    x: box.x + box.w * (0.5 + 0.34 * Math.sin(s * 0.47 + 1.9) + 0.12 * Math.sin(s * 1.31)),
    y: box.y + box.h * (0.5 + 0.3 * Math.sin(s * 0.83) + 0.14 * Math.sin(s * 2.9)),
  };
}

export function apart(petX, guestX, gap) {
  if (Math.abs(guestX - petX) >= gap - 1e-9) return guestX;
  const right = petX + gap;
  const left = petX - gap;
  if (guestX >= petX) return right <= 1 ? right : left;
  return left >= 0 ? left : right;
}

export function romp(age, centre, gap) {
  const half = gap / 2;
  const c = Math.min(1 - half, Math.max(half, centre));
  const running = age < ROMP_RUN_S;
  const a = running ? (Math.max(0, age) / ROMP_RUN_S) * Math.PI * 2 : 0;
  const x = half * Math.cos(a);
  const y = 0.45 * Math.sin(a);
  return { pet: { x: c - x, y: 0.55 + y }, guest: { x: c + x, y: 0.55 - y }, running };
}
