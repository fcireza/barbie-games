// Crystal Memory rules. Pure: no DOM; shuffling uses the injected `random`.
import { characters } from '../characters/index.js';

export const BOARDS = [
  { cols: 4, rows: 3, pairs: 6 },
  { cols: 4, rows: 4, pairs: 8 },
  { cols: 6, rows: 4, pairs: 12 },
];

// 7 rainbow gems, one portrait per player character and 3 charms (the biggest board needs 12 different pairs).
export const GEMS = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
export const FACES = [...GEMS, ...characters.list({ role: 'player' }).map((c) => c.id), 'star', 'heart', 'moon'];

export const FLIP_BACK_DELAY = 1.2;
// Moves allowed for 3 stars and for 2 stars, per board; more moves give 1 star.
export const STAR_LIMITS = [[9, 13], [12, 18], [20, 28]];

export function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createBoard(index, random) {
  const { cols, rows, pairs } = BOARDS[index];
  const faces = shuffle(FACES, random).slice(0, pairs);
  return { cols, rows, cards: shuffle([...faces, ...faces], random) };
}

function startBoard(index, random, stars, done = []) {
  const board = createBoard(index, random);
  return {
    status: 'playing',
    paused: false,
    boardIndex: index,
    cols: board.cols,
    rows: board.rows,
    cards: board.cards.map((face) => ({ face, state: 'down' })),
    open: [],
    moves: 0,
    wait: 0,
    cursor: 0,
    stars,
    done,
  };
}

export function createGame({ random }) {
  return startBoard(0, random, []);
}

export function starsFor(boardIndex, moves) {
  const [three, two] = STAR_LIMITS[boardIndex];
  return moves <= three ? 3 : moves <= two ? 2 : 1;
}

export function flip(state, index) {
  const card = state.cards[index];
  if (state.status !== 'playing' || state.paused || !card || card.state !== 'down') return state;
  if (state.open.length >= 2) { // a tap during the wait: close the two open cards at once and turn this one
    const cards = state.cards.map((c, i) => (i === index ? { ...c, state: 'open' } : state.open.includes(i) ? { ...c, state: 'down' } : c));
    return { ...state, cards, open: [index], wait: 0 };
  }
  const cards = state.cards.map((c, i) => (i === index ? { ...c, state: 'open' } : c));
  const open = [...state.open, index];
  if (open.length === 1) return { ...state, cards, open };
  const moves = state.moves + 1;
  if (cards[open[0]].face !== cards[open[1]].face) return { ...state, cards, open, moves, wait: FLIP_BACK_DELAY };
  for (const i of open) cards[i] = { ...cards[i], state: 'matched' };
  const next = { ...state, cards, open: [], moves };
  if (!cards.every((c) => c.state === 'matched')) return next;
  const stars = [...state.stars, starsFor(state.boardIndex, moves)];
  return { ...next, stars, done: [...state.done, moves], status: state.boardIndex === BOARDS.length - 1 ? 'won' : 'boardDone' };
}

export function tick(state, dt) {
  if (state.paused || state.open.length < 2) return state;
  const wait = state.wait - dt;
  if (wait > 0) return { ...state, wait };
  const cards = state.cards.map((c, i) => (state.open.includes(i) ? { ...c, state: 'down' } : c));
  return { ...state, cards, open: [], wait: 0 };
}

export function nextBoard(state, random) {
  if (state.status !== 'boardDone' || state.paused) return state;
  return startBoard(state.boardIndex + 1, random, state.stars, state.done);
}

export function moveCursor(state, dx, dy) {
  if (state.paused) return state;
  const col = Math.min(state.cols - 1, Math.max(0, (state.cursor % state.cols) + dx));
  const row = Math.min(state.rows - 1, Math.max(0, Math.floor(state.cursor / state.cols) + dy));
  return { ...state, cursor: row * state.cols + col };
}

// A board in progress can be paused; a finished board stays as it is.
export function pauseGame(state) {
  return state.status === 'playing' && !state.paused ? { ...state, paused: true } : state;
}

export function resumeGame(state) {
  return state.paused ? { ...state, paused: false } : state;
}

// What a flip did, for feedback only: { kind: 'none' | 'first' | 'match' | 'mismatch', cards } (cards = the two cards it involved).
export function flipResult(before, after) {
  if (after === before) return { kind: 'none', cards: [] };
  if (after.moves === before.moves) return { kind: 'first', cards: [] };
  const matched = after.cards.map((c, i) => (c.state === 'matched' && before.cards[i].state !== 'matched' ? i : -1)).filter((i) => i >= 0);
  return matched.length ? { kind: 'match', cards: matched } : { kind: 'mismatch', cards: [...after.open] };
}

// Totals of the boards finished so far, for the records.
export const totalMoves = (state) => state.done.reduce((a, b) => a + b, 0);
export const totalStars = (state) => state.stars.reduce((a, b) => a + b, 0);

// What a flip did, for sound only: 'step', 'match', 'miss', 'stage' (board done), 'win' or null.
export function cueOf(before, after) {
  const { kind } = flipResult(before, after);
  if (kind === 'none') return null;
  if (kind === 'first') return 'step';
  if (kind === 'mismatch') return 'miss';
  return after.status === 'won' ? 'win' : after.status === 'boardDone' ? 'stage' : 'match';
}

// Matches in a row: a mismatch starts over, anything else leaves it alone. Nothing is taken away besides the count.
export const STREAK_MIN = 2; // the streak cheer shows from this many matches in a row
export const nextStreak = (streak, kind) => (kind === 'match' ? streak + 1 : kind === 'mismatch' ? 0 : streak);

// Biggest card that fits `cols` x `rows` in the free area; cards may be a bit wider than tall so phones keep big touch targets.
export function fitCard({ cols, rows, availW, availH, gap, maxH = 150, aspect = 1.1 }) {
  const h = Math.min(maxH, (availH - gap * (rows - 1)) / rows);
  const w = Math.min(h * aspect, (availW - gap * (cols - 1)) / cols);
  return { w, h };
}

// Index of the card under point `p`, or -1. Each card also owns half the gap around it, so a thumb that lands between two cards still picks one.
export function hitCard(rects, p, gap = 0) {
  const g = gap / 2;
  return rects.findIndex((r) => p.x >= r.x - g && p.x <= r.x + r.w + g && p.y >= r.y - g && p.y <= r.y + r.h + g);
}

// Launch velocities for a sparkle burst: `count` spread directions, speeds in [0.6, 1] of `speed`. Deterministic in `random`.
export function burst(count, speed, random) {
  return Array.from({ length: count }, (_, i) => {
    const a = ((i + random() * 0.6) / count) * Math.PI * 2;
    const v = speed * (0.6 + random() * 0.4);
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v };
  });
}
