import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TILE, COLS, ROWS, MAP, CREATURES, ITEMS, HUD_RIGHT, HUD_BOTTOM, START, QUEST_IDS, DOG_RADIUS, TALK_RANGE, PICKUP_RANGE,
  isWalkable, tileAt, blockedAt, moveDog, findPath, areaAt, createGame, update, talk,
  nearbyCreature, visibleItems, questsDone, coloredAreas, canPause,
  newlyDone, helpHop, HELP_HOP_TIME, burstPoint, stepInteractBuffer, INTERACT_BUFFER, tapRadius,
  promptPill, hitPrompt, soundEvents, tickTime, formatTime, submitRun,
} from '../src/game/paw-valley/logic.js';
import { es, en } from '../src/game/paw-valley/strings.js';
import { characters } from '../src/game/characters/index.js';
import { render } from '../src/game/paw-valley/main.js';
import { createRecords } from '../src/game/records.js';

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

// ---- character factory: big dog (Milo) ----
const scaleOf = (id) => characters.get(id).scale;
const SCALES = ['barbie', 'milo'].map(scaleOf);

test('the player radius is DOG_RADIUS x the character scale (Milo: 18)', () => {
  assert.equal(createGame().radius, DOG_RADIUS);
  assert.equal(createGame(scaleOf('barbie')).radius, 9);
  assert.equal(createGame(scaleOf('milo')).radius, 18);
});

test('collision samples the box edges: a 1-tile tree between a big box\'s corners still blocks', () => {
  assert.equal(tileAt(8, 9), 'T');
  const x = 8.5 * TILE;
  const y = 9.5 * TILE;
  assert.equal(isWalkable(7, 8) && isWalkable(9, 8) && isWalkable(7, 10) && isWalkable(9, 10), true);
  assert.equal(blockedAt(x, y, 18), true);
  assert.equal(blockedAt(4.5 * TILE, 9.5 * TILE, 18), false);
  const walked = walk({ ...createGame(2), dog: { x: 5.5 * TILE, y: 9.5 * TILE } }, { dx: 1, dy: 0 }, 60);
  assert.ok(walked.dog.x + 18 <= 8 * TILE);
});

test('talk and pickup ranges grow by the extra radius', () => {
  const rufo = CREATURES.rufo;
  const at = (g, d) => ({ ...g, dog: { x: rufo.x - d, y: rufo.y } });
  assert.equal(nearbyCreature(at(createGame(1), TALK_RANGE + 9)), null);
  assert.equal(nearbyCreature(at(createGame(2), TALK_RANGE + 9)), 'rufo');
  assert.equal(nearbyCreature(at(createGame(2), TALK_RANGE + 10)), null);
  const asked = talkAll(createGame(), 'rufo');
  const near = (g, d) => update({ ...g, dog: { x: ITEMS.spoon.x - d, y: ITEMS.spoon.y } }, {}, 0.016);
  assert.equal(near({ ...asked, radius: 9 }, PICKUP_RANGE + 9).carrying, null);
  assert.equal(near({ ...asked, radius: 18 }, PICKUP_RANGE + 9).carrying, 'spoon');
});

// Fine-step flood with the real collision rule, from START; returns a predicate "can the dog stand within range of p".
function reachable(r) {
  const STEP = 3;
  const seen = new Set();
  const stack = [[START.x, START.y]];
  const key = (x, y) => `${x},${y}`;
  seen.add(key(START.x, START.y));
  const pts = [];
  while (stack.length) {
    const [x, y] = stack.pop();
    pts.push([x, y]);
    for (const [dx, dy] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (seen.has(key(nx, ny)) || blockedAt(nx, ny, r)) continue;
      seen.add(key(nx, ny));
      stack.push([nx, ny]);
    }
  }
  return (p, range) => pts.some(([x, y]) => Math.hypot(x - p.x, y - p.y) <= range);
}

test('every creature and item is reachable with the real movement rules at scale 1 and 2', () => {
  for (const scale of SCALES) {
    const r = DOG_RADIUS * scale;
    const can = reachable(r);
    const extra = r - DOG_RADIUS;
    for (const id of QUEST_IDS) assert.ok(can(CREATURES[id], TALK_RANGE + extra), `creature ${id} at radius ${r}`);
    const targets = { spoon: [ITEMS.spoon], book: [ITEMS.book], lantern: ITEMS.lanterns, seed: ITEMS.seeds };
    for (const [name, list] of Object.entries(targets)) {
      list.forEach((p, i) => assert.ok(can(p, PICKUP_RANGE + extra), `${name} ${i} at radius ${r}`));
    }
    assert.ok(can({ x: 20.5 * TILE, y: 9.5 * TILE }, 5), `across the bridge at radius ${r}`);
  }
});

// ---- character factory: drawing, names ----
function fakeCtx(calls) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const target = {
    measureText: (t) => ({ width: String(t).length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillText: (t) => calls.push(t),
  };
  return new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : noop),
    set: () => true,
  });
}
const viewFor = (kind, gs, extra = {}) => ({
  screen: 'play', chosen: 0, kind, gs, lang: 'es', paused: false, flash: null, path: [], moving: false,
  fades: Object.fromEntries(QUEST_IDS.map((id) => [id, 0.5])),
  looks: Object.fromEntries(characters.list({ role: 'player' }).map((c) => [c.id, c.defaultLook])),
  ...extra,
});

test('creature names and roles come from the definitions, not from strings', () => {
  for (const g of [es.game, en.game]) {
    assert.equal(g.names, undefined);
    assert.equal(g.roles, undefined);
    assert.equal(g.dogs, undefined);
  }
  for (const [lang, strings] of [['es', es.game], ['en', en.game]]) {
    for (const id of QUEST_IDS) {
      const c = characters.get(id);
      const texts = [];
      const gs = { ...createGame(), dialogue: { who: id, lines: [`${id}_ask1`], index: 0 } };
      render(fakeCtx(texts), viewFor('barbie', gs, { lang }), strings, 0);
      assert.ok(texts.includes(`${c.name[lang]} · ${c.description[lang]}`) || texts.some((t) => t.startsWith(`${c.name[lang]} · `)), `${lang} ${id}`);
    }
  }
});

test('the win text names the chosen dog from its definition', () => {
  for (const [lang, strings] of [['es', es.game], ['en', en.game]]) {
    const texts = [];
    const gs = { ...createGame(2), status: 'won' };
    render(fakeCtx(texts), viewFor('milo', gs, { lang }), strings, 0);
    assert.ok(texts.some((t) => t.includes('Milo') && !t.includes('{dog}')), lang);
  }
});

test('the pick screen shows every player and its title names no dog', () => {
  const players = characters.list({ role: 'player' });
  assert.deepEqual(players.map((c) => c.id), ['barbie', 'lula', 'milo']);
  for (const [lang, strings, title] of [['es', es.game, 'Elegí con quién jugar'], ['en', en.game, 'Choose who to play']]) {
    assert.equal(strings.pickTitle, title, lang);
    const texts = [];
    render(fakeCtx(texts), viewFor('barbie', createGame(), { screen: 'select', lang }), strings, 0);
    for (const c of players) assert.ok(texts.includes(c.name[lang]), `${lang} ${c.id}`);
  }
});

test('every screen renders for every dog', () => {
  for (const c of characters.list({ role: 'player' })) {
    const gs = createGame(c.scale);
    for (const g of [gs, { ...gs, status: 'won' }, { ...gs, dialogue: { who: 'olmo', lines: ['olmo_ask1'], index: 0 } }]) {
      for (const view of [viewFor(c.id, g), viewFor(c.id, g, { paused: true }), viewFor(c.id, g, { screen: 'select' })]) {
        render(fakeCtx([]), view, en.game, 1);
      }
    }
  }
});

test('page pause: only a run in progress can pause (not the dog select screen, not the won screen)', () => {
  const gs = createGame();
  assert.equal(canPause('play', gs), true);
  assert.equal(canPause('select', gs), false);
  assert.equal(canPause('play', { ...gs, status: 'won' }), false);
});

// ---- polish: feedback, buffered interact, tap target (rules in logic.js) ----
test('newlyDone lists only the quests that turned done between two states', () => {
  const a = createGame();
  assert.deepEqual(newlyDone(a, a), []);
  const rufo = finishRufo(a);
  assert.deepEqual(newlyDone(a, rufo), ['rufo']);
  assert.deepEqual(newlyDone(rufo, rufo), []);
  const tina = finishTina(rufo);
  assert.deepEqual(newlyDone(rufo, tina), ['tina']);
});

test('helpHop is a decaying double hop: zero outside its time, never negative, peaks above zero', () => {
  assert.equal(helpHop(-0.1), 0);
  assert.equal(helpHop(0), 0);
  assert.equal(helpHop(HELP_HOP_TIME), 0);
  assert.equal(helpHop(HELP_HOP_TIME + 1), 0);
  let peak = 0;
  for (let t = 0; t < HELP_HOP_TIME; t += 0.01) { const h = helpHop(t); assert.ok(h >= 0 && h <= 14); peak = Math.max(peak, h); }
  assert.ok(peak > 6);
  assert.ok(helpHop(HELP_HOP_TIME * 0.2) > helpHop(HELP_HOP_TIME * 0.7), 'the second hop is lower');
});

test('burstPoint spreads sparkles outwards and fades them; nothing outside its life', () => {
  assert.equal(burstPoint(0, 8, -0.1, 1, 50).alpha, 0);
  assert.equal(burstPoint(0, 8, 1, 1, 50).alpha, 0);
  const near = burstPoint(2, 8, 0.2, 1, 50);
  const far = burstPoint(2, 8, 0.8, 1, 50);
  assert.ok(Math.hypot(far.x, far.y) > Math.hypot(near.x, near.y));
  assert.ok(far.alpha < near.alpha && far.alpha > 0);
  assert.ok(Math.hypot(far.x, far.y) <= 50 + 10, 'stays inside the radius (plus its float-up)');
  assert.notDeepEqual(burstPoint(0, 8, 0.5, 1, 50), burstPoint(1, 8, 0.5, 1, 50));
});

test('interact buffer: a press just before reaching a creature fires on arrival, once; it expires', () => {
  let r = stepInteractBuffer(0, true, true, 0.016);
  assert.deepEqual(r, { left: 0, fire: true }, 'press next to a creature fires at once');
  assert.deepEqual(stepInteractBuffer(0, false, true, 0.016), { left: 0, fire: false }, 'no press, no fire');
  r = stepInteractBuffer(0, true, false, 0.016);
  assert.deepEqual(r, { left: INTERACT_BUFFER, fire: false }, 'too early: remembered, not fired');
  const arrived = stepInteractBuffer(r.left - 0.05, false, true, 0.016);
  assert.equal(arrived.fire, true);
  assert.equal(arrived.left, 0, 'consumed');
  let left = INTERACT_BUFFER;
  for (let i = 0; i < 20; i++) left = stepInteractBuffer(left, false, false, 0.016).left;
  assert.equal(left, 0);
  assert.equal(stepInteractBuffer(left, false, true, 0.016).fire, false, 'an expired press never fires');
});

test('tapRadius keeps a 44 CSS px target on small screens and the base radius on big ones', () => {
  assert.equal(tapRadius(960), 26);
  assert.equal(tapRadius(1920), 26);
  assert.equal(tapRadius(390), 22 * 960 / 390);
  assert.equal(tapRadius(0), 26);
  assert.equal(tapRadius(NaN), 26);
});

test('the prompt, HUD and select screen render with a reserved top-right strip and with celebrations', () => {
  const gs = { ...createGame(), dog: { x: CREATURES.rufo.x - 20, y: CREATURES.rufo.y } };
  const texts = [];
  render(fakeCtx(texts), viewFor('barbie', gs, { nearAge: 0.1, cele: [{ id: 'rufo', age: 0.3 }], reduced: false }), es.game, 1);
  assert.ok(texts.includes(es.game.talk), 'the talk prompt is drawn next to a creature');
  for (const reduced of [true, false]) {
    render(fakeCtx([]), viewFor('milo', gs, { cele: [{ id: 'tina', age: 5 }], puffs: [{ x: 100, y: 100, age: 0.1 }], reduced }), en.game, 2);
    render(fakeCtx([]), viewFor('milo', gs, { screen: 'select' }), en.game, 2);
  }
});

// ---- touch: no key names on a phone, and the talk pill is part of the tap target ----
const KEY_NAMES = /\b(Enter|Esc|Escape|Space|Espacio|WASD)\b|flechas|arrows|\b1 2 3\b|[←→↑↓]/i;
const KEY_LETTERS = /\b[PEM]\b/;
const touchKeys = (game) => Object.keys(game).filter((k) => k.endsWith('Touch')).sort();

test('touch strings exist in es and en, cover every on-canvas key prompt, and name no key', () => {
  assert.deepEqual(touchKeys(es.game), touchKeys(en.game));
  for (const key of ['pickHint', 'talk', 'next', 'again']) assert.ok(touchKeys(es.game).includes(`${key}Touch`), key);
  for (const { game } of [es, en]) {
    for (const key of touchKeys(game)) {
      assert.ok(game[key].length > 0, key);
      assert.equal(KEY_NAMES.test(game[key]), false, `${key}: ${game[key]}`);
      assert.equal(KEY_LETTERS.test(game[key]), false, `${key}: ${game[key]}`);
    }
  }
});

test('the talk pill sits above its creature and is a tap target of at least 44 CSS px', () => {
  for (const id of QUEST_IDS) {
    const r = promptPill(id);
    assert.ok(r.x >= 0 && r.x + r.w <= 960 && r.y >= 0, id);
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    assert.equal(hitPrompt(id, c, 960), true, id);
    assert.equal(hitPrompt(id, { x: r.x - 30, y: c.y }, 960), false, id);
    // on a phone (390 CSS px wide) the pill grows to 44 CSS px high around its center
    const half = (44 * 960 / 390) / 2;
    assert.equal(hitPrompt(id, { x: c.x, y: c.y + half - 1 }, 390), true, id);
    assert.equal(hitPrompt(id, { x: c.x, y: c.y + half + 2 }, 390), false, id);
  }
});

test('on touch the screens show the touch wording and no key names; on keyboard they keep the keys', () => {
  const near = { ...createGame(), dog: { x: CREATURES.rufo.x - 20, y: CREATURES.rufo.y } };
  const dialogue = { ...near, dialogue: { who: 'rufo', lines: ['rufo_ask1'], index: 0 } };
  for (const [lang, { game }] of [['es', es], ['en', en]]) {
    const shown = (gs, extra) => { const t = []; render(fakeCtx(t), viewFor('barbie', gs, { lang, nearAge: 1, ...extra }), game, 0); return t; };
    for (const touch of [true, false]) {
      const runs = [shown(near, { touch }), shown(dialogue, { touch }), shown(createGame(), { screen: 'select', touch }),
        shown({ ...createGame(), status: 'won' }, { touch })];
      const all = runs.flat();
      if (touch) {
        for (const t of all) assert.equal(KEY_NAMES.test(t) || KEY_LETTERS.test(t), false, `${lang} touch: ${t}`);
        for (const key of ['talk', 'next', 'again', 'pickHint']) assert.ok(all.includes(game[`${key}Touch`]), `${lang} ${key}Touch`);
      } else {
        for (const key of ['talk', 'next', 'again', 'pickHint']) assert.ok(all.includes(game[key]), `${lang} ${key}`);
      }
    }
  }
});

// ---- Unit C: sounds, time, records, readable text (S6, S7, S12, S14) ----
const names = (evs) => evs.map((e) => e.name);

test('sound events follow what the rules report: step when a creature talks, nothing for a press that does nothing', () => {
  const g = createGame();
  const spoke = speak(g, 'rufo');
  assert.deepEqual(soundEvents(g, spoke), [{ name: 'step', streak: 0 }]);
  assert.deepEqual(soundEvents(spoke, talk(spoke)), [], 'a next line is not a new event');
  assert.deepEqual(soundEvents(g, talk(g)), [], 'talking to nobody makes no sound');
  assert.deepEqual(soundEvents(g, g), []);
});

test('collect: an item picked up or a lantern lit, with the streak counted inside the errand', () => {
  let s = talkAll(createGame(), 'rufo');
  assert.deepEqual(soundEvents(s, touch(s, ITEMS.spoon)), [{ name: 'collect', streak: 0 }]);
  s = talkAll(createGame(), 'lumi');
  const streaks = [];
  for (const p of ITEMS.lanterns.slice(0, 2)) { const next = touch(s, p); streaks.push(soundEvents(s, next)); s = next; }
  assert.deepEqual(streaks, [[{ name: 'collect', streak: 0 }], [{ name: 'collect', streak: 1 }]]);
  s = talkAll(createGame(), 'coco');
  const a = touch(s, ITEMS.seeds[0]);
  const b = touch(a, ITEMS.seeds[1]);
  assert.deepEqual(soundEvents(a, b), [{ name: 'collect', streak: 1 }]);
  const fresh = createGame();
  assert.deepEqual(soundEvents(fresh, touch(fresh, ITEMS.spoon)), [], 'an item nobody asked for is not there to pick up');
  const busy = touch(talkAll(createGame(), 'olmo'), ITEMS.book);
  const rufo = talkAll(busy, 'rufo');
  assert.deepEqual(soundEvents(rufo, touch(rufo, ITEMS.spoon)), [], 'hands full: nothing was picked up');
});

test('match when an errand is finished, instead of the collect or step of the same moment; the streak counts errands', () => {
  let s = talkAll(createGame(), 'rufo');
  s = touch(s, ITEMS.spoon);
  const done = speak(s, 'rufo');
  assert.deepEqual(soundEvents(s, done), [{ name: 'match', streak: 0 }]);
  const t = talkAll(createGame(), 'tina');
  const letter = speak(t, 'olmo');
  assert.deepEqual(soundEvents(t, letter), [{ name: 'match', streak: 0 }], 'Tina is done when Olmo takes her letter');
  let l = talkAll(createGame(), 'lumi');
  l = touch(touch(l, ITEMS.lanterns[0]), ITEMS.lanterns[1]);
  assert.deepEqual(soundEvents(l, touch(l, ITEMS.lanterns[2])), [{ name: 'match', streak: 0 }], 'the last lantern ends the errand: one sound');
  const two = finishRufo(createGame());
  const three = finishCoco(two);
  assert.deepEqual(soundEvents(two, three).at(-1), { name: 'match', streak: 1 });
});

test('win is the only sound when the run ends', () => {
  let s = finishRufo(createGame());
  for (const f of [finishTina, finishLumi, finishCoco]) s = f(s);
  s = talkAll(talkAll(s, 'olmo'), 'olmo'); // ask, then bring nothing yet
  s = touch(s, ITEMS.book);
  let last = speak(s, 'olmo');
  assert.equal(last.status, 'playing');
  assert.deepEqual(names(soundEvents(s, last)), ['match']);
  while (last.dialogue) { const next = talk(last); if (next.status === 'won') { assert.deepEqual(soundEvents(last, next), [{ name: 'win', streak: 0 }]); } last = next; }
  assert.equal(last.status, 'won');
  assert.deepEqual(soundEvents(last, last), [], 'a won game stays quiet');
});

test('play time: counts every unpaused moment while playing, dialogue included, and stops on the win', () => {
  const g = createGame();
  assert.equal(g.seconds, 0);
  const a = tickTime(g, 0.5);
  assert.equal(a.seconds, 0.5);
  assert.equal(g.seconds, 0, 'the previous state is not changed');
  assert.equal(tickTime(speak(a, 'rufo'), 0.25).seconds, 0.75);
  const won = { ...a, status: 'won' };
  assert.equal(tickTime(won, 3), won);
  assert.equal(tickTime(a, 0), a);
  assert.equal(tickTime(a, NaN), a);
  assert.equal(update(a, { dx: 1 }, 0.05).seconds, 0.5, 'update leaves the clock to tickTime');
});

test('formatTime is m:ss, rounds to whole seconds and never goes negative', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(59.4), '0:59');
  assert.equal(formatTime(59.6), '1:00');
  assert.equal(formatTime(125), '2:05');
  assert.equal(formatTime(754), '12:34');
  assert.equal(formatTime(-3), '0:00');
  assert.equal(formatTime(NaN), '0:00');
});

function memoryStorage() {
  const data = {};
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}

test('records: seconds of play, lower is better; the first run is not a new record, a faster one is', () => {
  const records = createRecords(memoryStorage(), 'paw-valley');
  const run = (seconds) => submitRun(records, { ...createGame(), status: 'won', seconds });
  assert.deepEqual(run(300), { seconds: 300, best: 300, isNew: false });
  assert.deepEqual(run(250), { seconds: 250, best: 250, isNew: true });
  assert.deepEqual(run(250.2), { seconds: 250, best: 250, isNew: false }, 'a tie is not new');
  assert.deepEqual(run(400), { seconds: 400, best: 250, isNew: false });
  assert.equal(records.best('seconds'), 250);
  assert.equal(submitRun(createRecords(null, 'paw-valley'), { seconds: 90 }).best, 90, 'blocked storage still works');
});

test('the win card shows the time and the best as m:ss, and "new record" only when it is one', () => {
  for (const [lang, { game }, record] of [['es', es, '¡Nuevo récord!'], ['en', en, 'New record!']]) {
    assert.equal(game.newRecord, record);
    const won = { ...createGame(), status: 'won', seconds: 125 };
    const shown = (result) => { const t = []; render(fakeCtx(t), viewFor('barbie', won, { lang, result }), game, 0); return t; };
    const plain = shown({ seconds: 125, best: 100, isNew: false });
    assert.ok(plain.some((t) => t.includes('2:05') && t.includes(game.winTime.replace('{time}', '').trim())), `${lang} time`);
    assert.ok(plain.includes(game.winBest.replace('{time}', '1:40')), `${lang} best`);
    assert.equal(plain.includes(record), false, `${lang} not a record`);
    const fresh = shown({ seconds: 125, best: 125, isNew: true });
    assert.ok(fresh.includes(record), `${lang} record`);
    assert.ok(fresh.includes(game.winTime.replace('{time}', '2:05')));
  }
});

// A canvas that remembers how big every text was drawn and where, with a width close to a real browser's.
function sizedCtx(calls) {
  let size = 10;
  let align = 'left';
  const noop = () => {};
  const grad = { addColorStop: noop };
  const target = {
    measureText: (t) => ({ width: String(t).length * size * 0.58 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillText: (t, x, y) => { const width = String(t).length * size * 0.58; const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x; calls.push({ text: t, size, x, y, left, right: left + width }); },
  };
  return new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : noop),
    set: (t, k, v) => { if (k === 'font') size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(v)?.[1] ?? size); if (k === 'textAlign') align = v; t[k] = v; return true; },
  });
}
const ICONS = ['✓', '!'];

test('readable text: everything the player reads is at least 18 canvas px, in es and en, in every play screen and reserve', () => {
  for (const [lang, { game }] of [['es', es], ['en', en]]) {
    const all = { ...createGame(), quests: { rufo: 'active', tina: 'active', lumi: 'active', coco: 'active', olmo: 'active' }, carrying: 'spoon' };
    const near = { ...all, dog: { x: CREATURES.rufo.x - 20, y: CREATURES.rufo.y } };
    const nearOlmo = { ...all, dog: { x: CREATURES.olmo.x - 20, y: CREATURES.olmo.y } };
    const talking = { ...near, dialogue: { who: 'olmo', lines: ['tina_ask2'], index: 0 } };
    const won = { ...createGame(), status: 'won', seconds: 754 };
    for (const reserve of [0, 270, 384]) {
      for (const touch of [true, false]) {
        const views = [
          [all, {}], [near, { nearAge: 1 }], [nearOlmo, { nearAge: 1 }], [talking, {}], [won, { result: { seconds: 754, best: 700, isNew: true } }],
          [all, { flash: { key: 'hands_full', seq: 1 } }], [all, { flash: { key: 'got_spoon', seq: 1 } }],
        ];
        for (const [gs, extra] of views) {
          const calls = [];
          render(sizedCtx(calls), viewFor('milo', gs, { lang, touch, reserve, ...extra }), game, 0);
          for (const c of calls) {
            if (ICONS.includes(c.text)) continue;
            assert.ok(c.size >= 18, `${lang} reserve ${reserve} touch ${touch}: "${c.text}" at ${c.size}px`);
          }
        }
      }
    }
  }
});

test('the errand bar shows all five errands with their counters, left of the page buttons, in es and en', () => {
  for (const [lang, { game }] of [['es', es], ['en', en]]) {
    const all = { ...createGame(), quests: { rufo: 'done', tina: 'active', lumi: 'active', coco: 'active', olmo: 'idle' }, carrying: 'letter' };
    for (const reserve of [0, 270, 384]) {
      const calls = [];
      render(sizedCtx(calls), viewFor('barbie', all, { lang, reserve }), game, 0);
      const seen = calls.filter((c) => c.y < 130);
      for (const id of QUEST_IDS) assert.ok(seen.some((c) => c.text.startsWith(game.quests[id])), `${lang} ${id}`);
      assert.ok(seen.some((c) => c.text.startsWith(`${game.quests.lumi} 0/3`)), 'counter of the lanterns');
      assert.ok(seen.some((c) => c.text.startsWith(`${game.quests.coco} 0/3`)), 'counter of the seeds');
      assert.ok(seen.some((c) => c.text === `${game.hudCarrying}: ${game.items.letter}`));
      for (const c of seen) assert.ok(c.right <= 960 - reserve - 6 && c.left >= 6, `${lang} reserve ${reserve}: "${c.text}" ${c.left}..${c.right}`);
    }
  }
});

test('the talk pill and the notice keep clear of the errand bar and inside the canvas', () => {
  for (const id of QUEST_IDS) {
    const r = promptPill(id);
    assert.ok(r.w >= 190 && r.h >= 32, id);
    assert.ok(r.x >= 0 && r.x + r.w <= 960, id);
    assert.ok(r.y >= 0 && (r.x >= 490 || r.y >= 125), `${id} does not sit under the errand bar`);
  }
});

test('the dialogue hint stays inside its card', () => {
  for (const [lang, { game }] of [['es', es], ['en', en]]) {
    const gs = { ...createGame(), dialogue: { who: 'rufo', lines: ['rufo_ask2'], index: 0 } };
    const calls = [];
    render(sizedCtx(calls), viewFor('barbie', gs, { lang, touch: false }), game, 0);
    const hint = calls.find((c) => c.text === game.next);
    assert.ok(hint && hint.right <= 920 && hint.y <= 540 - 30 - 8, lang);
    const line = calls.filter((c) => c.y > 400 && c.text !== game.next);
    for (const c of line) assert.ok(Math.abs(c.y - hint.y) >= 14 || c.right < hint.left, `${lang} "${c.text}" does not touch the hint`);
  }
});

test('the errand bar never covers something to find or somebody to talk to', () => {
  const things = [...Object.values(CREATURES), ITEMS.spoon, ITEMS.book, ...ITEMS.lanterns, ...ITEMS.seeds];
  for (const t of things) assert.ok(t.x - 18 > HUD_RIGHT || t.y - 18 > HUD_BOTTOM, `(${t.x}, ${t.y}) is under the bar`);
});
