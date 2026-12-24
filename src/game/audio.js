// What the sound of every game shares: the mute, kept once for all of them, and the pieces of a Web Audio graph. Import-safe in Node.
//
//   readMuted(storage) / writeMuted(storage, muted): the one mute. Until it is written, the choice made in a game that used to keep its own counts.
//   limited(ctx, node): node -> a limiter at -6 dB (a safety net when voices pile up) -> the speakers.
//   playVoice(ctx, out, voice, at): one oscillator with a quick attack and an exponential release (no clicks), done TAIL_S after its envelope.
//       voice: { wave, freq, slideTo?, dur, gainDb, trem?: { hz, depth } }.
//   dbToGain(db)
export const MUTED_KEY = 'barbie-games-muted';
const OLD_KEYS = ['kart-racer-muted', 'barbie-games-pet-sound', 'barbie-games-closet']; // 1, or an object with muted: true
const wasMuted = (text) => {
  try {
    const value = JSON.parse(text ?? 'null');
    return value === 1 || value?.muted === true;
  } catch {
    return false;
  }
};
export const TAIL_S = 0.03;
const ATTACK_S = 0.012;

export const dbToGain = (db) => (Number.isFinite(db) ? 10 ** (db / 20) : 0);

export function readMuted(storage) {
  try {
    const kept = storage?.getItem(MUTED_KEY) ?? null;
    return kept === null ? OLD_KEYS.some((key) => wasMuted(storage?.getItem(key))) : kept === '1';
  } catch {
    return false;
  }
}

export function writeMuted(storage, muted) {
  try {
    storage?.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // the choice lasts for this visit
  }
}

export function limited(ctx, node) {
  let out = node;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    node.connect(limiter);
    out = limiter;
  }
  out.connect(ctx.destination);
}

export function playVoice(ctx, out, v, at) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const peak = dbToGain(v.gainDb);
  osc.type = v.wave;
  osc.frequency.setValueAtTime(v.freq, at);
  if (v.slideTo) osc.frequency.exponentialRampToValueAtTime(v.slideTo, at + v.dur * 0.9);
  const attack = Math.min(ATTACK_S, v.dur * 0.25);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  if (v.trem) { // a soft tremolo, as ripples of its own gain
    const half = 1 / (2 * v.trem.hz);
    for (let i = 1, t = at + attack + half; t < at + v.dur - 0.06; i += 1, t += half) g.gain.linearRampToValueAtTime(peak * (i % 2 ? 1 - v.trem.depth : 1), t);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, at + v.dur);
  osc.connect(g);
  g.connect(out);
  osc.onended = () => { try { g.disconnect(); } catch { /* already gone */ } };
  osc.start(at);
  osc.stop(at + v.dur + TAIL_S);
}
