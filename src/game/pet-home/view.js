// Casa de Patitas view helpers (S8-S11). Pure: no DOM, no clock; main.js draws with these rectangles and timings.
// `ts` is the minimum control size in canvas units (controlUnits: 44 CSS px at the current scale); `right` is where the HUD must
// stop (W minus the space the page buttons cover, safe-area.js measureReserve); `bottom` is the strip kept free at the bottom
// (safe-area.js measureReserveBottom). Rects are { x, y, w, h } in the 960x540 canvas.
//
//   layout({ ts, right, bottom, room }) -> everything the screen draws and touches:
//       rooms (the two room buttons 'room:sala', 'room:cocina'), hearts (counter, not a control), panel + rows (the five needs, each
//       with icon, label, bar), hint (the line under the panel), status (name, stage, mood), stage, floorY, object (the room's
//       bowl or ball, a control), pet { r, home, near, feetY, rect } (home = where it stands, near = next to the object, rect = its
//       hit box at home), reset ('Adoptar otra perrita'), toast (the message line beside it)
//   controlsOf(layout) -> [{ id, x, y, w, h }] every tappable control in focus order; hitTarget(layout, point, petX) -> id | 'pet' | null
//   petRect(layout, x) -> the pet's hit box when it stands at x
//   needTier(value) -> 'ok' (>= 60) | 'pronto' (31..59) | 'warn' (<= 30); barFill(value); warnPulse(t, reduced); roomTier(room, needs)
//   soonHint(needs, strings, asleep) -> { need, tier, text } | null; wantsRoom(intent); refuseText(strings, action, reason)
//   offlineSummary(summary, strings) -> 'Mientras no estabas: durmio 7 h, tiene hambre' | null (from logic.advance's summary)
//   petStep(acc, { down, over }, dt) -> { acc, fire, progress }: the drag-to-pet accumulator (0.9 s over the pet fires once)
//   wakeTap(armedUntil, now) / tapReset(armedUntil, now): the two-tap guards (wake a sleeping pet at night; adopt another dog)
//   nightTint(hour, reduced) -> 0..0.45 darkness of the room by the local hour
//   moveRoom, arcAt, floatAt, approach, stepCounter, wrapText, fitText, fill, controlUnits: small pure helpers
//   selectLayout, hitCard -> the pick screen (Barbie, Lula, Milo)
// Small helpers (controlUnits, fill, tapReset, approach, stepCounter) are copies of the ones in style-chests/view.js: a shared module
// would be a refactor of another game.
import { pickLayout } from '../characters/pick.js';
import { characters } from '../characters/index.js';
import { easeOutBack } from '../feel.js';
import { NEEDS, WARN_AT, MOOD_HAPPY_AT } from './data.js';

export const W = 960;
export const H = 540;
export const ROOMS = ['sala', 'cocina'];
export const ROOM_OBJECT = { sala: 'ball', cocina: 'bowl' };
export const PET_HOLD_S = 0.9; // seconds of continuous drag over the pet for one 'pet' action
export const WAKE_WINDOW_S = 4; // a second tap this soon wakes a pet that sleeps at night
export const NIGHT_DARK = 0.45;
export const SHOW_AWAY_MS = 10 * 60 * 1000; // a shorter absence is a reload: no toast
export const PULSE_HZ = 1.2; // the warn pulse: well under 3 per second

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const PAD = 20;
const GAP = 8;
const PANEL_W = 250;
const HINT_H = 34;
const ROOM_W = 140;
const HEARTS_W = 150;
const RESET_W = 220;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finite = (v, d) => (Number.isFinite(v) ? v : d);

export const controlUnits = (clientWidth, cssPx = 44) => (clientWidth > 0 ? Math.max(cssPx, (cssPx * W) / clientWidth) : cssPx);

// Replaces {name} with values; unknown names stay as they are.
export const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));

// ---- Needs: tiers, bars, pulse ----
export function needTier(value) {
  if (!Number.isFinite(value)) return 'ok';
  if (value <= WARN_AT) return 'warn';
  return value < MOOD_HAPPY_AT ? 'pronto' : 'ok';
}
export const barFill = (value) => (Number.isFinite(value) ? clamp(value / 100, 0, 1) : 0);
// 0.75..1 at PULSE_HZ; a constant 1 when motion is reduced.
export const warnPulse = (t, reduced) => (reduced || !Number.isFinite(t) ? 1 : 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(2 * Math.PI * PULSE_HZ * t)));

const lowerFirst = (s) => String(s).charAt(0).toLowerCase() + String(s).slice(1);
const lowestNeed = (needs) => NEEDS.reduce((best, n) => (needs[n] < needs[best] ? n : best), NEEDS[0]);

// The line under the panel: the lowest need when it is under 60 ('Va a tener hambre pronto') or at 30 ('Tiene hambre').
export function soonHint(needs, strings, asleep) {
  if (asleep || !needs) return null;
  const need = lowestNeed(needs);
  const tier = needTier(needs[need]);
  if (tier === 'ok') return null;
  const text = (tier === 'warn' ? strings.now : strings.soon)?.[need];
  return text ? { need, tier, text } : null;
}

const ROOM_NEED = { sala: 'play', cocina: 'food' };
const NEED_ROOM = { play: 'sala', food: 'cocina' };
export const wantsRoom = (intent) => (Object.hasOwn(NEED_ROOM, intent) ? NEED_ROOM[intent] : null);
export const roomTier = (room, needs) => (Object.hasOwn(ROOM_NEED, room) ? needTier(needs?.[ROOM_NEED[room]]) : 'ok');

// The soft toast of a refusal from logic.act (reason 'full' | 'cooldown' | 'asleep'); null for anything else.
export function refuseText(strings, action, reason) {
  const r = strings.refuse;
  if (reason === 'cooldown') return r.cooldown;
  if (reason === 'asleep') return r.asleep;
  if (reason === 'full') return r.full[action] ?? null;
  return null;
}

// ---- Away summary ----
export function offlineSummary(summary, strings) {
  if (!Number.isFinite(summary?.appliedMs) || summary.appliedMs < SHOW_AWAY_MS) return null;
  const parts = [];
  if (summary.sleptMs >= 30 * 60 * 1000) parts.push(fill(strings.sleptPart, { h: Math.max(1, Math.round(summary.sleptMs / HOUR)) }));
  const low = summary.lowest;
  const tier = needTier(summary.after?.[low]);
  const need = tier === 'warn' ? strings.now?.[low] : tier === 'pronto' ? strings.soon?.[low] : null;
  parts.push(need ? lowerFirst(need) : strings.contented);
  const days = Math.floor(summary.awayMs / DAY);
  return fill(summary.droppedMs > 0 && days >= 2 ? strings.awayLong : strings.away, { d: days, parts: parts.join(', ') });
}

// ---- Day and night ----
const smooth = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
// Darkness 0..NIGHT_DARK by the local hour (0 <= hour < 24, fractional): a smooth ramp over 21:00-23:00 and 06:00-08:00, so 22:00
// and 07:00 are the middle of each ramp; under reduced motion it is a step at exactly 22:00 and 07:00.
export function nightTint(hour, reduced = false) {
  if (!Number.isFinite(hour)) return 0;
  const h = ((hour % 24) + 24) % 24;
  if (reduced) return h >= 22 || h < 7 ? NIGHT_DARK : 0;
  if (h >= 21) return NIGHT_DARK * smooth((h - 21) / 2);
  if (h < 8) return NIGHT_DARK * (1 - smooth((h - 6) / 2));
  return 0;
}

// ---- Layout ----
export function layout({ ts, right, bottom = 0, room = 'sala' } = {}) {
  const u = Math.max(44, finite(ts, 44));
  const R = clamp(finite(right, W), 480, W);
  const B = clamp(finite(bottom, 0), 0, H * 0.2);
  const where = ROOMS.includes(room) ? room : 'sala';
  const rowY = 8;
  const roomW = Math.max(ROOM_W, u);
  const rooms = ROOMS.map((id, i) => ({ id: `room:${id}`, room: id, x: PAD + i * (roomW + GAP), y: rowY, w: roomW, h: u }));
  const hearts = { x: R - HEARTS_W, y: rowY + (u - 44) / 2, w: HEARTS_W, h: 44 };
  const top = rowY + u + 10;
  const yD = H - 10 - B - u; // the bottom row: reset button and toast
  const avail = yD - GAP - top;
  const rowH = clamp((avail - 12 - 6 - HINT_H) / NEEDS.length, 22, 34);
  const panel = { x: PAD, y: top, w: PANEL_W, h: NEEDS.length * rowH + 12 };
  const icon = Math.min(24, rowH - 4);
  const barH = Math.min(16, rowH - 10);
  const rows = NEEDS.map((need, i) => {
    const x = panel.x + 8;
    const y = panel.y + 6 + i * rowH;
    const iconRect = { x, y: y + (rowH - icon) / 2, w: icon, h: icon };
    const label = { x: x + icon + 6, y, w: 64, h: rowH };
    const barX = label.x + label.w + 6;
    return { need, x, y, w: PANEL_W - 16, h: rowH, icon: iconRect, label, bar: { x: barX, y: y + (rowH - barH) / 2, w: panel.x + PANEL_W - 8 - barX, h: barH } };
  });
  const hint = { x: PAD, y: panel.y + panel.h + 6, w: PANEL_W, h: HINT_H };
  const sx = PAD + PANEL_W + 20;
  const stage = { x: sx, y: top, w: R - sx, h: yD - GAP - top };
  const status = { x: stage.x, y: stage.y, w: stage.w, h: 28 };
  const floorY = stage.y + stage.h - 8;
  const objS = Math.max(u, 88);
  const kitchen = where === 'cocina';
  const object = { id: ROOM_OBJECT[where], x: kitchen ? stage.x : stage.x + stage.w - objS, y: floorY - objS, w: objS, h: objS };
  const restX0 = stage.x + (kitchen ? objS + GAP : 0);
  const restX1 = stage.x + stage.w - (kitchen ? 0 : objS + GAP);
  const feetY = floorY - 6;
  const r = clamp(Math.min((feetY - (status.y + status.h + 6)) / 2.45, (restX1 - restX0) / 1.9, 130), 20, 130);
  const half = 0.95 * r;
  const home = (restX0 + restX1) / 2;
  const near = kitchen ? restX0 + half : restX1 - half;
  const pet = { r, home, near, feetY, rect: { x: home - half, y: feetY - 2.3 * r, w: 2 * half, h: 2.35 * r } };
  const reset = { id: 'reset', x: PAD, y: yD, w: RESET_W, h: u };
  const toastX = PAD + RESET_W + 12;
  const toast = { x: toastX, y: yD, w: R - toastX, h: u };
  return { ts: u, right: R, bottom: B, room: where, rooms, hearts, panel, rows, hint, status, stage, floorY, object, pet, reset, toast };
}

const rect = ({ id, x, y, w, h }) => ({ id, x, y, w, h });
export const controlsOf = (l) => [...l.rooms.map(rect), rect(l.object), rect(l.reset)];
export const petRect = (l, x = l.pet.home) => ({ ...l.pet.rect, x: x - l.pet.rect.w / 2 });

const within = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
// A control wins over the pet; `petX` is where the pet stands now (it walks to the bowl and the ball).
export function hitTarget(l, point, petX = l.pet.home) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const list = controlsOf(l);
  for (let i = list.length - 1; i >= 0; i -= 1) if (within(list[i], point)) return list[i].id;
  return within(petRect(l, finite(petX, l.pet.home)), point) ? 'pet' : null;
}

export function moveRoom(room, dir) {
  const i = Math.max(0, ROOMS.indexOf(room));
  const step = dir > 0 ? 1 : dir < 0 ? -1 : 0;
  return ROOMS[clamp(i + step, 0, ROOMS.length - 1)];
}

// ---- Petting by dragging ----
// acc = { t, done }. The drag must be continuous (button down AND over the pet): leaving or releasing starts over; one drag fires once.
export function petStep(acc, { down, over }, dt, hold = PET_HOLD_S) {
  if (!down || !over) return { acc: { t: 0, done: false }, fire: false, progress: 0 };
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const t = finite(acc?.t, 0) + step;
  if (acc?.done) return { acc: { t, done: true }, fire: false, progress: 1 };
  if (t + 1e-9 >= hold) return { acc: { t, done: true }, fire: true, progress: 1 };
  return { acc: { t, done: false }, fire: false, progress: t / hold };
}

// ---- Two-tap guards (times in seconds of the screen clock; tapReset in ms like the other games) ----
export function wakeTap(armedUntil, now, windowS = WAKE_WINDOW_S) {
  if (Number.isFinite(armedUntil) && armedUntil > now) return { wake: true, armedUntil: 0 };
  return { wake: false, armedUntil: now + windowS };
}
export function tapReset(armedUntil, now, windowMs = 3500) {
  if (armedUntil > now) return { fire: true, armedUntil: 0 };
  return { fire: false, armedUntil: now + windowMs };
}

// ---- Small reducers ----
export const approach = (shown, target, dt, k) => (Number.isFinite(target) ? shown + (target - shown) * (1 - Math.exp(-k * Math.max(0, dt))) : shown);
// Counts up at `rate` per second; a lower target is shown at once.
export const stepCounter = (shown, target, dt, rate) => (target <= shown ? target : Math.min(target, shown + rate * Math.max(0, dt)));

// A ball thrown from `from` to `to`, `lift` units above the straight line at the middle.
export function arcAt(t, dur, from, to, lift) {
  const k = dur > 0 ? clamp(finite(t, 0) / dur, 0, 1) : 1;
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - 4 * lift * k * (1 - k) };
}

// The floating '+1': fades out, rises with an overshoot unless motion is reduced.
export function floatAt(age, life, reduced) {
  const k = clamp(age / life, 0, 1);
  return { alpha: Math.max(0, 1 - k * k), rise: reduced ? 0 : easeOutBack(Math.min(1, k * 2)) * 30 };
}

// ---- Text ----
export const estimateTextWidth = (text, size) => 0.62 * size * (text === undefined || text === null ? 0 : String(text).length);
export function wrapText(text, width, size) {
  const lines = [];
  let line = '';
  for (const word of String(text ?? '').split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && estimateTextWidth(next, size) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
// The largest font (max..min) whose wrapped lines fit the box; at `min` whatever wraps.
export function fitText(text, width, height, max = 18, min = 11) {
  let size = max;
  for (; size > min; size -= 1) {
    const lines = wrapText(text, width, size);
    if (lines.length * size * 1.2 <= height) return { lines, size };
  }
  return { lines: wrapText(text, width, min), size: min };
}

// ---- Pick screen ----
export const selectLayout = () => pickLayout(characters.list({ role: 'player' }), { x: 60, y: 120, w: 840, h: 340, gap: 30 });
export function hitCard(cards, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return cards.find((c) => within(c, point))?.id ?? null;
}
