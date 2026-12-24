// The garden (S11) and the visits (S9). Written before the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLOOMS, PER_BLOOM, VISIT_FROM, VISIT_TO, APART, gardenOf, bedOf, water, visitorOf, skyOf, butterflyAt, apart, romp } from '../src/game/pet-home/garden.js';
import { newPet, adopt } from '../src/game/pet-home/logic.js';
import { createSave, parseSave, sanitize, KEY } from '../src/game/pet-home/save.js';
import { W, ROOMS, ROOM_OBJECT, layout, controlsOf, hitTarget, floorRect, floorSpots, moveRoom, roomTier, decorRects, fitText } from '../src/game/pet-home/view.js';
import * as strings from '../src/game/pet-home/strings.js';

const TZ = -180;
const opts = { tzMin: TZ };
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const at = (day, h, m = 0) => Date.UTC(2026, 0, 5, 3) + day * DAY + h * HOUR + m * 60000;
const pet = (over = {}) => ({ ...newPet({ dog: 'barbie', now: at(0, 12), ...opts }), ...over });
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
const freeze = (o) => { Object.values(o).forEach((v) => typeof v === 'object' && v && freeze(v)); return Object.freeze(o); };

test('garden: an older save reads as an empty bed, and junk is sane', () => {
  assert.deepEqual([BLOOMS, PER_BLOOM], [7, 3]);
  assert.deepEqual(gardenOf(pet()), { day: null, water: 0 });
  assert.deepEqual(bedOf(pet()), { flowers: 0, growing: 0 });
  assert.deepEqual(gardenOf({ garden: { day: 'x', water: 9 } }), { day: null, water: 0 });
  assert.equal(gardenOf({ garden: { day: '2026-01-05', water: 99.9 } }).water, 21);
  assert.equal(gardenOf({ garden: { day: '2026-01-05', water: -4 } }).water, 0);
  assert.deepEqual(bedOf({ garden: { day: '2026-01-05', water: 8 } }), { flowers: 2, growing: 2 });
});

test('garden: watering grows once per local day, a flower every three, never more than seven, no hearts and no needs', () => {
  let s = freeze(pet({ hearts: 4 }));
  const first = water(s, at(0, 12), opts);
  assert.deepEqual([first.ok, first.reason, first.flowers, first.growing, first.bloomed], [true, null, 0, 1, false]);
  assert.deepEqual(first.state.garden, { day: '2026-01-05', water: 1 });
  assert.deepEqual([first.state.hearts, first.state.needs, first.state.cooldowns, first.state.stats], [4, s.needs, s.cooldowns, s.stats]);
  const again = water(first.state, at(0, 23, 59), opts);
  assert.deepEqual([again.ok, again.reason], [false, 'today']);
  assert.equal(again.state, first.state, 'the second watering changes nothing');
  assert.equal(water(first.state, at(-1, 12), opts).reason, 'today', 'a clock set back waters nothing');
  const third = water(water(first.state, at(1, 0, 1), opts).state, at(2, 9), opts);
  assert.deepEqual([third.flowers, third.growing, third.bloomed], [1, 0, true]);
  s = pet();
  for (let d = 0; d < 30; d += 1) s = water(s, at(d, 12), opts).state;
  assert.deepEqual([s.garden.water, bedOf(s).flowers, bedOf(s).growing], [21, 7, 0]);
  assert.equal(water(s, at(31, 12), opts).bloomed, false, 'a full bed blooms no more');
});

test('garden: asleep or not, the player waters', () => {
  assert.equal(water(pet({ asleep: true }), at(0, 23), opts).ok, true);
});

test('save: garden is optional, clamped, additive; adopt and reset keep it', () => {
  const now = at(3, 12);
  const base = { ...pet(), v: 1, lastSeen: now };
  assert.equal('garden' in sanitize(base, now), false);
  assert.deepEqual(sanitize({ ...base, garden: { day: '2026-01-07', water: 40 } }, now).garden, { day: '2026-01-07', water: 21 });
  for (const bad of [{ day: 'nope', water: 3 }, { day: '2099-01-01', water: 3 }, [1], 'x', null]) assert.equal('garden' in sanitize({ ...base, garden: bad }, now), false, JSON.stringify(bad));
  const garden = { day: '2026-01-07', water: 5 };
  assert.deepEqual(adopt({ ...pet(), garden }, 'milo', now, opts).garden, garden);
  assert.equal('garden' in adopt(pet(), 'milo', now, opts), false);
  const storage = memory();
  const save = createSave(storage);
  save.save({ ...pet(), garden, lastSeen: now });
  assert.deepEqual(parseSave(storage.getItem(KEY), now).garden, garden);
  assert.deepEqual(save.reset('lula', now).garden, garden);
});

test('visits: from 10:00 to 19:00 one of the other pets, in turn by the local day', () => {
  assert.deepEqual([VISIT_FROM, VISIT_TO], [10, 19]);
  for (const [h, m, there] of [[9, 59, false], [10, 0, true], [18, 59, true], [19, 0, false], [0, 0, false], [23, 0, false]]) {
    assert.equal(visitorOf(at(0, h, m), 'barbie', TZ) !== null, there, `${h}:${m}`);
  }
  for (const dog of ['barbie', 'lula', 'milo', 'michi', 'chapo']) {
    const week = [0, 1, 2, 3, 4, 5, 6, 7].map((d) => visitorOf(at(d, 12), dog, TZ));
    assert.ok(week.every((v) => v !== dog));
    assert.equal(new Set(week.slice(0, 4)).size, 4);
    assert.deepEqual(week.slice(0, 4), week.slice(4));
    assert.equal(visitorOf(at(0, 10), dog, TZ), visitorOf(at(0, 18), dog, TZ), 'the same all day');
  }
});

test('sky: day, sunset at dusk and dawn, night', () => {
  assert.deepEqual([12, 8, 17.9, 18, 20.9, 21, 0, 5.9, 6, 7.9].map(skyOf), ['day', 'day', 'day', 'sunset', 'sunset', 'night', 'night', 'night', 'sunset', 'sunset']);
});

test('butterfly: it stays in its box and moves; still under reduced motion', () => {
  const box = { x: 300, y: 120, w: 500, h: 200 };
  const seen = new Set();
  for (let t = 0; t < 60; t += 0.37) {
    const b = butterflyAt(t, box);
    assert.ok(b.x >= box.x && b.x <= box.x + box.w && b.y >= box.y && b.y <= box.y + box.h);
    seen.add(Math.round(b.x));
    assert.deepEqual(butterflyAt(t, box, true), butterflyAt(0, box, true));
  }
  assert.ok(seen.size > 20);
});

test('two dogs: the visitor moves away from the pet, to the side it was on when there is room, and never leaves the floor', () => {
  assert.equal(apart(0.2, 0.9, 0.4), 0.9, 'already apart');
  assert.ok(Math.abs(apart(0.5, 0.55, 0.4) - 0.9) < 1e-9);
  assert.ok(Math.abs(apart(0.5, 0.45, 0.4) - 0.1) < 1e-9);
  assert.ok(Math.abs(apart(0.9, 0.95, 0.4) - 0.5) < 1e-9, 'no room on its side: the other one');
  for (let p = 0; p <= 1; p += 0.05) for (let g = 0; g <= 1; g += 0.05) {
    const x = apart(p, g, 0.48);
    assert.ok(x >= 0 && x <= 1 && Math.abs(x - p) >= 0.48 - 1e-9, `${p} ${g} ${x}`);
  }
});

test('romp: they run one turn round each other on the floor and end side by side', () => {
  for (let age = 0; age <= 3; age += 0.1) {
    const r = romp(age, 0.5, 0.48);
    for (const p of [r.pet, r.guest]) assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
  }
  const end = romp(2.5, 0.1, 0.48);
  assert.equal(end.running, false);
  assert.ok(Math.abs(end.guest.x - end.pet.x - 0.48) < 1e-9);
  assert.equal(romp(0.5, 0.5, 0.48).running, true);
});

// ---- the fifth room ----
const SWEEP = [];
for (const ts of [44, 60, 118]) for (const right of [960, 940, 850, 840, 580, 576]) for (const bottom of [0, 20, 28]) SWEEP.push({ ts, right, bottom, room: 'jardin' });

test('rooms: the garden is the fifth, last in the bar, with the watering can; no dot of its own and no decor', () => {
  assert.deepEqual(ROOMS, ['sala', 'cocina', 'bano', 'dormitorio', 'jardin']);
  assert.equal(ROOM_OBJECT.jardin, 'can');
  assert.equal(moveRoom('dormitorio', 1), 'jardin');
  assert.equal(moveRoom('jardin', 1), 'jardin');
  assert.equal(moveRoom('jardin', -1), 'dormitorio');
  assert.equal(roomTier('jardin', { food: 0, play: 0, sleep: 0, clean: 0, love: 0 }), 'ok');
  assert.deepEqual(decorRects(layout({ ts: 44, right: 940, room: 'jardin' })), {});
});

test('layout: in the garden two dogs fit side by side on the floor, at every size', () => {
  for (const s of SWEEP) {
    const l = layout(s);
    const tag = JSON.stringify(s);
    assert.equal(l.object.id, 'can');
    assert.ok(l.object.x > l.pet.home && l.object.x + l.object.w <= W, tag);
    assert.equal(l.jar, null);
    assert.ok(floorRect(l).w >= 2 * APART * l.pet.r - 1e-9, `${floorRect(l).w} for r ${l.pet.r} at ${tag}`);
    assert.ok(l.pet.r >= 28, tag);
    for (const c of controlsOf(l)) assert.equal(hitTarget(l, { x: c.x + c.w / 2, y: c.y + c.h / 2 }), c.id);
    assert.ok(floorSpots(l).can, tag);
  }
  assert.equal(floorSpots(layout({ ts: 44, right: 940, room: 'sala' })).can, null);
});

test('layout: at the usual size the five buttons keep their names on the bar', () => {
  const l = layout({ ts: 44, right: 960, room: 'sala', gift: true });
  assert.equal(l.labels, true);
  for (const c of [...l.rooms, l.sound, l.shop, l.gift]) assert.equal(c.y, l.rooms[0].y);
});

// ---- texts and wiring ----
test('strings: the garden lines exist in es and en, fit the toast and the hint, and the help names the new things', () => {
  const l = layout({ ts: 44, right: 576, room: 'sala' });
  for (const [lang, gender] of [[strings.es, 'f'], [strings.es, 'm'], [strings.en, 'f']]) {
    const g = strings.localize(lang.game, gender);
    for (const key of ['watered', 'bloomed', 'already', 'full', 'visit', 'noVisit', 'noShop']) {
      const line = g.garden[key].replace('{name}', 'Barbie').replace('{n}', '2');
      const f = fitText(line, l.toast.w, l.toast.h);
      assert.ok(f.lines.length * f.size * 1.2 <= l.toast.h && f.size >= 11, line);
    }
    for (const key of ['hintJardin', 'hintJardinTouch']) {
      const f = fitText(g[key], l.hint.w, l.hint.h, 15);
      assert.ok(f.lines.length * f.size * 1.2 <= l.hint.h && f.size >= 11, g[key]);
    }
  }
  assert.match(strings.es.howTo, /jardín/i);
  assert.match(strings.es.howTo, /visita/i);
  assert.match(strings.en.howTo, /garden/i);
  assert.match(strings.en.howTo, /visit/i);
  for (const lang of [strings.es, strings.en]) {
    assert.match(lang.controls, /\bV\b/);
    assert.match(lang.controls, /\bB\b/);
  }
  assert.match(strings.es.controlsTouch, /regadera/);
  assert.match(strings.en.controlsTouch, /watering can/);
});

test('garden wiring in main.js and the README', () => {
  const main = readFileSync(new URL('../src/game/pet-home/main.js', import.meta.url), 'utf8');
  assert.match(main, /from '\.\/garden\.js'/);
  assert.match(main, /k === 'v'/);
  assert.match(main, /k === 'b'/);
  assert.match(main, /id === 'can'/);
  const play = main.slice(main.indexOf('const playWithGuest'), main.indexOf('const chaseButterfly'));
  assert.match(play, /act\(state, 'play', now\)/);
  assert.doesNotMatch(play, /hearts\s*[+=]/, 'a play with the visitor goes through act only');
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /garden\.js/);
});
