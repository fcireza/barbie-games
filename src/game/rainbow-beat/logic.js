// Rainbow Beat rules: pure, no DOM and no audio. Songs are deterministic note charts
// (time in seconds, lane 0-3, MIDI pitch) composed for this game; main.js plays them.
import { MUTED_KEY } from '../sound.js';

export const LANES = 4;
export const PERFECT_WINDOW = 0.05; // seconds either side of the note
export const GOOD_WINDOW = 0.12;
export const PASS_RATIO = 0.7;
export const POINTS = { perfect: 100, good: 50 };
export const MAX_MULTIPLIER = 4;
const EPS = 1e-9;
const CLEAN_EXTRAS = 0.1; // three stars: extras up to this share of the notes
const TIDY_EXTRAS = 0.5; // two stars

export const LANE_KEYS = {
  d: 0, f: 1, j: 2, k: 3,
  arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3,
};

export function laneForKey(key) {
  const lane = LANE_KEYS[String(key).toLowerCase()];
  return lane === undefined ? null : lane;
}

// delta = press time - note time (seconds).
export function judgeDelta(delta) {
  const d = Math.abs(delta);
  if (d <= PERFECT_WINDOW + EPS) return 'perfect';
  if (d <= GOOD_WINDOW + EPS) return 'good';
  return 'miss';
}

// --- Songs -----------------------------------------------------------------
// Melodies are written as "Note:beats" tokens on a C major pentatonic scale ("R" is a rest).
const SEMITONE = { C: 0, D: 2, E: 4, G: 7, A: 9 };
const DEGREE = { C: 0, D: 1, E: 2, G: 3, A: 4 };
const LEAD_IN = 2; // seconds of silence before the first note

function compose(id, bpm, melody) {
  const notes = [];
  let beat = 0;
  for (const token of melody.trim().split(/\s+/)) {
    const [name, len] = token.split(':');
    if (name !== 'R') {
      const octave = Number(name.slice(1));
      const pitch = 12 * (octave + 1) + SEMITONE[name[0]];
      const degree = DEGREE[name[0]] + 5 * octave;
      notes.push({ time: Math.round((LEAD_IN + (beat * 60) / bpm) * 1000) / 1000, lane: degree % LANES, pitch });
    }
    beat += Number(len);
  }
  return { id, bpm, notes };
}

// "Nube de algodón": slow, one note per beat.
const NUBE_A = 'C4:1 D4:1 E4:1 G4:1 E4:1 D4:1 C4:2';
const NUBE_B = 'E4:1 G4:1 A4:1 G4:1 E4:1 D4:1 C4:2';
const NUBE_C = 'G4:1 A4:1 C5:1 A4:1 G4:1 E4:1 D4:2';
// "Brisa de colores": medium, mixed beats and half-beats.
const BRISA_A = 'C4:.5 E4:.5 G4:1 A4:.5 G4:.5 E4:1 D4:.5 E4:.5 G4:.5 A4:.5 C5:1';
const BRISA_B = 'A4:.5 G4:.5 E4:.5 G4:.5 A4:1 C5:.5 A4:.5 G4:1 E4:.5 D4:.5 C4:1';
// "Aurora": fast, runs of half-beats.
const AURORA_A = 'C4:.5 D4:.5 E4:.5 G4:.5 A4:.5 G4:.5 E4:.5 D4:.5 C4:.5 E4:.5 G4:.5 C5:.5 A4:.5 G4:.5 E4:1';
const AURORA_B = 'A4:.5 C5:.5 D5:.5 C5:.5 A4:.5 G4:.5 E4:.5 G4:.5 A4:.5 G4:.5 E4:.5 D4:.5 C4:1 R:.5 E4:.5';

export const SONGS = [
  compose('nube', 84, [NUBE_A, NUBE_B, NUBE_A, NUBE_C, NUBE_B, 'C5:2'].join(' ')),
  compose('brisa', 108, [BRISA_A, BRISA_B, BRISA_A, BRISA_B, BRISA_A, 'C5:2'].join(' ')),
  compose('aurora', 132, [AURORA_A, AURORA_B, AURORA_A, AURORA_B, AURORA_A, AURORA_B, 'C5:2'].join(' ')),
];

// --- Run state (immutable updates) -------------------------------------------
export function createRun(song) {
  return {
    songId: song.id,
    notes: song.notes.map((n) => ({ ...n, result: null })),
    score: 0, combo: 0, maxCombo: 0, perfect: 0, good: 0, miss: 0, extra: 0,
  };
}

const multiplier = (combo) => Math.min(MAX_MULTIPLIER, 1 + Math.floor(combo / 10));

// Returns { run, judgement, extra }: judgement is 'perfect' | 'good' or null when nothing was hit. A press with no note in its
// window is an extra: it breaks the combo but is no miss. Before the first note's window and once every note is resolved,
// a press is only a press (the song has not started or is over), so the run is returned as it was.
export function pressLane(run, lane, time) {
  const i = run.notes.findIndex((n) => n.result === null && n.lane === lane && Math.abs(time - n.time) <= GOOD_WINDOW + EPS);
  if (i < 0) {
    const playing = time >= run.notes[0].time - GOOD_WINDOW - EPS && run.notes.some((n) => n.result === null);
    return playing ? { run: { ...run, combo: 0, extra: run.extra + 1 }, judgement: null, extra: true } : { run, judgement: null, extra: false };
  }
  const judgement = judgeDelta(time - run.notes[i].time);
  const combo = run.combo + 1;
  const notes = run.notes.slice();
  notes[i] = { ...notes[i], result: judgement };
  return {
    judgement,
    extra: false,
    run: {
      ...run,
      notes,
      combo,
      maxCombo: Math.max(run.maxCombo, combo),
      score: run.score + POINTS[judgement] * multiplier(combo),
      [judgement]: run[judgement] + 1,
    },
  };
}

// Marks pending notes that passed their good window as missed.
export function advance(run, time) {
  if (!run.notes.some((n) => n.result === null && time - n.time > GOOD_WINDOW + EPS)) return run;
  let missed = 0;
  const notes = run.notes.map((n) => {
    if (n.result === null && time - n.time > GOOD_WINDOW + EPS) { missed += 1; return { ...n, result: 'miss' }; }
    return n;
  });
  return { ...run, notes, miss: run.miss + missed, combo: 0 };
}

export const isFinished = (run) => run.notes.every((n) => n.result !== null);

// Rainbow meter 0..1: the share of the song's notes hit so far.
export const meter = (run) => (run.perfect + run.good) / run.notes.length;

export function summary(run) {
  const total = run.notes.length;
  const hits = run.perfect + run.good;
  const ratio = hits / total;
  const passed = ratio >= PASS_RATIO - EPS;
  const extras = run.extra / total;
  const stars = !passed ? 0 : run.miss === 0 && extras <= CLEAN_EXTRAS + EPS ? 3 : ratio >= 0.85 && extras <= TIDY_EXTRAS + EPS ? 2 : 1;
  return { hits, total, ratio, passed, stars, score: run.score, maxCombo: run.maxCombo, extra: run.extra };
}

// Page pause button (S4): only a song in progress pauses; menus (dog, songs) and results have nothing to pause.
export const pausedScreen = (screen) => (screen === 'play' ? 'paused' : screen);
export const resumedScreen = (screen) => (screen === 'paused' ? 'play' : screen);

// --- Feedback rules (pure: main.js only draws and plays them) ----------------
export const dbToGain = (db) => (Number.isFinite(db) ? 10 ** (db / 20) : 0);

// Every 10th hit, the same steps where the score multiplier grows.
export const comboMilestone = (combo) => (combo > 0 && combo % 10 === 0 ? combo : null);

// Hit cues walk up a pentatonic scale with the streak so repeated hits do not fatigue; levels are dB at the sfx bus.
const HIT_SCALE = [84, 86, 88, 91, 93];
const CUES = {
  perfect: (combo) => ({ midi: HIT_SCALE[combo % HIT_SCALE.length], db: -18 }),
  good: (combo) => ({ midi: HIT_SCALE[combo % HIT_SCALE.length] - 12, db: -23 }),
  miss: () => ({ midi: 48, db: -21 }),
  milestone: () => ({ midi: 79, db: -17 }),
};
export const cueFor = (kind, combo = 0) => (Object.hasOwn(CUES, kind) ? CUES[kind](Math.max(0, Math.floor(combo))) : null);

// 1 on each beat, easing to 0 before the next; 0 before the song starts or for a tempo that is not a number.
export function beatPulse(time, bpm) {
  if (!(time >= 0) || !(bpm > 0)) return 0;
  const phase = (time * bpm / 60) % 1;
  return (1 - phase) ** 3;
}

// Lanes of the notes that became misses between two states of one run.
export const missedLanes = (before, after) => after.notes.flatMap((n, i) => (n.result === 'miss' && before.notes[i].result === null ? [n.lane] : []));

// --- Touch rules (pure) ---------------------------------------------------------
// Canvas units of a target that is `min` CSS pixels on screen: min * canvasW / clientW (the canvas is shown at clientW CSS px).
export const touchSize = (canvasW, clientW, min = 44) => (clientW > 0 ? (min * canvasW) / clientW : min);

// The lane under canvas x. A tap up to `slack` units outside the board counts for the nearest lane; farther is null.
export function laneAt(x, x0, laneW, lanes, slack = 0) {
  if (!(x >= x0 - slack && x <= x0 + lanes * laneW + slack)) return null;
  return Math.max(0, Math.min(lanes - 1, Math.floor((x - x0) / laneW)));
}

// --- Records and mute (pure: storage and the records object are injected) ----------
export const recordFields = (songId) => ({ score: `${songId}-score`, stars: `${songId}-stars` });

// Submits a finished song to records.js; a new record is a better score or a better star count than an earlier result.
export function submitRecords(records, songId, { score, stars }) {
  const f = recordFields(songId);
  const a = records.submit(f.score, score);
  const b = records.submit(f.stars, stars);
  return { best: { score: a.best, stars: b.best }, isNew: a.isNew || b.isNew };
}

export const readMuted = (storage) => {
  try {
    return storage?.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
};

export function writeMuted(storage, muted) {
  try {
    storage?.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // the choice lasts for this visit
  }
}
