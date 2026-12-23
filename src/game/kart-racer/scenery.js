// Kart Racer scenery: sky, layered mountains, plants, houses or buildings, stands with a crowd, start arch, tyre
// walls and arrow boards, mostly as instanced vertex-coloured models. `T` (three.js) and `doc` (document) are passed
// in, so this file imports in Node with no top-level DOM or three.js access. Nothing is placed on the road.

import { createKit, blob, limb, ring, tri } from './vehicle-models.js';
import { toTexture, skyCanvas, moonCanvas, cloudCanvas, checkerCanvas, chevronCanvas, windowCanvas, neonCanvas, dotCanvas } from './textures.js';

const CLEAR = 3; // extra metres beyond the road edge that nothing may enter (the arch posts are the exception)

// --- pure helpers -------------------------------------------------------------------------------

function rng(seed) {
  let a = (seed | 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Where the start/finish arch stands: on sample 0, turned so its local x axis runs across the road.
export function archPose(track) {
  const p = track.points[0];
  return { x: p.x, z: p.z, yaw: Math.atan2(-p.nz, p.nx), span: track.width + 3.8 };
}

// Index ranges of consecutive samples whose heading barely changes, at least minLength long (by arc length `s`).
export function straightSegments(track, minLength, maxTurn = 0.03) {
  const pts = track.points;
  const out = [];
  let start = 0;
  const close = (end) => {
    const length = pts[end].s - pts[start].s;
    if (end > start && length >= minLength) out.push({ start, end, length });
  };
  for (let i = 0; i < pts.length - 1; i += 1) {
    const d = pts[i].tx * pts[i + 1].tx + pts[i].tz * pts[i + 1].tz;
    if (Math.acos(Math.max(-1, Math.min(1, d))) >= maxTurn) { close(i); start = i + 1; }
  }
  close(pts.length - 1);
  return out;
}

// True when every item (x, z, optional footprint radius r) is at least minDist from every centre sample.
export function placementsClear(points, items, minDist) {
  return items.every((it) => points.every((q) => Math.hypot(q.x - it.x, q.z - it.z) >= minDist + (it.r ?? 0)));
}

// `count` positions around the origin, evenly spread with seeded jitter; `size` is a 0..1 variation.
export function ringPositions(count, radius, seed) {
  const rand = rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + (rand() - 0.5) * 0.6) / count) * Math.PI * 2;
    const r = radius * (0.93 + rand() * 0.14);
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, angle, size: rand() };
  });
}

// --- models (merged once per track, then instanced) ----------------------------------------------

const TAU = Math.PI * 2;

// Local +z of every model faces the road.
const MODELS = {
  tree(k) {
    k.add(limb([0, 0, 0], [0, 3, 0], 0.55, 0.35, 7), 0x8a5a3c);
    k.add(blob(2.4, 2.2, 2.4, 1, 12, 8), 0x3fa54a, [0, 4.3, 0]);
    k.add(blob(1.7, 1.6, 1.7, 1, 10, 7), 0x58c254, [0.9, 5.5, 0.6]);
    k.add(blob(1.5, 1.4, 1.5, 1, 10, 7), 0x7ad35a, [-0.8, 5.9, 0.2]);
    for (const [x, y, z] of [[1.8, 4.5, 1.6], [-1.6, 3.8, 1.5], [0.2, 6.6, 1.2], [-2.1, 5.1, -0.4]]) k.add(blob(0.24, 0.24, 0.24, 1, 6, 4), 0xff5f7a, [x, y, z]);
  },
  pine(k) {
    k.add(limb([0, 0, 0], [0, 2, 0], 0.45, 0.35, 7), 0x7a4a34);
    [[2.5, 1.4, 4.6, 0x1f7a52], [2.0, 3.3, 6.4, 0x2a9160], [1.45, 5.1, 8.2, 0x3aa86c]].forEach(([r, y0, y1, c]) => k.add(limb([0, y0, 0], [0, y1, 0], r, 0.02, 10), c));
  },
  bush(k) {
    k.add(blob(1.3, 0.9, 1.2, 1, 9, 6), 0x3f9c46, [0, 0.6, 0]);
    k.add(blob(0.9, 0.8, 0.9, 1, 8, 5), 0x66bd4e, [0.9, 0.9, 0.3]);
    k.add(blob(0.8, 0.7, 0.8, 1, 8, 5), 0x58b04c, [-0.9, 0.7, 0.2]);
  },
  tuft(k, c) {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU;
      const x = Math.cos(a) * 0.28;
      const z = Math.sin(a) * 0.28;
      k.add(tri([x - z * 0.4, 0, z + x * 0.4], [x * 2.1, 0.42 + (i % 3) * 0.13, z * 2.1], [x + z * 0.4, 0, z - x * 0.4]), i % 2 ? c[0] : c[1]);
    }
  },
  flower(k) {
    k.add(limb([0, 0, 0], [0, 0.55, 0], 0.05, 0.05, 4, false), 0x3f8f3a);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU;
      k.add(blob(0.28, 0.1, 0.28, 1, 6, 4), 0xffffff, [Math.cos(a) * 0.32, 0.58, Math.sin(a) * 0.32]);
    }
    k.add(blob(0.2, 0.18, 0.2, 1, 6, 4), 0xffd23f, [0, 0.68, 0]);
  },
  rock(k) {
    k.add(blob(1.2, 0.8, 1, 0.8, 7, 5), 0xa9a6b8, [0, 0.35, 0]);
    k.add(blob(0.6, 0.5, 0.6, 0.7, 6, 4), 0xc4c0cf, [0.9, 0.25, 0.4], [0, 0.7, 0]);
  },
  house(k, [wall, roof]) {
    k.add(blob(3, 2.2, 2.4, 0.2, 14, 10), wall, [0, 2.2, 0]);
    for (const s of [-1, 1]) {
      k.add(blob(3.4, 0.18, 2.0, 0.25, 12, 6), roof, [0, 5.2, s * 1.35], [s * 0.72, 0, 0]);
      k.add(tri([s * 3, 4.3, 2.4], [s * 3, 6.3, 0], [s * 3, 4.3, -2.4]), wall);
      k.add(tri([s * 3, 4.3, -2.4], [s * 3, 6.3, 0], [s * 3, 4.3, 2.4]), wall);
    }
    k.add(blob(0.55, 1.05, 0.15, 0.4, 8, 6), 0x9a5a40, [0, 1.05, 2.42]);
    for (const x of [-1.8, 1.8]) {
      k.add(blob(0.65, 0.65, 0.12, 0.25, 8, 6), 0xffffff, [x, 2.5, 2.42]);
      k.add(blob(0.48, 0.48, 0.1, 0.25, 8, 6), 0x6fc6ff, [x, 2.5, 2.5]);
      k.add(blob(0.75, 0.16, 0.22, 0.4, 8, 6), 0x5ab04a, [x, 1.7, 2.55]);
    }
    k.add(blob(0.4, 1.0, 0.4, 0.25, 8, 6), 0xd97a5a, [1.6, 6, -0.6]);
  },
  fence(k) {
    for (const x of [-1.4, 0, 1.4]) k.add(blob(0.16, 0.75, 0.12, 0.3, 8, 6), 0xffffff, [x, 0.72, 0]);
    for (const y of [0.55, 1.05]) k.add(blob(1.55, 0.09, 0.07, 0.3, 8, 4), 0xfff3e6, [0, y, 0]);
  },
  windmill(k) {
    k.add(limb([0, 0, 0], [0, 11, 0], 3, 1.8, 14), 0xfff1e0);
    k.add(limb([0, 11, 0], [0, 14, 0], 2.3, 0.05, 14), 0xe8506e);
    k.add(blob(0.8, 1.3, 0.2, 0.4), 0x8a5a3c, [0, 1.3, 2.9]);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * TAU + 0.5;
      k.add(blob(3.4, 0.55, 0.08, 0.3, 10, 6), 0xffffff, [Math.cos(a) * 3.6, 10.4 + Math.sin(a) * 3.6, 2.7], [0, 0, a]);
      k.add(limb([0, 10.4, 2.7], [Math.cos(a) * 7, 10.4 + Math.sin(a) * 7, 2.75], 0.12, 0.12, 5), 0x8a5a3c);
    }
    k.add(blob(0.6, 0.6, 0.5, 1, 10, 7), 0xe8506e, [0, 10.4, 2.8]);
  },
  palm(k) {
    const at = (t) => [t * t * 2.6, t * 8.2, 0];
    for (let i = 0; i < 7; i += 1) k.add(limb(at(i / 7), at((i + 1) / 7), 0.55 - i * 0.04, 0.44 - i * 0.03, 8), i % 2 ? 0xc99760 : 0xab7a48);
    const [tx, ty] = at(1);
    for (let f = 0; f < 7; f += 1) {
      const a = (f / 7) * TAU;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const spine = [0, 1, 2, 3, 4].map((i) => [tx + cos * i * 1.15, ty + [0, 0.8, 0.85, 0.25, -0.9][i], sin * i * 1.15]);
      const half = [0.2, 0.9, 0.95, 0.65, 0.02];
      for (let i = 0; i < 4; i += 1) {
        const p = spine[i];
        const q = spine[i + 1];
        const l = (pt, h) => [pt[0] - sin * h, pt[1] - h * 0.3, pt[2] + cos * h];
        for (const s of [-1, 1]) {
          const color = s < 0 ? 0x2faf55 : 0x56cf5e;
          k.add(tri(p, l(p, s * half[i]), q), color);
          k.add(tri(q, l(p, s * half[i]), l(q, s * half[i + 1])), color);
        }
      }
    }
    for (const [x, z] of [[0.35, 0], [-0.2, 0.3], [-0.2, -0.3]]) k.add(blob(0.36, 0.4, 0.36, 1, 8, 6), 0x7a4f2b, [tx + x, ty - 0.45, z]);
  },
  umbrella(k, color) {
    k.add(limb([0, 0, 0], [0, 3.1, 0], 0.09, 0.09, 6), 0xffffff);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU;
      const b = ((i + 1) / 10) * TAU;
      k.add(tri([0, 3.5, 0], [Math.cos(b) * 2.3, 2.55, Math.sin(b) * 2.3], [Math.cos(a) * 2.3, 2.55, Math.sin(a) * 2.3]), i % 2 ? color : 0xffffff);
    }
    k.add(blob(0.2, 0.2, 0.2, 1, 6, 5), color, [0, 3.55, 0]);
    k.add(blob(0.8, 0.05, 1.6, 0.25, 8, 4), color, [1.7, 0.06, 0.4], [0, 0.3, 0]);
    k.add(blob(0.8, 0.06, 0.2, 0.25, 8, 4), 0xffffff, [1.7, 0.08, 0.4], [0, 0.3, 0]);
  },
  hut(k, [wall, roof]) {
    for (const x of [-1.8, 1.8]) for (const z of [-1.4, 1.4]) k.add(limb([x, 0, z], [x, 1.2, z], 0.18, 0.18, 6), 0x9a7048);
    k.add(blob(2.3, 1.5, 1.9, 0.2, 14, 8), wall, [0, 2.6, 0]);
    for (const x of [-1.4, 0, 1.4]) k.add(blob(0.32, 1.45, 0.05, 0.25, 6, 6), 0xffffff, [x, 2.6, 1.9]);
    k.add(limb([0, 3.9, 0], [0, 6, 0], 3.3, 0.1, 12), roof);
    k.add(blob(0.25, 0.25, 0.25, 1, 8, 6), 0xffffff, [0, 6.1, 0]);
  },
  lighthouse(k) {
    for (let i = 0; i < 6; i += 1) k.add(limb([0, i * 4, 0], [0, (i + 1) * 4, 0], 4 - i * 0.35, 3.65 - i * 0.35, 16), i % 2 ? 0xff5470 : 0xffffff);
    k.add(limb([0, 24, 0], [0, 24.7, 0], 2.8, 2.8, 16), 0x3a3354);
    k.add(limb([0, 24.7, 0], [0, 27.4, 0], 1.5, 1.5, 12), 0xfff2a8);
    k.add(limb([0, 27.4, 0], [0, 30, 0], 2.2, 0.05, 14), 0xff5470);
    k.add(blob(9, 1.6, 9, 1, 14, 6), 0xe8c98a, [0, 0, 0]);
  },
  boat(k, color) {
    k.add(blob(3, 0.9, 1.2, 0.7, 14, 8), color, [0, 0.5, 0]);
    k.add(blob(2.8, 0.14, 1.1, 0.5, 14, 4), 0xffffff, [0, 1.2, 0]);
    k.add(limb([0, 1.2, 0], [0, 7.4, 0], 0.11, 0.11, 6), 0x8a5a3c);
    for (const [a, b, c] of [[[0.2, 7.2, 0], [3, 1.8, 0], [0.2, 1.8, 0]], [[-0.2, 6.4, 0], [-0.2, 1.8, 0], [-2.4, 1.8, 0]]]) {
      k.add(tri(a, b, c), 0xfff6ee);
      k.add(tri(a, c, b), 0xffd9e6);
    }
  },
  shell(k) {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU;
      k.add(limb([0, 0.08, 0], [Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55], 0.16, 0.03, 5), 0xffffff);
    }
  },
  ball(k) {
    [0xff4d6d, 0xffffff, 0x3fa7ff, 0xffffff, 0xffd23f, 0xffffff].forEach((c, i) => k.add(blob(0.75, 0.75, 0.2, 1, 8, 8), c, [0, 0.75, 0], [0, (i / 6) * Math.PI, 0]));
  },
  lampPost(k) {
    k.add(limb([0, 0, 0], [0, 0.7, 0], 0.55, 0.4, 8), 0x5a5f9a);
    k.add(limb([0, 0, 0], [0, 7.6, 0], 0.2, 0.15, 8), 0x6e74b8);
    k.add(limb([0, 7.6, 0], [0, 8.1, 1.4], 0.13, 0.13, 6), 0x6e74b8);
    k.add(limb([0, 8.1, 1.4], [0, 8.0, 3.2], 0.13, 0.13, 6), 0x6e74b8);
    k.add(blob(0.75, 0.25, 0.75, 0.8, 10, 6), 0x3a3f70, [0, 8.05, 3.3]);
  },
  bulb(k) {
    k.add(blob(0.55, 0.42, 0.55, 1, 10, 7), 0xfff3b0, [0, 7.75, 3.3]);
  },
  stand(k, seat) {
    for (let t = 0; t < 3; t += 1) {
      const z = 2 - t * 2.2;
      const h = 1.4 + t * 1.3;
      k.add(blob(7, h / 2, 1.1, 0.12, 14, 6), 0xd4d2e6, [0, h / 2, z]);
      k.add(blob(6.9, 0.14, 0.7, 0.2, 14, 4), seat, [0, h + 0.1, z + 0.25]);
      k.add(blob(7, 0.22, 0.07, 0.2, 14, 4), t % 2 ? 0xffffff : seat, [0, h - 0.35, z + 1.12]);
    }
    for (const x of [-7, -2.35, 2.35, 7]) k.add(limb([x, 0, -3.6], [x, 8, -3.6], 0.16, 0.16, 6), 0x8f8cb0);
    for (let i = 0; i < 10; i += 1) { // striped awning with a scalloped edge
      const x = -6.75 + i * 1.5;
      const c = i % 2 ? 0xffffff : seat;
      k.add(blob(0.75, 0.13, 3.4, 0.2, 6, 4), c, [x, 7.9, -0.9], [0.14, 0, 0]);
      k.add(blob(0.75, 0.55, 0.12, 1, 8, 6), c, [x, 7.3, 2.45]);
    }
  },
  person(k) { // shirt and raised arms take the instance colour
    k.add(blob(0.36, 0.45, 0.28, 0.8, 8, 6), 0xffffff, [0, 0.35, 0]);
    for (const s of [-1, 1]) k.add(limb([s * 0.28, 0.55, 0], [s * 0.62, 1.05, 0], 0.09, 0.09, 4), 0xffffff);
  },
  head(k) {
    k.add(blob(0.3, 0.32, 0.3, 1, 8, 6), 0xffffff, [0, 1.05, 0]);
    k.add(blob(0.05, 0.06, 0.04, 1, 5, 4), 0x2b1b25, [-0.11, 1.08, 0.28]);
    k.add(blob(0.05, 0.06, 0.04, 1, 5, 4), 0x2b1b25, [0.11, 1.08, 0.28]);
  },
  snowPine(k) {
    k.add(limb([0, 0, 0], [0, 2, 0], 0.45, 0.35, 7), 0x7a4a34);
    // each tier: a green skirt with a thick cap of snow that covers its upper part
    [[2.5, 1.4, 4.8], [2.0, 3.4, 6.6], [1.45, 5.3, 8.4]].forEach(([r, y0, y1], i) => {
      const mid = y0 + (y1 - y0) * 0.22;
      k.add(limb([0, y0, 0], [0, mid, 0], r, r * 0.82, 10), [0x2f7f7a, 0x3a918a, 0x4aa59c][i]);
      k.add(limb([0, mid - 0.12, 0], [0, y1, 0], r * 0.96, 0.02, 10), 0xffffff);
    });
  },
  snowman(k) {
    k.add(blob(1.25, 1.1, 1.25, 1, 14, 10), 0xffffff, [0, 0.95, 0]);
    k.add(blob(0.9, 0.85, 0.9, 1, 14, 10), 0xffffff, [0, 2.45, 0]);
    k.add(blob(0.65, 0.62, 0.65, 1, 14, 10), 0xffffff, [0, 3.65, 0]);
    k.add(ring(0.62, 0.17, 18, 6), 0xff4f7a, [0, 3.12, 0]);
    k.add(blob(0.16, 0.55, 0.1, 0.6), 0xff4f7a, [0.4, 2.75, 0.75]);
    k.add(limb([0, 3.65, 0.6], [0, 3.6, 1.25], 0.13, 0.02, 8), 0xff8a2a);
    for (const s of [-1, 1]) {
      k.add(blob(0.09, 0.11, 0.06, 1, 8, 6), 0x2b1b35, [s * 0.24, 3.85, 0.57]);
      k.add(limb([s * 0.8, 2.6, 0], [s * 1.9, 3.3, 0.1], 0.08, 0.05, 6), 0x7a4a34);
    }
    for (const y of [2.1, 2.6]) k.add(blob(0.1, 0.1, 0.06, 1, 8, 6), 0x2b1b35, [0, y, 0.86]);
    k.add(limb([0, 4.15, 0], [0, 4.25, 0], 0.85, 0.85, 16), 0x3a2f6a);
    k.add(limb([0, 4.2, 0], [0, 4.95, 0], 0.55, 0.6, 16), 0x3a2f6a);
  },
  crystal(k) {
    for (const [x, z, h, r, c] of [[0, 0, 4.4, 0.75, 0xc4f0ff], [0.9, 0.3, 2.8, 0.5, 0xe4faff], [-0.8, 0.4, 2.2, 0.45, 0xb0e6ff], [0.1, -0.8, 1.8, 0.4, 0xe4faff]]) {
      k.add(limb([x, 0, z], [x * 1.25, h * 0.7, z * 1.25], r, r * 0.9, 6), c);
      k.add(limb([x * 1.25, h * 0.7, z * 1.25], [x * 1.35, h, z * 1.35], r * 0.9, 0.02, 6), 0xffffff);
    }
  },
  igloo(k) {
    k.add(blob(3.4, 3.1, 3.4, 1, 20, 12), 0xf4faff, [0, 0, 0]);
    for (const y of [0.8, 1.6, 2.3]) k.add(ring(Math.sqrt(1 - (y / 3.1) ** 2) * 3.42, 0.05, 28, 4), 0xa8d0f0, [0, y, 0]);
    k.add(blob(1.25, 1.4, 1.3, 0.6, 14, 10), 0xe2f1ff, [0, 0.4, 3.2]);
    k.add(blob(0.85, 1.05, 0.1, 0.7, 12, 8), 0x3a4a8a, [0, 0.4, 4.46]);
  },
  lollipop(k, [a, b]) {
    k.add(limb([0, 0, 0], [0, 4.6, 0], 0.2, 0.2, 8), 0xffffff);
    k.add(limb([0, 6.2, -0.3], [0, 6.2, 0.3], 2, 2, 28), a);
    for (const z of [-0.32, 0.32]) for (let i = 0; i < 30; i += 1) { // spiral
      const at = (t) => [Math.cos(t * 0.52) * (0.1 + t * 0.06), 6.2 + Math.sin(t * 0.52) * (0.1 + t * 0.06), z];
      k.add(limb(at(i), at(i + 1), 0.17, 0.17, 5, false), b);
    }
  },
  cane(k, color) {
    for (let i = 0; i < 6; i += 1) k.add(limb([0, i * 0.7, 0], [0, (i + 1) * 0.7, 0], 0.26, 0.26, 9), i % 2 ? color : 0xffffff);
    for (let i = 0; i < 6; i += 1) {
      const at = (t) => [0.8 - Math.cos((t / 6) * Math.PI) * 0.8, 4.2 + Math.sin((t / 6) * Math.PI) * 0.9, 0];
      k.add(limb(at(i), at(i + 1), 0.26, 0.26, 9), i % 2 ? color : 0xffffff);
    }
  },
  gumdrop(k) {
    k.add(blob(1.2, 1.7, 1.2, 0.85, 14, 10), 0xffffff, [0, 0.2, 0]);
    for (let i = 0; i < 16; i += 1) {
      const a = i * 2.4;
      const y = 0.3 + (i / 16) * 1.35;
      const r = Math.sqrt(Math.max(0, 1 - ((y - 0.2) / 1.7) ** 2)) * 1.22;
      k.add(blob(0.09, 0.09, 0.09, 1, 5, 4), 0xffffff, [Math.cos(a) * r, y, Math.sin(a) * r]);
    }
  },
  cupcake(k, [cup, cream]) {
    k.add(limb([0, 0, 0], [0, 3, 0], 2.3, 3.1, 18), cup);
    for (let i = 0; i < 18; i += 2) {
      const a = (i / 18) * TAU;
      k.add(limb([Math.cos(a) * 2.35, 0, Math.sin(a) * 2.35], [Math.cos(a) * 3.15, 3, Math.sin(a) * 3.15], 0.16, 0.16, 5), 0xffffff);
    }
    [[3.3, 3.4, 1.1], [2.5, 4.7, 1.0], [1.6, 5.8, 0.9], [0.7, 6.7, 0.7]].forEach(([r, y, h]) => k.add(blob(r, h, r, 1, 20, 10), cream, [0, y, 0]));
    k.add(blob(0.75, 0.75, 0.75, 1, 14, 10), 0xff2f5f, [0, 7.8, 0]);
    k.add(limb([0, 8.4, 0], [0.4, 9.4, 0], 0.07, 0.05, 5), 0x4f8f3a);
    for (let i = 0; i < 26; i += 1) {
      const a = i * 2.4;
      const t = i / 26;
      const r = 3.35 - t * 1.9;
      k.add(blob(0.09, 0.09, 0.28, 1, 5, 4), [0xff5fa8, 0x3fb8ff, 0xffe14a, 0x6ee07a][i % 4], [Math.cos(a) * r, 3.5 + t * 2.3, Math.sin(a) * r], [i, a, 0]);
    }
  },
  donut(k, icing) {
    const up = [Math.PI / 2, 0, 0];
    k.add(ring(1.9, 0.95, 28, 10), 0xe0a468, [0, 2.7, 0], up);
    k.add(ring(1.9, 0.86, 28, 10), icing, [0, 2.7, 0.24], up);
    for (let i = 0; i < 22; i += 1) {
      const a = (i / 22) * TAU;
      const r = 1.5 + (i % 3) * 0.4;
      k.add(blob(0.24, 0.08, 0.08, 1, 5, 4), [0xffffff, 0x3fb8ff, 0xffe14a, 0x6ee07a][i % 4], [Math.cos(a) * r, 2.7 + Math.sin(a) * r, 1.06], [0, 0, i * 1.7]);
    }
  },
  spaceStar(k) {
    const at = (i, r) => [Math.sin((i / 10) * TAU) * r, Math.cos((i / 10) * TAU) * r, 0];
    for (let i = 0; i < 10; i += 1) {
      const a = at(i, i % 2 ? 0.5 : 1.15);
      const b = at(i + 1, i % 2 ? 1.15 : 0.5);
      k.add(tri([0, 0, 0.42], b, a), i % 2 ? 0xffffff : 0xfff0b0);
      k.add(tri([0, 0, -0.42], a, b), i % 2 ? 0xffffff : 0xfff0b0);
    }
  },
  planet(k, [base, band, hoop]) {
    k.add(blob(1, 1, 1, 1, 28, 18), base);
    for (const [y, w] of [[0.35, 0.1], [-0.1, 0.16], [-0.5, 0.08]]) k.add(ring(Math.sqrt(1 - y * y) * 0.985, w * 0.35, 36, 6), band, [0, y, 0], [0, 0, 0], [1, 2.2, 1]);
    if (hoop) for (const [r, c] of [[1.45, hoop], [1.65, 0xffffff], [1.82, hoop]]) k.add(ring(r, 0.07, 48, 5), c, [0, 0, 0], [0.4, 0, 0.25], [1, 0.3, 1]);
  },
  cactus(k) {
    k.add(limb([0, 0, 0], [0, 4.6, 0], 0.62, 0.55, 9), 0x3f9a50);
    k.add(blob(0.56, 0.5, 0.56, 1, 9, 6), 0x55b45e, [0, 4.6, 0]);
    for (const [s, y, up] of [[-1, 1.7, 1.9], [1, 2.4, 1.6]]) {
      k.add(limb([0, y, 0], [s * 1.35, y + 0.25, 0], 0.36, 0.38, 8), 0x3f9a50);
      k.add(limb([s * 1.35, y + 0.2, 0], [s * 1.4, y + up, 0], 0.38, 0.32, 8), 0x4aa858);
      k.add(blob(0.33, 0.3, 0.33, 1, 8, 5), 0x55b45e, [s * 1.4, y + up, 0]);
    }
    for (const [x, y, z] of [[0, 5.1, 0], [-1.4, 3.9, 0], [0.3, 4.2, 0.5]]) k.add(blob(0.24, 0.2, 0.24, 1, 7, 5), 0xff6fa8, [x, y, z]);
  },
  mesa(k) {
    [[7, 0, 3, 0xc8663e], [6.4, 3, 5, 0xe08a52], [5.9, 5, 7.6, 0xc8663e], [5.3, 7.6, 9.4, 0xeaa468], [4.9, 9.4, 11, 0xd0734a]].forEach(([r, y0, y1, c]) => k.add(limb([0, y0, 0], [0, y1, 0], r, r * 0.93, 11), c));
    k.add(blob(3.4, 2.2, 3, 0.5, 10, 7), 0xd98452, [7, 0.4, 2]);
  },
  pyramid(k) {
    k.add(limb([0, 0, 0], [0, 12, 0], 11, 0.05, 4), 0xf0c878);
    k.add(limb([0, 9.4, 0], [0, 12.1, 0], 2.45, 0.05, 4), 0xffe9a8);
    for (const y of [2.4, 4.8, 7.2]) k.add(limb([0, y, 0], [0, y + 0.16, 0], 11 * (1 - y / 12) + 0.14, 11 * (1 - y / 12), 4), 0xd8a452);
  },
  tent(k, [a, b]) {
    for (let i = 0; i < 12; i += 1) {
      const p = (i / 12) * TAU;
      const q = ((i + 1) / 12) * TAU;
      const c = i % 2 ? a : b;
      k.add(tri([0, 5, 0], [Math.cos(q) * 3.1, 2.3, Math.sin(q) * 3.1], [Math.cos(p) * 3.1, 2.3, Math.sin(p) * 3.1]), c);
      k.add(limb([Math.cos((p + q) / 2) * 2.75, 0, Math.sin((p + q) / 2) * 2.75], [Math.cos((p + q) / 2) * 2.75, 2.4, Math.sin((p + q) / 2) * 2.75], 0.76, 0.76, 6), c);
    }
    k.add(blob(0.8, 1.25, 0.2, 0.5, 9, 6), 0x5a3a5a, [0, 1, 3.42]);
    k.add(blob(0.3, 0.3, 0.3, 1, 8, 6), 0xffd23f, [0, 5.15, 0]);
  },
  camel(k) { // it looks along +x
    const fur = 0xd9a05c;
    for (const x of [-1.1, 1.1]) for (const z of [-0.42, 0.42]) {
      k.add(limb([x, 0, z], [x, 2, z], 0.17, 0.25, 7), fur);
      k.add(blob(0.27, 0.13, 0.22, 1, 7, 4), 0x8a5a34, [x + 0.06, 0.1, z]);
    }
    k.add(blob(1.75, 0.85, 0.78, 1, 14, 9), fur, [0, 2.4, 0]);
    for (const x of [-0.65, 0.65]) k.add(blob(0.62, 0.72, 0.52, 1, 10, 7), 0xc88a48, [x, 3.15, 0]);
    k.add(blob(0.36, 0.62, 0.86, 0.6, 9, 6), 0xff4f8a, [0, 2.75, 0]);
    k.add(limb([1.4, 2.5, 0], [2.4, 4.2, 0], 0.4, 0.28, 8), fur);
    k.add(blob(0.62, 0.4, 0.38, 1, 10, 7), fur, [2.75, 4.4, 0]);
    k.add(blob(0.3, 0.26, 0.3, 1, 8, 6), 0xf0cf98, [3.2, 4.28, 0]);
    for (const s of [-1, 1]) {
      k.add(blob(0.09, 0.11, 0.05, 1, 6, 5), 0x2b1b25, [2.86, 4.56, s * 0.34]);
      k.add(blob(0.1, 0.2, 0.08, 1, 6, 5), 0xc88a48, [2.4, 4.8, s * 0.24]);
    }
    k.add(limb([-1.65, 2.6, 0], [-2.1, 1.7, 0], 0.09, 0.05, 5), fur);
  },
  pool(k, [rim, water]) {
    k.add(blob(4.2, 0.32, 3.3, 1, 20, 6), rim, [0, 0, 0]);
    k.add(blob(3.6, 0.36, 2.75, 1, 20, 6), water, [0, 0.04, 0]);
  },
  spire(k) {
    for (const [x, z, h, r, c] of [[0, 0, 5.4, 1.1, 0x5c4458], [1.1, 0.5, 3.4, 0.8, 0x74566c], [-1, 0.4, 2.7, 0.75, 0x4c384a], [0.2, -1, 2.2, 0.7, 0x74566c]]) k.add(limb([x, 0, z], [x * 1.3, h, z * 1.3], r, 0.08, 6), c);
  },
  volcano(k) {
    k.add(limb([0, 0, 0], [0, 0.55, 0], 1.45, 0.86, 18), 0x4e3448);
    k.add(limb([0, 0.55, 0], [0, 1, 0], 0.86, 0.4, 18), 0x6a4458);
    k.add(limb([0, 0.98, 0], [0, 1.03, 0], 0.43, 0.4, 18), 0x7a5266);
    k.add(blob(0.34, 0.06, 0.34, 1, 14, 6), 0xffc83a, [0, 1.03, 0]);
    for (const [a, end] of [[-1.9, 0.3], [-1.2, 0.05], [-2.6, 0.5], [0.4, 0.2], [2.2, 0.15]]) {
      let prev = null;
      for (let i = 0; i <= 5; i += 1) {
        const y = 1.02 - (1.02 - end) * (i / 5);
        const r = (y > 0.55 ? 0.4 + ((1 - y) / 0.45) * 0.46 : 0.86 + ((0.55 - y) / 0.55) * 0.59) + 0.01;
        const t = a + Math.sin(i * 1.7) * 0.07;
        const p = [Math.cos(t) * r, y, Math.sin(t) * r];
        if (prev) k.add(limb(prev, p, 0.065, 0.06, 6), i % 2 ? 0xff6a1f : 0xffa02e);
        prev = p;
      }
    }
  },
  dragon(k, [skin, belly]) { // a round little one, sitting
    k.add(blob(0.95, 1.05, 0.9, 1, 14, 10), skin, [0, 1.05, 0]);
    k.add(blob(0.66, 0.8, 0.4, 1, 12, 8), belly, [0, 0.95, 0.6]);
    k.add(blob(0.88, 0.78, 0.8, 1, 14, 10), skin, [0, 2.55, 0.1]);
    k.add(blob(0.5, 0.34, 0.42, 1, 10, 7), belly, [0, 2.32, 0.74]);
    for (const s of [-1, 1]) {
      k.add(blob(0.17, 0.22, 0.09, 1, 8, 6), 0x231528, [s * 0.36, 2.75, 0.8]);
      k.add(blob(0.06, 0.07, 0.04, 1, 6, 4), 0xffffff, [s * 0.32, 2.83, 0.89]);
      k.add(limb([s * 0.4, 3.1, -0.05], [s * 0.62, 3.75, -0.2], 0.17, 0.03, 7), 0xffe9a8);
      k.add(blob(0.36, 0.22, 0.5, 1, 9, 6), skin, [s * 0.6, 0.2, 0.62]);
      k.add(limb([s * 0.75, 1.5, 0.3], [s * 1, 1, 0.75], 0.2, 0.15, 7), skin);
      for (const [a, b, c] of [[[0.5, 1.7, -0.5], [1.7, 3, -0.7], [2.2, 1.9, -0.7]], [[0.5, 1.7, -0.5], [2.2, 1.9, -0.7], [1.4, 1.2, -0.6]]]) {
        const m = (p) => [p[0] * s, p[1], p[2]];
        k.add(tri(m(a), m(b), m(c)), belly);
        k.add(tri(m(a), m(c), m(b)), belly);
      }
    }
    for (let i = 0; i < 4; i += 1) k.add(limb([0, 3.2 - i * 0.62, -0.62 - (i % 3) * 0.1], [0, 3.55 - i * 0.62, -1.05], 0.19, 0.02, 5), 0xffe9a8);
    k.add(limb([0, 0.5, -0.7], [0.9, 0.3, -1.6], 0.36, 0.2, 8), skin);
    k.add(limb([0.9, 0.3, -1.6], [1.7, 0.7, -1.5], 0.2, 0.06, 8), skin);
  },
  coral(k) { // takes the instance colour
    const grow = (x, y, z, a, tilt, len, r, left) => {
      const p = [x + Math.cos(a) * Math.sin(tilt) * len, y + Math.cos(tilt) * len, z + Math.sin(a) * Math.sin(tilt) * len];
      k.add(limb([x, y, z], p, r, r * 0.75, 5, false), 0xffffff);
      if (!left) { k.add(blob(r * 1.15, r * 1.15, r * 1.15, 1, 6, 4), 0xffffff, p); return; }
      for (const d of [-1, 1]) grow(...p, a + d * 1.1 + left, Math.min(1.1, tilt * 0.6 + 0.5), len * 0.72, r * 0.72, left - 1);
    };
    for (let i = 0; i < 3; i += 1) grow(0, 0, 0, i * 2.1, 0.45, 1.5, 0.3, 2);
  },
  sponge(k) { // tubes; takes the instance colour
    for (const [x, z, h, r] of [[0, 0, 3.2, 0.55], [0.95, 0.3, 2.2, 0.5], [-0.85, 0.4, 2.6, 0.45], [0.1, -0.9, 1.7, 0.5]]) {
      k.add(limb([x, 0, z], [x * 1.25, h, z * 1.25], r * 0.75, r, 10), 0xffffff);
      k.add(ring(r * 0.86, r * 0.24, 12, 6), 0xffffff, [x * 1.25, h, z * 1.25]);
      k.add(blob(r * 0.72, 0.06, r * 0.72, 1, 10, 4), 0x5a3a6a, [x * 1.25, h + 0.02, z * 1.25]);
    }
  },
  kelp(k) {
    for (const [x, z, h, s] of [[0, 0, 9, 0], [0.8, 0.4, 7, 1.6], [-0.7, 0.5, 6, 3.1]]) {
      const at = (i) => [x + Math.sin(i * 0.75 + s) * 0.42, (i / 9) * h, z + Math.cos(i * 0.6 + s) * 0.25];
      for (let i = 0; i < 9; i += 1) {
        k.add(limb(at(i), at(i + 1), 0.13, 0.11, 4, false), 0x2f9a6a);
        const p = at(i + 1);
        const d = i % 2 ? 1 : -1;
        k.add(blob(0.72, 0.2, 0.1, 1, 6, 3), i % 3 ? 0x3fb878 : 0x7ad06a, [p[0] + d * 0.6, p[1] + 0.12, p[2]], [0, 0, d * 0.5]);
      }
    }
  },
  fish(k) { // it swims along +x; body and fins take the instance colour
    k.add(blob(0.95, 0.62, 0.34, 1, 14, 9), 0xffffff);
    for (const x of [-0.25, 0.3]) k.add(blob(0.1, 0.6 - Math.abs(x) * 0.25, 0.35, 1, 8, 8), 0xfff6e0, [x, 0, 0]);
    for (const [a, b, c] of [[[-0.8, 0, 0], [-1.6, 0.62, 0], [-1.35, 0, 0]], [[-0.8, 0, 0], [-1.35, 0, 0], [-1.6, -0.62, 0]], [[0.25, 0.5, 0], [-0.5, 0.98, 0], [-0.55, 0.42, 0]], [[0.1, -0.5, 0], [-0.5, -0.42, 0], [-0.45, -0.86, 0]]]) {
      k.add(tri(a, b, c), 0xffffff);
      k.add(tri(a, c, b), 0xffffff);
    }
    for (const s of [-1, 1]) {
      k.add(blob(0.15, 0.17, 0.06, 1, 8, 6), 0xffffff, [0.55, 0.14, s * 0.27]);
      k.add(blob(0.08, 0.1, 0.05, 1, 7, 5), 0x1b1630, [0.59, 0.14, s * 0.32]);
    }
  },
  jelly(k, [cap, frill]) {
    k.add(blob(1.3, 1.05, 1.3, 1, 18, 10), cap, [0, 0.2, 0]);
    k.add(ring(1.2, 0.17, 24, 6), frill, [0, 0, 0]);
    for (const s of [-1, 1]) k.add(blob(0.13, 0.17, 0.07, 1, 7, 5), 0x3a1b4a, [s * 0.36, 0.35, 1.22]);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      const at = (t) => [Math.cos(a) * 0.8 + Math.sin(t * 1.6 + i) * 0.16, -t * 0.62, Math.sin(a) * 0.8];
      for (let t = 0; t < 4; t += 1) k.add(limb(at(t), at(t + 1), 0.09, 0.07, 5, false), i % 2 ? cap : frill);
    }
  },
  clam(k) {
    for (const [tilt, y] of [[0, 0.25], [-0.95, 0.85]]) for (let i = -3; i <= 3; i += 1) {
      const a = Math.PI / 2 + i * 0.36;
      k.add(limb([0, y, -1.1], [Math.cos(a) * 2.2, y + (tilt ? 1.75 : 0.12), -1.1 + Math.sin(a) * (tilt ? 1.5 : 2.4)], 0.2, 0.48, 7), i % 2 ? 0xffc4dc : 0xff9ac4);
    }
    k.add(blob(0.62, 0.62, 0.62, 1, 14, 10), 0xfffaf4, [0, 1.05, 0.25]);
  },
  chest(k) {
    k.add(blob(1.7, 0.85, 1.1, 0.15, 12, 8), 0x9a5a34, [0, 0.85, 0]);
    k.add(blob(1.5, 0.3, 0.9, 0.6, 12, 6), 0xffd23f, [0, 1.75, 0]);
    k.add(blob(1.7, 0.6, 1.1, 0.5, 12, 8), 0xb87040, [0, 2.55, -1.05], [-0.9, 0, 0]);
    for (const x of [-1.2, 0, 1.2]) k.add(blob(0.14, 0.9, 1.16, 0.15, 6, 6), 0xffc02e, [x, 0.85, 0]);
    for (const [x, z, c] of [[-0.8, 0.3, 0xff4f8a], [0.6, 0.4, 0x4fd0ff], [0.1, -0.2, 0x6ee07a]]) k.add(blob(0.26, 0.26, 0.26, 1, 7, 5), c, [x, 2.05, z]);
  },
  tyres(k, color) {
    for (const x of [-0.95, 0.95]) {
      for (let i = 0; i < 3; i += 1) k.add(ring(0.6, 0.27, 12, 6), i === 1 ? color : 0x2a2738, [x, 0.3 + i * 0.52, 0]);
    }
  },
  board(k) {
    for (const x of [-2, 2]) k.add(limb([x, 0, -0.12], [x, 2.6, -0.12], 0.15, 0.15, 6), 0x6b6890);
    k.add(blob(2.75, 1.08, 0.1, 0.15, 12, 6), 0x3a3354, [0, 2.6, -0.12]);
  },
  hill(k, c) {
    k.add(blob(1, 1, 1, 1, 22, 12), c, [0, 0, 0]);
  },
  airship(k, [a, b]) {
    for (let i = 0; i < 10; i += 1) k.add(blob(3.2, 4, 1.05, 1, 10, 10), i % 2 ? a : b, [0, 0, 0], [0, (i / 10) * Math.PI, 0]);
    for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) k.add(limb([x, -5.4, z], [x * 1.8, -3, z * 1.8], 0.06, 0.06, 4), 0x6b4a2b);
    k.add(blob(1, 0.75, 1, 0.3, 10, 6), 0x9a6a3a, [0, -5.8, 0]);
  },
  balloon(k) {
    k.add(blob(1, 1.25, 1, 1, 12, 9), 0xffffff);
    k.add(blob(0.2, 0.28, 0.07, 1, 6, 5), 0xffffff, [-0.42, 0.45, 0.82]);
    k.add(limb([0, -1.45, 0], [0, -1.2, 0], 0.18, 0.04, 6), 0xffffff);
  },
  arch(k, [a, b, span]) {
    const half = span / 2;
    for (const s of [-1, 1]) {
      k.add(limb([s * half, 0, 0], [s * half, 0.8, 0], 1.3, 1.0, 12), 0x6b6890);
      for (let i = 0; i < 8; i += 1) k.add(limb([s * half, i, 0], [s * half, i + 1, 0], 0.65, 0.65, 12), i % 2 ? b : a);
      k.add(blob(1, 1, 1, 1, 12, 9), 0xffd23f, [s * half, 8.8, 0]);
    }
    const top = (t) => [-half + span * t, 8 + Math.sin(t * Math.PI) * 2, 0];
    for (let i = 0; i < 24; i += 1) k.add(limb(top(i / 24), top((i + 1) / 24), 0.55, 0.55, 10, false), i % 2 ? b : a);
    for (let i = 1; i < 12; i += 1) {
      const p = top(i / 12);
      k.add(blob(0.3, 0.3, 0.3, 1, 8, 6), i % 2 ? 0xffd23f : 0x7ad7ff, [p[0], p[1] + 0.65, 0]);
    }
  },
};

// A mountain ring all around: its height repeats over a full turn and its colour melts into the haze at the foot.
function ridge(T, { radius, height, base, rough, seed, top, foot, cap }) {
  const N = 180;
  const pos = [];
  const col = [];
  const a = new T.Color(top);
  const b = new T.Color(foot);
  const c = new T.Color(cap ?? top);
  const rgb = (color) => [color.r ?? 0, color.g ?? 0, color.b ?? 0];
  const h = (i) => {
    const u = ((i % N) / N) * TAU;
    const roll = Math.sin(u * 5 + seed) * 0.35 + Math.sin(u * 11 + seed * 2.3) * 0.2 + Math.sin(u * 3 + seed * 0.7) * 0.25 + 0.6;
    const peak = Math.abs((((i % N) / N) * 17 + seed) % 2 - 1) * 0.65 + Math.abs((((i % N) / N) * 37 + seed * 3) % 2 - 1) * 0.35;
    return base + height * ((1 - rough) * roll + rough * peak);
  };
  const push = (i, y, color) => {
    const u = (i / N) * TAU;
    pos.push(Math.cos(u) * radius, y, Math.sin(u) * radius);
    col.push(...rgb(color));
  };
  for (let i = 0; i < N; i += 1) {
    const [h0, h1] = [h(i), h(i + 1)];
    const [m0, m1] = [h0 * 0.62, h1 * 0.62];
    push(i, -6, b); push(i + 1, -6, b); push(i + 1, m1, a);
    push(i, -6, b); push(i + 1, m1, a); push(i, m0, a);
    push(i, m0, a); push(i + 1, m1, a); push(i + 1, h1, c);
    push(i, m0, a); push(i + 1, h1, c); push(i, h0, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

// --- the scene ----------------------------------------------------------------------------------

export const HORIZON = {
  trees: {
    sky: { zenith: 0x2f8fe8, mid: 0x74c4ff, horizon: 0xcdeeff, glow: 0xfff0c8 },
    ridges: [
      { radius: 390, height: 62, base: 14, rough: 0.85, seed: 1.3, top: 0x86a8dc, cap: 0xf6fbff, foot: 0xcdeeff },
      { radius: 345, height: 40, base: 8, rough: 0.35, seed: 4.1, top: 0x6fb6a4, foot: 0xc4e8f2 },
      { radius: 300, height: 22, base: 4, rough: 0.12, seed: 2.2, top: 0x5caf62, foot: 0xaedcc8 },
    ],
  },
  palms: {
    sky: { zenith: 0x1f86e0, mid: 0x6fd0ff, horizon: 0xd6f4ff, glow: 0xffe6b0 },
    ridges: [
      { radius: 390, height: 46, base: -14, rough: 0.55, seed: 2.9, top: 0x7fb0d8, foot: 0xd6f4ff },
      { radius: 340, height: 24, base: -8, rough: 0.2, seed: 5.3, top: 0x4fb892, foot: 0xc2ecf0 },
    ],
  },
  lamps: {
    sky: { zenith: 0x070a2a, mid: 0x1c2260, horizon: 0x4a3a8c, glow: 0xff8ac8, stars: true },
    ridges: [
      { radius: 390, height: 58, base: 12, rough: 0.8, seed: 3.7, top: 0x2b2a68, cap: 0x6a68b8, foot: 0x4a3a8c },
      { radius: 340, height: 32, base: 6, rough: 0.3, seed: 0.8, top: 0x1f2358, foot: 0x3d3480 },
      { radius: 300, height: 14, base: 3, rough: 0.6, seed: 5.9, top: 0x141a42, foot: 0x302c6c },
    ],
  },
  snow: {
    sky: { zenith: 0x4f9fe8, mid: 0xa4d4fa, horizon: 0xeaf6ff, glow: 0xffe4d0 },
    ridges: [
      { radius: 390, height: 84, base: 18, rough: 0.9, seed: 2.4, top: 0x8fb0e0, cap: 0xffffff, foot: 0xe2f0ff },
      { radius: 345, height: 48, base: 8, rough: 0.6, seed: 5.1, top: 0xb4d0f0, cap: 0xffffff, foot: 0xe6f3ff },
      { radius: 300, height: 20, base: 3, rough: 0.1, seed: 1.2, top: 0xe4f0fc, foot: 0xeaf6ff },
    ],
  },
  candy: {
    sky: { zenith: 0x9a7af0, mid: 0xffa8e0, horizon: 0xffe6f2, glow: 0xfff4c8 },
    ridges: [
      { radius: 390, height: 60, base: 14, rough: 0.2, seed: 3.3, top: 0xc09af0, cap: 0xffffff, foot: 0xffe0f2 },
      { radius: 345, height: 40, base: 8, rough: 0.1, seed: 1.9, top: 0x9adfd0, foot: 0xffe6f4 },
      { radius: 300, height: 22, base: 4, rough: 0.05, seed: 4.4, top: 0xff9ac8, foot: 0xffd6ea },
    ],
  },
  desert: {
    sky: { zenith: 0x3f9ce0, mid: 0x9ad8f4, horizon: 0xffe8c4, glow: 0xffd08a },
    ridges: [
      { radius: 390, height: 54, base: 10, rough: 0.95, seed: 2.7, top: 0xc88a78, cap: 0xe0a88a, foot: 0xffe2bc },
      { radius: 345, height: 34, base: 7, rough: 0.5, seed: 0.9, top: 0xd98a58, foot: 0xffdca8 },
      { radius: 300, height: 18, base: 4, rough: 0.05, seed: 3.8, top: 0xf0b868, foot: 0xffdca0 },
    ],
  },
  lava: {
    sky: { zenith: 0x14061e, mid: 0x4a1840, horizon: 0xc04a3a, glow: 0xffa04a, stars: true },
    ridges: [
      { radius: 390, height: 74, base: 14, rough: 0.95, seed: 1.1, top: 0x4a2440, cap: 0xff8a3a, foot: 0xa84038 },
      { radius: 345, height: 40, base: 7, rough: 0.8, seed: 4.6, top: 0x361a32, foot: 0x7a2c34 },
      { radius: 300, height: 16, base: 3, rough: 0.5, seed: 2.5, top: 0x281426, foot: 0x5a2230 },
    ],
  },
  reef: {
    sky: { zenith: 0xb8f8ff, mid: 0x2aa8dc, horizon: 0x2f9fc8, glow: 0x7af0e0 },
    ridges: [
      { radius: 390, height: 70, base: 12, rough: 0.35, seed: 5.2, top: 0x2484b8, foot: 0x2f9fc8 },
      { radius: 345, height: 40, base: 8, rough: 0.2, seed: 1.7, top: 0x2a98bc, foot: 0x34a8cc },
      { radius: 300, height: 20, base: 4, rough: 0.1, seed: 3.4, top: 0x46b4c0, foot: 0x3cb0cc },
    ],
  },
  stars: { sky: { zenith: 0x04021a, mid: 0x120a42, horizon: 0x2c1870, glow: 0xff8ae0, stars: true }, ridges: [] },
};

export function buildScenery(T, scene, track, look, { doc, reduced = false } = {}) {
  const night = look.kind === 'lamps';
  const beach = look.kind === 'palms';
  const snow = look.kind === 'snow';
  const candy = look.kind === 'candy';
  const space = look.kind === 'stars';
  const desert = look.kind === 'desert';
  const lava = look.kind === 'lava';
  const reef = look.kind === 'reef';
  const day = !night && !space && !lava && !reef; // an open sky, with clouds and airships
  const swimming = []; // schools of fish that go around a point: { group, speed }
  const spinning = []; // groups that turn on their own: { group, speed }
  const horizon = HORIZON[look.kind] ?? HORIZON.trees;
  const pts = track.points;
  const w = track.width / 2;
  const owned = []; // geometries, materials, textures and instanced meshes we must dispose
  const own = (o) => { owned.push(o); return o; };
  const root = new T.Group();
  const dummy = new T.Object3D();
  const tint = new T.Color();
  const texture = (cv, opts) => own(toTexture(T, cv, opts));
  const model = (name, arg) => {
    const k = createKit(T);
    MODELS[name](k, arg);
    return own(k.geometry());
  };

  const lit = own(new T.MeshLambertMaterial({ vertexColors: true }));
  const leaf = own(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  const unlit = own(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));

  let planets = null; // one material that ignores the fog, made only for the space track
  const planetMat = () => { planets ??= own(new T.MeshLambertMaterial({ vertexColors: true, fog: false })); return planets; };

  // Many copies of one shape: items are {x, y, z, ry, rz, sx, sy, sz, s, color}.
  const instanced = (geo, mat, items, { cast = false, parent = root } = {}) => {
    if (!items.length) return null;
    const m = own(new T.InstancedMesh(geo, mat, items.length));
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y ?? 0, it.z);
      dummy.rotation.set(0, it.ry ?? 0, it.rz ?? 0);
      dummy.scale.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (it.color !== undefined) { tint.setHex(it.color); m.setColorAt(i, tint); }
    });
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- sky, moon, clouds and the far ranges, which travel with the camera ---
  const sky = new T.Group();
  {
    const dome = new T.Mesh(own(new T.SphereGeometry(460, 32, 20)), own(new T.MeshBasicMaterial({ map: texture(skyCanvas(doc, horizon.sky)), side: T.BackSide, fog: false, depthWrite: false, toneMapped: false })));
    dome.renderOrder = -10;
    sky.add(dome);
  }
  if (night) {
    const moon = new T.Sprite(own(new T.SpriteMaterial({ map: texture(moonCanvas(doc)), fog: false, depthWrite: false, toneMapped: false })));
    moon.scale.set(84, 84, 1);
    moon.position.set(-150, 150, 360);
    moon.renderOrder = -9;
    sky.add(moon);
  }
  root.add(sky);

  const far = new T.Group();
  {
    const mat = own(new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide, toneMapped: false }));
    for (const spec of horizon.ridges) far.add(new T.Mesh(own(ridge(T, spec)), mat));
  }
  root.add(far);

  const clouds = new T.Group();
  if (day || lava) {
    const mat = own(new T.SpriteMaterial({ ...(lava ? { color: 0x8a4a5c } : {}), map: texture(cloudCanvas(doc)), fog: false, depthWrite: false, transparent: true, opacity: 0.95, toneMapped: false }));
    const rr = rng(9);
    for (let i = 0; i < 11; i += 1) {
      const a = (i / 11) * TAU + rr() * 0.4;
      const d = 270 + rr() * 110;
      const s = new T.Sprite(mat);
      const size = 55 + rr() * 75;
      s.scale.set(size, size * 0.5, 1);
      s.position.set(Math.cos(a) * d, 62 + rr() * 60, Math.sin(a) * d);
      clouds.add(s);
    }
  }
  root.add(clouds);

  // --- placing ---
  const p0 = pts[0];
  const taken = []; // big things: {x, z, r}
  const free = (x, z, r, off) => placementsClear(pts, [{ x, z, r }], w + off) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
  const claim = (x, z, r) => taken.push({ x, z, r });
  const beside = (i, side, dist) => {
    const q = pts[(i + pts.length) % pts.length];
    return { x: q.x + q.nx * side * dist, z: q.z + q.nz * side * dist, ry: Math.atan2(-side * q.nx, -side * q.nz) };
  };
  // Random spots between `min` and `max` metres beyond the road edge, turned toward the road.
  const scatter = (count, min, max, seed, r = 0) => {
    const rand = rng(seed);
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 4; tries += 1) {
      const at = beside(Math.floor(rand() * pts.length), rand() < 0.5 ? -1 : 1, w + min + rand() ** 1.5 * (max - min));
      const x = at.x + (rand() - 0.5) * 3;
      const z = at.z + (rand() - 0.5) * 3;
      if (free(x, z, r, Math.max(min - 1.5, 1.8))) out.push({ x, z, ry: at.ry, s: 0.75 + rand() * 0.55, pick: rand() });
    }
    return out;
  };
  const colored = (list, colors) => list.map((it) => ({ ...it, color: colors[Math.floor(it.pick * colors.length)] }));
  const solid = (name, arg, list, opts) => instanced(model(name, arg), lit, list, opts);

  // --- the start arch with its banner and balloons ---
  const arch = archPose(track);
  const balloons = [];
  {
    const g = new T.Group();
    g.position.set(arch.x, 0, arch.z);
    g.rotation.set(0, arch.yaw, 0);
    const body = new T.Mesh(model('arch', [look.curbA, look.curbB, arch.span]), lit);
    body.castShadow = true;
    g.add(body);
    const banner = new T.Mesh(own(new T.PlaneGeometry(arch.span - 1.6, 1.9)), own(new T.MeshBasicMaterial({ map: texture(checkerCanvas(doc, 40, 4)), side: T.DoubleSide, toneMapped: false })));
    banner.position.set(0, 7.5, 0);
    g.add(banner);
    root.add(g);
    for (const s of [-1, 1]) claim(arch.x + Math.cos(arch.yaw) * s * (arch.span / 2), arch.z - Math.sin(arch.yaw) * s * (arch.span / 2), 2);
  }
  const bunch = (x, y, z, seed) => {
    const rand = rng(seed);
    for (let i = 0; i < 6; i += 1) {
      balloons.push({ x: x + (rand() - 0.5) * 2.6, y: y + rand() * 2.4, z: z + (rand() - 0.5) * 2.6, s: 0.7 + rand() * 0.35, color: [0xff4d8d, 0xffd23f, 0x3fb8ff, 0x6ee07a, 0xb980ff][i % 5] });
    }
  };
  for (const s of [-1, 1]) bunch(arch.x + Math.cos(arch.yaw) * s * (arch.span / 2 + 2.6), 8, arch.z - Math.sin(arch.yaw) * s * (arch.span / 2 + 2.6), 31 + s);

  // --- stands with a crowd, along the longest straights (and beside the grid) ---
  const straights = straightSegments(track, 40).sort((a, b) => b.length - a.length).slice(0, 3);
  const crowd = new T.Group();
  {
    const spots = [{ i: 17, side: -1 }, { i: 24, side: 1 }, ...straights.map((s, n) => ({ i: Math.floor((s.start + s.end) / 2), side: n % 2 ? 1 : -1 })), { i: Math.floor(pts.length * 0.5), side: 1 }, { i: Math.floor(pts.length * 0.78), side: -1 }];
    const stands = [[], []];
    const bodies = [];
    const heads = [];
    const rand = rng(21);
    for (const { i, side } of spots) {
      const at = beside(i, side, w + 13.5);
      if (!free(at.x, at.z, 8, CLEAR + 3)) continue;
      claim(at.x, at.z, 8.5);
      stands[(stands[0].length + stands[1].length) % 2].push(at);
      const co = Math.cos(at.ry);
      const si = Math.sin(at.ry);
      for (let t = 0; t < 3; t += 1) {
        for (let k = 0; k < 11; k += 1) {
          const lx = -6 + k * 1.2 + (rand() - 0.5) * 0.3;
          const lz = 2 - t * 2.2;
          const who = { x: at.x + lx * co + lz * si, y: 1.5 + t * 1.3 + rand() * 0.14, z: at.z - lx * si + lz * co, ry: at.ry };
          bodies.push({ ...who, color: [0xff4d8d, 0xffd23f, 0x3fb8ff, 0x6ee07a, 0xb980ff, 0xff8a3d][Math.floor(rand() * 6)] });
          heads.push({ ...who, color: [0xffd9b0, 0xe8ab7a, 0x9a6440, 0xffc8bc][Math.floor(rand() * 4)] });
        }
      }
    }
    stands.forEach((list, n) => solid('stand', n ? (look.curbB === 0xffffff ? 0x3fb8ff : look.curbB) : look.curbA, list, { cast: true }));
    instanced(model('person'), lit, bodies, { parent: crowd });
    instanced(model('head'), lit, heads, { parent: crowd });
  }
  root.add(crowd);

  // --- corners: tyre walls outside the bend and arrow boards behind them ---
  {
    const tyres = [];
    const tyres2 = [];
    const boards = [];
    const faces = [[], []];
    let lastS = -Infinity;
    let lastBoard = -Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const q = pts[i];
      const ahead = pts[(i + 7) % pts.length];
      const behind = pts[(i + pts.length - 5) % pts.length];
      const bend = behind.tz * ahead.tx - behind.tx * ahead.tz; // positive: turning toward +n
      if (Math.abs(bend) < 0.55 || q.s - lastS < 4.2) continue;
      lastS = q.s;
      const out = bend > 0 ? -1 : 1;
      const at = beside(i, out, w + 8.4);
      const item = { x: at.x, z: at.z, ry: at.ry };
      if (!free(at.x, at.z, 1.2, 7.5)) continue;
      (tyres.length <= tyres2.length ? tyres : tyres2).push(item);
      if (q.s - lastBoard < 17) continue;
      const b = beside(i, out, w + 10.5);
      if (!free(b.x, b.z, 2, 8)) continue;
      lastBoard = q.s;
      claim(b.x, b.z, 2.6);
      const face = Math.atan2(-behind.tx, -behind.tz); // toward the driver coming in
      boards.push({ x: b.x, z: b.z, ry: face });
      faces[bend > 0 ? 0 : 1].push({ x: b.x, y: 2.6, z: b.z, ry: face, sx: bend > 0 ? -1 : 1 });
    }
    solid('tyres', look.curbA, tyres, { cast: true });
    solid('tyres', 0xffffff, tyres2, { cast: true });
    solid('board', undefined, boards, { cast: true });
    const plane = own(new T.PlaneGeometry(5.1, 1.9));
    plane.translate(0, 0, 0.01);
    const chevrons = own(new T.MeshBasicMaterial({ map: texture(chevronCanvas(doc, night ? 0x1b1650 : 0x2b1b55, night ? 0x45e6ff : 0xffd23f)), side: T.DoubleSide, toneMapped: false }));
    for (const list of faces) instanced(plane, chevrons, list);
  }

  // --- pennant strings along the straights ---
  {
    const poles = [];
    const flags = [];
    const off = w + 7.6;
    const colors = [look.curbA, look.curbB === 0xffffff ? 0x3fb8ff : look.curbB, 0xffd23f, 0xffffff];
    for (const seg of straights) {
      for (const side of [-1, 1]) {
        let prev = null;
        let lastS = -Infinity;
        for (let i = seg.start; i <= seg.end; i += 1) {
          if (pts[i].s - lastS < 13) continue;
          lastS = pts[i].s;
          const at = beside(i, side, off);
          if (Math.hypot(at.x - p0.x, at.z - p0.z) < 12 || !free(at.x, at.z, 0, 7)) { prev = null; continue; }
          poles.push({ x: at.x, z: at.z });
          if (prev) {
            const ry = Math.atan2(-(at.z - prev.z), at.x - prev.x);
            for (let k = 0; k < 9; k += 1) {
              const f = (k + 0.5) / 9;
              flags.push({ x: prev.x + (at.x - prev.x) * f, y: 4.9 - Math.sin(f * Math.PI) * 0.8, z: prev.z + (at.z - prev.z) * f, ry, color: colors[k % colors.length] });
            }
          }
          prev = at;
        }
      }
    }
    const pole = createKit(T).add(limb([0, 0, 0], [0, 5, 0], 0.14, 0.14, 6), 0xf2f2fa).add(blob(0.26, 0.26, 0.26, 1, 8, 6), 0xffd23f, [0, 5.1, 0]);
    instanced(own(pole.geometry()), lit, poles);
    const flag = createKit(T).add(tri([-0.55, 0, 0], [0, -1.2, 0], [0.55, 0, 0]), 0xffffff);
    instanced(own(flag.geometry()), leaf, flags);
  }

  // --- the world around the road ---
  const glows = [];
  const floats = new T.Group(); // jellyfish and bubbles, which rise and fall
  root.add(floats);
  if (beach) {
    const huts = [[0xff7aa8, 0x3fb8ff], [0x4fd0c8, 0xff8a3d]];
    huts.forEach((arg, n) => {
      const list = scatter(4, 9, 10.5, 101 + n, 3).map((it) => ({ ...it, s: 0.95 }));
      list.forEach((it) => claim(it.x, it.z, 3.5));
      solid('hut', arg, list, { cast: true });
    });
    [0xff4d6d, 0x3fa7ff, 0xffa53d].forEach((c, n) => {
      const list = scatter(9, 7.8, 10.5, 111 + n, 1.8);
      list.forEach((it) => claim(it.x, it.z, 2.2));
      solid('umbrella', c, list, { cast: true });
    });
    const palms = scatter(95, 8, 12, 7, 0.8).map((it) => ({ ...it, ry: it.pick * TAU, s: 0.8 + it.pick * 0.45 }));
    solid('palm', undefined, palms, { cast: true });
    solid('rock', undefined, scatter(70, 11, 15, 19), { cast: true });
    solid('ball', undefined, scatter(16, 7.6, 10, 23));
    instanced(model('tuft', [0xa8c25a, 0xd4d97a]), leaf, scatter(650, 2.4, 11.5, 5));
    solid('shell', undefined, colored(scatter(260, 2.2, 11.5, 13), [0xff8a6a, 0xffffff, 0xffb8d0, 0xff6a4a]).map((it) => ({ ...it, s: it.s * 0.7, ry: it.pick * 9 })));
    const sea = (count, min, max, seed, r) => scatter(count, min, max, seed, r).filter((it) => free(it.x, it.z, r, min - 2));
    [0xff4d6d, 0x3f7fe0].forEach((c, n) => solid('boat', c, sea(6, 34, 130, 131 + n, 4).map((it) => ({ ...it, ry: it.pick * TAU, y: -0.3 }))));
    const tower = sea(1, 42, 90, 141, 10);
    tower.forEach((it) => claim(it.x, it.z, 10));
    solid('lighthouse', undefined, tower.map((it) => ({ ...it, s: 1 })));
  } else if (space) {
    // planets hang far away and travel with the camera; stars and small worlds float around the road
    [[[0xff8ac0, 0xffd0e6, 0xffe14a], -170, 70, 250, 46], [[0x4fc8ff, 0xb8f0ff, 0], 230, 120, 120, 30], [[0xffb45a, 0xfff0b0, 0x8affea], 120, 46, -290, 38], [[0x9a7aff, 0xe0d0ff, 0], -260, 40, -90, 26], [[0x6ee0a0, 0xe0ffd0, 0], -60, 150, -260, 22]].forEach(([arg, x, y, z, s], i) => {
      const planet = new T.Group();
      planet.position.set(x, y, z);
      planet.scale.set(s, s, s);
      planet.add(new T.Mesh(model('planet', arg), planetMat()));
      far.add(planet);
      spinning.push({ group: planet, speed: 0.05 + i * 0.015 });
    });
    const float = (count, min, max, seed, r, low, high) => scatter(count, min, max, seed, r).map((it) => ({ ...it, y: low + it.pick * (high - low) }));
    instanced(model('spaceStar'), unlit, colored(float(150, 9, 60, 7, 1.2, 1.5, 24), [0xffe14a, 0xff9ad8, 0x8ff0ff, 0xffffff]).map((it) => ({ ...it, s: 0.6 + it.pick * 1.5 })));
    solid('crystal', undefined, colored(float(70, 8.5, 34, 17, 1.4, -6, 1), [0xffb0ec, 0xb8a0ff, 0x9ff0ff]));
    [[0xff9a6a, 0xffe0b0, 0xffffff], [0x6ad0ff, 0xffffff, 0]].forEach((arg, n) => solid('planet', arg, float(9, 14, 60, 61 + n, 3, -5, 12).map((it) => ({ ...it, s: 1.6 + it.pick * 1.8 }))));
  } else if (snow) {
    const homes = scatter(5, 15, 36, 61, 5).map((it) => ({ ...it, s: 1.1 }));
    homes.forEach((it) => claim(it.x, it.z, 5.5));
    solid('igloo', undefined, homes, { cast: true });
    [[0xfff0d8, 0xffffff], [0xffd6d0, 0xffffff]].forEach((arg, n) => {
      const list = scatter(3, 17, 44, 71 + n, 5).map((it) => ({ ...it, s: 1 }));
      list.forEach((it) => claim(it.x, it.z, 5.5));
      solid('house', arg, list, { cast: true });
    });
    const men = scatter(14, 8.4, 16, 81, 2);
    men.forEach((it) => claim(it.x, it.z, 2));
    solid('snowman', undefined, men, { cast: true });
    const ice = scatter(46, 8.6, 34, 91, 1.6);
    ice.forEach((it) => claim(it.x, it.z, 1.8));
    solid('crystal', undefined, ice, { cast: true });
    const pines = scatter(190, 9.5, 80, 17, 2.2);
    solid('snowPine', undefined, pines, { cast: true });
    solid('hill', 0xffffff, scatter(80, 8.6, 40, 27, 2).map((it) => ({ ...it, sx: 1.6 + it.pick * 3, sy: 0.5 + it.pick * 0.7, sz: 1.4 + it.pick * 2 })));
    solid('rock', undefined, colored(scatter(30, 8.5, 34, 37, 1), [0xd8e8ff]), { cast: true });
    instanced(model('tuft', [0xc4dcf4, 0xffffff]), leaf, scatter(700, 2.3, 28, 5));
  } else if (candy) {
    [[0x8a5ad0, 0xfff0f8], [0x3fb8ff, 0xffc4e4], [0xff8a3d, 0xfff6d8]].forEach((arg, n) => {
      const list = scatter(4, 15, 42, 61 + n, 5).map((it) => ({ ...it, s: 1 }));
      list.forEach((it) => claim(it.x, it.z, 5));
      solid('cupcake', arg, list, { cast: true });
    });
    [0xff5fa8, 0x7ad7ff].forEach((icing, n) => {
      const list = scatter(6, 10, 26, 71 + n, 3.2).map((it) => ({ ...it, s: 1 }));
      list.forEach((it) => claim(it.x, it.z, 3.4));
      solid('donut', icing, list, { cast: true });
    });
    [[0xff4fa3, 0xffffff], [0x37c8e8, 0xffffff], [0xffc02e, 0xff5f6f], [0x9a6aff, 0xffd0f0]].forEach((arg, n) => {
      const list = scatter(24, 9, 60, 81 + n, 2.2);
      list.forEach((it) => claim(it.x, it.z, 1.8));
      solid('lollipop', arg, list, { cast: true });
    });
    [0xff3b6b, 0x2fb86a].forEach((color, n) => {
      const canes = scatter(30, 8.2, 22, 91 + n, 1);
      canes.forEach((it) => claim(it.x, it.z, 1));
      solid('cane', color, canes, { cast: true });
    });
    solid('gumdrop', undefined, colored(scatter(130, 8.2, 44, 27, 1.3), [0xff5f8f, 0x6ee07a, 0xffd23f, 0x5fc4ff, 0xc08aff]), { cast: true });
    solid('shell', undefined, colored(scatter(500, 2.3, 26, 13), [0xffffff, 0xff5fa8, 0x3fb8ff, 0xffe14a, 0x8a5ad0]).map((it) => ({ ...it, s: it.s * 0.75, ry: it.pick * 9 })));
  } else if (desert) {
    const big = (name, arg, count, min, max, seed, r, s = 1) => {
      const list = scatter(count, min, max, seed, r * s).map((it) => ({ ...it, s }));
      list.forEach((it) => claim(it.x, it.z, r * s));
      solid(name, arg, list, { cast: true });
      return list;
    };
    big('pyramid', undefined, 3, 30, 80, 61, 9, 1.35).forEach((it) => claim(it.x, it.z, 13));
    big('mesa', undefined, 7, 24, 80, 63, 9, 1.15);
    const water = big('pool', [0xd8b468, 0x3fc4e0], 5, 14, 34, 65, 4.6, 1.2);
    const shade = water.flatMap((it, n) => [0, 1, 2, 3].map((i) => ({ x: it.x + Math.cos(i * 1.7 + n) * 5.6, z: it.z + Math.sin(i * 1.7 + n) * 4.8, s: 0.75 + (i % 3) * 0.12, ry: i * 2 + n }))).filter((it) => placementsClear(pts, [it], w + 8));
    solid('palm', undefined, shade, { cast: true });
    [[0xff4f8a, 0xffffff], [0x37a8e8, 0xfff0c8], [0x8a5ad0, 0xffe066]].forEach((arg, n) => big('tent', arg, 3, 13, 30, 71 + n, 4));
    big('camel', undefined, 13, 9.5, 24, 81, 2.6, 1.1);
    const plants = scatter(95, 8.6, 62, 91, 1.5);
    plants.forEach((it) => claim(it.x, it.z, 1.4));
    solid('cactus', undefined, plants, { cast: true });
    solid('rock', undefined, colored(scatter(70, 8.5, 50, 37, 1), [0xf0b080, 0xe09468, 0xffd0a0]), { cast: true });
    instanced(model('tuft', [0xb8a04a, 0xd8c468]), leaf, scatter(800, 2.4, 36, 5));
    solid('hill', 0xf4cc84, scatter(46, 12, 70, 27, 5).map((it) => ({ ...it, sx: 5 + it.pick * 6, sy: 0.9 + it.pick * 1.5, sz: 4 + it.pick * 3 })));
  } else if (lava) {
    const mountain = new T.Group();
    mountain.position.set(-90, -4, 340); // whole in the view, behind the first ridge
    mountain.scale.set(82, 88, 82);
    mountain.add(new T.Mesh(model('volcano'), planetMat()));
    far.add(mountain);
    const pools = scatter(16, 13, 46, 61, 5);
    pools.forEach((it) => claim(it.x, it.z, 5));
    instanced(model('pool', [0xc8381a, 0xffa42e]), unlit, pools.map((it) => ({ ...it, s: 0.8 + it.pick * 0.5 })));
    for (const p of pools) glows.push(p.x, 0.9, p.z);
    [[0x7ad06a, 0xf4ffb0], [0xb87af0, 0xffe0f4], [0x4fc0e8, 0xe4fff4]].forEach((arg, n) => {
      const list = scatter(6, 9, 17, 71 + n, 2.4).map((it) => ({ ...it, s: 1.1 }));
      list.forEach((it) => claim(it.x, it.z, 2.4));
      solid('dragon', arg, list, { cast: true });
    });
    const gems = scatter(56, 8.6, 34, 81, 1.6);
    gems.forEach((it) => claim(it.x, it.z, 1.7));
    instanced(model('crystal'), unlit, colored(gems, [0xffa040, 0xff6a5a, 0xffd860, 0xff8ab0]));
    const spires = scatter(95, 9.5, 70, 91, 2.2);
    spires.forEach((it) => claim(it.x, it.z, 2));
    solid('spire', undefined, spires.map((it) => ({ ...it, s: it.s * (1 + it.pick) })), { cast: true });
    solid('rock', undefined, colored(scatter(110, 8.4, 50, 37, 1), [0x7a6070, 0x947488, 0x64505e]), { cast: true });
    instanced(model('spaceStar'), unlit, scatter(170, 5, 55, 7, 0.5).map((it) => ({ ...it, y: 1.5 + it.pick * 15, s: 0.12 + it.pick * 0.14, color: it.pick > 0.5 ? 0xffb040 : 0xff7a3a }))); // embers
  } else if (reef) {
    const big = (name, arg, count, min, max, seed, r, s = 1) => {
      const list = scatter(count, min, max, seed, r * s).map((it) => ({ ...it, s }));
      list.forEach((it) => claim(it.x, it.z, r * s));
      solid(name, arg, list, { cast: true });
    };
    big('clam', undefined, 9, 9.5, 22, 61, 2.6, 1.15);
    big('chest', undefined, 7, 9, 20, 63, 2.4, 1.1);
    const hues = [0xff6f8f, 0xff9a4a, 0xffd04a, 0xc87af0, 0xff8ad0, 0x5ad8c0];
    const corals = scatter(105, 8.5, 40, 71, 1.7).map((it) => ({ ...it, s: it.s * 1.3 }));
    corals.forEach((it) => claim(it.x, it.z, 1.7));
    solid('coral', undefined, colored(corals, hues));
    const tubes = scatter(60, 8.5, 40, 73, 1.6);
    tubes.forEach((it) => claim(it.x, it.z, 1.6));
    solid('sponge', undefined, colored(tubes, [0xffb04a, 0xb88af8, 0xff7ab0, 0x6ad0f0]), { cast: true });
    solid('kelp', undefined, scatter(70, 10, 60, 75, 1.4));
    solid('rock', undefined, colored(scatter(70, 8.4, 50, 37, 1), [0x8ac4d8, 0xa8d8e0, 0x78a8c8]), { cast: true });
    solid('shell', undefined, colored(scatter(320, 2.3, 24, 13), [0xff8a5a, 0xffffff, 0xffb8d8, 0xffd860]).map((it) => ({ ...it, s: it.s * 0.8, ry: it.pick * 9 })));
    [[0xffb0dc, 0xff6fb8], [0xc4b0ff, 0x8a6af0]].forEach((arg, n) => instanced(model('jelly', arg), unlit, scatter(12, 8, 40, 81 + n, 2).map((it) => ({ ...it, y: 6 + it.pick * 9 })), { parent: floats }));
    const bubbles = scatter(240, 3, 44, 91, 0.3).map((it) => ({ ...it, y: 0.6 + ((it.pick * 7919) % 1) * 18, s: 0.12 + it.pick * 0.3 }));
    const film = own(new T.MeshBasicMaterial({ color: 0xe8ffff, transparent: true, opacity: 0.5, depthWrite: false }));
    instanced(own(new T.IcosahedronGeometry(1, 1)), film, bubbles, { parent: floats });
    const shape = model('fish');
    const rand = rng(95);
    scatter(11, 13, 48, 93, 4).forEach((at, n) => { // each school goes around its own point, over the road at times
      const group = new T.Group();
      const reach = 7 + at.pick * 7;
      const color = [0xff8a2a, 0xffd23f, 0x4fb8ff, 0xff6fb0, 0x9a7aff, 0x5ae0a0][n % 6];
      group.position.set(at.x, 6.5 + rand() * 7, at.z);
      const dir = n % 2 ? 1 : -1;
      instanced(shape, lit, Array.from({ length: 9 }, (_, i) => {
        const a = i * 0.2 * dir + rand() * 0.12;
        const r = reach + (rand() - 0.5) * 3;
        // rotating the group by +y moves a point at angle a toward -a, so a fish faces that way
        return { x: Math.cos(a) * r, y: (rand() - 0.5) * 2.2, z: Math.sin(a) * r, ry: dir > 0 ? -a + Math.PI / 2 : -a - Math.PI / 2, s: 0.75 + rand() * 0.45, color };
      }), { parent: group });
      root.add(group);
      swimming.push({ group, speed: dir * (0.32 + rand() * 0.2) });
    });
  } else {
    if (night) {
      const posts = [];
      const rand = rng(3);
      for (let i = 4; i < pts.length; i += 7) {
        const side = Math.floor(i / 7) % 2 ? 1 : -1;
        const at = beside(i, side, w + 7.6);
        if (!free(at.x, at.z, 0.6, 7)) continue;
        claim(at.x, at.z, 1);
        posts.push({ ...at, color: rand() < 0.5 ? 0xffe0a0 : 0xffc8ec });
      }
      instanced(model('lampPost'), lit, posts.map(({ color, ...p }) => p), { cast: true });
      instanced(model('bulb'), unlit, posts.map(({ color, ...p }) => p));
      const dot = texture(dotCanvas(doc, 0.05));
      const pool = own(new T.PlaneGeometry(17, 17));
      pool.rotateX(-Math.PI / 2);
      const poolMat = own(new T.MeshBasicMaterial({ map: dot, transparent: true, opacity: 0.34, depthWrite: false, blending: T.AdditiveBlending }));
      instanced(pool, poolMat, posts.map((p) => ({ x: p.x + Math.sin(p.ry) * 4, y: 0.16, z: p.z + Math.cos(p.ry) * 4, color: p.color })));
      for (const p of posts) glows.push(p.x + Math.sin(p.ry) * 3.3, 7.75, p.z + Math.cos(p.ry) * 3.3);

      // a toy town with lit windows
      const towers = scatter(80, 17, 62, 41, 4.5);
      const blocks = [];
      const rand2 = rng(43);
      for (const it of towers) {
        if (!free(it.x, it.z, 4.5, 14)) continue;
        claim(it.x, it.z, 5);
        const tall = 8 + rand2() ** 2 * 20;
        blocks.push({ x: it.x, y: tall / 2, z: it.z, ry: it.ry, sx: 5 + rand2() * 3, sy: tall, sz: 5 + rand2() * 2, color: [0xffffff, 0xd8c8ff, 0xc8e4ff, 0xffd8f0][Math.floor(rand2() * 4)] });
      }
      instanced(own(new T.BoxGeometry(1, 1, 1)), own(new T.MeshBasicMaterial({ map: texture(windowCanvas(doc)), toneMapped: false })), blocks);
      const roof = createKit(T).add(blob(0.56, 0.5, 0.56, 0.2, 10, 6), 0x5a4a9a);
      instanced(own(roof.geometry()), lit, blocks.map((b) => ({ x: b.x, y: b.sy, z: b.z, ry: b.ry, sx: b.sx, sy: 1, sz: b.sz })));

      // neon signs on posts
      const signs = createKit(T).add(limb([0, 0, -0.2], [0, 4.6, -0.2], 0.22, 0.22, 6), 0x4a4f8a);
      const post = own(signs.geometry());
      const face = own(new T.PlaneGeometry(4.6, 4.6));
      face.translate(0, 5.6, 0);
      const posts2 = [];
      [['heart', 0xff4fa8], ['star', 0xffd23f], ['paw', 0x45e6ff]].forEach(([kind, color], n) => {
        const list = scatter(6, 8.6, 13, 51 + n, 2.6).map((it) => ({ ...it, s: 1 }));
        list.forEach((it) => claim(it.x, it.z, 3));
        posts2.push(...list);
        instanced(face, own(new T.MeshBasicMaterial({ map: texture(neonCanvas(doc, kind, color)), transparent: true, side: T.DoubleSide, toneMapped: false, alphaTest: 0.05 })), list);
        for (const p of list) glows.push(p.x, 5.6, p.z);
      });
      instanced(post, lit, posts2);
    } else {
      [[0xfff0d8, 0xe85a6a], [0xd8f0ff, 0x4f7fe0], [0xfff6b8, 0x8a5ad0]].forEach((arg, n) => {
        const list = scatter(4, 15, 40, 61 + n, 5).map((it) => ({ ...it, s: 1 }));
        list.forEach((it) => claim(it.x, it.z, 5.5));
        solid('house', arg, list, { cast: true });
      });
      const mills = scatter(2, 22, 50, 71, 8).map((it) => ({ ...it, s: 1.15 }));
      mills.forEach((it) => claim(it.x, it.z, 8));
      solid('windmill', undefined, mills, { cast: true });
      const rails = [];
      for (let i = 0; i < pts.length; i += 1) {
        for (const side of [-1, 1]) {
          const at = beside(i, side, w + 7.9);
          const q = pts[i];
          if (free(at.x, at.z, 0, 7.4)) rails.push({ x: at.x, z: at.z, ry: Math.atan2(-q.tz, q.tx) });
        }
      }
      solid('fence', undefined, rails, { cast: true });
    }
    const trees = scatter(night ? 40 : 110, 9.5, 75, 7, 2.2);
    trees.forEach((it) => claim(it.x, it.z, 1.6));
    solid('tree', undefined, night ? colored(trees, [0x8890d0, 0x70a0c8]) : colored(trees, [0xffffff, 0xf0ffd0, 0xd8f8e8]), { cast: true });
    const pines = scatter(night ? 110 : 80, 10, 80, 17, 2);
    solid('pine', undefined, night ? colored(pines, [0x8890c8, 0x6a80b8]) : pines, { cast: true });
    solid('bush', undefined, night ? colored(scatter(90, 8.4, 30, 27, 1), [0x8890c8]) : scatter(90, 8.4, 30, 27, 1), { cast: true });
    solid('rock', undefined, scatter(36, 8.5, 34, 37, 1), { cast: true });
    instanced(model('tuft', night ? [0x2f8a7a, 0x4fb09a] : [0x5cb844, 0xa9e25e]), leaf, scatter(1600, 2.3, 30, 5));
    const petals = night ? [0x8ff0ff, 0xff9ad8, 0xfff0a0] : [0xff8fc4, 0xffffff, 0xffe066, 0xd0a8ff, 0xffa070];
    const patches = scatter(130, 3, 24, 47);
    const blooms = [];
    const rand = rng(49);
    for (const c of patches) {
      const color = petals[Math.floor(c.pick * petals.length)];
      for (let k = 0; k < 6; k += 1) {
        const x = c.x + (rand() - 0.5) * 3.4;
        const z = c.z + (rand() - 0.5) * 3.4;
        if (free(x, z, 0, 2.2)) blooms.push({ x, z, s: 0.7 + rand() * 0.5, ry: rand() * TAU, color });
      }
    }
    instanced(model('flower'), night ? unlit : lit, blooms);
  }

  // soft halos around lamps and signs
  if (glows.length) {
    const g = own(new T.BufferGeometry());
    g.setAttribute('position', new T.Float32BufferAttribute(glows, 3));
    root.add(new T.Points(g, own(new T.PointsMaterial({ color: 0xffd9a8, size: 6.5, map: texture(dotCanvas(doc, 0.02)), transparent: true, opacity: 0.42, depthWrite: false, blending: T.AdditiveBlending }))));
  }

  // rounded hills behind the trees and two hot-air balloons on the horizon
  {
    let cx = 0; let cz = 0;
    for (const q of pts) { cx += q.x / pts.length; cz += q.z / pts.length; }
    const reach = Math.max(...pts.map((q) => Math.hypot(q.x - cx, q.z - cz)));
    if (!beach && !space) {
      const hills = ringPositions(22, reach + 75, 8).map((p) => ({ x: cx + p.x, z: cz + p.z, y: -1, ry: p.angle, sx: 30 + p.size * 26, sy: 6 + p.size * 11, sz: 26 + p.size * 16 }))
        .filter((h) => free(h.x, h.z, Math.max(h.sx, h.sz), CLEAR));
      solid('hill', { lamps: 0x243f66, snow: 0xeaf4ff, candy: 0xffa8d4, desert: 0xe8b068, lava: 0x36222f, reef: 0x3a9cb4 }[look.kind] ?? 0x5fb254, hills);
    }
    if (day) {
      [[[0xff5f8f, 0xfff0d0], 0.9, 105], [[0x4fb8ff, 0xffe066], 3.6, 135]].forEach(([arg, a, d]) => {
        solid('airship', arg, [{ x: cx + Math.cos(a) * (reach + d), y: 36 + a * 3, z: cz + Math.sin(a) * (reach + d), s: 1.25 }]);
      });
    }
  }

  // balloons on the arch, above the stands and here and there
  for (const [n, f] of [0.3, 0.62, 0.86].entries()) {
    const at = beside(Math.floor(pts.length * f), n % 2 ? 1 : -1, w + 9);
    if (free(at.x, at.z, 1, 8)) bunch(at.x, 7, at.z, 71 + n);
  }
  const floating = new T.Group();
  instanced(model('balloon'), lit, balloons, { parent: floating });
  const strings = createKit(T);
  for (const b of balloons) strings.add(limb([b.x, Math.max(0, b.y - 6), b.z], [b.x, b.y - 1.4 * b.s, b.z], 0.02, 0.02, 3, false), 0xffffff);
  floating.add(new T.Mesh(own(strings.geometry()), unlit));
  root.add(floating);

  scene.add(root);

  return {
    update(time, camera) {
      const c = camera.position;
      sky.position.set(c.x, c.y, c.z);
      far.position.set(c.x, 0, c.z);
      clouds.position.set(c.x, 0, c.z);
      if (reduced) return;
      clouds.rotation.set(0, time * 0.008, 0);
      for (const { group, speed } of spinning) group.rotation.set(0.2, time * speed, 0.15);
      for (const { group, speed } of swimming) group.rotation.set(0, time * speed, 0);
      floats.position.set(0, Math.sin(time * 0.8) * 0.7, 0);
      floating.position.set(0, Math.sin(time * 1.3) * 0.22, 0);
      crowd.position.set(0, Math.max(0, Math.sin(time * 7)) * 0.08, 0);
    },
    dispose() {
      scene.remove(root);
      for (const o of owned) o.dispose();
      owned.length = 0;
    },
  };
}
