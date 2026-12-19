// Shared, pure game-feel helpers: easings, trauma-based shake, hit-stop and the reduced-motion check.
// No DOM and no clock: callers pass time in. Times are seconds, except hit-stop's trigger (milliseconds).

const clamp01 = (t) => Math.min(1, Math.max(0, t));

// ---- Easings: t in [0, 1] (clamped) -> eased progress ----
export const easeOutCubic = (t) => 1 - (1 - clamp01(t)) ** 3;
export function easeOutBack(t, overshoot = 1.70158) {
  const c = clamp01(t) - 1;
  return 1 + (overshoot + 1) * c ** 3 + overshoot * c ** 2;
}
export const easeInOutQuad = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
};

// ---- Trauma: 0..1, decays linearly; the shake strength is trauma squared ----
export const addTrauma = (trauma, amount) => Math.min(1, trauma + Math.max(0, amount));
export const decayTrauma = (trauma, dt, rate) => Math.max(0, trauma - rate * dt);

// Offset in pixels for this instant: deterministic in `time`, at most maxPx on each axis.
export function shakeOffset(trauma, time, maxPx) {
  const power = trauma * trauma;
  if (power <= 0) return { x: 0, y: 0 };
  return {
    x: maxPx * power * Math.sin(time * 61.7 + 1.3),
    y: maxPx * power * Math.sin(time * 47.3 + 4.1),
  };
}

// ---- Hit-stop: update(dt) gives the dt the simulation should use ----
export function createHitStop() {
  let left = 0; // seconds of freeze still to serve
  return {
    // A later hit never shortens a stop in progress, and stops never add up.
    trigger(ms) {
      if (Number.isFinite(ms) && ms > 0) left = Math.max(left, ms / 1000);
    },
    update(dt) {
      if (left <= 0) return dt;
      const spent = Math.min(left, dt);
      left -= spent;
      return dt - spent;
    },
    active: () => left > 0,
  };
}

// True when the player asked the system for less motion; false when it cannot be asked.
export function reducedMotion() {
  try {
    return typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}
