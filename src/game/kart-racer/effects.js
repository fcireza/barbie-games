// Pure helpers for the 3D view's effects (no three.js, import-safe in Node).

// Drift level (0/1/2, as `driftLevel` in logic.js) -> spark colour: white, blue, orange.
const SPARK = [0xffffff, 0x35c2ff, 0xff9a1f];
export const driftSparkColor = (level) => SPARK[level] ?? SPARK[0];

// A fixed-capacity particle system on plain arrays. `list` is oldest-first; when full, `emit` recycles the oldest.
export function createParticles(max) {
  const list = [];
  return {
    get list() { return list; },
    emit({ x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, life = 1, size = 1, color = 0xffffff }) {
      if (list.length >= max) list.shift();
      list.push({ x, y, z, vx, vy, vz, life, max: life, size, color });
    },
    // Move by velocity, apply `gravity` (units/s², pulls down) to vy, age, and drop the expired.
    update(dt, gravity = 0) {
      for (const p of list) {
        p.vy -= gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.life -= dt;
      }
      let w = 0;
      for (let i = 0; i < list.length; i += 1) if (list[i].life > 0) list[w++] = list[i];
      list.length = w;
    },
  };
}
