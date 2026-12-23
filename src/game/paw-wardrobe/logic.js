// Pure wardrobe state: current dog, the look being edited and whether the last change could not be stored.
// Every change is stored as it is made (same keys and format as Save), so leaving never loses the look.
// Storage is injected (may be null or throw); persistence goes through look.js.
import { easeOutBack, easeOutCubic } from '../feel.js';
import { DOGS, LOOK_OPTIONS, defaultLook, loadDog, loadLook, saveDog, saveLook } from '../look.js';

export function createWardrobe(storage) {
  let dog = loadDog(storage);
  let look = loadLook(storage, dog);
  let dirty = false;
  let paused = false; // only the preview animation pauses; choosing options keeps working

  return {
    get dog() { return dog; },
    get look() { return { ...look }; },
    get dirty() { return dirty; },
    get paused() { return paused; },
    pause() {
      if (paused) return false;
      paused = true;
      return true;
    },
    resume() {
      if (!paused) return false;
      paused = false;
      return true;
    },
    select(group, id) {
      if (!Object.hasOwn(LOOK_OPTIONS, group) || !LOOK_OPTIONS[group].includes(id)) return false;
      look[group] = id;
      dirty = !saveLook(storage, dog, look);
      return true;
    },
    reset() {
      look = defaultLook(dog);
      dirty = !saveLook(storage, dog, look);
    },
    save() {
      const ok = saveLook(storage, dog, look);
      if (ok) dirty = false;
      return ok;
    },
    setDog(kind) {
      if (!DOGS.includes(kind)) return false;
      dog = kind;
      look = loadLook(storage, kind);
      dirty = false;
      saveDog(storage, kind);
      return true;
    },
  };
}

// The sound for what just happened, or null (main.js plays it): `ok` is what the rules reported back.
export function wardrobeSound(action, ok) {
  if (action === 'select' || action === 'dog') return ok ? 'pick' : null;
  if (action === 'save') return ok ? 'match' : null;
  return action === 'reset' ? 'step' : null;
}

// ---- Feedback rules (pure; main.js only draws what these return). Times are seconds. ----
export const POP_SECONDS = 0.35;
export const SWAP_SECONDS = 0.3;
export const BURST_SECONDS = 0.9;
export const BURST_COUNT = 14;

// Progress 0..1 of an effect that began at `start`, or null when it has not begun or already ended.
export function effectProgress(start, now, duration) {
  if (!Number.isFinite(start) || !Number.isFinite(now) || !(duration > 0)) return null;
  const t = (now - start) / duration;
  return t >= 0 && t < 1 ? t : null;
}

// Scale of the dog after an option change: starts a little big and settles with an overshoot.
export function popScale(progress, amplitude = 0.1) {
  if (progress === null || progress === undefined) return 1;
  return 1 + amplitude * (1 - easeOutBack(progress));
}

// Opacity of the dog while a new character fades in.
export const swapAlpha = (progress) => (progress === null || progress === undefined ? 1 : easeOutCubic(progress));

// One sparkle of the save burst: flies out on its own angle, shrinks and fades. Deterministic in (index, progress).
export function burstParticle(index, progress, count = BURST_COUNT, radius = 190) {
  const angle = (index / count) * Math.PI * 2 + (index % 2) * 0.2;
  const reach = radius * (0.65 + 0.35 * ((index * 7) % 5) / 4) * easeOutCubic(progress);
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, size: 18 * (1 - progress) + 4, alpha: 1 - progress };
}

// Left edge of the caption chip: centred, but never into the strip reserved for the page buttons nor off the left.
export function chipLeft(canvasW, chipW, reserve = 0, margin = 12) {
  const centred = (canvasW - chipW) / 2;
  const maxLeft = canvasW - Math.max(0, reserve) - chipW - margin;
  return Math.max(margin, Math.min(centred, maxLeft));
}

// "Bow: Violet" for the caption chip; null when either label is missing.
export const captionFor = (groupLabel, optionLabel) => (groupLabel && optionLabel ? `${groupLabel}: ${optionLabel}` : null);

// Fills {dog} in a message template.
export const fillDog = (template, dogName) => template.replace('{dog}', dogName);
