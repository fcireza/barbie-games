import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characters } from '../src/game/characters/index.js';
import { es, en } from '../src/game/crystal-memory/strings.js';
import { BOARDS, FACES, FLIP_BACK_DELAY, shuffle, createBoard, createGame, flip, tick, nextBoard, moveCursor, pauseGame, resumeGame, starsFor, flipResult, nextStreak, STREAK_MIN, fitCard, burst, cueOf, totalMoves, totalStars } from '../src/game/crystal-memory/logic.js';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const fresh = (seed) => createGame({ random: seeded(seed) });
const faceOf = (s, i) => s.cards[i].face;
const pairOf = (s, i) => s.cards.findIndex((c, j) => j !== i && c.face === s.cards[i].face);
const mismatchOf = (s, i) => s.cards.findIndex((c, j) => j !== i && c.face !== s.cards[i].face && c.state === 'down');
const solve = (s) => {
  while (s.status === 'playing') {
    const i = s.cards.findIndex((c) => c.state === 'down');
    s = flip(flip(s, i), pairOf(s, i));
  }
  return s;
};

test('boards are 4x3, 4x4 and 6x4 with 6, 8 and 12 pairs', () => {
  assert.deepEqual(BOARDS.map((b) => [b.cols, b.rows, b.pairs]), [[4, 3, 6], [4, 4, 8], [6, 4, 12]]);
  BOARDS.forEach((b, i) => assert.equal(createBoard(i, seeded()).cards.length, b.cols * b.rows));
  assert.ok(FACES.length >= 12);
});

test('each face appears exactly twice on every board', () => {
  BOARDS.forEach((b, i) => {
    const counts = new Map();
    for (const f of createBoard(i, seeded(i + 3)).cards) counts.set(f, (counts.get(f) ?? 0) + 1);
    assert.equal(counts.size, b.pairs);
    assert.ok([...counts.values()].every((n) => n === 2));
  });
});

test('faces are the 7 rainbow gems, one portrait per factory player and the 3 charms (15 faces)', () => {
  const players = characters.list({ role: 'player' }).map((c) => c.id);
  assert.deepEqual(players, ['barbie', 'lula', 'milo', 'michi', 'chapo']);
  assert.deepEqual(FACES, ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet', ...players, 'star', 'heart', 'moon']);
  assert.equal(FACES.length, 15);
});

test('game strings carry no per-dog name keys (names come from the character definitions)', () => {
  for (const { game } of [es, en]) for (const id of ['barbie', 'lula', 'milo']) assert.equal(Object.hasOwn(game, id), false, id);
});

test('shuffling uses the injected random deterministically', () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(shuffle(list, seeded(5)), shuffle(list, seeded(5)));
  assert.notDeepEqual(shuffle(list, seeded(5)), shuffle(list, seeded(6)));
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(createBoard(1, seeded(4)), createBoard(1, seeded(4)));
});

test('flipping two equal cards keeps them face up and counts one move', () => {
  let s = fresh();
  const j = pairOf(s, 0);
  s = flip(flip(s, 0), j);
  assert.equal(s.cards[0].state, 'matched');
  assert.equal(s.cards[j].state, 'matched');
  assert.equal(s.moves, 1);
  assert.deepEqual(s.open, []);
});

test('two different cards flip back after the delay', () => {
  let s = fresh();
  const j = mismatchOf(s, 0);
  s = flip(flip(s, 0), j);
  assert.equal(s.moves, 1);
  assert.equal(s.cards[0].state, 'open');
  s = tick(s, FLIP_BACK_DELAY / 2);
  assert.equal(s.cards[0].state, 'open');
  s = tick(s, FLIP_BACK_DELAY);
  assert.equal(s.cards[0].state, 'down');
  assert.equal(s.cards[j].state, 'down');
  assert.deepEqual(s.open, []);
});

test('a third flip during the wait never leaves three cards open and counts no move', () => {
  let s = fresh();
  const j = mismatchOf(s, 0);
  s = flip(flip(s, 0), j);
  const k = s.cards.findIndex((c) => c.state === 'down');
  const after = flip(s, k);
  assert.equal(after.cards.filter((c) => c.state === 'open').length, 1);
  assert.equal(after.moves, 1);
});

test('flipping an open or matched card is ignored', () => {
  let s = flip(fresh(), 0);
  assert.deepEqual(flip(s, 0).open, [0]);
  assert.equal(flip(s, 0).moves, 0);
  const j = pairOf(s, 0);
  s = flip(s, j);
  const again = flip(s, 0);
  assert.equal(again.moves, 1);
  assert.equal(again.cards[0].state, 'matched');
});

test('moves count each pair of flips, matched or not', () => {
  let s = fresh();
  s = flip(flip(s, 0), mismatchOf(s, 0));
  s = tick(s, 5);
  const i = s.cards.findIndex((c) => c.state === 'down');
  s = flip(flip(s, i), pairOf(s, i));
  assert.equal(s.moves, 2);
});

test('completing a board stops it, and nextBoard advances to the next size', () => {
  let s = solve(fresh());
  assert.equal(s.status, 'boardDone');
  assert.equal(s.stars.length, 1);
  s = nextBoard(s, seeded(2));
  assert.equal(s.status, 'playing');
  assert.equal(s.boardIndex, 1);
  assert.equal(s.cards.length, 16);
  assert.equal(s.moves, 0);
  assert.equal(s.stars.length, 1);
});

test('nextBoard does nothing while a board is still being played', () => {
  const s = fresh();
  assert.equal(nextBoard(s, seeded(2)), s);
});

test('finishing board 3 wins the game', () => {
  let s = fresh();
  for (let i = 0; i < 3; i += 1) {
    s = solve(s);
    if (i < 2) s = nextBoard(s, seeded(i + 1));
  }
  assert.equal(s.status, 'won');
  assert.equal(s.boardIndex, 2);
  assert.equal(s.stars.length, 3);
});

test('stars depend on moves per board', () => {
  assert.equal(starsFor(0, 6), 3);
  assert.equal(starsFor(0, 9), 3);
  assert.equal(starsFor(0, 10), 2);
  assert.equal(starsFor(0, 13), 2);
  assert.equal(starsFor(0, 14), 1);
  assert.equal(starsFor(1, 12), 3);
  assert.equal(starsFor(1, 18), 2);
  assert.equal(starsFor(2, 20), 3);
  assert.equal(starsFor(2, 29), 1);
});

test('the cursor moves with the arrows and stays on the board', () => {
  let s = fresh();
  assert.equal(s.cursor, 0);
  s = moveCursor(s, 1, 0);
  assert.equal(s.cursor, 1);
  s = moveCursor(s, 0, 1);
  assert.equal(s.cursor, 5);
  s = moveCursor(moveCursor(s, -1, 0), -1, 0);
  assert.equal(s.cursor, 4);
  assert.equal(moveCursor(fresh(), 0, -1).cursor, 0);
  assert.equal(moveCursor({ ...fresh(), cursor: 11 }, 0, 1).cursor, 11);
});

test('pause toggles a running board and a paused board ignores time and inputs', () => {
  const s = fresh(3);
  const mismatched = flip(flip(s, 0), mismatchOf(s, 0));
  const paused = pauseGame(mismatched);
  assert.equal(paused.paused, true);
  assert.equal(pauseGame(paused), paused);
  assert.equal(tick(paused, 5), paused);
  for (const next of [flip(paused, 5), moveCursor(paused, 1, 0), nextBoard(paused, seeded(1))]) assert.equal(next, paused);
  const resumed = resumeGame(paused);
  assert.equal(resumed.paused, false);
  assert.equal(resumeGame(resumed), resumed);
  assert.equal(tick(resumed, 5).open.length, 0);
});

test('pause is a no-op when the board is finished', () => {
  const done = { ...fresh(1), status: 'boardDone' };
  assert.equal(pauseGame(done), done);
});

test('flipResult tells first flips, matches and mismatches apart and ignores blocked flips', () => {
  const s = fresh(5);
  const j = pairOf(s, 0);
  const k = mismatchOf(s, 0);
  const one = flip(s, 0);
  assert.deepEqual(flipResult(s, one), { kind: 'first', cards: [] });
  assert.deepEqual(flipResult(one, flip(one, j)), { kind: 'match', cards: [0, j] });
  assert.deepEqual(flipResult(one, flip(one, k)), { kind: 'mismatch', cards: [0, k] });
  assert.deepEqual(flipResult(one, flip(one, 0)), { kind: 'none', cards: [] });
  const paused = pauseGame(s);
  assert.deepEqual(flipResult(paused, flip(paused, 0)), { kind: 'none', cards: [] });
});

test('the streak grows with matches, a mismatch resets it and first flips leave it alone', () => {
  assert.equal(nextStreak(0, 'match'), 1);
  assert.equal(nextStreak(3, 'match'), 4);
  assert.equal(nextStreak(3, 'mismatch'), 0);
  assert.equal(nextStreak(3, 'first'), 3);
  assert.equal(nextStreak(3, 'none'), 3);
  assert.equal(STREAK_MIN, 2);
});

test('fitCard keeps cards at least 44 CSS px wide on a 390 px phone for every board', () => {
  const phone = 390 / 960;
  for (const b of BOARDS) {
    const { w, h } = fitCard({ cols: b.cols, rows: b.rows, availW: 880, availH: 438, gap: 12 });
    assert.ok(w * phone >= 44, `${b.cols}x${b.rows}: ${w * phone}`);
    assert.ok(h * b.rows + 12 * (b.rows - 1) <= 438 + 1e-9);
    assert.ok(w * b.cols + 12 * (b.cols - 1) <= 880 + 1e-9);
  }
  assert.equal(fitCard({ cols: 2, rows: 1, availW: 880, availH: 438, gap: 12 }).h, 150);
});

test('burst is deterministic, has one particle per count and respects the speed range', () => {
  const a = burst(8, 100, seeded(2));
  assert.deepEqual(a, burst(8, 100, seeded(2)));
  assert.equal(a.length, 8);
  for (const p of a) {
    const v = Math.hypot(p.vx, p.vy);
    assert.ok(v >= 60 - 1e-9 && v <= 100 + 1e-9);
  }
  assert.deepEqual(burst(0, 100, seeded(2)), []);
});

test('game strings carry the streak label in both languages', () => {
  for (const { game } of [es, en]) assert.ok(game.streak?.length > 0);
});

import { hintFor } from '../src/game/input-mode.js';
import { hitCard } from '../src/game/crystal-memory/logic.js';

test('every Crystal Memory *Touch string exists in es and en and names no key', () => {
  const keys = ['pickHint', 'next', 'again'];
  for (const [name, game] of [['es', es.game], ['en', en.game]]) {
    for (const k of keys) {
      assert.ok(game[`${k}Touch`], `${name}.${k}Touch missing`);
      assert.doesNotMatch(game[`${k}Touch`], /\b(enter|esc|space|espacio|arrows?|flechas?|wasd)\b|\bP\b|\bA\/D\b|[←→↑↓]/i, `${name}.${k}Touch names a key`);
      assert.match(hintFor(game, k, true), /^(Tocá|Tap)/);
      assert.equal(hintFor(game, k, false), game[k]);
    }
    for (const k of Object.keys(game)) if (k.endsWith('Touch')) assert.ok(keys.includes(k.slice(0, -5)), `${k} has no plain twin`);
  }
});

test('hitCard counts half the gap around a card, so every board card is a 44 CSS px target at phone scale', () => {
  const rects = [{ x: 0, y: 0, w: 100, h: 100 }, { x: 112, y: 0, w: 100, h: 100 }];
  assert.equal(hitCard(rects, { x: 50, y: 50 }, 12), 0);
  assert.equal(hitCard(rects, { x: 106, y: 50 }, 12), 0);
  assert.equal(hitCard(rects, { x: 107, y: 50 }, 12), 1);
  assert.equal(hitCard(rects, { x: 50, y: 106 }, 12), 0);
  assert.equal(hitCard(rects, { x: 50, y: 107 }, 12), -1);
  assert.equal(hitCard(rects, { x: -7, y: 50 }, 12), -1);
  const scale = 358 / 960;
  for (const b of BOARDS) {
    const { w, h } = fitCard({ cols: b.cols, rows: b.rows, availW: 880, availH: 462, gap: 12 });
    assert.ok((w + 12) * scale >= 44 && (h + 12) * scale >= 44, `${b.cols}x${b.rows}: ${w}x${h}`);
  }
});

// ---- S5-S7, S11: fairness, sounds that follow the rules, records ----
test('a mismatch waits 1.2 s before the cards turn back', () => {
  assert.equal(FLIP_BACK_DELAY, 1.2);
  const s = fresh();
  const open = flip(flip(s, 0), mismatchOf(s, 0));
  assert.equal(tick(open, 1.1).open.length, 2);
  assert.equal(tick(tick(open, 1.1), 0.2).open.length, 0);
});

test('a tap on a third face-down card during the wait closes the two open ones and turns the tapped one', () => {
  const s = fresh(2);
  const j = mismatchOf(s, 0);
  const waiting = flip(flip(s, 0), j);
  const k = waiting.cards.findIndex((c) => c.state === 'down');
  const after = flip(waiting, k);
  assert.equal(after.cards[0].state, 'down');
  assert.equal(after.cards[j].state, 'down');
  assert.equal(after.cards[k].state, 'open');
  assert.deepEqual(after.open, [k]);
  assert.equal(after.moves, waiting.moves, 'turning the first card of a pair is not a move');
  assert.equal(after.wait, 0);
  assert.equal(tick(after, 5).cards[k].state, 'open', 'the tapped card stays open');
  assert.equal(flipResult(waiting, after).kind, 'first');
  // it then pairs normally
  const pair = pairOf(after, k);
  const matched = flip(after, pair);
  assert.equal(matched.cards[k].state, 'matched');
});

test('taps on open cards or a paused board during the wait change nothing', () => {
  const s = fresh(2);
  const waiting = flip(flip(s, 0), mismatchOf(s, 0));
  assert.equal(flip(waiting, 0), waiting);
  const paused = pauseGame(waiting);
  assert.equal(flip(paused, waiting.cards.findIndex((c) => c.state === 'down')), paused);
});

test('cueOf: step on a first card, miss on a mismatch, match on a pair, stage on boardDone, win on the last board', () => {
  const s = fresh(5);
  const one = flip(s, 0);
  assert.equal(cueOf(s, one), 'step');
  assert.equal(cueOf(one, flip(one, mismatchOf(s, 0))), 'miss');
  assert.equal(cueOf(one, flip(one, pairOf(s, 0))), 'match');
  assert.equal(cueOf(one, flip(one, 0)), null);
  const nearly = (st) => { // everything matched but one pair
    const cards = st.cards.map((c) => ({ ...c, state: 'matched' }));
    const i = 0;
    const j = pairOf(st, i);
    cards[i] = { ...cards[i], state: 'down' };
    cards[j] = { ...cards[j], state: 'down' };
    return { ...st, cards };
  };
  const a = flip(nearly(s), 0);
  assert.equal(cueOf(a, flip(a, pairOf(s, 0))), 'stage');
  const last = { ...fresh(5), boardIndex: 2 };
  const b = flip(nearly(last), 0);
  assert.equal(cueOf(b, flip(b, pairOf(last, 0))), 'win');
});

test('records count the stars and the moves of the three boards', () => {
  let s = fresh();
  assert.equal(totalMoves(s), 0);
  assert.equal(totalStars(s), 0);
  for (let i = 0; i < 3; i += 1) {
    s = solve(s);
    if (i < 2) s = nextBoard(s, seeded(i + 1));
  }
  assert.equal(s.status, 'won');
  assert.equal(totalMoves(s), 6 + 8 + 12);
  assert.equal(totalStars(s), 9);
});

test('the record strings exist in both languages', () => {
  assert.equal(es.game.newRecord, '¡Nuevo récord!');
  assert.equal(en.game.newRecord, 'New record!');
  for (const { game } of [es, en]) assert.ok(game.best?.length > 0);
});
