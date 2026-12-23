// Color Workshop rules: pure, no DOM. Mix paint drops in a bowl to make each rainbow color in order.
export const POTS = ['red', 'yellow', 'blue'];
export const STRIPE_ORDER = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
export const STRIPES = STRIPE_ORDER.length;
export const MAX_DROPS = 6;

// Counts of drops per pot; drop order never matters.
export const RECIPES = {
  red: { red: 1 },
  orange: { red: 1, yellow: 1 },
  yellow: { yellow: 1 },
  green: { yellow: 1, blue: 1 },
  blue: { blue: 1 },
  indigo: { blue: 2, red: 1 },
  violet: { red: 1, blue: 1 },
};

export const POT_COLORS = { red: '#e63946', yellow: '#ffd23f', blue: '#2f6fe0' };
export const STRIPE_COLORS = {
  red: '#e63946', orange: '#ff8c1a', yellow: '#ffd23f', green: '#3cc46a', blue: '#2f6fe0', indigo: '#4b3bb0', violet: '#a24bd6',
};

const emptyBowlCounts = () => ({ red: 0, yellow: 0, blue: 0 });

export function createGame() {
  return { status: 'playing', paused: false, bowl: emptyBowlCounts(), stripes: 0, mistakes: 0, lastResult: null };
}

export function currentTarget(state) {
  return STRIPE_ORDER[state.stripes] ?? null;
}

// Id of the recipe the bowl exactly matches, or null.
export function matchRecipe(bowl) {
  return STRIPE_ORDER.find((id) => POTS.every((p) => (RECIPES[id][p] ?? 0) === bowl[p])) ?? null;
}

export function addDrop(state, pot) {
  if (state.status !== 'playing' || state.paused || !POTS.includes(pot)) return state;
  const total = POTS.reduce((n, p) => n + state.bowl[p], 0);
  if (total >= MAX_DROPS) return state;
  return { ...state, bowl: { ...state.bowl, [pot]: state.bowl[pot] + 1 }, lastResult: null };
}

export function emptyBowl(state) {
  if (state.status !== 'playing' || state.paused) return state;
  return { ...state, bowl: emptyBowlCounts(), lastResult: null };
}

// Checks the bowl against the current target: a match adds a stripe, anything else empties the bowl and counts a mistake.
export function mixBowl(state) {
  if (state.status !== 'playing' || state.paused || POTS.every((p) => state.bowl[p] === 0)) return state;
  if (matchRecipe(state.bowl) === currentTarget(state)) {
    const stripes = state.stripes + 1;
    return { ...state, bowl: emptyBowlCounts(), stripes, status: stripes >= STRIPES ? 'won' : 'playing', lastResult: 'match' };
  }
  return { ...state, bowl: emptyBowlCounts(), mistakes: state.mistakes + 1, lastResult: 'mismatch' };
}

// A level in progress can be paused; anything else (finished level) stays as it is.
export function pauseGame(state) {
  return state.status === 'playing' && !state.paused ? { ...state, paused: true } : state;
}

export function resumeGame(state) {
  return state.paused ? { ...state, paused: false } : state;
}

// What a change did, for sound only: 'step' (a drop landed or a bowl with paint was emptied), 'match', 'miss', 'win' or null.
export function cueOf(before, after) {
  if (after === before) return null;
  if (after.lastResult === 'match') return after.status === 'won' ? 'win' : 'match';
  if (after.lastResult === 'mismatch') return 'miss';
  const paint = (b) => POTS.reduce((n, p) => n + b[p], 0);
  return paint(after.bowl) !== paint(before.bowl) ? 'step' : null;
}

// Right mixes in a row: a wrong mix starts over, anything else leaves it alone.
export const nextStreak = (streak, cue) => (cue === 'match' || cue === 'win' ? streak + 1 : cue === 'miss' ? 0 : streak);

export function starsFor(mistakes) {
  return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}

// Color shown in the bowl: the recipe color for an exact recipe, otherwise a blend of the dropped paints; null when empty.
export function mixedColor(bowl) {
  const id = matchRecipe(bowl);
  if (id) return STRIPE_COLORS[id];
  const total = POTS.reduce((n, p) => n + bowl[p], 0);
  if (!total) return null;
  const ch = (shift) => Math.round(POTS.reduce((sum, p) => sum + ((parseInt(POT_COLORS[p].slice(1), 16) >> shift) & 255) * bowl[p], 0) / total);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`;
}

// First thing a wrong bowl lacks (else the first thing it has too much of) against the target recipe; null when it is exact.
export function mixHint(bowl, targetId) {
  const recipe = RECIPES[targetId];
  if (!recipe) return null;
  for (const kind of ['missing', 'extra']) {
    for (const pot of POTS) {
      const n = kind === 'missing' ? (recipe[pot] ?? 0) - bowl[pot] : bowl[pot] - (recipe[pot] ?? 0);
      if (n > 0) return { kind, pot, n };
    }
  }
  return null;
}

// Frame-rate independent ease toward a target (rate per second); snaps when it is close enough to see no difference.
export function approach(current, target, dt, rate) {
  const next = current + (target - current) * (1 - Math.exp(-rate * Math.max(0, dt)));
  return Math.abs(target - next) < 0.001 ? target : next;
}

// Blend of two #rrggbb colors, t clamped to 0..1.
export function blendHex(a, b, t) {
  const k = Math.min(1, Math.max(0, t));
  const ch = (shift) => {
    const from = (parseInt(a.slice(1), 16) >> shift) & 255;
    const to = (parseInt(b.slice(1), 16) >> shift) & 255;
    return Math.round(from + (to - from) * k).toString(16).padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

// A hit area of `size` canvas units that is at least `min` CSS pixels on screen (cssPerUnit = displayed size / canvas size).
export function touchSize(size, cssPerUnit, min = 44) {
  return cssPerUnit > 0 ? Math.max(size, min / cssPerUnit) : size;
}

// The nearest pot (positions by id) within `reach` of the point, or null.
export function pickPot(point, positions, reach) {
  let best = null;
  let bestD = reach;
  for (const pot of POTS) {
    const d = Math.hypot(point.x - positions[pot].x, point.y - positions[pot].y);
    if (d <= bestD) { best = pot; bestD = d; }
  }
  return best;
}

// Key badge drawn on a pot: the number key on a keyboard, nothing on touch.
const POT_KEYS = { red: '1', yellow: '2', blue: '3' };
export const potBadge = (pot, touch) => (touch ? null : POT_KEYS[pot] ?? null);

// "Change pup" button (what Esc does on the result screen): on the result screen and, small, on the play screen.
const CHANGE_PUP = { play: { x: 595, y: 28, w: 150, h: 34 }, won: { x: 75, y: 40, w: 170, h: 44 } };
export const changePupRect = (screen) => CHANGE_PUP[screen] ?? null;

// Does the point hit that button? The hit area grows around the button's center to 44 CSS px (cssPerUnit = displayed size / canvas size).
export function hitChangePup(screen, point, cssPerUnit) {
  const b = changePupRect(screen);
  if (!b) return false;
  const w = touchSize(b.w, cssPerUnit);
  const h = touchSize(b.h, cssPerUnit);
  return Math.abs(point.x - (b.x + b.w / 2)) <= w / 2 && Math.abs(point.y - (b.y + b.h / 2)) <= h / 2;
}
