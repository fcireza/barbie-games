// Kart Racer rules (pure, no DOM, no three.js). The world is the x/z plane; forward = (sin heading, cos heading).
// step() never mutates its input and all randomness comes from state.seed, so a race replays exactly.
import { racers } from './racers.js';
import { vehicles } from './vehicles.js';
import { TRACKS, trackById } from './tracks.js';
import { RACES, award, cupById, cupOf, newCup } from './cups.js';

export const LAPS = 3;
export const COUNTDOWN = 3;
export const MODES = ['race', 'cup', 'trial'];
export const timesOf = (mode) => (mode === 'trial' ? 'trial' : 'race'); // the list a mode keeps its best times in
// How the rivals drive. pace: share of their usual speed; wait: how much slower at most when the player is `span` units behind; chase: how
// much faster at most when the player is ahead; hold: seconds they keep an item before using it. guide: how hard the wheel of the player is
// turned back when the kart nears the edge of the road (0: never).
export const LEVELS = {
  easy: { pace: 0.8, wait: 0.45, chase: 0, span: 90, hold: 4, guide: 0.75 },
  normal: { pace: 0.86, wait: 0.36, chase: 0.03, span: 130, hold: 2, guide: 0.4 },
  hard: { pace: 1, wait: 0.04, chase: 0.04, span: 600, hold: 0.8, guide: 0 },
};
export const MAX_DT = 0.05;
const BOX_RESPAWN = 6;
const SPIN_TIME = 1.1;
// Item odds in percent for the leader and for the last kart; the places between get a blend. Each column adds up to 100.
const ODDS = {
  turbo: [24, 10],
  shell: [8, 24],
  banana: [40, 2],
  bubble: [28, 6],
  paint: [0, 10],
  triple: [0, 16],
  star: [0, 14],
  bolt: [0, 10],
  winged: [0, 8],
};
export const ITEMS = Object.keys(ODDS);
const TRIPLE_USES = 3;
const STAR_TIME = 6;
const BUBBLE_TIME = 12;
const SHRINK_TIME = 4;
const PAINT_TIME = 5;
const PAD_BOOST = 0.9;
const PAD_RADIUS = 3;
const WINGED_SPEED = 85;
const WINGED_DIVE = 45; // progress units from its target at which a winged shell leaves the road line and dives
const WINGED_BLAST = 6; // karts this close to the kart it hits spin too
const OFFROAD = 0.5;
const SHELL_RANGE = 120; // a rival fires a shell when a kart is this far ahead (progress units) or closer
const BANANA_RANGE = 40; // and drops a banana, or raises a bubble, when a kart is this close behind
const AVOID_RANGE = 14; // a rival looks this far ahead for an armed banana
const AVOID_SHIFT = 6; // lateral distance from the banana to aim for
const AVOID_LOOK = 8; // look-ahead distance while dodging
const TURBO_HEADING = 0.15; // heading error under which a rival is "on a straight"
// Share of its top speed a rival uses with each vehicle: effective top speeds end up within ~7% of each other.
const RIVAL_SKILL = { kart: 0.93, bike: 0.8, float: 1, buggy: 0.95, unicorn: 0.86, rocket: 0.76 };
const DRIFT_START = 0.6; // fraction of top speed needed to start a drift
const DRIFT_END = 0.4; // below this fraction the drift ends
const DRIFT_TURN = 1.35;
const HELP_LOOK = 22; // units ahead on the road that the help for a stray player aims at
const HELP_STEER = 0.6; // and how hard it turns, as a share of full steering
const GRID_START = 44; // distance along the lap of the front row
const GRID_ROW = 7.5; // distance between grid rows

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// A per-frame factor tuned at 60 fps, as a per-second rate: the same slowdown at 30, 60 or 120 frames a second.
export const damp = (factor, dt) => factor ** (dt * 60);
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

// ---- Item odds by place: the leader gets defence, the last kart the strong items ----
export function itemWeights(place, total) {
  const t = total > 1 ? clamp((place - 1) / (total - 1), 0, 1) : 0;
  return Object.fromEntries(ITEMS.map((item) => [item, ODDS[item][0] + (ODDS[item][1] - ODDS[item][0]) * t]));
}

// Rubber band: the speed of a rival by how far ahead of it the player is (negative: behind). Linear up to the span of the level.
export const rubberBand = (delta, level = 'hard') => {
  const { pace, wait, chase, span } = LEVELS[level];
  const t = clamp(delta / span, -1, 1);
  return pace * (1 + t * (t < 0 ? wait : chase));
};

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
// The rules start at 'hard', the race the tests measure; main.js opens the game at the level the player used last ('easy' at first).
export function createGame({ seed = 1, best = {}, level = 'hard' } = {}) {
  const bestOf = (mode) => Object.fromEntries(TRACKS.map((t) => [t.id, best[mode]?.[t.id] ?? null]));
  return { status: 'select', mode: 'race', level, cup: null, trackId: TRACKS[0].id, racerId: racers.list()[0].id, vehicleId: racers.list()[0].defaultVehicle, seed, best: { race: bestOf('race'), trial: bestOf('trial') }, race: null };
}

export function choose(state, { racerId = state.racerId, vehicleId = state.vehicleId, mode = state.mode, trackId = state.trackId, level = state.level } = {}) {
  racers.get(racerId);
  vehicles.get(vehicleId);
  if (!MODES.includes(mode)) throw new Error(`unknown mode "${mode}"`);
  if (!Object.hasOwn(LEVELS, level)) throw new Error(`unknown level "${level}"`);
  trackById(trackId);
  return { ...state, racerId, vehicleId, mode, trackId, level, status: 'select', race: null, cup: null };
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
    boost: 0, drift: 0, driftCharge: 0, spin: 0, invuln: 0, item: null, uses: 0, itemHold: 0, offTrack: false,
    star: 0, bubble: 0, shrink: 0, paint: 0, // seconds left of each effect
    finished: false, finishTime: null, skill: 1, lane: 0, ...extra,
  };
}

// Who races against the player: two of the other pets, drawn from the seed without moving it, and the guest.
function drawRivals(state) {
  const pets = racers.list().filter((r) => r.id !== state.racerId);
  const draw = { seed: state.seed ^ 0x9e3779b9 };
  while (pets.length > 2) pets.splice(Math.floor(random(draw) * pets.length), 1);
  return [...pets, ...racers.guests()].map((r) => r.id);
}

export function startRace(from) {
  const state = { ...from };
  if (state.mode === 'cup') { // the first race of a cup, or the next one
    state.cup ??= newCup(cupOf(state.trackId).id);
    state.trackId = cupById(state.cup.id).tracks[state.cup.race];
  } else state.cup = null;
  const trial = state.mode === 'trial';
  const track = trackById(state.trackId).track;
  const karts = [makeKart(track, 'player', state.racerId, state.vehicleId, trial ? 0 : 2, { player: true })];
  if (!trial) {
    const known = from.race?.karts && from.cup ? from.race.karts.slice(1) : null; // in a cup the rivals stay, each with its car
    const others = known?.map((k) => k.racerId) ?? drawRivals(state);
    const garage = vehicles.list().map((v) => v.id); // each rival drives a different vehicle
    [0, 1, 3].forEach((slot, i) => {
      const [drawn] = garage.splice(Math.floor(random(state) * garage.length), 1);
      const vehicleId = known?.[i].vehicle.type ?? drawn;
      karts.push(makeKart(track, `rival${i + 1}`, others[i], vehicleId, slot, { skill: RIVAL_SKILL[vehicleId], lane: (i - 1) * 3 }));
    });
  }
  const boxes = [];
  if (!trial) for (const frac of [0.12, 0.35, 0.58, 0.8]) for (const lat of [-5, 0, 5]) {
    const p = track.points[indexAt(track, track.length * frac)];
    boxes.push({ x: p.x + p.nx * lat, z: p.z + p.nz * lat, timer: 0 });
  }
  return { ...state, status: 'racing', race: { trackId: state.trackId, karts, boxes, shells: [], obstacles: [], countdown: COUNTDOWN, time: 0, finishCount: 0, result: null } };
}

// What the main button of the results does: race again, or in a cup the next race, then its final table, then choose again.
export function goOn(state) {
  if (state.status !== 'finished') return state;
  if (!state.cup) return startRace(state);
  if (state.cup.done) return choose(state, { trackId: cupById(state.cup.id).tracks[0] });
  if (state.cup.race === RACES - 1) return { ...state, cup: { ...state.cup, done: true } };
  return startRace({ ...state, cup: { ...state.cup, race: state.cup.race + 1 } });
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
  const banana = kart.star <= 0 && state.race.obstacles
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
  const ready = kart.itemHold >= LEVELS[state.level ?? 'hard'].hold;
  const onStraight = () => kart.boost <= 0 && Math.abs(diff) < TURBO_HEADING;
  const FIRE = {
    shell: () => ahead(SHELL_RANGE),
    banana: () => behind(BANANA_RANGE),
    bubble: () => behind(BANANA_RANGE),
    turbo: onStraight,
    triple: onStraight,
    star: () => true,
    bolt: () => ahead(Infinity),
    paint: () => ahead(Infinity),
    winged: () => ahead(Infinity),
  };
  const fire = FIRE[kart.item]?.() ?? false;
  const sway = kart.paint > 0 ? Math.sin(state.race.time * 5 + kart.lane) * 0.35 : 0; // paint in the eyes
  return {
    steer: clamp(-diff * 2.2 + sway, -1, 1),
    throttle: Math.abs(diff) > 1 && kart.speed > 14 ? 0.3 : 1,
    item: ready && fire,
  };
}

// A hand for a player on the grass who is not steering: turns the kart gently towards the road ahead (steer, + = right).
// It is 0 as soon as they steer, brake, drift or let go of the throttle, and on the road, so it never fights a driver.
export function roadHelp(state, k, c) {
  if (!k.offTrack || k.spin > 0 || k.drift || c.steer || c.brake || c.drift || !(c.throttle > 0)) return 0;
  const track = activeTrack(state);
  const n = track.points.length;
  const p = track.points[(k.index + Math.round(HELP_LOOK / (track.length / n))) % n];
  return clamp(-wrap(Math.atan2(p.x - k.x, p.z - k.z) - k.heading) * 2, -HELP_STEER, HELP_STEER);
}

// The wheel as the player holds it, turned back towards the road near its edge when the level guides. A drift is left alone.
export function guided(state, k, steer) {
  const { guide } = LEVELS[state.level ?? 'hard'];
  if (!guide || k.drift || k.spin > 0) return steer;
  const track = activeTrack(state);
  const side = Math.abs(project(k.x, k.z, track).lateral) / (track.width / 2);
  if (side < 0.5) return steer;
  const p = track.points[(k.index + Math.round(HELP_LOOK / (track.length / track.points.length))) % track.points.length];
  const back = clamp(-wrap(Math.atan2(p.x - k.x, p.z - k.z) - k.heading) * 2, -1, 1);
  const t = guide * Math.min(1, (side - 0.5) * 2);
  return clamp(steer * (1 - t) + back * t, -1, 1);
}

// Something hits a kart. True when the thing is used up: a star or a bubble takes the hit, otherwise the kart spins.
function spinOut(k) {
  if (k.star > 0) return true;
  if (k.invuln > 0 || k.finished) return false;
  if (k.bubble > 0) {
    k.bubble = 0;
    k.invuln = 0.8;
    return true;
  }
  k.spin = SPIN_TIME;
  k.invuln = SPIN_TIME + 1.2;
  k.boost = 0;
  k.drift = 0;
  k.driftCharge = 0;
  return true;
}

// Drift: hold drift while steering fast to bank charge; releasing it pays out a mini-turbo.
function updateDrift(k, c, dt, charge = 1) {
  const top = k.vehicle.stats.topSpeed;
  const ok = k.spin <= 0 && !k.offTrack && !k.finished;
  if (k.drift !== 0 && (!c.drift || !ok || k.speed < top * DRIFT_END)) {
    if (ok) k.boost = Math.max(k.boost, k.driftCharge >= 2 ? 1.4 : k.driftCharge >= 1 ? 0.8 : 0);
    k.drift = 0;
    k.driftCharge = 0;
  } else if (k.drift === 0 && c.drift && ok && c.steer && k.speed >= top * DRIFT_START) {
    k.drift = Math.sign(c.steer);
  }
  if (k.drift !== 0) k.driftCharge += dt * charge;
}

function driveKart(k, c, dt, TRACK, skill = k.skill) {
  const N = TRACK.points.length;
  const v = k.vehicle.stats;
  k.spin = Math.max(0, k.spin - dt);
  k.boost = Math.max(0, k.boost - dt);
  k.invuln = Math.max(0, k.invuln - dt);
  k.itemHold = k.item ? k.itemHold + dt : 0;
  k.offTrack = Math.abs(project(k.x, k.z, TRACK).lateral) > TRACK.width / 2;
  for (const effect of ['star', 'bubble', 'shrink', 'paint']) k[effect] = Math.max(0, k[effect] - dt);
  if (TRACK.pads.some((p) => Math.hypot(k.x - p.x, k.z - p.z) < PAD_RADIUS) && k.spin <= 0) k.boost = Math.max(k.boost, PAD_BOOST);
  updateDrift(k, c, dt, TRACK.charge);
  const cap = v.topSpeed * skill * (k.boost > 0 ? 1.5 : k.star > 0 ? 1.3 : 1) * (k.offTrack && k.star <= 0 ? v.offroad ?? OFFROAD : 1) * (k.shrink > 0 ? 0.7 : 1);
  if (k.spin > 0) {
    k.speed *= damp(0.95, dt);
    k.heading += 9 * dt;
  } else {
    const throttle = clamp(c.throttle ?? 0, 0, 1);
    if (throttle > 0) k.speed += v.accel * throttle * (k.boost > 0 ? 2 : 1) * dt;
    else k.speed = Math.max(0, k.speed - 10 * dt);
    if (c.brake) k.speed -= v.accel * 2 * dt;
    k.speed = Math.max(-8, k.speed);
    const steer = k.drift ? k.drift * (0.6 + 0.4 * clamp(clamp(c.steer ?? 0, -1, 1) * k.drift, 0, 1)) * DRIFT_TURN : clamp(c.steer ?? 0, -1, 1);
    k.heading -= steer * (1.1 + v.grip * 0.14) * TRACK.grip * clamp(k.speed / 10, -1, 1) * dt; // steer +1 = right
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
    k.speed *= damp(0.92, dt);
  }
  // Lap counting: crossing the start line forward adds one, crossing it back takes it away, below zero too: a lap
  // backed out of the start is owed, not won on the way back.
  if (k.index > N * 0.75 && pr.index < N * 0.25) k.lap += 1;
  else if (k.index < N * 0.25 && pr.index > N * 0.75) k.lap -= 1;
  k.index = pr.index;
  k.s = pr.s;
  k.progress = k.lap * TRACK.length + pr.s;
}

// Paint and the winged shell need a kart ahead; the leader keeps them until there is one.
export const canUse = (race, k) => Boolean(k.item) && (!['paint', 'winged'].includes(k.item) || race.karts.some((o) => o !== k && !o.finished && o.progress > k.progress));

function useItem(s, k) {
  const item = k.item;
  k.uses -= 1;
  k.itemHold = 0;
  if (k.uses <= 0) k.item = null;
  const rivals = s.race.karts.filter((o) => o !== k && !o.finished);
  if (item === 'turbo' || item === 'triple') k.boost = 1.6;
  else if (item === 'star') { k.star = STAR_TIME; k.spin = 0; k.shrink = 0; }
  else if (item === 'bubble') k.bubble = BUBBLE_TIME;
  else if (item === 'paint') { for (const o of rivals) if (o.progress > k.progress && o.star <= 0) o.paint = PAINT_TIME; }
  else if (item === 'bolt') {
    for (const o of rivals) {
      if (o.star > 0) continue;
      if (o.bubble > 0) { o.bubble = 0; continue; }
      o.shrink = SHRINK_TIME;
      o.boost = 0;
    }
  } else if (item === 'winged') {
    const leader = rivals.reduce((a, b) => (b.progress > a.progress ? b : a));
    s.race.shells.push({ kind: 'winged', x: k.x, z: k.z, heading: k.heading, owner: k.id, target: leader.id, ttl: 20, grace: 0.5 });
  }
  else if (item === 'banana') s.race.obstacles.push({ x: k.x - Math.sin(k.heading) * 3.5, z: k.z - Math.cos(k.heading) * 3.5, owner: k.id, armed: 0.5 });
  else if (item === 'shell') {
    const ahead = s.race.karts.filter((o) => o !== k && o.progress > k.progress).sort((a, b) => a.progress - b.progress)[0];
    s.race.shells.push({ kind: 'shell', x: k.x, z: k.z, heading: k.heading, owner: k.id, target: ahead?.id ?? null, ttl: 6, grace: 0.5 });
  }
}

// A winged shell flies along the road over everybody, dives at its target and spins whoever is next to it.
// Returns false once it is used up.
function flyWinged(s, sh, dt, track) {
  const { karts } = s.race;
  const target = karts.find((k) => k.id === sh.target);
  if (!target || target.finished) return false;
  const here = project(sh.x, sh.z, track);
  const gap = (((target.s - here.s) % track.length) + track.length) % track.length;
  const aim = gap < WINGED_DIVE || track.length - gap < WINGED_DIVE ? target : track.points[(here.index + Math.ceil(12 / (track.length / track.points.length))) % track.points.length];
  sh.heading = Math.atan2(aim.x - sh.x, aim.z - sh.z);
  const left = Math.hypot(aim.x - sh.x, aim.z - sh.z);
  const go = Math.min(left, WINGED_SPEED * dt);
  sh.x += Math.sin(sh.heading) * go;
  sh.z += Math.cos(sh.heading) * go;
  if (Math.hypot(target.x - sh.x, target.z - sh.z) >= 2.4) return true;
  for (const k of karts) if (k === target || (k.id !== sh.owner && Math.hypot(k.x - target.x, k.z - target.z) < WINGED_BLAST)) spinOut(k);
  return false;
}

function updateWorld(s, dt, track) {
  const { karts, boxes, shells, obstacles } = s.race;
  for (const box of boxes) {
    box.timer = Math.max(0, box.timer - dt);
    if (box.timer > 0) continue;
    const taker = karts.length > 1 && karts.find((k) => !k.item && !k.finished && Math.hypot(k.x - box.x, k.z - box.z) < 3);
    if (taker) { taker.item = pickItem(s, taker.place); taker.uses = taker.item === 'triple' ? TRIPLE_USES : 1; box.timer = BOX_RESPAWN; }
  }
  for (const o of obstacles) o.armed = Math.max(0, o.armed - dt);
  s.race.obstacles = obstacles.filter((o) => {
    const hit = o.armed <= 0 && karts.find((k) => Math.hypot(k.x - o.x, k.z - o.z) < 2.2 && spinOut(k));
    return !hit;
  });
  for (const sh of shells) {
    sh.ttl -= dt;
    sh.grace = Math.max(0, sh.grace - dt);
    if (sh.kind === 'winged') { if (!flyWinged(s, sh, dt, track)) sh.ttl = 0; continue; }
    const target = karts.find((k) => k.id === sh.target);
    if (target) sh.heading += clamp(wrap(Math.atan2(target.x - sh.x, target.z - sh.z) - sh.heading), -6 * dt, 6 * dt);
    sh.x += Math.sin(sh.heading) * 70 * dt;
    sh.z += Math.cos(sh.heading) * 70 * dt;
  }
  s.race.shells = shells.filter((sh) => sh.ttl > 0 && (sh.kind === 'winged' || !karts.some((k) => (k.id !== sh.owner || sh.grace <= 0) && Math.hypot(k.x - sh.x, k.z - sh.z) < 2.4 && (spinOut(k) || k.invuln > 0))));
  for (let i = 0; i < karts.length; i += 1) for (let j = i + 1; j < karts.length; j += 1) { // bumps: the lighter kart is pushed more
    const a = karts[i];
    const b = karts[j];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d >= 2.4 || d === 0) continue;
    if (a.star > 0 && b.star <= 0) spinOut(b);
    if (b.star > 0 && a.star <= 0) spinOut(a);
    const nx = (b.x - a.x) / d;
    const nz = (b.z - a.z) / d;
    const wa = a.vehicle.stats.weight;
    const wb = b.vehicle.stats.weight;
    const push = 2.4 - d;
    a.x -= nx * push * (wb / (wa + wb));
    a.z -= nz * push * (wb / (wa + wb));
    b.x += nx * push * (wa / (wa + wb));
    b.z += nz * push * (wa / (wa + wb));
    a.speed *= damp(0.97, dt);
    b.speed *= damp(0.97, dt);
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
    if (k.finished) { k.speed *= damp(1 - 2 / 60, dt); k.x += Math.sin(k.heading) * k.speed * dt; k.z += Math.cos(k.heading) * k.speed * dt; continue; }
    const c = k.player ? { ...input, steer: input.steer ? guided(s, k, input.steer) : roadHelp(s, k, input) } : aiInput(s, k);
    driveKart(k, c, dt, track, k.player ? k.skill : k.skill * rubberBand(r.karts[0].progress - k.progress, s.level));
    if (c.item && k.spin <= 0 && canUse(r, k)) useItem(s, k);
  }
  updateWorld(s, dt, track);
  for (const k of r.karts) {
    if (!k.finished && k.lap >= LAPS) { k.finished = true; k.finishTime = r.time; k.drift = 0; k.driftCharge = 0; r.finishCount += 1; k.place = r.finishCount; }
  }
  const order = [...r.karts].sort((a, b) => (b.finished - a.finished) || (a.finished ? a.place - b.place : b.progress - a.progress));
  order.forEach((k, i) => { k.place = i + 1; });
  const me = r.karts[0];
  if (me.finished) {
    s.status = 'finished';
    r.result = { place: me.place, time: me.finishTime };
    if (s.cup) s.cup = award(s.cup, r.karts);
    const times = s.best[timesOf(s.mode)];
    times[r.trackId] = times[r.trackId] === null ? me.finishTime : Math.min(times[r.trackId], me.finishTime);
  }
  return s;
}

// What the player just felt between two steps of the same race. `used` is the item the player spent, or null.
const CALM = { miniTurbo: false, pickup: false, hit: false, boost: false, lap: false, used: null, blocked: false, shrunk: false, painted: false };
export function feedbackEvents(before, after) {
  const a = before.race?.karts[0];
  const b = after.race?.karts[0];
  if (!a || !b || before.status === 'select') return { ...CALM };
  return {
    miniTurbo: a.driftCharge >= 1 && b.driftCharge === 0 && b.boost > a.boost,
    pickup: !a.item && Boolean(b.item),
    hit: a.spin <= 0 && b.spin > 0,
    boost: a.boost <= 0 && b.boost > 0,
    lap: b.lap > Math.max(0, a.lap),
    used: a.item && b.uses < a.uses ? a.item : null,
    blocked: a.bubble > 0.1 && b.bubble === 0,
    shrunk: a.shrink <= 0 && b.shrink > 0,
    painted: a.paint <= 0 && b.paint > 0,
  };
}

export const driftLevel = (kart) => (kart.driftCharge >= 2 ? 2 : kart.driftCharge >= 1 ? 1 : 0);

export const formatTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
