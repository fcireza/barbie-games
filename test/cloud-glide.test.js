import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  W, H, DOG_X, DOG_R, GAP, COL_W, STAGES, STAGE_LENGTH, MAX_HEARTS, INVULN, STAR_POINTS,
  createGame, startGame, nextStage, step, isPaused, setPaused,
  RISE_MIN_HOLD, isRising, feedbackEvents, squashFor, rightPanelWidth,
} from '../src/game/cloud-glide/logic.js';

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const playing = (over = {}) => ({ ...startGame(createGame({ random: () => 0.5 }), 'lula'), waiting: false, ...over });
const none = { rise: false, pause: false };
const rise = { rise: true, pause: false };

test('a new game waits on the dog pick screen with 3 hearts and the stored best', () => {
  const s = createGame({ random: () => 0.5, best: 70 });
  assert.equal(s.status, 'select');
  assert.equal(s.hearts, MAX_HEARTS);
  assert.equal(MAX_HEARTS, 3);
  assert.equal(s.best, 70);
  const p = startGame(s, 'lula');
  assert.equal(p.status, 'playing');
  assert.equal(p.dog, 'lula');
  assert.equal(p.stage, 0);
  assert.equal(p.score, 0);
  assert.equal(startGame(s, 'nobody').dog, 'barbie');
});

test('holding rise lifts the dog and releasing makes it sink', () => {
  let s = playing({ y: 300, vy: 0 });
  for (let i = 0; i < 4; i++) s = step(s, rise, 0.05);
  assert.ok(s.y < 300, 'rose');
  const top = s.y;
  for (let i = 0; i < 16; i++) s = step(s, none, 0.05);
  assert.ok(s.y > top, 'sank');
});

test('a run hovers until the first press: nothing moves and no heart is lost while the player reads the hint', () => {
  let s = startGame(createGame({ random: () => 0.5 }), 'milo');
  assert.equal(s.waiting, true);
  for (let i = 0; i < 400; i++) s = step(s, none, 0.05); // 20 seconds
  assert.equal(s.y, H / 2);
  assert.equal(s.distance, 0);
  assert.equal(s.hearts, MAX_HEARTS);
  assert.deepEqual(s.columns, []);
  const p = setPaused(s, true);
  assert.equal(p.status, 'paused');
  assert.equal(setPaused(p, false).waiting, true, 'resuming still waits');
  s = step(s, rise, 0.05);
  assert.equal(s.waiting, false);
  assert.ok(s.y < H / 2 && s.distance > 0, 'the first press starts the flight and lifts the dog');
  assert.equal(step(s, none, 0.05).waiting, false, 'letting go does not go back to hovering');
});

test('every stage starts hovering again', () => {
  const s = nextStage(playing({ status: 'stageComplete', stage: 0 }));
  assert.equal(s.waiting, true);
  assert.equal(s.y, H / 2);
});

test('columns scroll in from the right with a gap that fits inside the screen', () => {
  let s = playing({ y: 270 });
  for (let i = 0; i < 40; i++) s = step({ ...s, y: 270, vy: 0 }, none, 0.05);
  assert.ok(s.columns.length >= 1);
  const c = s.columns[0];
  assert.equal(c.gapH, STAGES[0].gap);
  assert.ok(c.gapY - c.gapH / 2 > 0 && c.gapY + c.gapH / 2 < H);
  const x0 = c.x;
  s = step({ ...s, y: 270, vy: 0 }, none, 0.05);
  assert.ok(s.columns.find((k) => k.id === c.id).x < x0);
  assert.ok(s.columns.every((k) => k.x + COL_W > 0), 'off-screen columns are dropped');
});

test('a star floats in the gap and collecting it adds points once', () => {
  const col = { id: 1, x: DOG_X - COL_W / 2, gapY: 270, gapH: GAP, star: { taken: false } };
  let s = playing({ y: 270, vy: 0, columns: [col], nextId: 2 });
  s = step(s, none, 0.001);
  assert.equal(s.score, STAR_POINTS);
  assert.equal(s.columns[0].star.taken, true);
  s = step({ ...s, y: 270, vy: 0 }, none, 0.001);
  assert.equal(s.score, STAR_POINTS);
  assert.equal(s.hearts, 3);
});

test('hitting a column costs a heart and grants a short invulnerability', () => {
  const col = { id: 1, x: DOG_X - COL_W / 2, gapY: 100, gapH: GAP, star: { taken: true } };
  let s = playing({ y: 400, vy: 0, columns: [col], nextId: 2 });
  s = step(s, none, 0.01);
  assert.equal(s.hearts, 2);
  assert.ok(s.invuln > 0 && s.invuln <= INVULN);
  s = step({ ...s, y: 400, vy: 0 }, none, 0.01);
  assert.equal(s.hearts, 2, 'no second hit while invulnerable');
  s = step({ ...s, y: 400, vy: 0, invuln: 0 }, none, 0.01);
  assert.equal(s.hearts, 1, 'hit again once invulnerability ends');
});

test('touching the top or bottom edge costs a heart and keeps the dog on screen', () => {
  let s = step(playing({ y: DOG_R - 5, vy: -100 }), none, 0.01);
  assert.equal(s.hearts, 2);
  assert.ok(s.y >= DOG_R);
  s = step(playing({ y: H - DOG_R + 5, vy: 100 }), none, 0.01);
  assert.equal(s.hearts, 2);
  assert.ok(s.y <= H - DOG_R);
});

test('speed rises across the three stages (dawn, afternoon, night)', () => {
  assert.equal(STAGES.length, 3);
  assert.deepEqual(STAGES.map((g) => g.id), ['dawn', 'afternoon', 'night']);
  assert.ok(STAGES[0].speed < STAGES[1].speed && STAGES[1].speed < STAGES[2].speed);
  const a = step(playing({ y: 270, vy: 0 }), none, 0.05);
  const b = step(playing({ y: 270, vy: 0, stage: 1 }), none, 0.05);
  assert.ok(b.distance > a.distance);
});

test('the gaps close stage by stage: dawn is the widest and night keeps the original gap', () => {
  assert.ok(STAGES[0].gap > STAGES[1].gap && STAGES[1].gap > STAGES[2].gap);
  assert.equal(STAGES[2].gap, GAP);
  for (const [stage, { gap }] of STAGES.entries()) assert.equal(step(playing({ stage }), none, 0.01).columns[0].gapH, gap);
});

test('a finished stage gives one heart back, never more than the maximum', () => {
  assert.equal(nextStage(playing({ status: 'stageComplete', hearts: 1 })).hearts, 2);
  assert.equal(nextStage(playing({ status: 'stageComplete', hearts: MAX_HEARTS })).hearts, MAX_HEARTS);
});

test('finishing stage 1 or 2 shows stage-complete and nextStage continues', () => {
  let s = step(playing({ y: 270, vy: 0, distance: STAGE_LENGTH - 0.1 }), none, 0.05);
  assert.equal(s.status, 'stageComplete');
  assert.equal(s.stage, 0);
  s = nextStage(s);
  assert.equal(s.status, 'playing');
  assert.equal(s.stage, 1);
  assert.equal(s.distance, 0);
  assert.deepEqual(s.columns, []);
  assert.equal(nextStage(playing()).status, 'playing', 'only applies after stage-complete');
});

test('reaching the end of stage 3 wins and updates the best score', () => {
  const s = step(playing({ y: 270, vy: 0, stage: 2, distance: STAGE_LENGTH - 0.1, score: 120, best: 50 }), none, 0.05);
  assert.equal(s.status, 'won');
  assert.equal(s.best, 120);
});

test('losing the last heart ends the game and keeps a higher saved best', () => {
  const s = step(playing({ y: 5, vy: -50, hearts: 1, score: 30, best: 90 }), none, 0.01);
  assert.equal(s.hearts, 0);
  assert.equal(s.status, 'gameover');
  assert.equal(s.best, 90);
});

test('pause toggles and freezes the world', () => {
  const s = playing({ y: 270, vy: 0 });
  const p = step(s, { rise: false, pause: true }, 0.05);
  assert.equal(p.status, 'paused');
  const f = step(p, rise, 1);
  assert.deepEqual(f, p);
  assert.equal(step(p, { rise: false, pause: true }, 0.05).status, 'playing');
});

test('the same random sequence gives the same run', () => {
  const run = (seed) => {
    let s = startGame(createGame({ random: seeded(seed) }), 'barbie');
    for (let i = 0; i < 200; i++) s = step(s, i % 7 < 3 ? rise : none, 0.03);
    const { random, ...rest } = s;
    return rest;
  };
  assert.deepEqual(run(7), run(7));
  assert.notDeepEqual(run(7).columns, run(8).columns);
});

test('step ignores states that are not playing and does not mutate its input', () => {
  const sel = createGame({ random: () => 0.5 });
  assert.deepEqual(step(sel, rise, 0.05), sel);
  const s = playing({ y: 270, vy: 0 });
  const copy = JSON.stringify(s);
  step(s, rise, 0.05);
  assert.equal(JSON.stringify(s), copy);
  assert.equal(W, 960);
});

const GAP_HITBOX = 0.8;

test('any dog the factory knows is accepted; unknown ids fall back to Barbie', () => {
  const s = createGame({ random: () => 0.5 });
  for (const id of ['barbie', 'lula', 'milo']) assert.equal(startGame(s, id).dog, id);
  assert.equal(startGame(s, 'rufo').dog, 'barbie', 'creatures are not dogs');
});

test('Milo flies with a double radius and a taller gap with the same clearance as the small dogs', () => {
  const gapOf = (dog) => {
    let s = { ...startGame(createGame({ random: () => 0.5 }), dog), waiting: false };
    for (let i = 0; i < 40; i++) s = step({ ...s, y: 270, vy: 0 }, none, 0.05);
    return s.columns[0];
  };
  const milo = gapOf('milo');
  assert.equal(milo.gapH, STAGES[0].gap + 2 * DOG_R * GAP_HITBOX);
  assert.ok(milo.gapY - milo.gapH / 2 > 0 && milo.gapY + milo.gapH / 2 < H);
  assert.equal(gapOf('barbie').gapH, STAGES[0].gap);
  assert.equal(gapOf('lula').gapH, STAGES[0].gap);
  const clearance = (gapH, r) => gapH - 2 * r * GAP_HITBOX;
  assert.ok(Math.abs(clearance(milo.gapH, DOG_R * 2) - clearance(STAGES[0].gap, DOG_R)) < 1e-9);
});

test('Milo hits the column and the screen edges with the scaled radius', () => {
  const miloAt = (over) => ({ ...startGame(createGame({ random: () => 0.5 }), 'milo'), waiting: false, ...over });
  const R = DOG_R * 2;
  let s = step(miloAt({ y: R - 5, vy: -100 }), none, 0.01);
  assert.equal(s.hearts, 2);
  assert.ok(s.y >= R);
  s = step(miloAt({ y: H - R + 5, vy: 100 }), none, 0.01);
  assert.equal(s.hearts, 2);
  assert.ok(s.y <= H - R);
  // Between Barbie's limit and Milo's the small dog is free and Milo is not.
  assert.equal(step(playing({ y: DOG_R + 5, vy: 0 }), none, 0.001).hearts, 3);
  assert.equal(step(miloAt({ y: DOG_R + 5, vy: 0 }), none, 0.001).hearts, 2);
  // A column edge 40px beyond Barbie's hitbox still touches Milo's.
  const col = { id: 1, x: DOG_X - COL_W / 2, gapY: 270, gapH: GAP, star: { taken: true } };
  const edge = 270 + GAP / 2 - DOG_R * GAP_HITBOX - 10;
  assert.equal(step(playing({ y: edge, vy: 0, columns: [col], nextId: 2 }), none, 0.001).hearts, 3);
  assert.equal(step(miloAt({ y: edge, vy: 0, columns: [col], nextId: 2 }), none, 0.001).hearts, 2);
});

test('page pause: pauses a running game, resumes it, and is a no-op on select and game over', () => {
  const s = playing();
  assert.equal(isPaused(s), false);
  const p = setPaused(s, true);
  assert.equal(p.status, 'paused');
  assert.equal(isPaused(p), true);
  assert.equal(setPaused(p, true), p);
  assert.equal(setPaused(p, false).status, 'playing');
  assert.equal(setPaused(s, false), s);
  for (const status of ['select', 'gameover', 'won', 'stageComplete']) {
    const idle = playing({ status });
    assert.equal(setPaused(idle, true), idle, status);
    assert.equal(isPaused(idle), false, status);
  }
});

test('a tap shorter than a frame still lifts the dog for a minimum hold, a held key rises as long as it is held', () => {
  assert.equal(isRising({ held: true, sinceDown: 5 }), true);
  assert.equal(isRising({ held: false, sinceDown: RISE_MIN_HOLD / 2 }), true, 'released within the minimum hold');
  assert.equal(isRising({ held: false, sinceDown: RISE_MIN_HOLD }), false);
  assert.equal(isRising({ held: false, sinceDown: Infinity }), false, 'no press yet or input cleared');
});

test('feedbackEvents reports a hit and the stars taken between two steps, and nothing otherwise', () => {
  const before = playing({ y: 100 });
  assert.deepEqual(feedbackEvents(before, step(before, none, 1 / 60)), { hit: false, stars: 0 });
  const edge = step(playing({ y: 10 }), none, 1 / 60);
  assert.deepEqual(feedbackEvents(playing({ y: 10 }), edge), { hit: true, stars: 0 });
  const withStar = playing({ columns: [{ id: 1, x: DOG_X - 38, gapY: H / 2, gapH: 200, star: { taken: false } }], y: H / 2 });
  const got = step(withStar, none, 1 / 60);
  assert.deepEqual(feedbackEvents(withStar, got), { hit: false, stars: 1 });
  assert.deepEqual(feedbackEvents(got, got), { hit: false, stars: 0 });
});

test('feedbackEvents ignores a new run: restarting resets hearts and score without being a hit', () => {
  const over = { ...playing(), status: 'gameover', hearts: 0, score: 50 };
  assert.deepEqual(feedbackEvents(over, playing()), { hit: false, stars: 0 });
});

test('squashFor stretches along the vertical speed, keeps the area, and softens when asked', () => {
  assert.deepEqual(squashFor(0), { sx: 1, sy: 1 });
  const fast = squashFor(380);
  assert.ok(fast.sy > 1 && fast.sx < 1);
  assert.ok(Math.abs(fast.sx * fast.sy - 1) < 1e-9);
  assert.deepEqual(squashFor(-380), fast, 'rising and sinking at the same speed look alike');
  const soft = squashFor(380, true);
  assert.ok(soft.sy > 1 && soft.sy < fast.sy);
  assert.deepEqual(squashFor(9999), fast, 'clamped at the maximum speed');
  assert.deepEqual(squashFor(NaN), { sx: 1, sy: 1 });
});

test('the stage panel shrinks to stay clear of the page buttons and never below a readable width', () => {
  assert.equal(rightPanelWidth(0), 280);
  assert.ok(rightPanelWidth(120) <= 280 && rightPanelWidth(120) >= 200);
  assert.equal(rightPanelWidth(384), 200);
  assert.ok(W - 16 - 384 - rightPanelWidth(384) >= 346, 'never overlaps the score panel');
});

import { es as cgEs, en as cgEn } from '../src/game/cloud-glide/strings.js';
import { hintFor } from '../src/game/input-mode.js';

const keyWordsOnly = /\b(enter|esc|space|espacio|arrows?|flechas?|wasd)\b|\bP\b|\bA\/D\b|[←→↑↓]/;

test('every Cloud Glide *Touch string exists in es and en and names no key', () => {
  const keys = ['pickHint', 'riseHint', 'nextHint', 'againHint'];
  for (const [name, game] of [['es', cgEs.game], ['en', cgEn.game]]) {
    for (const k of keys) {
      assert.ok(game[`${k}Touch`], `${name}.${k}Touch missing`);
      assert.doesNotMatch(game[`${k}Touch`], keyWordsOnly, `${name}.${k}Touch names a key`);
      assert.match(hintFor(game, k, true), /^(Tocá|Mantené|Tap|Hold)/);
      assert.equal(hintFor(game, k, false), game[k]);
    }
    for (const [k, v] of Object.entries(game)) if (k.endsWith('Touch')) assert.ok(keys.includes(k.slice(0, -5)), `${k} has no plain twin`);
  }
});

// ---- S5 / S6 / S7 (games-loop unit A): end screens, sounds, records ----
import { isEndScreen, soundCues, isNewRecord } from '../src/game/cloud-glide/logic.js';

test('isEndScreen is true for stage complete, won and game over only', () => {
  for (const status of ['stageComplete', 'won', 'gameover']) assert.equal(isEndScreen(status), true, status);
  for (const status of ['select', 'playing', 'paused']) assert.equal(isEndScreen(status), false, status);
});

test('soundCues: choosing a dog is a pick', () => {
  const before = createGame({ random: () => 0.5 });
  assert.deepEqual(soundCues(before, startGame(before, 'lula'), 3), { cues: [{ name: 'pick' }], streak: 0 });
});

test('soundCues: a star is a collect at the streak so far; a hit ends the streak', () => {
  const before = playing({ y: 270 });
  const star = { ...before, score: before.score + STAR_POINTS };
  assert.deepEqual(soundCues(before, star, 2), { cues: [{ name: 'collect', streak: 2 }], streak: 3 });
  const hit = { ...before, hearts: before.hearts - 1 };
  assert.deepEqual(soundCues(before, hit, 4), { cues: [{ name: 'hit' }], streak: 0 });
  assert.deepEqual(soundCues(before, { ...hit, score: before.score + STAR_POINTS }, 4), { cues: [{ name: 'hit' }], streak: 0 });
});

test('soundCues: a run or stage that ends plays only the end sound; a record replaces it', () => {
  const before = playing({ hearts: 1 });
  const lost = { ...before, hearts: 0, status: 'gameover' };
  assert.deepEqual(soundCues(before, lost, 1).cues, [{ name: 'lose' }]);
  assert.deepEqual(soundCues(before, { ...lost, score: 10 }, 1).cues, [{ name: 'lose' }]);
  assert.deepEqual(soundCues(before, { ...before, status: 'stageComplete', score: 10 }, 1).cues, [{ name: 'stage' }]);
  assert.deepEqual(soundCues(before, { ...before, status: 'won', score: 10 }, 1).cues, [{ name: 'win' }]);
  assert.deepEqual(soundCues(before, { ...before, status: 'won' }, 1, true).cues, [{ name: 'record' }]);
});

test('soundCues: nothing for a quiet frame, a pause, the next stage, a restart or the menu', () => {
  const live = playing();
  assert.deepEqual(soundCues(live, { ...live }, 5), { cues: [], streak: 5 });
  assert.deepEqual(soundCues(live, { ...live, status: 'paused' }, 5).cues, []);
  const done = { ...live, status: 'stageComplete' };
  assert.deepEqual(soundCues(done, nextStage(done), 5).cues, []);
  const scored = { ...live, score: 50 };
  assert.deepEqual(soundCues(scored, startGame(scored, 'lula'), 5), { cues: [], streak: 0 });
  assert.deepEqual(soundCues(scored, createGame({ random: () => 0.5 }), 5), { cues: [], streak: 0 });
});

test('isNewRecord: only a run that beats a best above zero', () => {
  assert.equal(isNewRecord(70, 80), true);
  assert.equal(isNewRecord(70, 70), false);
  assert.equal(isNewRecord(70, 10), false);
  assert.equal(isNewRecord(0, 80), false);
});

test('Cloud Glide says "new record" in es and en', () => {
  assert.equal(cgEs.game.newRecord, '¡Nuevo récord!');
  assert.equal(cgEn.game.newRecord, 'New record!');
});
