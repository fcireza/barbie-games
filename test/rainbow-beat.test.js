import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../src/game/records.js';
import { MUTED_KEY } from '../src/game/sound.js';
import { es as stringsEs, en as stringsEn } from '../src/game/rainbow-beat/strings.js';
import {
  LANES, GOOD_WINDOW, PERFECT_WINDOW, PASS_RATIO, LANE_KEYS, SONGS,
  pausedScreen, resumedScreen, laneForKey, judgeDelta, createRun, pressLane, advance, isFinished, meter, summary,
  dbToGain, comboMilestone, cueFor, beatPulse, missedLanes, touchSize, laneAt, recordFields, submitRecords, readMuted, writeMuted,
} from '../src/game/rainbow-beat/logic.js';

const mini = (times) => ({
  id: 't', bpm: 120, notes: times.map(([time, lane]) => ({ time, lane, pitch: 60 })),
});

test('lane keys map to lanes: D F J K and arrows, case-insensitive; others are null', () => {
  assert.equal(LANES, 4);
  assert.deepEqual(['d', 'f', 'j', 'k'].map(laneForKey), [0, 1, 2, 3]);
  assert.deepEqual(['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'].map(laneForKey), [0, 1, 2, 3]);
  assert.equal(laneForKey('D'), 0);
  assert.equal(laneForKey('x'), null);
  assert.equal(laneForKey(' '), null);
  assert.ok(Object.keys(LANE_KEYS).length >= 8);
});

test('timing windows: perfect inside 50 ms, good inside 120 ms, miss beyond (boundaries inclusive)', () => {
  assert.equal(PERFECT_WINDOW, 0.05);
  assert.equal(GOOD_WINDOW, 0.12);
  assert.equal(judgeDelta(0), 'perfect');
  assert.equal(judgeDelta(PERFECT_WINDOW), 'perfect');
  assert.equal(judgeDelta(-PERFECT_WINDOW), 'perfect');
  assert.equal(judgeDelta(PERFECT_WINDOW + 0.001), 'good');
  assert.equal(judgeDelta(-GOOD_WINDOW), 'good');
  assert.equal(judgeDelta(GOOD_WINDOW), 'good');
  assert.equal(judgeDelta(GOOD_WINDOW + 0.001), 'miss');
  assert.equal(judgeDelta(-GOOD_WINDOW - 0.001), 'miss');
});

test('pressing a lane judges the note; a press with no note in its window is an extra, not a judgement', () => {
  const run = createRun(mini([[1, 2], [3, 0]]));
  const stray = pressLane(run, 2, 2);
  assert.equal(stray.judgement, null);
  assert.equal(stray.extra, true);
  assert.equal(stray.run.score, 0);
  assert.equal(stray.run.combo, 0);
  assert.equal(stray.run.extra, 1);
  assert.equal(run.extra, 0, 'input run is not mutated');
  const wrongLane = pressLane(run, 1, 1);
  assert.equal(wrongLane.judgement, null);
  const hit = pressLane(run, 2, 1.03);
  assert.equal(hit.judgement, 'perfect');
  assert.equal(hit.run.perfect, 1);
  assert.equal(pressLane(run, 2, 1.1).judgement, 'good');
  assert.equal(run.notes[0].result, null, 'input run is not mutated');
});

test('a note can be hit only once', () => {
  let run = createRun(mini([[1, 0]]));
  run = pressLane(run, 0, 1).run;
  const again = pressLane(run, 0, 1.01);
  assert.equal(again.judgement, null);
  assert.equal(again.run.score, run.score);
  assert.equal(again.run.combo, 1);
});

test('the earliest pending note in the lane is the one judged', () => {
  let run = createRun(mini([[1, 0], [1.1, 0]]));
  run = pressLane(run, 0, 1.08).run;
  assert.equal(run.notes[0].result, 'good');
  assert.equal(run.notes[1].result, null);
});

test('missed notes count once they pass the good window and reset the combo', () => {
  let run = createRun(mini([[1, 0], [2, 1]]));
  run = pressLane(run, 0, 1).run;
  assert.equal(run.combo, 1);
  run = advance(run, 2 + GOOD_WINDOW);
  assert.equal(run.miss, 0, 'still hittable at the window edge');
  run = advance(run, 2 + GOOD_WINDOW + 0.001);
  assert.equal(run.miss, 1);
  assert.equal(run.combo, 0);
  assert.equal(run.maxCombo, 1);
  assert.equal(run.notes[1].result, 'miss');
  assert.equal(pressLane(run, 1, 2.2).judgement, null, 'a missed note cannot be hit later');
  assert.equal(advance(run, 9).miss, 1, 'advancing again does not double-count');
});

test('combo grows with consecutive hits and tracks the best', () => {
  let run = createRun(mini([[1, 0], [2, 1], [3, 2], [4, 3]]));
  const combos = [];
  for (const [t, lane] of [[1, 0], [2, 1], [3, 2]]) { run = pressLane(run, lane, t).run; combos.push(run.combo); }
  assert.deepEqual(combos, [1, 2, 3]);
  run = advance(run, 5);
  assert.equal(run.combo, 0);
  assert.equal(run.maxCombo, 3);
});

test('score: 100 per perfect, 50 per good, times a combo multiplier of +1 per 10 hits up to x4', () => {
  let run = createRun(mini([[1, 0], [2, 0]]));
  run = pressLane(run, 0, 1).run;
  assert.equal(run.score, 100);
  run = pressLane(run, 0, 2.1).run;
  assert.equal(run.score, 150);
  const times = Array.from({ length: 40 }, (_, i) => [i + 1, 0]);
  let long = createRun(mini(times));
  const gains = [];
  for (const [t] of times) { const before = long.score; long = pressLane(long, 0, t).run; gains.push(long.score - before); }
  assert.equal(gains[0], 100);
  assert.equal(gains[8], 100);
  assert.equal(gains[9], 200, 'tenth hit reaches x2');
  assert.equal(gains[19], 300);
  assert.equal(gains[29], 400);
  assert.equal(gains[39], 400, 'multiplier is capped at x4');
});

test('rainbow meter fills with each hit, from 0 to 1', () => {
  let run = createRun(mini([[1, 0], [2, 1], [3, 2], [4, 3]]));
  assert.equal(meter(run), 0);
  run = pressLane(run, 0, 1).run;
  assert.equal(meter(run), 0.25);
  run = pressLane(run, 1, 2.1).run;
  assert.equal(meter(run), 0.5);
  run = advance(run, 3.5);
  assert.equal(meter(run), 0.5, 'a miss does not fill it');
  run = pressLane(run, 3, 4).run;
  assert.equal(meter(run), 0.75);
});

test('a song passes with at least 70% of notes hit', () => {
  assert.equal(PASS_RATIO, 0.7);
  const run10 = (hits) => {
    const times = Array.from({ length: 10 }, (_, i) => [i + 1, 0]);
    let r = createRun(mini(times));
    for (let i = 0; i < hits; i++) r = pressLane(r, 0, i + 1).run;
    return advance(r, 99);
  };
  assert.equal(isFinished(run10(7)), true);
  assert.deepEqual([summary(run10(7)).passed, summary(run10(6)).passed], [true, false]);
  assert.equal(summary(run10(7)).hits, 7);
  assert.equal(summary(run10(7)).total, 10);
  assert.equal(summary(run10(10)).stars, 3);
  assert.equal(summary(run10(7)).stars, 1);
  assert.equal(summary(run10(6)).stars, 0);
});

test('a run is not finished while notes are pending', () => {
  const run = createRun(mini([[1, 0]]));
  assert.equal(isFinished(run), false);
  assert.equal(isFinished(advance(run, 5)), true);
});

test('three original songs with rising note density', () => {
  assert.equal(SONGS.length, 3);
  assert.deepEqual(SONGS.map((s) => s.id), ['nube', 'brisa', 'aurora']);
  const density = SONGS.map((s) => s.notes.length / s.notes.at(-1).time);
  assert.ok(density[0] < density[1] && density[1] < density[2], `density ${density}`);
  assert.ok(SONGS[0].notes.length < SONGS[1].notes.length && SONGS[1].notes.length < SONGS[2].notes.length);
  assert.ok(SONGS[0].bpm < SONGS[1].bpm && SONGS[1].bpm < SONGS[2].bpm);
});

test('charts are valid: sorted times, lanes 0-3, a pitch per note, deterministic', () => {
  for (const s of SONGS) {
    let prev = -1;
    for (const n of s.notes) {
      assert.ok(n.time > prev, 'strictly increasing times');
      prev = n.time;
      assert.ok(Number.isInteger(n.lane) && n.lane >= 0 && n.lane < LANES);
      assert.ok(Number.isInteger(n.pitch) && n.pitch >= 48 && n.pitch <= 96);
    }
    assert.ok(s.notes[0].time >= 1.5, 'lead-in before the first note');
    assert.ok(new Set(s.notes.map((n) => n.lane)).size === 4, 'every lane is used');
  }
  assert.deepEqual(JSON.parse(JSON.stringify(SONGS)), SONGS);
});

test('game strings carry no per-dog name keys (names come from the character definitions)', () => {
  for (const { game } of [stringsEs, stringsEn]) for (const id of ['barbie', 'lula', 'milo']) assert.equal(Object.hasOwn(game, id), false, id);
});

test('page pause: only a song in progress pauses; resume only leaves paused; menus and results are untouched', () => {
  assert.equal(pausedScreen('play'), 'paused');
  assert.equal(resumedScreen('paused'), 'play');
  for (const screen of ['dog', 'songs', 'results']) {
    assert.equal(pausedScreen(screen), screen, screen);
    assert.equal(resumedScreen(screen), screen, screen);
  }
  assert.equal(pausedScreen('paused'), 'paused');
  assert.equal(resumedScreen('play'), 'play');
});

test('dbToGain converts decibels to a linear gain (0 dB is unity, -6 dB about half, -Infinity is silent)', () => {
  assert.equal(dbToGain(0), 1);
  assert.ok(Math.abs(dbToGain(-6) - 0.501) < 0.001);
  assert.ok(Math.abs(dbToGain(-20) - 0.1) < 1e-9);
  assert.equal(dbToGain(-Infinity), 0);
  assert.equal(dbToGain(Number.NaN), 0);
});

test('combo milestones land on every 10th hit, in step with the score multiplier, and never on 0', () => {
  assert.deepEqual([0, 1, 9, 11, 19].map(comboMilestone), [null, null, null, null, null]);
  assert.deepEqual([10, 20, 50].map(comboMilestone), [10, 20, 50]);
});

test('hit cues climb a scale so a streak does not repeat one pitch, perfect is louder than good, all in dB', () => {
  const pitches = [1, 2, 3, 4, 5].map((c) => cueFor('perfect', c).midi);
  assert.equal(new Set(pitches).size, 5);
  assert.deepEqual(cueFor('perfect', 7), cueFor('perfect', 7));
  assert.ok(cueFor('perfect', 3).db > cueFor('good', 3).db);
  for (const k of ['perfect', 'good', 'miss', 'milestone']) {
    const cue = cueFor(k, 4);
    assert.ok(Number.isInteger(cue.midi) && cue.db < 0 && cue.db > -40, k);
  }
});

test('the miss cue is lower than every hit cue; an unknown kind has no cue', () => {
  const low = Math.min(...[0, 1, 2, 3, 4, 5, 6].flatMap((c) => [cueFor('perfect', c).midi, cueFor('good', c).midi]));
  assert.ok(cueFor('miss', 0).midi < low);
  assert.equal(cueFor('nope', 1), null);
});

test('beat pulse is 1 on the beat, decays to the next one, and is 0 before the song or with a bad tempo', () => {
  assert.equal(beatPulse(2, 120), 1); // 120 bpm: a beat every 0.5 s
  assert.equal(beatPulse(2.5, 120), 1);
  const early = beatPulse(2.1, 120);
  const late = beatPulse(2.4, 120);
  assert.ok(early < 1 && late < early && late >= 0);
  assert.equal(beatPulse(-0.5, 120), 0);
  assert.equal(beatPulse(1, 0), 0);
  assert.equal(beatPulse(Number.NaN, 120), 0);
});

test('missedLanes reports the lanes of notes that turned into misses between two run states', () => {
  const run = createRun(mini([[1, 0], [1, 2], [3, 1]]));
  assert.deepEqual(missedLanes(run, run), []);
  const later = advance(run, 2);
  assert.deepEqual(missedLanes(run, later), [0, 2]);
  assert.deepEqual(missedLanes(later, advance(later, 2.5)), []);
});

test('touchSize: canvas units of a 44 CSS px target at the current scale, never below the floor input', () => {
  assert.ok(Math.abs(touchSize(960, 358) - 44 * 960 / 358) < 1e-9); // phone: about 118 units
  assert.equal(touchSize(960, 960), 44);
  assert.equal(touchSize(960, 1920), 22); // big screens: a smaller canvas size still gives 44 CSS px
  assert.equal(touchSize(960, 358, 48), 48 * 960 / 358);
  assert.equal(touchSize(960, 0), 44); // not laid out yet: fall back to the minimum itself
  assert.equal(touchSize(960, Number.NaN), 44);
});

test('laneAt: lane under the tap, with slack so a tap just outside the board counts for the nearest lane', () => {
  const at = (x, slack = 40) => laneAt(x, 290, 90, 4, slack);
  assert.deepEqual([290, 379, 380, 469, 470, 559, 560, 649].map((x) => at(x)), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.equal(at(260), 0); // 30 units left of the board
  assert.equal(at(250), 0); // exactly the slack
  assert.equal(at(249), null);
  assert.equal(at(650 + 40), 3);
  assert.equal(at(691), null);
  assert.equal(at(300, 0), 0);
  assert.equal(at(289, 0), null);
  assert.equal(at(Number.NaN), null);
});

test('every touch string exists in es and en and names no key', () => {
  const keyWords = /\b(Enter|Esc|Space|Espacio|WASD|flechas|arrows?)\b|(^|[\s,(])[PEM]([\s,.:)]|$)|D F J K|[←→↑↓]/;
  for (const table of [stringsEs.game, stringsEn.game]) {
    const touchKeys = Object.keys(table).filter((k) => k.endsWith('Touch'));
    for (const k of ['pickHint', 'songsHint', 'resultsHint', 'soundOn', 'soundOff', 'laneKeys']) assert.ok(touchKeys.includes(`${k}Touch`), k);
    for (const k of touchKeys) {
      assert.ok(Object.hasOwn(table, k.slice(0, -5)), `${k} has a plain twin`);
      for (const v of [].concat(table[k])) {
        if (k === 'laneKeysTouch') { assert.deepEqual(table[k], ['', '', '', '']); continue; }
        assert.ok(v && !keyWords.test(v), `${k}: ${v}`);
      }
    }
  }
});

const press = (run, lane, time) => pressLane(run, lane, time).run;

test('an extra press breaks the combo but is not a miss and keeps the score', () => {
  let run = createRun(mini([[1, 0], [2, 0], [4, 1]]));
  run = press(press(run, 0, 1), 0, 2);
  assert.equal(run.combo, 2);
  const out = pressLane(run, 3, 3);
  assert.equal(out.extra, true);
  assert.equal(out.run.combo, 0);
  assert.equal(out.run.maxCombo, 2);
  assert.equal(out.run.miss, 0);
  assert.equal(out.run.score, run.score);
});

test('presses before the first note window and after the last note is resolved are not extras', () => {
  const run = createRun(mini([[1, 0], [2, 1]]));
  const early = pressLane(run, 3, 1 - GOOD_WINDOW - 0.01);
  assert.equal(early.extra, false);
  assert.equal(early.run, run);
  assert.equal(pressLane(run, 3, 1 - GOOD_WINDOW + 0.01).extra, true, 'inside the first window it counts');
  const done = press(press(run, 0, 1), 1, 2);
  const late = pressLane(done, 2, 2.5);
  assert.equal(late.extra, false);
  assert.equal(late.run.extra, 0);
  assert.equal(late.run, done);
  const missedAll = advance(run, 99);
  assert.equal(pressLane(missedAll, 0, 100).extra, false);
});

test('stars: three need no miss and extras up to 10% of the notes, two need 85% hit and extras up to 50%', () => {
  const run = (hits, extra) => {
    const times = Array.from({ length: 10 }, (_, i) => [i + 1, 0]);
    let r = createRun(mini(times));
    for (let i = 0; i < hits; i++) r = press(r, 0, i + 1);
    return { ...advance(r, 99), extra };
  };
  assert.equal(summary(run(10, 0)).stars, 3);
  assert.equal(summary(run(10, 1)).stars, 3);
  assert.equal(summary(run(10, 2)).stars, 2);
  assert.equal(summary(run(10, 5)).stars, 2);
  assert.equal(summary(run(10, 6)).stars, 1);
  assert.equal(summary(run(9, 0)).stars, 2);
  assert.equal(summary(run(9, 6)).stars, 1);
  assert.equal(summary(run(7, 0)).stars, 1);
  assert.equal(summary(run(6, 0)).stars, 0);
  assert.equal(summary(run(6, 9)).stars, 0, 'passing does not change');
  assert.equal(summary(run(10, 3)).extra, 3);
});

test('mashing all four lanes eight times a second for a whole song never reaches three stars; a clean run does', () => {
  for (const song of SONGS) {
    let run = createRun(song);
    const end = song.notes.at(-1).time + 1;
    for (let t = 0, i = 0; t <= end; t = (++i) / 8) {
      for (let lane = 0; lane < LANES; lane++) run = press(run, lane, t);
      run = advance(run, t);
    }
    run = advance(run, end + 5);
    assert.ok(summary(run).stars < 3, `${song.id}: ${summary(run).stars}`);
    let clean = createRun(song);
    for (const n of song.notes) clean = press(clean, n.lane, n.time);
    assert.equal(summary(clean).stars, 3);
    assert.equal(summary(clean).extra, 0);
  }
});

test('records: per song score and stars, higher wins, a new record only when it beats an earlier result', () => {
  assert.deepEqual(recordFields('nube'), { score: 'nube-score', stars: 'nube-stars' });
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const records = createRecords(storage, 'rainbow-beat');
  const first = submitRecords(records, 'nube', { score: 900, stars: 2 });
  assert.deepEqual(first, { best: { score: 900, stars: 2 }, isNew: false });
  const better = submitRecords(records, 'nube', { score: 1200, stars: 2 });
  assert.deepEqual(better, { best: { score: 1200, stars: 2 }, isNew: true });
  const worse = submitRecords(records, 'nube', { score: 100, stars: 1 });
  assert.deepEqual(worse, { best: { score: 1200, stars: 2 }, isNew: false });
  const stars = submitRecords(records, 'nube', { score: 50, stars: 3 });
  assert.deepEqual(stars, { best: { score: 1200, stars: 3 }, isNew: true });
  assert.deepEqual(submitRecords(records, 'brisa', { score: 10, stars: 0 }).best, { score: 10, stars: 0 });
  assert.equal(records.best('nube-score'), 1200);
});

test('a first result is stored, even a failed one, and is not a record', () => {
  const data = new Map();
  const records = createRecords({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }, 'rainbow-beat');
  const out = submitRecords(records, 'nube', { score: 0, stars: 0 });
  assert.equal(out.isNew, false);
  assert.equal(data.size, 1, 'a first result is stored, even a zero');
});

test('the mute is read and saved under the shared MUTED_KEY', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.equal(readMuted(storage), false);
  writeMuted(storage, true);
  assert.equal(data.get(MUTED_KEY), '1');
  assert.equal(readMuted(storage), true);
  writeMuted(storage, false);
  assert.equal(data.get(MUTED_KEY), '0');
  assert.equal(readMuted({ getItem() { throw new Error('blocked'); } }), false);
  assert.doesNotThrow(() => writeMuted({ setItem() { throw new Error('full'); } }, true));
  assert.equal(readMuted(null), false);
});

test('record and extra strings exist in es and en, inside the cards', () => {
  assert.equal(stringsEs.game.newRecord, '¡Nuevo récord!');
  assert.equal(stringsEn.game.newRecord, 'New record!');
  for (const k of ['best', 'extra', 'newRecord']) assert.ok(stringsEs.game[k] && stringsEn.game[k], k);
});
