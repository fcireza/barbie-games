// Style Chests sound (pass 4). Pure data and helpers: no AudioContext, no DOM, nothing runs at import (browser and Node safe).
// main.js owns the Web Audio graph (buses -> master gain (mute) -> limiter) and plays what these tables say.
//
//   EVENTS                       the event names, in the order the game meets them
//   SFX                          { event: [voice] } where a voice is { wave, freq | freqs, start, dur, gainDb, slideTo?, step? }
//                                `freqs` is an arpeggio: note i starts at start + i * step. `show_done` is { star_1, star_2, star_3 }.
//   voicesFor(event, { variant, stars }) -> flat voices (one frequency each, absolute `start`), pitch shifted by the variant
//   totalDuration(event, opts)   -> seconds until the last voice ends
//   peakVoices(event, opts)      -> most voices sounding at once inside one event
//   busOf(event)                 -> 'ui' (small interface sounds) or 'sfx' (the rewards)
//   resultCues(stars)            -> [{ t, event, variant?, stars? }] the result screen's timeline (one star at a time, then the jingle)
//   meterCross(prev, now)        -> variant (0 for the 2-star mark, 2 for the 3-star mark) when the jury score crosses it upward, else null
//   masterGain(muted), dbToGain(db), pitchOf(semitones, base), VARIANT_SEMITONES
//   MAX_VOICES, canStartVoice(active), activeAt(voices, t)   -> the polyphony cap
import { STAR_THRESHOLDS } from './data.js';

export const MAX_VOICES = 6;
export const MASTER_LEVEL = 0.8; // linear gain of the master when sound is on (the limiter after it is the safety net)
export const MAX_EVENT_SECONDS = 1.6;
export const FREQ_MIN = 80;
export const FREQ_MAX = 4000;
export const MAX_VOICE_DB = -9; // no single voice is louder than this
export const VARIANT_SEMITONES = [0, 2, 4]; // a major second and a major third up: repeats stay consonant

export const dbToGain = (db) => (Number.isFinite(db) ? 10 ** (db / 20) : 0);
export const pitchOf = (semitones, base = 440) => base * 2 ** (semitones / 12);
export const masterGain = (muted) => (muted ? 0 : MASTER_LEVEL);
export const canStartVoice = (active) => Number.isFinite(active) && active < MAX_VOICES;

// Note helper for the table: semitones above A4 (440 Hz) -> Hz with 2 decimals. C5 = 3, E5 = 7, G5 = 10, C6 = 15.
const hz = (st) => Math.round(pitchOf(st, 440) * 100) / 100;
const notes = (list) => list.map(hz);

export const EVENTS = ['tap', 'tab', 'shake', 'reveal_common', 'reveal_rare', 'reveal_magic', 'duplicate', 'brillos_ticket', 'star', 'show_done', 'error', 'meter_tick', 'equip'];

export const SFX = {
  tap: [{ wave: 'triangle', freq: hz(12), start: 0, dur: 0.06, gainDb: -14 }],
  tab: [
    { wave: 'sine', freq: hz(7), start: 0, dur: 0.08, gainDb: -14 },
    { wave: 'sine', freq: hz(14), start: 0.05, dur: 0.1, gainDb: -15 },
  ],
  shake: [ // three low wobbles while the chest squashes (anticipation lasts 0.45 s)
    { wave: 'triangle', freq: 132, slideTo: 112, start: 0, dur: 0.14, gainDb: -13 },
    { wave: 'triangle', freq: 124, slideTo: 104, start: 0.15, dur: 0.14, gainDb: -13 },
    { wave: 'triangle', freq: 116, slideTo: 96, start: 0.3, dur: 0.14, gainDb: -14 },
  ],
  reveal_common: [
    { wave: 'sine', freq: hz(15), start: 0, dur: 0.45, gainDb: -11 },
    { wave: 'sine', freq: hz(19), start: 0.12, dur: 0.5, gainDb: -12 },
  ],
  reveal_rare: [
    { wave: 'sine', freqs: notes([3, 7, 10, 15, 19]), start: 0, step: 0.08, dur: 0.3, gainDb: -11 },
    { wave: 'triangle', freq: hz(22), start: 0.42, dur: 0.5, gainDb: -14 }, // the shimmering top
  ],
  reveal_magic: [
    { wave: 'triangle', freqs: notes([-9, -5, -2, 3, 7, 10, 15]), start: 0, step: 0.11, dur: 0.3, gainDb: -11 }, // the rising climb
    { wave: 'sine', freq: hz(15), start: 0.82, dur: 0.75, gainDb: -12 }, // the landing chord
    { wave: 'sine', freq: hz(19), start: 0.82, dur: 0.75, gainDb: -14 },
    { wave: 'sine', freq: hz(22), start: 0.82, dur: 0.7, gainDb: -15 },
    { wave: 'sine', freqs: notes([27, 31, 34, 31, 27, 34]), start: 0.85, step: 0.1, dur: 0.16, gainDb: -20 }, // the shimmer on top
  ],
  duplicate: [
    { wave: 'triangle', freq: hz(24), start: 0, dur: 0.05, gainDb: -14 },
    { wave: 'triangle', freq: hz(28), start: 0.05, dur: 0.1, gainDb: -14 },
  ],
  brillos_ticket: [
    { wave: 'sine', freq: hz(19), start: 0, dur: 0.6, gainDb: -11 },
    { wave: 'sine', freq: hz(31), start: 0, dur: 0.35, gainDb: -18 }, // an overtone that makes it a ding
  ],
  star: [{ wave: 'triangle', freq: 600, slideTo: 1000, start: 0, dur: 0.22, gainDb: -12 }],
  show_done: {
    star_1: [{ wave: 'sine', freqs: notes([3, 7]), start: 0, step: 0.12, dur: 0.4, gainDb: -12 }],
    star_2: [{ wave: 'sine', freqs: notes([3, 7, 10, 15]), start: 0, step: 0.1, dur: 0.35, gainDb: -11 }],
    star_3: [
      { wave: 'sine', freqs: notes([3, 7, 10, 15, 19, 22]), start: 0, step: 0.09, dur: 0.3, gainDb: -11 },
      { wave: 'triangle', freq: hz(22), start: 0.55, dur: 0.6, gainDb: -13 },
      { wave: 'sine', freq: hz(27), start: 0.55, dur: 0.6, gainDb: -16 },
    ],
  },
  error: [
    { wave: 'sine', freq: 220, slideTo: 165, start: 0, dur: 0.16, gainDb: -13 },
    { wave: 'sine', freq: 165, slideTo: 139, start: 0.12, dur: 0.2, gainDb: -14 },
  ],
  meter_tick: [{ wave: 'sine', freq: 700, slideTo: 1000, start: 0, dur: 0.09, gainDb: -14 }],
  equip: [
    { wave: 'triangle', freq: 400, slideTo: 1400, start: 0, dur: 0.22, gainDb: -16 },
    { wave: 'sine', freq: hz(26), start: 0.15, dur: 0.12, gainDb: -16 },
  ],
};

const UI_EVENTS = new Set(['tap', 'tab', 'error', 'meter_tick', 'equip']);
export const busOf = (event) => (UI_EVENTS.has(event) ? 'ui' : 'sfx');

const variantOf = (variant) => (Number.isInteger(variant) && variant >= 0 && variant < VARIANT_SEMITONES.length ? variant : 0);
const starsOf = (stars) => Math.min(3, Math.max(1, Number.isFinite(stars) ? Math.round(stars) : 1));

// The flat voices of an event: arpeggios expanded to one voice per note, pitch shifted by the variant (0..2).
// Unknown events give []. `show_done` follows `stars` (1..3).
export function voicesFor(event, { variant = 0, stars = 1 } = {}) {
  const entry = SFX[event];
  const table = event === 'show_done' && entry ? entry[`star_${starsOf(stars)}`] : entry;
  if (!Array.isArray(table)) return [];
  const k = 2 ** (VARIANT_SEMITONES[variantOf(variant)] / 12);
  const out = [];
  for (const v of table) {
    const freqs = v.freqs ?? [v.freq];
    freqs.forEach((f, i) => {
      const note = { wave: v.wave, freq: Math.round(f * k * 100) / 100, start: Math.round((v.start + i * (v.step ?? 0)) * 1000) / 1000, dur: v.dur, gainDb: v.gainDb };
      if (v.slideTo) note.slideTo = Math.round(v.slideTo * k * 100) / 100;
      out.push(note);
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

export const totalDuration = (event, opts) => Math.round(voicesFor(event, opts).reduce((m, v) => Math.max(m, v.start + v.dur), 0) * 1000) / 1000;

// How many of `voices` (anything with start and dur) sound at time `t`.
export const activeAt = (voices, t) => voices.filter((v) => v.start <= t + 1e-9 && t < v.start + v.dur - 1e-9).length;

export function peakVoices(event, opts) {
  const voices = voicesFor(event, opts);
  return voices.reduce((m, v) => Math.max(m, activeAt(voices, v.start)), 0);
}

// The result screen: star i lights at 0.25 + i * 0.3 s (the drawing eases each star in over 0.3 s); the jingle follows the last one.
export const STAR_FIRST = 0.25;
export const STAR_STEP = 0.3;
export function resultCues(stars) {
  const n = starsOf(stars);
  const cues = [];
  for (let i = 0; i < n; i += 1) cues.push({ t: Math.round((STAR_FIRST + i * STAR_STEP) * 1000) / 1000, event: 'star', variant: i });
  cues.push({ t: Math.round((STAR_FIRST + n * STAR_STEP + 0.1) * 1000) / 1000, event: 'show_done', stars: n });
  return cues;
}

// The live jury score crossed the 2-star (5) or 3-star (9) mark upward: the variant to play (the higher mark sounds higher).
export function meterCross(prev, now) {
  if (!Number.isFinite(prev) || !Number.isFinite(now)) return null;
  if (prev < STAR_THRESHOLDS.three && now >= STAR_THRESHOLDS.three) return 2;
  if (prev < STAR_THRESHOLDS.two && now >= STAR_THRESHOLDS.two) return 0;
  return null;
}
