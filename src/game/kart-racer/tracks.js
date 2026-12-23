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

// Boost pads: `at` is a fraction of the lap, `lat` the offset from the centre line.
const padsOn = (track, list = []) => list.map(({ at, lat }) => {
  const p = track.points.find((q) => q.s >= at * track.length);
  return { x: p.x + p.nx * lat, z: p.z + p.nz * lat, heading: Math.atan2(p.tx, p.tz) };
});

// Optional per track: `grip` scales how well karts turn, `charge` how fast a drift charges.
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
  {
    id: 'snow',
    name: { es: 'Nevada', en: 'Snow' },
    control: [[0, -85], [60, -90], [115, -60], [95, -15], [130, 30], [90, 80], [30, 60], [-10, 95], [-70, 90], [-95, 40], [-55, 10], [-100, -35], [-65, -80]],
    width: 21,
    grip: 0.86,
    charge: 1.5,
    pads: [{ at: 0.3, lat: 3 }, { at: 0.68, lat: -3 }],
    look: { sky: 0xbfe4ff, fog: 0xe6f4ff, ground: 0xf2f8ff, road: 0x9fc4e4, curbA: 0x3f8fe8, curbB: 0xffffff, sun: 0xffffff, ambient: 0xb8d0f0 },
    scenery: 'snow',
  },
  {
    id: 'candy',
    name: { es: 'Dulces', en: 'Candy' },
    control: [[0, -75], [65, -80], [110, -45], [75, -5], [110, 40], [70, 88], [15, 75], [-5, 22], [-48, 18], [-62, 72], [-112, 58], [-118, -8], [-75, -58]],
    width: 22,
    pads: [{ at: 0.24, lat: -4 }, { at: 0.24, lat: 4 }, { at: 0.74, lat: 0 }],
    look: { sky: 0xffc8ec, fog: 0xffe2f4, ground: 0xffb8dc, road: 0x9a5f45, curbA: 0xff4fa3, curbB: 0xffffff, sun: 0xfff0e0, ambient: 0xe8a8d0 },
    scenery: 'candy',
  },
  {
    id: 'rainbow',
    name: { es: 'Arcoíris', en: 'Rainbow' },
    control: [[0, -90], [76, -95], [132, -57], [113, 0], [59, -17], [28, 21], [76, 59], [57, 108], [-10, 104], [-30, 49], [-76, 66], [-123, 28], [-104, -38], [-52, -55]],
    width: 19,
    pads: [{ at: 0.14, lat: 0 }, { at: 0.42, lat: 3 }, { at: 0.6, lat: -3 }, { at: 0.84, lat: 0 }],
    look: { sky: 0x120a3a, fog: 0x2a1a6a, ground: 0x1a1048, road: 0xff8ad0, curbA: 0xffd23f, curbB: 0xffffff, sun: 0xd8ccff, ambient: 0x8a7ae0 },
    scenery: 'stars',
  },
  {
    id: 'desert',
    name: { es: 'Desierto', en: 'Desert' },
    control: [[0, -90], [70, -100], [130, -70], [140, -10], [95, 25], [110, 80], [55, 110], [0, 80], [-40, 110], [-100, 90], [-125, 30], [-80, -5], [-115, -55], [-60, -85]],
    width: 24,
    pads: [{ at: 0.2, lat: 0 }, { at: 0.5, lat: 4 }, { at: 0.5, lat: -4 }],
    look: { sky: 0x7cc8f0, fog: 0xffe6bc, ground: 0xf0c070, road: 0xb06a44, curbA: 0xe8502e, curbB: 0xffffff, sun: 0xfff0c8, ambient: 0xe8b878 },
    scenery: 'desert',
  },
  {
    id: 'volcano',
    name: { es: 'Volcán', en: 'Volcano' },
    control: [[0, -70], [60, -85], [105, -50], [70, -10], [105, 35], [75, 85], [20, 70], [10, 20], [-35, 25], [-40, 80], [-95, 75], [-110, 15], [-65, -20], [-95, -70], [-45, -85]],
    width: 19,
    pads: [{ at: 0.12, lat: 0 }, { at: 0.46, lat: -3 }, { at: 0.8, lat: 3 }],
    look: { sky: 0x2a0f2e, fog: 0x4a1a34, ground: 0x3a2836, road: 0x56485e, curbA: 0xff7a1f, curbB: 0xffe14a, sun: 0xffb890, ambient: 0xb06a80 },
    scenery: 'lava',
  },
  {
    id: 'reef',
    name: { es: 'Fondo del mar', en: 'Under the sea' },
    control: [[0, -76], [52, -90], [114, -71], [119, -14], [67, 0], [62, 48], [108, 86], [57, 119], [0, 90], [-24, 43], [-71, 57], [-114, 19], [-86, -28], [-114, -71], [-57, -90]],
    width: 21,
    grip: 0.93,
    charge: 1.25,
    pads: [{ at: 0.26, lat: 3 }, { at: 0.55, lat: 0 }, { at: 0.82, lat: -3 }],
    look: { sky: 0x1690cc, fog: 0x3cbcd8, ground: 0xe8dcae, road: 0x5a86b0, curbA: 0xff6fa8, curbB: 0xffffff, sun: 0xe0fbff, ambient: 0x7ad0e0 },
    scenery: 'reef',
  },
];

export const TRACKS = defs.map((d) => {
  const track = { ...buildTrack(d), grip: d.grip ?? 1, charge: d.charge ?? 1 };
  return { ...d, track: { ...track, pads: padsOn(track, d.pads) } };
});

export function trackById(id) {
  const t = TRACKS.find((x) => x.id === id);
  if (!t) throw new Error(`unknown track "${id}"`);
  return t;
}
