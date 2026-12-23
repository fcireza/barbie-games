// Casa de Patitas: the pet's LIFE (game-loop pass 1). Pure: no DOM, no clock, no Math.random of its own. The caller injects the
// frame `dt` and a `random` () => [0, 1), so a seed and the same inputs replay the same walk. Behaviour is data (STATES, SEEK) read by
// a small state machine; main.js only calls it and draws where it says (view.js maps the floor to the canvas, rig.js draws the pose).
//
// Space: x and y are NORMALIZED to the room's floor rectangle (view.js floorRect): x 0 = left edge, 1 = right edge; y 0 = back, 1 = the
// front line where the paws stand. Distances and speeds are in FLOOR WIDTHS (y is scaled by floor.h / floor.w), so a walk looks the
// same speed in both directions.
//
//   state shape: { state, x, y, tx, ty, facing: -1|1, timer, speed, lookX, lookY, arrived, hop, age, gx, gy, gazeT, lx, ly }
//       (the first ten are the contract; arrived: standing at (tx, ty); hop: the greet hop is going on; age: seconds in the state;
//       gx, gy, gazeT: the idle gaze; lx, ly: the last wander point, never picked twice in a row)
//   createBehavior({ x, y, facing }) -> a state (idle, standing)
//   stepBehavior(b, dt, ctx, random) -> a NEW state (b is never changed). ctx = { room, needs, asleep, busy, pointer: null | { x, y,
//       down } (normalized like x, y: it may lie outside 0..1), reduced, objects, floor }. objects are normalized points where she
//       waits: { home (the tub and the bed), bowl (Cocina), ball (Sala), sponge (Baño), lamp (Dormitorio) }; floor is the canvas rect
//       (only its w and h matter: the aspect). Rules, in order:
//       - dt is clamped to MAX_STEP_DT (a hidden tab must not teleport her); x and y never leave 0..1;
//       - asleep: state 'sleepSpot': she walks to objects.home (the bed in the Dormitorio, the floor spot elsewhere) and lies there;
//         once she is there she NEVER moves until she wakes. (Putting her to bed far from the spot is the only walk while asleep.)
//       - busy (an action animation, a hand on her): nothing moves, no timer runs;
//       - Baño: she stays in the tub spot (objects.home): she never walks there, she still idles, rests and begs;
//       - seek: the LOWEST need under SEEK_BELOW (60) whose object lives in this room (SEEK) sends her to that object's spot, where she
//         waits begging (poseHint 'beg'); with none she wanders normally. Food in the Cocina (bowl), play in the Sala (ball), clean in
//         the Baño (sponge: the tub), sleep in the Dormitorio (lamp). Love has no object: she does not seek it;
//       - idle and rest last 2-6 s (random); then she wanders to a random floor point (at least MIN_WANDER away, never the spot she
//         last picked) or rests; walking is WALK_SPEED (0.18 floor widths per second), a trot TROT_SPEED (0.3); she eases in near the
//         target and SNAPS at ARRIVE_R: no jitter, no orbit; facing follows the horizontal movement;
//       - reduced motion: she never wanders, trots or hops; she faces and looks toward the finger; a need she seeks puts her at its
//         spot at once (a snap, like the old code did), nothing else moves her.
//   callTo(b, point, ctx, state = 'follow') -> the player touched the floor at point (normalized): she turns and trots there, then
//       idles. With state 'fetch' she runs there at FETCH_SPEED (after the ball).
//       Ignored while asleep and in the Baño (she only turns); under reduced motion she only turns.
//   placeAt(b, x, y) -> she is there now (idle). Used for reduced motion and to restore a room's remembered spot.
//   enterRoom(b, ctx) -> a room just opened: she trots to the middle (or to what she needs) and does a small hop (state 'greet'); asleep
//       she is on her sleep spot at once; in the Baño she hops in place; under reduced motion she only stands.
//   lookAt(b, pointer) -> -1..1, the head turn toward the finger (0 without one); poseHint(b) -> 'idle' | 'walk' | 'rest' | 'beg'
//   isSettled(b) -> true when she lies on her sleep spot (the drawing shows the sleep pose and the bed only then)
//   STATES, SEEK, WALK_SPEED, TROT_SPEED, FETCH_SPEED, MAX_STEP_DT, ARRIVE_R, SEEK_BELOW, HOLD_S, HOP_S, MIN_WANDER
export const WALK_SPEED = 0.18;
export const TROT_SPEED = 0.3;
export const FETCH_SPEED = 0.7; // after the ball
export const MAX_STEP_DT = 0.1;
export const ARRIVE_R = 0.003; // floor widths: inside this she is there (and snaps)
export const SEEK_BELOW = 60;
export const HOLD_S = [2, 6]; // idle and rest last this long (seconds) before she moves again
export const HOP_S = 0.8; // the greet hop
export const MIN_WANDER = 0.12; // a wander point is at least this far (floor widths) from where she stands
const SLOW_R = 0.06; // she eases in over the last 0.06 floor widths
const MIN_EASE = 0.35; // ... never below 35% of the speed (so she does arrive)
const REST_CHANCE = 0.3; // after an idle: rest instead of wandering
const REST_AFTER_WALK = 0.5; // after a walk: rest instead of standing
const KEEP_GOING = 0.65; // a new wander point lies ahead of her this often (fewer U-turns)
const GAZE_EVERY = [1.2, 3];
const LOOK_DEAD = 0.03;
const LOOK_RANGE = 0.25;
const MIDDLE = { x: 0.5, y: 0.7 };
const HOME = { x: 0.5, y: 1 };

// Behaviour as data: what each state looks like to the rig and how it moves.
export const STATES = {
  idle: { pose: 'idle', hold: HOLD_S },
  wander: { pose: 'walk', speed: WALK_SPEED },
  rest: { pose: 'rest', hold: HOLD_S },
  seek: { pose: 'walk', arrivedPose: 'beg', speed: WALK_SPEED },
  follow: { pose: 'walk', speed: TROT_SPEED },
  fetch: { pose: 'walk', speed: FETCH_SPEED },
  greet: { pose: 'walk', arrivedPose: 'beg', speed: TROT_SPEED },
  sleepSpot: { pose: 'walk', arrivedPose: 'rest', speed: WALK_SPEED },
};
// The need each room's object satisfies (the room lives on the rig side: bowl, ball, sponge and lamp are the keys of ctx.objects).
export const SEEK = {
  cocina: [{ need: 'food', object: 'bowl' }],
  sala: [{ need: 'play', object: 'ball' }],
  bano: [{ need: 'clean', object: 'sponge' }],
  dormitorio: [{ need: 'sleep', object: 'lamp' }],
};

const num = (v, d) => (Number.isFinite(v) ? v : d);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(v, 0, 1);
const unit = (random) => {
  const v = typeof random === 'function' ? random() : 0.5;
  return Number.isFinite(v) ? clamp(v, 0, 0.999999) : 0.5;
};
const span = ([a, b], u) => a + (b - a) * u;
const point = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: clamp01(p.x), y: clamp01(p.y) } : null);

export function createBehavior({ x = 0.5, y = 1, facing = 1 } = {}) {
  const px = clamp01(num(x, 0.5));
  const py = clamp01(num(y, 1));
  return {
    state: 'idle', x: px, y: py, tx: px, ty: py, facing: facing < 0 ? -1 : 1, timer: 2, speed: 0, lookX: 0, lookY: 0,
    arrived: true, hop: false, age: 0, gx: 0, gy: 0, gazeT: 1.5, lx: -1, ly: -1,
  };
}

// A copy with every field sane (a caller may hand over a half-built or saved object).
function sane(b) {
  const base = createBehavior(b ?? {});
  const s = { ...base, ...(b ?? {}) };
  s.state = Object.hasOwn(STATES, s.state) ? s.state : 'idle';
  for (const k of ['x', 'y', 'tx', 'ty']) s[k] = clamp01(num(s[k], base[k]));
  s.facing = s.facing < 0 ? -1 : 1;
  for (const k of ['timer', 'speed', 'age', 'gazeT', 'gx', 'gy', 'lx', 'ly']) s[k] = num(s[k], base[k]);
  s.lookX = clamp(num(s.lookX, 0), -1, 1);
  s.lookY = clamp(num(s.lookY, 0), -1, 1);
  s.arrived = s.arrived !== false;
  s.hop = s.hop === true;
  return s;
}

function readCtx(ctx) {
  const f = ctx?.floor;
  const o = ctx?.objects ?? {};
  const pin = ctx?.room === 'bano';
  return {
    room: ctx?.room,
    needs: ctx?.needs ?? {},
    asleep: ctx?.asleep === true,
    busy: ctx?.busy === true,
    pointer: point(ctx?.pointer) ? ctx.pointer : null,
    reduced: ctx?.reduced === true,
    objects: o,
    aspect: f && f.w > 0 && Number.isFinite(f.h) ? Math.max(0, f.h / f.w) : 0,
    pin,
    home: point(o.home) ?? point(o.sponge) ?? HOME,
  };
}

// The seek target: the lowest need under SEEK_BELOW whose object lives in this room (ties: the first in the table).
function seekOf(c) {
  let best = null;
  for (const { need, object } of SEEK[c.room] ?? []) {
    const v = c.needs[need];
    const spot = point(c.objects[object]);
    if (!(v < SEEK_BELOW) || !spot) continue;
    if (!best || v < best.v) best = { v, x: spot.x, y: spot.y };
  }
  return best;
}

// The head turn toward the finger: a dead zone around her, then a ramp to full at LOOK_RANGE floor widths.
export function lookAt(b, pointer) {
  if (!pointer || !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) return 0;
  const dx = pointer.x - num(b?.x, 0.5);
  const m = clamp((Math.abs(dx) - LOOK_DEAD) / (LOOK_RANGE - LOOK_DEAD), 0, 1);
  return dx < 0 ? -m : m;
}

function setTarget(s, x, y) {
  s.tx = clamp01(x);
  s.ty = clamp01(y);
  s.arrived = false;
}
const stand = (s, state, random) => {
  s.state = state;
  s.timer = span(HOLD_S, unit(random));
  s.age = 0;
  s.arrived = true;
  s.hop = false;
  s.speed = 0;
};

// One step toward (tx, ty) at `speed`; true once she is there (snapped, stopped).
function walkTo(s, d, speed, aspect) {
  const dx = s.tx - s.x;
  const dy = s.ty - s.y;
  const dist = Math.hypot(dx, dy * aspect);
  if (dist <= ARRIVE_R) { s.x = s.tx; s.y = s.ty; s.speed = 0; s.arrived = true; return true; }
  const v = speed * clamp(dist / SLOW_R, MIN_EASE, 1);
  const step = v * d;
  if (dist <= Math.max(ARRIVE_R, step)) { s.x = s.tx; s.y = s.ty; s.speed = 0; s.arrived = true; return true; }
  const k = step / dist;
  s.x = clamp01(s.x + dx * k);
  s.y = clamp01(s.y + dy * k);
  s.speed = v;
  s.arrived = false;
  if (Math.abs(dx) > 0.01) s.facing = dx > 0 ? 1 : -1;
  return false;
}

const isoDist = (ax, ay, bx, by, aspect) => Math.hypot(ax - bx, (ay - by) * aspect);

function pickWander(s, c, random) {
  let tx = s.x;
  let ty = s.y;
  let ok = false;
  // She tends to keep going the way she faces (a stroll, not pacing): KEEP_GOING of the time, when the floor ahead is long enough
  const ahead = s.facing > 0 ? 0.96 - s.x : s.x - 0.04;
  const keep = ahead >= MIN_WANDER + 0.06 && unit(random) < KEEP_GOING;
  for (let i = 0; i < 6 && !ok; i += 1) {
    tx = keep ? s.x + s.facing * (MIN_WANDER + 0.03 + unit(random) * (ahead - MIN_WANDER - 0.03)) : 0.04 + 0.92 * unit(random);
    ty = 0.15 + 0.85 * unit(random);
    ok = isoDist(tx, ty, s.x, s.y, c.aspect) >= MIN_WANDER && isoDist(tx, ty, s.lx, s.ly, c.aspect) >= MIN_WANDER / 2;
  }
  if (!ok) { tx = s.x < 0.5 ? s.x + 0.3 : s.x - 0.3; ty = s.y; } // always far enough: the floor is one width wide
  s.state = 'wander';
  s.lx = tx;
  s.ly = ty;
  s.age = 0;
  s.hop = false;
  setTarget(s, tx, ty);
}

// The idle gaze (she looks around) and the head turn toward the finger; eased, or set at once under reduced motion.
function updateLook(s, d, c, random) {
  let tx = 0;
  let ty = 0;
  if (c.asleep) { tx = 0; ty = 0; } else if (c.pointer) {
    tx = lookAt(s, c.pointer);
    ty = clamp(((c.pointer.y - s.y) * c.aspect) / LOOK_RANGE, -1, 1);
  } else if (!c.reduced && (s.state === 'idle' || s.state === 'rest')) {
    s.gazeT -= d;
    if (s.gazeT <= 0) {
      s.gx = (unit(random) * 2 - 1) * 0.7;
      s.gy = (unit(random) * 2 - 1) * 0.5;
      s.gazeT = span(GAZE_EVERY, unit(random));
    }
    tx = s.gx;
    ty = s.gy;
  }
  const k = c.reduced ? 1 : 1 - Math.exp(-8 * d);
  s.lookX += (tx - s.lookX) * k;
  s.lookY += (ty - s.lookY) * k;
  if (Math.abs(s.lookX - tx) < 0.002) s.lookX = tx;
  if (Math.abs(s.lookY - ty) < 0.002) s.lookY = ty;
}

export function stepBehavior(b, dt, ctx, random = Math.random) {
  const d = Number.isFinite(dt) ? clamp(dt, 0, MAX_STEP_DT) : 0;
  const c = readCtx(ctx);
  const s = sane(b);
  s.age += d;

  if (c.asleep) { // she goes to her sleep spot and stays there
    if (s.state !== 'sleepSpot') { s.state = 'sleepSpot'; s.age = 0; s.hop = false; setTarget(s, c.home.x, c.home.y); }
    s.tx = c.home.x;
    s.ty = c.home.y;
    if (c.reduced || c.pin) { s.x = s.tx; s.y = s.ty; s.speed = 0; s.arrived = true; } else walkTo(s, d, STATES.sleepSpot.speed, c.aspect);
    updateLook(s, d, c, random);
    return s;
  }
  if (s.state === 'sleepSpot') stand(s, 'idle', random); // she woke up
  if (c.pin) { s.x = c.home.x; s.y = c.home.y; s.tx = s.x; s.ty = s.y; }
  updateLook(s, d, c, random);
  if (c.busy) { s.speed = 0; s.age -= d; return s; }

  if (c.reduced && (s.state === 'wander' || s.state === 'follow' || s.state === 'fetch' || s.state === 'greet')) stand(s, 'idle', random); // motion was switched off mid-walk
  const want = seekOf(c);
  switch (s.state) {
    case 'idle':
    case 'rest':
      if (want) { beginSeek(s, want, c); break; }
      s.timer -= d;
      if (s.timer > 0) break;
      if (c.reduced) { stand(s, 'idle', random); break; }
      if (s.state === 'idle' && unit(random) < REST_CHANCE) stand(s, 'rest', random);
      else if (c.pin) stand(s, s.state === 'idle' ? 'rest' : 'idle', random);
      else pickWander(s, c, random);
      break;
    case 'wander':
      if (want) { beginSeek(s, want, c); break; }
      if (walkTo(s, d, STATES.wander.speed, c.aspect)) stand(s, unit(random) < REST_AFTER_WALK ? 'rest' : 'idle', random);
      break;
    case 'seek':
      if (!want) { stand(s, 'idle', random); break; }
      if (isoDist(want.x, want.y, s.tx, s.ty, c.aspect) > ARRIVE_R) { s.tx = want.x; s.ty = want.y; s.arrived = false; }
      if (!s.arrived) { if (c.reduced) { s.x = s.tx; s.y = s.ty; s.speed = 0; s.arrived = true; } else walkTo(s, d, STATES.seek.speed, c.aspect); }
      break;
    case 'follow':
    case 'fetch':
      if (walkTo(s, d, STATES[s.state].speed, c.aspect)) stand(s, 'idle', random);
      break;
    case 'greet':
      if (!s.arrived) { if (walkTo(s, d, STATES.greet.speed, c.aspect)) { s.hop = true; s.timer = HOP_S; } break; }
      if (!s.hop) { s.hop = true; s.timer = HOP_S; break; }
      s.timer -= d;
      if (s.timer <= 0) stand(s, 'idle', random);
      break;
    default:
      stand(s, 'idle', random);
  }
  return s;
}

function beginSeek(s, want, c) {
  s.state = 'seek';
  s.age = 0;
  s.hop = false;
  setTarget(s, want.x, want.y);
  if (c.reduced || c.pin) { s.x = s.tx; s.y = s.ty; s.speed = 0; s.arrived = true; }
}

// The player touched the floor at `p` (normalized): she turns toward it and trots there ('fetch': she runs, after the ball).
export function callTo(b, p, ctx, state = 'follow') {
  const c = readCtx(ctx);
  const s = sane(b);
  const t = point(p);
  if (!t || c.asleep) return s;
  if (Math.abs(t.x - s.x) > 0.01) s.facing = t.x > s.x ? 1 : -1;
  if (c.pin || c.reduced) return s;
  s.state = state;
  s.age = 0;
  s.hop = false;
  setTarget(s, t.x, t.y);
  return s;
}

export function placeAt(b, x, y) {
  const s = sane(b);
  s.x = clamp01(num(x, s.x));
  s.y = clamp01(num(y, s.y));
  s.tx = s.x;
  s.ty = s.y;
  s.state = 'idle';
  s.timer = HOLD_S[0];
  s.age = 0;
  s.arrived = true;
  s.hop = false;
  s.speed = 0;
  return s;
}

// A room just opened: she greets (trots to the middle, or to what she needs here, and hops once).
export function enterRoom(b, ctx) {
  const c = readCtx(ctx);
  const s = sane(b);
  if (c.asleep) {
    s.state = 'sleepSpot';
    s.x = c.home.x; s.y = c.home.y; s.tx = s.x; s.ty = s.y;
    s.arrived = true; s.speed = 0; s.hop = false; s.age = 0;
    return s;
  }
  if (c.pin) { s.x = c.home.x; s.y = c.home.y; s.tx = s.x; s.ty = s.y; }
  if (c.reduced) return placeAt(s, s.x, s.y);
  const dest = c.pin ? c.home : seekOf(c) ?? MIDDLE;
  s.state = 'greet';
  s.age = 0;
  s.hop = false;
  s.timer = 0;
  setTarget(s, dest.x, dest.y);
  s.speed = 0;
  return s;
}

export function poseHint(b) {
  const spec = STATES[b?.state] ?? STATES.idle;
  if (b?.arrived === false) return 'walk';
  if (b?.state === 'greet') return b.hop ? 'beg' : 'walk';
  return spec.arrivedPose ?? spec.pose;
}
export const isSettled = (b) => b?.state === 'sleepSpot' && b.arrived === true;
