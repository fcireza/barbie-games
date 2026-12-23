// Paw Valley rules: tile map, collision, creatures, quest items and the quest state machine. Pure: no DOM.
// '.' grass, 'p' path, 'b' bridge (walkable); '#' wall, 'T' tree, '~' water (block movement).
export const TILE = 30;
export const COLS = 32;
export const ROWS = 18;
export const DOG_RADIUS = 9;
export const DOG_SPEED = 150;
export const TALK_RANGE = 52;
export const PICKUP_RANGE = 24;

export const MAP = [
  'TTTTTTTTTTTTTTT~~TTTTTTTTTTTTTTT',
  'TTTTTTTTTTTTTTT~~TTTTTTTTTTTTTTT',
  'T.....T.......T~~......T......TT',
  'T..#####.......~~............T.T',
  'T..#####.......~~....T.........T',
  'T.....p........~~.....T.......TT',
  'T....pp...T....~~..........T..TT',
  'T.......T......~~...T..........T',
  'T.....T........~~.........T...TT',
  'T.......T......bb..............T',
  'T..............bb..........T...T',
  'T.....T....T...~~....T.........T',
  'T..............~~.......T....T.T',
  'T...T.......T..~~..T...........T',
  'T.......T......~~..........T...T',
  'T..T.......T...~~...T..........T',
  'T.............T~~............T.T',
  'TTTTTTTTTTTTTTT~~TTTTTTTTTTTTTTT',
];

export const QUEST_IDS = ['rufo', 'tina', 'lumi', 'coco', 'olmo'];

const at = (col, row) => ({ col, row, x: (col + 0.5) * TILE, y: (row + 0.5) * TILE });

export const CREATURES = {
  rufo: at(6, 6),
  tina: at(12, 9),
  lumi: at(5, 13),
  coco: at(24, 14),
  olmo: at(26, 5),
};

export const ITEMS = {
  spoon: at(12, 16),
  book: at(13, 5),
  lanterns: [at(4, 15), at(9, 12), at(10, 16)],
  seeds: [at(20, 13), at(28, 16), at(19, 2)],
};

export const START = at(10, 9);

// Colored area of each quest: tina's strip around the bridge first, then the four quadrants.
export function areaAt(col, row) {
  if (col >= 12 && col <= 20 && row >= 8 && row <= 11) return 'tina';
  if (col <= 14) return row <= 8 ? 'rufo' : 'lumi';
  return row <= 7 ? 'olmo' : 'coco';
}

const creatureTiles = new Set(Object.values(CREATURES).map((c) => `${c.col},${c.row}`));

export function tileAt(col, row) {
  if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return '#';
  return MAP[row][col];
}

export function isWalkable(col, row) {
  const t = tileAt(col, row);
  return (t === '.' || t === 'p' || t === 'b') && !creatureTiles.has(`${col},${row}`);
}

// A circle of radius r at (x, y) is blocked when a sample point of its bounding box lies on a blocking tile.
// Samples form a grid at most TILE / 2 apart (edges included), so a one-tile obstacle between two corners, or
// wholly inside the box, still blocks at any radius.
export function blockedAt(x, y, r = DOG_RADIUS) {
  const n = Math.max(1, Math.ceil((2 * r) / (TILE / 2)));
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const px = x - r + (2 * r * i) / n;
      const py = y - r + (2 * r * j) / n;
      if (!isWalkable(Math.floor(px / TILE), Math.floor(py / TILE))) return true;
    }
  }
  return false;
}

// Moves one axis at a time so the dog slides along walls.
export function moveDog(pos, dx, dy, r = DOG_RADIUS) {
  let { x, y } = pos;
  if (dx && !blockedAt(x + dx, y, r)) x += dx;
  if (dy && !blockedAt(x, y + dy, r)) y += dy;
  return { x, y };
}

// Shortest tile path (BFS) as pixel waypoints. A blocked target (e.g. a creature) leads to a neighbouring tile.
export function findPath(from, to) {
  const s = { col: Math.floor(from.x / TILE), row: Math.floor(from.y / TILE) };
  const t = { col: Math.floor(to.x / TILE), row: Math.floor(to.y / TILE) };
  const goal = (c, r) => (isWalkable(t.col, t.row) ? c === t.col && r === t.row
    : Math.abs(c - t.col) + Math.abs(r - t.row) === 1);
  const key = (c, r) => r * COLS + c;
  const prev = new Map([[key(s.col, s.row), null]]);
  const queue = [s];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (goal(cur.col, cur.row)) {
      const path = [];
      for (let n = cur; n; n = prev.get(key(n.col, n.row))) path.unshift(at(n.col, n.row));
      return path.slice(1).map((p) => ({ x: p.x, y: p.y }));
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = cur.col + dc;
      const r = cur.row + dr;
      if (!isWalkable(c, r) || prev.has(key(c, r))) continue;
      prev.set(key(c, r), cur);
      queue.push({ col: c, row: r });
    }
  }
  return [];
}

// scale: the chosen character's scale; the dog's radius is DOG_RADIUS x scale.
export function createGame(scale = 1) {
  return {
    status: 'playing',
    radius: DOG_RADIUS * scale,
    dog: { x: START.x, y: START.y },
    quests: { rufo: 'idle', tina: 'idle', lumi: 'idle', coco: 'idle', olmo: 'idle' },
    carrying: null, // 'spoon' | 'letter' | 'book' | null
    got: { spoon: false, book: false, lanterns: [false, false, false], seeds: [false, false, false] },
    dialogue: null, // { who, lines: [string keys], index }
    notice: null, // { key, seq }
    seconds: 0, // unpaused play time of this run, advanced by tickTime
  };
}

const clone = (s) => ({
  ...s,
  dog: { ...s.dog },
  quests: { ...s.quests },
  got: { ...s.got, lanterns: [...s.got.lanterns], seeds: [...s.got.seeds] },
});

const notify = (s, key) => { s.notice = { key, seq: (s.notice?.seq ?? 0) + 1 }; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const questsDone = (s) => QUEST_IDS.filter((id) => s.quests[id] === 'done').length;
export const allDone = (s) => questsDone(s) === QUEST_IDS.length;
export const coloredAreas = (s) => QUEST_IDS.filter((id) => s.quests[id] === 'done');

// Ranges grow by the dog's extra radius.
const extraRadius = (s) => (s.radius ?? DOG_RADIUS) - DOG_RADIUS;

export function nearbyCreature(s) {
  let best = null;
  let bestD = TALK_RANGE + extraRadius(s);
  for (const id of QUEST_IDS) {
    const d = dist(s.dog, CREATURES[id]);
    if (d <= bestD) { best = id; bestD = d; }
  }
  return best;
}

// Items currently visible in the world (quest active, not yet collected).
export function visibleItems(s) {
  const out = [];
  if (s.quests.rufo === 'active' && !s.got.spoon) out.push({ kind: 'spoon', ...ITEMS.spoon });
  if (s.quests.olmo === 'active' && !s.got.book) out.push({ kind: 'book', ...ITEMS.book });
  if (s.quests.lumi === 'active') ITEMS.lanterns.forEach((p, i) => { if (!s.got.lanterns[i]) out.push({ kind: 'lantern', i, ...p }); });
  if (s.quests.coco === 'active') ITEMS.seeds.forEach((p, i) => { if (!s.got.seeds[i]) out.push({ kind: 'seed', i, ...p }); });
  return out;
}

// Lit lanterns and collected seeds stay in the world as drawn markers.
export const litLanterns = (s) => s.got.lanterns.filter(Boolean).length;
export const seedsFound = (s) => s.got.seeds.filter(Boolean).length;

function say(s, who, lines) { s.dialogue = { who, lines, index: 0 }; }

function finish(s, id, lines) {
  s.quests[id] = 'done';
  say(s, id, lines);
}

// Advances time: walks the dog (dx, dy in -1..1) and picks up items it touches. No movement during dialogue.
export function update(state, input, dt) {
  if (state.status !== 'playing' || state.dialogue) return state;
  const s = clone(state);
  let { dx = 0, dy = 0 } = input;
  const len = Math.hypot(dx, dy);
  if (len > 0) {
    const step = DOG_SPEED * dt / Math.max(1, len);
    s.dog = moveDog(s.dog, dx * step, dy * step, s.radius);
  }
  for (const it of visibleItems(s)) {
    if (dist(s.dog, it) > PICKUP_RANGE + extraRadius(s)) continue;
    if (it.kind === 'spoon' || it.kind === 'book') {
      if (s.carrying) { if (state.notice?.key !== 'hands_full' || len === 0) notify(s, 'hands_full'); continue; }
      s.got[it.kind] = true;
      s.carrying = it.kind;
      notify(s, `got_${it.kind}`);
    } else if (it.kind === 'lantern') {
      s.got.lanterns[it.i] = true;
      notify(s, 'lit_lantern');
    } else {
      s.got.seeds[it.i] = true;
      notify(s, 'got_seed');
    }
  }
  if (s.quests.lumi === 'active' && litLanterns(s) === 3) finish(s, 'lumi', ['lumi_thanks1', 'lumi_thanks2']);
  else if (s.quests.coco === 'active' && seedsFound(s) === 3) finish(s, 'coco', ['coco_thanks1', 'coco_thanks2']);
  return s;
}

// E / Enter / tap: advance the open dialogue, or talk to the creature next to the dog.
export function talk(state) {
  if (state.status !== 'playing') return state;
  const s = clone(state);
  if (s.dialogue) {
    if (s.dialogue.index + 1 < s.dialogue.lines.length) s.dialogue = { ...s.dialogue, index: s.dialogue.index + 1 };
    else {
      s.dialogue = null;
      if (allDone(s)) s.status = 'won';
    }
    return s;
  }
  const id = nearbyCreature(s);
  if (!id) return state;
  const q = s.quests[id];
  if (id === 'rufo') {
    if (q === 'idle') { s.quests.rufo = 'active'; say(s, id, ['rufo_ask1', 'rufo_ask2']); }
    else if (q === 'active' && s.carrying === 'spoon') { s.carrying = null; finish(s, id, ['rufo_thanks1', 'rufo_thanks2']); }
    else say(s, id, [q === 'done' ? 'rufo_done' : 'rufo_remind']);
  } else if (id === 'tina') {
    if (q === 'idle') {
      if (s.carrying) say(s, id, ['hands_full']);
      else { s.quests.tina = 'active'; s.carrying = 'letter'; say(s, id, ['tina_ask1', 'tina_ask2']); }
    } else say(s, id, [q === 'done' ? 'tina_done' : 'tina_remind']);
  } else if (id === 'lumi') {
    if (q === 'idle') { s.quests.lumi = 'active'; say(s, id, ['lumi_ask1', 'lumi_ask2']); }
    else say(s, id, [q === 'done' ? 'lumi_done' : 'lumi_remind']);
  } else if (id === 'coco') {
    if (q === 'idle') { s.quests.coco = 'active'; say(s, id, ['coco_ask1', 'coco_ask2']); }
    else say(s, id, [q === 'done' ? 'coco_done' : 'coco_remind']);
  } else if (s.carrying === 'letter' && s.quests.tina === 'active') {
    s.carrying = null;
    s.quests.tina = 'done';
    say(s, id, ['olmo_letter1', 'olmo_letter2']);
  } else if (q === 'idle') { s.quests.olmo = 'active'; say(s, id, ['olmo_ask1', 'olmo_ask2']); }
  else if (q === 'active' && s.carrying === 'book') { s.carrying = null; finish(s, id, ['olmo_thanks1', 'olmo_thanks2']); }
  else say(s, id, [q === 'done' ? 'olmo_done' : 'olmo_remind']);
  return s;
}

// ---- Sounds, play time and records (main.js plays and draws; these only say what happened) ----
// What to play after the rules moved from `before` to `after`: [{ name, streak }], at most one entry. Win is the only sound of the
// move that ends the run; a finished errand is one match, not a collect or a step as well. The streak counts inside the errand
// (lanterns lit, seeds found) for a collect and the errands done so far for a match.
export function soundEvents(before, after) {
  if (after.status === 'won' && before.status !== 'won') return [{ name: 'win', streak: 0 }];
  if (before.status === 'won') return [];
  if (newlyDone(before, after).length) return [{ name: 'match', streak: Math.max(0, questsDone(after) - 1) }];
  if (after.got.spoon && !before.got.spoon) return [{ name: 'collect', streak: 0 }];
  if (after.got.book && !before.got.book) return [{ name: 'collect', streak: 0 }];
  if (litLanterns(after) > litLanterns(before)) return [{ name: 'collect', streak: litLanterns(after) - 1 }];
  if (seedsFound(after) > seedsFound(before)) return [{ name: 'collect', streak: seedsFound(after) - 1 }];
  if (after.dialogue && !before.dialogue) return [{ name: 'step', streak: 0 }];
  return [];
}

// Adds dt seconds of play (a dialogue is play too). Paused time never gets here; a finished run stops counting.
export function tickTime(state, dt) {
  if (state.status !== 'playing' || !(dt > 0)) return state;
  return { ...state, seconds: (state.seconds ?? 0) + dt };
}

// "2:05" for 125 seconds, rounded to the second.
export function formatTime(seconds) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// Stores the finished run's time (lower is better, whole seconds) and says if it beat an earlier one.
export function submitRun(records, state) {
  const seconds = Math.max(1, Math.round(state.seconds ?? 0));
  const { best, isNew } = records.submit('seconds', seconds, { lower: true });
  return { seconds, best, isNew };
}

// Page pause button (S4): only a run in progress pauses (not the dog select screen, not the won screen).
export const canPause = (screen, gs) => screen === 'play' && gs.status === 'playing';

// ---- Feedback and input rules (drawing and DOM wiring stay in main.js) ----
export const HELP_HOP_TIME = 0.7; // seconds of the happy hop of a creature that was just helped
export const HELP_FX_TIME = 1.2; // seconds of the glow, ring and sparkles around it
export const INTERACT_BUFFER = 0.2; // seconds a too-early E / Enter is remembered
const TAP_BASE = 26; // canvas units: tap radius on a creature at full size
const TAP_MIN_CSS = 44; // CSS px: smallest comfortable touch target

// Quests that turned done between two states (Tina's is done when Olmo takes her letter).
export const newlyDone = (before, after) => QUEST_IDS.filter((id) => before.quests[id] !== 'done' && after.quests[id] === 'done');

// Height in canvas px of the creature's double hop, `age` seconds after being helped: 0 outside its time.
export function helpHop(age, height = 14) {
  if (!(age > 0) || age >= HELP_HOP_TIME) return 0;
  const t = age / HELP_HOP_TIME;
  return height * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t);
}

// One of n sparkles: offset from the creature and opacity; it flies out (ease-out) and floats up while it fades.
export function burstPoint(i, n, age, life, radius) {
  if (!(age >= 0) || age >= life) return { x: 0, y: 0, alpha: 0 };
  const t = age / life;
  const angle = (i / n) * Math.PI * 2 + (i % 2) * 0.3;
  const r = radius * (1 - (1 - t) ** 3) * (0.75 + 0.25 * (i % 3) / 2);
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r - t * 8, alpha: 1 - t };
}

// A press of E / Enter before the creature is in reach is remembered for INTERACT_BUFFER seconds and fires on arrival.
// canAct: a dialogue is open or a creature is in reach. Returns the time left in the buffer and whether to act now.
export function stepInteractBuffer(left, pressed, canAct, dt) {
  if (canAct) return { left: 0, fire: pressed || left > 0 };
  return { left: pressed ? INTERACT_BUFFER : Math.max(0, left - dt), fire: false };
}

// Tap radius on a creature in canvas units, never smaller than a 44 CSS px target (clientW: canvas width in CSS px).
export function tapRadius(clientW) {
  if (!(clientW > 0)) return TAP_BASE;
  return Math.max(TAP_BASE, (TAP_MIN_CSS / 2) * (COLS * TILE) / clientW);
}

// The "talk" pill above a creature (canvas units, top-left corner): centered on it, kept inside the canvas.
const PILL = { w: 200, h: 34 };
export const HUD_RIGHT = 486; // the errand bar (main.js) covers the map from the top-left corner to here at most:
export const HUD_BOTTOM = 124; // nothing to find, no creature and no pill sits under it
export function promptPill(id) {
  const c = CREATURES[id];
  const cx = Math.min(COLS * TILE - PILL.w / 2 - 8, Math.max(PILL.w / 2 + 8, c.x));
  const cy = Math.max(HUD_BOTTOM + PILL.h / 2 + 4, c.y - 54);
  return { x: cx - PILL.w / 2, y: cy - PILL.h / 2, w: PILL.w, h: PILL.h };
}

// Does a tap hit that creature's pill? The pill grows around its center to a 44 CSS px target (clientW: canvas width in CSS px).
export function hitPrompt(id, point, clientW) {
  const r = promptPill(id);
  const unit = clientW > 0 ? clientW / (COLS * TILE) : 1; // CSS px per canvas unit
  const w = Math.max(r.w, TAP_MIN_CSS / unit);
  const h = Math.max(r.h, TAP_MIN_CSS / unit);
  return Math.abs(point.x - (r.x + r.w / 2)) <= w / 2 && Math.abs(point.y - (r.y + r.h / 2)) <= h / 2;
}
