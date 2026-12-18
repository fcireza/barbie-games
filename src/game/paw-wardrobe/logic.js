// Pure wardrobe state: current dog, the look being edited and whether it has unsaved changes (S9).
// Storage is injected (may be null or throw); persistence goes through look.js.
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
      dirty = true;
      return true;
    },
    reset() {
      look = defaultLook(dog);
      dirty = true;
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
