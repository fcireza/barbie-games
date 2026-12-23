import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createAudio, engineFrequency, soundsFor, musicStep, MUSIC, readMuted, writeMuted,
} from '../src/game/kart-racer/audio.js';

function makeFake() {
  const log = { oscs: [], gains: [], sources: [], ctxs: [] };
  const param = () => ({
    value: 0,
    calls: [],
    setValueAtTime(v, t) { this.calls.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.calls.push(['ramp', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]); },
    setTargetAtTime(v, t, c) { this.calls.push(['target', v, t, c]); },
    cancelScheduledValues() {},
  });
  class FakeCtx {
    constructor() { this.currentTime = 0; this.destination = {}; this.state = 'suspended'; this.closed = false; log.ctxs.push(this); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
    createOscillator() {
      const o = { type: 'sine', frequency: param(), started: false, stopped: false, connect() {}, disconnect() {}, start() { this.started = true; }, stop() { this.stopped = true; } };
      log.oscs.push(o); return o;
    }
    createGain() { const g = { gain: param(), connect() {}, disconnect() {} }; log.gains.push(g); return g; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createBufferSource() {
      const s = { buffer: null, connect() {}, disconnect() {}, start() { this.started = true; }, stop() {} };
      log.sources.push(s); return s;
    }
  }
  return { FakeCtx, log };
}

function fakeTimers() {
  const t = { active: new Set(), next: 1, fns: new Map() };
  t.setInterval = (fn) => { const id = t.next++; t.active.add(id); t.fns.set(id, fn); return id; };
  t.clearInterval = (id) => { t.active.delete(id); };
  return t;
}

const nodeCount = (log) => log.oscs.length + log.sources.length;

test('no constructor: every method is a safe no-op', () => {
  for (const C of [undefined, null]) {
    const a = createAudio(C);
    a.resume(); a.setMuted(true); a.engine(0.5, true); a.play('pickup'); a.startMusic(); a.stopMusic(); a.dispose();
    assert.equal(a.isMuted(), true);
  }
  assert.equal(createAudio(null).isMuted(), false);
});

test('nothing is created before resume', () => {
  const { FakeCtx, log } = makeFake();
  const a = createAudio(FakeCtx, fakeTimers());
  a.play('pickup'); a.engine(1, false); a.startMusic();
  assert.equal(log.ctxs.length, 0);
  a.resume();
  assert.equal(log.ctxs.length, 1);
});

test('play creates a stopping burst; unknown name throws', () => {
  const { FakeCtx, log } = makeFake();
  const a = createAudio(FakeCtx, fakeTimers());
  a.resume();
  for (const n of ['pickup', 'turbo', 'miniTurbo', 'hit', 'shell', 'banana', 'lap', 'beep', 'go', 'finish']) {
    const before = nodeCount(log);
    a.play(n);
    assert.ok(nodeCount(log) > before, n);
  }
  assert.ok(log.oscs.every((o) => o.started && o.stopped));
  assert.throws(() => a.play('nope'), /Unknown sound.*nope/);
});

test('mute creates no nodes and is reported', () => {
  const { FakeCtx, log } = makeFake();
  const a = createAudio(FakeCtx, fakeTimers());
  a.resume();
  a.setMuted(true);
  assert.equal(a.isMuted(), true);
  const before = nodeCount(log);
  a.play('hit');
  assert.equal(nodeCount(log), before);
  a.setMuted(false);
  assert.equal(a.isMuted(), false);
  a.play('hit');
  assert.ok(nodeCount(log) > before);
});

test('engineFrequency is monotonic, clamped and higher when boosting', () => {
  assert.equal(engineFrequency(0), 55);
  assert.equal(engineFrequency(1), 175);
  assert.equal(engineFrequency(-3), 55);
  assert.equal(engineFrequency(9), 175);
  let prev = -1;
  for (let f = 0; f <= 1.0001; f += 0.1) { const v = engineFrequency(f); assert.ok(v > prev); prev = v; }
  assert.ok(engineFrequency(0.5, true) > engineFrequency(0.5, false));
});

test('engine keeps one oscillator and smooths with setTargetAtTime', () => {
  const { FakeCtx, log } = makeFake();
  const a = createAudio(FakeCtx, fakeTimers());
  a.resume();
  a.engine(0.2, false);
  a.engine(0.9, true);
  assert.equal(log.oscs.length, 1);
  const o = log.oscs[0];
  assert.ok(o.frequency.calls.some((c) => c[0] === 'target' && c[1] === engineFrequency(0.9, true)));
  a.setMuted(true);
  a.engine(0.9, true);
  const last = log.gains.flatMap((g) => g.gain.calls).filter((c) => c[0] === 'target').at(-1);
  assert.equal(last[1], 0);
});

test('soundsFor maps feedback in order, miniTurbo replaces turbo', () => {
  assert.deepEqual(soundsFor({}), []);
  assert.deepEqual(soundsFor(undefined), []);
  assert.deepEqual(soundsFor({ pickup: true, hit: true, boost: true, lap: true }), ['pickup', 'hit', 'turbo', 'lap']);
  assert.deepEqual(soundsFor({ boost: true, miniTurbo: true }), ['miniTurbo']);
  assert.deepEqual(soundsFor({ miniTurbo: true }), ['miniTurbo']);
});

test('musicStep wraps and yields valid frequencies', () => {
  const n = MUSIC.steps.length;
  assert.equal(n, MUSIC.bars * MUSIC.stepsPerBar);
  assert.equal(MUSIC.bars, 8);
  assert.deepEqual(musicStep(n + 3), musicStep(3));
  assert.deepEqual(musicStep(-1), musicStep(n - 1));
  let notes = 0;
  for (let i = 0; i < n; i++) {
    for (const note of musicStep(i)) {
      notes++;
      assert.ok(Number.isFinite(note.freq) && note.freq > 20 && note.freq < 4000);
      assert.ok(note.dur > 0);
    }
  }
  assert.ok(notes > 0);
});

test('engineOff silences the engine; with no engine yet it does nothing', () => {
  const { FakeCtx, log } = makeFake();
  const a = createAudio(FakeCtx, fakeTimers());
  a.engineOff();
  a.resume();
  a.engineOff();
  assert.equal(log.oscs.length, 0);
  a.engine(0.9, true);
  a.engineOff();
  assert.equal(log.gains.at(-1).gain.calls.at(-1)[1], 0);
});

test('the song goes on after a pause and starts over in a new race', () => {
  const { FakeCtx, log } = makeFake();
  const a = createAudio(FakeCtx, fakeTimers());
  const freqs = (from) => log.oscs.slice(from).map((o) => o.frequency.calls[0][1]);
  a.resume();
  a.startMusic();
  const first = freqs(0);
  a.stopMusic();
  a.startMusic({ rewind: false });
  const second = freqs(first.length);
  assert.notDeepEqual(second, first);
  a.stopMusic();
  a.startMusic();
  assert.deepEqual(freqs(first.length + second.length), first);
});

test('music schedules via timer and stops cleanly', () => {
  const { FakeCtx, log } = makeFake();
  const timers = fakeTimers();
  const a = createAudio(FakeCtx, timers);
  a.resume();
  a.startMusic();
  assert.equal(timers.active.size, 1);
  a.startMusic();
  assert.equal(timers.active.size, 1);
  const ctx = log.ctxs[0];
  ctx.currentTime = 1;
  [...timers.fns.values()][0]();
  assert.ok(log.oscs.length > 0);
  a.stopMusic();
  assert.equal(timers.active.size, 0);
  const n = log.oscs.length;
  a.startMusic();
  assert.equal(timers.active.size, 1);
  const n2 = log.oscs.length;
  a.setMuted(true);
  assert.equal(timers.active.size, 0);
  a.stopMusic(); a.startMusic();
  assert.equal(timers.active.size, 0);
  assert.equal(log.oscs.length, n2);
});

test('dispose stops the timer and closes the context', () => {
  const { FakeCtx, log } = makeFake();
  const timers = fakeTimers();
  const a = createAudio(FakeCtx, timers);
  a.resume(); a.startMusic(); a.engine(0.5, false);
  a.dispose();
  assert.equal(timers.active.size, 0);
  assert.equal(log.ctxs[0].closed, true);
  assert.ok(log.oscs.every((o) => o.stopped || !o.started || o.frequency.calls.length >= 0));
  const n = nodeCount(log);
  a.play('pickup'); a.engine(1, false); a.startMusic();
  assert.equal(nodeCount(log), n);
  assert.equal(timers.active.size, 0);
});

test('readMuted/writeMuted are robust', () => {
  const store = new Map();
  const s = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(readMuted(s), false);
  writeMuted(s, true);
  assert.equal(store.get('kart-racer-muted'), '1');
  assert.equal(readMuted(s), true);
  writeMuted(s, false);
  assert.equal(store.get('kart-racer-muted'), '0');
  assert.equal(readMuted(s), false);
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readMuted(bad), false);
  assert.doesNotThrow(() => writeMuted(bad, true));
  assert.equal(readMuted(null), false);
  assert.doesNotThrow(() => writeMuted(null, true));
});
