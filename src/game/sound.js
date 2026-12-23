// Small sound effects shared by the original games that have no audio engine of their own: synthesised, no files.
// createSound({ storage }) -> { play(name, { streak }), muted(), toggle() }. The audio context is made on the first sound,
// which always follows a press. Mute is remembered in one key for every game that uses this module.
export const MUTED_KEY = 'barbie-games-muted';
export const MAX_SOUND_SECONDS = 1.6;
const MASTER = 0.7;
const ATTACK_S = 0.008;
const MAX_ACTIVE = 14; // voices at once; extra sounds are dropped, never queued
const STREAK = [0, 2, 4, 7, 9, 12, 14, 16]; // major pentatonic steps: a streak climbs and never clashes

const hz = (semitones) => 440 * 2 ** (semitones / 12); // from A4: C5 = 3, E5 = 7, G5 = 10, C6 = 15
const tone = (st, at, dur, db, wave = 'sine', to = st) => ({ freq: hz(st), to: hz(to), at, dur, db, wave });
const run = (list, step, dur, db, wave) => list.map((st, i) => tone(st, i * step, dur, db, wave));

export const SOUNDS = {
  tap: [tone(12, 0, 0.06, -20, 'triangle')], // a menu press
  step: [tone(5, 0, 0.09, -20, 'triangle', 9)], // something small changed: a drop, a card turned, a word said
  pick: run([3, 10], 0.07, 0.16, -17, 'triangle'), // a character or an outfit chosen
  collect: [tone(15, 0, 0.12, -16), tone(27, 0.03, 0.14, -24)], // climbs with the streak
  match: run([3, 7, 10], 0.07, 0.22, -15, 'triangle'),
  miss: [tone(-5, 0, 0.18, -18, 'sine', -8)], // soft: a mistake is not a scolding
  hit: [tone(-9, 0, 0.22, -13, 'triangle', -19), tone(3, 0, 0.08, -20, 'triangle', -9)],
  stage: run([3, 7, 10, 15], 0.09, 0.3, -14, 'triangle'),
  win: [...run([3, 7, 10, 15, 19], 0.11, 0.35, -14, 'triangle'), tone(15, 0.62, 0.8, -16), tone(19, 0.62, 0.8, -18), tone(22, 0.62, 0.8, -20)],
  lose: run([7, 3, 0, -5], 0.15, 0.32, -16, 'triangle'),
  record: run([15, 19, 22, 27, 22, 27], 0.08, 0.2, -18),
};

// The voices of a sound; `streak` (0 and up) raises the pitch for 'collect' and 'match'.
export function voicesOf(name, { streak = 0 } = {}) {
  if (!Object.hasOwn(SOUNDS, name)) return [];
  const climbs = name === 'collect' || name === 'match';
  const k = climbs ? 2 ** (STREAK[Math.min(STREAK.length - 1, Math.max(0, Math.trunc(streak) || 0))] / 12) : 1;
  return SOUNDS[name].map((v) => ({ ...v, freq: v.freq * k, to: v.to * k }));
}

function readMuted(storage) {
  try {
    return storage?.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function createSound({ storage, AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext } = {}) {
  let muted = readMuted(storage);
  let audio = null; // { ctx, master }
  let dead = !AudioCtx;
  let ends = []; // when each sounding voice stops

  const open = () => {
    if (audio || dead) return audio;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = MASTER;
      const limiter = ctx.createDynamicsCompressor();
      master.connect(limiter);
      limiter.connect(ctx.destination);
      audio = { ctx, master };
    } catch {
      dead = true; // no audio on this device: the games play on in silence
    }
    return audio;
  };

  return {
    muted: () => muted,
    toggle() {
      muted = !muted;
      audio?.master.gain.setTargetAtTime(muted ? 0 : MASTER, audio.ctx.currentTime, 0.01);
      try {
        storage?.setItem(MUTED_KEY, muted ? '1' : '0');
      } catch {
        // the choice lasts for this visit
      }
    },
    play(name, options) {
      if (muted || !open()) return;
      const { ctx, master } = audio;
      if (ctx.state !== 'running') Promise.resolve(ctx.resume()).catch(() => {});
      const now = ctx.currentTime;
      ends = ends.filter((t) => t > now);
      for (const v of voicesOf(name, options)) {
        if (ends.length >= MAX_ACTIVE) return;
        const start = now + v.at;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = v.wave;
        osc.frequency.setValueAtTime(v.freq, start);
        if (v.to !== v.freq) osc.frequency.exponentialRampToValueAtTime(v.to, start + v.dur);
        env.gain.setValueAtTime(0, start);
        env.gain.linearRampToValueAtTime(10 ** (v.db / 20), start + ATTACK_S);
        env.gain.exponentialRampToValueAtTime(0.0001, start + v.dur);
        osc.connect(env);
        env.connect(master);
        osc.onended = () => env.disconnect();
        osc.start(start);
        osc.stop(start + v.dur + 0.02);
        ends.push(start + v.dur);
      }
    },
  };
}
