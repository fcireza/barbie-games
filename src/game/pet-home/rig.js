// Casa de Patitas ART SLOT (S9). This is the only file that knows how the pet is drawn. The dogs are sheets of poses rendered from
// their 3D models (design/pets-3d, src/assets/pets/<dog>.webp, numbers in <dog>-art.js); they wear the look of the wardrobe over it.
// Until its sheet arrives, or if it never does, a dog composes the character factory (src/game/characters, dog.js).
//
//   drawPet(ctx, { dog, look, pose, t, stage, mood, reduced, facing, gaze, dpx }, x, y, r)
//       (x, y) is the point on the FLOOR under the pet (between its paws); r is the base radius of a full-size dog (the view's
//       pet.r). dog: a look.js dog id (unknown -> barbie). look: a look.js look (unknown parts and values are ignored, missing
//       ones take the dog's default). pose: one of POSES; when omitted it comes from the mood (poseFor). t: seconds, only used for
//       motion. stage: 'cachorra' | 'joven' | 'adulta' (STAGE_SCALE). reduced: no motion (every pose is a still image that still
//       reads: sad is lower, sleep is lying, ...). A bad r draws nothing and never throws.
//       facing: 1 (default) or -1: the sprite is MIRRORED around the paws (a canvas scale, never a new bake); the Zs and the water
//       drops are drawn after the mirror, so they stay where they were. gaze: -1..1, the head turn toward the finger (behavior.js
//       lookX). The factory paints the whole dog into one sprite and cannot move the head alone, so the gaze shifts and leans the WHOLE
//       sprite a hair (about 0.03 r and 0.03 rad about the paws): the head moves most, the paws stay. (`look` is the clothes.)
//       inBed: she sleeps under the blanket of the Dormitorio.
//       dpx: backing pixels per canvas unit (art.js fitCanvas, default 1): sprites are baked that much larger so they stay sharp.
//   POSES, STAGE_SCALE, stageScale(stage)
//   poseFor({ mood, asleep, action }, t, { calm }) -> pose. PURE. Sleep wins; then the action animation ('feed' -> eat,
//       'play' -> play, 'pet' -> happy, 'wash' -> wash); then the mood (tristona -> sad; feliz hops for 1 s every 9 s unless calm).
//   poseTransform(pose, t, { reduced, facing, gaze }) -> { sx, sy, dx, dy, rot, eyes: 'open'|'closed', zs, drops }. PURE. The walk pose
//       (the dog has no legs to swing: a quick bob and a slight forward lean toward `facing`), beg (a gentle bounce and a head tilt:
//       'come here, I need this') and rest (sitting low and still, breathing slowly) come from behavior.js poseHint. `drops` (the wash pose only) asks for the
//       water-drop shimmer drawn around the pet: the head shake is `rot`; under reduced motion the drops are still. dx, dy are in radii (dy > 0
//       is down), the transform is anchored at the paws, so squash and breathing never lift the pet off the floor.
//   artSprite(pose, t, { eyes, reduced }) -> the name of the sprite of a sheet for a pose. PURE. 'stand', 'paw' and 'spin' are the
//       tricks: 'spin' goes round the eight standing views once every SPIN_S seconds of t.
//   mouthOffset(dog, t, { stage, facing, reduced }, r) -> { x, y } from her paws to her mouth while she walks. PURE.
//   createRig({ makeCanvas, art }) -> { drawPet, prewarm(opts) }: a rig with its own sprite cache (tests inject the canvas maker and
//       `art`, a function that answers the sheet of a dog in a look once it can be drawn, null before).
//       prewarm({ dog, look, stage, r, dpx }) bakes at most ONE missing sprite per call and answers whether another is still missing:
//       call it once per frame after entering the game so the first sleep or blink does not hitch.
//
// How: the dog (with the look) is painted ONCE per (dog, look, size, eyes) into a small canvas (the factory makes gradients, so
// the frame loop must never call it) and every frame blits that sprite with the pose transform. The factory cannot close the eyes,
// so the 'closed' sprite paints a patch of fur colour over the two eyes and two short closed-eye arcs on top; the eye geometry
// below (EYE) mirrors dog.js (centre +-0.24 r, -0.3 r; radii 0.11 r x 0.14 r). The floating Zs of sleep are text drawn here.
import { characters } from '../characters/index.js';
import { DOGS, parseLook } from '../look.js';
import { SHEETS, UNIT, paintSheet, sheetOf } from '../pets/sheet.js';
import { WINK_EVERY, WINK_FOR } from '../dog.js';

export const POSES = ['idle', 'eat', 'sleep', 'happy', 'sad', 'wash', 'play', 'walk', 'beg', 'rest', 'stand', 'paw', 'spin'];
const SPIN_S = 1; // seconds of one turn of the spin trick
const SPIN_VIEWS = 8; // 'stand' and turn1..turn7
const SPIN_STILL = 3; // the view reduced motion shows: three quarters from behind
const GAZE_SHIFT = 0.03; // radii of sideways shift at full gaze
const GAZE_LEAN = 0.03; // radians of lean at full gaze
export const STAGE_SCALE = { cachorra: 0.78, joven: 0.92, adulta: 1 };
export const stageScale = (stage) => (Object.hasOwn(STAGE_SCALE, stage) ? STAGE_SCALE[stage] : 1);

const ACTION_POSE = { feed: 'eat', play: 'play', pet: 'happy', wash: 'wash' };
const HOP_EVERY = 9; // seconds between the hops of a feliz pet
const HOP_FOR = 1; // seconds a hop lasts

export function poseFor({ mood, asleep, action } = {}, t, { calm = false } = {}) {
  if (asleep || mood === 'dormida') return 'sleep';
  if (Object.hasOwn(ACTION_POSE, action)) return ACTION_POSE[action];
  if (mood === 'tristona') return 'sad';
  if (mood === 'feliz' && !calm && Number.isFinite(t) && t >= 0 && t % HOP_EVERY < HOP_FOR) return 'happy';
  return 'idle';
}

const BLINK_EVERY = 4.3;
const BLINK_FOR = 0.12;

// The still version of each pose (what reduced motion shows) plus what moves on top of it.
export function poseTransform(pose, t, { reduced = false, facing = 1, gaze = 0 } = {}) {
  const k = POSES.includes(pose) ? pose : 'idle';
  const f = facing < 0 ? -1 : 1;
  const g = Number.isFinite(gaze) ? Math.max(-1, Math.min(1, gaze)) : 0;
  const m = reduced || !Number.isFinite(t) ? 0 : 1;
  const time = m ? t : 0;
  const out = { sx: 1, sy: 1, dx: 0, dy: 0, rot: 0, eyes: 'open', zs: false, drops: false };
  if (k === 'idle' || k === 'stand') {
    out.sy = 1 + 0.02 * Math.sin(time * 2.2) * m; // breathing
    out.sx = 1 - 0.008 * Math.sin(time * 2.2) * m;
    if (m && time % BLINK_EVERY < BLINK_FOR) out.eyes = 'closed';
  } else if (k === 'paw') {
    out.rot = 0.025 * Math.sin(time * 7) * m; // she shakes it
  } else if (k === 'spin') {
    out.dy = -0.08 * Math.abs(Math.sin((time * Math.PI * 4) / SPIN_S)) * m; // little steps
  } else if (k === 'happy') {
    out.dy = -0.05 - 0.3 * Math.abs(Math.sin(time * 5)) * m;
    out.sy = 1 + 0.03 * Math.cos(time * 10) * m;
  } else if (k === 'play') {
    out.dy = -0.05 - 0.34 * Math.abs(Math.sin(time * 6.5)) * m;
    out.rot = 0.05 + 0.06 * Math.sin(time * 6.5) * m;
  } else if (k === 'eat') {
    out.rot = 0.04 + 0.08 * Math.sin(time * 8) * m; // head-bob
    out.dy = -0.02 * Math.abs(Math.sin(time * 8)) * m;
  } else if (k === 'wash') {
    out.rot = 0.09 * Math.sin(time * 9) * m; // the head shake of a wet dog
    out.sx = 1 + 0.03 * Math.sin(time * 9 + 1) * m;
    out.dy = -0.02 * Math.abs(Math.sin(time * 9)) * m;
    out.drops = true;
  } else if (k === 'walk') {
    out.dy = -0.03 - 0.07 * Math.abs(Math.sin(time * 7.5)) * m; // the bob sells the steps
    out.sy = 1 + 0.025 * Math.cos(time * 15) * m;
    out.rot = 0.06 * f; // a slight lean forward
  } else if (k === 'beg') {
    out.dy = -0.04 - 0.1 * Math.abs(Math.sin(time * 4)) * m; // a gentle bounce
    out.rot = 0.1 * f + 0.03 * Math.sin(time * 2) * m; // the head tilt
  } else if (k === 'rest') {
    out.sx = 1.05;
    out.sy = 0.88 + 0.01 * Math.sin(time * 1.8) * m;
    out.dy = 0.035;
    if (m && time % BLINK_EVERY < BLINK_FOR) out.eyes = 'closed';
  } else if (k === 'sad') {
    out.dy = 0.06;
    out.sx = 0.94;
    out.sy = 0.95 + 0.01 * Math.sin(time * 1.6) * m;
  } else if (k === 'sleep') {
    out.sx = 1.12;
    out.sy = 0.7 + 0.015 * Math.sin(time * 1.4) * m;
    out.dy = 0.02;
    out.eyes = 'closed';
    out.zs = true;
  }
  if (k !== 'sleep') { out.dx += g * GAZE_SHIFT; out.rot += g * GAZE_LEAN; }
  return out;
}

// ---- The sheets: every one has the same poses ----
const STRIDE = 7.5; // rad/s, the pace of the walk pose above
const PILLOW = 0.62; // radii: a sheet sleeps lower than the drawn dog, so in bed it goes up to show the face over the blanket
// The drawn dog lies down by being squashed; a sheet has the dog lying, so only the breathing is left of those poses.
const SQUASH = { sleep: [1.12, 0.7], rest: [1.05, 0.88], sad: [0.94, 0.95] };
export function artSprite(pose, t, { eyes = 'open', reduced = false } = {}) {
  if (pose === 'walk') return !reduced && Math.sin((Number.isFinite(t) ? t : 0) * STRIDE) < 0 ? 'walkB' : 'walkA';
  if (pose === 'play') return 'happy';
  if (pose === 'spin') {
    const k = reduced ? SPIN_STILL : Math.floor(((((Number.isFinite(t) ? t : 0) / SPIN_S) % 1) + 1) % 1 * SPIN_VIEWS);
    return k ? `turn${k}` : 'stand';
  }
  if ((pose === 'idle' || pose === 'rest') && eyes === 'closed') return `${pose}Blink`;
  return Object.hasOwn(SHEETS.barbie.poses, pose) ? pose : 'idle';
}

// Where her mouth is while she walks, from the paws (canvas units): the ball she brings back rides there.
export function mouthOffset(dog, t, { stage, facing = 1, reduced = false } = {}, r = 0) {
  const d = Object.hasOwn(SHEETS, dog) ? dog : 'barbie';
  const { mouth, floor } = SHEETS[d].poses[artSprite('walk', t, { reduced })];
  const scaled = r * stageScale(stage);
  const size = scaled * UNIT[d] * SHEETS[d].units;
  const f = facing < 0 ? -1 : 1;
  const tf = poseTransform('walk', t, { reduced, facing: f });
  const x = (mouth[0] - floor[0]) * size * f;
  const y = (mouth[1] - floor[1]) * size;
  return { x: tf.dx * scaled + x * Math.cos(tf.rot) - y * Math.sin(tf.rot), y: tf.dy * scaled + x * Math.sin(tf.rot) + y * Math.cos(tf.rot) };
}

// ---- sprites ----
const EYE = { x: 0.24, y: -0.3, rx: 0.11, ry: 0.14 };
const SPRITE_CAP = 60;
const FONT = 'system-ui, sans-serif';
const bakeRadius = (r) => Math.max(8, Math.round(r / 4) * 4);
const lookKey = (look) => `${look.bow}/${look.wings}/${look.collar}/${look.accessory}`;

export function createRig({ makeCanvas = () => document.createElement('canvas'), art = () => null } = {}) {
  const sprites = new Map(); // least recently used goes first

  const keyOf = (dog, look, rr, eyes, dpx) => `${dog}:${lookKey(look)}:${rr}:${eyes}${dpx === 1 ? '' : `:${dpx}`}`;
  const dpxOf = (opts) => (opts?.dpx > 0 ? opts.dpx : 1);

  function bake(dog, look, rr, eyes, dpx) {
    const key = keyOf(dog, look, rr, eyes, dpx);
    let c = sprites.get(key);
    if (c) {
      sprites.delete(key);
      sprites.set(key, c);
      return c;
    }
    const size = Math.ceil(rr * 2.9);
    c = makeCanvas();
    c.width = Math.ceil(size * dpx);
    c.height = Math.ceil(size * dpx);
    const g = c.getContext('2d');
    if (dpx !== 1) g.scale(dpx, dpx);
    const cx = size / 2;
    const cy = size / 2 + rr * 0.05;
    characters.drawFitted(g, dog, cx, cy, rr, 0, look);
    if (eyes === 'closed') {
      const { fur, lid = fur } = characters.get(dog).palette;
      for (const side of [-1, 1]) {
        const ex = cx + side * rr * EYE.x;
        const ey = cy + rr * EYE.y;
        g.beginPath();
        g.ellipse(ex, ey, rr * (EYE.rx + 0.03), rr * (EYE.ry + 0.03), 0, 0, Math.PI * 2);
        g.fillStyle = lid;
        g.fill();
        g.beginPath();
        g.arc(ex, ey - rr * 0.03, rr * 0.085, Math.PI * 0.12, Math.PI * 0.88);
        g.lineWidth = Math.max(1.5, rr * 0.035);
        g.lineCap = 'round';
        g.strokeStyle = lid === fur ? '#2a1a24' : '#c08a6a'; // light on a black mask
        g.stroke();
      }
    }
    if (sprites.size >= SPRITE_CAP) sprites.delete(sprites.keys().next().value);
    sprites.set(key, c);
    return c;
  }

  // A dog from its sheet, painted once per (sprite, look, size); null while there is no sheet.
  function bakeArt(dog, name, look, rr, dpx) {
    const sheet = Object.hasOwn(SHEETS, dog) ? art(dog, look) : null;
    if (!sheet) return null;
    const key = `art:${dog}:${name}:${lookKey(look)}:${rr}:${dpx}`;
    let c = sprites.get(key);
    if (c) sprites.delete(key);
    if (!c || c.from !== sheet) { // the sweater arrived after the plain one
      const stale = Boolean(c);
      const size = Math.ceil(rr * UNIT[dog] * SHEETS[dog].units);
      c = makeCanvas();
      c.width = Math.ceil(size * dpx);
      c.height = Math.ceil(size * dpx);
      const g = c.getContext('2d');
      if (dpx !== 1) g.scale(dpx, dpx);
      g.imageSmoothingQuality = 'high';
      paintSheet(g, dog, sheet, name, look, size);
      c.from = sheet;
      if (!stale && sprites.size >= SPRITE_CAP) sprites.delete(sprites.keys().next().value);
    }
    sprites.set(key, c);
    return c;
  }

  const normal = (opts) => {
    const dog = DOGS.includes(opts?.dog) ? opts.dog : 'barbie';
    return { dog, look: parseLook(opts?.look, dog) };
  };

  function prewarm(opts = {}) {
    const { dog, look } = normal(opts);
    const rr = bakeRadius((Number.isFinite(opts.r) ? opts.r : 0) * stageScale(opts.stage));
    const dpx = dpxOf(opts);
    const sheet = Object.hasOwn(SHEETS, dog) ? art(dog, look) : null;
    if (sheet) {
      const left = Object.keys(SHEETS[dog].poses).filter((n) => sprites.get(`art:${dog}:${n}:${lookKey(look)}:${rr}:${dpx}`)?.from !== sheet);
      if (left.length) bakeArt(dog, left[0], look, rr, dpx);
      return left.length > 1;
    }
    const missing = ['open', 'closed'].filter((e) => !sprites.has(keyOf(dog, look, rr, e, dpx)));
    if (missing.length) bake(dog, look, rr, missing[0], dpx);
    return missing.length > 1;
  }

  function drawPet(ctx, opts, x, y, r) {
    if (!(r > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const { dog, look } = normal(opts);
    const t = Number.isFinite(opts?.t) ? opts.t : 0;
    const pose = POSES.includes(opts?.pose) ? opts.pose : poseFor({ mood: opts?.mood }, t);
    const facing = opts?.facing < 0 ? -1 : 1;
    const tf = poseTransform(pose, t, { reduced: opts?.reduced === true, facing, gaze: opts?.gaze });
    const scaled = r * stageScale(opts?.stage);
    const rr = bakeRadius(scaled);
    const dpx = dpxOf(opts);
    const plain = artSprite(pose, t, { eyes: tf.eyes, reduced: opts?.reduced === true });
    const winks = opts?.reduced !== true && t % WINK_EVERY > WINK_EVERY - WINK_FOR && Object.hasOwn(SHEETS[dog]?.poses ?? {}, `${plain}Wink`);
    const name = winks ? `${plain}Wink` : plain;
    const own = bakeArt(dog, name, look, rr, dpx);
    const sprite = own ?? bake(dog, look, rr, tf.eyes, dpx);
    const k = scaled / rr; // the sprite is baked at a rounded radius; this evens out the difference
    const size = own ? Math.ceil(rr * UNIT[dog] * SHEETS[dog].units) : Math.ceil(rr * 2.9); // logical: the canvas is dpx times this
    const [fx, fy] = own ? SHEETS[dog].poses[name].floor : [0.5, 0];
    const feet = own ? size * fy : size / 2 + rr * 0.05 + rr * 1.13; // from the sprite's top to the paws
    const [qx, qy] = own && Object.hasOwn(SQUASH, pose) ? SQUASH[pose] : [1, 1];
    ctx.save();
    ctx.translate(x + tf.dx * scaled, y + (tf.dy - (own && opts?.inBed && pose === 'sleep' ? PILLOW : 0)) * scaled);
    ctx.rotate(tf.rot);
    ctx.scale((facing * tf.sx * k) / qx, (tf.sy * k) / qy); // facing -1 mirrors around the paws (the axis through x)
    ctx.drawImage(sprite, -size * fx, -feet, size, size);
    ctx.restore();
    if (tf.zs) drawZs(ctx, x, y, scaled, t, opts?.reduced === true);
    if (tf.drops) drawDrops(ctx, x, y, scaled, t, opts?.reduced === true);
  }

  return { drawPet, prewarm };
}

// Three Zs floating up and to the right of the lying pet, one after the other (a still pair under reduced motion).
function drawZs(ctx, x, y, r, t, reduced) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5a2a6a';
  for (let i = 0; i < 3; i += 1) {
    const phase = reduced ? 0.3 + i * 0.25 : (((t * 0.4 + i / 3) % 1) + 1) % 1;
    const size = Math.max(10, r * (0.16 + 0.14 * phase));
    ctx.globalAlpha = reduced ? 0.8 : Math.sin(Math.PI * phase);
    ctx.font = `bold ${Math.round(size)}px ${FONT}`;
    ctx.fillText('Z', x + r * (0.55 + 0.5 * phase), y - r * (0.9 + 0.9 * phase));
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// Water drops shimmering around the body of a pet that is being washed: six flat drops that fall one after the other and fade
// (four still drops under reduced motion). Flat fills only: no gradient is made while drawing.
function drawDrops(ctx, x, y, r, t, reduced) {
  const n = reduced ? 4 : 6;
  ctx.save();
  ctx.fillStyle = '#7fd0ff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, r * 0.02);
  for (let i = 0; i < n; i += 1) {
    const phase = reduced ? 0.25 + 0.15 * i : (((t * 0.9 + i / n) % 1) + 1) % 1;
    const side = i % 2 ? 1 : -1;
    const cx = x + side * r * (0.55 + 0.16 * ((i * 5) % 4));
    const cy = y - r * (1.9 - 1.5 * phase);
    const size = Math.max(3, r * 0.065);
    ctx.globalAlpha = reduced ? 0.85 : Math.sin(Math.PI * phase);
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

let shared = null;
// The rig of the page (its canvases come from `document`); created on first use so importing this module touches no DOM.
export const drawPet = (...args) => (shared ??= createRig({ art: sheetOf })).drawPet(...args);
export const prewarmPet = (...args) => (shared ??= createRig({ art: sheetOf })).prewarm(...args);
// The sheet this dog is drawn from in this look, or null. The baked pictures are made again when it changes.
export const artReady = (dog, look) => sheetOf(dog, look);
