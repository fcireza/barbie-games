// Style Chests view helpers (S7, S9). Pure: no DOM, no clock; main.js draws with these rectangles and timings.
//   controlUnits(clientWidth)   -> canvas units that equal 44 CSS px at the current scale (never below 44)
//   frame({ ts, right })        -> the top bar: tab rects, counters strip, the mute button (`mute`, last at the right) and where the content starts (`top`)
//   countersGeometry({ counters, ticketsText, brillosText, fontSize }) -> where the ticket and sparkle groups are drawn so they fit
//   estimateTextWidth(text, fontSize) -> conservative width of bold text (0.62 of the font size per character)
//   buildControls(opts)         -> every tappable control (id + rect) of the current screen, in focus order
//   oddsLine(strings)           -> the three tiers' base odds as one text line
//   chestsLayout / collectionLayout / runwayLayout / revealLayout / resultLayout -> rects used by drawing and controls
//   hitControl, moveFocus       -> pointer hit-testing and arrow-key focus between controls
//   meterFill, slotBadge, juryText -> the live jury meter on the runway (the rect is `meter` of runwayLayout)
//   cycleOption, stepCounter, approach, pityLeft, tapReset, floatAt, fill -> small pure reducers
//   REVEAL, revealAt, revealReady -> the chest-opening timeline by rarity (anticipation, lid pop, burst, flashes)
//   Pass 5b (scenes): sceneTag (the pill under the theme stars), juryLook (the look the live meter scores: with the theme's own scene),
//   sceneFade (crossfade of the runway background), revealKind / themeForScene (a rolled backdrop is shown as a picture and goes to
//   its theme), progressLine (the collection header per kind), resultLines / ticketsTone (the result's text rows and tone)
// `ts` is the minimum control size in canvas units (controlUnits at the current scale); `right` is where the HUD
// must stop (W minus the space the page buttons cover, see safe-area.js); `bottom` is the strip kept free at the
// bottom (canvas units, default 0). The hint under the shelf is `hint` of chestsLayout; its text ends above H - bottom.
import { pickLayout } from '../characters/pick.js';
import { characters } from '../characters/index.js';
import { easeOutBack } from '../feel.js';
import { SLOTS, PIECES, PITY, STAR_THRESHOLDS, TIERS, TIER_ORDER, THEMES, SCENE_BONUS } from './data.js';

export const W = 960;
export const H = 540;
export const VIEWS = ['chests', 'collection', 'runway'];
export const METER_MAX = 12; // the jury meter's full bar, in points (a good look scores 9-14, so it never sits at the very end)
const PAD = 20;
const PLATE_H = 28; // the cost plate under a chest
const CHANCE_H = 22; // the 'New piece: 62%' line under the plate
const CHEST_FOOT = 16 + PLATE_H + 2 + CHANCE_H + 4; // from the sprite's bottom to the end of the column
const BOTTOM = H - 10; // minus `bottom` (the page controls strip over the canvas, see safe-area.js reservedBottom)

export const RUNWAY_CARD_H = 132; // a slot card with its name, the piece and two lines of what the theme likes, all at 18 units or more

// A name as one line when it fits `width`, else two lines split at the space nearest the middle. `measure` gives a string's width.
export function nameLines(name, width, measure) {
  if (measure(name) <= width || !name.includes(' ')) return [name];
  const spaces = [...name].flatMap((c, i) => (c === ' ' ? [i] : []));
  const at = spaces.reduce((best, i) => (Math.abs(i - name.length / 2) < Math.abs(best - name.length / 2) ? i : best));
  return [name.slice(0, at), name.slice(at + 1)];
}

export const controlUnits = (clientWidth, cssPx = 44) => (clientWidth > 0 ? Math.max(cssPx, (cssPx * W) / clientWidth) : cssPx);

// ms -> 'm:ss', rounded up so the line never says 0:00 before the ticket arrives.
export const formatClock = (ms) => {
  const total = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

// Replaces {name} with values; unknown names stay as they are.
export const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));

// ---- Layout ----
export function frame({ ts, right }) {
  const gap = 8;
  const rowY = 8;
  // The mute button (ts x ts) closes the top row at the right edge; tabs and counters keep to its left.
  const mute = { id: 'mute', x: right - 4 - ts, y: rowY, w: ts, h: ts }; // 4 units left of where the page buttons begin
  const limit = mute.x - gap;
  const avail = Math.max(0, limit - PAD);
  // Tabs and counters share one row when the counters keep 230 units beside tabs no narrower than max(ts, 120) (at most 170).
  const rowTabW = (limit - PAD - 2 * gap - 16 - 230) / 3;
  const single = rowTabW >= Math.max(ts, 120);
  const tabW = single ? Math.min(170, rowTabW) : Math.max(0, (avail - 2 * gap) / 3);
  const tabs = VIEWS.map((view, i) => ({ id: `tab:${view}`, view, x: PAD + i * (tabW + gap), y: rowY, w: tabW, h: ts }));
  const tabsEnd = PAD + 3 * tabW + 2 * gap;
  const counters = single
    ? { x: tabsEnd + 16, y: rowY, w: Math.max(0, limit - tabsEnd - 16), h: ts }
    : { x: PAD, y: rowY + ts + 6, w: Math.max(0, right - PAD), h: 30 };
  const top = single ? rowY + ts + 10 : counters.y + counters.h + 8;
  return { tabs, counters, mute, top, right, single };
}

// ---- The counters strip: ticket icon + text, sparkle icon + text ----
export const estimateTextWidth = (text, fontSize) => 0.62 * fontSize * (text === undefined || text === null ? 0 : String(text).length);
export const COUNTER_FONT = { max: 22, min: 14 };
export const TICKET_ICON_HALF = 18; // the tilted ticket is about 36 units wide, centered on iconX
export const BRILLO_ICON_HALF = 15; // the sparkle (radius 11, up to 15 while it pulses), centered on iconX
const TICKET_PULSE = 1.25; // the ticket number grows by up to 25% when a ticket arrives: its width reserves that
const COUNTER_ICON_GAP = 6;
const COUNTER_MIN_GAP = 12;
const COUNTER_MAX_GAP = 40;

// Lays the two groups left to right inside `counters` with at least 12 units between them. It tries the full labels at
// `fontSize`, then smaller fonts down to 14, then the compact form (numbers only: the last word of each text) the same way.
// If even that does not fit it returns the compact 14 layout. The text a caller passes should be the widest it will draw
// (for example tickets 99), so the layout never jumps while a counter counts up.
export function countersGeometry({ counters, ticketsText, brillosText, fontSize = COUNTER_FONT.max }) {
  const last = (t) => String(t ?? '').trim().split(/\s+/).pop();
  const start = Math.min(COUNTER_FONT.max, Math.max(COUNTER_FONT.min, Math.floor(fontSize)));
  let chosen = null;
  for (const compact of [false, true]) {
    const tt = compact ? last(ticketsText) : String(ticketsText ?? '');
    const bt = compact ? last(brillosText) : String(brillosText ?? '');
    for (let size = start; size >= COUNTER_FONT.min && !chosen; size -= 1) {
      const tw = estimateTextWidth(tt, size) * TICKET_PULSE;
      const bw = estimateTextWidth(bt, size);
      const need = 2 * TICKET_ICON_HALF + COUNTER_ICON_GAP + tw + COUNTER_MIN_GAP + 2 * BRILLO_ICON_HALF + COUNTER_ICON_GAP - 2 + bw;
      if (need <= counters.w + 1e-9 || (compact && size === COUNTER_FONT.min)) chosen = { compact, size, tt, bt, tw, bw, need };
    }
    if (chosen) break;
  }
  const { compact, size, tt, bt, tw, bw, need } = chosen;
  const gap = COUNTER_MIN_GAP + Math.max(0, Math.min(COUNTER_MAX_GAP - COUNTER_MIN_GAP, counters.w - need));
  const ticket = { iconX: counters.x + TICKET_ICON_HALF, textX: counters.x + 2 * TICKET_ICON_HALF + COUNTER_ICON_GAP, w: tw };
  const left = ticket.textX + tw + gap;
  const brillos = { iconX: left + BRILLO_ICON_HALF, textX: left + 2 * BRILLO_ICON_HALF + COUNTER_ICON_GAP - 2, w: bw };
  return { ticket, brillos, fontSize: size, compact, ticketsText: tt, brillosText: bt };
}

export function chestsLayout({ ts, right, needGo = false, bottom = 0 }) {
  const BOT = BOTTOM - bottom;
  const f = frame({ ts, right });
  const FREE_W = 190; // the 'Free ticket in m:ss' line, right-aligned on the pity row
  const pity = { x: PAD, y: f.top, w: Math.max(0, Math.min(520, right - PAD - FREE_W - 12)), h: 24 };
  const free = { x: right - FREE_W, y: pity.y, w: FREE_W, h: pity.h };
  const y0 = pity.y + pity.h + 12;
  const goH = needGo ? ts + 10 : 0;
  // A chest column (one tappable control): the sprite on its shelf plank, then the cost plate, then the 'new piece' line.
  const spriteH = Math.max(40, Math.min(230, BOT - y0 - 28 - goH - CHEST_FOOT));
  const h = spriteH + CHEST_FOOT;
  const w = 240;
  const gap = 24;
  const x0 = (W - (3 * w + 2 * gap)) / 2;
  const chests = TIER_ORDER.map((tier, i) => {
    const x = x0 + i * (w + gap);
    const plateY = y0 + spriteH + 16;
    return {
      id: `chest:${i}`, tier, x, y: y0, w, h,
      sprite: { x, y: y0, w, h: spriteH }, plankY: y0 + spriteH - 14,
      plate: { x: x + 20, y: plateY, w: w - 40, h: PLATE_H },
      chance: { x: x + 10, y: plateY + PLATE_H + 2, w: w - 20, h: CHANCE_H },
    };
  });
  const go = needGo ? { id: 'goRunway', x: W / 2 - 160, y: BOT - ts, w: 320, h: ts } : null;
  return { frame: f, pity, free, chests, go, hint: { x: W / 2, y: y0 + h + 26 } };
}

// The base odds of every tier on one line: 'Probabilidades base (común/rara/mágica): Madera 70/25/5 · Plata 0/85/15 · Oro 0/50/50.'
export const oddsLine = (strings) =>
  fill(strings.odds, { tiers: TIER_ORDER.map((t) => `${strings.tiers[t]} ${TIERS[t].odds.common}/${TIERS[t].odds.rare}/${TIERS[t].odds.magic}`).join(' · ') });

export function collectionLayout({ ts, right, bottom = 0 }) {
  const BOT = BOTTOM - bottom;
  const f = frame({ ts, right });
  const changeDog = { id: 'changeDog', x: PAD, y: BOT - ts, w: 270, h: ts };
  const reset = { id: 'reset', x: PAD + 282, y: BOT - ts, w: 270, h: ts };
  const odds = { x: PAD, y: changeDog.y - 52, w: W - 2 * PAD, h: 46 };
  // The header ('Prendas 6/15 · Escenarios 2/6') and, to its right, the 'cannot save' note.
  const progressW = Math.max(200, Math.min(440, (right - PAD) * 0.62));
  const progress = { x: PAD, y: f.top, w: progressW, h: 22 };
  const storage = { x: PAD + progressW + 8, y: f.top, w: Math.max(0, right - PAD - progressW - 8), h: 22 };
  const gridTop = f.top + 26;
  const kinds = [...SLOTS, 'backdrop']; // four clothing rows and the scenes row (cells are not controls)
  const rowH = (odds.y - 6 - gridTop) / kinds.length;
  const rows = kinds.map((slot, r) => {
    const scene = slot === 'backdrop';
    const gap = scene ? 8 : 10;
    const cellW = scene ? (W - PAD - 170 - 5 * gap) / 6 : 180;
    return {
      slot,
      y: gridTop + r * rowH,
      h: rowH,
      cells: PIECES.filter((p) => p.slot === slot).map((p, i) => {
        const cell = { id: p.id, piece: p, x: 170 + i * (cellW + gap), y: gridTop + r * rowH + 3, w: cellW, h: rowH - 6 };
        if (!scene) return cell;
        // a scene cell: the baked picture fills it, the name sits on a strip along the bottom
        const stripH = Math.max(12, Math.min(22, cell.h * 0.46));
        return { ...cell, thumb: { x: cell.x + 3, y: cell.y + 3, w: cell.w - 6, h: cell.h - 6 }, strip: { x: cell.x + 3, y: cell.y + cell.h - 3 - stripH, w: cell.w - 6, h: stripH } };
      }),
    };
  });
  return { frame: f, rows, odds, progress, storage, changeDog, reset };
}

export const SCENE_TAG_W = 290; // the full pill: 'Escenario de la nieve: +3' at 18px plus its icon
export const SCENE_CHIP_W = 36; // the compact chip (padlock or '+3') when the centre column is too narrow: it sits right of the stars
const STARS_HALF = 42; // the three theme stars span about 84 units
export const SCENE_TAG_H = 24;

export function runwayLayout({ ts, right, bottom = 0, lines, chars }) {
  const BOT = BOTTOM - bottom;
  const f = frame({ ts, right });
  const show = { id: 'show', x: W / 2 - 150, y: BOT - ts, w: 300, h: ts };
  const colW = Math.max(250, 2 * ts + 130);
  const rowH = Math.max(ts, Math.min(RUNWAY_CARD_H, (show.y - 8 - f.top - 8) / 2));
  const slots = SLOTS.map((slot, i) => {
    const x = i < 2 ? PAD : W - PAD - colW;
    const y = f.top + (i % 2) * (rowH + 8);
    return { slot, x, y, w: colW, h: rowH, prev: { id: `prev:${slot}`, x, y, w: ts, h: rowH }, next: { id: `next:${slot}`, x: x + ts, y, w: colW - ts, h: rowH } };
  });
  const centerW = W - 2 * (PAD + colW) - 20;
  // The jury meter sits right above Desfilar, in the middle column. `lines` (1 or 2) is how many text lines it draws;
  // when omitted it follows from `chars` (the longest jury text, see meterLineCount), else 1.
  const meterW = Math.max(150, Math.min(380, centerW));
  const lineH = ts > 100 ? METER_LINE_SMALL : METER_LINE_H; // an upright phone has no height to spare: the pup keeps it
  const rows = lines ?? (chars ? meterLineCount(chars, meterW) : 1);
  const meterH = meterHeight(rows, lineH);
  const meterY = show.y - 6 - meterH;
  const meter = { x: W / 2 - meterW / 2, y: meterY, w: meterW, h: meterH, lines: rows, lineH };
  Object.assign(meter, meterGeometry({ meter, lines: rows }));
  // The scene tag under the theme stars: a full pill while the centre column holds it, else a chip (padlock or '+3').
  const tagFull = centerW >= SCENE_TAG_W;
  // The chip does not take a row of its own (the dog keeps its room): it sits on the stars row, right of the three stars.
  const starsY = f.top + 44;
  const tagW = tagFull ? SCENE_TAG_W : Math.max(0, Math.min(SCENE_CHIP_W, centerW / 2 - STARS_HALF - 4));
  const tag = tagFull
    ? { x: W / 2 - tagW / 2, y: starsY + 16, w: tagW, h: SCENE_TAG_H, compact: false }
    : { x: W / 2 + STARS_HALF + 4, y: starsY - SCENE_TAG_H / 2, w: tagW, h: SCENE_TAG_H, compact: true };
  // The translucent plate behind the theme title, its stars and the tag keeps them readable over every scene.
  const headW = Math.max(0, Math.min(centerW, tagFull ? Math.max(tagW + 16, 220) : 220));
  const heading = { x: W / 2 - headW / 2, y: f.top + 1, w: headW, h: (tagFull ? tag.y + tag.h + 4 : starsY + 18) - (f.top + 1) };
  const dogTop = tagFull ? tag.y + tag.h + 8 : f.top + 62;
  const availH = meter.y - 8 - dogTop;
  const r = Math.max(10, Math.min(centerW / 2.4, availH / 2.4));
  return { frame: f, slots, show, meter, theme: { cx: W / 2, y: f.top + 14, starsY }, tag, heading, dog: { cx: W / 2, cy: dogTop + availH / 2, r } };
}

// Jury meter helpers (pure). Fill is score / METER_MAX clamped to 0-1.
// Inner geometry of the meter (pure). From the top: a 1-unit pad, `lines` text lines of METER_LINE_H, a gap, then the bar with
// a star tick at each threshold. A tick's star (22 units) pokes 4 above and below the 14-unit bar, so its label box
// (star + digit) is `box`; the bar zone starts 4 units under the text. Everything stays inside the meter rect.
export const METER_LINE_H = 22;
export const METER_LINE_SMALL = 18;
const METER_BAR_H = 14;
const METER_PAD = 1;
const TICK_POKE = 4;
export const meterHeight = (lines, lineH = METER_LINE_H) => METER_PAD + lines * lineH + 4 + TICK_POKE + METER_BAR_H + TICK_POKE + METER_PAD;

// Text lines needed for a jury text of `chars` characters in a meter of `width` units (bold 18px is about 9.6 units a char).
export const meterLineCount = (chars, width) => (chars * 9.6 <= width - 16 ? 1 : 2);

export function meterGeometry({ meter, lines }) {
  const lineH = meter.lineH ?? METER_LINE_H;
  const textLines = Array.from({ length: lines }, (_, i) => ({ y: meter.y + METER_PAD + i * lineH, h: lineH }));
  const barY = meter.y + METER_PAD + lines * lineH + 4 + TICK_POKE;
  const bar = { x: meter.x + 12, y: barY, w: meter.w - 24, h: METER_BAR_H };
  const ticks = [[2, STAR_THRESHOLDS.two], [3, STAR_THRESHOLDS.three]].map(([stars, points]) => {
    const x = bar.x + bar.w * meterFill(points);
    const y = bar.y + bar.h / 2;
    return { stars, points, x, y, lineY: bar.y - 3, lineH: bar.h + 6, labelX: x + 15, box: { x: x - 11, y: y - 11, w: 36, h: 22 } };
  });
  return { textLines, bar, ticks };
}

export const meterFill = (score) => (Number.isFinite(score) ? Math.min(1, Math.max(0, score / METER_MAX)) : 0);

// The small badge on a slot card: null when the piece earns nothing, else { check: liked by the theme, label: '+n' }.
export const slotBadge = (slot) => (slot && slot.points > 0 ? { check: Boolean(slot.liked), label: `+${slot.points}` } : null);

// 'Jurado: 7 puntos · 2 más para 3 estrellas' / '... · ¡Puntaje máximo!' from a breakdown and the strings table.
// The jury text as drawn: one line, or two split at the ' · ' (one line per clause).
export const juryLines = (strings, b, lines) => {
  const full = juryText(strings, b);
  return lines === 2 ? full.split(' · ') : [full];
};

export const juryText = (strings, b) => {
  const points = b.score === 1 ? strings.pointOne : strings.pointMany;
  if (b.nextStars === null) return fill(strings.juryMax, { score: b.score, points });
  return fill(strings.jury, { score: b.score, points, n: b.pointsToNext, stars: b.nextStars });
};

export function revealLayout({ ts, right, bottom = 0 }) {
  const BOT = BOTTOM - bottom;
  const f = frame({ ts, right });
  const panel = { x: 60, y: f.top, w: 840, h: BOT - f.top };
  const colX = panel.x + 450;
  const next = { id: 'continue', x: colX, y: panel.y + panel.h - 16 - ts, w: 360, h: ts };
  const equip = { id: 'equip', x: colX, y: next.y - 10 - ts, w: 360, h: ts };
  const r = Math.max(10, Math.min(150, panel.h / 2 - 30));
  // A rolled scene: a framed 16:9 picture in the left area, the dog standing in front of it, the small chest under it.
  const leftW = colX - 20 - (panel.x + 20);
  const picH = Math.max(60, Math.min(230, panel.h - 40 - 80, (leftW * 9) / 16));
  const picW = (picH * 16) / 9;
  const picture = { x: panel.x + 20 + (leftW - picW) / 2, y: panel.y + 40, w: picW, h: picH };
  const sr = picH * 0.36;
  const chestBottom = panel.y + panel.h - 10;
  const chestRoom = chestBottom - (picture.y + picH) - 4;
  const scene = {
    picture,
    dog: { cx: picture.x + picW / 2, cy: picture.y + picH - sr * 1.15 - 4, r: sr },
    chest: { cx: picture.x + picW / 2, bottom: chestBottom, scale: Math.max(0.2, Math.min(0.6, chestRoom / 150)) },
  };
  return { frame: f, panel, equip, next, scene, dog: { cx: panel.x + 215, cy: panel.y + panel.h / 2 + 10, r }, text: { x: colX + 180, top: panel.y + 16, bottom: equip.y - 8 } };
}

export function resultLayout({ ts, right, bottom = 0 }) {
  const BOT = BOTTOM - bottom;
  const f = frame({ ts, right });
  const panel = { x: 130, y: f.top, w: 700, h: BOT - f.top };
  const useLook = { id: 'useLook', x: panel.x + 20, y: panel.y + panel.h - 16 - ts, w: 330, h: ts };
  const next = { id: 'nextTheme', x: panel.x + 360, y: useLook.y, w: 320, h: ts };
  const r = Math.max(10, Math.min(120, (panel.h - ts - 52) / 2.4, 79));
  return { frame: f, panel, useLook, next, dog: { cx: panel.x + 150, cy: panel.y + (panel.h - ts - 32) / 2 + 10, r }, text: { x: panel.x + 490, y: panel.y + 30 } };
}

export function selectLayout() {
  return pickLayout(characters.list({ role: 'player' }), { x: 60, y: 120, w: 840, h: 340, gap: 30 });
}

const rect = ({ id, x, y, w, h }) => ({ id, x, y, w, h });

// `modal` is 'reveal' or 'result' while one of those panels covers the view: only its buttons answer then.
export function buildControls({ screen, view, ts, right, bottom = 0, modal = null, needGo = false }) {
  if (screen === 'select') return selectLayout().map((c) => ({ id: `dog:${c.id}`, x: c.x, y: c.y, w: c.w, h: c.h }));
  const mute = frame({ ts, right }).mute;
  if (modal === 'reveal') {
    const l = revealLayout({ ts, right, bottom });
    return [rect(l.equip), rect(l.next), rect(mute)];
  }
  if (modal === 'result') {
    const l = resultLayout({ ts, right, bottom });
    return [rect(l.useLook), rect(l.next), rect(mute)];
  }
  const tabs = frame({ ts, right }).tabs.map(rect);
  if (view === 'chests') {
    const l = chestsLayout({ ts, right, bottom, needGo });
    return [...tabs, ...l.chests.map(rect), ...(l.go ? [rect(l.go)] : []), rect(mute)];
  }
  if (view === 'collection') {
    const l = collectionLayout({ ts, right, bottom });
    return [...tabs, rect(l.changeDog), rect(l.reset), rect(mute)];
  }
  const l = runwayLayout({ ts, right, bottom });
  return [...tabs, ...l.slots.flatMap((s) => [rect(s.prev), rect(s.next)]), rect(l.show), rect(mute)];
}

// ---- Hit-testing and focus ----
export function hitControl(list, point) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const c = list[i];
    if (point.x >= c.x && point.x <= c.x + c.w && point.y >= c.y && point.y <= c.y + c.h) return c.id;
  }
  return null;
}

const centerOf = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });
const AXES = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// The control nearest in `dir` ('left'|'right'|'up'|'down'; left and right keep to the row); stays put at an edge; an unknown id goes to the first control.
export function moveFocus(list, id, dir) {
  if (!list.length) return null;
  const cur = list.find((c) => c.id === id);
  if (!cur || !AXES[dir]) return cur ? cur.id : list[0].id;
  const [ax, ay] = AXES[dir];
  const from = centerOf(cur);
  let best = null;
  let bestScore = Infinity;
  for (const c of list) {
    if (c === cur) continue;
    const to = centerOf(c);
    const along = (to.x - from.x) * ax + (to.y - from.y) * ay;
    if (along <= 1e-9) continue;
    // Sideways moves stay in the row: the other control must overlap this one vertically.
    if (ax !== 0 && (c.y >= cur.y + cur.h || c.y + c.h <= cur.y)) continue;
    const across = Math.abs((to.x - from.x) * ay) + Math.abs((to.y - from.y) * ax);
    const score = along + 0.5 * across;
    if (score < bestScore) { best = c; bestScore = score; }
  }
  return (best ?? cur).id;
}

// ---- Small reducers ----
// Next (+1) or previous (-1) of the given options, wrapping; an unknown current goes to the first.
export function cycleOption(options, current, dir) {
  if (!options.length) return current;
  const i = options.indexOf(current);
  if (i < 0) return options[0];
  return options[(i + (dir < 0 ? -1 : 1) + options.length) % options.length];
}

// Counter count-up at `rate` units per second; never overshoots. Infinity snaps.
export function stepCounter(shown, target, dt, rate) {
  const step = rate * dt;
  return shown < target ? Math.min(target, shown + step) : Math.max(target, shown - step);
}

// Smooth approach (bars): exponential easing, snapped when it is within a thousandth.
export function approach(shown, target, dt, k) {
  const next = shown + (target - shown) * (1 - Math.exp(-k * dt));
  return Math.abs(target - next) < 0.001 ? target : next;
}

// The pity bar: chests left until the guaranteed rare (1 = the next one), how full the bar is.
export function pityLeft(state) {
  const left = Math.max(1, Math.min(PITY.rare, PITY.rare - state.pityRare));
  return { left, fraction: Math.min(1, Math.max(0, state.pityRare / PITY.rare)), next: left === 1 };
}

// Two taps to erase: the first arms for `windowMs`, a second tap while armed fires. `armedUntil` is 0 when not armed.
export function tapReset(armedUntil, now, windowMs = 3500) {
  if (armedUntil > now) return { fire: true, armedUntil: 0 };
  return { fire: false, armedUntil: now + windowMs };
}

// Floating "+n brillos": fades out; rises with an overshoot unless motion is reduced.
export function floatAt(age, life, reduced) {
  const k = Math.min(1, Math.max(0, age / life));
  return { alpha: Math.max(0, 1 - k * k), rise: reduced ? 0 : easeOutBack(Math.min(1, k * 2)) * 26 };
}

// ---- The chest opening ----
// Per rarity: sparkles in the burst, seconds of sparkle shower after the lid pops, shake (trauma 0-1) and the start
// times (seconds after the pop) of its soft glows. The glow is local (a halo around the chest) and capped at flashMax;
// no rarity has more than two, so there are never more than 3 per second.
export const REVEAL = {
  anticipate: 0.45,
  pop: 0.35,
  flashDur: 0.3,
  flashMax: 0.6,
  showerRate: 36,
  rarity: {
    common: { burst: 12, shower: 0, trauma: 0, flashes: [] },
    rare: { burst: 26, shower: 0.6, trauma: 0.25, flashes: [0] },
    magic: { burst: 44, shower: 2.2, trauma: 0.4, flashes: [0, 0.6] },
  },
};

export function revealAt(rarity, t, reduced) {
  if (reduced) return { phase: 'done', squash: 1, lid: 1, shake: 0, flash: 0, showerRate: 0 };
  const spec = REVEAL.rarity[rarity] ?? REVEAL.rarity.common;
  if (t < REVEAL.anticipate) {
    const k = Math.max(0, t) / REVEAL.anticipate;
    return { phase: 'anticipate', squash: 1 - 0.14 * Math.sin(Math.PI * k), lid: 0, shake: 0, flash: 0, showerRate: 0 };
  }
  const since = t - REVEAL.anticipate;
  const p = Math.min(1, since / REVEAL.pop);
  const after = since - REVEAL.pop;
  const end = Math.max(0.6, spec.shower);
  const flash = spec.flashes.reduce((m, s) => {
    const d = since - s;
    return d >= 0 && d < REVEAL.flashDur ? Math.max(m, Math.sin((Math.PI * d) / REVEAL.flashDur) * REVEAL.flashMax) : m;
  }, 0);
  return {
    phase: since < REVEAL.pop ? 'pop' : after < end ? 'burst' : 'done',
    squash: 1 + 0.1 * Math.sin(Math.PI * p),
    lid: easeOutBack(p),
    shake: spec.trauma * Math.max(0, 1 - since / 0.4),
    flash,
    showerRate: after >= 0 && after < spec.shower ? REVEAL.showerRate : 0,
  };
}

// The Equip / Continue buttons answer only once the lid has popped (a double tap must not skip the reveal).
export const revealReady = (rarity, t, reduced) => reduced || t >= REVEAL.anticipate + REVEAL.pop;

// ---- Pass 5b: scenes ----
// What a rolled piece is: a runway backdrop is shown as a picture (and goes to the runway of its theme), clothes are worn.
export const revealKind = (piece) => (piece?.slot === 'backdrop' ? 'scene' : 'clothing');
export const themeForScene = (option) => THEMES.find((t) => t.backdrop === option)?.id ?? null;

// 'Prendas 6/15 · Escenarios 2/6' from collectionByKind(state).
export const progressLine = (strings, byKind) =>
  fill(strings.kindProgress, { clothes: `${byKind.clothing.owned}/${byKind.clothing.total}`, scenes: `${byKind.scenes.owned}/${byKind.scenes.total}` });

// The scene tag under the theme stars. Owned: a lit pill 'Escenario: Playa +3'. Not owned: a dim pill with a padlock that says what the
// scene would give ('Escenario de la playa: +3'). `compact` (the chip) keeps only '+3' when lit, only the padlock when locked.
export function sceneTag({ strings, themeId, owned, compact = false }) {
  const backdrop = THEMES.find((t) => t.id === themeId)?.backdrop;
  const n = SCENE_BONUS;
  if (owned) return { lit: true, icon: 'lit', text: compact ? `+${n}` : fill(strings.sceneOwned, { name: strings.scenes[backdrop] ?? '', n }) };
  return { lit: false, icon: 'lock', text: compact ? '' : fill(strings.sceneLocked, { of: strings.sceneOf[backdrop] ?? '', n }) };
}

// The look the live jury scores: the player's look with the scene that will be drawn behind it (sceneFor(state, theme)).
export const juryLook = (look, sceneId) => ({ ...look, backdrop: sceneId });

// Crossfade of the runway background. `fade` is { id: the scene shown (or fading in), from: the one fading out, k: 0..1 }.
// A new target restarts the fade (instantly done under reduced motion); otherwise k eases to 1.
export function sceneFade(fade, target, dt, reduced) {
  if (target !== fade.id) return reduced ? { id: target, from: target, k: 1 } : { id: target, from: fade.id, k: 0 };
  return fade.k >= 1 ? fade : { ...fade, k: reduced ? 1 : approach(fade.k, 1, dt, 6) };
}

// 'Tickets +n' is green only when n > 0.
export const ticketsTone = (n) => (Number.isFinite(n) && n > 0 ? 'gain' : 'ink');

// Vertical offsets (from the result's text.y) of the result rows. With a scene bonus the extra line goes under the score.
export const resultLines = (hasScene) => (hasScene ? { score: 100, scene: 120, tickets: 146, tip: 176 } : { score: 100, scene: null, tickets: 128, tip: 160 });
