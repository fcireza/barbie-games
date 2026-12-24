import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSound, voicesOf, SOUNDS, MAX_SOUND_SECONDS } from '../src/game/sound.js';
import { MUTED_KEY } from '../src/game/audio.js';

const memory = () => { const map = new Map(); return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) }; };
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } });
function fakeAudio(state = 'running') {
  const log = { contexts: 0, started: 0, resumed: 0, gains: [] };
  class Ctx {
    constructor() { log.contexts += 1; this.state = state; this.currentTime = 0; this.destination = {}; }
    resume() { log.resumed += 1; this.state = 'running'; return Promise.resolve(); }
    createGain() { const g = { gain: param(), connect: (n) => n, disconnect() {} }; log.gains.push(g); return g; }
    createDynamicsCompressor() { return { threshold: param(), ratio: param(), connect: (n) => n }; }
    createOscillator() { return { frequency: param(), connect: (n) => n, disconnect() {}, start: () => { log.started += 1; }, stop() {} }; }
  }
  return { Ctx, log };
}

test('every sound is short, audible and quiet enough to stack', () => {
  assert.deepEqual(Object.keys(SOUNDS).sort(), ['collect', 'hit', 'lose', 'match', 'miss', 'pick', 'record', 'stage', 'step', 'tap', 'win'].sort());
  for (const name of Object.keys(SOUNDS)) {
    const voices = voicesOf(name);
    assert.ok(voices.length > 0 && voices.length <= 8, name);
    for (const v of voices) {
      assert.ok(v.freq >= 80 && v.freq <= 4000, `${name} ${v.freq}`);
      assert.ok(v.db <= -10 && v.db >= -30, name);
      assert.ok(v.at >= 0 && v.dur > 0 && v.at + v.dur <= MAX_SOUND_SECONDS, name);
    }
  }
  assert.deepEqual(voicesOf('nope'), []);
});

test('a streak climbs in pitch and stops climbing after a while', () => {
  const f = (streak) => voicesOf('collect', { streak })[0].freq;
  assert.ok(f(1) > f(0) && f(4) > f(3));
  assert.equal(f(50), f(7));
  assert.equal(f(-3), f(0));
});

test('no audio context exists until the first sound, and one serves them all', () => {
  const { Ctx, log } = fakeAudio('suspended');
  const sound = createSound({ storage: memory(), AudioCtx: Ctx });
  assert.equal(log.contexts, 0);
  sound.play('tap');
  sound.play('win');
  assert.equal(log.contexts, 1);
  assert.ok(log.resumed >= 1);
  assert.equal(log.started, voicesOf('tap').length + voicesOf('win').length);
});

test('mute silences, is remembered for the next visit and is shared by the games', () => {
  const s = memory();
  const { Ctx, log } = fakeAudio();
  const sound = createSound({ storage: s, AudioCtx: Ctx });
  assert.equal(sound.muted(), false);
  sound.toggle();
  assert.equal(sound.muted(), true);
  sound.play('win');
  assert.equal(log.started, 0);
  assert.equal(s.map.get(MUTED_KEY), '1');
  assert.equal(createSound({ storage: s, AudioCtx: Ctx }).muted(), true);
  sound.toggle();
  assert.equal(createSound({ storage: s, AudioCtx: Ctx }).muted(), false);
  sound.play('tap');
  assert.ok(log.started > 0);
});

test('no Web Audio, a throwing one, or blocked storage never breaks a game', () => {
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  class Broken { constructor() { throw new Error('no audio'); } }
  for (const AudioCtx of [undefined, Broken]) {
    const sound = createSound({ storage: blocked, AudioCtx });
    sound.play('tap');
    sound.toggle();
    assert.equal(sound.muted(), true);
  }
});
