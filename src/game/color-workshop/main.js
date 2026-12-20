// Color Workshop: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { mix, circle, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, loadLooks, loadDog, saveDog } from '../look.js';
import { easeOutBack, easeOutCubic, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { measureReserve } from '../safe-area.js';
import { createInputMode, hintFor } from '../input-mode.js';
import {
  POTS, STRIPE_ORDER, STRIPES, RECIPES, POT_COLORS, STRIPE_COLORS,
  createGame, addDrop, mixBowl, emptyBowl, pauseGame, resumeGame, currentTarget, mixedColor, starsFor,
  mixHint, approach, blendHex, touchSize, pickPot, potBadge, changePupRect, hitChangePup,
} from './logic.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05;
const INK = '#4a2a52';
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
const say = (strings, key) => hintFor(strings, key, touch);
// Center for a centered title of half-width `half`: moves left only when it would reach the buttons.
const safeCx = (half) => (W / 2 + half + 12 <= W - reserve ? W / 2 : (W - reserve) / 2);
// A button's hit area, grown around its center to at least 44 CSS pixels on a small screen.
const hitRect = (b, scale) => {
  const w = touchSize(b.w, scale);
  const h = touchSize(b.h, scale);
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
};

// Offscreen cache for static layers: gradients and paths are painted once, a frame only blits them.
const layers = new Map();
function layer(key, w, h, paint) {
  let c = layers.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'));
    layers.set(key, c);
  }
  return c;
}

// A soft glow is a radial gradient: paint it once per size and colour, then blit it with the alpha.
function glowSprite(ctx, x, y, r, rgb, alpha) {
  const pad = Math.ceil(r);
  ctx.globalAlpha = alpha;
  ctx.drawImage(layer(`glow${pad}-${rgb}`, pad * 2, pad * 2, (g) => glow(g, pad, pad, pad, rgb, 1)), x - pad, y - pad);
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, size, align = 'center', fill = INK, maxWidth) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  if (maxWidth) ctx.fillText(str, x, y, maxWidth);
  else ctx.fillText(str, x, y);
}

function drawBackground(ctx, time) {
  ctx.drawImage(layer('backdrop', W, H, (g) => {
    g.fillStyle = stops(g.createLinearGradient(0, 0, 0, H), [[0, '#bfe9ff'], [0.65, '#f3dcff'], [1, '#ffe3f3']]);
    g.fillRect(0, 0, W, H);
    glow(g, 160, 60, 220, '255,255,255', 0.6);
    glow(g, 800, 480, 260, '255,190,230', 0.4);
  }), 0, 0);
  for (let i = 0; i < 9; i++) {
    const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
    sparkle(ctx, 40 + ((i * 113) % 900), 30 + ((i * 71) % 480), 4 + tw * 4, `rgba(255,255,255,${0.35 + tw * 0.4})`);
  }
}

// Rainbow bridge: `count` finished stripes (outermost = red), the rest drawn as faint outlines.
// `pop` is the newest stripe's progress 0..1 (it grows in with overshoot, or just fades in when `soft`).
function drawBridge(ctx, cx, cy, outer, band, count, time, pulse = 0, pop = 1, soft = false) {
  ctx.save();
  ctx.lineCap = 'butt';
  for (let i = 0; i < STRIPES; i++) {
    const r = outer - i * band - band / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
    ctx.lineWidth = band;
    if (i < count) {
      ctx.strokeStyle = STRIPE_COLORS[STRIPE_ORDER[i]];
      if (i === count - 1 && pop < 1) {
        ctx.lineWidth = soft ? band : band * easeOutBack(pop);
        ctx.globalAlpha = soft ? pop : Math.min(1, pop * 3);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = band;
      if (i === count - 1 && pulse > 0) {
        ctx.strokeStyle = `rgba(255,255,255,${pulse * 0.7})`;
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = band - 4;
      ctx.stroke();
    }
  }
  const inner = outer - STRIPES * band;
  ctx.fillStyle = '#fff6fb';
  ctx.strokeStyle = 'rgba(224,33,138,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - outer - 6, cy, (outer + 6) * 2, 16, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (count >= STRIPES) {
    for (let i = 0; i < 6; i++) {
      const a = time * 1.5 + i * 1.05;
      sparkle(ctx, cx + Math.cos(a) * (outer + 24), cy - 30 - Math.abs(Math.sin(a)) * (outer - inner), 7, 'rgba(255,255,255,0.9)');
    }
  }
}

// The pot body, rim, label and key badge never change: painted once per pot, then blitted (and squashed) per frame.
function potSprite(pot, strings) {
  return layer(`pot-${pot}-${strings.pots[pot]}-${touch}`, 120, 150, (g) => {
    const x = 60;
    const y = 60;
    const col = POT_COLORS[pot];
    g.beginPath();
    g.roundRect(x - POT_R, y - 20, POT_R * 2, 66, [10, 10, 28, 28]);
    g.fillStyle = stops(g.createLinearGradient(x - POT_R, 0, x + POT_R, 0), [[0, mix(col, -0.2)], [0.45, col], [1, mix(col, -0.3)]]);
    g.fill();
    g.strokeStyle = 'rgba(74,42,82,0.35)';
    g.lineWidth = 2;
    g.stroke();
    ellipse(g, x, y - 20, POT_R, 14, mix(col, 0.35));
    ellipse(g, x, y - 18, POT_R - 8, 9, col);
    ellipse(g, x - 12, y - 21, 10, 3, 'rgba(255,255,255,0.55)');
    panel(g, x - 40, y + 52, 80, 28, 14, 'rgba(255,255,255,0.8)');
    text(g, strings.pots[pot], x, y + 72, 16);
    const badge = potBadge(pot, touch);
    if (badge) {
      circle(g, x - POT_R + 4, y - 36, 13, PINK);
      text(g, badge, x - POT_R + 4, y - 31, 15, 'center', '#ffffff');
    }
  });
}

// `press` is 0..1 (1 = just pressed): the pot squashes toward its base and springs back; `hover` lifts it a little.
function drawPot(ctx, pot, strings, press, hover, soft) {
  const { x, y } = POT_POS[pot];
  glowSprite(ctx, x, y + 10, 80, '255,255,255', hover ? 0.85 : 0.5);
  const squash = easeOutCubic(press) * (soft ? 0.03 : 0.12);
  const lift = hover ? 1.05 : 1;
  ctx.save();
  ctx.translate(x, y + 46);
  ctx.scale(lift * (1 + squash), lift * (1 - squash * 1.3));
  ctx.translate(-x, -(y + 46));
  ctx.drawImage(potSprite(pot, strings), x - 60, y - 60);
  ctx.restore();
}

// `view` is the displayed liquid ({ level, color }), eased toward the real bowl; `ripple` 0..1 rings the surface after a drop lands.
function drawBowl(ctx, bowl, strings, time, view, ripple) {
  const { x, y, rx, ry } = BOWL;
  const total = POTS.reduce((n, p) => n + bowl[p], 0);
  const target = mixedColor(bowl);
  const color = view.level > 0.5 ? view.color : null;
  const rgb = target ? hexRgb(target) : '255,255,255';
  ctx.globalAlpha = target ? 0.35 : 0.3;
  ctx.drawImage(layer(`bowlglow-${rgb}`, 190, 190, (g) => glow(g, 95, 95, 95, rgb, 1)), x - 190, y + 30 - 190, 380, 380);
  ctx.globalAlpha = 1;
  // back wall
  ctx.drawImage(layer('bowlwall', rx * 2 + 8, ry + 8, (g) => {
    g.beginPath();
    g.ellipse(rx + 4, 4, rx, ry, 0, 0, Math.PI);
    g.closePath();
    g.fillStyle = stops(g.createLinearGradient(0, 4, 0, 4 + ry), [[0, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,210,235,0.85)']]);
    g.fill();
  }), x - rx - 4, y - 4);
  // liquid: its level and color ease toward the bowl, so a drop or a drained mix reads as a change, not a jump
  if (color) {
    const level = view.level;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(x - rx, y + ry - level, rx * 2, level);
    ctx.fillStyle = 'rgba(60,20,80,0.2)';
    ctx.fillRect(x - rx, y + ry - level * 0.45, rx * 2, level * 0.45);
    ellipse(ctx, x, y + ry - level, rx * (1 - level / (ry * 3.2)), 12 + ripple * 5, mix(color, 0.35));
    if (ripple > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${ripple * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + ry - level, 20 + (1 - ripple) * 60, 5 + (1 - ripple) * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI);
  ctx.closePath();
  ctx.strokeStyle = PINK;
  ctx.lineWidth = 4;
  ctx.stroke();
  // rim
  ctx.beginPath();
  ctx.ellipse(x, y, rx, 20, 0, 0, Math.PI * 2);
  ctx.strokeStyle = PINK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = color ? mix(color, 0.1, 0.35) : 'rgba(255,255,255,0.25)';
  ctx.fill();
  // counts text (color is never the only cue)
  const label = total
    ? `${strings.bowlMixed}: ${POTS.filter((p) => bowl[p]).map((p) => `${bowl[p]} ${strings.pots[p]}`).join(' + ')}`
    : strings.bowlEmpty;
  panel(ctx, x - 140, y + ry + 12, 280, 30, 15, 'rgba(255,255,255,0.8)');
  text(ctx, label, x, y + ry + 33, 16, 'center', INK, 260);
  // drop dots on the bowl wall
  let n = 0;
  for (const p of POTS) {
    for (let i = 0; i < bowl[p]; i++) {
      circle(ctx, x - 55 + n * 22, y + 8 + Math.sin(time * 3 + n) * 3, 8, POT_COLORS[p]);
      circle(ctx, x - 58 + n * 22, y + 5 + Math.sin(time * 3 + n) * 3, 2.5, 'rgba(255,255,255,0.8)');
      n++;
    }
  }
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

function button(ctx, b, label, fill, press, enabled, hover) {
  const dy = press > 0 ? 3 : hover && enabled ? -2 : 0;
  ctx.globalAlpha = enabled ? 1 : 0.55; // nothing to mix or empty: the button rests
  panel(ctx, b.x, b.y + dy + 4, b.w, b.h, 25, 'rgba(120,40,100,0.25)');
  panel(ctx, b.x, b.y + dy, b.w, b.h, 25, fill, hover && enabled ? PINK : '#ffffff');
  text(ctx, label, b.x + b.w / 2, b.y + dy + 33, 22, 'center', '#ffffff', b.w - 20);
  ctx.globalAlpha = 1;
}

// Small pill button for "change pup"; its hit area is bigger on a phone (see hitChangePup).
function changePupButton(ctx, screen, label, hover) {
  const b = changePupRect(screen);
  panel(ctx, b.x, b.y, b.w, b.h, b.h / 2, 'rgba(255,255,255,0.92)', hover ? PINK : 'rgba(224,33,138,0.5)');
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 6, 16, 'center', PINK, b.w - 16);
}

function drawTarget(ctx, s, strings) {
  panel(ctx, 30, 20, 520, 100, 28, 'rgba(255,255,255,0.75)', 'rgba(255,255,255,0.95)');
  const id = currentTarget(s);
  if (!id) return;
  const col = STRIPE_COLORS[id];
  circle(ctx, 78, 70, 34, mix(col, -0.2));
  circle(ctx, 78, 70, 30, col);
  circle(ctx, 68, 60, 8, 'rgba(255,255,255,0.5)');
  text(ctx, `${strings.target}: ${strings.colors[id]}`, 128, 56, 28, 'left', PINK, 400);
  const recipe = POTS.filter((p) => RECIPES[id][p]).map((p) => `${RECIPES[id][p]} ${strings.pots[p]}`).join(' + ');
  text(ctx, `${strings.recipe}: ${recipe}`, 128, 90, 20, 'left', INK, 330);
  text(ctx, `${strings.mistakes}: ${s.mistakes}`, 530, 56, 16, 'right', INK);
}

function drawWorkshop(ctx, g, strings, time) {
  const { s, dog } = g;
  const looks = g.looks;
  drawBackground(ctx, time);
  drawTarget(ctx, s, strings);
  // right panel: bridge, progress, dog, message
  panel(ctx, 580, 20, 350, 500, 32, 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.9)');
  text(ctx, `${strings.bridge} ${s.stripes}/${STRIPES}`, 755, 305, 22, 'center', PINK);
  drawBridge(ctx, BRIDGE.x, BRIDGE.y, BRIDGE.outer, BRIDGE.band, s.stripes, time, g.reduced ? 0 : g.flash, Math.min(1, g.popT / POP_TIME), g.reduced);
  const jump = g.flash > 0 && !g.reduced ? Math.abs(Math.sin(time * 12)) * 18 : 0;
  characters.drawFitted(ctx, dog, 755, 400 - jump, 48, time + (g.flash > 0 ? time * 2 : 0), looks);
  if (g.flash > 0) for (let i = 0; i < 3; i++) heart(ctx, 700 + i * 55, 335 - ((time * 40 + i * 20) % 30), 9, `rgba(255,90,170,${g.flash})`);
  const msg = g.message || strings.start;
  panel(ctx, 600, 450, 310, 56, 22, g.messageKind === 'wrong' ? 'rgba(255,225,235,0.95)' : 'rgba(255,255,255,0.9)');
  text(ctx, msg, 755, 484, 15, 'center', INK, 290);
  // workshop
  for (const p of POTS) drawPot(ctx, p, strings, (g.pressed[p] ?? 0) / POT_PRESS, g.hover === p, g.reduced);
  if (g.drop) {
    const { pot, t } = g.drop;
    const from = POT_POS[pot];
    const k = Math.min(1, t / DROP_TIME);
    const stretch = g.reduced ? 0 : 0.5 * k; // the drop lengthens as it falls
    ellipse(ctx, from.x + (BOWL.x - from.x) * easeOutCubic(k), from.y + 10 + (BOWL.y - 10 - from.y) * k * k, 9 * (1 - stretch * 0.3), 9 * (1 + stretch), POT_COLORS[pot]);
  }
  const wobble = shakeOffset(g.trauma, time, 6); // a wrong mix gives the bowl a short wobble (never under reduced motion)
  ctx.save();
  ctx.translate(wobble.x, wobble.y);
  drawBowl(ctx, s.bowl, strings, time, g.view, g.ripple);
  ctx.restore();
  for (const b of g.bits) sparkle(ctx, b.x, b.y, 7 * (1 - b.t / BIT_LIFE), `rgba(255,255,255,${0.95 * (1 - b.t / BIT_LIFE)})`);
  const filled = POTS.some((p) => s.bowl[p] > 0);
  button(ctx, BTN_MIX, strings.mix, PINK, g.pressed.mix ?? 0, filled, g.hover === 'mix');
  button(ctx, BTN_EMPTY, strings.empty, '#8a63d2', g.pressed.empty ?? 0, filled, g.hover === 'empty');
  changePupButton(ctx, 'play', strings.changePup, g.hover === 'change');
  text(ctx, say(strings, 'keysHint'), 290, 535, 13, 'center', 'rgba(74,42,82,0.8)', 440);
}

function drawSelect(ctx, strings, chosen, time, looks) {
  drawBackground(ctx, time);
  const cx = safeCx(250);
  panel(ctx, cx - 250, 22, 500, 108, 30, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.title, cx, 76, 44, 'center', PINK, 470);
  text(ctx, strings.pickTitle, cx, 112, 22);
  CARDS.forEach((card, i) => {
    const on = i === chosen;
    if (on) glowSprite(ctx, card.x + card.w / 2, card.y + card.h / 2, 230, '255,120,190', 0.45);
    ctx.drawImage(layer(`card-${card.w}-${card.h}`, card.w + 4, card.h + 4, (g) => {
      panel(g, 2, 2, card.w, card.h, 28, stops(g.createLinearGradient(0, 2, 0, 2 + card.h), [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,230,246,0.9)']]), 'rgba(224,33,138,0.25)');
    }), card.x - 2, card.y - 2);
    if (on) {
      ctx.beginPath();
      ctx.roundRect(card.x, card.y, card.w, card.h, 28);
      ctx.strokeStyle = PINK;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    const c = characters.get(card.id);
    characters.draw(ctx, card.id, card.cx, card.cy, card.base, time + i, looks[card.id]);
    text(ctx, c.name[lang], card.cx, card.y + card.h - 56, 30, 'center', INK, card.w - 20);
    text(ctx, c.description[lang], card.cx, card.y + card.h - 26, 14, 'center', INK, card.w - 20);
  });
  text(ctx, say(strings, 'pickHint'), W / 2, 495, 20, 'center', INK, 860);
}

function drawWon(ctx, g, strings, time) {
  const { s, dog } = g;
  drawBackground(ctx, time);
  panel(ctx, 60, 24, 840, 492, 36, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.95)');
  text(ctx, strings.winTitle, safeCx(280), 80, 42, 'center', PINK, 560);
  drawBridge(ctx, W / 2, 232, 120, 11, STRIPES, time);
  // every player cheers; the chosen dog bounces a little higher
  RESULT_DOGS.forEach((d, i) => {
    const lift = d.id === dog ? Math.abs(Math.sin(time * 4)) * 12 : 0;
    characters.draw(ctx, d.id, d.cx, d.cy - lift, d.base, time * 1.5 + i, g.all[d.id]);
  });
  const stars = starsFor(s.mistakes);
  text(ctx, `${strings.winStars}: ${stars}/3`, W / 2, 285, 24, 'center', INK);
  for (let i = 0; i < 3; i++) {
    const on = i < stars;
    sparkle(ctx, W / 2 - 70 + i * 70, 322, on ? 26 : 18, on ? '#ffc933' : 'rgba(150,130,160,0.4)');
  }
  text(ctx, `${strings.winMistakes}: ${s.mistakes}`, W / 2, 360, 20);
  text(ctx, say(strings, 'again'), W / 2, 503, 17, 'center', INK, 780);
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
    hover: null, popT: POP_TIME, bits: [], trauma: 0, ripple: 0, reduced: false, view: { level: 0, color: '#ffffff', from: '#ffffff', to: '#ffffff', t: 1 } };

  const mode = createInputMode(document);
  const toSelect = () => { g.screen = 'select'; g.hover = null; };
  const pickDog = () => {
    g.dog = CARDS[chosen].id;
    saveDog(storage, g.dog);
    g.looks = looks[g.dog];
    g.screen = 'play';
    g.s = createGame();
    g.message = '';
    g.flash = 0;
    g.bits = [];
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
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume });
  const press = (key) => { g.pressed[key] = POT_PRESS; };
  const add = (pot) => {
    const next = addDrop(g.s, pot);
    press(pot);
    if (next !== g.s) g.drop = { pot, t: 0 };
    g.s = next;
    g.message = '';
  };
  const doMix = () => {
    press('mix');
    const next = mixBowl(g.s);
    if (next === g.s) return;
    const id = currentTarget(g.s);
    const prev = g.s;
    g.s = next;
    g.reduced = reducedMotion();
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
    if (next.status === 'won') g.screen = 'won';
  };
  const doEmpty = () => { press('empty'); g.s = emptyBowl(g.s); g.message = ''; };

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
    } else if (k === 'enter' || k === ' ') pickDog();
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
  canvas.addEventListener('pointerleave', () => { g.hover = null; canvas.style.cursor = ''; });
  window.addEventListener('blur', () => { g.hover = null; g.pressed = {}; }); // nothing stays lit or squashed when focus leaves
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
    } else if (hitChangePup('won', p, canvas.getBoundingClientRect().width / W)) toSelect();
    else pickDog();
  });

  let last = performance.now();
  let clock = 0; // game time: stands still while paused so the animations freeze
  const frame = (now) => {
    const dt = isPaused() ? 0 : Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    clock += dt;
    const time = clock;
    g.flash = Math.max(0, g.flash - dt * 0.8);
    for (const k of Object.keys(g.pressed)) g.pressed[k] = Math.max(0, g.pressed[k] - dt);
    if (g.drop) {
      g.drop.t += dt;
      if (g.drop.t >= DROP_TIME) {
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
    v.level = approach(v.level, mixed ? 18 + POTS.reduce((n, p) => n + g.s.bowl[p], 0) * 9 : 0, dt, 10);
    touch = mode.touch();
    reserve = measureReserve(root, canvas); // two rect reads per frame: stays right on resize, rotation and fullscreen
    if (g.screen === 'select') drawSelect(ctx, strings, chosen, time, looks);
    else if (g.screen === 'play') drawWorkshop(ctx, g, strings, time);
    else drawWon(ctx, g, strings, time);
    if (isPaused()) {
      drawPauseOverlay(ctx, W, H, strings.paused);
      ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 1)';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(say(strings, 'resume'), W / 2, H / 2 + H / 10);
    ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
