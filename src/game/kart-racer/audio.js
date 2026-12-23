// Procedural WebAudio for Dream Karts: every sound and the music are
// synthesized from oscillators and noise. No browser globals at import time.

const MUTED_KEY = 'kart-racer-muted';

export function readMuted(storage) {
  try {
    return storage?.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeMuted(storage, muted) {
  try {
    storage?.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // storage blocked: mute simply is not remembered
  }
}

const clamp01 = (n) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

export function engineFrequency(speedFrac, boosting = false) {
  const f = 55 + 120 * clamp01(speedFrac);
  return boosting ? f * 1.5 : f;
}

export function soundsFor(events) {
  const e = events || {};
  const out = [];
  if (e.pickup) out.push('pickup');
  if (e.hit) out.push('hit');
  if (e.boost && !e.miniTurbo) out.push('turbo');
  if (e.lap) out.push('lap');
  if (e.miniTurbo) out.push('miniTurbo');
  if (e.used && !['turbo', 'triple'].includes(e.used)) out.push(e.used); // a turbo is heard through its boost
  if (e.blocked) out.push('pop');
  if (e.shrunk) out.push('shrink');
  if (e.painted) out.push('paint');
  return out;
}

// ---- Music: original 8-bar loop, 8 eighth-note steps per bar, 132 bpm ----
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (name) => {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  const semis = NOTE[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((semis - 69) / 12);
};

// Melody: one entry per step ('-' = rest), bars of 8.
const MELODY = [
  'E5 - G5 - A5 - G5 E5', 'D5 - E5 - G5 - - -', 'C5 - E5 - G5 - A5 G5', 'E5 - D5 - C5 - - -',
  'A4 - C5 - E5 - D5 C5', 'B4 - D5 - G5 - - -', 'A5 - G5 - E5 - D5 E5', 'C5 - - - - - - -',
].map((b) => b.split(' '));
// Bass: root per bar, played on steps 0, 2, 4, 6 (Am-ish / C / F / G flavoured).
const BASS = ['C3', 'G2', 'A2', 'E2', 'F2', 'G2', 'A2', 'C3'];

const STEP_SECONDS = 60 / 132 / 2;

function buildSteps() {
  const steps = [];
  MELODY.forEach((bar, b) => {
    bar.forEach((m, s) => {
      const notes = [];
      if (m !== '-') notes.push({ freq: hz(m), dur: STEP_SECONDS * 1.6, type: 'square', gain: 0.05 });
      if (s % 2 === 0) notes.push({ freq: hz(BASS[b]), dur: STEP_SECONDS * 1.8, type: 'triangle', gain: 0.09 });
      steps.push(notes);
    });
  });
  return steps;
}

export const MUSIC = Object.freeze({
  bpm: 132,
  bars: 8,
  stepsPerBar: 8,
  stepSeconds: STEP_SECONDS,
  steps: buildSteps(),
});

export function musicStep(i) {
  const n = MUSIC.steps.length;
  return MUSIC.steps[((Math.trunc(i) % n) + n) % n];
}

// ---- Sound effects: each is a list of tone / noise segments ----
// tone: [type, startHz, endHz, offset, duration, peakGain]; noise: ['noise', offset, duration, peakGain]
const SOUNDS = {
  pickup: [['sine', 660, 990, 0, 0.1, 0.25], ['sine', 990, 1320, 0.09, 0.14, 0.25]],
  turbo: [['sawtooth', 180, 720, 0, 0.5, 0.18], ['noise', 0, 0.45, 0.12]],
  miniTurbo: [['square', 440, 880, 0, 0.18, 0.18], ['square', 660, 1320, 0.12, 0.2, 0.15]],
  hit: [['sawtooth', 220, 60, 0, 0.35, 0.3], ['noise', 0, 0.3, 0.3]],
  shell: [['square', 900, 200, 0, 0.3, 0.2], ['noise', 0, 0.15, 0.15]],
  banana: [['sine', 700, 150, 0, 0.35, 0.28], ['sine', 500, 120, 0.1, 0.3, 0.2]],
  winged: [['sawtooth', 300, 1200, 0, 0.45, 0.14], ['sine', 900, 1500, 0.1, 0.4, 0.18]],
  bubble: [['sine', 300, 900, 0, 0.25, 0.25], ['sine', 500, 1100, 0.12, 0.25, 0.18]],
  pop: [['sine', 900, 200, 0, 0.12, 0.3], ['noise', 0, 0.08, 0.2]],
  star: [['square', 523, 523, 0, 0.1, 0.14], ['square', 659, 659, 0.1, 0.1, 0.14], ['square', 784, 784, 0.2, 0.1, 0.14], ['square', 1047, 1319, 0.3, 0.35, 0.16]],
  bolt: [['noise', 0, 0.4, 0.3], ['sawtooth', 1400, 90, 0, 0.45, 0.2]],
  shrink: [['noise', 0, 0.25, 0.22], ['triangle', 900, 150, 0, 0.6, 0.3]],
  paint: [['sine', 220, 90, 0, 0.18, 0.3], ['noise', 0.03, 0.2, 0.2]],
  lap: [['triangle', 523, 523, 0, 0.12, 0.28], ['triangle', 659, 659, 0.12, 0.12, 0.28], ['triangle', 784, 784, 0.24, 0.25, 0.28]],
  beep: [['square', 440, 440, 0, 0.2, 0.22]],
  go: [['square', 880, 880, 0, 0.5, 0.25]],
  finish: [
    ['triangle', 523, 523, 0, 0.15, 0.28], ['triangle', 659, 659, 0.15, 0.15, 0.28],
    ['triangle', 784, 784, 0.3, 0.15, 0.28], ['triangle', 1047, 1047, 0.45, 0.5, 0.3],
  ],
};

export function createAudio(AudioCtor, timers = {}) {
  const setTimer = timers.setInterval || ((fn, ms) => globalThis.setInterval(fn, ms));
  const clearTimer = timers.clearInterval || ((id) => globalThis.clearInterval(id));
  let ctx = null;
  let master = null;
  let muted = false;
  let disposed = false;
  let engineOsc = null;
  let engineGain = null;
  let noiseBuffer = null;
  let musicTimer = null;
  let musicWanted = false;
  let nextStep = 0;
  let nextTime = 0;

  const live = () => ctx && !disposed;

  function tone(type, f0, f1, when, dur, peak, dest) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, when);
    if (f1 !== f0) osc.frequency.linearRampToValueAtTime(f1, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + Math.min(0.01, dur / 4));
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(dest || master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  function noise(when, dur, peak) {
    if (!noiseBuffer) {
      const len = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 0.5));
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate || 44100);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = noiseBuffer;
    g.gain.setValueAtTime(peak, when);
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    src.connect(g);
    g.connect(master);
    src.start(when);
    src.stop(when + dur + 0.02);
  }

  function scheduleMusic() {
    if (!live() || muted || !musicWanted) return;
    const now = ctx.currentTime;
    if (nextTime < now) nextTime = now + 0.05;
    while (nextTime < now + 0.3) {
      for (const n of musicStep(nextStep)) tone(n.type, n.freq, n.freq, nextTime, n.dur, n.gain);
      nextStep = (nextStep + 1) % MUSIC.steps.length;
      nextTime += MUSIC.stepSeconds;
    }
  }

  function clearMusicTimer() {
    if (musicTimer !== null) clearTimer(musicTimer);
    musicTimer = null;
  }

  function armMusic() {
    if (!live() || muted || !musicWanted || musicTimer !== null) return;
    nextTime = ctx.currentTime + 0.05;
    scheduleMusic();
    musicTimer = setTimer(scheduleMusic, 100);
  }

  return {
    resume() {
      if (!AudioCtor || disposed) return;
      if (!ctx) {
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = 0.6;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume?.();
      armMusic();
    },
    setMuted(value) {
      muted = Boolean(value);
      if (muted) {
        clearMusicTimer();
        if (live() && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      } else {
        armMusic();
      }
    },
    isMuted: () => muted,
    engine(speedFrac, boosting) {
      if (!live()) return;
      if (!engineOsc) {
        engineOsc = ctx.createOscillator();
        engineGain = ctx.createGain();
        engineOsc.type = 'sawtooth';
        engineGain.gain.value = 0;
        engineOsc.connect(engineGain);
        engineGain.connect(master);
        engineOsc.start();
      }
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(engineFrequency(speedFrac, boosting), t, 0.08);
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.03 + 0.05 * clamp01(speedFrac), t, 0.1);
    },
    engineOff() {
      if (live() && engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    play(name) {
      const spec = SOUNDS[name];
      if (!spec) throw new Error(`Unknown sound: ${name}`);
      if (!live() || muted) return;
      const t = ctx.currentTime;
      for (const s of spec) {
        if (s[0] === 'noise') noise(t + s[1], s[2], s[3]);
        else tone(s[0], s[1], s[2], t + s[3], s[4], s[5]);
      }
    },
    startMusic({ rewind = true } = {}) {
      musicWanted = true;
      if (rewind) nextStep = 0;
      armMusic();
    },
    stopMusic() {
      musicWanted = false;
      clearMusicTimer();
    },
    dispose() {
      musicWanted = false;
      clearMusicTimer();
      if (engineOsc) {
        try { engineOsc.stop(); } catch { /* already stopped */ }
        engineOsc = null;
        engineGain = null;
      }
      const c = ctx;
      disposed = true;
      ctx = null;
      master = null;
      try { c?.close?.(); } catch { /* ignore */ }
    },
  };
}
