// Casa de Patitas: drawing and input. Rules live in logic.js, layout/timing in view.js, the pet's art in rig.js (the art slot);
// strings come from data-strings on #game (Spanish phrases that change with the dog's gender are picked by strings.js `localize`).
// The hearts shop (shop.js) decorates the rooms: owned props are painted right after the room sprite (flat fills, no gradients) and the
// shop panel is a modal over the stage. Static art (the four rooms, the tub and the bed) is baked once into canvases, lazily and ONE per frame, and the pet is a baked
// sprite: the frame loop creates no gradients. REAL TIME: the pet's clock is Date.now(). `tick` advances the rules once per second (never
// per frame) and the pause overlay only freezes animation and input: the clock keeps running (a paused page does not silently
// age the pet beyond real time, and does not stop it either). SOUND (sound.js: synthesized cues, the mute in its own key): this file only
// calls `sound.play(cue)` at the existing success and refusal points and `sound.unlock()` on every key and pointer gesture; M and the
// speaker button toggle the mute. THE DAILY GIFT (gift.js, pure): once per local day a gift button shows next to the hearts (and G
// opens it); it is never claimed by itself: the player taps it, and `openGift` is the one place that calls `claimGift`. Nothing here is exported: the page imports the module.
import { heart, sparkle } from '../dog.js';
import { characters } from '../characters/index.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, loadLooks, DOGS } from '../look.js';
import { reducedMotion } from '../feel.js';
import { measureReserve, measureReserveBottom } from '../safe-area.js';
import { createInputMode } from '../input-mode.js';
import { createSound } from './sound.js';
import { NEEDS } from './data.js';
import { newPet, adopt, advance, act, canAct, canNap, wakesIn, toBed, wake, mood, stage, isNight, localHour } from './logic.js';
import { genderOf, localize } from './strings.js';
import { CATALOG, buy, canBuy, ownedIds, decorOf, missing as missingFor, nextGoal, drawItem } from './shop.js';
import { createSave, parseSave, KEY } from './save.js';
import { giftStatus, claimGift } from './gift.js';
import { drawPet, prewarmPet, poseFor, stageScale } from './rig.js';
import { createBehavior, stepBehavior, callTo, placeAt, enterRoom, poseHint, isSettled } from './behavior.js';
import {
  W, H, ROOMS, WAKE_WINDOW_S, SHOW_AWAY_MS, controlUnits, fill, needTier, barFill, warnPulse, layout, hitTarget, moveRoom, petStep,
  scrubStep, pressStep, stepBubbles, staticBubbles, sleepLine, roomDark, offlineSummary, soonHint, roomTier, refuseText, floorRect, floorSpots, toFloor, fromFloor,
  wakeTap, tapReset, arcAt, floatAt, approach, stepCounter, fitText, pickScreen, hitPick,
  shopLayout, shopControlsOf, hitShop, decorRects, goalHint, dropCounter,
} from './view.js';

const MAX_DT = 0.05;
const SAVE_EVERY_MS = 5000;
const PINK = '#e0218a';
const INK = '#5a2a6a';
const FONT = 'system-ui, sans-serif';
const TIER_COLOR = { ok: '#3bb273', pronto: '#f2c230', warn: '#f28b30' };
const WATER = '#3aa8e8';
const HINT_KEY = { sala: 'hintSala', cocina: 'hintCocina', bano: 'hintBano', dormitorio: 'hintDormitorio' };
const WALL_Y = 330; // where the wall ends and the floor starts in both rooms
const TAP_SLOP = 24; // a touch that moves less than this (canvas units) is a tap, not a drag
const NEAR_SPOT = 0.05; // floor widths: she counts as 'at' the bowl inside this
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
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
function plate(ctx, r, alpha = 0.8, radius = 14) {
  roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(radius, r.h / 2));
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(224,33,138,0.35)';
  ctx.stroke();
}

// ---- Cached sprites: the four rooms and the tub and bed pieces, painted once (gradients live only here) ----
const sprites = new Map();
const PIECE_CAP = 16; // pieces are baked per pet size: a resized window must not grow the cache without limit
function sprite(key, w, h, paint) {
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  sprites.set(key, c);
  const pieces = [...sprites.keys()].filter((k) => k.startsWith('piece:'));
  if (pieces.length > PIECE_CAP) sprites.delete(pieces[0]);
  return c;
}
function windowFrame(g, x, y, w, h, sky) {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, sky[0]);
  grad.addColorStop(1, sky[1]);
  roundRect(g, x, y, w, h, 10);
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.fillRect(x + w / 2 - 3, y, 6, h);
  g.fillRect(x, y + h / 2 - 3, w, 6);
}
function line(g, x0, y0, x1, y1) {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}
function paintBano(g) {
  const wall = g.createLinearGradient(0, 0, 0, WALL_Y);
  wall.addColorStop(0, '#dff6ff');
  wall.addColorStop(1, '#b6e4f7');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, WALL_Y);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; // wall tiles
  g.lineWidth = 3;
  for (let x = 0; x <= W; x += 48) line(g, x, 0, x, WALL_Y - 8);
  for (let y = 0; y <= WALL_Y - 8; y += 48) line(g, 0, y, W, y);
  const floor = g.createLinearGradient(0, WALL_Y, 0, H);
  floor.addColorStop(0, '#9adcf0');
  floor.addColorStop(1, '#6cbbd8');
  g.fillStyle = floor;
  g.fillRect(0, WALL_Y, W, H - WALL_Y);
  for (let row = 0; row < 7; row += 1) for (let col = 0; col < 16; col += 1) {
    if ((row + col) % 2) { g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(col * 60, WALL_Y + row * 30, 60, 30); }
  }
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillRect(0, WALL_Y - 8, W, 8);
  windowFrame(g, 690, 60, 170, 150, ['#bfe7ff', '#fff3d1']);
  g.strokeStyle = '#c4527f'; // a towel rail with two towels
  g.lineWidth = 6;
  line(g, 330, 110, 560, 110);
  for (const [x, color] of [[360, '#ffb3d1'], [450, '#ffe28a']]) {
    roundRect(g, x, 110, 70, 100, 8);
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,0.12)';
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(x, 170, 70, 10);
  }
  g.beginPath();
  g.ellipse(560, 462, 250, 44, 0, 0, Math.PI * 2); // a bath mat
  g.fillStyle = 'rgba(255,170,210,0.55)';
  g.fill();
}
function paintDormitorio(g) {
  const wall = g.createLinearGradient(0, 0, 0, WALL_Y);
  wall.addColorStop(0, '#e2d9ff');
  wall.addColorStop(1, '#c6b6f6');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, WALL_Y);
  for (let row = 0; row < 5; row += 1) for (let col = 0; col < 10; col += 1) {
    sparkle(g, 50 + col * 96 + (row % 2) * 48, 40 + row * 62, 6, 'rgba(255,255,255,0.55)'); // star wallpaper
  }
  const floor = g.createLinearGradient(0, WALL_Y, 0, H);
  floor.addColorStop(0, '#d9b48a');
  floor.addColorStop(1, '#b58a60');
  g.fillStyle = floor;
  g.fillRect(0, WALL_Y, W, H - WALL_Y);
  g.strokeStyle = 'rgba(120,70,30,0.22)';
  g.lineWidth = 2;
  for (let y = WALL_Y + 34; y < H; y += 34) line(g, 0, y, W, y);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillRect(0, WALL_Y - 8, W, 8);
  windowFrame(g, 690, 50, 170, 170, ['#0f1450', '#4a3a9c']); // the moon window
  g.save();
  g.beginPath();
  g.rect(696, 56, 158, 158);
  g.clip();
  g.fillStyle = '#fff3b0';
  g.beginPath();
  g.arc(735, 110, 30, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2a2379';
  g.beginPath();
  g.arc(750, 100, 28, 0, Math.PI * 2);
  g.fill();
  for (const [x, y, k] of [[800, 90, 7], [820, 150, 5], [760, 175, 6], [715, 190, 4], [830, 75, 4]]) sparkle(g, x, y, k, '#ffffff');
  g.restore();
  g.fillStyle = '#ff9ec8'; // curtains
  roundRect(g, 664, 40, 34, 200, 14);
  g.fill();
  roundRect(g, 852, 40, 34, 200, 14);
  g.fill();
  g.strokeStyle = '#e0218a'; // a picture
  g.lineWidth = 6;
  g.strokeRect(400, 80, 120, 90);
  heart(g, 460, 125, 26, '#e0218a');
  g.beginPath();
  g.ellipse(400, 465, 230, 46, 0, 0, Math.PI * 2); // a round rug
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fill();
}
function roomSprite(room) {
  return sprite(`room:${room}`, W, H, (g) => {
    if (room === 'bano') { paintBano(g); return; }
    if (room === 'dormitorio') { paintDormitorio(g); return; }
    const kitchen = room === 'cocina';
    const wall = g.createLinearGradient(0, 0, 0, WALL_Y);
    wall.addColorStop(0, kitchen ? '#fff4c9' : '#ffe1f0');
    wall.addColorStop(1, kitchen ? '#ffe3a0' : '#f1d6ff');
    g.fillStyle = wall;
    g.fillRect(0, 0, W, WALL_Y);
    const floor = g.createLinearGradient(0, WALL_Y, 0, H);
    floor.addColorStop(0, kitchen ? '#f6f1ff' : '#eab98a');
    floor.addColorStop(1, kitchen ? '#d9ceee' : '#c98f5c');
    g.fillStyle = floor;
    g.fillRect(0, WALL_Y, W, H - WALL_Y);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillRect(0, WALL_Y - 8, W, 8); // baseboard
    if (kitchen) {
      for (let row = 0; row < 7; row += 1) for (let col = 0; col < 16; col += 1) {
        if ((row + col) % 2) { g.fillStyle = 'rgba(160,130,210,0.22)'; g.fillRect(col * 60, WALL_Y + row * 30, 60, 30); }
      }
      g.strokeStyle = 'rgba(200,150,60,0.25)';
      g.lineWidth = 2;
      for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x, 190); g.lineTo(x, WALL_Y - 8); g.stroke(); }
      for (let y = 190; y <= WALL_Y - 8; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#ffb3d1';
      g.fillRect(340, 40, 560, 90); // cabinets
      g.strokeStyle = '#c4527f';
      g.lineWidth = 3;
      for (let x = 340; x < 900; x += 112) { g.strokeRect(x, 40, 112, 90); g.fillStyle = '#ffffff'; g.fillRect(x + 50, 100, 12, 6); }
      windowFrame(g, 600, 150, 150, 110, ['#bfe7ff', '#eaf7ff']);
    } else {
      windowFrame(g, 690, 70, 170, 150, ['#bfe7ff', '#f7e6ff']);
      g.strokeStyle = '#e0218a';
      g.lineWidth = 6;
      g.strokeRect(520, 80, 100, 80); // a picture
      g.fillStyle = '#ffd23f';
      sparkle(g, 570, 120, 22, '#ffd23f');
      g.strokeStyle = 'rgba(140,80,40,0.22)';
      g.lineWidth = 2;
      for (let y = WALL_Y + 34; y < H; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.beginPath();
      g.ellipse(560, 450, 270, 52, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,150,205,0.55)';
      g.fill();
    }
  });
}

// ---- Objects and need icons (flat fills, canvas primitives, no emoji) ----
function drawBowl(ctx, r, kibble) {
  const cx = r.x + r.w / 2;
  const base = r.y + r.h - 6;
  const w = r.w * 0.8;
  const rimY = base - r.h * 0.34;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, rimY);
  ctx.quadraticCurveTo(cx - w * 0.42, base, cx - w * 0.25, base);
  ctx.lineTo(cx + w * 0.25, base);
  ctx.quadraticCurveTo(cx + w * 0.42, base, cx + w / 2, rimY);
  ctx.closePath();
  ctx.fillStyle = '#ff7eb6';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b2276f';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, rimY, w / 2, r.h * 0.09, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd0e6';
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < kibble; i += 1) {
    ctx.beginPath();
    ctx.arc(cx + (((i * 37) % 11) - 5) * (w / 24), rimY - 1 - (i % 3) * 3, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c98a4b';
    ctx.fill();
  }
  heart(ctx, cx, base - r.h * 0.12, r.h * 0.1, '#ffffff');
}
function drawBall(ctx, cx, cy, rad, spin) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, rad, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d99a00';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rad * 0.62, -0.9, 0.9);
  ctx.strokeStyle = '#ff6f91';
  ctx.lineWidth = rad * 0.22;
  ctx.stroke();
  ctx.restore();
}
// The tub and the bed are two pieces each, baked per pet size: the BACK is drawn before the pet and the FRONT after it, so the pet
// stands in the water and lies under the blanket. Every piece is anchored the same way: its floor line is `ch - 0.1 rr` from the top.
const PIECES = ['tubBack', 'tubFront', 'bedBack', 'bedFront'];
const pieceRadius = (r) => Math.max(8, Math.round(r / 4) * 4);
const pieceKey = (kind, r) => `piece:${kind}:${pieceRadius(r)}`;
function paintPiece(kind, g, cw, ch, rr) {
  const cx = cw / 2;
  const y0 = ch - 0.1 * rr;
  g.lineJoin = 'round';
  if (kind.startsWith('tub')) {
    const hw = 1.0 * rr;
    const rim = y0 - 0.62 * rr;
    if (kind === 'tubBack') {
      g.fillStyle = '#e7f6ff';
      g.fillRect(cx - hw, rim, 2 * hw, y0 - rim - 0.1 * rr);
      g.beginPath();
      g.ellipse(cx, rim, hw, 0.17 * rr, 0, 0, Math.PI * 2);
      g.fillStyle = '#ffffff';
      g.fill();
      g.beginPath();
      g.ellipse(cx, rim + 0.02 * rr, hw * 0.9, 0.12 * rr, 0, 0, Math.PI * 2);
      g.fillStyle = '#8fd6ff';
      g.fill();
      return;
    }
    const body = g.createLinearGradient(0, rim, 0, y0);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(1, '#bfe3f7');
    g.beginPath();
    g.moveTo(cx - hw, rim);
    g.lineTo(cx - hw * 0.94, y0 - 0.22 * rr);
    g.quadraticCurveTo(cx - hw * 0.9, y0, cx - hw * 0.6, y0);
    g.lineTo(cx + hw * 0.6, y0);
    g.quadraticCurveTo(cx + hw * 0.9, y0, cx + hw * 0.94, y0 - 0.22 * rr);
    g.lineTo(cx + hw, rim);
    g.closePath();
    g.fillStyle = body;
    g.fill();
    g.lineWidth = Math.max(2, rr * 0.03);
    g.strokeStyle = '#7fb9dc';
    g.stroke();
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 9; i += 1) { g.beginPath(); g.arc(cx - hw * 0.9 + i * hw * 0.225, rim + 0.01 * rr, rr * (0.07 + 0.02 * (i % 3)), 0, Math.PI * 2); g.fill(); } // foam
    g.fillStyle = '#ffd23f';
    for (const side of [-1, 1]) { g.beginPath(); g.arc(cx + side * hw * 0.72, y0 + 0.03 * rr, rr * 0.07, 0, Math.PI * 2); g.fill(); }
    return;
  }
  const hw = 1.1 * rr;
  const mat = y0 - 0.42 * rr;
  if (kind === 'bedBack') {
    const head = g.createLinearGradient(0, mat - rr, 0, mat);
    head.addColorStop(0, '#ff9ec8');
    head.addColorStop(1, '#f06aa8');
    roundRect(g, cx - hw, mat - 1.0 * rr, 2 * hw, 1.05 * rr, 0.2 * rr);
    g.fillStyle = head;
    g.fill();
    g.lineWidth = Math.max(2, rr * 0.03);
    g.strokeStyle = '#b2276f';
    g.stroke();
    g.fillStyle = '#c4527f'; // the frame and its legs
    g.fillRect(cx - hw, mat + 0.22 * rr, 2 * hw, y0 - mat - 0.22 * rr);
    g.fillStyle = '#fff7fb';
    roundRect(g, cx - hw - 0.05 * rr, mat - 0.02 * rr, 2 * hw + 0.1 * rr, 0.3 * rr, 0.12 * rr);
    g.fill();
    g.strokeStyle = '#d9b4d0';
    g.stroke();
    return;
  }
  const blanket = g.createLinearGradient(0, mat - 0.3 * rr, 0, mat + 0.32 * rr);
  blanket.addColorStop(0, '#b79bff');
  blanket.addColorStop(1, '#8e72e6');
  roundRect(g, cx - hw - 0.04 * rr, mat - 0.3 * rr, 2 * hw + 0.08 * rr, 0.66 * rr, 0.14 * rr);
  g.fillStyle = blanket;
  g.fill();
  g.lineWidth = Math.max(2, rr * 0.03);
  g.strokeStyle = '#6b52c4';
  g.stroke();
  for (let i = 0; i < 4; i += 1) sparkle(g, cx - hw * 0.7 + i * hw * 0.47, mat + 0.08 * rr, rr * 0.08, '#ffe28a');
}
function pieceSprite(kind, r) {
  const rr = pieceRadius(r);
  return sprite(pieceKey(kind, r), Math.ceil(rr * 2.4), Math.ceil(rr * 1.7), (g, cw, ch) => paintPiece(kind, g, cw, ch, rr));
}
function drawPiece(ctx, kind, r, x, floorY) {
  const rr = pieceRadius(r);
  const c = pieceSprite(kind, r);
  const k = r / rr;
  ctx.drawImage(c, x - (c.width / 2) * k, floorY - (c.height - 0.1 * rr) * k, c.width * k, c.height * k);
}
// One missing sprite per call (rooms first, then the pieces of the current pet size); true while another is still missing.
function warmSprites(r) {
  const jobs = [...ROOMS.map((room) => [`room:${room}`, () => roomSprite(room)]), ...PIECES.map((kind) => [pieceKey(kind, r), () => pieceSprite(kind, r)])];
  const missing = jobs.filter(([key]) => !sprites.has(key));
  if (missing.length) missing[0][1]();
  return missing.length > 1;
}

function drawSponge(ctx, cx, cy, s, foam) {
  roundRect(ctx, cx - s * 0.8, cy - s * 0.5, s * 1.6, s, s * 0.22);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d99a00';
  ctx.stroke();
  ctx.fillStyle = '#e8b400';
  for (const [dx, dy] of [[-0.45, -0.15], [0.1, 0.12], [0.5, -0.1], [-0.15, 0.22]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * 0.08, 0, Math.PI * 2); ctx.fill(); }
  if (foam) {
    ctx.fillStyle = '#ffffff';
    for (const [dx, dy, k] of [[-0.4, -0.55, 0.2], [0, -0.7, 0.26], [0.42, -0.55, 0.2]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * k, 0, Math.PI * 2); ctx.fill(); }
  }
}
// The shelf of the Baño: a plank with a soap bar and the sponge (an empty plank while the sponge is in the player's hand).
function drawShelf(ctx, r, withSponge) {
  const y = r.y + r.h - 26;
  ctx.fillStyle = '#c98f5c';
  ctx.fillRect(r.x + 4, y, r.w - 8, 12);
  ctx.fillStyle = '#a8703f';
  ctx.fillRect(r.x + 14, y + 12, 10, 14);
  ctx.fillRect(r.x + r.w - 24, y + 12, 10, 14);
  roundRect(ctx, r.x + r.w - 40, y - 18, 30, 18, 6);
  ctx.fillStyle = '#ff9ec8';
  ctx.fill();
  if (withSponge) drawSponge(ctx, r.x + r.w * 0.38, y - r.h * 0.17, r.h * 0.28, false);
  else { ctx.setLineDash([6, 5]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(90,42,106,0.45)'; roundRect(ctx, r.x + r.w * 0.38 - r.h * 0.22, y - r.h * 0.17 - r.h * 0.14, r.h * 0.44, r.h * 0.28, 8); ctx.stroke(); ctx.setLineDash([]); }
}
// The bedside table and lamp of the Dormitorio; the lamp glows (a flat translucent circle, no gradient) unless she sleeps.
function drawLamp(ctx, r, on) {
  const cx = r.x + r.w / 2;
  const top = r.y + r.h * 0.6;
  roundRect(ctx, r.x + r.w * 0.12, top, r.w * 0.76, r.h * 0.4, 8);
  ctx.fillStyle = '#ff9ec8';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b2276f';
  ctx.stroke();
  ctx.fillStyle = '#b2276f';
  ctx.fillRect(cx - 3, top - r.h * 0.2, 6, r.h * 0.2);
  ctx.beginPath();
  ctx.moveTo(cx - r.w * 0.2, top - r.h * 0.2);
  ctx.lineTo(cx - r.w * 0.11, top - r.h * 0.5);
  ctx.lineTo(cx + r.w * 0.11, top - r.h * 0.5);
  ctx.lineTo(cx + r.w * 0.2, top - r.h * 0.2);
  ctx.closePath();
  ctx.fillStyle = on ? '#ffe28a' : '#d8c47a';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d99a00';
  ctx.stroke();
  if (on) {
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(cx, top - r.h * 0.35, r.h * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3b0';
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
// Room button icons: a house, a bowl, soap bubbles, a bed.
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
  // Milo is a male dog: the Spanish text is picked per dog (see strings.js); English is neutral and passes through unchanged.
  const dressStrings = () => { strings = localize(rawStrings, genderOf(state.dog)); };
  dressStrings();

  const ui = {
    screen: saved ? 'game' : 'pick', pickBack: false, room: 'sala', clock: 0, paused: false, showFocus: false, chosen: Math.max(0, DOGS.indexOf(state.dog)),
    toast: null, armedReset: 0, wakeArmed: 0, anim: null, petX: 0, petY: 0, lift: 0, f: null, spots: null, errand: null, ts: 44, reserve: 0, reserveBottom: 0, l: null, hour: localHour(t0),
    sponge: { x: 0, y: 0 }, lastPress: -9, giftReady: false, giftNext: 1, giftStreak: 0, giftBubble: null, shopOpen: false, shopFocus: 0, shopNote: null, sl: null, decor: null,
  };
  const pointer = { id: null, x: -1, y: -1, down: false, start: null, x0: -1, y0: -1 };
  const hover = { x: -1, y: -1, on: false }; // a mouse over the canvas (no button): she looks at it
  // The pet's life (behavior.js): one state per open room, a remembered spot per room, and the context the machine reads each frame.
  let beh = null;
  let behRoom = null;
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
  let warming = true;
  let warmKey = '';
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

  // The rules advance once per second of REAL time, whether or not the page is paused or was hidden (then the whole gap is applied).
  const tick = (now, force = false) => {
    if (ui.screen !== 'game') return;
    if (!force && now >= lastTick && now - lastTick < 1000) return;
    const r = advance(state, now);
    state = r.state;
    lastTick = now;
    ui.hour = localHour(now);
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
  };
  const releaseKeys = () => { keyHeld = false; pressAcc = null; };
  const pause = () => { if (ui.screen === 'game') { ui.paused = true; releasePointer(); releaseKeys(); sound.sync(); pauseBinding.sync(); } };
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
    state = adopt(state, dog, now);
    dressStrings();
    statusKey = '';
    ui.screen = 'game';
    ui.pickBack = false;
    ui.room = 'sala';
    ui.shopOpen = false;
    ui.anim = null;
    lastTick = now;
    shown.needs = { ...state.needs };
    shown.hearts = state.hearts;
    refreshGift(now);
    warming = true;
    ui.petX = 0;
    beh = null;
    behRoom = null;
    ui.errand = null;
    for (const k of Object.keys(mem)) delete mem[k];
    syncWatch();
    persist(now);
  };

  // ---- The hearts shop ----
  const roomItems = () => CATALOG.filter((it) => it.room === ui.room);
  const shopSays = (text, seconds = 2.8) => { ui.shopNote = { text, until: ui.clock + seconds }; };
  const firstBuyable = () => Math.max(0, roomItems().findIndex((it) => canBuy(state, it.id).ok));
  const openShop = () => {
    if (ui.screen !== 'game') return;
    ui.shopOpen = true;
    ui.shopNote = null;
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
  const activate = (id) => {
    if (ui.screen === 'pick') { if (id === 'cancel') cancelPick(); else if (id) adoptDog(id); return; }
    if (id.startsWith('room:')) { ui.room = id.slice(5); if (ui.shopOpen) { ui.shopNote = null; ui.shopFocus = 0; } return; }
    if (id === 'sound') { toggleSound(); return; }
    if (id === 'gift') { openGift(); return; }
    if (id === 'shop') { if (ui.shopOpen) closeShop(); else openShop(); return; }
    if (id === 'shop-close') { closeShop(); return; }
    if (id.startsWith('buy:')) { buyItem(Number(id.slice(4))); return; }
    if (id === 'panel') return;
    if (id === 'bowl') doAction('feed');
    else if (id === 'ball') doAction('play');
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
    return hitTarget(ui.l, p, ui.petX, ui.petY);
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    sound.unlock(); // a key is a gesture: the audio may start now
    if (k === 'm') { toggleSound(); return; }
    if (k === 'p') { if (isPaused()) resume(); else pause(); return; }
    if (k === 'escape' && ui.screen === 'pick' && ui.pickBack && !isPaused()) { e.preventDefault(); cancelPick(); return; }
    if (k === 'escape') { if (ui.shopOpen && !isPaused()) { e.preventDefault(); closeShop(); } return; }
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (!['arrowleft', 'arrowright', 'enter', ' ', 's', 'g'].includes(k)) return;
    e.preventDefault();
    if (isPaused()) { resume(); return; }
    ui.showFocus = true;
    if (k === 'g') { if (ui.screen === 'game') openGift(); return; } // G: the daily gift (nothing on the pick screen)
    if (ui.screen === 'pick') {
      if (k === 'arrowleft') ui.chosen = Math.max(0, ui.chosen - 1);
      else if (k === 'arrowright') ui.chosen = Math.min(DOGS.length - 1, ui.chosen + 1);
      else activate(DOGS[ui.chosen]);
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
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer.id) return;
    const p = toCanvas(e);
    const start = pointer.start;
    const wasDone = acc.done;
    const tapped = Math.hypot(p.x - pointer.x0, p.y - pointer.y0) < TAP_SLOP && petProgress === 0 && scrubProgress === 0;
    releasePointer();
    const end = targetAt(p);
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
    if (document.visibilityState === 'hidden') { releasePointer(); flush(); sound.sync(); } else { looks = loadLooks(storage); tick(Date.now(), true); syncWatch(); sound.sync(); }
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
    c.busy = hands || (ui.anim !== null && !(beh && beh.state === 'follow'));
    return c;
  };
  // A tap on empty floor (not on a control or on her, not a drag, not while she sleeps or an animation plays): she trots there.
  const callToFloor = (p) => {
    const l = ui.l;
    if (!l || !beh || state.asleep || ui.anim || ui.errand || ui.shopOpen || isPaused()) return;
    if (p.y < WALL_Y || p.x < l.stage.x || p.x > l.stage.x + l.stage.w) return;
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
    const over = !ui.shopOpen && pointer.down && (pointer.start === null || pointer.start === 'pet') && hitTarget(l, pointer, ui.petX, ui.petY) === 'pet' && !state.asleep;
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
      beh = enterRoom(createBehavior(mem[ui.room] ?? ui.spots.home), fillCtx());
      behRoom = ui.room;
    }
    if (ui.errand) { // she was sent to the bowl: the eating starts when she gets there (or after a safe 4 s)
      ui.errand.t += dt;
      if (beh.state !== 'follow' || ui.errand.t > 4) { ui.errand = null; startFeed(l); }
    }
    beh = stepBehavior(beh, dt, fillCtx(), Math.random);
    const at = fromFloor(ui.f, beh);
    ui.petX = at.x;
    ui.petY = at.y;
    const lie = ui.room === 'dormitorio' && state.asleep && isSettled(beh);
    const lift = lie ? 0.42 * l.pet.r : 0; // she lies on the mattress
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

  // The ball: at rest on its slot, or thrown to a spot on the pet's side, bounced and brought back (the play animation).
  const ballHome = (l) => ({ x: l.object.x + l.object.w / 2, y: l.object.y + l.object.h - l.object.w * 0.3 });
  const ballSpot = (l) => ({ x: l.stage.x + l.pet.r * 1.0, y: l.pet.feetY - l.pet.r * 0.2 });
  const ballAtNow = (l) => {
    const home = ballHome(l);
    if (ui.anim?.kind !== 'play' || reduced) return { ...home, air: 0 };
    const a = ui.anim.age;
    const spot = ballSpot(l);
    if (a < 0.9) return { ...arcAt(a, 0.9, home, spot, 140), air: 1 };
    if (a < 1.8) return { x: spot.x, y: spot.y - Math.abs(Math.sin((a - 0.9) * 7)) * 14, air: 0 };
    return { ...arcAt(a - 1.8, 0.8, spot, home, 90), air: 1 };
  };

  // ---- Drawing ----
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

  const drawPetScene = (l) => {
    const kind = ui.anim?.kind;
    const bath = ui.room === 'bano';
    const bed = ui.room === 'dormitorio';
    const asleepNow = state.asleep && isSettled(beh); // on her way to bed she still walks: the sleep pose waits until she lies down
    const m = state.asleep && !asleepNow ? 'contenta' : mood(state);
    let pose = poseFor({ mood: m, asleep: asleepNow, action: scrubProgress > 0 ? 'wash' : petProgress > 0 ? 'pet' : kind }, ui.clock, { calm: reduced });
    if (!asleepNow && kind === 'grumpy') pose = 'sad';
    // her life shows through the pose when no care animation, sleep or mood decides it: walking and begging win, resting sits, the rest is idle
    const hint = poseHint(beh);
    if (!kind && !(scrubProgress > 0) && !(petProgress > 0) && !asleepNow && (pose === 'idle' || pose === 'happy' || pose === 'sad')) {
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
    drawPet(ctx, { dog: state.dog, look: looks[state.dog], pose, t: ui.clock, stage: st, mood: m, reduced, facing: beh?.facing, gaze: beh?.lookX }, ui.petX, feet, l.pet.r);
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

  const drawHud = (l) => {
    for (const r of l.rooms) {
      const on = ui.room === r.room;
      roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(18, r.h / 2));
      ctx.fillStyle = on ? PINK : 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = on ? '#a8135f' : PINK;
      ctx.stroke();
      const fg = on ? '#ffffff' : INK;
      if (l.labels) { // icon square on the left, the name beside it
        roomIcon(ctx, r.room, r.x + r.h / 2, r.y + r.h / 2, r.h * 0.26, fg);
        text(ctx, strings.rooms[r.room], r.x + r.h - 2 + (r.w - r.h + 2) / 2 - 4, r.y + r.h / 2, 16, fg, 'center', r.w - r.h - 6);
      } else roomIcon(ctx, r.room, r.x + r.w / 2, r.y + r.h / 2, r.h * 0.3, fg);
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
    }
    const sb = l.shop; // the shop: a bag beside the hearts; a green dot when she could already buy something
    roundRect(ctx, sb.x, sb.y, sb.w, sb.h, Math.min(18, sb.h / 2));
    ctx.fillStyle = ui.shopOpen ? PINK : 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ui.shopOpen ? '#a8135f' : PINK;
    ctx.stroke();
    bagIcon(ctx, sb.x + sb.w / 2, sb.y + sb.h / 2 - sb.h * 0.04, sb.h * 0.26, ui.shopOpen ? '#ffffff' : INK);
    const sp = l.sound; // the speaker: the mute button, struck through while muted
    roundRect(ctx, sp.x, sp.y, sp.w, sp.h, Math.min(18, sp.h / 2));
    ctx.fillStyle = sound.muted ? '#ffe3e0' : 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = sound.muted ? '#b3261e' : PINK;
    ctx.stroke();
    drawSpeaker(ctx, sp, sound.muted);
    if (l.gift) { // the daily gift: a present with a bounce (still under reduced motion) and a ring so it is noticed
      const g = l.gift;
      const bounce = reduced ? 0 : -Math.abs(Math.sin(ui.clock * 4.2)) * Math.min(7, g.h * 0.16);
      roundRect(ctx, g.x, g.y, g.w, g.h, Math.min(18, g.h / 2));
      ctx.fillStyle = '#fff3b0';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = PINK;
      ctx.stroke();
      giftIcon(ctx, g.x + g.w / 2, g.y + g.h / 2 + g.h * 0.06 + bounce, g.h * 0.27);
    }
    const goal = nextGoal(state);
    if (!ui.shopOpen && goal && state.hearts >= goal.price) {
      ctx.beginPath();
      ctx.arc(sb.x + sb.w - 10, sb.y + 10, 8, 0, Math.PI * 2);
      ctx.fillStyle = TIER_COLOR.ok;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
    const h = l.hearts;
    plate(ctx, h, 0.92, 22);
    const sc = 1 + 0.2 * shown.pulse;
    heart(ctx, h.x + 26, h.y + h.h / 2, 13 * sc, PINK);
    text(ctx, `${Math.round(shown.hearts)}`, h.x + 50, h.y + h.h / 2, 22, INK, 'left', h.w - 62);
    plate(ctx, l.panel, 0.86, 16);
    for (const row of l.rows) {
      if (state.asleep && row.need === 'sleep') { // her sleep bar rises in real time: say so
        roundRect(ctx, row.x - 4, row.y + 1, row.w + 8, row.h - 2, 8);
        ctx.lineWidth = 3;
        ctx.strokeStyle = WATER;
        ctx.stroke();
      }
      const value = state.needs[row.need];
      const tier = needTier(value);
      const color = TIER_COLOR[tier];
      needIcon(ctx, row.need, row.icon, INK);
      text(ctx, strings.needs[row.need], row.label.x, row.y + row.h / 2, 14, INK, 'left', row.label.w);
      const b = row.bar;
      roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
      ctx.fillStyle = 'rgba(120,90,160,0.18)';
      ctx.fill();
      ctx.globalAlpha = tier === 'warn' ? warnPulse(ui.clock, reduced) : 1;
      roundRect(ctx, b.x, b.y, Math.max(b.h, b.w * barFill(shown.needs[row.need])), b.h, b.h / 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = tier === 'warn' ? 3 : 1.5;
      roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
      ctx.strokeStyle = tier === 'warn' ? '#b85a00' : 'rgba(120,90,160,0.55)';
      ctx.stroke();
      if (tier !== 'ok') { // a shape as well as a colour: a dot when she will need it soon, a '!' when she needs it now
        const mx = b.x + b.w - b.h * 0.9;
        ctx.beginPath();
        ctx.arc(mx, b.y + b.h / 2, b.h * (tier === 'warn' ? 0.85 : 0.45), 0, Math.PI * 2);
        ctx.fillStyle = tier === 'warn' ? '#ffffff' : INK;
        ctx.fill();
        if (tier === 'warn') text(ctx, '!', mx, b.y + b.h / 2 + 1, Math.max(10, b.h), '#b85a00');
      }
    }
    const hint = soonHint(state.needs, strings, state.asleep);
    const roomHint = inputMode.hint(strings, HINT_KEY[ui.room] ?? 'hintSala');
    const napLine = state.asleep ? sleepLine(wakesIn(state, Date.now()), strings) : null;
    // asleep: how long until she wakes (in the Dormitorio it alternates with how to wake her); awake: the need she asks for, or the room's hint
    const gk = `${state.hearts}|${state.owned?.length ?? 0}|${state.dog}`;
    if (gk !== goalKey) { goalKey = gk; goalText = goalHint(state, strings); }
    // after a claim, 'Regalo de mañana: racha K+1' takes one turn in three of the idle line (never under reduced motion: that line stays still)
    const giftLine = ui.giftReady ? inputMode.hint(strings.gift, 'hint') : !reduced && ui.giftStreak > 0 && Math.floor(ui.clock / 4) % 3 === 2 ? fill(strings.gift.next, { k: ui.giftNext }) : null;
    const hintText = state.asleep ? (!napLine ? strings.refuse.asleep : ui.room === 'dormitorio' && !reduced && Math.floor(ui.clock / 4) % 2 ? roomHint : napLine) : hint?.text ?? (ui.giftReady ? giftLine : null) ?? goalText ?? giftLine ?? roomHint;
    textBox(ctx, hintText, l.hint, hint?.tier === 'warn' ? '#b85a00' : INK, 15);
    const st = fill(strings.status, { name: state.name, stage: strings.stages[stage(state)], mood: strings.moods[mood(state)] });
    plate(ctx, l.status, 0.8, 14);
    text(ctx, st, l.status.x + l.status.w / 2, l.status.y + l.status.h / 2, 18, INK, 'center', l.status.w - 12);
    const rs = l.reset;
    roundRect(ctx, rs.x, rs.y, rs.w, rs.h, Math.min(16, rs.h / 2));
    ctx.fillStyle = ui.armedReset ? '#ffe3e0' : 'rgba(255,255,255,0.9)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ui.armedReset ? '#b3261e' : PINK;
    ctx.stroke();
    textBox(ctx, ui.armedReset ? strings.resetConfirm : strings.reset, rs, ui.armedReset ? '#b3261e' : INK, 16);
    if (ui.toast) { plate(ctx, l.toast, 0.92, 14); textBox(ctx, ui.toast.text, l.toast, '#7a2a6a', 18); }
    if (ui.giftBubble) { // '+4, racha 3' under the status plate, over the wall
      const bw = Math.min(320, l.stage.w - 20);
      const b = { x: l.stage.x + (l.stage.w - bw) / 2, y: l.status.y + l.status.h + 10, w: bw, h: 44 };
      plate(ctx, b, 0.95, 22);
      textBox(ctx, ui.giftBubble.text, b, PINK, 24);
    }
  };

  // The shop panel: three cells (preview, name, price badge, state) and a close button over the stage, a bubble with the last answer.
  const drawShop = () => {
    const sl = ui.sl;
    const sh = strings.shop;
    const items = roomItems();
    const controls = shopControlsOf(sl);
    plate(ctx, sl.panel, 0.96, 18);
    if (sl.title) textBox(ctx, fill(sh.title, { room: strings.rooms[ui.room] }), sl.title, INK, 22);
    sl.items.forEach((c, i) => {
      const it = items[i];
      const isOwned = ownedIds(state).includes(it.id);
      const ok = canBuy(state, it.id).ok;
      roundRect(ctx, c.x, c.y, c.w, c.h, 14);
      ctx.fillStyle = isOwned ? '#e3f7ea' : ok ? '#ffffff' : 'rgba(240,232,250,0.9)';
      ctx.fill();
      ctx.lineWidth = ok ? 4 : 2;
      ctx.strokeStyle = isOwned ? '#3bb273' : ok ? PINK : 'rgba(120,90,160,0.45)';
      ctx.stroke();
      const a = c.art;
      const size = Math.min(a.w, a.h);
      const box = it.kind === 'flat' ? { x: a.x + a.w * 0.05, y: a.y + (a.h - size * 0.5) / 2, w: a.w * 0.9, h: size * 0.5 } : { x: a.x + (a.w - size * 0.9) / 2, y: a.y + (a.h - size * 0.9) / 2, w: size * 0.9, h: size * 0.9 };
      ctx.globalAlpha = isOwned || ok ? 1 : 0.6;
      drawItem(ctx, it.id, box);
      ctx.globalAlpha = 1;
      text(ctx, sh.items[it.id], c.label.x + c.label.w / 2, c.label.y + c.label.h / 2, 15, INK, 'center', c.label.w - 6);
      const st = c.status;
      const cy = st.y + st.h / 2;
      if (isOwned) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#1f8f4e';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(st.x + st.w / 2 - 38, cy);
        ctx.lineTo(st.x + st.w / 2 - 31, cy + 6);
        ctx.lineTo(st.x + st.w / 2 - 20, cy - 6);
        ctx.stroke();
        text(ctx, sh.owned, st.x + st.w / 2 + 12, cy, 15, '#1f8f4e', 'center', st.w / 2 - 6);
      } else {
        heart(ctx, st.x + 16, cy, 10, PINK);
        text(ctx, `${it.price}`, st.x + 30, cy, 16, INK, 'left', 36);
        const lack = missingFor(state, it.id);
        text(ctx, ok ? sh.buy : fill(sh.poor, { n: lack }), st.x + st.w - 6, cy, 13, ok ? '#1f8f4e' : '#b85a00', 'right', st.w - 72);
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
    roundRect(ctx, cl.x, cl.y, cl.w, cl.h, Math.min(16, cl.h / 2));
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PINK;
    ctx.stroke();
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
    if (ui.shopNote) { plate(ctx, sl.note, 0.98, 12); textBox(ctx, ui.shopNote.text, sl.note, '#7a2a6a', 16); } else textBox(ctx, all ? sh.roomDone : inputMode.hint(sh, 'hint'), sl.note, INK, 14);
    for (const f of spend) {
      const { alpha, rise } = floatAt(f.age, f.life, reduced);
      ctx.globalAlpha = alpha;
      text(ctx, f.text, f.x, f.y - rise, 26, PINK);
    }
    ctx.globalAlpha = 1;
  };

  const drawGame = () => {
    const l = currentLayout();
    ctx.drawImage(roomSprite(ui.room), 0, 0);
    for (const it of decorOf(state, ui.room)) drawItem(ctx, it.id, ui.decor[it.id]); // what she bought, behind her and the objects
    const o = l.object;
    if (o.id === 'bowl') drawBowl(ctx, o, Math.ceil(state.needs.food / 14));
    else if (o.id === 'sponge') drawShelf(ctx, o, !spongeOut(l).out);
    else if (o.id === 'lamp') drawLamp(ctx, o, !state.asleep);
    else {
      const b = ballAtNow(l);
      if (b.air) { ctx.beginPath(); ctx.ellipse(b.x, l.pet.feetY, 16, 5, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,20,90,0.2)'; ctx.fill(); }
      drawBall(ctx, b.x, b.y, o.w * 0.28, reduced ? 0 : b.x * 0.05);
    }
    if (ui.showFocus) {
      roundRect(ctx, o.x - 4, o.y - 4, o.w + 8, o.h + 8, 16);
      ctx.lineWidth = 4;
      ctx.setLineDash([9, 6]);
      ctx.strokeStyle = '#2b1a6b';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawPetScene(l);
    drawFx();
    drawHandSponge(l);
    const dark = roomDark(ui.room, ui.hour, state.asleep, reduced);
    if (dark > 0) { ctx.fillStyle = `rgba(15,10,70,${dark})`; ctx.fillRect(0, 0, W, H); }
    drawHud(l);
    if (ui.shopOpen) drawShop(l);
  };

  const drawPick = () => {
    const ps = currentPick();
    ctx.fillStyle = '#f6e6ff';
    ctx.fillRect(0, 0, W, H);
    const cx = (W - ui.reserve) / 2;
    text(ctx, strings.title, cx, 54, 40, PINK, 'center', W - ui.reserve - 24);
    text(ctx, strings.pickTitle, cx, 100, 22, INK);
    ps.cards.forEach((c, i) => {
      const on = ui.chosen === i;
      plate(ctx, c, on ? 0.95 : 0.6, 18);
      if (on) { roundRect(ctx, c.x - 5, c.y - 5, c.w + 10, c.h + 10, 22); ctx.strokeStyle = PINK; ctx.lineWidth = 5; ctx.stroke(); }
      const r = on ? c.r : c.r * 0.85;
      drawPet(ctx, { dog: c.id, look: looks[c.id], pose: 'idle', t: ui.clock + i, stage: 'adulta', reduced }, c.cx, c.y + c.h * 0.4 + r * 1.1, r);
      const def = characters.get(c.id);
      text(ctx, def.name[lang], c.cx, c.y + c.h - 48, 28, on ? PINK : INK, 'center', c.w - 20);
      text(ctx, def.description[lang], c.cx, c.y + c.h - 22, 14, INK, 'center', c.w - 20);
    });
    textBox(ctx, inputMode.hint(strings, 'pickHint'), ps.hint, INK, 18);
    if (ps.cancel) { // only when a pet already lives here: back to her without changing anything
      const b = ps.cancel;
      roundRect(ctx, b.x, b.y, b.w, b.h, Math.min(16, b.h / 2));
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = PINK;
      ctx.stroke();
      text(ctx, strings.back, b.x + b.w / 2, b.y + b.h / 2, 20, INK, 'center', b.w - 16);
    }
  };

  const render = () => {
    if (ui.screen === 'pick') drawPick();
    else drawGame();
    if (isPaused()) {
      drawPauseOverlay(ctx, W, H, strings.paused);
      text(ctx, inputMode.hint(strings, 'resume'), W / 2, H / 2 + H / 10, 22, '#ffffff', 'center', W - 60);
    }
  };

  let last = performance.now();
  const frameLoop = (now) => {
    reduced = reducedMotion();
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    ui.ts = controlUnits(canvas.clientWidth);
    ui.reserveBottom = measureReserveBottom(root, canvas);
    ui.reserve = measureReserve(root, canvas); // stays right on resize, rotation and fullscreen
    tick(Date.now()); // real time keeps counting during pause
    watch();
    if (!isPaused()) step(dt);
    else if (ui.screen === 'game') currentLayout();
    if (ui.screen === 'game') {
      const l = currentLayout();
      const key = `${state.dog}|${looks[state.dog]?.bow}|${stage(state)}|${Math.round(l.pet.r)}`;
      if (key !== warmKey) { warmKey = key; warming = true; }
      if (warming) warming = prewarmPet({ dog: state.dog, look: looks[state.dog], stage: stage(state), r: l.pet.r }); // one sprite per frame
      else warmSprites(l.pet.r); // then the rooms and the tub and bed pieces, one per frame
      const label = `${baseLabel}. ${fill(strings.status, { name: state.name, stage: strings.stages[stage(state)], mood: strings.moods[mood(state)] })}. ${soundLabel()}${ui.giftReady ? `. ${strings.gift.open}` : ''}`;
      if (label !== statusKey) { statusKey = label; canvas.setAttribute('aria-label', label); }
    }
    render();
    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);
}

if (typeof document !== 'undefined') start();
