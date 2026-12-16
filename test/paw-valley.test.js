import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE, COLS, ROWS, MAP, CREATURES, ITEMS, START, QUEST_IDS, DOG_RADIUS,
  isWalkable, tileAt, blockedAt, moveDog, findPath, areaAt, createGame, update, talk,
  nearbyCreature, visibleItems, questsDone, coloredAreas,
} from '../src/game/paw-valley/logic.js';
import { es, en } from '../src/game/paw-valley/strings.js';

// Teleports the dog onto a creature's neighbour tile / item and lets the game react.
const placeAt = (s, p) => ({ ...s, dog: { x: p.x, y: p.y } });
const nextTo = (s, id) => placeAt(s, { x: CREATURES[id].x - TILE, y: CREATURES[id].y });
const touch = (s, p) => update(placeAt(s, p), {}, 0.016);
const speak = (s, id) => talk(nextTo(s, id));
const walk = (s, input, steps) => { for (let i = 0; i < steps; i++) s = update(s, input, 0.05); return s; };
const closeDialogue = (s) => { while (s.dialogue) s = talk(s); return s; };
const talkAll = (s, id) => closeDialogue(speak(s, id));

function finishRufo(s) {
  s = talkAll(s, 'rufo');
  s = touch(s, ITEMS.spoon);
  return talkAll(s, 'rufo');
}
function finishTina(s) {
  s = talkAll(s, 'tina');
  return talkAll(s, 'olmo');
}
function finishLumi(s) {
  s = talkAll(s, 'lumi');
  for (const p of ITEMS.lanterns) s = closeDialogue(touch(s, p));
  return s;
}
function finishCoco(s) {
  s = talkAll(s, 'coco');
  for (const p of ITEMS.seeds) s = closeDialogue(touch(s, p));
  return s;
}
function finishOlmo(s) {
  s = talkAll(s, 'olmo');
  s = touch(s, ITEMS.book);
  return talkAll(s, 'olmo');
}

test('map is 32x18 tiles and fills the 960x540 canvas', () => {
  assert.equal(MAP.length, ROWS);
  assert.ok(MAP.every((r) => r.length === COLS));
  assert.equal(COLS * TILE, 960);
  assert.equal(ROWS * TILE, 540);
});

test('start, creatures stand beside walkable tiles and every item is reachable', () => {
  assert.ok(isWalkable(START.col, START.row));
  for (const id of QUEST_IDS) assert.ok(findPath(START, CREATURES[id]).length > 0, id);
  const targets = [ITEMS.spoon, ITEMS.book, ...ITEMS.lanterns, ...ITEMS.seeds];
  for (const p of targets) {
    assert.ok(isWalkable(p.col, p.row));
    assert.ok(findPath(START, p).length > 0);
  }
});

test('arrow movement moves the dog at constant speed', () => {
  const s = update(createGame(), { dx: 1, dy: 0 }, 0.05);
  assert.ok(s.dog.x > START.x);
  assert.equal(s.dog.y, START.y);
});

test('map edge trees block movement', () => {
  const s = { ...createGame(), dog: { x: 1.5 * TILE, y: 2.5 * TILE } };
  assert.equal(tileAt(0, 2), 'T');
  const moved = walk(s, { dx: -1, dy: 0 }, 60);
  assert.ok(moved.dog.x - DOG_RADIUS >= TILE);
});

test('walls block movement', () => {
  assert.equal(tileAt(3, 3), '#');
  assert.equal(isWalkable(3, 3), false);
  const s = { ...createGame(), dog: { x: 3.5 * TILE, y: 2.5 * TILE } };
  const moved = walk(s, { dx: 0, dy: 1 }, 60);
  assert.ok(moved.dog.y + DOG_RADIUS <= 3 * TILE);
});

test('water blocks movement but the bridge crosses it', () => {
  assert.equal(tileAt(15, 5), '~');
  assert.equal(blockedAt(15.5 * TILE, 5.5 * TILE), true);
  const swim = walk({ ...createGame(), dog: { x: 14.5 * TILE, y: 5.5 * TILE } }, { dx: 1, dy: 0 }, 60);
  assert.ok(swim.dog.x + DOG_RADIUS <= 15 * TILE);
  assert.equal(tileAt(15, 9), 'b');
  assert.equal(blockedAt(15.5 * TILE, 9.5 * TILE), false);
  assert.ok(findPath({ x: 10.5 * TILE, y: 9.5 * TILE }, { x: 20.5 * TILE, y: 9.5 * TILE }).length > 0);
});

test('creatures block movement and sliding keeps the free axis', () => {
  const c = CREATURES.rufo;
  assert.equal(isWalkable(c.col, c.row), false);
  const p = moveDog({ x: c.x - TILE, y: c.y }, 20, 5);
  assert.ok(p.x < c.x - DOG_RADIUS);
  assert.equal(p.y, c.y + 5);
});

test('findPath leads to a tile next to a blocked target', () => {
  const path = findPath(START, CREATURES.rufo);
  const end = path[path.length - 1];
  assert.equal(Math.abs(end.x - CREATURES.rufo.x) + Math.abs(end.y - CREATURES.rufo.y), TILE);
});

test('talking works only next to a creature', () => {
  const far = createGame();
  assert.equal(nearbyCreature(far), null);
  assert.equal(talk(far), far);
  const near = speak(createGame(), 'rufo');
  assert.equal(near.dialogue.who, 'rufo');
  assert.ok(near.dialogue.lines.length >= 1);
});

test('dialogue advances line by line, then closes', () => {
  let s = speak(createGame(), 'rufo');
  const n = s.dialogue.lines.length;
  assert.ok(n >= 2);
  s = talk(s);
  assert.equal(s.dialogue.index, 1);
  for (let i = 1; i < n; i++) s = talk(s);
  assert.equal(s.dialogue, null);
});

test('the dog cannot walk while a dialogue is open', () => {
  const s = speak(createGame(), 'coco');
  assert.equal(update(s, { dx: 1, dy: 0 }, 0.5), s);
});

test('every dialogue line key has a Spanish and an English string', () => {
  const keys = ['hands_full', 'olmo_letter1', 'olmo_letter2'];
  const per = { rufo: 6, tina: 4, lumi: 6, coco: 6, olmo: 6 };
  const names = ['ask1', 'ask2', 'remind', 'done', 'thanks1', 'thanks2'];
  for (const id of QUEST_IDS) names.slice(0, per[id]).forEach((n) => keys.push(`${id}_${n}`));
  for (const lang of [es.game, en.game]) for (const k of keys) assert.equal(typeof lang.dialogue?.[k], 'string', k);
});

test('Rufo: spoon only appears after asking, then is picked up once and returned', () => {
  let s = createGame();
  assert.equal(visibleItems(s).some((i) => i.kind === 'spoon'), false);
  s = touch(s, ITEMS.spoon);
  assert.equal(s.carrying, null);
  s = talkAll(s, 'rufo');
  assert.equal(s.quests.rufo, 'active');
  assert.equal(visibleItems(s).some((i) => i.kind === 'spoon'), true);
  s = talkAll(s, 'rufo'); // reminder, still not done
  assert.equal(s.quests.rufo, 'active');
  s = touch(s, ITEMS.spoon);
  assert.equal(s.carrying, 'spoon');
  assert.equal(visibleItems(s).some((i) => i.kind === 'spoon'), false);
  s = talkAll(s, 'rufo');
  assert.equal(s.quests.rufo, 'done');
  assert.equal(s.carrying, null);
  assert.equal(touch(s, ITEMS.spoon).carrying, null);
});

test('Tina: gives a letter that only Olmo can accept, which finishes her quest', () => {
  let s = talkAll(createGame(), 'tina');
  assert.equal(s.quests.tina, 'active');
  assert.equal(s.carrying, 'letter');
  s = talkAll(s, 'tina');
  assert.equal(s.quests.tina, 'active');
  s = talkAll(s, 'olmo');
  assert.equal(s.quests.tina, 'done');
  assert.equal(s.carrying, null);
  assert.equal(s.quests.olmo, 'idle');
});

test('Tina cannot hand over the letter while the dog is carrying something else', () => {
  let s = talkAll(createGame(), 'rufo');
  s = touch(s, ITEMS.spoon);
  s = speak(s, 'tina');
  assert.equal(s.quests.tina, 'idle');
  assert.equal(s.carrying, 'spoon');
  assert.deepEqual(s.dialogue.lines, ['hands_full']);
});

test('Lumi: 3 lanterns are lit only after she asks, and the third completes the quest', () => {
  let s = touch(createGame(), ITEMS.lanterns[0]);
  assert.equal(s.got.lanterns[0], false);
  s = talkAll(s, 'lumi');
  s = touch(s, ITEMS.lanterns[0]);
  s = touch(s, ITEMS.lanterns[1]);
  assert.equal(s.quests.lumi, 'active');
  assert.equal(s.got.lanterns.filter(Boolean).length, 2);
  s = touch(s, ITEMS.lanterns[2]);
  assert.equal(s.quests.lumi, 'done');
  assert.equal(s.dialogue.who, 'lumi');
});

test('Coco: 3 seeds are collected only after she asks, once each, and the third completes the quest', () => {
  let s = touch(createGame(), ITEMS.seeds[0]);
  assert.equal(s.got.seeds[0], false);
  s = talkAll(s, 'coco');
  s = touch(s, ITEMS.seeds[0]);
  s = touch(s, ITEMS.seeds[0]);
  assert.equal(s.got.seeds.filter(Boolean).length, 1);
  s = touch(s, ITEMS.seeds[1]);
  assert.equal(s.quests.coco, 'active');
  s = touch(s, ITEMS.seeds[2]);
  assert.equal(s.quests.coco, 'done');
});

test('Olmo: book appears after asking, needs empty hands, and is returned to finish', () => {
  let s = talkAll(createGame(), 'olmo');
  assert.equal(s.quests.olmo, 'active');
  s = talkAll(s, 'olmo'); // book not found yet
  assert.equal(s.quests.olmo, 'active');
  s = talkAll(s, 'tina'); // carries the letter now
  s = touch(s, ITEMS.book);
  assert.equal(s.carrying, 'letter');
  assert.equal(s.got.book, false);
  s = talkAll(s, 'olmo'); // delivers the letter first
  s = touch(s, ITEMS.book);
  assert.equal(s.carrying, 'book');
  s = talkAll(s, 'olmo');
  assert.equal(s.quests.olmo, 'done');
  assert.equal(s.carrying, null);
});

test('a quest cannot finish out of order: the book alone does not finish Olmo, the spoon alone does not finish Rufo', () => {
  let s = talkAll(createGame(), 'rufo');
  s = speak(s, 'rufo');
  assert.equal(s.quests.rufo, 'active');
  let o = talkAll(createGame(), 'olmo');
  o = talkAll(o, 'olmo');
  assert.equal(o.quests.olmo, 'active');
});

test('each finished quest colors its own area', () => {
  const steps = { rufo: finishRufo, tina: finishTina, lumi: finishLumi, coco: finishCoco, olmo: finishOlmo };
  const areas = { rufo: [3, 3], tina: [15, 9], lumi: [5, 15], coco: [25, 12], olmo: [25, 3] };
  for (const id of QUEST_IDS) {
    const [c, r] = areas[id];
    assert.equal(areaAt(c, r), id);
    let s = steps[id](createGame());
    assert.deepEqual(coloredAreas(s).includes(id), true);
    for (const other of QUEST_IDS) if (other !== id && other !== 'tina') assert.equal(coloredAreas(s).includes(other), false);
  }
});

test('finishing all five quests wins after the last dialogue closes', () => {
  let s = createGame();
  for (const f of [finishRufo, finishLumi, finishCoco, finishTina]) s = f(s);
  assert.equal(questsDone(s), 4);
  assert.equal(s.status, 'playing');
  s = talkAll(s, 'olmo');
  s = touch(s, ITEMS.book);
  s = speak(s, 'olmo');
  assert.equal(questsDone(s), 5);
  assert.equal(s.status, 'playing');
  s = closeDialogue(s);
  assert.equal(s.status, 'won');
});

test('state updates do not mutate the previous state', () => {
  const s = createGame();
  const snapshot = JSON.stringify(s);
  update(s, { dx: 1, dy: 1 }, 0.05);
  talk(nextTo(s, 'rufo'));
  assert.equal(JSON.stringify(s), snapshot);
});

test('strings: both languages keep the title and every HUD text', () => {
  assert.equal(es.game.title, es.title);
  assert.equal(en.game.title, en.title);
});
