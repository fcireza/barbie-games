// Color Workshop: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { circle, ellipse, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { bindPause } from '../pause.js';
import { getStorage, loadLooks, loadDog, saveDog } from '../look.js';
import { easeOutBack, easeOutCubic, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { createGameRuntime } from '../runtime.js';
import { createBaker, fitLabel, drawTitle, drawPickCard, drawPanel, drawButton, drawHint, drawMotes, roundRect, DISPLAY_FONT } from '../art.js';
import { paintAtelier, paintEasel, paintPot, paintBowlBack, paintBowlFront, drawLiquid, drawDrop, drawStroke, splat } from './atelier.js';
import { createInputMode, hintFor } from '../input-mode.js';
import { createEndGuard } from '../end-guard.js';
import { createRecords } from '../records.js';
import { createSound } from '../sound.js';
import {
  POTS, STRIPE_ORDER, STRIPES, RECIPES, POT_COLORS, STRIPE_COLORS,
  createGame, addDrop, mixBowl, emptyBowl, pauseGame, resumeGame, currentTarget, mixedColor, starsFor,
  cueOf, nextStreak, mixHint, approach, blendHex, touchSize, pickPot, potBadge, changePupRect, hitChangePup,
} from './logic.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05;
const INK = '#4a2418';
const PINK = '#e0218a';
const POT_POS = { red: { x: 120, y: 210 }, yellow: { x: 290, y: 210 }, blue: { x: 460, y: 210 } };
const POT_R = 46;
const BOWL = { x: 290, y: 335, rx: 130, ry: 85 };
const BTN_MIX = { x: 100, y: 464, w: 180, h: 50 };
const BTN_EMPTY = { x: 300, y: 464, w: 180, h: 50 };
const PLAYERS = characters.list({ role: 'player' });
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';
const CARD_TEXT = 90; // card height below the character area
const CARDS = pickLayout(PLAYERS, { x: 60, y: 135, w: 840, h: 250, gap: 30 }).map((c) => ({ ...c, h: c.h + CARD_TEXT }));
const RESULT_DOGS = pickLayout(PLAYERS, { x: 90, y: 345, w: 780, h: 140, gap: 0 });
const BRIDGE = { x: 755, y: 250, outer: 160, band: 14 };
const EASEL = { x: 582, y: 14, w: 346, h: 312 };
const STIR_TIME = 0.9; // seconds the bowl keeps swirling after a mix
const POP_TIME = 0.5; // seconds the newest stripe takes to pop in
const BIT_LIFE = 0.7; // seconds a sparkle of the stripe burst lives

const inside = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const POT_HIT = Object.fromEntries(POTS.map((p) => [p, { x: POT_POS[p].x, y: POT_POS[p].y - 5 }]));
const POT_PRESS = 0.15; // seconds a pressed pot or button stays squashed
const DROP_TIME = 0.3;
// Canvas units kept free on the right of the top row: the page's pause and fullscreen buttons float over it.
let reserve = 0;
// True while the player is on touch: texts use their `<key>Touch` variant and no key badges are drawn.
let touch = false;
// Canvas units the page's controls strip covers at the bottom.
let foot = 0;
const baker = createBaker(); // room, pots and glass at the current backing scale
const say = (strings, key) => hintFor(strings, key, touch);
// Center for a centered title of half-width `half`: moves left only when it would reach the buttons.
const safeCx = (half) => (W / 2 + half + 12 <= W - reserve ? W / 2 : (W - reserve) / 2);
// A button's hit area, grown around its center to at least 44 CSS pixels on a small screen.
const hitRect = (b, scale) => {
  const w = touchSize(b.w, scale);
  const h = touchSize(b.h, scale);
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
};

const scene = (ctx, kind) => baker.draw(ctx, `room:${kind}`, 0, 0, W, H, (g) => paintAtelier(g, W, H, kind));
const dust = (ctx, time, reduced) => drawMotes(ctx, time, { h: 420, count: 22, color: '#ffe9bb', size: 1.6, speed: 6, reduced });

// A scrap of paper for text, baked per size.
function paper(ctx, x, y, w, h, fill = '#fff6e2', edge = 'rgba(122,74,36,0.55)') {
  baker.draw(ctx, `paper:${w}:${h}:${fill}`, x, y, w, h, (g) => drawPanel(g, 0, 0, w, h, { r: 14, top: '#fffdf6', bottom: fill, stroke: edge }), 18);
}

function text(ctx, str, x, y, size, align = 'center', fill = INK, maxWidth = 0) {
  fitLabel(ctx, str, x, y - size * 0.34, size, fill, { align, maxWidth });
}

// Rainbow bridge: `count` finished strokes (outermost = red), the rest pencilled in.
// `pop` is the newest stripe's progress 0..1 (it grows in with overshoot, or just fades in when `soft`).
function drawBridge(ctx, cx, cy, outer, band, count, time, pulse = 0, pop = 1, soft = false) {
  ctx.save();
  for (let i = 0; i < STRIPES; i++) {
    const r = outer - i * band - band / 2;
    if (i < count) {
      const last = i === count - 1;
      let width = band;
      if (last && pop < 1) {
        width = soft ? band : band * easeOutBack(pop);
        ctx.globalAlpha = soft ? pop : Math.min(1, pop * 3);
      }
      drawStroke(ctx, cx, cy, r, width, STRIPE_COLORS[STRIPE_ORDER[i]], i);
      ctx.globalAlpha = 1;
      if (last && pulse > 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
        ctx.lineWidth = band;
        ctx.strokeStyle = `rgba(255,255,255,${pulse * 0.6})`;
        ctx.stroke();
      }
    } else { // a faint wash and a pencil line: where the next colour goes
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
      ctx.lineWidth = band - 1;
      ctx.strokeStyle = STRIPE_COLORS[STRIPE_ORDER[i]];
      ctx.globalAlpha = i === count ? 0.3 : 0.12;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = i === count ? 2 : 1;
      ctx.strokeStyle = 'rgba(122,86,60,0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, r + band / 2, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
  if (count >= STRIPES) {
    const inner = outer - STRIPES * band;
    for (let i = 0; i < 6; i++) {
      const a = time * 1.5 + i * 1.05;
      sparkle(ctx, cx + Math.cos(a) * (outer + 24), cy - 30 - Math.abs(Math.sin(a)) * (outer - inner), 7, '#ffc933');
    }
  }
}

// The pot, its key badge and its name tag never change: painted once per pot, then blitted (and squashed) per frame.
function potSprite(ctx, pot, strings, x, y) {
  baker.draw(ctx, `pot:${pot}:${strings.pots[pot]}:${touch}`, x - 70, y - 60, 140, 150, (g) => {
    paintPot(g, 70, 60, POT_COLORS[pot]);
    drawPanel(g, 26, 115, 88, 27, { r: 9, top: '#fffdf6', bottom: '#f6e3bd', stroke: 'rgba(122,74,36,0.6)' });
    circle(g, 37, 128.5, 4.5, POT_COLORS[pot]);
    fitLabel(g, strings.pots[pot], 77, 129.5, 15, INK, { maxWidth: 64 });
    const badge = potBadge(pot, touch);
    if (badge) {
      circle(g, 28, 24, 14, '#4a2418');
      circle(g, 28, 24, 11.5, '#c0176f');
      fitLabel(g, badge, 28, 25, 15, '#ffffff');
    }
  }, 14);
}

// `press` is 0..1 (1 = just pressed): the pot squashes toward its base and springs back; `hover` lifts it a little.
function drawPot(ctx, pot, strings, press, hover, soft) {
  const { x, y } = POT_POS[pot];
  if (hover) baker.draw(ctx, 'hover', x - 90, y - 80, 180, 180, (g) => glow(g, 90, 90, 90, '255,244,200', 0.8));
  const squash = easeOutCubic(press) * (soft ? 0.03 : 0.12);
  const lift = hover ? 1.05 : 1;
  ctx.save();
  ctx.translate(x, y + 46);
  ctx.scale(lift * (1 + squash), lift * (1 - squash * 1.3));
  ctx.translate(-x, -(y + 46));
  potSprite(ctx, pot, strings, x, y);
  ctx.restore();
}

// `view` is the displayed liquid ({ level, color }), eased toward the real bowl; `ripple` 0..1 rings the surface after a drop lands.
function drawBowl(ctx, bowl, strings, time, view, ripple, stir, reduced) {
  const { x, y, rx, ry } = BOWL;
  const total = POTS.reduce((n, p) => n + bowl[p], 0);
  const box = (key, paint) => baker.draw(ctx, key, x - rx, y - 30, rx * 2, ry + 50, (g) => paint(g, { x: rx, y: 30, rx, ry }), 12);
  box('bowl:back', paintBowlBack);
  // liquid: its level and color ease toward the bowl, so a drop or a drained mix reads as a change, not a jump
  if (view.level > 0.5) drawLiquid(ctx, BOWL, view.level, view.color, reduced ? 0.6 : time * (0.9 + stir * 9), ripple);
  box('bowl:front', paintBowlFront);
  // one bead per drop (the label says it in words too)
  let n = 0;
  for (const p of POTS) {
    for (let i = 0; i < bowl[p]; i++) {
      const by = y + 34 + (reduced ? 0 : Math.sin(time * 3 + n) * 3);
      circle(ctx, x - 55 + n * 22, by, 9, '#ffffff');
      circle(ctx, x - 55 + n * 22, by, 7, POT_COLORS[p]);
      circle(ctx, x - 58 + n * 22, by - 3, 2.2, 'rgba(255,255,255,0.85)');
      n++;
    }
  }
  const label = total
    ? `${strings.bowlMixed}: ${POTS.filter((p) => bowl[p]).map((p) => `${bowl[p]} ${strings.pots[p]}`).join(' + ')}`
    : strings.bowlEmpty;
  paper(ctx, x - 140, y + ry + 9, 280, 30);
  text(ctx, label, x, y + ry + 30, 16, 'center', INK, 260);
}

// Lamp light behind a dog, so dark fur never sinks into the dark wood.
const halo = (ctx, x, y) => baker.draw(ctx, 'halo', x - 80, y - 80, 160, 160, (g) => glow(g, 80, 80, 80, '255,226,170', 0.85));

// Candy buttons on the bench front; `press` sinks them, a resting one is greyed.
function button(ctx, b, label, fill, press, enabled, hover) {
  const dy = hover && enabled && !(press > 0) ? -2 : 0;
  ellipse(ctx, b.x + b.w / 2, b.y + b.h, b.w / 2, 6, 'rgba(30,10,0,0.45)');
  drawButton(ctx, b.x, b.y + dy, b.w, b.h, label, { color: fill, size: 22, pressed: press > 0, disabled: !enabled });
  if (hover && enabled) {
    roundRect(ctx, b.x, b.y + dy, b.w, b.h, b.h / 2);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// Small pill button for "change pup"; its hit area is bigger on a phone (see hitChangePup).
function changePupButton(ctx, screen, label, hover) {
  const b = changePupRect(screen);
  baker.draw(ctx, `change:${screen}:${hover}:${label}`, b.x, b.y, b.w, b.h, (g) => {
    drawPanel(g, 0, 0, b.w, b.h, { r: b.h / 2, top: '#ffffff', bottom: '#ffe2f1', stroke: hover ? '#c0176f' : 'rgba(192,23,111,0.6)', line: hover ? 3 : 2 });
    fitLabel(g, label, b.w / 2, b.h / 2 + 1, 16, '#a3146f', { maxWidth: b.w - 16 });
  }, 14);
}

function drawTarget(ctx, s, strings) {
  paper(ctx, 30, 16, 520, 104);
  for (const x of [52, 528]) circle(ctx, x, 24, 5, '#b8893f');
  const id = currentTarget(s);
  if (!id) return;
  const col = STRIPE_COLORS[id];
  baker.draw(ctx, `swatch:${id}`, 40, 32, 76, 76, (g) => {
    splat(g, 38, 38, 25, col, 6);
    circle(g, 29, 29, 7, 'rgba(255,255,255,0.55)');
  });
  fitLabel(ctx, `${strings.target}: ${strings.colors[id]}`, 128, 50, 28, '#a3146f', { align: 'left', maxWidth: 300, weight: 800, font: DISPLAY_FONT });
  const recipe = POTS.filter((p) => RECIPES[id][p]).map((p) => `${RECIPES[id][p]} ${strings.pots[p]}`).join(' + ');
  fitLabel(ctx, `${strings.recipe}: ${recipe}`, 128, 88, 20, INK, { align: 'left', maxWidth: 330 });
  text(ctx, `${strings.mistakes}: ${s.mistakes}`, 530, 56, 16, 'right', INK);
}

function drawWorkshop(ctx, g, strings, time) {
  const { s, dog } = g;
  const looks = g.looks;
  scene(ctx, 'play');
  drawTarget(ctx, s, strings);
  // the easel: bridge, progress, dog, message
  baker.draw(ctx, 'easel', EASEL.x - 20, 0, EASEL.w + 40, 470, (c) => paintEasel(c, { ...EASEL, x: 20 }, 462), 24);
  paper(ctx, 668, 280, 174, 34, '#ffe6f3', 'rgba(192,23,111,0.5)');
  text(ctx, `${strings.bridge} ${s.stripes}/${STRIPES}`, 755, 305, 22, 'center', '#a3146f', 160);
  drawBridge(ctx, BRIDGE.x, BRIDGE.y, BRIDGE.outer, BRIDGE.band, s.stripes, time, g.reduced ? 0 : g.flash, Math.min(1, g.popT / POP_TIME), g.reduced);
  const jump = g.flash > 0 && !g.reduced ? Math.abs(Math.sin(time * 12)) * 18 : 0;
  ellipse(ctx, 755, 450, 48 - jump * 0.6, 9, 'rgba(30,10,0,0.4)');
  halo(ctx, 755, 392);
  characters.drawFitted(ctx, dog, 755, 396 - jump, 48, g.reduced ? 0 : time + (g.flash > 0 ? time * 2 : 0), looks);
  if (g.flash > 0) for (let i = 0; i < 3; i++) heart(ctx, 700 + i * 55, 335 - ((time * 40 + i * 20) % 30), 9, `rgba(255,90,170,${g.flash})`);
  const msg = g.message || strings.start;
  paper(ctx, 600, 458, 310, 50, g.messageKind === 'wrong' ? '#ffd9e4' : '#fff6e2');
  text(ctx, msg, 755, 488, 15, 'center', INK, 290);
  dust(ctx, time, g.reduced);
  // workshop
  for (const p of POTS) drawPot(ctx, p, strings, (g.pressed[p] ?? 0) / POT_PRESS, g.hover === p, g.reduced);
  const wobble = shakeOffset(g.trauma, time, 6); // a wrong mix gives the bowl a short wobble (never under reduced motion)
  ctx.save();
  ctx.translate(wobble.x, wobble.y);
  drawBowl(ctx, s.bowl, strings, time, g.view, g.ripple, g.stir / STIR_TIME, g.reduced);
  ctx.restore();
  if (g.drop) {
    const { pot, t } = g.drop;
    const from = POT_POS[pot];
    const k = Math.min(1, t / DROP_TIME);
    const stretch = g.reduced ? 1 : 1 + 0.3 * k; // the drop lengthens as it falls
    drawDrop(ctx, from.x + (BOWL.x - from.x) * easeOutCubic(k), from.y - 16 + (BOWL.y - 6 - from.y) * k * k, 9 * stretch, POT_COLORS[pot]);
  }
  for (const d of g.splash) drawDrop(ctx, d.x, d.y, d.r * (1 - d.t / d.life * 0.5), d.color, Math.atan2(d.vx, -d.vy) + Math.PI);
  for (const b of g.bits) sparkle(ctx, b.x, b.y, 7 * (1 - b.t / BIT_LIFE), `rgba(255,190,40,${0.95 * (1 - b.t / BIT_LIFE)})`);
  const filled = POTS.some((p) => s.bowl[p] > 0);
  button(ctx, BTN_MIX, strings.mix, '#d01a80', g.pressed.mix ?? 0, filled, g.hover === 'mix');
  button(ctx, BTN_EMPTY, strings.empty, '#6d45c4', g.pressed.empty ?? 0, filled, g.hover === 'empty');
  changePupButton(ctx, 'play', strings.changePup, g.hover === 'change');
  drawHint(ctx, say(strings, 'keysHint'), 290, 141, { size: 13, maxWidth: 420 });
}

function drawSelect(ctx, strings, chosen, time, looks, reduced) {
  scene(ctx, 'select');
  dust(ctx, time, reduced);
  const cx = safeCx(250);
  drawTitle(ctx, strings.title, cx, 42, 46, { maxWidth: 520, bottom: '#ffd1ec' });
  drawHint(ctx, strings.pickTitle, cx, 92, { size: 17 });
  CARDS.forEach((card, i) => {
    const c = characters.get(card.id);
    drawPickCard(ctx, baker, card, { id: card.id, name: c.name[lang], description: c.description[lang], on: i === chosen, time, look: looks[card.id], reduced });
  });
  drawHint(ctx, say(strings, 'pickHint'), W / 2, Math.min(498, H - foot - 18), { size: 17, maxWidth: 860 });
}

function drawWon(ctx, g, strings, time) {
  const { s, dog } = g;
  scene(ctx, 'won');
  // the finished painting
  baker.draw(ctx, 'easel:won', 250, 96, 460, 180, (c) => paintEasel(c, { x: 20, y: 10, w: 420, h: 156 }, 180), 24);
  drawBridge(ctx, W / 2, 242, 124, 11, STRIPES, time);
  dust(ctx, time, g.reduced);
  drawTitle(ctx, strings.winTitle, safeCx(280), 60, 46, { maxWidth: 500, top: '#fff6c8', bottom: '#ffc933' });
  const stars = starsFor(s.mistakes);
  const rec = g.record;
  paper(ctx, 290, 258, 380, 122);
  text(ctx, `${strings.winStars}: ${stars}/3${rec ? ` · ${strings.best}: ${rec.stars.best}` : ''}`, W / 2, 281, 20, 'center', INK, 350);
  for (let i = 0; i < 3; i++) {
    const on = i < stars;
    sparkle(ctx, W / 2 - 60 + i * 60, 309, on ? 24 : 16, on ? '#f2a900' : 'rgba(140,110,90,0.35)');
  }
  text(ctx, `${strings.winMistakes}: ${s.mistakes}${rec ? ` · ${strings.best}: ${rec.mistakes.best}` : ''}`, W / 2, 343, 18, 'center', INK, 350);
  if (rec && (rec.stars.isNew || rec.mistakes.isNew)) text(ctx, strings.newRecord, W / 2, 365, 18, 'center', '#a3146f', 350);
  // every player cheers; the chosen dog bounces a little higher
  RESULT_DOGS.forEach((d, i) => {
    const lift = d.id === dog && !g.reduced ? Math.abs(Math.sin(time * 4)) * 12 : 0;
    ellipse(ctx, d.cx, 466, 56, 9, 'rgba(30,10,0,0.4)');
    halo(ctx, d.cx, d.cy);
    characters.draw(ctx, d.id, d.cx, d.cy - lift, d.base, g.reduced ? 0 : time * 1.5 + i, g.all[d.id]);
  });
  drawHint(ctx, say(strings, 'again'), W / 2, Math.min(500, H - foot - 18), { size: 16, maxWidth: 780 });
  changePupButton(ctx, 'won', strings.changePup, g.hover === 'change');
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  let chosen = Math.max(0, CARDS.findIndex((c) => c.id === loadDog(storage)));
  const g = { screen: 'select', s: createGame(), dog: CARDS[chosen].id, looks: null, flash: 0, message: '', messageKind: '', pressed: {}, drop: null, all: looks,
    hover: null, popT: POP_TIME, bits: [], splash: [], stir: 0, trauma: 0, ripple: 0, reduced: false, view: { level: 0, color: '#ffffff', from: '#ffffff', to: '#ffffff', t: 1 } };

  const mode = createInputMode(document);
  const sound = createSound({ storage });
  const records = createRecords(storage, 'color-workshop');
  const guard = createEndGuard();
  let streak = 0;
  const toSelect = () => { g.screen = 'select'; g.hover = null; };
  const waiting = () => g.screen === 'won' && !guard.ready(); // the press that ended the run never skips the result
  const pickDog = () => {
    streak = 0;
    g.record = null;
    sound.play('pick');
    g.dog = CARDS[chosen].id;
    saveDog(storage, g.dog);
    g.looks = looks[g.dog];
    g.screen = 'play';
    g.s = createGame();
    g.message = '';
    g.flash = 0;
    g.bits = [];
    g.splash = [];
    g.stir = 0;
    g.popT = POP_TIME;
    g.trauma = 0;
    g.view = { level: 0, color: '#ffffff', from: '#ffffff', to: '#ffffff', t: 1 };
  };
  // Pause only exists while a level is on screen (not in the menu or the result).
  const isPaused = () => g.screen === 'play' && g.s.paused;
  const pause = () => {
    if (g.screen !== 'play') return;
    g.s = pauseGame(g.s);
    pauseBinding.sync();
  };
  const resume = () => {
    g.s = resumeGame(g.s);
    pauseBinding.sync();
  };
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume, restart: pickDog, menu: toSelect, sound });
  const press = (key) => { g.pressed[key] = POT_PRESS; };
  // Droplets thrown up from the bowl (never under reduced motion).
  const spray = (color, count, speed) => {
    if (reducedMotion()) return;
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * (0.18 + (0.64 * (i + 0.5)) / count);
      const v = speed * (0.7 + (i % 3) * 0.25);
      g.splash.push({ x: BOWL.x + Math.cos(a) * 30, y: BOWL.y + 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.55, r: 4 + (i % 3), color });
    }
    g.splash.splice(0, Math.max(0, g.splash.length - 40));
  };
  const add = (pot) => {
    const next = addDrop(g.s, pot);
    press(pot);
    if (next !== g.s) g.drop = { pot, t: 0 };
    if (cueOf(g.s, next)) sound.play('step');
    g.s = next;
    g.message = '';
  };
  const doMix = () => {
    press('mix');
    const next = mixBowl(g.s);
    if (next === g.s) return;
    const cue = cueOf(g.s, next);
    streak = nextStreak(streak, cue);
    const id = currentTarget(g.s);
    const prev = g.s;
    g.s = next;
    g.reduced = reducedMotion();
    g.stir = g.reduced ? 0 : STIR_TIME;
    spray(mixedColor(prev.bowl), 12, 230);
    if (next.lastResult === 'match') {
      g.message = strings.ok.replace('{color}', strings.colors[id]);
      g.messageKind = 'ok';
      g.flash = 1;
      g.popT = 0;
      if (!g.reduced) { // a small burst of sparkles along the stripe that just landed
        const r = BRIDGE.outer - (next.stripes - 1) * BRIDGE.band - BRIDGE.band / 2;
        for (let j = 0; j < 10; j++) {
          const a = Math.PI + ((j + 0.5) / 10) * Math.PI;
          g.bits.push({ x: BRIDGE.x + Math.cos(a) * r, y: BRIDGE.y + Math.sin(a) * r, vx: Math.cos(a) * 45, vy: Math.sin(a) * 45 - 20, t: 0 });
        }
        g.bits.splice(0, Math.max(0, g.bits.length - 24));
      }
    } else {
      const hint = mixHint(prev.bowl, id); // says what was missing or extra: a gentle nudge, not a punishment
      const line = hint && (hint.kind === 'missing' ? strings.wrongMissing : strings.wrongExtra);
      g.message = line ? line.replace('{n}', hint.n).replace('{pot}', strings.pots[hint.pot]) : strings.wrong;
      g.messageKind = 'wrong';
      if (!g.reduced) g.trauma = addTrauma(g.trauma, 0.45);
    }
    if (next.status === 'won') {
      g.screen = 'won';
      const stars = records.submit('stars', starsFor(next.mistakes));
      const mistakes = records.submit('mistakes', next.mistakes, { lower: true });
      g.record = { stars, mistakes };
      sound.play(stars.isNew || mistakes.isNew ? 'record' : 'win'); // one sound ends the run
    } else if (cue === 'match') sound.play('match', { streak: streak - 1 });
    else sound.play('miss');
  };
  const doEmpty = () => {
    press('empty');
    const next = emptyBowl(g.s);
    if (cueOf(g.s, next)) sound.play('step');
    g.s = next;
    g.message = '';
  };

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (k === 'p') {
      if (isPaused()) resume();
      else pause();
      e.preventDefault();
      return;
    }
    if (isPaused()) return;
    let handled = true;
    if (g.screen === 'select') {
      if (k === 'arrowleft' || k === 'a') chosen = Math.max(0, chosen - 1);
      else if (k === 'arrowright' || k === 'd') chosen = Math.min(CARDS.length - 1, chosen + 1);
      else if (k === 'enter' || k === ' ') pickDog();
      else handled = false;
    } else if (g.screen === 'play') {
      if (k === '1' || k === 'r') add('red');
      else if (k === '2' || k === 'y') add('yellow');
      else if (k === '3' || k === 'b') add('blue');
      else if (k === 'enter') doMix();
      else if (k === 'backspace' || k === 'e') doEmpty();
      else handled = false;
    } else if (waiting()) handled = false;
    else if (k === 'enter' || k === ' ') pickDog();
    else if (k === 'escape') toSelect();
    else handled = false;
    if (handled) e.preventDefault();
  });

  // What a point on the canvas hits in the workshop; targets grow to 44 CSS px on small screens.
  const hitAt = (e) => {
    const p = toCanvas(e);
    const scale = canvas.getBoundingClientRect().width / W;
    const pot = pickPot(p, POT_HIT, Math.max(POT_R + 14, touchSize(POT_R * 2, scale) / 2));
    if (pot) return pot;
    if (g.screen === 'play' && hitChangePup('play', p, scale)) return 'change';
    return inside(p, hitRect(BTN_MIX, scale)) ? 'mix' : inside(p, hitRect(BTN_EMPTY, scale)) ? 'empty' : null;
  };
  canvas.addEventListener('pointermove', (e) => {
    const onWon = g.screen === 'won' && hitChangePup('won', toCanvas(e), canvas.getBoundingClientRect().width / W);
    g.hover = g.screen === 'play' && !isPaused() && e.pointerType !== 'touch' ? hitAt(e) : onWon && e.pointerType !== 'touch' ? 'change' : null;
    canvas.style.cursor = g.hover ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => { g.hover = null; canvas.style.cursor = ''; runtime.wake(); });
  window.addEventListener('blur', () => { g.hover = null; g.pressed = {}; runtime.wake(); }); // nothing stays lit or squashed when focus leaves
  canvas.addEventListener('pointerdown', (e) => {
    if (isPaused()) {
      resume();
      return;
    }
    const p = toCanvas(e);
    if (g.screen === 'select') {
      const i = CARDS.findIndex((c) => inside(p, c));
      if (i >= 0) { chosen = i; pickDog(); }
    } else if (g.screen === 'play') {
      const hit = hitAt(e);
      if (POTS.includes(hit)) add(hit);
      else if (hit === 'mix') doMix();
      else if (hit === 'empty') doEmpty();
      else if (hit === 'change') toSelect();
    } else if (waiting()) return;
    else if (hitChangePup('won', p, canvas.getBoundingClientRect().width / W)) toSelect();
    else pickDog();
  });

  let clock = 0; // game time: stands still while paused so the animations freeze
  const update = (elapsed) => {
    const dt = isPaused() ? 0 : elapsed;
    clock += dt;
    g.flash = Math.max(0, g.flash - dt * 0.8);
    for (const k of Object.keys(g.pressed)) g.pressed[k] = Math.max(0, g.pressed[k] - dt);
    if (g.drop) {
      g.drop.t += dt;
      if (g.drop.t >= DROP_TIME) {
        spray(POT_COLORS[g.drop.pot], 5, 130);
        g.drop = null;
        g.ripple = g.reduced ? 0.4 : 1; // the drop lands: ring the surface
      }
    }
    g.reduced = reducedMotion();
    g.ripple = Math.max(0, g.ripple - dt * 2.5);
    g.popT = Math.min(POP_TIME, g.popT + dt);
    g.trauma = decayTrauma(g.trauma, dt, 1.6);
    for (const b of g.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 90 * dt; }
    g.bits = g.bits.filter((b) => b.t < BIT_LIFE);
    for (const d of g.splash) { d.t += dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 620 * dt; }
    g.splash = g.splash.filter((d) => d.t < d.life);
    g.stir = Math.max(0, g.stir - dt);
    // liquid shown in the bowl eases to the real one: level rises per drop, color blends to the new mix
    const v = g.view;
    const mixed = mixedColor(g.s.bowl);
    if (mixed && mixed !== v.to) {
      v.from = v.level > 1 ? v.color : mixed;
      v.to = mixed;
      v.t = 0;
    }
    v.t = approach(v.t, 1, dt, 9);
    v.color = blendHex(v.from, v.to, v.t);
    v.level = approach(v.level, mixed ? 26 + POTS.reduce((n, p) => n + g.s.bowl[p], 0) * 9 : 0, dt, g.stir > 0 ? 3 : 10); // a mix drains as it swirls
    touch = mode.touch();
    guard.update(g.screen === 'won', dt);
  };
  const draw = (now, view) => {
    const time = clock;
    baker.setScale(view.scale);
    foot = view.reserveBottom;
    reserve = view.reserveRight;
    if (g.screen === 'select') drawSelect(ctx, strings, chosen, time, looks, g.reduced);
    else if (g.screen === 'play') drawWorkshop(ctx, g, strings, time);
    else drawWon(ctx, g, strings, time);
  };
  // Every effect runs on the game clock, so a paused workshop is a still picture.
  const runtime = createGameRuntime({ canvas, ctx, container: root, update, render: draw, idle: isPaused, maxDt: MAX_DT });
  runtime.start();
}

if (typeof document !== 'undefined') start();
