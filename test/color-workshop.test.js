import test from 'node:test';
import assert from 'node:assert/strict';
import { es as stringsEs, en as stringsEn } from '../src/game/color-workshop/strings.js';
import {
  RECIPES, STRIPE_ORDER, STRIPES, createGame, addDrop, mixBowl, emptyBowl, pauseGame, resumeGame, matchRecipe, mixedColor, starsFor, currentTarget,
  MAX_DROPS, POTS, cueOf, nextStreak, mixHint, approach, blendHex, touchSize, pickPot, changePupRect, hitChangePup, potBadge,
} from '../src/game/color-workshop/logic.js';

const pour = (state, pots) => pots.reduce((s, p) => addDrop(s, p), state);
const orders = (list) => {
  if (list.length <= 1) return [list];
  const out = [];
  list.forEach((x, i) => {
    for (const rest of orders([...list.slice(0, i), ...list.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
};

test('recipes are the seven rainbow colors in order', () => {
  assert.deepEqual(STRIPE_ORDER, ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet']);
  assert.equal(STRIPES, 7);
  assert.deepEqual(RECIPES, {
    red: { red: 1 },
    orange: { red: 1, yellow: 1 },
    yellow: { yellow: 1 },
    green: { yellow: 1, blue: 1 },
    blue: { blue: 1 },
    indigo: { blue: 2, red: 1 },
    violet: { red: 1, blue: 1 },
  });
});

test('every recipe matches in any drop order', () => {
  for (const [id, recipe] of Object.entries(RECIPES)) {
    const drops = Object.entries(recipe).flatMap(([pot, n]) => Array(n).fill(pot));
    for (const order of orders(drops)) {
      assert.equal(matchRecipe(pour(createGame(), order).bowl), id, `${id} via ${order}`);
    }
  }
});

test('extra or missing drops do not match', () => {
  assert.equal(matchRecipe(pour(createGame(), ['red', 'red']).bowl), null);
  assert.equal(matchRecipe(pour(createGame(), ['blue', 'red', 'red']).bowl), null);
  assert.equal(matchRecipe(pour(createGame(), ['blue']).bowl), 'blue');
  assert.equal(matchRecipe(pour(createGame(), ['blue', 'blue']).bowl), null);
  assert.equal(matchRecipe(createGame().bowl), null);
});

test('targets follow rainbow order and a match adds the next stripe', () => {
  let s = createGame();
  for (const id of STRIPE_ORDER.slice(0, 6)) {
    assert.equal(currentTarget(s), id);
    const drops = Object.entries(RECIPES[id]).flatMap(([pot, n]) => Array(n).fill(pot));
    s = mixBowl(pour(s, drops));
    assert.equal(s.lastResult, 'match');
    assert.deepEqual(s.bowl, { red: 0, yellow: 0, blue: 0 });
  }
  assert.equal(s.stripes, 6);
  assert.equal(s.status, 'playing');
  assert.equal(currentTarget(s), 'violet');
});

test('a recipe that is not the current target is a mismatch', () => {
  const s = mixBowl(pour(createGame(), ['yellow']));
  assert.equal(s.lastResult, 'mismatch');
  assert.equal(s.stripes, 0);
});

test('mismatch empties the bowl and counts a mistake', () => {
  const s = mixBowl(pour(createGame(), ['blue', 'blue']));
  assert.equal(s.lastResult, 'mismatch');
  assert.equal(s.mistakes, 1);
  assert.deepEqual(s.bowl, { red: 0, yellow: 0, blue: 0 });
  assert.equal(s.stripes, 0);
});

test('empty clears the bowl without a mistake', () => {
  const s = emptyBowl(pour(createGame(), ['red', 'blue']));
  assert.deepEqual(s.bowl, { red: 0, yellow: 0, blue: 0 });
  assert.equal(s.mistakes, 0);
});

test('mixing an empty bowl does nothing', () => {
  const s = createGame();
  assert.deepEqual(mixBowl(s), s);
});

test('seven stripes win and further input is ignored', () => {
  let s = createGame();
  for (const id of STRIPE_ORDER) {
    s = mixBowl(pour(s, Object.entries(RECIPES[id]).flatMap(([pot, n]) => Array(n).fill(pot))));
  }
  assert.equal(s.stripes, 7);
  assert.equal(s.status, 'won');
  assert.equal(currentTarget(s), null);
  assert.deepEqual(addDrop(s, 'red'), s);
});

test('stars: 3 for 0 mistakes, 2 for 1-2, 1 for more', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(starsFor), [3, 2, 2, 1, 1]);
});

test('bowl color is the recipe color for a recipe and a blend otherwise', () => {
  assert.equal(mixedColor(createGame().bowl), null);
  const red = mixedColor(pour(createGame(), ['red']).bowl);
  const violet = mixedColor(pour(createGame(), ['red', 'blue']).bowl);
  const yellow = mixedColor(pour(createGame(), ['yellow']).bowl);
  assert.match(red, /^#[0-9a-f]{6}$/i);
  assert.notEqual(red, violet);
  assert.notEqual(red, yellow);
  const odd = mixedColor(pour(createGame(), ['red', 'red']).bowl);
  assert.match(odd, /^#[0-9a-f]{6}$/i);
});

test('drops are capped and unknown pots ignored', () => {
  let s = pour(createGame(), Array(20).fill('red'));
  assert.ok(s.bowl.red < 20);
  assert.deepEqual(addDrop(createGame(), 'green'), createGame());
});

test('game strings carry no per-dog name keys (names come from the character definitions)', () => {
  for (const { game } of [stringsEs, stringsEn]) for (const id of ['barbie', 'lula', 'milo']) assert.equal(Object.hasOwn(game, id), false, id);
});

test('pause toggles a running game and a paused game ignores the inputs that change the run', () => {
  const dropped = addDrop(createGame(), 'red');
  const paused = pauseGame(dropped);
  assert.equal(paused.paused, true);
  assert.equal(pauseGame(paused), paused);
  for (const next of [addDrop(paused, 'blue'), mixBowl(paused), emptyBowl(paused)]) assert.equal(next, paused);
  const resumed = resumeGame(paused);
  assert.equal(resumed.paused, false);
  assert.equal(resumeGame(resumed), resumed);
  assert.deepEqual(addDrop(resumed, 'blue').bowl, { red: 1, yellow: 0, blue: 1 });
});

test('pause is a no-op when the level is finished', () => {
  const won = { ...createGame(), status: 'won' };
  assert.equal(pauseGame(won), won);
});

// ---- Polish rules (game-polish T18) ----
test('every level is solvable: each recipe is distinct, fits the bowl and a perfect run wins with no mistakes', () => {
  const keys = STRIPE_ORDER.map((id) => POTS.map((p) => RECIPES[id][p] ?? 0).join(','));
  assert.equal(new Set(keys).size, STRIPES);
  let s = createGame();
  for (const id of STRIPE_ORDER) {
    const drops = POTS.flatMap((p) => Array(RECIPES[id][p] ?? 0).fill(p));
    assert.ok(drops.length >= 1 && drops.length <= MAX_DROPS, id);
    s = mixBowl(pour(s, drops));
    assert.equal(s.lastResult, 'match', id);
  }
  assert.equal(s.status, 'won');
  assert.equal(s.mistakes, 0);
});

test('mixHint names the first missing paint, else the first extra one, else nothing', () => {
  assert.deepEqual(mixHint({ red: 1, yellow: 0, blue: 0 }, 'orange'), { kind: 'missing', pot: 'yellow', n: 1 });
  assert.deepEqual(mixHint({ red: 1, yellow: 0, blue: 1 }, 'indigo'), { kind: 'missing', pot: 'blue', n: 1 });
  assert.deepEqual(mixHint({ red: 2, yellow: 0, blue: 0 }, 'red'), { kind: 'extra', pot: 'red', n: 1 });
  assert.equal(mixHint({ red: 1, yellow: 0, blue: 0 }, 'red'), null);
  assert.equal(mixHint({ red: 1, yellow: 0, blue: 0 }, null), null);
});

test('approach eases toward the target without overshooting and settles exactly', () => {
  const a = approach(0, 10, 0.016, 12);
  assert.ok(a > 0 && a < 10);
  assert.ok(approach(a, 10, 0.016, 12) > a);
  assert.equal(approach(9.9999, 10, 0.016, 12), 10);
  assert.equal(approach(5, 5, 0.016, 12), 5);
  assert.equal(approach(3, 10, 0, 12), 3);
});

test('blendHex mixes two colors by t and clamps t', () => {
  assert.equal(blendHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(blendHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(blendHex('#ff0000', '#0000ff', 0.5), '#800080');
  assert.equal(blendHex('#ff0000', '#0000ff', 7), '#0000ff');
  assert.equal(blendHex('#ff0000', '#0000ff', -3), '#ff0000');
});

test('touchSize grows a target to 44 CSS pixels on small screens and never shrinks it', () => {
  assert.equal(touchSize(50, 0.375), 44 / 0.375);
  assert.equal(touchSize(50, 1), 50);
  assert.equal(touchSize(50, 0), 50);
});

test('pickPot chooses the nearest paint pot within reach', () => {
  const pots = { red: { x: 100, y: 100 }, yellow: { x: 200, y: 100 }, blue: { x: 300, y: 100 } };
  assert.equal(pickPot({ x: 190, y: 100 }, pots, 120), 'yellow');
  assert.equal(pickPot({ x: 140, y: 100 }, pots, 120), 'red');
  assert.equal(pickPot({ x: 100, y: 400 }, pots, 120), null);
});

test('the new feedback strings exist in both languages', () => {
  for (const { game } of [stringsEs, stringsEn]) for (const key of ['wrongMissing', 'wrongExtra']) assert.ok(game[key]?.includes('{n}') && game[key].includes('{pot}'), key);
});

// ---- touch: no key names on a phone, and a way to change the pup ----
const KEY_NAMES = /\b(Enter|Esc|Escape|Space|Espacio|WASD)\b|flechas|arrows|\b1 2 3\b|[←→↑↓]/i;
const KEY_LETTERS = /\b[PEM]\b/;
const touchKeys = (game) => Object.keys(game).filter((k) => k.endsWith('Touch')).sort();

test('touch strings exist in es and en, replace every text that names a key, and name no key', () => {
  assert.deepEqual(touchKeys(stringsEs.game), touchKeys(stringsEn.game));
  for (const key of ['pickHint', 'keysHint', 'again']) assert.ok(touchKeys(stringsEs.game).includes(`${key}Touch`), key);
  for (const { game } of [stringsEs, stringsEn]) {
    for (const key of touchKeys(game)) {
      assert.ok(game[key].length > 0, key);
      assert.equal(/\b(Enter|Esc|Escape|Space|Espacio|WASD)\b|flechas|arrows|\b1 2 3\b|[←→↑↓]/i.test(game[key]), false, `${key}: ${game[key]}`);
      assert.equal(KEY_LETTERS.test(game[key]), false, `${key}: ${game[key]}`);
    }
    assert.ok(game.changePup.length > 0);
    assert.equal(KEY_NAMES.test(game.changePup), false);
  }
});

test('the change-pup button shows on the play and result screens only, with a 44 CSS px hit area', () => {
  assert.equal(changePupRect('select'), null);
  for (const screen of ['play', 'won']) {
    const r = changePupRect(screen);
    assert.ok(r.w > 0 && r.h > 0, screen);
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    assert.equal(hitChangePup(screen, c, 1), true, screen);
    assert.equal(hitChangePup(screen, { x: r.x + r.w + 40, y: c.y }, 1), false, screen);
    // on a phone (0.375 CSS px per unit) the area grows to 44 CSS px high and wide, around the same center
    assert.equal(hitChangePup(screen, { x: c.x, y: c.y + (44 / 0.375) / 2 - 1 }, 0.375), true, screen);
    assert.equal(hitChangePup(screen, { x: c.x + (44 / 0.375) / 2 - 1, y: c.y }, 0.375), true, screen);
    assert.equal(hitChangePup(screen, { x: c.x, y: c.y + (44 / 0.375) / 2 + 2 }, 0.375), false, screen);
  }
  assert.equal(hitChangePup('select', { x: 100, y: 100 }, 1), false);
});

test('the change-pup button covers no paint pot, no bowl and no Mix or Empty button', () => {
  const r = changePupRect('play');
  assert.ok(r.x >= 580, 'sits in the right panel, clear of the workshop (pots end at x 506)');
  assert.ok(r.y + r.h <= 90, 'above the bridge');
});

test('the pot key badge shows on a keyboard and is hidden on touch', () => {
  assert.deepEqual(POTS.map((p) => potBadge(p, false)), ['1', '2', '3']);
  for (const p of POTS) assert.equal(potBadge(p, true), null);
});

// ---- S5-S7, S11: sounds follow what the rules report; records; text ----
test('cueOf reports step on a drop and on emptying a bowl with paint, nothing on blocked or idle input', () => {
  const s = createGame();
  const dropped = addDrop(s, 'red');
  assert.equal(cueOf(s, dropped), 'step');
  assert.equal(cueOf(dropped, emptyBowl(dropped)), 'step');
  assert.equal(cueOf(s, emptyBowl(s)), null, 'an empty bowl emptied is no change');
  assert.equal(cueOf(s, addDrop(s, 'green')), null);
  const full = pour(s, Array(MAX_DROPS).fill('red'));
  assert.equal(cueOf(full, addDrop(full, 'red')), null);
  const paused = pauseGame(dropped);
  assert.equal(cueOf(paused, addDrop(paused, 'blue')), null);
  assert.equal(cueOf(s, mixBowl(s)), null, 'mixing an empty bowl does nothing');
});

test('cueOf reports match on a right mix, miss on a wrong one and win on the last stripe, never two at once', () => {
  const s = createGame();
  assert.equal(cueOf(pour(s, ['red']), mixBowl(pour(s, ['red']))), 'match');
  assert.equal(cueOf(pour(s, ['blue']), mixBowl(pour(s, ['blue']))), 'miss');
  let last = createGame();
  for (const id of STRIPE_ORDER.slice(0, 6)) last = mixBowl(pour(last, POTS.flatMap((p) => Array(RECIPES[id][p] ?? 0).fill(p))));
  const ready = pour(last, ['red', 'blue']);
  assert.equal(cueOf(ready, mixBowl(ready)), 'win');
  const wrongLast = pour(last, ['red']);
  assert.equal(cueOf(wrongLast, mixBowl(wrongLast)), 'miss');
});

test('the match streak grows with right mixes and a wrong one starts it over', () => {
  assert.equal(nextStreak(0, 'match'), 1);
  assert.equal(nextStreak(2, 'match'), 3);
  assert.equal(nextStreak(2, 'win'), 3);
  assert.equal(nextStreak(3, 'miss'), 0);
  assert.equal(nextStreak(3, 'step'), 3);
  assert.equal(nextStreak(3, null), 3);
});

test('the record strings exist in both languages', () => {
  assert.equal(stringsEs.game.newRecord, '¡Nuevo récord!');
  assert.equal(stringsEn.game.newRecord, 'New record!');
  for (const { game } of [stringsEs, stringsEn]) assert.ok(game.best?.length > 0);
});
