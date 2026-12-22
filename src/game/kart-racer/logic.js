// Kart Racer rules (pure, no DOM, no three.js). The world is the x/z plane; forward = (sin heading, cos heading).
// step() never mutates its input and all randomness comes from state.seed, so a race replays exactly.
import { racers } from './racers.js';
import { vehicles } from './vehicles.js';
import { TRACKS, trackById } from './tracks.js';

export const LAPS = 3;
export const COUNTDOWN = 3;
export const MODES = ['race', 'trial'];
export const MAX_DT = 0.05;
const BOX_RESPAWN = 6;
const SPIN_TIME = 1.1;
const ITEMS = ['turbo', 'shell', 'banana'];
const HOLD_BEFORE_USE = 0.8; // seconds a rival keeps an item before it may use it
const SHELL_RANGE = 120; // a rival fires a shell when a kart is this far ahead (progress units) or closer
const BANANA_RANGE = 40; // and drops a banana when a kart is this close behind
const AVOID_RANGE = 14; // a rival looks this far ahead for an armed banana
const AVOID_SHIFT = 6; // lateral distance from the banana to aim for
const AVOID_LOOK = 8; // look-ahead distance while dodging
const TURBO_HEADING = 0.15; // heading error under which a rival is "on a straight"
const RUBBER_SPAN = 600;
const RUBBER_MAX = 0.04;
const RIVAL_VEHICLES = ['kart', 'bike', 'float'];
const RIVAL_SKILL = [0.93, 0.8, 1]; // kart, bike, float: effective top speeds end up within ~7% of each other
const DRIFT_START = 0.6; // fraction of top speed needed to start a drift
const DRIFT_END = 0.4; // below this fraction the drift ends
const DRIFT_TURN = 1.35;
const GRID_START = 44; // distance along the lap of the front row
const GRID_ROW = 7.5; // distance between grid rows

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- Tracks live in tracks.js; every rule takes the active track ----
export const TRACK = trackById('meadow').track;

// Nearest centre-line sample, its signed lateral offset and the distance along the lap.
export function project(x, z, track = TRACK) {
  const pts = track.points;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = pts[best];
  return { index: best, s: p.s, lateral: (x - p.x) * p.nx + (z - p.z) * p.nz };
}

// First sample at or past a distance along the lap.
const indexAt = (track, s) => Math.max(0, track.points.findIndex((p) => p.s >= s));
const activeTrack = (state) => trackById(state.race?.trackId ?? state.trackId).track;

// ---- Randomness (state.seed advances; the same seed replays the same race) ----
function random(state) {
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---- Item odds by place: the leader gets banana/turbo, the last kart shell/turbo, in between a blend ----
export function itemWeights(place, total) {
  const t = total > 1 ? clamp((place - 1) / (total - 1), 0, 1) : 0;
  const shell = 10 + 40 * t;
  const banana = 50 - 40 * t;
  return { turbo: 100 - shell - banana, shell, banana };
}

// Mild rubber band: a rival far behind the player gains up to 4% speed, far ahead loses up to 4%.
export const rubberBand = (delta) => 1 + clamp(delta / RUBBER_SPAN, -1, 1) * RUBBER_MAX; // linear up to RUBBER_SPAN units, then capped

function pickItem(s, place) {
  const w = itemWeights(place, s.race.karts.length);
  let roll = random(s) * 100;
  for (const item of ITEMS) {
    roll -= w[item];
    if (roll < 0) return item;
  }
  return ITEMS.at(-1);
}

// ---- Game state machine: select -> racing <-> paused -> finished ----
export function createGame({ seed = 1, best = {} } = {}) {
  const bestOf = (mode) => Object.fromEntries(TRACKS.map((t) => [t.id, best[mode]?.[t.id] ?? null]));
  return { status: 'select', mode: 'race', trackId: TRACKS[0].id, racerId: racers.list()[0].id, vehicleId: racers.list()[0].defaultVehicle, seed, best: { race: bestOf('race'), trial: bestOf('trial') }, race: null };
}

export function choose(state, { racerId = state.racerId, vehicleId = state.vehicleId, mode = state.mode, trackId = state.trackId } = {}) {
  racers.get(racerId);
  vehicles.get(vehicleId);
  if (!MODES.includes(mode)) throw new Error(`unknown mode "${mode}"`);
  trackById(trackId);
  return { ...state, racerId, vehicleId, mode, trackId, status: 'select', race: null };
}

function makeKart(track, id, racerId, vehicleId, slot, extra = {}) {
  const racer = racers.create(racerId, vehicleId);
  const row = Math.floor(slot / 2);
  const lat = slot % 2 === 0 ? -3.5 : 3.5;
  const index = indexAt(track, GRID_START - GRID_ROW * row); // just past the start line, so the first crossing ends lap 1 (no free lap)
  const p = track.points[index];
  return {
    id, racerId, characterId: racer.characterId, name: racer.name, palette: racer.palette, vehicle: racer.vehicle,
    x: p.x + p.nx * lat, z: p.z + p.nz * lat, heading: Math.atan2(p.tx, p.tz),
    speed: 0, lap: 0, index, s: p.s, progress: p.s, place: 1,
    boost: 0, drift: 0, driftCharge: 0, spin: 0, invuln: 0, item: null, itemHold: 0, offTrack: false,
    finished: false, finishTime: null, skill: 1, lane: 0, ...extra,
  };
}

export function startRace(state) {
  const trial = state.mode === 'trial';
  const track = trackById(state.trackId).track;
  const karts = [makeKart(track, 'player', state.racerId, state.vehicleId, trial ? 0 : 2, { player: true })];
  if (!trial) {
    const others = racers.list().filter((r) => r.id !== state.racerId); // the two pets the player did not pick: a, b, a over kart, bike, float
    [0, 1, 3].forEach((slot, i) => karts.push(makeKart(track, `rival${i + 1}`, others[i % others.length].id, RIVAL_VEHICLES[i], slot, { skill: RIVAL_SKILL[i], lane: (i - 1) * 3 })));
  }
  const boxes = [];
  if (!trial) for (const frac of [0.12, 0.35, 0.58, 0.8]) for (const lat of [-5, 0, 5]) {
    const p = track.points[indexAt(track, track.length * frac)];
    boxes.push({ x: p.x + p.nx * lat, z: p.z + p.nz * lat, timer: 0 });
  }
  return { ...state, status: 'racing', race: { trackId: state.trackId, karts, boxes, shells: [], obstacles: [], countdown: COUNTDOWN, time: 0, finishCount: 0, result: null } };
}

export const isPaused = (state) => state.status === 'paused';
export function setPaused(state, paused) {
  const live = state.status === 'racing' || state.status === 'paused';
  return live && isPaused(state) !== paused ? step(state, { pause: true }, 0) : state;
}

// ---- Rivals: follow the centre line a few samples ahead, use items after holding them a moment ----
export function aiInput(state, kart) {
  const track = activeTrack(state);
  const n = track.points.length;
  const look = Math.max(1, Math.round((15 + 3 * Math.floor(Math.max(0, kart.speed) / 7)) / (track.length / n))); // 15 units plus 3 per 7 of speed
  // Steer around an armed banana just ahead inside the path, towards the side of the road with more room.
  const fx = Math.sin(kart.heading);
  const fz = Math.cos(kart.heading);
  const limit = track.width / 2 - 2;
  let lane = kart.lane;
  const banana = state.race.obstacles
    .filter((o) => o.armed <= 0 && (o.x - kart.x) * fx + (o.z - kart.z) * fz > 0 && (o.x - kart.x) * fx + (o.z - kart.z) * fz <= AVOID_RANGE && Math.abs((o.x - kart.x) * fz - (o.z - kart.z) * fx) < 4)
    .sort((a, b) => Math.hypot(a.x - kart.x, a.z - kart.z) - Math.hypot(b.x - kart.x, b.z - kart.z))[0];
  if (banana) {
    const lat = project(banana.x, banana.z, track).lateral;
    lane = clamp(lat + (lat >= 0 ? -AVOID_SHIFT : AVOID_SHIFT), -limit, limit);
  }
  const t = track.points[(kart.index + (banana ? Math.max(1, Math.round(AVOID_LOOK / (track.length / n))) : look)) % n]; // aim closer while dodging, to turn in time
  const tx = t.x + t.nx * lane;
  const tz = t.z + t.nz * lane;
  const diff = wrap(Math.atan2(tx - kart.x, tz - kart.z) - kart.heading);
  const others = state.race.karts.filter((o) => o !== kart);
  const ahead = (max) => others.some((o) => o.progress > kart.progress && o.progress - kart.progress <= max);
  const behind = (max) => others.some((o) => o.progress < kart.progress && kart.progress - o.progress <= max);
  const ready = kart.itemHold >= HOLD_BEFORE_USE;
  const fire = kart.item === 'shell' ? ahead(SHELL_RANGE)
    : kart.item === 'banana' ? behind(BANANA_RANGE)
      : kart.item === 'turbo' ? kart.boost <= 0 && Math.abs(diff) < TURBO_HEADING : false;
  return {
    steer: clamp(-diff * 2.2, -1, 1),
    throttle: Math.abs(diff) > 1 && kart.speed > 14 ? 0.3 : 1,
    item: ready && fire,
  };
}

function spinOut(k) {
  if (k.invuln > 0 || k.finished) return false;
  k.spin = SPIN_TIME;
  k.invuln = SPIN_TIME + 1.2;
  k.boost = 0;
  k.drift = 0;
  k.driftCharge = 0;
  return true;
}

// Drift: hold drift while steering fast to bank charge; releasing it pays out a mini-turbo.
function updateDrift(k, c, dt) {
  const top = k.vehicle.stats.topSpeed;
  const ok = k.spin <= 0 && !k.offTrack && !k.finished;
  if (k.drift !== 0 && (!c.drift || !ok || k.speed < top * DRIFT_END)) {
    if (ok) k.boost = Math.max(k.boost, k.driftCharge >= 2 ? 1.4 : k.driftCharge >= 1 ? 0.8 : 0);
    k.drift = 0;
    k.driftCharge = 0;
  } else if (k.drift === 0 && c.drift && ok && c.steer && k.speed >= top * DRIFT_START) {
    k.drift = Math.sign(c.steer);
  }
  if (k.drift !== 0) k.driftCharge += dt;
}

function driveKart(k, c, dt, TRACK, skill = k.skill) {
  const N = TRACK.points.length;
  const v = k.vehicle.stats;
  k.spin = Math.max(0, k.spin - dt);
  k.boost = Math.max(0, k.boost - dt);
  k.invuln = Math.max(0, k.invuln - dt);
  k.itemHold = k.item ? k.itemHold + dt : 0;
  k.offTrack = Math.abs(project(k.x, k.z, TRACK).lateral) > TRACK.width / 2;
  updateDrift(k, c, dt);
  const cap = v.topSpeed * skill * (k.boost > 0 ? 1.5 : 1) * (k.offTrack ? 0.5 : 1);
  if (k.spin > 0) {
    k.speed *= Math.max(0, 1 - 3 * dt);
    k.heading += 9 * dt;
  } else {
    const throttle = clamp(c.throttle ?? 0, 0, 1);
    if (throttle > 0) k.speed += v.accel * throttle * (k.boost > 0 ? 2 : 1) * dt;
    else k.speed = Math.max(0, k.speed - 10 * dt);
    if (c.brake) k.speed -= v.accel * 2 * dt;
    k.speed = Math.max(-8, k.speed);
    const steer = k.drift ? k.drift * (0.6 + 0.4 * clamp(clamp(c.steer ?? 0, -1, 1) * k.drift, 0, 1)) * DRIFT_TURN : clamp(c.steer ?? 0, -1, 1);
    k.heading -= steer * (1.1 + v.grip * 0.14) * clamp(k.speed / 10, -1, 1) * dt; // steer +1 = right
  }
  if (k.speed > cap) k.speed = Math.max(cap, k.speed - 50 * dt);
  k.x += Math.sin(k.heading) * k.speed * dt;
  k.z += Math.cos(k.heading) * k.speed * dt;
  const pr = project(k.x, k.z, TRACK);
  const limit = TRACK.width / 2 + 6;
  if (Math.abs(pr.lateral) > limit) { // a soft wall: back onto the verge, a little speed lost
    const p = TRACK.points[pr.index];
    const shift = pr.lateral - Math.sign(pr.lateral) * limit;
    k.x -= p.nx * shift;
    k.z -= p.nz * shift;
    k.speed *= 0.92;
  }
  // Lap counting: crossing the start line forward adds one, crossing it back takes it away.
  if (k.index > N * 0.75 && pr.index < N * 0.25) k.lap += 1;
  else if (k.index < N * 0.25 && pr.index > N * 0.75) k.lap = Math.max(0, k.lap - 1);
  k.index = pr.index;
  k.s = pr.s;
  k.progress = k.lap * TRACK.length + pr.s;
}

function useItem(s, k) {
  const item = k.item;
  k.item = null;
  if (item === 'turbo') k.boost = 1.6;
  else if (item === 'banana') s.race.obstacles.push({ x: k.x - Math.sin(k.heading) * 3.5, z: k.z - Math.cos(k.heading) * 3.5, owner: k.id, armed: 0.5 });
  else if (item === 'shell') {
    const ahead = s.race.karts.filter((o) => o !== k && o.progress > k.progress).sort((a, b) => a.progress - b.progress)[0];
    s.race.shells.push({ x: k.x, z: k.z, heading: k.heading, owner: k.id, target: ahead?.id ?? null, ttl: 6, grace: 0.5 });
  }
}

function updateWorld(s, dt) {
  const { karts, boxes, shells, obstacles } = s.race;
  for (const box of boxes) {
    box.timer = Math.max(0, box.timer - dt);
    if (box.timer > 0) continue;
    const taker = karts.length > 1 && karts.find((k) => !k.item && !k.finished && Math.hypot(k.x - box.x, k.z - box.z) < 3);
    if (taker) { taker.item = pickItem(s, taker.place); box.timer = BOX_RESPAWN; }
  }
  for (const o of obstacles) o.armed = Math.max(0, o.armed - dt);
  s.race.obstacles = obstacles.filter((o) => {
    const hit = o.armed <= 0 && karts.find((k) => Math.hypot(k.x - o.x, k.z - o.z) < 2.2 && spinOut(k));
    return !hit;
  });
  for (const sh of shells) {
    sh.ttl -= dt;
    sh.grace = Math.max(0, sh.grace - dt);
    const target = karts.find((k) => k.id === sh.target);
    if (target) sh.heading += clamp(wrap(Math.atan2(target.x - sh.x, target.z - sh.z) - sh.heading), -6 * dt, 6 * dt);
    sh.x += Math.sin(sh.heading) * 70 * dt;
    sh.z += Math.cos(sh.heading) * 70 * dt;
  }
  s.race.shells = shells.filter((sh) => sh.ttl > 0 && !karts.some((k) => (k.id !== sh.owner || sh.grace <= 0) && Math.hypot(k.x - sh.x, k.z - sh.z) < 2.4 && (spinOut(k) || k.invuln > 0)));
  for (let i = 0; i < karts.length; i += 1) for (let j = i + 1; j < karts.length; j += 1) { // bumps: the lighter kart is pushed more
    const a = karts[i];
    const b = karts[j];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d >= 2.4 || d === 0) continue;
    const nx = (b.x - a.x) / d;
    const nz = (b.z - a.z) / d;
    const wa = a.vehicle.stats.weight;
    const wb = b.vehicle.stats.weight;
    const push = 2.4 - d;
    a.x -= nx * push * (wb / (wa + wb));
    a.z -= nz * push * (wb / (wa + wb));
    b.x += nx * push * (wa / (wa + wb));
    b.z += nz * push * (wa / (wa + wb));
    a.speed *= 0.97;
    b.speed *= 0.97;
  }
}

export function step(state, input = {}, dt = 0) {
  if (input.pause && (state.status === 'racing' || state.status === 'paused')) return { ...state, status: state.status === 'racing' ? 'paused' : 'racing' };
  if (state.status !== 'racing') return state;
  const s = structuredClone(state);
  const r = s.race;
  const track = trackById(r.trackId).track;
  dt = clamp(dt, 0, MAX_DT);
  if (r.countdown > 0) {
    r.countdown = Math.max(0, r.countdown - dt);
    return s;
  }
  r.time += dt;
  for (const k of r.karts) {
    if (k.finished) { k.speed *= Math.max(0, 1 - 2 * dt); k.x += Math.sin(k.heading) * k.speed * dt; k.z += Math.cos(k.heading) * k.speed * dt; continue; }
    const c = k.player ? input : aiInput(s, k);
    driveKart(k, c, dt, track, k.player ? k.skill : k.skill * rubberBand(r.karts[0].progress - k.progress));
    if (c.item && k.item && k.spin <= 0) useItem(s, k);
  }
  updateWorld(s, dt);
  for (const k of r.karts) {
    if (!k.finished && k.lap >= LAPS) { k.finished = true; k.finishTime = r.time; k.drift = 0; k.driftCharge = 0; r.finishCount += 1; k.place = r.finishCount; }
  }
  const order = [...r.karts].sort((a, b) => (b.finished - a.finished) || (a.finished ? a.place - b.place : b.progress - a.progress));
  order.forEach((k, i) => { k.place = i + 1; });
  const me = r.karts[0];
  if (me.finished) {
    s.status = 'finished';
    r.result = { place: me.place, time: me.finishTime };
    const times = s.best[s.mode];
    if (s.mode === 'trial' || me.place === 1) times[r.trackId] = times[r.trackId] === null ? me.finishTime : Math.min(times[r.trackId], me.finishTime);
  }
  return s;
}

// What the player just felt between two steps of the same race.
export function feedbackEvents(before, after) {
  const a = before.race?.karts[0];
  const b = after.race?.karts[0];
  if (!a || !b || before.status === 'select') return { pickup: false, hit: false, boost: false, lap: false, miniTurbo: false };
  return { miniTurbo: a.driftCharge >= 1 && b.driftCharge === 0 && b.boost > a.boost, pickup: !a.item && Boolean(b.item), hit: a.spin <= 0 && b.spin > 0, boost: a.boost <= 0 && b.boost > 0, lap: b.lap > a.lap };
}

export const driftLevel = (kart) => (kart.driftCharge >= 2 ? 2 : kart.driftCharge >= 1 ? 1 : 0);

export const formatTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
