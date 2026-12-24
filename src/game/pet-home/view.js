// Casa de Patitas view helpers (S8-S11). Pure: no DOM, no clock; main.js draws with these rectangles and timings.
// `ts` is the minimum control size in canvas units (controlUnits: 44 CSS px at the current scale); `right` is where the HUD must
// stop (W minus the space the page buttons cover, safe-area.js measureReserve); `bottom` is the strip kept free at the bottom
// (safe-area.js measureReserveBottom). Rects are { x, y, w, h } in the 960x540 canvas.
//
//   layout({ ts, right, bottom, room, gift }) -> everything the screen draws and touches:
//       rooms (the five room buttons 'room:sala', 'room:cocina', 'room:bano', 'room:dormitorio', 'room:jardin': icon buttons, square
//       (ts) unless `labels` is true, when each is ROOM_LABEL_W wide or more and shows its name; only where five of ts cannot stand in
//       one row (ts >= 118 beside the widest page buttons) they are narrower, never lower), hearts (counter, not a control: right
//       end of the bar row, or under the bar when the buttons leave no room for it), panel + rows (the five needs, each with icon, label,
//       bar), hint (the line under the panel), status (name, stage, mood), stage, floorY, object (the room's ball, bowl, sponge,
//       lamp or watering can, a control), pet { r, home, near, feetY, rect } (home = where it stands, near = next to the object, rect = its hit
//       box at home), reset ('Adoptar otra perrita'), toast (the message line beside it), jar (the treat jar of the tricks, >= ts, only
//       in the Sala, else null: on the free left side of the floor; above the ball when she would have to shrink for it; at the top
//       left, beside the status plate, when neither fits). In the Jardín pet.r is small enough for two dogs side by side.
//   trickLayout(layout) -> { panel, items [{ id 'trick:<id>', trick, x, y, w, h }] } the three trick buttons, under the status plate;
//       hitTricks(tl, point) -> an item id | 'panel' | null
//   (the shop button 'shop': a bag icon, ts x ts, next to the hearts counter: left of it on the bar row; when the hearts sit under the bar,
//       right of them when the left column still fits, else in the bottom row after the reset button)
//   (the speaker 'sound' (mute), ts x ts, same logic as the shop button: left of it on the bar row when the room buttons leave the room,
//       else right of the shop button under the bar, else in the bottom row after the reset button (which then gives up width, never below
//       ts, so the toast keeps MIN_TOAST_W); Sala-side keys: M toggles it, main.js draws it and sound.js owns the mute)
//   (the gift button 'gift' (the daily present, gift.js), ts x ts, only when `gift` is true (the gift is ready; otherwise `layout.gift` is
//       null and nothing else changes): on the bar row it sits left of the speaker (or of the shop button when the speaker has no place
//       there), under the bar right of the speaker when the left column still fits, else in the bottom row after the other buttons (the
//       reset button gives up width first, down to ts, then the toast; the bottom row's gap is 6 instead of 12 when a very large ts would
//       otherwise push it past the page buttons). It never moves the room bar, the hearts, the panel, the hint or the stage; the shop
//       button only moves when it is itself in the bottom row, and the speaker and the toast only in the bottom row.)
//   shopLayout(layout, count = 3) -> the hearts shop panel: { panel (the stage, taller only when the touch targets need it), cols (3, or
//       2 with a 2 x 2 grid), title (null in the grid), close, items [{ id 'buy:<i>', i, x, y, w, h, art, label, status }], note }; every
//       control is >= ts and inside the panel, which never touches the room bar, the shop button (except the one pushed into the bottom row),
//       the hearts, the needs panel or the hint. shopControlsOf(sl) -> the controls in focus order (the items, then 'shop-close');
//       hitShop(sl, point) -> a control id | 'panel' | null
//   decorRects(layout) -> { [id]: rect } where each of the room's three props is drawn: 'wall' ones on the wall above her floor (two
//       slots, clear of the room object), the 'floor' one in the margin beside her walking area, the 'flat' rug on it; never over a control,
//       the status plate, or (the wall and floor ones) floorRect
//   goalHint(state, strings, reach = GOAL_REACH) -> the line for the closed shop: 'Meta: Planta (te faltan 3)' | null (nothing within reach)
//   dropCounter(shown, target, dt, rate) -> the hearts counter ticking DOWN after a purchase (a higher target shows at once)
//   controlsOf(layout) -> [{ id, x, y, w, h }] every tappable control in focus order; hitTarget(layout, point, petX, petY) -> id | 'pet' |
//       null (petX, petY: where her paws are NOW: she walks, so the hit box follows her; both default to her home)
//   petRect(layout, x, feetY) -> the pet's hit box when her paws are at (x, feetY)
//   floorRect(layout) -> { x, y, w, h }: the canvas rectangle her PAWS may stand on (behavior.js walks inside it, normalized 0..1):
//       between the object's side and the far wall (her whole body stays on the stage), as deep as the head still clears the status
//       plate (at most half a pet radius); disjoint from the bar, the panel, the hint, the status plate and the bottom row;
//       its bottom edge is the front line (pet.feetY), so (home.x, 1) is where she always stood
//   floorSpots(layout) -> the normalized places she waits at: { home, bowl, ball, sponge, lamp, can } (an object not in this room: null;
//       sponge is the tub spot: in the Baño she stays in the tub); toFloor(rect, point) / fromFloor(rect, n): canvas <-> normalized
//   needTier(value) -> 'ok' (>= 60) | 'pronto' (31..59) | 'warn' (<= 30); barFill(value); warnPulse(t, reduced)
//   roomTier(room, needs) -> the worst tier of the needs that live in the room (Sala: play and love, Cocina: food, Baño: clean,
//       Dormitorio: sleep): the attention dot of the room button; wantsRoom(intent) -> the room a need is looked after in
//   soonHint(needs, strings, asleep) -> { need, tier, text } | null; refuseText(strings, action, reason) (action feed|play|pet|wash|nap)
//   offlineSummary(summary, strings) -> 'Mientras no estabas: durmio 7 h, tiene hambre' | null (from logic.advance's summary)
//   petStep(acc, { down, over }, dt) -> { acc, fire, progress }: the drag-to-pet accumulator (0.9 s over the pet fires once)
//   scrubStep(acc, { down, over }, dt): the same accumulator for the sponge (SCRUB_HOLD_S 1.5 s); pressStep(acc, now) -> { acc, fire,
//       progress }: the keyboard way (SCRUB_PRESSES presses, each within SCRUB_PRESS_WINDOW_S of the last, fire once)
//   stepBubbles({ list, carry, nextId }, dt, { rate, area, rand }) -> the same shape: a BUBBLE_MAX-bounded list of soap bubbles that
//       rise and expire; staticBubbles(area) -> the three still bubbles of reduced motion
//   sleepLine(ms, strings) -> 'Durmiendo: despierta en ~4 h' | null (ms from logic.wakesIn); roomDark(room, hour, asleep, reduced)
//       -> 0..NIGHT_DARK: the night tint, plus SLEEP_DARK in the Dormitorio of a sleeping pet
//   wakeTap(armedUntil, now) / tapReset(armedUntil, now): the two-tap guards (wake a sleeping pet at night; adopt another dog)
//   nightTint(hour, reduced) -> 0..0.45 darkness of the room by the local hour
//   moveRoom, arcAt, floatAt, approach, stepCounter, wrapText, fitText, fill, controlUnits: small pure helpers
//   selectLayout(h), hitCard -> the three cards of the pick screen (Barbie, Lula, Milo)
//   pickScreen({ ts, right, bottom, cancel }) -> { cards, cancel: rect | null, hint }: the pick screen; `cancel` (true when a pet
//       already lives in the house: 'Volver', id 'cancel', >= ts) sits bottom left, the hint line beside it; hitPick(screen, point)
//       -> 'cancel' | a dog id | null
// Small helpers (controlUnits, fill, tapReset, approach, stepCounter) are copies of the ones in style-chests/view.js: a shared module
// would be a refactor of another game.
import { pickLayout } from '../characters/pick.js';
import { characters } from '../characters/index.js';
import { easeOutBack } from '../feel.js';
import { NEEDS, WARN_AT, MOOD_HAPPY_AT } from './data.js';
import { CATALOG, nextGoal, missing } from './shop.js';
import { TRICKS } from './tricks.js';

export const W = 960;
export const H = 540;
export const ROOMS = ['sala', 'cocina', 'bano', 'dormitorio', 'jardin'];
export const ROOM_OBJECT = { sala: 'ball', cocina: 'bowl', bano: 'sponge', dormitorio: 'lamp', jardin: 'can' };
export const PET_HOLD_S = 0.9; // seconds of continuous drag over the pet for one 'pet' action
export const SCRUB_HOLD_S = 1.5; // seconds of continuous scrubbing with the sponge for one 'wash'
export const SCRUB_PRESSES = 3; // key presses (Enter or Space) for one 'wash'
export const SCRUB_PRESS_WINDOW_S = 1.2; // the longest pause between those presses
export const BUBBLE_MAX = 24;
export const SLEEP_DARK = 0.3; // how much a sleeping pet dims the Dormitorio by day
export const WAKE_WINDOW_S = 4; // a second tap this soon wakes a pet that sleeps at night
export const NIGHT_DARK = 0.45;
export const SHOW_AWAY_MS = 10 * 60 * 1000; // a shorter absence is a reload: no toast
export const PULSE_HZ = 1.2; // the warn pulse: well under 3 per second
export const GOAL_REACH = 5; // the hint shows the next item once it is this many hearts away (about half a day) or already affordable

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const PAD = 20;
const GAP = 8;
const PANEL_W = 250;
const HINT_H = 34;
const JAR_S = 80;
const HINT_TALL = 46; // two lines of 18 units, when the column has the height
export const ROOM_LABEL_W = 116; // a room button this wide or more shows its name (ts 44 + 72: the icon and the name)
const TIGHT_GAP = 4; // between room buttons that cannot all be ts wide
const ROOM_LABEL_EXTRA = ROOM_LABEL_W - 44;
const HEARTS_W = 150;
const RESET_W = 220;
const MIN_TOAST_W = 72; // the toast keeps at least this much of the bottom row
const NEED_LEFT = 5 * 22 + 12 + 6 + HINT_H; // the least height the needs panel and the hint need under the hearts row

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

const ROOM_NEEDS = { sala: ['play', 'love'], cocina: ['food'], bano: ['clean'], dormitorio: ['sleep'] };
const NEED_ROOM = { play: 'sala', food: 'cocina', clean: 'bano', sleep: 'dormitorio' }; // where she walks to when she asks for it
const TIER_RANK = { ok: 0, pronto: 1, warn: 2 };
export const wantsRoom = (intent) => (Object.hasOwn(NEED_ROOM, intent) ? NEED_ROOM[intent] : null);
export function roomTier(room, needs) {
  if (!Object.hasOwn(ROOM_NEEDS, room)) return 'ok';
  return ROOM_NEEDS[room].map((n) => needTier(needs?.[n])).reduce((a, b) => (TIER_RANK[b] > TIER_RANK[a] ? b : a), 'ok');
}

// The soft toast of a refusal from logic.act or logic.canNap (reason 'full' | 'cooldown' | 'asleep'); null for anything else.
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

// The dark of a room: the night tint, and a sleeping pet dims the Dormitorio (curtains drawn) even by day.
export const roomDark = (room, hour, asleep, reduced = false) => Math.max(nightTint(hour, reduced), room === 'dormitorio' && asleep ? SLEEP_DARK : 0);

// 'Durmiendo: despierta en ~4 h' from logic.wakesIn (ms); minutes (rounded up to 5) under an hour; null for a bad number.
export function sleepLine(ms, strings) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  const minutes = Math.max(1, Math.ceil(ms / 300000) * 5);
  if (minutes < 60) return fill(strings.sleepingMin, { m: minutes });
  return fill(strings.sleeping, { h: Math.max(1, Math.round(ms / HOUR)) });
}

// ---- Layout ----
export function layout({ ts, right, bottom = 0, room = 'sala', gift = false } = {}) {
  const u = Math.max(44, finite(ts, 44));
  const R = clamp(finite(right, W), 480, W);
  const B = clamp(finite(bottom, 0), 0, H * 0.2);
  const where = ROOMS.includes(room) ? room : 'sala';
  const rowY = 8;
  // The bar: four icon buttons (square, ts) that grow to ROOM_LABEL_W and show their name when the row is wide enough. The hearts
  // counter takes the right end of the same row; when the four buttons leave no room for it, it sits under the bar instead.
  const n = ROOMS.length;
  const iconsW = n * u + (n - 1) * GAP;
  const tight = iconsW > R - PAD;
  const barGap = tight ? TIGHT_GAP : GAP;
  const sameRowAvail = R - HEARTS_W - u - 3 * GAP - PAD; // the shop button sits between the room buttons and the hearts
  const heartsOnRow = iconsW <= sameRowAvail;
  const labelW = u + ROOM_LABEL_EXTRA;
  const labels = n * labelW + (n - 1) * GAP <= (heartsOnRow ? sameRowAvail : R - PAD);
  const roomW = labels ? labelW : tight ? Math.min(u, Math.floor((R - PAD - (n - 1) * barGap) / n)) : u;
  const rooms = ROOMS.map((id, i) => ({ id: `room:${id}`, room: id, x: PAD + i * (roomW + barGap), y: rowY, w: roomW, h: u }));
  const stageTop = rowY + u + 10;
  const yD = H - 10 - B - u; // the bottom row: reset button, the shop button when it has no place above, and the toast
  const sx = PAD + PANEL_W + 20;
  let hearts;
  let shop;
  let sound = null; // the speaker (mute): left of the shop button on the bar, right of it under the bar, else in the bottom row
  let shopBottom = false;
  let giftRect = null; // the daily gift (only when ready): placed like the speaker, after it
  let top; // where the left column (panel, hint) starts
  if (heartsOnRow) {
    hearts = { x: R - HEARTS_W, y: rowY + (u - 44) / 2, w: HEARTS_W, h: 44 };
    shop = { id: 'shop', x: hearts.x - GAP - u, y: rowY, w: u, h: u };
    const sx0 = shop.x - GAP - u;
    if (PAD + n * roomW + (n - 1) * GAP + GAP <= sx0) sound = { id: 'sound', x: sx0, y: rowY, w: u, h: u };
    const gx = (sound ?? shop).x - GAP - u;
    if (gift && PAD + n * roomW + (n - 1) * GAP + GAP <= gx) giftRect = { id: 'gift', x: gx, y: rowY, w: u, h: u };
    top = stageTop;
  } else {
    const row2 = rowY + u + GAP;
    const rowH = Math.max(44, u);
    const beside = PAD + HEARTS_W + GAP;
    if (row2 + rowH + 10 + NEED_LEFT <= yD - GAP && beside + u <= sx - GAP) { // the shop button beside the hearts, under the bar
      hearts = { x: PAD, y: row2 + (rowH - 44) / 2, w: HEARTS_W, h: 44 };
      shop = { id: 'shop', x: beside, y: row2, w: u, h: u };
      if (beside + u + GAP + u <= sx - GAP) sound = { id: 'sound', x: beside + u + GAP, y: row2, w: u, h: u };
      const gx = (sound ?? shop).x + u + GAP;
      if (gift && sound && gx + u <= sx - GAP) giftRect = { id: 'gift', x: gx, y: row2, w: u, h: u };
      top = row2 + rowH + 10;
    } else { // too tall for that (a big ts): the button joins the bottom row, after the reset button
      hearts = { x: PAD, y: row2, w: HEARTS_W, h: 44 };
      shopBottom = true;
      top = hearts.y + hearts.h + 10;
    }
  }
  // The bottom row: the reset button, then the shop button and the speaker when they have no place above, then the toast (>= MIN_TOAST_W:
  // the reset button gives up width, down to ts, before the toast does).
  const giftBottom = gift && !giftRect;
  const inBottom = (shopBottom ? 1 : 0) + (sound ? 0 : 1) + (giftBottom ? 1 : 0);
  // the gap of the bottom row is 12; when the gift joins it and the buttons would pass the page buttons (a very large ts), it is 6
  const bg = giftBottom && PAD + u + 12 + inBottom * (u + 12) - 12 > R ? 6 : 12;
  const resetW = Math.max(u, Math.min(RESET_W, R - PAD - bg - inBottom * (u + bg) - MIN_TOAST_W));
  let toastX = PAD + resetW + bg;
  if (shopBottom) {
    shop = { id: 'shop', x: toastX, y: yD, w: u, h: u };
    toastX = shop.x + u + bg;
  }
  if (!sound) {
    sound = { id: 'sound', x: toastX, y: yD, w: u, h: u };
    toastX = sound.x + u + bg;
  }
  if (giftBottom) {
    giftRect = { id: 'gift', x: toastX, y: yD, w: u, h: u };
    toastX = giftRect.x + u + bg;
  }
  const avail = yD - GAP - top;
  const hintH = clamp(avail - 12 - 6 - NEEDS.length * 26, HINT_H, HINT_TALL);
  const rowH = clamp((avail - 12 - 6 - hintH) / NEEDS.length, 22, 34);
  const panel = { x: PAD, y: top, w: PANEL_W, h: NEEDS.length * rowH + 12 };
  const icon = Math.min(24, rowH - 4);
  const barH = Math.min(16, rowH - 10);
  const rows = NEEDS.map((need, i) => {
    const x = panel.x + 8;
    const y = panel.y + 6 + i * rowH;
    const iconRect = { x, y: y + (rowH - icon) / 2, w: icon, h: icon };
    const label = { x: x + icon + 6, y, w: 74, h: rowH };
    const barX = label.x + label.w + 6;
    return { need, x, y, w: PANEL_W - 16, h: rowH, icon: iconRect, label, bar: { x: barX, y: y + (rowH - barH) / 2, w: panel.x + PANEL_W - 8 - barX, h: barH } };
  });
  const hint = { x: PAD, y: panel.y + panel.h + 6, w: PANEL_W, h: hintH };
  const stage = { x: sx, y: stageTop, w: R - sx, h: yD - GAP - stageTop };
  let status = { x: stage.x, y: stage.y, w: stage.w, h: 28 };
  const floorY = stage.y + stage.h - 8;
  const objS = Math.max(u, 88);
  const kitchen = where === 'cocina';
  const object = { id: ROOM_OBJECT[where], x: kitchen ? stage.x : stage.x + stage.w - objS, y: floorY - objS, w: objS, h: objS };
  const restX0 = stage.x + (kitchen ? objS + GAP : 0);
  const restX1 = stage.x + stage.w - (kitchen ? 0 : objS + GAP);
  const feetY = floorY - 6;
  // (the width bound leaves room to walk: a pet that fills the whole resting width could not take a step)
  let r = clamp(Math.min((feetY - (status.y + status.h + 6)) / 2.45, (restX1 - restX0) / 2.4, 130), 20, 130);
  // two dogs side by side (garden.js APART), and small enough to leave the flower bed in view
  if (where === 'jardin') r = Math.min(r, (restX1 - restX0) / 5.4, Math.max(40, (restX1 - restX0) / 5.8));
  let jar = null;
  let walkX0 = restX0; // where her walk starts: the jar on the floor keeps its own corner
  if (where === 'sala') {
    const s = Math.max(u, JAR_S);
    const above = object.y - GAP - s;
    const clear = stage.x + s + GAP;
    if (restX1 - clear >= 2.8 * r) {
      jar = { id: 'jar', x: stage.x, y: floorY - s, w: s, h: s };
      walkX0 = clear;
    } else if (above >= status.y + status.h + 6) jar = { id: 'jar', x: stage.x + stage.w - s, y: above, w: s, h: s };
    else {
      jar = { id: 'jar', x: stage.x, y: stage.y, w: s, h: s };
      status = { ...status, x: stage.x + s + GAP, w: stage.w - s - GAP };
      r = Math.min(r, (feetY - (jar.y + s)) / 2.45);
    }
  }
  const half = 0.95 * r;
  const home = (walkX0 + restX1) / 2;
  const near = kitchen ? restX0 + half : restX1 - half;
  const pet = { r, home, near, feetY, walk: [walkX0 + half, restX1 - half], rect: { x: home - half, y: feetY - 2.3 * r, w: 2 * half, h: 2.35 * r } };
  const reset = { id: 'reset', x: PAD, y: yD, w: resetW, h: u };
  const toast = { x: toastX, y: yD, w: R - toastX, h: u };
  return { ts: u, right: R, bottom: B, room: where, rooms, labels, hearts, shop, sound, gift: giftRect, panel, rows, hint, status, stage, floorY, object, jar, pet, reset, toast };
}

const rect = ({ id, x, y, w, h }) => ({ id, x, y, w, h });
export const controlsOf = (l) => [...l.rooms.map(rect), rect(l.shop), rect(l.sound), ...(l.gift ? [rect(l.gift)] : []), rect(l.object), ...(l.jar ? [rect(l.jar)] : []), rect(l.reset)];
export const petRect = (l, x = l.pet.home, feetY = l.pet.feetY) => ({ ...l.pet.rect, x: x - l.pet.rect.w / 2, y: l.pet.rect.y + (feetY - l.pet.feetY) });

// Where her paws may stand (see the header): normalized x 0..1 spans `pet.walk`, y 1 is the front line (feetY), y 0 the back.
export function floorRect(l) {
  const { r, feetY, walk } = l.pet;
  const x0 = Math.min(walk[0], walk[1]);
  const jarAbove = l.jar && l.jar.y === l.stage.y; // the jar at the top left
  const headClear = Math.max(l.status.y + l.status.h + 6, jarAbove ? l.jar.y + l.jar.h : 0) + 2.3 * r; // the lowest her paws go back so the head clears the status plate
  const depth = clamp(feetY - headClear, 0, 0.5 * r);
  return { x: x0, y: feetY - depth, w: Math.max(0, walk[1] - walk[0]), h: depth };
}
export const toFloor = (f, p) => ({ x: f.w > 0 ? (p.x - f.x) / f.w : 0.5, y: f.h > 0 ? (p.y - f.y) / f.h : 1 });
export const fromFloor = (f, n) => ({ x: f.x + n.x * f.w, y: f.y + n.y * f.h });
// The normalized places she waits at. The bowl, the ball and the lamp are 'near' (next to the object); the tub is 'home'.
export function floorSpots(l) {
  const f = floorRect(l);
  const home = toFloor(f, { x: l.pet.home, y: l.pet.feetY });
  const near = toFloor(f, { x: l.pet.near, y: l.pet.feetY });
  return {
    home,
    bowl: l.room === 'cocina' ? near : null,
    ball: l.room === 'sala' ? near : null,
    sponge: l.room === 'bano' ? home : null,
    lamp: l.room === 'dormitorio' ? near : null,
    can: l.room === 'jardin' ? near : null,
  };
}

const within = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
// A control wins over the pet; (petX, petY) is where her paws are now (she walks: the hit box goes with her).
export function hitTarget(l, point, petX = l.pet.home, petY = l.pet.feetY) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const list = controlsOf(l);
  for (let i = list.length - 1; i >= 0; i -= 1) if (within(list[i], point)) return list[i].id;
  return within(petRect(l, finite(petX, l.pet.home), finite(petY, l.pet.feetY)), point) ? 'pet' : null;
}

// ---- The hearts shop panel (modal, over the stage) ----
// Three item cells in a row under a header (title and close), or, when the stage is too narrow for three cells, a 2 x 2 grid (the fourth
// cell is the close button). Every control is >= ts; the panel is the stage, and grows downward only as far as the touch targets need.
const SHOP_PAD = 10;
const SHOP_GAP = 8;
const SHOP_NOTE_H = 28;
export function shopLayout(l, count = 3) {
  const u = l.ts;
  const s = l.stage;
  const n = Math.max(1, Math.min(3, Math.floor(finite(count, 3))));
  const cellMinW = Math.max(u, 100);
  const cellMinH = Math.max(u, 110);
  const cols3 = s.w - 2 * SHOP_PAD >= n * cellMinW + (n - 1) * SHOP_GAP;
  const pad = cols3 ? SHOP_PAD : 6; // the grid is tight on a phone: its margins shrink so that two cells of ts fit
  const gap = cols3 ? SHOP_GAP : 6;
  const innerW = s.w - 2 * pad;
  const cols = cols3 ? n : 2;
  const grid = cols3 ? 1 : Math.ceil((n + 1) / 2); // the grid also holds the close button
  const header = cols3 ? u + gap : 0;
  const chrome = 2 * pad + header + (grid - 1) * gap + gap + SHOP_NOTE_H;
  const h = Math.min(Math.max(s.h, chrome + grid * cellMinH), H - l.bottom - s.y);
  const panel = { x: s.x, y: s.y, w: s.w, h };
  const cellH = Math.min(190, Math.floor((h - chrome) / grid));
  const cellW = (innerW - (cols - 1) * gap) / cols;
  const x0 = panel.x + pad;
  const y0 = panel.y + pad + header;
  const cell = (k) => ({ x: x0 + (k % cols) * (cellW + gap), y: y0 + Math.floor(k / cols) * (cellH + gap), w: cellW, h: cellH });
  const items = Array.from({ length: n }, (_, i) => {
    const c = cell(i);
    const labelH = 22;
    const statusH = 26;
    const art = { x: c.x + 6, y: c.y + 6, w: c.w - 12, h: c.h - 6 - labelH - statusH - 4 };
    return { id: `buy:${i}`, i, ...c, art, label: { x: c.x + 2, y: art.y + art.h, w: c.w - 4, h: labelH }, status: { x: c.x + 2, y: art.y + art.h + labelH, w: c.w - 4, h: statusH } };
  });
  let title = null;
  let close;
  if (cols3) {
    close = { id: 'shop-close', x: panel.x + panel.w - pad - u, y: panel.y + pad, w: u, h: u };
    title = { x: x0, y: panel.y + pad, w: innerW - u - gap, h: u };
  } else {
    const c = cell(n);
    close = { id: 'shop-close', x: c.x, y: c.y, w: Math.min(c.w, Math.max(u, 120)), h: Math.min(c.h, Math.max(u, 56)) };
  }
  const note = { x: x0, y: panel.y + h - pad - SHOP_NOTE_H, w: innerW, h: SHOP_NOTE_H };
  return { panel, cols, title, close, items, note };
}
export const shopControlsOf = (sl) => [...sl.items.map(rect), rect(sl.close)];
export function hitShop(sl, point) {
  if (!sl || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const list = shopControlsOf(sl);
  for (let i = list.length - 1; i >= 0; i -= 1) if (within(list[i], point)) return list[i].id;
  return within(sl.panel, point) ? 'panel' : null;
}

// ---- The three trick buttons (under the status plate): a row, or a 2 x 2 grid on a narrow stage ----
export function trickLayout(l) {
  const u = l.ts;
  const S = l.stage;
  const cols = S.w >= 3 * Math.max(u, 110) + 4 * GAP ? 3 : 2;
  const rows = Math.ceil(TRICKS.length / cols);
  const y0 = l.status.y + l.status.h + GAP;
  const w = Math.min(180, (S.w - (cols + 1) * GAP) / cols);
  const h = Math.min(Math.max(u, 120), Math.floor((H - l.bottom - y0 - rows * GAP) / rows));
  const panelW = cols * w + (cols + 1) * GAP;
  const panel = { x: S.x + (S.w - panelW) / 2, y: y0 - GAP, w: panelW, h: rows * (h + GAP) + GAP };
  const items = TRICKS.map((trick, i) => ({ id: `trick:${trick}`, trick, x: panel.x + GAP + (i % cols) * (w + GAP), y: y0 + Math.floor(i / cols) * (h + GAP), w, h }));
  return { panel, items };
}
export function hitTricks(tl, point) {
  if (!tl || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return tl.items.find((c) => within(c, point))?.id ?? (within(tl.panel, point) ? 'panel' : null);
}

// ---- Decor: where each prop of the room is drawn (see the header) ----
export function decorRects(l) {
  const items = CATALOG.filter((it) => it.room === l.room);
  const f = floorRect(l);
  const { r, feetY } = l.pet;
  const S = l.stage;
  const kitchen = l.room === 'cocina';
  const side = l.object.w + GAP; // the room object lives at the bottom of one side: wall props keep out of its column
  const wx0 = S.x + (kitchen ? side : 0) + 4;
  const wx1 = S.x + S.w - (kitchen ? 0 : side) - 4;
  const wy0 = l.status.y + l.status.h + 6;
  const wy1 = f.y - 6;
  const slotW = Math.max(0, (wx1 - wx0 - GAP) / 2);
  const out = {};
  const stands = items.find((it) => it.kind === 'floor');
  if (stands) { // the one prop that stands on the floor, in the margin beside her walking area
    const m0 = kitchen ? f.x + f.w + 4 : l.jar && l.jar.x === S.x && l.jar.y > S.y ? l.jar.x + l.jar.w + 4 : S.x + 4;
    const m1 = kitchen ? S.x + S.w - 4 : f.x - 4;
    const w = Math.max(0, Math.min(m1 - m0, 0.9 * r));
    const h = w * 1.15;
    out[stands.id] = { x: m0 + (m1 - m0 - w) / 2, y: feetY + 4 - h, w, h };
  }
  let wall = 0;
  for (const it of items) {
    if (it.kind === 'wall') {
      const w = Math.min(slotW, 150);
      const x = wx0 + wall * (slotW + GAP) + (slotW - w) / 2;
      let bottom = wy1;
      let top = wy0;
      const under = (o) => o && x < o.x + o.w + 4 && o.x < x + w + 4;
      for (const o of [stands && out[stands.id], l.jar]) {
        if (!under(o)) continue;
        if (o === l.jar && o.y === S.y) top = Math.max(top, o.y + o.h + 4); // below the jar at the top left
        else bottom = Math.min(bottom, o.y - 4); // above what stands under it
      }
      const h = Math.max(0, Math.min(bottom - top, w * 0.95, 130));
      out[it.id] = { x, y: top + Math.min(10, (bottom - top - h) / 2), w, h };
      wall += 1;
    } else if (it.kind === 'flat') {
      const h = f.h + 10;
      out[it.id] = { x: f.x, y: feetY + 6 - h, w: f.w, h };
    }
  }
  return out;
}

// The line of the closed shop: the cheapest unowned item once it is affordable or at most `reach` hearts away; null otherwise.
export function goalHint(state, strings, reach = GOAL_REACH) {
  const goal = nextGoal(state);
  const sh = strings?.shop;
  if (!goal || !sh) return null;
  const lack = missing(state, goal.id);
  const name = sh.items?.[goal.id];
  if (!name || lack > reach) return null;
  return fill(lack > 0 ? sh.goal : sh.goalReady, { item: name, price: goal.price, n: lack });
}

// The hearts counter after a purchase: counts down at `rate` per second; a higher target is shown at once (stepCounter counts up).
export const dropCounter = (shown, target, dt, rate) => (target >= shown ? target : Math.max(target, shown - rate * (Number.isFinite(dt) ? Math.max(0, dt) : 0)));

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

// The sponge: the same accumulator as petStep, 1.5 s of continuous scrubbing (down AND over the pet) for one wash.
export const scrubStep = (acc, input, dt) => petStep(acc, input, dt, SCRUB_HOLD_S);

// The keyboard way: SCRUB_PRESSES presses of Enter or Space, each within SCRUB_PRESS_WINDOW_S of the last (`now` in seconds of the
// screen clock). A pause, a clock set back or a finished wash starts the count again; a wash fires once.
export function pressStep(acc, now) {
  const prev = acc && Number.isFinite(acc.last) ? acc : { n: 0, last: -Infinity, done: false };
  if (!Number.isFinite(now)) return { acc: prev, fire: false, progress: prev.done ? 1 : prev.n / SCRUB_PRESSES };
  const again = prev.done || now < prev.last || now - prev.last > SCRUB_PRESS_WINDOW_S;
  const n = (again ? 0 : prev.n) + 1;
  if (n >= SCRUB_PRESSES) return { acc: { n, last: now, done: true }, fire: true, progress: 1 };
  return { acc: { n, last: now, done: false }, fire: false, progress: n / SCRUB_PRESSES };
}

// ---- Soap bubbles (bounded) ----
// state = { list: [{ id, x, y, r, vy, age, life, ph }], carry, nextId }. `rate` bubbles per second are born inside `area` (the pet's
// body) and rise; none above BUBBLE_MAX. Returns a new state (the input is never changed). `rand` is injected for the tests.
export function stepBubbles(state, dt, { rate = 0, area, rand = Math.random } = {}) {
  const d = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const list = [];
  for (const b of state?.list ?? []) {
    const age = b.age + d;
    if (age < b.life) list.push({ ...b, age, x: b.x + Math.cos(age * 4 + b.ph) * 14 * d, y: b.y - b.vy * d });
  }
  let carry = finite(state?.carry, 0) + (Number.isFinite(rate) && rate > 0 ? rate * d : 0);
  const born = Math.floor(carry);
  carry = Math.min(1, carry - born);
  let nextId = finite(state?.nextId, 0);
  if (area) {
    for (let i = 0; i < born && list.length < BUBBLE_MAX; i += 1) {
      list.push({
        id: nextId, x: area.x + rand() * area.w, y: area.y + area.h * (0.3 + 0.7 * rand()), r: 5 + rand() * 9, vy: 40 + rand() * 50,
        age: 0, life: 0.9 + rand() * 0.8, ph: rand() * Math.PI * 2,
      });
      nextId += 1;
    }
  }
  return { list, carry, nextId };
}
// Reduced motion: three still bubbles on the pet, no particles.
export const staticBubbles = (area) => [[0.3, 0.35, 12], [0.7, 0.5, 9], [0.45, 0.75, 14]].map(([kx, ky, r], i) => ({ id: i, x: area.x + area.w * kx, y: area.y + area.h * ky, r, vy: 0, age: 0, life: 1, ph: 0 }));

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
  // never leave a lone unit on the last line ('~5' / 'h'): bring the previous word down with it
  const last = lines.length > 1 ? lines[lines.length - 1] : '';
  if (last && !last.includes(' ') && last.length <= 3) {
    const prev = lines[lines.length - 2].split(' ');
    if (prev.length > 1) { lines[lines.length - 2] = prev.slice(0, -1).join(' '); lines[lines.length - 1] = `${prev[prev.length - 1]} ${last}`; }
  }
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
export const selectLayout = (h = 340) => pickLayout(characters.list({ role: 'player' }), { x: 60, y: 120, w: 840, h, gap: 30 });
export function hitCard(cards, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return cards.find((c) => within(c, point))?.id ?? null;
}
// The pick screen with its bottom row: 'Volver' (only when `cancel`: a pet already lives here) and the hint line. The cards give up
// height when the bottom row (ts tall, above the bottom reserve) would touch them; at the usual size they are exactly selectLayout().
export function pickScreen({ ts, right, bottom = 0, cancel = false } = {}) {
  const u = Math.max(44, finite(ts, 44));
  const R = clamp(finite(right, W), 480, W);
  const B = clamp(finite(bottom, 0), 0, H * 0.2);
  const rowY = H - 10 - B - u;
  const cards = selectLayout(clamp(rowY - 8 - 120, 150, 340));
  const back = cancel ? { id: 'cancel', x: PAD, y: rowY, w: Math.min(Math.max(140, u), R - PAD), h: u } : null;
  const x0 = back ? back.x + back.w + GAP : 30;
  return { cards, cancel: back, hint: { x: x0, y: rowY, w: W - 30 - x0, h: u } };
}
export function hitPick(screen, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  if (screen?.cancel && within(screen.cancel, point)) return 'cancel';
  return hitCard(screen?.cards ?? [], point);
}
