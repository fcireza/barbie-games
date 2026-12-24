// Casa de Patitas: drawing and input. Rules live in logic.js, layout/timing in view.js, the pet's art in rig.js (the art slot);
// strings come from data-strings on #game (Spanish phrases that change with the dog's gender are picked by strings.js `localize`).
// The hearts shop (shop.js) decorates the rooms: owned props are painted right after the room sprite (flat fills, no gradients) and the
// shop panel is a modal over the stage. In the Sala the ball can be thrown with the finger and she brings it back
// (ball.js), and the treat jar asks her for a trick (tricks.js; keys 1, 2, 3). THE GARDEN (garden.js, pure): the fifth room, with
// the watering can, the flower bed, a butterfly by day and, from 10 to 19, a visitor: a second pet of the same behaviour machine
// (`guest`), its sheet loaded and its sprites warmed only while there is one to draw. Static art (rooms.js: the rooms, the objects, the tub and the bed; the panels and buttons) is
// baked at the backing scale, lazily (rooms ONE per frame), and the pet is a baked sprite: the frame loop creates no gradients. REAL TIME: the pet's clock is Date.now(). `tick` advances the rules once per second (never
// per frame) and the pause overlay only freezes animation and input: the clock keeps running (a paused page does not silently
// age the pet beyond real time, and does not stop it either). SOUND (sound.js: synthesized cues, the mute in its own key): this file only
// calls `sound.play(cue)` at the existing success and refusal points and `sound.unlock()` on every key and pointer gesture; M and the
// speaker button toggle the mute. THE DAILY GIFT (gift.js, pure): once per local day a gift button shows next to the hearts (and G
// opens it); it is never claimed by itself: the player taps it, and `openGift` is the one place that calls `claimGift`. Nothing here is exported: the page imports the module.
import { createPetPicker, PETS } from '../pet-picker.js';
import { SHEETS } from '../pets/sheet.js';
import { heart, sparkle } from '../dog.js';
import { createBaker, fitCanvas, roundRect, vertical, drawPanel, drawTitle, drawHint, fitLabel, drawMotes, DISPLAY_FONT } from '../art.js';
import {
  FLOOR_Y, paintRoom, paintNightLights, paintBowl, paintBall, paintBallShine, paintSponge, paintShelf, paintLamp, paintPiece, paintJar,
  BED, paintBed, paintCan,
} from './rooms.js';
import { APART, ROMP_S, bedOf, water, visitorOf, skyOf, butterflyAt, apart, romp } from './garden.js';
import { TRICKS, PRACTICES, LEARN_HEARTS, tricksOf, practise, trickShow } from './tricks.js';
import { flingOf, throwBall, stepFetch } from './ball.js';
import { characters } from '../characters/index.js';
import { bindPause } from '../pause.js';
import { getStorage, loadLooks, DOGS } from '../look.js';
import { reducedMotion } from '../feel.js';
import { createGameRuntime } from '../runtime.js';
import { createInputMode } from '../input-mode.js';
import { createSound } from './sound.js';
import { NEEDS, DEFAULT_NAMES } from './data.js';
import { newPet, adopt, advance, act, canAct, canNap, wakesIn, toBed, wake, mood, stage, isNight, localHour } from './logic.js';
import { genderOf, localize, forSpecies } from './strings.js';
import { CATALOG, buy, canBuy, ownedIds, decorOf, missing as missingFor, nextGoal, drawItem } from './shop.js';
import { createSave, parseSave, KEY } from './save.js';
import { giftStatus, claimGift } from './gift.js';
import { drawPet, prewarmPet, artReady, poseFor, stageScale, mouthOffset } from './rig.js';
import { createBehavior, stepBehavior, callTo, placeAt, enterRoom, poseHint, isSettled } from './behavior.js';
import {
  W, H, ROOMS, WAKE_WINDOW_S, SHOW_AWAY_MS, controlUnits, fill, needTier, barFill, warnPulse, layout, hitTarget, moveRoom, petStep,
  scrubStep, pressStep, stepBubbles, staticBubbles, sleepLine, roomDark, offlineSummary, soonHint, roomTier, refuseText, floorRect, floorSpots, toFloor, fromFloor,
  wakeTap, tapReset, arcAt, floatAt, approach, stepCounter, fitText, pickScreen, hitPick,
  shopLayout, shopControlsOf, hitShop, trickLayout, hitTricks, decorRects, goalHint, dropCounter, petRect,
} from './view.js';

const MAX_DT = 0.05;
const SAVE_EVERY_MS = 5000;
const PINK = '#e0218a';
const INK = '#5a2a6a';
const FONT = 'system-ui, sans-serif';
const TIER_COLOR = { ok: '#3bb273', pronto: '#f2c230', warn: '#f28b30' };
const WATER = '#3aa8e8';
const HINT_KEY = { sala: 'hintSala', cocina: 'hintCocina', bano: 'hintBano', dormitorio: 'hintDormitorio', jardin: 'hintJardin' };
const NEED_COLOR = { food: '#d9662b', play: '#8a45c8', sleep: '#3f55b8', clean: '#1f8fae', love: '#d6246f' }; // the icon badges
const TAP_SLOP = 24; // a touch that moves less than this (canvas units) is a tap, not a drag
const NEAR_SPOT = 0.05; // floor widths: she counts as 'at' the bowl inside this
const TUB_LIFT = 0.74; // pet radii: how much a lying sheet dog goes up in the tub
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';

function text(ctx, str, x, y, size, color, align = 'center', maxWidth) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (maxWidth) ctx.fillText(str, x, y, maxWidth);
  else ctx.fillText(str, x, y);
}
function textBox(ctx, str, r, color, max = 18) {
  const f = fitText(str, r.w - 8, r.h, max);
  const lh = f.size * 1.2;
  const y0 = r.y + r.h / 2 - (f.lines.length * lh) / 2 + lh / 2;
  f.lines.forEach((line, i) => text(ctx, line, r.x + r.w / 2, y0 + i * lh, f.size, color, 'center', r.w - 8));
}
// ---- Baked art: painted once per backing scale, then blitted (art.js createBaker). Keys hold sizes and states only. ----
const baker = createBaker();
let artScale = 1;
// A rounded card with depth, a gold rim and a soft shadow, behind everything that carries text.
function plate(ctx, r, alpha = 0.94, radius = 14) {
  const rad = Math.min(radius, r.h / 2);
  baker.draw(ctx, `plate:${Math.round(r.w)}x${Math.round(r.h)}:${alpha}:${radius}`, r.x, r.y, r.w, r.h, (g) => {
    drawPanel(g, 0, 0, r.w, r.h, { r: rad, top: `rgba(255,252,248,${alpha})`, bottom: `rgba(252,230,240,${alpha})`, stroke: '#c9822f', line: 2 });
  }, 24);
}
// A button with a lip. `kind`: cream, on (selected), alarm (armed or muted), gift.
const BUTTON = {
  cream: { top: '#ffffff', bottom: '#fbdcec', lip: '#b8588c', stroke: '#c4337a' },
  on: { top: '#e8388f', bottom: '#b50f6c', lip: '#6e0a44', stroke: '#ffd566' },
  alarm: { top: '#fff0ee', bottom: '#ffd0ca', lip: '#a63a30', stroke: '#b3261e' },
  gift: { top: '#fff8c8', bottom: '#ffdc6a', lip: '#b98a1c', stroke: '#c4337a' },
};
function candy(ctx, r, kind, radius = 18) {
  const c = BUTTON[kind];
  baker.draw(ctx, `candy:${Math.round(r.w)}x${Math.round(r.h)}:${kind}`, r.x, r.y, r.w, r.h, (g) => {
    const k = Math.min(radius, r.h / 2);
    roundRect(g, 0, 3, r.w, r.h - 1, k);
    g.fillStyle = c.lip;
    g.fill();
    drawPanel(g, 0, 0, r.w, r.h - 2, { r: k, top: c.top, bottom: c.bottom, stroke: c.stroke, line: 2.5, shadow: false, sheen: 'rgba(255,255,255,0.55)' });
  }, 6);
}
const skyKey = (room, hour) => (room === 'jardin' ? skyOf(hour) : '');
function roomArt(ctx, room, hour) {
  const sky = skyKey(room, hour);
  baker.draw(ctx, `room:${room}:${sky}`, 0, 0, W, H, (g) => paintRoom(g, room, W, H, sky));
}

// The tub and the bed are two pieces each, baked per pet size: the BACK is drawn before the pet and the FRONT after it, so the pet
// stands in the water and lies under the blanket. Every piece is anchored the same way: its floor line is `ch - 0.1 rr` from the top.
const PIECES = ['tubBack', 'tubFront', 'bedBack', 'bedFront'];
const pieceRadius = (r) => Math.max(8, Math.round(r / 4) * 4);
function drawPiece(ctx, kind, r, x, floorY) {
  const rr = pieceRadius(r);
  const cw = Math.ceil(rr * 2.6);
  const ch = Math.ceil(rr * 1.7);
  const k = r / rr;
  ctx.save();
  ctx.translate(x, floorY);
  ctx.scale(k, k);
  baker.draw(ctx, `piece:${kind}:${rr}`, -cw / 2, -(ch - 0.1 * rr), cw, ch, (g) => paintPiece(kind, g, cw, ch, rr));
  ctx.restore();
}
// One sprite per call, drawn off the canvas so it is only baked (rooms first, then the pieces of the current pet size).
// True when it baked one: there may be more.
const warmed = new Set();
function warmSprites(ctx, r, hour) {
  const jobs = [...ROOMS.map((room) => [`room:${room}:${skyKey(room, hour)}`, () => roomArt(ctx, room, hour)]), ...PIECES.map((kind) => [`piece:${kind}:${pieceRadius(r)}`, () => drawPiece(ctx, kind, r, 0, 0)])];
  const missing = jobs.find(([key]) => !warmed.has(key));
  if (!missing) return false;
  warmed.add(missing[0]);
  ctx.save();
  ctx.translate(-4000, -4000);
  missing[1]();
  ctx.restore();
  return true;
}

// ---- Objects and need icons ----
function drawBowl(ctx, r, kibble) {
  const n = Math.max(0, Math.min(8, kibble));
  baker.draw(ctx, `bowl:${Math.round(r.w)}:${n}`, r.x, r.y, r.w, r.h, (g) => paintBowl(g, r.w, n), 8);
}
function drawBall(ctx, cx, cy, rad, spin) {
  const k = Math.round(rad);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.save();
  ctx.rotate(spin);
  baker.draw(ctx, `ball:${k}`, -rad, -rad, rad * 2, rad * 2, (g) => paintBall(g, rad), 2);
  ctx.restore();
  baker.draw(ctx, `ball-shine:${k}`, -rad, -rad, rad * 2, rad * 2, (g) => paintBallShine(g, rad), 3);
  ctx.restore();
}
function drawSponge(ctx, cx, cy, s, foam) {
  baker.draw(ctx, `sponge:${Math.round(s)}:${foam}`, cx - s, cy - s, s * 2, s * 1.7, (g) => paintSponge(g, s, s, s, foam), 6);
}
// The shelf of the Baño: a plank with a soap bar and the sponge (an empty plank while the sponge is in the player's hand).
function drawShelf(ctx, r, withSponge) {
  const y = r.y + r.h - 26;
  baker.draw(ctx, `shelf:${Math.round(r.w)}x${Math.round(r.h)}`, r.x, r.y, r.w, r.h, (g) => paintShelf(g, r.w, r.h), 8);
  if (withSponge) drawSponge(ctx, r.x + r.w * 0.38, y - r.h * 0.17, r.h * 0.28, false);
  else { ctx.setLineDash([6, 5]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; roundRect(ctx, r.x + r.w * 0.38 - r.h * 0.22, y - r.h * 0.17 - r.h * 0.14, r.h * 0.44, r.h * 0.28, 8); ctx.stroke(); ctx.setLineDash([]); }
}
// The bedside table and lamp of the Dormitorio; it glows unless she sleeps.
function drawLamp(ctx, r, on) {
  baker.draw(ctx, `lamp:${Math.round(r.w)}:${on}`, r.x, r.y, r.w, r.h, (g) => paintLamp(g, r.w, on), 34);
}
// The watering can and the flower bed of the garden.
function drawCan(ctx, r) {
  baker.draw(ctx, `can:${Math.round(r.w)}`, r.x, r.y, r.w, r.h, (g) => paintCan(g, r.w), 10);
}
function drawBed(ctx, { flowers, growing }) {
  baker.draw(ctx, `bed:${flowers}:${growing}`, BED.x, BED.y, BED.w, BED.h, (g) => paintBed(g, flowers, growing), 10);
}
// The paw of the garden button while there is a visitor.
function pawMark(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#8a4fc0';
  ctx.stroke();
  ctx.fillStyle = '#8a4fc0';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.45, r * 0.8, r * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [dx, dy] of [[-0.95, -0.35], [-0.35, -0.95], [0.35, -0.95], [0.95, -0.35]]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
// Room button icons: a house, a bowl, soap bubbles, a bed, a flower.
function roomIcon(ctx, room, cx, cy, s, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (room === 'sala') {
    ctx.moveTo(cx - s, cy - s * 0.05);
    ctx.lineTo(cx, cy - s * 0.95);
    ctx.lineTo(cx + s, cy - s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - s * 0.7, cy - s * 0.05, s * 1.4, s * 0.95);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(cx - s * 0.18, cy + s * 0.25, s * 0.36, s * 0.65);
  } else if (room === 'cocina') {
    ctx.moveTo(cx - s, cy - s * 0.1);
    ctx.quadraticCurveTo(cx - s * 0.8, cy + s * 0.9, cx, cy + s * 0.9);
    ctx.quadraticCurveTo(cx + s * 0.8, cy + s * 0.9, cx + s, cy - s * 0.1);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy - s * 0.35, s * 0.22, 0, Math.PI * 2); ctx.fill(); }
  } else if (room === 'bano') {
    for (const [dx, dy, k] of [[-0.4, 0.35, 0.5], [0.45, 0.5, 0.38], [0.05, -0.45, 0.55]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * k, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath();
    ctx.arc(cx - s * 0.05, cy - s * 0.55, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (room === 'jardin') {
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55, s * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  } else {
    ctx.fillRect(cx - s, cy - s * 0.75, s * 0.28, s * 1.65);
    ctx.fillRect(cx - s, cy + s * 0.1, s * 2, s * 0.32);
    ctx.fillRect(cx + s * 0.78, cy - s * 0.05, s * 0.22, s * 0.95);
    roundRect(ctx, cx - s * 0.6, cy - s * 0.3, s * 0.7, s * 0.34, s * 0.14);
    ctx.fill();
  }
}
function needIcon(ctx, need, r, color) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const s = r.w / 2;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (need === 'food') {
    ctx.moveTo(cx - s, cy - s * 0.1);
    ctx.quadraticCurveTo(cx - s * 0.8, cy + s * 0.9, cx, cy + s * 0.9);
    ctx.quadraticCurveTo(cx + s * 0.8, cy + s * 0.9, cx + s, cy - s * 0.1);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy - s * 0.35, s * 0.2, 0, Math.PI * 2); ctx.fill(); }
  } else if (need === 'play') {
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.5, -0.9, 0.9);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  } else if (need === 'sleep') {
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.45, cy - s * 0.25, s * 0.75, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  } else if (need === 'clean') {
    for (const [dx, dy, k] of [[-0.35, 0.3, 0.5], [0.35, 0.45, 0.4], [0.05, -0.4, 0.55]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * k, 0, Math.PI * 2); ctx.stroke(); }
  } else heart(ctx, cx, cy, s * 0.95, color);
}

// The shop button's bag: a handle and a body with a heart.
function bagIcon(ctx, cx, cy, s, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.35, s * 0.42, Math.PI, 0);
  ctx.stroke();
  roundRect(ctx, cx - s * 0.85, cy - s * 0.35, s * 1.7, s * 1.3, s * 0.2);
  ctx.fillStyle = color;
  ctx.fill();
  heart(ctx, cx, cy + s * 0.3, s * 0.34, color === '#ffffff' ? PINK : '#ffffff');
}

// The gift button's icon: a wrapped present (box, lid, ribbon and a bow), flat fills.
function giftIcon(ctx, cx, cy, s) {
  roundRect(ctx, cx - s * 0.85, cy - s * 0.1, s * 1.7, s * 1.05, s * 0.12);
  ctx.fillStyle = '#ff7eb6';
  ctx.fill();
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.strokeStyle = '#b2276f';
  ctx.stroke();
  roundRect(ctx, cx - s * 0.95, cy - s * 0.5, s * 1.9, s * 0.45, s * 0.1);
  ctx.fillStyle = '#ffa8d0';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(cx - s * 0.14, cy - s * 0.5, s * 0.28, s * 1.45);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * s * 0.34, cy - s * 0.7, s * 0.34, s * 0.2, side * -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    ctx.strokeStyle = '#d99a00';
    ctx.stroke();
  }
}

// The speaker button's icon: a speaker with sound waves, or struck through when muted (drawn, no emoji fonts).
function drawSpeaker(ctx, r, muted) {
  const u = Math.min(r.w, r.h) / 44;
  ctx.save();
  ctx.translate(r.x + r.w / 2 - 3 * u, r.y + r.h / 2);
  ctx.scale(u, u);
  ctx.beginPath();
  ctx.moveTo(-11, -5);
  ctx.lineTo(-5, -5);
  ctx.lineTo(3, -12);
  ctx.lineTo(3, 12);
  ctx.lineTo(-5, 5);
  ctx.lineTo(-11, 5);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  if (!muted) {
    for (const rad of [7, 13]) {
      ctx.beginPath();
      ctx.arc(3, 0, rad, -0.85, 0.85);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(16, 14);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#b3261e';
    ctx.stroke();
  }
  ctx.restore();
}

// ---- The game ----
function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const rawStrings = JSON.parse(root.dataset.strings);
  let strings = rawStrings;
  const inputMode = createInputMode(document);
  const ctx = canvas.getContext('2d');
  // The backing store follows the CSS size and the screen; drawing stays in logical 960 x 540.
  const fit = (c, context, dpr) => {
    const scale = fitCanvas(c, context, dpr);
    if (scale !== artScale) { artScale = scale; baker.setScale(scale); warmed.clear(); warming = true; }
    return scale;
  };
  const storage = getStorage();
  const save = createSave(storage);
  // The sound: the graph is made on the first gesture (sound.unlock), the mute lives in its own key, nothing plays paused or hidden.
  const sound = createSound({
    createContext: () => { const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext; return Ctor ? new Ctor() : null; },
    storage,
    isPaused: () => isPaused(),
    isHidden: () => document.visibilityState === 'hidden',
  });
  let looks = loadLooks(storage); // the shared look of each dog (the one 'Use this look in all games' of Style Chests saves)
  let reduced = reducedMotion();
  const baseLabel = canvas.getAttribute('aria-label') ?? '';

  const t0 = Date.now();
  let saved = null;
  try { saved = parseSave(storage?.getItem(KEY), t0); } catch { saved = null; }
  let state = saved ? advance(save.load(t0), t0).state : newPet({ now: t0 });
  const firstSummary = saved ? advance(save.load(t0), t0).summary : null;
  // Milo and Chapó are male dogs: the Spanish text is picked per dog (see strings.js); English is neutral and passes through unchanged.
  const dressStrings = () => { strings = forSpecies(localize(rawStrings, genderOf(state.dog)), characters.get(state.dog).species); };
  dressStrings();

  const ui = {
    screen: saved ? 'game' : 'pick', pickBack: false, room: 'sala', clock: 0, paused: false, showFocus: false, chosen: Math.max(0, DOGS.indexOf(state.dog)),
    toast: null, armedReset: 0, wakeArmed: 0, anim: null, petX: 0, petY: 0, lift: 0, f: null, spots: null, errand: null, ts: 44, reserve: 0, reserveBottom: 0, l: null, hour: localHour(t0),
    sponge: { x: 0, y: 0 }, lastPress: -9, giftReady: false, giftNext: 1, giftStreak: 0, giftBubble: null, shopOpen: false, shopFocus: 0, shopNote: null, sl: null, decor: null,
    ball: null, tricksOpen: false, tl: null, visitor: null, chase: null, pour: null,
  };
  const pointer = { id: null, x: -1, y: -1, down: false, start: null, x0: -1, y0: -1, samples: [] }; // samples: the finger's last moves
  const hover = { x: -1, y: -1, on: false }; // a mouse over the canvas (no button): she looks at it
  // The pet's life (behavior.js): one state per open room, a remembered spot per room, and the context the machine reads each frame.
  let beh = null;
  let behRoom = null;
  // The visitor while the garden is open: { dog, beh, t (seconds since it was met), nextSit, hello, sitting }, else null.
  let guest = null;
  const gctx = { room: 'jardin', needs: {}, asleep: false, busy: false, pointer: null, reduced: false, objects: { home: { x: 0.5, y: 1 } }, floor: null };
  const mem = {};
  const bptr = { x: 0, y: 0, down: false };
  const bctx = { room: 'sala', needs: null, asleep: false, busy: false, pointer: null, reduced: false, objects: null, floor: null };
  let acc = { t: 0, done: false };
  let petProgress = 0;
  let heartTimer = 0;
  // the sponge: a pointer drag over the pet (or Enter/Space held) for 1.5 s, or three key presses, is one wash
  let scrubAcc = { t: 0, done: false };
  let scrubProgress = 0;
  let scrubbing = false;
  let scrubChecked = false;
  let scrubBlocked = false;
  let pressAcc = null;
  let keyHeld = false;
  let bubbles = { list: [], carry: 0, nextId: 0 };
  let fx = { parts: [], floats: [] };
  let spend = []; // the floating '-6' of a purchase, drawn over the shop panel
  const shown = { needs: { ...state.needs }, hearts: state.hearts, pulse: 0 };
  let lastTick = t0;
  let lastSave = 0;
  let lastSig = '';
  let strokeT = 0;
  let strokeN = 0;
  let warming = true; // the pet's sprites are being baked, one per frame
  let warmingRoom = true; // then the rooms and the pieces
  let warmKey = '';
  let guestKey = '';
  let guestWarming = false;
  let statusKey = '';
  let layoutKey = '';

  let goalKey = '';
  let goalText = null;
  // The gift is ready on a new local day (asked once a second by `tick`, and after a claim or an adoption): the layout grows its button.
  const refreshGift = (now) => {
    const g = giftStatus(state, now);
    ui.giftReady = ui.screen === 'game' && g.ready;
    ui.giftNext = g.nextStreak;
    ui.giftStreak = g.streak;
  };
  refreshGift(t0);
  ui.visitor = visitorOf(t0, state.dog);
  const say = (message, seconds = 2.6) => { ui.toast = { text: message, until: ui.clock + seconds }; };
  const soundLabel = () => (sound.muted ? strings.soundOff : strings.soundOn);
  const toggleSound = () => { // M or the speaker: a gesture, so the graph may be made here
    sound.toggleMute();
    say(`${soundLabel()}. ${inputMode.hint(strings, 'soundHint')}`, 2.4);
    sound.play('heart'); // a tiny tick, heard only when the sound is now on
  };
  // Moments that come from the rules (she falls asleep or wakes, grows, something becomes affordable) are noticed by comparing with the
  // last frame; `syncWatch` re-reads them silently (a tab that was hidden, a new pet) so nothing plays late.
  const goalReady = () => { const g = nextGoal(state); return Boolean(g) && state.hearts >= g.price; };
  let seen = { asleep: state.asleep, stage: stage(state), ready: goalReady() };
  const syncWatch = () => { seen = { asleep: state.asleep, stage: stage(state), ready: goalReady() }; };
  const watch = () => {
    if (ui.screen !== 'game') return;
    const now = { asleep: state.asleep, stage: stage(state), ready: goalReady() };
    if (now.asleep !== seen.asleep) sound.play(now.asleep ? 'sleep' : 'wake');
    if (now.stage !== seen.stage) sound.play('levelUp');
    if (now.ready && !seen.ready) sound.play('goal', { delay: 0.3 });
    seen = now;
  };
  const sig = () => `${NEEDS.map((n) => Math.round(state.needs[n] * 2)).join(',')}|${state.hearts}|${state.asleep}|${state.stats.actions}`;
  const persist = (now = Date.now()) => {
    if (!save.save(state) && !save.persistent) say(strings.storageOff, 5);
    lastSave = now;
    lastSig = sig();
  };
  if (firstSummary) {
    const msg = offlineSummary(firstSummary, strings);
    if (msg) say(msg, 6);
  }

  // Another pet, or the same one after another tab changed it: she is drawn and she walks from scratch.
  const freshBody = () => {
    dressStrings();
    statusKey = '';
    warming = true;
    ui.petX = 0;
    beh = null;
    behRoom = null;
    ui.errand = null;
    ui.ball = null;
    ui.tricksOpen = false;
    ui.chase = null;
    guest = null;
    ui.visitor = visitorOf(Date.now(), state.dog);
    for (const k of Object.keys(mem)) delete mem[k];
  };
  // The house may be open in another tab: its newer save replaces this copy before anything is done or written here.
  const takeNewer = (now) => {
    if (!save.changed(now)) return;
    const { dog, cooldowns } = state;
    state = save.load(now);
    ui.ball = null; // the other tab changed her: the ball is back at its place
    if (state.dog === dog) state = { ...state, cooldowns }; // they are not saved
    lastSave = now;
    lastSig = sig();
    if (state.dog !== dog) freshBody();
    if (ui.screen === 'pick') ui.pickBack = true; // a pet lives here now
  };
  // The rules advance once per second of REAL time, whether or not the page is paused or was hidden (then the whole gap is applied).
  const tick = (now, force = false) => {
    if (ui.screen !== 'game') return;
    if (!force && now >= lastTick && now - lastTick < 1000) return;
    takeNewer(now);
    const r = advance(state, now);
    state = r.state;
    lastTick = now;
    ui.hour = localHour(now);
    ui.visitor = visitorOf(now, state.dog);
    refreshGift(now);
    if (r.summary.appliedMs >= SHOW_AWAY_MS) {
      const msg = offlineSummary(r.summary, strings);
      if (msg) say(msg, 6);
    }
    if (now - lastSave >= SAVE_EVERY_MS && sig() !== lastSig) persist(now);
  };
  const flush = () => { if (ui.screen === 'game') { tick(Date.now(), true); persist(); } };

  const isPaused = () => ui.screen === 'game' && ui.paused;
  const releasePointer = () => {
    pointer.id = null; pointer.down = false; pointer.start = null; acc = { t: 0, done: false }; petProgress = 0;
    scrubAcc = { t: 0, done: false }; scrubProgress = 0; scrubbing = false; scrubChecked = false; scrubBlocked = false;
    if (ui.ball?.phase === 'held') ui.ball = null;
  };
  const releaseKeys = () => { keyHeld = false; pressAcc = null; };
  const pause = () => { if (ui.screen === 'game') { ui.paused = true; ui.ball = null; releasePointer(); releaseKeys(); sound.sync(); pauseBinding.sync(); } };
  const resume = () => { ui.paused = false; sound.sync(); pauseBinding.sync(); };
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume });

  const popHearts = (x, y, n) => {
    for (let i = 0; i < n && fx.parts.length < 60; i += 1) fx.parts.push({ kind: 'heart', x: x + (i - n / 2) * 14, y, vx: (i - n / 2) * 8, vy: -50 - i * 6, g: -10, age: 0, life: 1.3, size: 9 });
  };
  const spawnPellets = (l) => {
    const o = l.object;
    for (let i = 0; i < 7; i += 1) fx.parts.push({ kind: 'pellet', x: o.x + o.w / 2 + (i - 3) * 6, y: o.y - 60 - i * 12, vx: 0, vy: 0, g: 520, age: 0, life: 0.55 + i * 0.05, size: 4 });
  };
  const spawnSparkles = (l) => {
    const cy = ui.petY - 1.2 * l.pet.r;
    for (let i = 0; i < 10 && fx.parts.length < 60; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      fx.parts.push({ kind: 'spark', x: ui.petX + Math.cos(a) * l.pet.r * 0.5, y: cy + Math.sin(a) * l.pet.r * 0.6, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 - 30, g: 40, age: 0, life: 0.9 + (i % 3) * 0.1, size: 8 + (i % 2) * 6 });
    }
  };
  const reward = (l, kind) => {
    const y = ui.petY - 2.1 * l.pet.r;
    fx.floats.push({ x: ui.petX, y, age: 0, life: 1.2, text: '+1' });
    shown.pulse = 1;
    if (!reduced) popHearts(ui.petX, y + 20, kind === 'pet' ? 5 : 3);
  };

  // The feed counts at once; the eating animation plays AT the bowl: if she is not near she trots there first (the animation starts
  // when she arrives: `ui.errand`), and under reduced motion she is simply put there.
  const feedAtBowl = (l) => {
    const bowl = ui.spots.bowl;
    const near = !beh || !bowl || Math.hypot(beh.x - bowl.x, (beh.y - bowl.y) * (ui.f.h / Math.max(1, ui.f.w))) < NEAR_SPOT;
    if (near || reduced) {
      if (reduced && beh && bowl) beh = placeAt(beh, bowl.x, bowl.y);
      startFeed(l);
    } else {
      ui.errand = { kind: 'feed', t: 0 };
      beh = callTo(beh, bowl, fillCtx());
    }
  };
  const startFeed = (l) => { ui.anim = { kind: 'feed', age: 0, dur: 1.8 }; sound.play('feed'); if (!reduced) spawnPellets(l); };

  // A care action: advance to now first, then act. Refusals are soft toasts; success pops a heart.
  // A sleeping pet: by day (a nap) tapping or petting her wakes her for free; at night the first tap warns and the second wakes her.
  const wakeUp = (now) => {
    if (!isNight(now)) {
      const res = wake(state, now);
      if (res.ok) { state = res.state; ui.anim = { kind: 'pet', age: 0, dur: 0.6 }; say(strings.napWake, 2.4); persist(now); }
      return;
    }
    const w = wakeTap(ui.wakeArmed, ui.clock);
    ui.wakeArmed = w.armedUntil;
    if (!w.wake) { say(strings.wakeWarn, WAKE_WINDOW_S); return; }
    const res = wake(state, now);
    if (res.ok) { state = res.state; ui.anim = { kind: 'grumpy', age: 0, dur: 2 }; say(strings.woke, 3); persist(now); }
  };
  const doAction = (kind) => {
    const l = ui.l;
    const now = Date.now();
    tick(now, true);
    if (state.asleep) {
      if (kind === 'pet' || isNight(now)) wakeUp(now);
      else { say(strings.refuse.asleep); sound.play('cant'); }
      return;
    }
    const r = act(state, kind, now);
    if (!r.ok) { const msg = refuseText(strings, kind, r.reason); if (msg) { say(msg, 2.2); sound.play('cant'); } return; }
    state = r.state;
    persist(now);
    reward(l, kind);
    const cue = kind === 'pet' ? 'pet' : kind === 'play' ? 'play' : kind === 'wash' ? 'eatDone' : null; // (the feed sounds when she starts to eat)
    if (cue) sound.play(cue);
    sound.play('heart', { delay: 0.16 });
    if (kind === 'feed') feedAtBowl(l);
    else if (kind === 'play') {
      ui.anim = { kind: 'play', age: 0, dur: reduced ? 1 : 2.6 };
      if (!reduced && beh) beh = callTo(beh, toFloor(ui.f, ballSpot(l)), fillCtx()); // she runs to where the ball lands
    } else if (kind === 'wash') { ui.anim = { kind: 'wash', age: 0, dur: reduced ? 1.2 : 1.9 }; if (!reduced) spawnSparkles(l); } else ui.anim = { kind: 'pet', age: 0, dur: 1.4 };
  };
  // The lamp (or the bed): put her to bed for a nap. She wakes by herself when sleep is full (logic.advance); refused above 85.
  const doNap = () => {
    const now = Date.now();
    tick(now, true);
    const c = canNap(state);
    if (!c.ok) { const msg = refuseText(strings, 'nap', c.reason); if (msg) { say(msg, 2.2); sound.play('cant'); } return; }
    state = toBed(state, now);
    say(strings.napStart, 3);
    persist(now);
  };

  // The gift button (or G): the one claim. Hearts fly from the button to the counter, a bubble says '+N, racha K', she does the happy pose
  // and the existing 'goal' sparkle plays. Not ready (already claimed today, or a clock set back): a soft line about tomorrow, nothing else.
  const openGift = () => {
    if (ui.screen !== 'game') return;
    const now = Date.now();
    tick(now, true);
    const l = ui.l;
    const from = l?.gift ?? l?.shop;
    const r = claimGift(state, now);
    if (!r.ok) { say(fill(strings.gift.next, { k: giftStatus(state, now).nextStreak }), 2.8); refreshGift(now); return; }
    state = r.state;
    persist(now);
    refreshGift(now);
    ui.giftBubble = { text: fill(strings.gift.got, { n: r.hearts, k: r.streak }), until: ui.clock + 3.6 };
    ui.anim = { kind: 'pet', age: 0, dur: reduced ? 1 : 1.6 };
    shown.pulse = 1;
    sound.play('goal');
    for (let i = 0; i < Math.min(4, r.hearts); i += 1) sound.play('heart', { delay: 0.25 + i * 0.09 });
    if (reduced || !l || !from) return;
    const n = Math.min(10, r.hearts);
    for (let i = 0; i < n && fx.parts.length < 60; i += 1) {
      fx.parts.push({ kind: 'fly', x: from.x + from.w / 2, y: from.y + from.h / 2, x0: from.x + from.w / 2, y0: from.y + from.h / 2, tx: l.hearts.x + 26, ty: l.hearts.y + l.hearts.h / 2, vx: 0, vy: 0, g: 0, age: -i * 0.07, life: 0.8, size: 10 });
    }
    spawnSparkles(l);
  };

  const adoptDog = (dog) => {
    const now = Date.now();
    takeNewer(now);
    state = adopt(state, dog, now);
    freshBody();
    ui.screen = 'game';
    ui.pickBack = false;
    ui.room = 'sala';
    ui.shopOpen = false;
    ui.anim = null;
    lastTick = now;
    shown.needs = { ...state.needs };
    shown.hearts = state.hearts;
    refreshGift(now);
    syncWatch();
    persist(now);
  };

  // ---- The hearts shop ----
  const roomItems = () => CATALOG.filter((it) => it.room === ui.room);
  const shopSays = (text, seconds = 2.8) => { ui.shopNote = { text, until: ui.clock + seconds }; };
  const firstBuyable = () => Math.max(0, roomItems().findIndex((it) => canBuy(state, it.id).ok));
  const openShop = () => {
    if (ui.screen !== 'game') return;
    if (ui.room === 'jardin') { say(strings.garden.noShop, 2.4); sound.play('cant'); return; }
    ui.shopOpen = true;
    ui.shopNote = null;
    ui.tricksOpen = false;
    ui.ball = null;
    ui.shopFocus = firstBuyable();
    ui.armedReset = 0;
    releasePointer();
    releaseKeys();
  };
  const closeShop = () => { ui.shopOpen = false; ui.shopNote = null; };
  // A tap on a decoration: buy it (hearts never go below 0, a second tap on the same one is refused as owned), say what happened, and the
  // prop appears in the room at once. The counter ticks down (shown.hearts, see step); reduced motion shows the new number at once.
  const buyItem = (i) => {
    const item = roomItems()[i];
    if (!item) return;
    const now = Date.now();
    tick(now, true);
    const sh = strings.shop;
    const r = buy(state, item.id);
    if (r.ok) {
      state = r.state;
      persist(now);
      shopSays(sh.bought, 3);
      sound.play('buy');
      const c = ui.sl.items[i];
      if (!reduced) spend.push({ x: c.x + c.w / 2, y: c.y + c.h * 0.45, age: 0, life: 1.1, text: `-${item.price}` });
    } else if (r.reason === 'owned') { shopSays(sh.ownedNote); sound.play('cant'); } else if (r.reason === 'poor') {
      const n = missingFor(state, item.id);
      shopSays(n === 1 ? sh.poorOne : fill(sh.poorNote, { n }));
      sound.play('cant');
    }
  };

  // 'Volver' on the pick screen: back to the pet that lives here, nothing saved or changed (the clock catches up on the next tick).
  const cancelPick = () => {
    if (ui.screen !== 'pick' || !ui.pickBack) return;
    ui.screen = 'game';
    ui.pickBack = false;
    tick(Date.now(), true);
  };
  // ---- The ball thrown with the finger (ball.js) ----
  const ballRadius = (l) => l.object.w * 0.28;
  const ballBox = (l) => { const rad = ballRadius(l); return { x0: l.stage.x + rad, x1: l.stage.x + l.stage.w - rad, y0: l.status.y + l.status.h + rad, y1: ballHome(l).y }; };
  const holdBall = (p) => {
    if (reduced || state.asleep || ui.shopOpen || ui.ball || ui.room !== 'sala') return;
    ui.anim = null;
    ui.errand = null;
    ui.tricksOpen = false;
    ui.ball = { phase: 'held', x: p.x, y: p.y };
  };
  const moveBall = (p) => {
    const box = ballBox(ui.l);
    ui.ball.x = Math.min(box.x1, Math.max(box.x0, p.x));
    ui.ball.y = Math.min(box.y1, Math.max(box.y0, p.y));
  };
  // Let go: a play when the rules allow it; refused (full, cooldown) she fetches all the same, for fun, and nothing is said.
  const letGo = (velocity) => {
    const now = Date.now();
    tick(now, true);
    if (state.asleep || !ui.ball) { ui.ball = null; return; }
    const r = act(state, 'play', now);
    if (r.ok) {
      state = r.state;
      persist(now);
      reward(ui.l, 'play');
      sound.play('heart', { delay: 0.16 });
    }
    sound.play('play');
    ui.ball = throwBall(ui.ball, velocity);
  };
  // Where her paws must be for her mouth to reach the ball.
  const toBall = (l, b) => {
    const facing = b.x < ui.petX ? -1 : 1;
    const m = mouthOffset(state.dog, 0, { stage: stage(state), facing, reduced }, l.pet.r);
    return toFloor(ui.f, { x: b.x - m.x, y: l.pet.feetY });
  };
  const stepBall = (l, dt) => {
    if (!ui.ball || ui.ball.phase === 'held') return;
    const m = mouthOffset(state.dog, ui.clock, { stage: stage(state), facing: beh.facing, reduced }, l.pet.r);
    const was = ui.ball.phase;
    ui.ball = stepFetch(ui.ball, dt, { box: ballBox(l), arrived: beh.state !== 'fetch' && beh.state !== 'follow', mouth: { x: ui.petX + m.x, y: ui.petY + m.y }, home: ballHome(l) });
    const b = ui.ball;
    if (!b) { sound.play('heart'); return; }
    if (b.phase === 'fly' || (b.phase === 'chase' && was === 'fly')) beh = callTo(beh, toBall(l, b), fillCtx(), 'fetch');
    else if (b.phase === 'carry' && was === 'chase') beh = callTo(beh, ui.spots.ball, fillCtx()); // she trots back with it
  };

  // ---- The tricks (tricks.js) ----
  const askTrick = (id) => {
    if (ui.screen !== 'game' || ui.room !== 'sala') return;
    ui.tricksOpen = false;
    if (ui.anim?.kind === 'trick') return; // one at a time
    const now = Date.now();
    tick(now, true);
    const r = practise(state, id, Math.random);
    if (!r.ok) { if (r.reason === 'asleep') { say(strings.refuse.asleep, 2.2); sound.play('cant'); } return; }
    const known = r.state === state; // learnt before: nothing to keep
    state = r.state;
    if (!known) persist(now);
    ui.ball = null;
    ui.errand = null;
    if (beh) beh = placeAt(beh, beh.x, beh.y); // she stops where she is
    ui.anim = { kind: 'trick', act: r.act, age: 0, dur: trickShow(r.act, 0, reduced).dur };
    const words = { trick: strings.tricks.names[id], n: r.count };
    if (r.learnt) {
      say(fill(strings.tricks.learnt, words), 4);
      sound.play('levelUp');
      const y = ui.petY - 2.1 * ui.l.pet.r;
      fx.floats.push({ x: ui.petX, y, age: 0, life: 1.6, text: `+${LEARN_HEARTS}` });
      shown.pulse = 1;
      if (!reduced) popHearts(ui.petX, y + 20, 7);
      return;
    }
    if (!known) say(fill(r.act === id ? strings.tricks.practice : strings.tricks.funny, words), 2.8);
    sound.play(r.act === id ? 'play' : 'greet');
  };

  // ---- The garden (garden.js) ----
  const waterBed = () => {
    const now = Date.now();
    tick(now, true);
    const r = water(state, now);
    if (!r.ok) { say(strings.garden.already, 2.4); sound.play('cant'); return; }
    state = r.state;
    persist(now);
    say(r.bloomed ? strings.garden.bloomed : r.growing ? fill(strings.garden.watered, { n: r.growing }) : strings.garden.full, 3);
    sound.play('wash');
    if (r.bloomed) sound.play('levelUp', { delay: 0.5 });
    ui.pour = reduced ? null : { age: 0, dur: 1.6 };
  };
  const guestAt = () => fromFloor(ui.f, guest.beh);
  const gapN = () => Math.min(0.5, (APART * ui.l.pet.r) / Math.max(1, ui.f.w));
  // Tapping the visitor (or V): they run round each other and hop. A play when the rules allow it, only fun when refused.
  const playWithGuest = () => {
    if (ui.screen !== 'game' || ui.room !== 'jardin') return;
    if (!guest) { say(strings.garden.noVisit, 2.2); return; }
    if (state.asleep || ui.anim?.kind === 'romp') return;
    const now = Date.now();
    tick(now, true);
    const r = act(state, 'play', now);
    if (r.ok) {
      state = r.state;
      persist(now);
      reward(ui.l, 'play');
      sound.play('heart', { delay: 0.16 });
    }
    sound.play('play');
    ui.chase = null;
    ui.anim = { kind: 'romp', age: 0, dur: ROMP_S, centre: (beh.x + guest.beh.x) / 2 };
  };
  const butterflyBox = (l) => {
    const y = l.status.y + l.status.h + 30;
    return { x: l.stage.x + 24, y, w: l.object.x - l.stage.x - 48, h: Math.max(20, FLOOR_Y - 34 - y) };
  };
  const butterflyOut = () => ui.room === 'jardin' && ui.hour >= 7 && ui.hour < 20;
  const butterflyNow = () => butterflyAt(ui.clock, butterflyBox(ui.l), reduced);
  // Tapping the butterfly (or B): she runs after it for a few seconds. Just fun.
  const chaseButterfly = () => {
    if (!butterflyOut() || !beh || state.asleep) return;
    ui.anim = null;
    ui.chase = { age: 0, dur: reduced ? 0.1 : 3 };
    sound.play('greet');
  };
  // What is under a point: the controls first, then the butterfly, then the dogs (the front one wins where they overlap).
  const hitScene = (p) => {
    const id = hitTarget(ui.l, p, ui.petX, ui.petY);
    if ((id && id !== 'pet') || ui.room !== 'jardin') return id;
    if (butterflyOut()) {
      const b = butterflyNow();
      if (Math.hypot(p.x - b.x, p.y - b.y) <= Math.max(30, ui.ts / 2)) return 'butterfly';
    }
    if (!guest) return id;
    const at = guestAt();
    const r = petRect(ui.l, at.x, at.y);
    const onGuest = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    const front = !id || at.y > ui.petY || (at.y === ui.petY && Math.abs(p.x - at.x) < Math.abs(p.x - ui.petX));
    return onGuest && front ? 'guest' : id;
  };

  const activate = (id) => {
    if (ui.screen === 'pick') { if (id === 'cancel') cancelPick(); else if (id) adoptDog(id); return; }
    if (id.startsWith('trick:')) { askTrick(id.slice(6)); return; }
    if (id === 'panel') return;
    if (id === 'jar') {
      if (state.asleep) { say(strings.refuse.asleep, 2.2); sound.play('cant'); } else ui.tricksOpen = !ui.tricksOpen;
      return;
    }
    ui.tricksOpen = false;
    if (id.startsWith('room:')) { ui.room = id.slice(5); if (ui.room === 'jardin') closeShop(); else if (ui.shopOpen) { ui.shopNote = null; ui.shopFocus = 0; } return; }
    if (id === 'can') { waterBed(); return; }
    if (id === 'guest') { playWithGuest(); return; }
    if (id === 'butterfly') { chaseButterfly(); return; }
    if (id === 'sound') { toggleSound(); return; }
    if (id === 'gift') { openGift(); return; }
    if (id === 'shop') { if (ui.shopOpen) closeShop(); else openShop(); return; }
    if (id === 'shop-close') { closeShop(); return; }
    if (id.startsWith('buy:')) { buyItem(Number(id.slice(4))); return; }
    if (id === 'bowl') doAction('feed');
    else if (id === 'ball') { if (!ui.ball) doAction('play'); } // (not while it is out)
    else if (id === 'sponge') say(strings.spongeTip, 2.4); // a tap only shows how: the sponge is dragged
    else if (id === 'lamp') doNap();
    else if (id === 'reset') {
      const r = tapReset(ui.armedReset, ui.clock * 1000);
      ui.armedReset = r.armedUntil;
      if (r.fire) { closeShop(); ui.screen = 'pick'; ui.pickBack = true; ui.chosen = Math.max(0, DOGS.indexOf(state.dog)); flush(); }
    }
  };

  const currentPick = () => pickScreen({ ts: ui.ts, right: W - Math.max(20, ui.reserve), bottom: ui.reserveBottom, cancel: ui.pickBack });
  // Enter or Space in the Baño: a press counts towards three, holding it scrubs for 1.5 s (step); a refusal shows at once.
  const scrubKey = () => {
    const now = Date.now();
    tick(now, true);
    const c = canAct(state, 'wash', now);
    if (!c.ok) { const msg = refuseText(strings, 'wash', c.reason); if (msg) { say(msg, 2.2); sound.play('cant'); } return; }
    ui.lastPress = ui.clock;
    keyHeld = true;
    const r = pressStep(pressAcc, ui.clock);
    pressAcc = r.acc;
    if (r.fire) { keyHeld = false; doAction('wash'); }
  };

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  // With the shop open the panel is modal: its controls and the panel itself answer first; of the rest only the room bar and the shop button
  // stay live (the pet, the room object and the reset button sit under the panel).
  const targetAt = (p) => {
    if (ui.screen === 'pick') return hitPick(currentPick(), p);
    if (!ui.l) return null;
    if (ui.shopOpen && ui.sl) {
      const inShop = hitShop(ui.sl, p);
      if (inShop) return inShop;
      const id = hitTarget(ui.l, p, ui.petX, ui.petY);
      return id && (id === 'shop' || id === 'gift' || id.startsWith('room:')) ? id : null;
    }
    return (ui.tricksOpen ? hitTricks(ui.tl, p) : null) ?? hitScene(p);
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    sound.unlock(); // a key is a gesture: the audio may start now
    if (k === 'm') { toggleSound(); return; }
    if (k === 'p') { if (isPaused()) resume(); else pause(); return; }
    if (k === 'escape' && ui.screen === 'pick' && ui.pickBack && !isPaused()) { e.preventDefault(); cancelPick(); return; }
    if (k === 'escape') { if ((ui.shopOpen || ui.tricksOpen) && !isPaused()) { e.preventDefault(); ui.tricksOpen = false; closeShop(); } return; }
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (!['arrowleft', 'arrowright', 'enter', ' ', 's', 'g', 'c', 'v', 'b', '1', '2', '3'].includes(k)) return;
    e.preventDefault();
    if (isPaused()) { resume(); return; }
    ui.showFocus = true;
    if (k === 'g') { if (ui.screen === 'game') openGift(); return; } // G: the daily gift (nothing on the pick screen)
    if (k === 'c') { if (ui.screen === 'game') activate('reset'); return; } // C: another pet, twice to confirm like the button
    if (ui.screen === 'pick') {
      if (k === 'arrowleft') ui.chosen = Math.max(0, ui.chosen - 1);
      else if (k === 'arrowright') ui.chosen = Math.min(DOGS.length - 1, ui.chosen + 1);
      else if (k === 'enter' || k === ' ') activate(DOGS[ui.chosen]);
      return;
    }
    if (k === 's') { if (ui.shopOpen) closeShop(); else openShop(); return; }
    if (ui.shopOpen) { // the shop: arrows pick an item (or the close button), Enter or Space buys it
      const list = shopControlsOf(ui.sl);
      if (k === 'arrowleft') ui.shopFocus = Math.max(0, ui.shopFocus - 1);
      else if (k === 'arrowright') ui.shopFocus = Math.min(list.length - 1, ui.shopFocus + 1);
      else activate(list[Math.min(ui.shopFocus, list.length - 1)].id);
      return;
    }
    if (k >= '1' && k <= '3') { askTrick(TRICKS[Number(k) - 1]); return; }
    if (k === 'v') { playWithGuest(); return; }
    if (k === 'b') { chaseButterfly(); return; }
    if (k === 'arrowleft') ui.room = moveRoom(ui.room, -1);
    else if (k === 'arrowright') ui.room = moveRoom(ui.room, 1);
    else if (ui.room === 'bano') scrubKey(); // Enter and Space both scrub in the Baño
    else if (k === 'enter') activate(ui.l.object.id);
    else doAction('pet');
  });
  window.addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); if (k === 'enter' || k === ' ') keyHeld = false; });

  canvas.addEventListener('pointerdown', (e) => {
    sound.unlock();
    if (isPaused()) { resume(); return; }
    if (pointer.id !== null) return; // one finger at a time
    const p = toCanvas(e);
    pointer.id = e.pointerId;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.x0 = p.x;
    pointer.y0 = p.y;
    pointer.down = true;
    pointer.start = targetAt(p);
    pointer.samples = [{ x: p.x, y: p.y, t: e.timeStamp / 1000 }];
    ui.showFocus = false;
    if (ui.screen === 'pick' && DOGS.includes(pointer.start)) ui.chosen = DOGS.indexOf(pointer.start);
    try { canvas.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer.id === null && e.pointerType === 'mouse') { const h = toCanvas(e); hover.x = h.x; hover.y = h.y; hover.on = true; }
    if (e.pointerId !== pointer.id) return;
    const p = toCanvas(e);
    pointer.x = p.x;
    pointer.y = p.y;
    if (pointer.start !== 'ball') return;
    pointer.samples = [...pointer.samples.slice(-11), { x: p.x, y: p.y, t: e.timeStamp / 1000 }];
    if (Math.hypot(p.x - pointer.x0, p.y - pointer.y0) >= TAP_SLOP) holdBall(p);
    if (ui.ball?.phase === 'held') moveBall(p);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer.id) return;
    const p = toCanvas(e);
    const start = pointer.start;
    const wasDone = acc.done;
    const tapped = Math.hypot(p.x - pointer.x0, p.y - pointer.y0) < TAP_SLOP && petProgress === 0 && scrubProgress === 0;
    // a drag that started on the ball throws it (under reduced motion it stays a plain tap, as before)
    const t = e.timeStamp / 1000;
    const thrown = start === 'ball' && !reduced && (!tapped || ui.ball?.phase === 'held');
    const velocity = thrown ? flingOf([...pointer.samples, { x: p.x, y: p.y, t }], t) : null;
    if (thrown) {
      if (state.asleep) doAction('play'); // refused (or woken) like a tap
      else holdBall(p); // (when no move came between down and up)
    }
    const held = ui.ball?.phase === 'held' ? ui.ball : null;
    releasePointer();
    if (thrown) {
      if (held) { ui.ball = held; moveBall(p); letGo(velocity); }
      return;
    }
    const end = targetAt(p);
    if (ui.tricksOpen && !start && !end) { ui.tricksOpen = false; return; } // a tap outside the buttons closes them
    if (start === null && end === null && tapped) callToFloor(p); // a tap on the empty floor: she trots there
    if (!start || end !== start) return;
    if (start === 'pet') {
      if (state.asleep) doAction('pet');
      else if (!wasDone) ui.anim = { kind: 'pet', age: 0, dur: 0.6 }; // a plain tap on her: a little hop, no reward
    } else activate(start);
  });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover.on = false; });
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);
  window.addEventListener('blur', () => { releasePointer(); releaseKeys(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { ui.ball = null; releasePointer(); flush(); sound.sync(); } else { looks = loadLooks(storage); tick(Date.now(), true); syncWatch(); sound.sync(); }
  });
  window.addEventListener('pagehide', flush);

  const currentLayout = () => {
    const right = W - Math.max(20, ui.reserve);
    const key = `${ui.ts}|${right}|${ui.reserveBottom}|${ui.room}|${ui.giftReady}`;
    if (key !== layoutKey || !ui.l) {
      layoutKey = key;
      ui.l = layout({ ts: ui.ts, right, bottom: ui.reserveBottom, room: ui.room, gift: ui.giftReady });
      ui.f = floorRect(ui.l); // where her paws may stand, and the normalized places she waits at
      ui.spots = floorSpots(ui.l);
      ui.sl = shopLayout(ui.l);
      ui.tl = trickLayout(ui.l);
      ui.decor = decorRects(ui.l);
    }
    return ui.l;
  };

  // What the behaviour machine reads each frame (one reused object; the machine copies what it keeps). `busy`: an action animation is
  // playing (unless she is still trotting to it), or a hand is on her (petting, the sponge, the keys): she stands still.
  const fillCtx = () => {
    const c = bctx;
    c.room = ui.room;
    c.needs = state.needs;
    c.asleep = state.asleep;
    c.reduced = reduced;
    c.objects = ui.spots;
    c.floor = ui.f;
    const src = pointer.id !== null ? pointer : hover.on ? hover : null;
    if (src && ui.f) { const n = toFloor(ui.f, src); bptr.x = n.x; bptr.y = n.y; bptr.down = pointer.down; c.pointer = bptr; } else c.pointer = null;
    const hands = (pointer.down && (pointer.start === 'pet' || pointer.start === 'sponge')) || scrubbing || keyHeld || petProgress > 0;
    c.busy = hands || (ui.anim !== null && !(beh && (beh.state === 'follow' || beh.state === 'fetch')));
    return c;
  };
  // A tap on empty floor (not on a control or on her, not a drag, not while she sleeps or an animation plays): she trots there.
  const callToFloor = (p) => {
    const l = ui.l;
    if (ui.anim?.kind === 'sit' || ui.anim?.kind === 'hello') ui.anim = null; // a call ends the sitting
    if (!l || !beh || state.asleep || ui.anim || ui.errand || ui.ball || ui.shopOpen || isPaused()) return;
    if (p.y < FLOOR_Y || p.x < l.stage.x || p.x > l.stage.x + l.stage.w) return;
    beh = callTo(beh, toFloor(ui.f, p), fillCtx());
  };

  // Where the sponge rests on the Baño shelf (matches drawShelf) and whether it is out of the shelf (in the hand, or on its way back).
  const shelfPoint = (l) => ({ x: l.object.x + l.object.w * 0.38, y: l.object.y + l.object.h - 26 - l.object.h * 0.17 });
  const spongeOut = (l) => {
    const sp = shelfPoint(l);
    const d = Math.hypot(ui.sponge.x - sp.x, ui.sponge.y - sp.y);
    return { out: d > 4 || scrubbing || (pointer.down && pointer.start === 'sponge') || keyHeld, d };
  };

  // ---- Per-frame update (frozen while paused) ----
  const step = (dt) => {
    ui.clock += dt;
    if (ui.toast && ui.clock > ui.toast.until) ui.toast = null;
    if (ui.shopNote && ui.clock > ui.shopNote.until) ui.shopNote = null;
    if (ui.giftBubble && ui.clock > ui.giftBubble.until) ui.giftBubble = null;
    if (ui.armedReset && ui.clock * 1000 > ui.armedReset) ui.armedReset = 0;
    if (ui.screen !== 'game') return;
    const l = currentLayout();
    if (ui.anim) {
      ui.anim.age += dt;
      if (ui.anim.age >= ui.anim.dur) { if (ui.anim.kind === 'feed') sound.play('eatDone'); ui.anim = null; }
    }
    // drag over the pet: 0.9 s of continuous drag is one pet
    const over = !ui.shopOpen && !ui.tricksOpen && pointer.down && (pointer.start === null || pointer.start === 'pet') && hitScene(pointer) === 'pet' && !state.asleep;
    const r = petStep(acc, { down: pointer.down, over }, dt);
    acc = r.acc;
    petProgress = r.progress;
    if (over && !r.acc.done) sound.play('pet'); // a held drag purrs (the cue is throttled to one a second)
    if (over && !r.acc.done && !reduced) {
      heartTimer -= dt;
      if (heartTimer <= 0) { heartTimer = 0.35; popHearts(ui.petX, ui.petY - 2 * l.pet.r, 1); }
    }
    if (r.fire) doAction('pet');
    // the sponge: dragged from its shelf over the pet, or held with the keyboard; the same accumulator as petting, 1.5 s
    const inBath = ui.room === 'bano';
    const dragging = inBath && pointer.down && pointer.start === 'sponge';
    const wantScrub = inBath && ((dragging && hitTarget(l, pointer, ui.petX, ui.petY) === 'pet') || keyHeld);
    if (!wantScrub) { scrubChecked = false; scrubBlocked = false; } else if (!scrubChecked) {
      scrubChecked = true; // asked once when the sponge first touches her: a clean (or sleeping) pet is refused at once, not after 1.5 s
      const c = canAct(state, 'wash', Date.now());
      scrubBlocked = !c.ok;
      if (!c.ok) { const msg = refuseText(strings, 'wash', c.reason); if (msg) { say(msg, 2.2); sound.play('cant'); } }
    }
    scrubbing = wantScrub && !scrubBlocked;
    strokeT -= dt;
    if (scrubbing && strokeT <= 0) { sound.play('wash', { variant: strokeN % 3 }); strokeN += 1; strokeT = 0.32; } // one bubble blip per scrub stroke
    const sr = scrubStep(scrubAcc, { down: scrubbing, over: scrubbing }, dt);
    scrubAcc = sr.acc;
    scrubProgress = sr.progress;
    if (sr.fire) { keyHeld = false; doAction('wash'); }
    const body = { x: ui.petX - 0.85 * l.pet.r, y: ui.petY - 2.1 * l.pet.r, w: 1.7 * l.pet.r, h: 1.9 * l.pet.r };
    bubbles = stepBubbles(bubbles, dt, { rate: scrubbing && !reduced ? 22 : 0, area: body });
    const shelf = shelfPoint(l);
    const hand = dragging ? { x: pointer.x, y: pointer.y } : keyHeld || ui.clock - ui.lastPress < 0.5 ? { x: ui.petX, y: ui.petY - 1.0 * l.pet.r } : shelf;
    if (ui.sponge.x === 0 || reduced) { ui.sponge.x = hand.x; ui.sponge.y = hand.y; } else {
      ui.sponge.x = approach(ui.sponge.x, hand.x, dt, dragging ? 30 : 14);
      ui.sponge.y = approach(ui.sponge.y, hand.y, dt, dragging ? 30 : 14);
    }
    for (const n of NEEDS) shown.needs[n] = reduced ? state.needs[n] : approach(shown.needs[n], state.needs[n], dt, 5);
    shown.hearts = reduced ? state.hearts : state.hearts < shown.hearts ? dropCounter(shown.hearts, state.hearts, dt, 12) : stepCounter(shown.hearts, state.hearts, dt, 6);
    for (const f of spend) f.age += dt;
    spend = spend.filter((f) => f.age < f.life);
    shown.pulse = Math.max(0, shown.pulse - dt * 3);
    // the pet's life: the behaviour state machine decides where she is; the floor rectangle maps it to the canvas (and she looks at the finger)
    if (behRoom !== ui.room) { // the first frame and every room change: each room remembers where she stood, and she greets
      if (behRoom !== null && !state.asleep) sound.play('greet');
      if (beh) mem[behRoom] = { x: beh.x, y: beh.y, facing: beh.facing };
      ui.errand = null;
      ui.ball = null;
      ui.tricksOpen = false;
      beh = enterRoom(createBehavior(mem[ui.room] ?? ui.spots.home), fillCtx());
      behRoom = ui.room;
      ui.chase = null;
      ui.pour = null;
      guest = null;
      if (['romp', 'sit', 'hello'].includes(ui.anim?.kind)) ui.anim = null;
    }
    if (ui.errand) { // she was sent to the bowl: the eating starts when she gets there (or after a safe 4 s)
      ui.errand.t += dt;
      if (beh.state !== 'follow' || ui.errand.t > 4) { ui.errand = null; startFeed(l); }
    }
    if (state.asleep || reduced) { ui.ball = null; if (state.asleep) ui.tricksOpen = false; }
    stepBall(l, dt);
    if (ui.chase) {
      ui.chase.age += dt;
      if (state.asleep) ui.chase = null;
      else if (ui.chase.age < ui.chase.dur) beh = callTo(beh, toFloor(ui.f, { x: butterflyNow().x, y: l.pet.feetY }), fillCtx(), 'fetch');
      else { ui.chase = null; ui.anim = { kind: 'pet', age: 0, dur: 0.9 }; sound.play('play'); }
    }
    if (ui.pour) { ui.pour.age += dt; if (ui.pour.age >= ui.pour.dur) ui.pour = null; }
    beh = stepBehavior(beh, dt, fillCtx(), Math.random);
    stepGuest(dt);
    const at = fromFloor(ui.f, beh);
    ui.petX = at.x;
    ui.petY = at.y;
    const lie = state.asleep && isSettled(beh);
    // she lies on the mattress; in the tub a sheet's lying dog goes up so that her head rests over the rim
    const lift = !lie ? 0 : ui.room === 'dormitorio' ? 0.42 * l.pet.r : ui.room === 'bano' && artReady(state.dog, looks[state.dog]) ? TUB_LIFT * l.pet.r : 0;
    ui.lift = reduced ? lift : approach(ui.lift, lift, dt, 8);
    for (const p of fx.parts) {
      p.age += dt;
      if (p.kind === 'fly') { // a gift heart: an arc from the button to the counter (waits while its age is negative)
        const k = Math.min(1, Math.max(0, p.age / p.life));
        const e = k * k * (3 - 2 * k);
        p.x = p.x0 + (p.tx - p.x0) * e;
        p.y = p.y0 + (p.ty - p.y0) * e - Math.sin(Math.PI * e) * 50;
      } else { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    }
    fx.parts = fx.parts.filter((p) => p.age < p.life);
    for (const f of fx.floats) f.age += dt;
    fx.floats = fx.floats.filter((f) => f.age < f.life);
  };

  // The visitor: there while the garden is open, it strolls like her, keeps its own place, and now and then they sit side by side.
  const stepGuest = (dt) => {
    const want = ui.room === 'jardin' ? ui.visitor : null;
    if (guest && guest.dog !== want) { guest = null; if (ui.anim?.kind === 'romp') ui.anim = null; }
    if (!want) return;
    const gap = gapN();
    Object.assign(gctx, { reduced, floor: ui.f });
    if (!guest) {
      const from = createBehavior({ x: apart(beh.x, beh.x < 0.5 ? 1 : 0, gap), y: 0.6, facing: beh.x < 0.5 ? -1 : 1 });
      guest = { dog: want, beh: enterRoom(from, gctx), t: 0, nextSit: 9 + Math.random() * 6, hello: false, sitting: false };
      guest.beh.tx = apart(beh.tx, guest.beh.x, gap); // it trots in to its own place, beside where she is heading
    }
    guest.t += dt;
    if (ui.anim?.kind === 'romp') {
      const m = romp(reduced ? ROMP_S : ui.anim.age, ui.anim.centre, gap);
      const place = (b, to) => ({ ...placeAt(b, to.x, to.y), facing: m.running ? (to.x < b.x ? -1 : 1) : b.facing });
      beh = place(beh, m.pet);
      guest.beh = place(guest.beh, m.guest);
      if (!m.running) { beh.facing = 1; guest.beh.facing = -1; }
      const at = fromFloor(ui.f, beh);
      ui.petX = at.x;
      ui.petY = at.y;
      return;
    }
    if (!guest.hello && guest.t > 1.2) { // they greet when she comes in
      guest.hello = true;
      say(fill(strings.garden.visit, { name: DEFAULT_NAMES[want] }), 3);
      if (!state.asleep && !ui.anim && !ui.chase) {
        ui.anim = { kind: 'hello', age: 0, dur: 1.4 };
        if (!reduced) popHearts((ui.petX + guestAt().x) / 2, ui.petY - 2.2 * ui.l.pet.r, 3);
      }
    }
    const calm = !state.asleep && !ui.anim && !ui.chase && (beh.state === 'idle' || beh.state === 'rest');
    if (!reduced && calm && guest.t > guest.nextSit) {
      guest.sitting = true;
      guest.nextSit = guest.t + 14 + Math.random() * 10;
      const side = apart(beh.x, guest.beh.x, gap) > beh.x ? gap : -gap;
      guest.beh = callTo(guest.beh, { x: apart(beh.x, beh.x + side, gap), y: beh.y }, gctx);
    }
    gctx.busy = ui.anim?.kind === 'sit' || ui.anim?.kind === 'hello';
    guest.beh = stepBehavior(guest.beh, dt, gctx, Math.random);
    if (guest.sitting && guest.beh.arrived) {
      guest.sitting = false;
      if (calm) ui.anim = { kind: 'sit', age: 0, dur: 3.5 };
    }
    // never one on top of the other: when both stand too close the visitor moves over (at once when it cannot walk there)
    const x = apart(beh.x, guest.beh.x, gap);
    if (x !== guest.beh.x && reduced) guest.beh = placeAt(guest.beh, x, guest.beh.y);
    else if (x !== guest.beh.x && beh.arrived && guest.beh.arrived) guest.beh = callTo(guest.beh, { x, y: guest.beh.y }, gctx);
  };

  // The ball: at rest on its slot, or thrown to a spot on the pet's side, bounced and brought back (the play animation).
  const ballHome = (l) => ({ x: l.object.x + l.object.w / 2, y: l.object.y + l.object.h - l.object.w * 0.3 });
  const ballSpot = (l) => ({ x: l.stage.x + l.pet.r * 1.0, y: l.pet.feetY - l.pet.r * 0.2 });
  const ballAtNow = (l) => {
    const home = ballHome(l);
    if (ui.ball) return { x: ui.ball.x, y: ui.ball.y, air: ui.ball.phase !== 'carry' && ui.ball.y < home.y - 2 };
    if (ui.anim?.kind !== 'play' || reduced) return { ...home, air: 0 };
    const a = ui.anim.age;
    const spot = ballSpot(l);
    if (a < 0.9) return { ...arcAt(a, 0.9, home, spot, 140), air: 1 };
    if (a < 1.8) return { x: spot.x, y: spot.y - Math.abs(Math.sin((a - 0.9) * 7)) * 14, air: 0 };
    return { ...arcAt(a - 1.8, 0.8, spot, home, 90), air: 1 };
  };

  // ---- Drawing ----
  const drawTheBall = (l) => {
    const b = ballAtNow(l);
    if (b.air) { ctx.beginPath(); ctx.ellipse(b.x, l.pet.feetY, 16, 5, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,20,90,0.2)'; ctx.fill(); }
    drawBall(ctx, b.x, b.y, ballRadius(l), reduced ? 0 : b.x * 0.05);
  };
  // In the finger or in her mouth the ball is in front of her.
  const ballInFront = () => ['held', 'carry', 'drop'].includes(ui.ball?.phase);
  const star = (cx, cy, rad, filled) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 ? rad * 0.48 : rad;
      ctx.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
    }
    ctx.closePath();
    ctx.fillStyle = filled ? '#ffc61a' : '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = filled ? '#9a6400' : '#8a6aa8';
    ctx.stroke();
  };
  // The three trick buttons: the name, her doing it, and a star per practice.
  const drawTricks = () => {
    const counts = tricksOf(state);
    plate(ctx, ui.tl.panel, 0.9, 20);
    for (const c of ui.tl.items) {
      candy(ctx, c, counts[c.trick] >= PRACTICES ? 'gift' : 'cream');
      text(ctx, strings.tricks.names[c.trick], c.x + c.w / 2, c.y + 17, 20, INK, 'center', c.w - 10);
      const r = Math.max(12, (c.h - 56) / 2.5);
      drawPet(ctx, { dog: state.dog, look: looks[state.dog], pose: c.trick === 'sit' ? 'idle' : c.trick, t: 0, stage: 'adulta', reduced: true, dpx: artScale }, c.x + c.w / 2, c.y + c.h - 28, r);
      const gap = Math.min(20, (c.w - 16) / PRACTICES);
      for (let i = 0; i < PRACTICES; i += 1) star(c.x + c.w / 2 + (i - (PRACTICES - 1) / 2) * gap, c.y + c.h - 16, gap * 0.48, i < counts[c.trick]);
    }
  };
  const drawFx = () => {
    for (const p of fx.parts) {
      if (p.kind === 'fly') { if (p.age >= 0) { ctx.globalAlpha = 1; heart(ctx, p.x, p.y, p.size, PINK); } continue; }
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      if (p.kind === 'heart') heart(ctx, p.x, p.y, p.size, PINK);
      else if (p.kind === 'spark') sparkle(ctx, p.x, p.y, p.size, '#ffd23f');
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fillStyle = '#c98a4b'; ctx.fill(); }
    }
    for (const f of fx.floats) {
      const { alpha, rise } = floatAt(f.age, f.life, reduced);
      ctx.globalAlpha = alpha;
      text(ctx, f.text, f.x, f.y - rise, 28, PINK);
    }
    ctx.globalAlpha = 1;
  };

  const drawBubbles = (list) => {
    for (const b of list) {
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 - (b.age / b.life) ** 2)) * 0.9;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = WATER;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, Math.max(1.5, b.r * 0.2), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  // The pose of either dog while they are together: hopping to greet, running then hopping, sitting; standing still when motion is reduced.
  const guestPose = (pose) => {
    const kind = ui.anim?.kind;
    if (kind === 'hello') return reduced ? 'stand' : 'happy';
    if (kind === 'romp') return reduced ? 'happy' : romp(ui.anim.age, ui.anim.centre, gapN()).running ? 'walk' : 'happy';
    if (kind === 'sit') return 'idle';
    return reduced && !kind ? 'stand' : pose;
  };
  const drawGuest = (l) => {
    const at = guestAt();
    const hint = poseHint(guest.beh);
    const base = hint === 'walk' || hint === 'rest' || hint === 'beg' ? hint : 'idle';
    const shadowW = l.pet.r * 0.95;
    ctx.beginPath();
    ctx.ellipse(at.x, at.y + 2, shadowW, shadowW * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(60,20,90,0.2)';
    ctx.fill();
    drawPet(ctx, { dog: guest.dog, look: looks[guest.dog], pose: state.asleep ? base : guestPose(base), t: ui.clock + 1.7, stage: 'adulta', reduced, facing: guest.beh.facing, gaze: guest.beh.lookX, dpx: artScale }, at.x, at.y, l.pet.r);
  };
  // Two dogs: the one further back is drawn first.
  const drawDogs = (l) => {
    if (ui.room !== 'jardin' || !guest) { drawPetScene(l); return; }
    const back = guestAt().y <= ui.petY;
    if (back) drawGuest(l);
    drawPetScene(l);
    if (!back) drawGuest(l);
  };
  const drawButterfly = () => {
    const b = butterflyNow();
    const flap = reduced ? 1 : 0.25 + 0.75 * Math.abs(Math.sin(ui.clock * 11));
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(reduced ? -0.2 : Math.sin(ui.clock * 1.7) * 0.3);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#5a1f78';
    for (const s of [-1, 1]) {
      for (const [dx, dy, rx, ry, color] of [[11, -5, 12, 10, '#c45cf0'], [8, 9, 8, 7, '#ff86c8']]) {
        ctx.beginPath();
        ctx.ellipse(s * dx * flap, dy, rx * flap, ry, s * -0.4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(s * 11 * flap, -5, 3.5 * flap, 0, Math.PI * 2);
      ctx.fillStyle = '#fff6d0';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(s * 3, -18, s * 7, -19);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, 1, 3, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4a2a63';
    ctx.fill();
    ctx.restore();
  };
  // The can flies over the bed, tips and pours.
  const drawPour = (l) => {
    const o = l.object;
    const k = ui.pour.age / ui.pour.dur;
    const go = Math.max(0, Math.min(1, k / 0.3, (1 - k) / 0.2));
    const to = { x: BED.x + BED.w * 0.55, y: BED.y - o.h * 0.75 };
    const x = o.x + (to.x - o.x) * go;
    const y = o.y + (to.y - o.y) * go;
    ctx.save();
    ctx.translate(x + o.w / 2, y + o.h / 2);
    ctx.rotate(-0.6 * go);
    drawCan(ctx, { x: -o.w / 2, y: -o.h / 2, w: o.w, h: o.h });
    ctx.restore();
    if (go < 1) return;
    ctx.fillStyle = WATER;
    for (let i = 0; i < 12; i += 1) {
      const phase = (ui.clock * 1.8 + i / 12) % 1;
      ctx.beginPath();
      ctx.arc(x + o.w * 0.05 - phase * 40 + (i % 3) * 9, y + o.h * 0.4 + phase * phase * 95, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const drawPetScene = (l) => {
    const kind = ui.anim?.kind;
    const bath = ui.room === 'bano';
    const bed = ui.room === 'dormitorio';
    const asleepNow = state.asleep && isSettled(beh); // on her way to bed she still walks: the sleep pose waits until she lies down
    const m = state.asleep && !asleepNow ? 'contenta' : mood(state);
    let pose = poseFor({ mood: m, asleep: asleepNow, action: scrubProgress > 0 ? 'wash' : petProgress > 0 ? 'pet' : kind }, ui.clock, { calm: reduced });
    if (!asleepNow && kind === 'grumpy') pose = 'sad';
    const show = kind === 'trick' && !asleepNow ? trickShow(ui.anim.act, ui.anim.age, reduced) : null;
    if (show) pose = show.pose;
    const chum = ui.room === 'jardin' && Boolean(guest) && !state.asleep;
    if (chum) pose = guestPose(pose);
    // her life shows through the pose when no care animation, sleep or mood decides it: walking and begging win, resting sits, the rest is idle
    const hint = poseHint(beh);
    if (!kind && !(scrubProgress > 0) && !(petProgress > 0) && !asleepNow && !(chum && reduced) && (pose === 'idle' || pose === 'happy' || pose === 'sad')) {
      if (hint === 'walk' || hint === 'beg') pose = hint;
      else if (hint === 'rest' && pose === 'idle') pose = 'rest';
    }
    const st = stage(state);
    const feet = ui.petY - ui.lift;
    const shadowW = l.pet.r * 0.95 * stageScale(st);
    if (bath) drawPiece(ctx, 'tubBack', l.pet.r, l.pet.home, l.pet.feetY);
    if (bed) drawPiece(ctx, 'bedBack', l.pet.r, l.pet.home, l.pet.feetY);
    if (ui.lift < 1) {
      ctx.beginPath();
      ctx.ellipse(ui.petX, ui.petY + 2, shadowW, shadowW * 0.22, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(60,20,90,0.2)';
      ctx.fill();
    }
    drawPet(ctx, { dog: state.dog, look: looks[state.dog], pose, t: show ? show.t : ui.clock, stage: st, mood: m, reduced, facing: show ? 1 : beh?.facing, gaze: show ? 0 : beh?.lookX, inBed: bed, dpx: artScale }, ui.petX, feet, l.pet.r);
    if (bath) drawPiece(ctx, 'tubFront', l.pet.r, l.pet.home, l.pet.feetY);
    if (bed && ui.lift > 0.2 * l.pet.r) drawPiece(ctx, 'bedFront', l.pet.r, l.pet.home, l.pet.feetY);
    const ring = scrubProgress > 0 ? scrubProgress : petProgress;
    if (ring > 0 && ring < 1 && !state.asleep) {
      ctx.beginPath();
      ctx.arc(ui.petX, ui.petY - 1.1 * l.pet.r, l.pet.r * 1.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ring);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = scrubProgress > 0 ? WATER : PINK;
      ctx.stroke();
    }
    const body = { x: ui.petX - 0.85 * l.pet.r, y: ui.petY - 2.1 * l.pet.r, w: 1.7 * l.pet.r, h: 1.9 * l.pet.r };
    if (reduced) {
      if (scrubbing) drawBubbles(staticBubbles(body)); // three still bubbles, no particles
      if (kind === 'wash') for (const [dx, dy, k] of [[-0.7, -1.7, 0.16], [0.75, -1.2, 0.2], [0.05, -2.2, 0.14]]) sparkle(ctx, ui.petX + dx * l.pet.r, ui.petY + dy * l.pet.r, k * l.pet.r, '#ffd23f');
    } else drawBubbles(bubbles.list);
  };

  // The sponge in the player's hand (or resting on its shelf, drawn with the shelf): over everything, wobbling while it scrubs.
  const drawHandSponge = (l) => {
    const sp = spongeOut(l);
    if (!sp.out) return;
    const wob = scrubbing && !reduced ? Math.sin(ui.clock * 28) * 7 : 0;
    const size = l.object.h * 0.28 * (1 + 0.6 * Math.min(1, sp.d / 120));
    drawSponge(ctx, ui.sponge.x + wob, ui.sponge.y + (scrubbing && !reduced ? Math.cos(ui.clock * 23) * 3 : 0), size, scrubbing);
  };

  // One need: a coloured badge with its icon, the name, and a glossy meter with quarter marks.
  const drawNeed = (row) => {
    const value = state.needs[row.need];
    const tier = needTier(value);
    const color = TIER_COLOR[tier];
    const ic = row.icon;
    ctx.beginPath();
    ctx.arc(ic.x + ic.w / 2, ic.y + ic.h / 2, ic.w / 2 + 2, 0, Math.PI * 2);
    ctx.fillStyle = NEED_COLOR[row.need];
    ctx.fill();
    needIcon(ctx, row.need, { x: ic.x + ic.w * 0.17, y: ic.y + ic.h * 0.17, w: ic.w * 0.66, h: ic.h * 0.66 }, '#ffffff');
    text(ctx, strings.needs[row.need], row.label.x + 2, row.y + row.h / 2, 18, INK, 'left', row.label.w - 2);
    const b = row.bar;
    roundRect(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, (b.h + 4) / 2);
    ctx.fillStyle = '#4a2a63';
    ctx.fill();
    ctx.globalAlpha = tier === 'warn' ? warnPulse(ui.clock, reduced) : 1;
    const fw = Math.max(b.h, b.w * barFill(shown.needs[row.need]));
    roundRect(ctx, b.x, b.y, fw, b.h, b.h / 2);
    ctx.fillStyle = color;
    ctx.fill();
    roundRect(ctx, b.x + 3, b.y + 2, Math.max(1, fw - 6), b.h * 0.3, b.h * 0.15);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (const k of [0.25, 0.5, 0.75]) ctx.fillRect(b.x + b.w * k - 1, b.y + 2, 2, b.h - 4);
    ctx.lineWidth = tier === 'warn' ? 3 : 1.5;
    roundRect(ctx, b.x - 2, b.y - 2, b.w + 4, b.h + 4, (b.h + 4) / 2);
    ctx.strokeStyle = tier === 'warn' ? '#e0700a' : '#c9973a';
    ctx.stroke();
    if (tier !== 'ok') { // a shape as well as a colour: a dot when she will need it soon, a '!' when she needs it now
      const mx = b.x + b.w - b.h * 0.9;
      ctx.beginPath();
      ctx.arc(mx, b.y + b.h / 2, b.h * (tier === 'warn' ? 0.85 : 0.45), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      if (tier === 'warn') text(ctx, '!', mx, b.y + b.h / 2 + 1, Math.max(10, b.h), '#8a3f00');
    }
  };

  const drawHud = (l) => {
    for (const r of l.rooms) {
      const on = ui.room === r.room;
      candy(ctx, r, on ? 'on' : 'cream');
      const fg = on ? '#ffffff' : INK;
      if (l.labels) { // icon square on the left, the name beside it
        const icon = r.h * 0.22;
        roomIcon(ctx, r.room, r.x + 11 + icon, r.y + r.h / 2 - 1, icon, fg);
        const x0 = r.x + 16 + 2 * icon;
        const space = r.x + r.w - 5 - x0;
        fitLabel(ctx, strings.rooms[r.room], x0 + space / 2, r.y + r.h / 2, 16, fg, { maxWidth: space, weight: 800, font: DISPLAY_FONT });
      } else roomIcon(ctx, r.room, r.x + r.w / 2, r.y + r.h / 2 - 1, r.h * 0.3, fg);
      const tier = roomTier(r.room, state.needs);
      if (tier !== 'ok' && !state.asleep) { // the attention dot of the need that lives in this room
        ctx.beginPath();
        ctx.arc(r.x + r.w - 10, r.y + 10, 8, 0, Math.PI * 2);
        ctx.fillStyle = TIER_COLOR[tier];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      if (r.room === 'jardin' && ui.visitor) pawMark(ctx, r.x + r.w - 10, r.y + 10, 5);
    }
    const sb = l.shop; // the shop: a bag beside the hearts; a green dot when she could already buy something
    candy(ctx, sb, ui.shopOpen ? 'on' : 'cream');
    bagIcon(ctx, sb.x + sb.w / 2, sb.y + sb.h / 2 - sb.h * 0.04, sb.h * 0.26, ui.shopOpen ? '#ffffff' : INK);
    const sp = l.sound; // the speaker: the mute button, struck through while muted
    candy(ctx, sp, sound.muted ? 'alarm' : 'cream');
    drawSpeaker(ctx, sp, sound.muted);
    if (l.gift) { // the daily gift: a present with a bounce (still under reduced motion) and a ring so it is noticed
      const g = l.gift;
      const bounce = reduced ? 0 : -Math.abs(Math.sin(ui.clock * 4.2)) * Math.min(7, g.h * 0.16);
      candy(ctx, g, 'gift');
      giftIcon(ctx, g.x + g.w / 2, g.y + g.h / 2 + g.h * 0.06 + bounce, g.h * 0.27);
    }
    const goal = nextGoal(state);
    if (!ui.shopOpen && ui.room !== 'jardin' && goal && state.hearts >= goal.price) {
      ctx.beginPath();
      ctx.arc(sb.x + sb.w - 10, sb.y + 10, 8, 0, Math.PI * 2);
      ctx.fillStyle = TIER_COLOR.ok;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    const h = l.hearts;
    plate(ctx, h, 0.96, 22);
    const sc = 1 + 0.2 * shown.pulse;
    heart(ctx, h.x + 26, h.y + h.h / 2 + 1, 14 * sc, '#8c1c56');
    heart(ctx, h.x + 26, h.y + h.h / 2, 12 * sc, PINK);
    sparkle(ctx, h.x + 22, h.y + h.h / 2 - 5, 4, '#ffffff');
    text(ctx, `${Math.round(shown.hearts)}`, h.x + 50, h.y + h.h / 2, 22, INK, 'left', h.w - 62);
    plate(ctx, l.panel, 0.94, 16);
    for (const row of l.rows) {
      if (state.asleep && row.need === 'sleep') { // her sleep bar rises in real time: say so
        roundRect(ctx, row.x - 4, row.y + 1, row.w + 8, row.h - 2, 8);
        ctx.lineWidth = 3;
        ctx.strokeStyle = WATER;
        ctx.stroke();
      }
      drawNeed(row);
    }
    const hint = soonHint(state.needs, strings, state.asleep);
    const roomHint = inputMode.hint(strings, HINT_KEY[ui.room] ?? 'hintSala');
    const napLine = state.asleep ? sleepLine(wakesIn(state, Date.now()), strings) : null;
    // asleep: how long until she wakes (in the Dormitorio it alternates with how to wake her); awake: the need she asks for, or the room's hint
    const gk = `${state.hearts}|${state.owned?.length ?? 0}|${state.dog}`;
    if (gk !== goalKey) { goalKey = gk; goalText = goalHint(state, strings); }
    // after a claim, 'Regalo de mañana: racha K+1' takes one turn in three of the idle line (never under reduced motion: that line stays still)
    const giftLine = ui.giftReady ? inputMode.hint(strings.gift, 'hint') : !reduced && ui.giftStreak > 0 && Math.floor(ui.clock / 4) % 3 === 2 ? fill(strings.gift.next, { k: ui.giftNext }) : null;
    const hintText = ui.tricksOpen ? inputMode.hint(strings.tricks, 'hint') : state.asleep ? (!napLine ? strings.refuse.asleep : ui.room === 'dormitorio' && !reduced && Math.floor(ui.clock / 4) % 2 ? roomHint : napLine) : hint?.text ?? (ui.giftReady ? giftLine : null) ?? goalText ?? giftLine ?? roomHint;
    plate(ctx, l.hint, 0.95, 12);
    textBox(ctx, hintText, l.hint, hint?.tier === 'warn' ? '#8a3f00' : INK, 18);
    const st = fill(strings.status, { name: state.name, stage: strings.stages[stage(state)], mood: strings.moods[mood(state)] });
    plate(ctx, l.status, 0.92, 14);
    fitLabel(ctx, st, l.status.x + l.status.w / 2, l.status.y + l.status.h / 2 + 1, 18, INK, { maxWidth: l.status.w - 12, weight: 800, font: DISPLAY_FONT });
    const rs = l.reset;
    candy(ctx, rs, ui.armedReset ? 'alarm' : 'cream', 16);
    textBox(ctx, ui.armedReset ? strings.resetConfirm : strings.reset, rs, ui.armedReset ? '#8c1c14' : INK, 18);
    if (ui.toast) { plate(ctx, l.toast, 0.97, 14); textBox(ctx, ui.toast.text, l.toast, '#7a2a6a', 18); }
    if (ui.giftBubble) { // '+4, racha 3' under the status plate, over the wall
      const bw = Math.min(320, l.stage.w - 20);
      const b = { x: l.stage.x + (l.stage.w - bw) / 2, y: l.status.y + l.status.h + 10, w: bw, h: 44 };
      plate(ctx, b, 0.97, 22);
      textBox(ctx, ui.giftBubble.text, b, '#b80f70', 24);
    }
  };

  // The shop panel: three cells (preview, name, price badge, state) and a close button over the stage, a bubble with the last answer.
  const drawShop = () => {
    const sl = ui.sl;
    const sh = strings.shop;
    const items = roomItems();
    const controls = shopControlsOf(sl);
    const pn = sl.panel;
    baker.draw(ctx, `shop:${Math.round(pn.w)}x${Math.round(pn.h)}`, pn.x, pn.y, pn.w, pn.h, (g) => {
      drawPanel(g, 0, 0, pn.w, pn.h, { r: 20, top: '#c98a5a', bottom: '#8a5230', stroke: '#ffd566', line: 4, sheen: 'rgba(255,235,200,0.6)' });
      roundRect(g, 7, 7, pn.w - 14, pn.h - 14, 14);
      g.fillStyle = vertical(g, 0, pn.h, [[0, '#fff6fb'], [1, '#f6d9ee']]);
      g.fill();
    }, 24);
    if (sl.title) textBox(ctx, fill(sh.title, { room: strings.rooms[ui.room] }), sl.title, INK, 22);
    sl.items.forEach((c, i) => {
      const it = items[i];
      const isOwned = ownedIds(state).includes(it.id);
      const ok = canBuy(state, it.id).ok;
      roundRect(ctx, c.x, c.y + 3, c.w, c.h, 14);
      ctx.fillStyle = 'rgba(90,30,70,0.25)';
      ctx.fill();
      roundRect(ctx, c.x, c.y, c.w, c.h, 14);
      ctx.fillStyle = isOwned ? '#e3f7ea' : ok ? '#ffffff' : '#ece2f4';
      ctx.fill();
      ctx.lineWidth = ok ? 4 : 2;
      ctx.strokeStyle = isOwned ? '#2f9c63' : ok ? PINK : 'rgba(120,90,160,0.55)';
      ctx.stroke();
      const a = c.art;
      // the display niche behind the preview
      roundRect(ctx, a.x + 2, a.y + 2, a.w - 4, a.h - 4, 10);
      ctx.fillStyle = isOwned ? '#c9ecd8' : '#f7e3c8';
      ctx.fill();
      ctx.fillStyle = 'rgba(150,90,50,0.55)';
      ctx.fillRect(a.x + 8, a.y + a.h - 8, a.w - 16, 4);
      const size = Math.min(a.w, a.h);
      const box = it.kind === 'flat' ? { x: a.x + a.w * 0.05, y: a.y + (a.h - size * 0.5) / 2, w: a.w * 0.9, h: size * 0.5 } : { x: a.x + (a.w - size * 0.9) / 2, y: a.y + (a.h - size * 0.9) / 2, w: size * 0.9, h: size * 0.9 };
      ctx.globalAlpha = isOwned || ok ? 1 : 0.6;
      drawItem(ctx, it.id, box);
      ctx.globalAlpha = 1;
      text(ctx, sh.items[it.id], c.label.x + c.label.w / 2, c.label.y + c.label.h / 2, 18, INK, 'center', c.label.w - 6);
      const st = c.status;
      const cy = st.y + st.h / 2;
      if (isOwned) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#176c3b';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(st.x + st.w / 2 - 38, cy);
        ctx.lineTo(st.x + st.w / 2 - 31, cy + 6);
        ctx.lineTo(st.x + st.w / 2 - 20, cy - 6);
        ctx.stroke();
        text(ctx, sh.owned, st.x + st.w / 2 + 12, cy, 18, '#176c3b', 'center', st.w / 2 - 6);
      } else {
        heart(ctx, st.x + 16, cy, 10, PINK);
        text(ctx, `${it.price}`, st.x + 30, cy, 18, INK, 'left', 36);
        const lack = missingFor(state, it.id);
        text(ctx, ok ? sh.buy : fill(sh.poor, { n: lack }), st.x + st.w - 6, cy, 18, ok ? '#176c3b' : '#8a3f00', 'right', st.w - 72);
      }
      if (ui.showFocus && controls[ui.shopFocus]?.id === c.id) {
        roundRect(ctx, c.x - 3, c.y - 3, c.w + 6, c.h + 6, 17);
        ctx.lineWidth = 4;
        ctx.setLineDash([9, 6]);
        ctx.strokeStyle = '#2b1a6b';
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
    const cl = sl.close;
    candy(ctx, cl, 'cream', 16);
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    const xs = Math.min(cl.h, cl.w) * 0.16;
    const wide = cl.w >= 100;
    const ix = wide ? cl.x + cl.h * 0.45 : cl.x + cl.w / 2;
    ctx.beginPath();
    ctx.moveTo(ix - xs, cl.y + cl.h / 2 - xs);
    ctx.lineTo(ix + xs, cl.y + cl.h / 2 + xs);
    ctx.moveTo(ix + xs, cl.y + cl.h / 2 - xs);
    ctx.lineTo(ix - xs, cl.y + cl.h / 2 + xs);
    ctx.stroke();
    if (wide) text(ctx, sh.close, cl.x + cl.h * 0.45 + (cl.w - cl.h * 0.45) / 2 + 2, cl.y + cl.h / 2, 16, INK, 'center', cl.w - cl.h * 0.45 - 12);
    if (ui.showFocus && controls[ui.shopFocus]?.id === cl.id) {
      roundRect(ctx, cl.x - 3, cl.y - 3, cl.w + 6, cl.h + 6, 17);
      ctx.lineWidth = 4;
      ctx.setLineDash([9, 6]);
      ctx.strokeStyle = '#2b1a6b';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const all = items.every((it) => ownedIds(state).includes(it.id));
    if (ui.shopNote) { plate(ctx, sl.note, 0.98, 12); textBox(ctx, ui.shopNote.text, sl.note, '#7a2a6a', 18); } else textBox(ctx, all ? sh.roomDone : inputMode.hint(sh, 'hint'), sl.note, INK, 18);
    for (const f of spend) {
      const { alpha, rise } = floatAt(f.age, f.life, reduced);
      ctx.globalAlpha = alpha;
      text(ctx, f.text, f.x, f.y - rise, 26, PINK);
    }
    ctx.globalAlpha = 1;
  };

  const drawGame = () => {
    const l = currentLayout();
    roomArt(ctx, ui.room, ui.hour);
    if (ui.room === 'jardin') drawBed(ctx, bedOf(state));
    if (ui.room !== 'bano' && ui.room !== 'jardin') drawMotes(ctx, ui.clock, { count: 14, color: ui.room === 'dormitorio' ? '#ffe9a8' : '#fff6dc', size: 1.8, speed: 5, reduced });
    for (const it of decorOf(state, ui.room)) drawItem(ctx, it.id, ui.decor[it.id]); // what she bought, behind her and the objects
    const jar = l.jar;
    if (jar) baker.draw(ctx, `jar:${Math.round(jar.w)}`, jar.x, jar.y, jar.w, jar.h, (g) => paintJar(g, jar.w), 8);
    const o = l.object;
    if (o.id === 'bowl') drawBowl(ctx, o, Math.ceil(state.needs.food / 14));
    else if (o.id === 'sponge') drawShelf(ctx, o, !spongeOut(l).out);
    else if (o.id === 'lamp') drawLamp(ctx, o, !state.asleep);
    else if (o.id === 'can') { if (!ui.pour) drawCan(ctx, o); }
    else if (!ballInFront()) drawTheBall(l);
    if (ui.showFocus) {
      roundRect(ctx, o.x - 4, o.y - 4, o.w + 8, o.h + 8, 16);
      ctx.lineWidth = 4;
      ctx.setLineDash([9, 6]);
      ctx.strokeStyle = '#2b1a6b';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawDogs(l);
    if (ballInFront()) drawTheBall(l);
    if (ui.pour) drawPour(l);
    drawFx();
    drawHandSponge(l);
    const dark = roomDark(ui.room, ui.hour, state.asleep, reduced);
    if (dark > 0) {
      ctx.fillStyle = `rgba(15,10,70,${dark})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = Math.min(1, dark / 0.45); // what still shines in the dark
      baker.draw(ctx, `lights:${ui.room}`, 0, 0, W, H, (g) => paintNightLights(g, W, H, ui.room));
      ctx.globalAlpha = 1;
    }
    if (butterflyOut()) drawButterfly();
    drawHud(l);
    if (ui.tricksOpen) drawTricks();
    if (ui.shopOpen) drawShop(l);
  };

  const drawPick = () => {
    const ps = currentPick();
    baker.draw(ctx, 'pick-room', 0, 0, W, H, (g) => {
      paintRoom(g, 'sala', W, H);
      g.fillStyle = 'rgba(52,14,66,0.55)';
      g.fillRect(0, 0, W, H);
    });
    drawMotes(ctx, ui.clock, { count: 20, color: '#ffd9ee', size: 2, reduced });
    const cx = (W - ui.reserve) / 2;
    drawTitle(ctx, strings.title, cx, 52, 46, { maxWidth: W - ui.reserve - 40 });
    drawHint(ctx, strings.pickTitle, W / 2, 100, { size: 18 });
    const hh = Math.min(ps.hint.h, 48); // a slim pill, centred in its row
    const hint = { x: ps.hint.x, y: ps.hint.y + (ps.hint.h - hh) / 2, w: ps.hint.w, h: hh };
    plate(ctx, hint, 0.95, 24);
    textBox(ctx, inputMode.hint(strings, 'pickHint'), hint, INK, 18);
    if (ps.cancel) { // only when a pet already lives here: back to her without changing anything
      const b = ps.cancel;
      candy(ctx, b, 'cream', 16);
      text(ctx, strings.back, b.x + b.w / 2, b.y + b.h / 2, 20, INK, 'center', b.w - 16);
    }
  };

  const picker = createPetPicker({ root, canvas, turns: Object.keys(SHEETS), verb: 'adopt', onChange: (i) => { ui.chosen = i; }, onPick: (i) => { sound.unlock(); activate(PETS[i]); } });
  const render = () => {
    if (ui.screen === 'pick') drawPick();
    else drawGame();
    const [c] = ui.screen === 'pick' ? currentPick().cards : [{ y: 0, h: 0 }];
    picker.sync({ visible: ui.screen === 'pick', index: ui.chosen, top: c.y, bottom: c.y + c.h });
  };

  const update = (dt, now, page) => {
    reduced = reducedMotion();
    ui.ts = controlUnits(page.clientWidth);
    ui.reserveBottom = page.reserveBottom;
    ui.reserve = page.reserveRight;
    tick(Date.now()); // real time keeps counting during pause
    watch();
    if (!isPaused()) step(dt);
    else if (ui.screen === 'game') currentLayout();
    if (ui.screen === 'game') {
      const l = currentLayout();
      const key = `${state.dog}|${Object.values(looks[state.dog] ?? {})}|${artReady(state.dog, looks[state.dog])?.src}|${stage(state)}|${Math.round(l.pet.r)}`;
      if (key !== warmKey) { warmKey = key; warming = true; }
      if (warming) warming = prewarmPet({ dog: state.dog, look: looks[state.dog], stage: stage(state), r: l.pet.r, dpx: artScale }); // one sprite per frame
      else warmingRoom = warmSprites(ctx, l.pet.r, ui.hour); // then the rooms and the tub and bed pieces, one per frame
      if (guest) { // the visitor's sheet is asked for and its sprites baked only when there is a visit
        const key2 = `${guest.dog}|${Object.values(looks[guest.dog] ?? {})}|${artReady(guest.dog, looks[guest.dog])?.src}|${Math.round(l.pet.r)}`;
        if (key2 !== guestKey) { guestKey = key2; guestWarming = true; }
        if (guestWarming && !warming) guestWarming = prewarmPet({ dog: guest.dog, look: looks[guest.dog], stage: 'adulta', r: l.pet.r, dpx: artScale });
      }
      const label = `${baseLabel}. ${fill(strings.status, { name: state.name, stage: strings.stages[stage(state)], mood: strings.moods[mood(state)] })}. ${soundLabel()}${ui.giftReady ? `. ${strings.gift.open}` : ''}`;
      if (label !== statusKey) { statusKey = label; canvas.setAttribute('aria-label', label); }
    }
  };
  // Paused, one frame a second is enough for the real-time clock, once every sprite is baked.
  const idle = () => isPaused() && !warming && !warmingRoom;
  createGameRuntime({ canvas, ctx, container: root, update, render, idle, idleInterval: 1000, maxDt: MAX_DT, fit }).start();
}

if (typeof document !== 'undefined') start();
