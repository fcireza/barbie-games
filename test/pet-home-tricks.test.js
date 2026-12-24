// The ball thrown with the finger (S7) and the three tricks (S8). Written before the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRICKS, PRACTICES, LEARN_HEARTS, tricksOf, practise, trickShow } from '../src/game/pet-home/tricks.js';
import { flingOf, stepBall, stepFetch, throwBall, WEAK_SPEED, MAX_SPEED, FETCH_MAX_S } from '../src/game/pet-home/ball.js';
import { newPet, adopt, act, advance } from '../src/game/pet-home/logic.js';
import { createSave, parseSave, sanitize, KEY } from '../src/game/pet-home/save.js';
import { layout, controlsOf, hitTarget, floorRect, trickLayout, hitTricks, shopLayout, decorRects, W, H, ROOMS } from '../src/game/pet-home/view.js';
import { poseFor, poseTransform, artSprite, mouthOffset, POSES, createRig } from '../src/game/pet-home/rig.js';
import { createBehavior, callTo, stepBehavior, poseHint, TROT_SPEED, FETCH_SPEED } from '../src/game/pet-home/behavior.js';
import * as strings from '../src/game/pet-home/strings.js';
import { HEARTS_MAX, NEEDS } from '../src/game/pet-home/data.js';

const NOON = Date.UTC(2026, 0, 5, 15, 0, 0);
const opts = { tzMin: -180 };
const pet = (over = {}) => ({ ...newPet({ dog: 'barbie', now: NOON, ...opts }), ...over });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const never = () => 0.99; // no funny try
const always = () => 0; // the first funny try
const freeze = (o) => { Object.values(o).forEach((v) => typeof v === 'object' && v && freeze(v)); return Object.freeze(o); };

// ---- tricks.js ----
test('tricks: sit, paw and spin, learnt after 5 practices; an older save reads as zeros', () => {
  assert.deepEqual([TRICKS, PRACTICES, LEARN_HEARTS], [['sit', 'paw', 'spin'], 5, 3]);
  assert.deepEqual(tricksOf(pet()), { sit: 0, paw: 0, spin: 0 });
  assert.deepEqual(tricksOf({ tricks: { sit: 2.7, paw: 99, spin: -1, roll: 4 } }), { sit: 2, paw: 5, spin: 0 });
  assert.deepEqual(tricksOf({ tricks: [1, 2] }), { sit: 0, paw: 0, spin: 0 });
});

test('tricks: practising counts, never changes needs or cooldowns, and never mutates its input', () => {
  const s = freeze(pet({ cooldowns: { play: NOON } }));
  const r = practise(s, 'sit', never);
  assert.deepEqual([r.ok, r.reason, r.count, r.learnt, r.act], [true, null, 1, false, 'sit']);
  assert.deepEqual(r.state.tricks, { sit: 1, paw: 0, spin: 0 });
  assert.deepEqual([r.state.needs, r.state.cooldowns, r.state.hearts, r.state.stats], [s.needs, s.cooldowns, s.hearts, s.stats]);
});

test('tricks: while learning she sometimes does something else, and the practice still counts', () => {
  const r = practise(pet(), 'paw', always);
  assert.ok(['tilt', 'flop', 'hop'].includes(r.act), r.act);
  assert.equal(r.count, 1);
});

test('tricks: the fifth practice learns it (she does it) and gives 3 hearts once; learnt, she always does it', () => {
  let s = pet({ hearts: 1, tricks: { sit: 4, paw: 0, spin: 0 } });
  const r = practise(s, 'sit', always);
  assert.deepEqual([r.count, r.learnt, r.act, r.state.hearts], [5, true, 'sit', 4]);
  s = r.state;
  const again = practise(s, 'sit', always);
  assert.deepEqual([again.ok, again.count, again.learnt, again.act, again.state.hearts], [true, 5, false, 'sit', 4]);
  assert.equal(again.state, s, 'nothing to change');
  assert.equal(practise(pet({ hearts: HEARTS_MAX, tricks: { sit: 4, paw: 0, spin: 0 } }), 'sit', never).state.hearts, HEARTS_MAX);
});

test('tricks: asleep and unknown tricks are refused and change nothing', () => {
  const s = pet({ asleep: true });
  for (const [state, id, reason] of [[s, 'sit', 'asleep'], [pet(), 'roll', 'unknown']]) {
    const r = practise(state, id, never);
    assert.deepEqual([r.ok, r.reason, r.learnt], [false, reason, false]);
    assert.equal(r.state, state);
  }
});

test('tricks: each is shown with its pose; reduced motion holds a still one', () => {
  const at = (what, age, reduced = false) => trickShow(what, age, reduced).pose;
  assert.deepEqual([at('sit', 0.2), at('sit', 1.5)], ['stand', 'happy'], 'she stands and then sits');
  assert.deepEqual([at('paw', 0.1), at('paw', 1.5)], ['idle', 'paw']);
  assert.deepEqual([at('spin', 0.1), at('spin', 1), trickShow('spin', 9).pose], ['stand', 'spin', 'happy']);
  assert.deepEqual([at('tilt', 1), at('flop', 1), at('hop', 1)], ['beg', 'rest', 'play']);
  for (const what of [...TRICKS, 'tilt', 'flop', 'hop']) {
    const still = [0.1, 0.9, 1.9].map((a) => JSON.stringify([at(what, a, true), trickShow(what, a, true).t]));
    assert.equal(new Set(still).size, 1, `${what} does not move`);
    assert.ok(trickShow(what, 0, false).dur > 1 && trickShow(what, 0, true).dur > 0.5, what);
  }
});

// ---- the save ----
test('save: tricks are optional and additive, VERSION stays 1, and they belong to the pet', () => {
  const st = memory();
  const save = createSave(st);
  save.save(pet({ tricks: { sit: 5, paw: 2, spin: 0 } }));
  assert.deepEqual(parseSave(st.getItem(KEY), NOON).tricks, { sit: 5, paw: 2, spin: 0 });
  assert.equal(JSON.parse(st.getItem(KEY)).v, 1);
  const old = sanitize({ v: 1, dog: 'lula', needs: {} }, NOON);
  assert.equal('tricks' in old, false);
  assert.deepEqual(tricksOf(old), { sit: 0, paw: 0, spin: 0 });
  assert.equal('tricks' in sanitize({ v: 1, needs: {}, tricks: 'x' }, NOON), false);
  assert.equal('tricks' in adopt(pet({ tricks: { sit: 5, paw: 5, spin: 5 } }), 'milo', NOON, opts), false);
  assert.equal('tricks' in save.reset('milo', NOON), false);
  const fed = act(pet({ needs: { food: 10, play: 10, sleep: 90, clean: 90, love: 90 }, tricks: { sit: 3, paw: 0, spin: 0 } }), 'feed', NOON, opts).state;
  assert.deepEqual(advance(fed, NOON + 1000, opts).state.tricks, { sit: 3, paw: 0, spin: 0 }, 'care keeps them');
});

// ---- ball.js ----
const BOX = { x0: 300, x1: 900, y0: 120, y1: 440 };
const settle = (b, dt = 1 / 60) => {
  let steps = 0;
  while (!b.rest) {
    b = stepBall(b, dt, BOX);
    assert.ok(b.x >= BOX.x0 && b.x <= BOX.x1 && b.y >= BOX.y0 - 1e-9 && b.y <= BOX.y1 + 1e-9, `left the stage ${JSON.stringify(b)}`);
    assert.ok((steps += 1) * dt < 12, 'it never stops');
  }
  return b;
};

test('ball: the throw has the speed of the finger; a finger that stopped before letting go only drops it', () => {
  const samples = [{ x: 500, y: 300, t: 1 }, { x: 540, y: 280, t: 1.05 }, { x: 580, y: 260, t: 1.1 }];
  const v = flingOf(samples, 1.1);
  assert.ok(Math.abs(v.vx - 800) < 1e-6 && Math.abs(v.vy + 400) < 1e-6, JSON.stringify(v));
  assert.deepEqual(flingOf(samples, 1.6), { vx: 0, vy: 0 }, 'held still, then let go');
  assert.deepEqual(flingOf([{ x: 0, y: 0, t: 1 }, { x: WEAK_SPEED * 0.05, y: 0, t: 1.1 }], 1.1), { vx: 0, vy: 0 });
  assert.deepEqual(flingOf([], 1), { vx: 0, vy: 0 });
  const fast = flingOf([{ x: 0, y: 0, t: 1 }, { x: 4000, y: -3000, t: 1.01 }], 1.01);
  assert.ok(Math.abs(Math.hypot(fast.vx, fast.vy) - MAX_SPEED) < 1e-6);
});

test('ball: it flies, bounces on the floor and walls, never leaves the stage and rolls to a stop', () => {
  for (const [vx, vy] of [[1800, -1200], [-1800, -1800], [0, 0], [30, 1800], [700, 0], [-5, -600]]) {
    for (const dt of [1 / 60, 0.05]) {
      const end = settle({ x: 600, y: 200, vx, vy, rest: false }, dt);
      assert.equal(end.y, BOX.y1);
      assert.deepEqual([end.vx, end.vy], [0, 0]);
    }
  }
  const drop = settle({ x: 600, y: 200, vx: 0, vy: 0, rest: false });
  assert.equal(drop.x, 600, 'a weak let-go drops it where it is');
  assert.equal(settle({ x: -50, y: 900, vx: NaN, vy: 0, rest: false }).x, BOX.x0, 'a wild start is brought inside');
});

const HOME = { x: 850, y: 440 };
const MOUTH = { x: 400, y: 380 };
const run = (g, arrived, dt = 0.05) => stepFetch(g, dt, { box: BOX, arrived, mouth: MOUTH, home: HOME });

test('ball: fly, she runs to it, carries it in her mouth, puts it back in its place', () => {
  let g = throwBall({ x: 600, y: 300 }, { vx: 200, vy: -100 });
  assert.equal(g.phase, 'fly');
  for (let i = 0; g.phase === 'fly' && i < 400; i += 1) g = run(g, false);
  assert.equal(g.phase, 'chase');
  g = run(g, false);
  assert.equal(g.phase, 'chase', 'still running to it');
  g = run(g, true);
  assert.equal(g.phase, 'carry');
  g = run(g, false);
  assert.deepEqual([g.x, g.y], [MOUTH.x, MOUTH.y], 'at her mouth');
  g = run(g, true);
  assert.equal(g.phase, 'drop');
  for (let i = 0; g && i < 40; i += 1) g = run(g, false);
  assert.equal(g, null, 'the game is over: the ball is at its place');
});

test('ball: a pet that never gets there cannot leave the ball stuck', () => {
  let g = throwBall({ x: 600, y: 300 }, { vx: 0, vy: 0 });
  let time = 0;
  while (g) { g = run(g, false); time += 0.05; assert.ok(time < 3 * FETCH_MAX_S, 'stuck'); }
});

// ---- behavior.js, rig.js ----
test('behaviour: she runs for the ball faster than she trots, and a called pet still trots', () => {
  assert.ok(FETCH_SPEED > TROT_SPEED);
  const ctx = { room: 'sala', needs: { play: 90 }, objects: { home: { x: 0.5, y: 1 }, ball: { x: 1, y: 1 } }, floor: { w: 400, h: 40 } };
  const from = createBehavior({ x: 0.1, y: 1 });
  const move = (b) => stepBehavior(b, 0.1, ctx, never).x - 0.1;
  const run = callTo(from, { x: 0.9, y: 1 }, ctx, 'fetch');
  assert.equal(run.state, 'fetch');
  assert.equal(poseHint(run), 'walk');
  assert.ok(move(run) > move(callTo(from, { x: 0.9, y: 1 }, ctx)) * 1.5);
  assert.equal(callTo(from, { x: 0.9, y: 1 }, ctx).state, 'follow');
  let b = run;
  for (let i = 0; i < 40; i += 1) b = stepBehavior(b, 0.1, ctx, never);
  assert.notEqual(b.state, 'fetch', 'she arrived');
});

test('rig: stand, paw and spin come from new cells; the spin goes all the way round', () => {
  for (const pose of ['stand', 'paw', 'spin']) assert.ok(POSES.includes(pose), pose);
  assert.equal(artSprite('stand', 1), 'stand');
  assert.equal(artSprite('paw', 1), 'paw');
  const names = new Set();
  for (let t = 0; t < 1.2; t += 0.02) names.add(artSprite('spin', t));
  assert.deepEqual([...names], ['stand', 'turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6', 'turn7']);
  assert.equal(artSprite('spin', 0, { reduced: true }), artSprite('spin', 0.5, { reduced: true }));
  assert.equal(poseFor({ mood: 'contenta' }, 1), 'idle', 'the moods are as before');
  for (const pose of ['stand', 'paw', 'spin']) assert.deepEqual(poseTransform(pose, 0.3, { reduced: true }), poseTransform(pose, 9, { reduced: true }));
});

test('rig: every pet has the cells, what she wears knows the back views, and the mouth is in front of her', async () => {
  for (const dog of ['barbie', 'lula', 'milo', 'michi', 'chapo']) {
    const { ART } = await import(`../src/game/pets/${dog}-art.js`);
    for (const name of ['stand', 'paw', 'turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6', 'turn7']) assert.ok(ART.poses[name], `${dog} ${name}`);
    assert.ok(ART.poses.turn4.front < 0 && ART.poses.turn1.front > 0.5 && ART.poses.idle.front === undefined, dog);
    const cells = Object.values(ART.poses).map((p) => p.cell);
    assert.equal(new Set(cells).size, cells.length);
    for (const [x, y, side] of Object.values(ART.bows)) assert.ok(Math.floor(y / ART.cell) * ART.cols + Math.floor(x / ART.cell) > Math.max(...cells) && side > 0, 'the bows have their own cell');
    const right = mouthOffset(dog, 0, { stage: 'adulta' }, 90);
    const left = mouthOffset(dog, 0, { stage: 'adulta', facing: -1 }, 90);
    assert.ok(right.x > 20 && left.x < -20 && right.y < -40, `${dog} ${JSON.stringify([right, left])}`);
  }
});

test('rig: from behind, nothing of the face is painted and the wings cover the back', async () => {
  const { paintSheet } = await import('../src/game/pets/sheet.js');
  const calls = (name) => {
    const log = [];
    const g = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (...args) => { log.push([k, ...args]); }), set: () => true });
    paintSheet(g, 'barbie', 'sheet', name, { bow: 'pink', wings: 'gold', collar: 'bell', accessory: 'glasses' }, 400);
    return log;
  };
  const front = calls('stand');
  const back = calls('turn4');
  const sheetAt = (log) => log.findIndex((c) => c[0] === 'drawImage' && c[1] === 'sheet');
  assert.ok(back.filter((c) => c[0] === 'transform').length < front.filter((c) => c[0] === 'transform').length, 'no face wear');
  assert.ok(back.slice(sheetAt(back) + 1).filter((c) => c[0] === 'fill').length > 0, 'wings over the back');
  assert.equal(front.slice(0, sheetAt(front)).some((c) => c[0] === 'fill'), true, 'in front they stay behind her');
});

test('rig: the trick poses draw on the factory dog too, before the sheet arrives', () => {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 1 }) : () => {}), set: () => true });
  const rig = createRig({ makeCanvas: () => ({ getContext: () => ctx }) });
  for (const pose of ['stand', 'paw', 'spin']) rig.drawPet(ctx, { dog: 'milo', pose, t: 0.4 }, 300, 400, 90);
});

// ---- view.js ----
const SWEEP = [];
for (const ts of [44, 60, 118]) for (const right of [960, 940, 850, 840, 580, 576]) for (const bottom of [0, 20, 28]) for (const gift of [false, true]) SWEEP.push({ ts, right, bottom, gift, room: 'sala' });
const overlap = (a, b) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
const tag = (s) => JSON.stringify(s);
const inStage = (r, l, s) => r.x >= l.stage.x - 1e-9 && r.x + r.w <= s.right + 1e-9 && r.y >= l.stage.y - 1e-9 && r.y + r.h <= H - s.bottom + 1e-9;

test('layout: the treat jar is only in the Sala, big enough, and covers no other control, the hearts, the needs or the status', () => {
  for (const room of ROOMS.slice(1)) assert.equal(layout({ ts: 44, right: 940, room }).jar, null);
  for (const s of SWEEP) {
    const l = layout(s);
    assert.ok(l.jar && l.jar.w >= s.ts && l.jar.h >= s.ts, tag(s));
    assert.ok(inStage(l.jar, l, s), `jar outside ${tag(s)}`);
    for (const c of controlsOf(l)) if (c.id !== 'jar') assert.ok(!overlap(l.jar, c), `jar over ${c.id} ${tag(s)}`);
    for (const r of [l.hearts, l.panel, l.hint, l.status, l.toast]) assert.ok(!overlap(l.jar, r), `jar over the HUD ${tag(s)}`);
    for (const x of [l.pet.home, l.pet.near]) assert.ok(!overlap(l.jar, { x: x - 0.95 * l.pet.r, y: l.pet.rect.y, w: 1.9 * l.pet.r, h: l.pet.rect.h }), `pet over the jar ${tag(s)}`);
    assert.ok(l.pet.r >= 28, tag(s));
    assert.equal(hitTarget(l, { x: l.jar.x + l.jar.w / 2, y: l.jar.y + l.jar.h / 2 }), 'jar');
    const f = floorRect(l);
    assert.ok(f.w > 0 && f.y + f.h <= l.floorY, tag(s));
    for (const r of Object.values(decorRects(l))) if (r !== decorRects(l)['sala:rug']) assert.ok(!overlap(r, l.jar), `a prop under the jar ${tag(s)}`);
  }
  const wide = layout({ ts: 44, right: 940 });
  assert.ok(wide.jar.x === wide.stage.x && wide.jar.y + wide.jar.h === wide.floorY, 'on the floor, on the free left side');
  assert.equal(wide.pet.r, 130, 'and she is as big as before');
});

test('layout: the three trick buttons are at least ts, inside the stage, apart, and off the hearts, needs and status', () => {
  for (const s of SWEEP) {
    const l = layout(s);
    const tl = trickLayout(l);
    assert.deepEqual(tl.items.map((c) => c.id), ['trick:sit', 'trick:paw', 'trick:spin']);
    for (const c of tl.items) {
      assert.ok(c.w >= s.ts - 1e-9 && c.h >= s.ts - 1e-9, `${c.id} ${c.w}x${c.h} ${tag(s)}`);
      assert.ok(inStage(c, l, s), `${c.id} outside ${tag(s)}`);
      for (const r of [l.hearts, l.panel, l.hint, l.status, ...l.rooms]) assert.ok(!overlap(c, r), `${c.id} covers the HUD ${tag(s)}`);
      assert.equal(hitTricks(tl, { x: c.x + c.w / 2, y: c.y + c.h / 2 }), c.id);
    }
    tl.items.forEach((a, i) => tl.items.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), tag(s))));
  }
  const tl = trickLayout(layout({ ts: 44, right: 940 }));
  assert.equal(hitTricks(tl, { x: 5, y: 500 }), null);
  assert.equal(hitTricks(tl, null), null);
  assert.ok(shopLayout(layout({ ts: 44, right: 940 })).panel.w > 0 && W === 960);
});

// ---- strings ----
test('strings: the tricks in both languages, and the help tells how to throw and how to ask', () => {
  for (const lang of [strings.es.game, strings.en.game]) {
    assert.deepEqual(Object.keys(lang.tricks.names), TRICKS);
    for (const k of ['jar', 'practice', 'funny', 'learnt', 'hint', 'hintTouch']) assert.ok(lang.tricks[k], k);
    assert.match(lang.tricks.hint, /1.*2.*3/);
  }
  assert.match(strings.es.controlsTouch, /arrastrá la pelota/i);
  assert.match(strings.es.controlsTouch, /frasco/i);
  assert.match(strings.en.controlsTouch, /drag the ball/i);
  assert.match(strings.en.controlsTouch, /jar/i);
  assert.match(strings.es.controls, /1, 2 y 3/);
  assert.match(strings.en.controls, /1, 2 and 3/);
  assert.match(strings.es.howTo, /truco/i);
  assert.match(strings.en.howTo, /trick/i);
  assert.equal(NEEDS.length, 5);
});
