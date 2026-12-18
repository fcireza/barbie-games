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
