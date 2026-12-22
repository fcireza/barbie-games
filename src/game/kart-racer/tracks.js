// Kart Racer tracks: pure data plus the Catmull-Rom builder. Each loop is a closed list of [x, z] control points
// sampled into points with cumulative distance `s`, tangents and normals. `look` and `scenery` only feed world.js.
const PER_SEGMENT = 20;

export function buildTrack({ control, width }) {
  const n = control.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const [p0, p1, p2, p3] = [control[(i + n - 1) % n], control[i], control[(i + 1) % n], control[(i + 2) % n]];
    for (let j = 0; j < PER_SEGMENT; j += 1) {
      const t = j / PER_SEGMENT;
      const at = (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t ** 3);
      raw.push({ x: at(0), z: at(1) });
    }
  }
  let s = 0;
  const points = raw.map((p, i) => {
    if (i > 0) s += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z);
    return { ...p, s };
  });
  const length = s + Math.hypot(raw[0].x - raw.at(-1).x, raw[0].z - raw.at(-1).z);
  const m = points.length;
  points.forEach((p, i) => {
    const a = points[(i + m - 1) % m];
    const b = points[(i + 1) % m];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.tx = (b.x - a.x) / len;
    p.tz = (b.z - a.z) / len;
    p.nx = p.tz; // normal: the lateral axis (signed offset from the centre line)
    p.nz = -p.tx;
  });
  return { points, length, width };
}

const defs = [
  {
    id: 'meadow',
    name: { es: 'Pradera', en: 'Meadow' },
    control: [[0, -70], [70, -70], [110, -30], [90, 20], [40, 40], [30, 80], [-30, 90], [-90, 60], [-100, 0], [-60, -40]],
    width: 20,
    look: { sky: 0x9bdcff, fog: 0x9bdcff, ground: 0x78d46f, road: 0x5b5b6b, curbA: 0xff3b6b, curbB: 0xffffff, sun: 0xffffff, ambient: 0x88aa77 },
    scenery: 'trees',
  },
  {
    id: 'beach',
    name: { es: 'Playa', en: 'Beach' },
    control: [[0, -80], [70, -95], [135, -60], [150, 0], [110, 45], [105, 95], [50, 125], [-20, 100], [-45, 55], [-105, 45], [-150, 0], [-130, -55], [-70, -60]],
    width: 26,
    look: { sky: 0x8fe0ff, fog: 0xbdeeff, ground: 0x2aa6e0, road: 0xe9d9a6, curbA: 0xff8a3d, curbB: 0xffffff, sun: 0xfff3d0, ambient: 0xf2d9a0 },
    scenery: 'palms',
  },
  {
    id: 'night',
    name: { es: 'Noche', en: 'Night' },
    control: [[0, -60], [55, -60], [80, -20], [40, 0], [75, 35], [30, 70], [-20, 55], [-15, 15], [-60, 5], [-85, -35], [-45, -55]],
    width: 18,
    look: { sky: 0x141a4a, fog: 0x141a4a, ground: 0x2c6a5e, road: 0x4a4a6a, curbA: 0x35c2ff, curbB: 0xffffff, sun: 0xaabcff, ambient: 0x7a8ad0 },
    scenery: 'lamps',
  },
];

export const TRACKS = defs.map((d) => ({ ...d, track: buildTrack(d) }));

export function trackById(id) {
  const t = TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`unknown track "${id}"`);
  return t;
}
