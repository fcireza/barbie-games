// Casa de Patitas sound (game-loop pass 3). Small synthesized cues (Web Audio, no files, no dependencies), quiet and soft: it is a calm
// pet game for a child. Same pattern as Style Chests (voices as DATA here, the graph built on the first gesture, a mute that is a master
// gain of 0), and the mute is the one of every game (../audio.js), outside the pet save. Nothing runs at import.
//
//   CUES                          { name: { throttle (s), voices: [voice] } }; a voice is { wave: 'sine' | 'triangle', freq | freqs, start, dur,
//                                 gainDb, step?, slideTo?, trem?: { hz, depth } }. `freqs` is an arpeggio (note i starts at start + i * step);
//                                 `trem` is a soft amplitude tremolo (the purr). No square or saw waves, every cue ends under MAX_CUE_S.
//   CUE_NAMES                     the names: feed eatDone pet play wash buy cant greet sleep wake levelUp goal heart
//   voicesFor(cue, { variant })   -> flat voices (one frequency each, absolute start), pitch shifted by variant 0..2 (0, 2, 4 semitones)
//   totalDuration(cue), peakVoices(cue), masterGain(muted), dbToGain, pitchOf, activeAt   (the last three are Style Chests' helpers, reused)
//   createSound({ createContext, storage, clock, isPaused, isHidden }) -> the controller. All injected, so Node tests run it with a fake:
//       createContext() -> an AudioContext (may throw or return nothing: the game then plays silent, nothing here ever throws)
//       storage { getItem, setItem } | null; clock () -> seconds (the throttles); isPaused () / isHidden () -> boolean
//     .unlock()      call from a pointer or key GESTURE: creates the graph (voice -> master gain -> limiter -> speakers) once, never before a
//                    gesture, and resumes it. Nothing is created while muted (unmuting is a gesture too).
//     .play(cue, { variant, delay }) -> boolean: whether it was scheduled. False (and no node created) when muted, paused, hidden, before
//                    the first gesture, inside the cue's throttle window, or for an unknown name. At most MAX_VOICES voices sound at once: a
//                    voice that would be the 5th at its start is dropped (the newest loses).
//     .toggleMute() / .setMuted(m) -> the muted state, kept for every game (../audio.js); .muted
//     .sync()        call when the pause or the tab visibility changes: suspends the graph while frozen, resumes it afterwards
//   Reduced motion does NOT silence the game: only the mute does.
import { TAIL_S, limited, playVoice, readMuted, writeMuted } from '../audio.js';
import { dbToGain, pitchOf, activeAt } from '../style-chests/sound.js';

export { dbToGain, pitchOf, activeAt };
export const MAX_VOICES = 4;
export const MASTER_LEVEL = 0.18; // linear gain of the master when sound is on; the limiter after it is only a safety net
export const MAX_CUE_S = 1.2;
export const FREQ_MIN = 80;
export const FREQ_MAX = 4000;
export const MAX_VOICE_DB = -4; // no single voice is louder than this (before the 0.18 master)
export const MAX_TREM_HZ = 40;
export const WAVES = ['sine', 'triangle'];
export const VARIANT_SEMITONES = [0, 2, 4];

export const masterGain = (muted) => (muted ? 0 : MASTER_LEVEL);

// Semitones above A4 (440 Hz) -> Hz with 2 decimals. C5 = 3, E5 = 7, G5 = 10, C6 = 15, E6 = 19, G6 = 22, C7 = 27.
const hz = (st) => Math.round(pitchOf(st, 440) * 100) / 100;
const notes = (list) => list.map(hz);

export const CUES = {
  feed: { throttle: 0.3, voices: [ // a soft munch: two short low blips
    { wave: 'triangle', freq: 190, slideTo: 150, start: 0, dur: 0.09, gainDb: -9 },
    { wave: 'triangle', freq: 175, slideTo: 140, start: 0.15, dur: 0.1, gainDb: -10 },
  ] },
  eatDone: { throttle: 0.5, voices: [ // a little happy two-note
    { wave: 'sine', freq: hz(3), start: 0, dur: 0.14, gainDb: -10 },
    { wave: 'sine', freq: hz(10), start: 0.12, dur: 0.32, gainDb: -10 },
  ] },
  pet: { throttle: 1, voices: [ // a tiny purr: a low soft tremolo (held drags play one per second at most)
    { wave: 'sine', freq: 110, start: 0, dur: 0.6, gainDb: -8, trem: { hz: 22, depth: 0.55 } },
    { wave: 'triangle', freq: 220, start: 0.02, dur: 0.55, gainDb: -18, trem: { hz: 22, depth: 0.55 } },
  ] },
  play: { throttle: 0.3, voices: [ // a bouncy pair
    { wave: 'triangle', freq: 392, slideTo: 523, start: 0, dur: 0.12, gainDb: -11 },
    { wave: 'triangle', freq: 523, slideTo: 659, start: 0.17, dur: 0.16, gainDb: -11 },
  ] },
  wash: { throttle: 0.2, voices: [ // a soft rising bubble blip per scrub stroke
    { wave: 'sine', freq: 520, slideTo: 900, start: 0, dur: 0.09, gainDb: -14 },
  ] },
  buy: { throttle: 0.3, voices: [ // a bright chime
    { wave: 'sine', freqs: notes([15, 22]), start: 0, step: 0.09, dur: 0.5, gainDb: -9 },
    { wave: 'sine', freq: hz(27), start: 0.09, dur: 0.4, gainDb: -18 },
  ] },
  cant: { throttle: 0.4, voices: [ // a gentle low double note, not a buzzer
    { wave: 'sine', freq: 247, start: 0, dur: 0.12, gainDb: -12 },
    { wave: 'sine', freq: 220, start: 0.14, dur: 0.18, gainDb: -13 },
  ] },
  greet: { throttle: 1, voices: [ // a short yip
    { wave: 'triangle', freq: 520, slideTo: 880, start: 0, dur: 0.09, gainDb: -12 },
    { wave: 'triangle', freq: 700, slideTo: 1000, start: 0.11, dur: 0.07, gainDb: -14 },
  ] },
  sleep: { throttle: 2, voices: [ // a falling lullaby
    { wave: 'sine', freqs: notes([10, 3, -2]), start: 0, step: 0.24, dur: 0.38, gainDb: -12 },
  ] },
  wake: { throttle: 2, voices: [ // two soft rising notes
    { wave: 'sine', freqs: notes([-2, 3]), start: 0, step: 0.13, dur: 0.26, gainDb: -12 },
  ] },
  levelUp: { throttle: 2, voices: [ // she grew: a climbing arpeggio and a held top
    { wave: 'sine', freqs: notes([3, 7, 10, 15]), start: 0, step: 0.1, dur: 0.28, gainDb: -10 },
    { wave: 'triangle', freq: hz(22), start: 0.4, dur: 0.5, gainDb: -16 },
  ] },
  goal: { throttle: 3, voices: [ // something became affordable: a soft sparkle
    { wave: 'sine', freqs: notes([19, 22, 27]), start: 0, step: 0.07, dur: 0.2, gainDb: -15 },
  ] },
  heart: { throttle: 0.1, voices: [ // a heart gained: a tiny tick
    { wave: 'sine', freq: 1318, start: 0, dur: 0.05, gainDb: -16 },
  ] },
};
export const CUE_NAMES = Object.keys(CUES);

const variantOf = (v) => (Number.isInteger(v) && v >= 0 && v < VARIANT_SEMITONES.length ? v : 0);
const round = (x, k = 100) => Math.round(x * k) / k;

// The flat voices of a cue: arpeggios expanded to one voice per note, pitch shifted by the variant. Unknown cues give [].
export function voicesFor(cue, { variant = 0 } = {}) {
  const entry = Object.hasOwn(CUES, cue) ? CUES[cue] : null;
  if (!entry) return [];
  const k = 2 ** (VARIANT_SEMITONES[variantOf(variant)] / 12);
  const out = [];
  for (const v of entry.voices) {
    (v.freqs ?? [v.freq]).forEach((f, i) => {
      const note = { wave: v.wave, freq: round(f * k), start: round(v.start + i * (v.step ?? 0), 1000), dur: v.dur, gainDb: v.gainDb };
      if (v.slideTo) note.slideTo = round(v.slideTo * k);
      if (v.trem) note.trem = v.trem;
      out.push(note);
    });
  }
  return out.sort((a, b) => a.start - b.start);
}
export const totalDuration = (cue, opts) => round(voicesFor(cue, opts).reduce((m, v) => Math.max(m, v.start + v.dur), 0), 1000);
export function peakVoices(cue, opts) {
  const voices = voicesFor(cue, opts);
  return voices.reduce((m, v) => Math.max(m, activeAt(voices, v.start)), 0);
}

// ---- The Web Audio graph ----
function buildGraph(ctx, muted) {
  const master = ctx.createGain();
  master.gain.value = masterGain(muted);
  limited(ctx, master);
  return { ctx, master, live: [] };
}

// Whether one more voice over [from, to] keeps every instant of it at MAX_VOICES or fewer (voices that start inside it count too).
const roomFor = (live, from, to) => [from, ...live.filter((v) => v.start > from && v.start < to).map((v) => v.start)].every((t) => activeAt(live, t) < MAX_VOICES);

export function createSound({ createContext, storage = null, clock, isPaused = () => false, isHidden = () => false } = {}) {
  const now = typeof clock === 'function' ? clock : () => (globalThis.performance?.now?.() ?? Date.now()) / 1000;
  let muted = readMuted(storage);
  let graph = null;
  let failed = false; // a context that could not be made is never retried: the game plays silent
  const last = new Map(); // cue -> the clock time it last played

  const frozen = () => { try { return Boolean(isPaused()) || Boolean(isHidden()); } catch { return false; } };
  const resumeGraph = () => { try { graph?.ctx.resume?.()?.catch?.(() => {}); } catch { /* blocked until a gesture */ } };
  const suspendGraph = () => { try { graph?.ctx.suspend?.()?.catch?.(() => {}); } catch { /* already closed */ } };

  const unlock = () => {
    if (muted || failed) return;
    if (!graph) {
      try {
        const ctx = typeof createContext === 'function' ? createContext() : null;
        if (!ctx) { failed = true; return; }
        graph = buildGraph(ctx, muted);
      } catch {
        graph = null;
        failed = true;
        return;
      }
    }
    if (!frozen() && graph.ctx.state !== 'running') resumeGraph();
  };

  const play = (cue, { variant = 0, delay = 0 } = {}) => {
    if (muted || !graph || frozen() || !Object.hasOwn(CUES, cue)) return false;
    const t = now();
    const prev = last.get(cue);
    if (Number.isFinite(prev) && t >= prev && t - prev < CUES[cue].throttle) return false;
    try {
      const { ctx } = graph;
      const base = ctx.currentTime + 0.01 + (Number.isFinite(delay) ? Math.max(0, delay) : 0);
      graph.live = graph.live.filter((v) => v.start + v.dur > ctx.currentTime);
      let any = false;
      for (const v of voicesFor(cue, { variant })) {
        const at = base + v.start;
        if (!roomFor(graph.live, at, at + v.dur + TAIL_S)) continue; // the newest voice is the one dropped
        graph.live.push({ start: at, dur: v.dur + TAIL_S });
        playVoice(ctx, graph.master, v, at);
        any = true;
      }
      if (any) last.set(cue, t);
      return any;
    } catch {
      return false;
    }
  };

  const setMuted = (value) => {
    muted = value === true;
    writeMuted(storage, muted);
    if (graph) {
      try {
        const gain = graph.master.gain;
        if (gain.setTargetAtTime) gain.setTargetAtTime(masterGain(muted), graph.ctx.currentTime, 0.015);
        else gain.value = masterGain(muted);
      } catch { /* the graph is gone: silent */ }
    }
    if (!muted) unlock(); // unmuting is always a click or a key
    return muted;
  };

  const sync = () => {
    if (!graph) return;
    if (frozen()) suspendGraph();
    else if (!muted && graph.ctx.state === 'suspended') resumeGraph();
  };

  return {
    unlock,
    play,
    setMuted,
    toggleMute: () => setMuted(!muted),
    sync,
    get muted() { return muted; },
    get ready() { return graph !== null; },
  };
}
