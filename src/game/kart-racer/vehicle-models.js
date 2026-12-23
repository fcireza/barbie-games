// Kart Racer modelling kit and vehicle models. The kit merges many rounded parts into one vertex-coloured
// geometry (one draw call); `T` (three.js) is passed in, so this file imports in Node. Looks only: the footprints
// stay close to the collision radius of the rules.

// --- primitives: non-indexed { p: positions, n: normals } ----------------------------------------

const TAU = Math.PI * 2;

function soup() {
  const p = [];
  const n = [];
  return { p, n, v(a, na) { p.push(a[0], a[1], a[2]); n.push(na[0], na[1], na[2]); } };
}

function surface(cols, rows, at) {
  const out = soup();
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const a = at(i / cols, j / rows);
      const b = at((i + 1) / cols, j / rows);
      const c = at((i + 1) / cols, (j + 1) / rows);
      const d = at(i / cols, (j + 1) / rows);
      for (const q of [a, c, b, a, d, c]) out.v(q[0], q[1]);
    }
  }
  return out;
}

const power = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

// A superellipsoid of half sizes (a, b, c): e = 1 is an ellipsoid, e near 0.25 a box with rounded edges.
export function blob(a, b, c, e = 1, seg = 16, rows = 10) {
  return surface(seg, rows, (u, v) => {
    const lon = u * TAU;
    const lat = (v - 0.5) * Math.PI;
    const cl = Math.cos(lat);
    const sl = Math.sin(lat);
    const co = Math.cos(lon);
    const si = Math.sin(lon);
    return [
      [a * power(cl, e) * power(si, e), b * power(sl, e), c * power(cl, e) * power(co, e)],
      unit(power(cl, 2 - e) * power(si, 2 - e) / a, power(sl, 2 - e) / b, power(cl, 2 - e) * power(co, 2 - e) / c),
    ];
  });
}

// A tube between two points with a radius at each end, closed by flat caps.
export function limb(from, to, r0, r1 = r0, seg = 10, caps = true) {
  const d = unit(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const side = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const a = unit(d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]);
  const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
  const ring = (u) => [0, 1, 2].map((k) => a[k] * Math.cos(u * TAU) + b[k] * Math.sin(u * TAU));
  const out = surface(seg, 1, (u, v) => {
    const q = ring(u);
    const r = r0 + (r1 - r0) * v;
    const base = v ? to : from;
    return [[base[0] + q[0] * r, base[1] + q[1] * r, base[2] + q[2] * r], q];
  });
  if (caps) {
    for (const [c, r, nrm, flip] of [[from, r0, d.map((x) => -x), true], [to, r1, d, false]]) {
      for (let i = 0; i < seg; i += 1) {
        const q0 = ring(i / seg);
        const q1 = ring((i + 1) / seg);
        const p0 = c.map((x, k) => x + q0[k] * r);
        const p1 = c.map((x, k) => x + q1[k] * r);
        for (const q of flip ? [c, p1, p0] : [c, p0, p1]) out.v(q, nrm);
      }
    }
  }
  return out;
}

// A ring around the y axis; `arc` below a full turn makes mudguards and arches.
export function ring(R, r, seg = 24, tube = 8, arc = TAU, start = 0) {
  return surface(seg, tube, (u, v) => {
    const a = start + u * arc;
    const t = -v * TAU;
    const nrm = [Math.cos(t) * Math.cos(a), Math.sin(t), Math.cos(t) * Math.sin(a)];
    return [[(R + r * Math.cos(t)) * Math.cos(a), r * Math.sin(t), (R + r * Math.cos(t)) * Math.sin(a)], nrm];
  });
}

export function tri(a, b, c) {
  const out = soup();
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = unit(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  for (const q of [a, b, c]) out.v(q, n);
  return out;
}

// A three.js geometry (extrude, lathe) as kit triangles.
export function fromGeometry(geo) {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const out = { p: Array.from(flat.attributes.position.array), n: Array.from(flat.attributes.normal.array) };
  if (flat !== geo) flat.dispose();
  geo.dispose();
  return out;
}

// --- the kit -------------------------------------------------------------------------------------

const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

function turn(x, y, z, [rx, ry, rz]) { // Euler XYZ, as three.js
  let c = Math.cos(rz); let s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(ry); s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rx); s = Math.sin(rx);
  [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}

export function createKit(T) {
  const pos = [];
  const nor = [];
  const col = [];
  const api = {
    // Add a primitive, scaled, turned and moved, in one sRGB hex colour.
    add(prim, color, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
      const rgb = [16, 8, 0].map((s) => linear(((color >> s) & 255) / 255));
      for (let i = 0; i < prim.p.length; i += 3) {
        const p = turn(prim.p[i] * scale[0], prim.p[i + 1] * scale[1], prim.p[i + 2] * scale[2], rot);
        const n = unit(...turn(prim.n[i] / scale[0], prim.n[i + 1] / scale[1], prim.n[i + 2] / scale[2], rot));
        pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]);
        nor.push(...n);
        col.push(...rgb);
      }
      return api;
    },
    geometry() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      return g;
    },
  };
  return api;
}

// --- vehicles ------------------------------------------------------------------------------------

const DARK = 0x2a2740;
const CHROME = 0xd9def2;
const RUBBER = 0x23202f;
const WHITE = 0xffffff;
const GOLD = 0xffc52e;
const INK_EYE = 0x2b1542;
const lighten = (c, t) => {
  const ch = (s) => Math.round(((c >> s) & 255) * (1 - t) + 255 * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const darken = (c, t) => {
  const ch = (s) => Math.round(((c >> s) & 255) * (1 - t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

// A rounded body from its side profile ([z, y] points), `width` across, with bevelled edges.
function sideExtrude(T, profile, width, bevel = 0.16) {
  const shape = new T.Shape();
  shape.moveTo(profile[0][0], profile[0][1]);
  for (let i = 1; i < profile.length; i += 1) {
    const q = profile[i];
    if (q.length === 4) shape.quadraticCurveTo(q[0], q[1], q[2], q[3]);
    else shape.lineTo(q[0], q[1]);
  }
  const geo = new T.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2); // shape x becomes +z (forward), the depth runs across
  return fromGeometry(geo);
}

// One wheel around the x axis, centred: fat tyre, rim, five spokes so that spinning reads.
function wheelGeometry(T, radius, width, rim) {
  const kit = createKit(T);
  const half = width / 2;
  const roll = [0, 0, Math.PI / 2];
  kit.add(ring(radius - half * 0.8, half * 0.8, 22, 8), RUBBER, [0, 0, 0], roll, [1, 1.05, 1]);
  kit.add(limb([-half * 0.7, 0, 0], [half * 0.7, 0, 0], radius - half * 1.3, radius - half * 1.3, 18), 0x4a4660);
  for (const side of [-1, 1]) {
    kit.add(ring(radius * 0.52, radius * 0.07, 20, 6), CHROME, [side * half * 0.74, 0, 0], roll);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU;
      kit.add(limb([side * half * 0.78, 0, 0], [side * half * 0.74, Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.5], radius * 0.09, radius * 0.06, 6), CHROME);
    }
    kit.add(blob(radius * 0.12, radius * 0.2, radius * 0.2, 1, 10, 6), rim, [side * half * 0.86, 0, 0]);
  }
  return kit.geometry();
}

function kartBody(T, paint, glow, body, trim) {
  const profile = [[-1.75, 0.55], [1.5, 0.42], [2.55, 0.45, 2.45, 0.78], [1.9, 1.02, 0.95, 1.08], [0.75, 0.82], [-0.55, 0.82], [-0.85, 1.22, -1.3, 1.3], [-1.8, 1.25, -1.82, 0.9]];
  paint.add(sideExtrude(T, profile, 1.55), body);
  for (const side of [-1, 1]) {
    paint.add(blob(0.36, 0.34, 1.05, 0.45), lighten(body, 0.12), [side * 1.02, 0.72, 0.05]);
    paint.add(blob(0.05, 0.11, 0.75, 0.4), WHITE, [side * 1.39, 0.76, 0.05]);
    paint.add(blob(0.36, 0.13, 0.62, 0.5), trim, [side * 1.3, 1.22, 1.45]); // front fender
    paint.add(blob(0.3, 0.11, 0.55, 0.5), trim, [side * 1.3, 1.49, -1.3]); // rear fender
    paint.add(limb([side * 0.8, 0.7, 1.45], [side * 1.25, 0.62, 1.45], 0.1), DARK);
    paint.add(limb([side * 0.8, 0.75, -1.25], [side * 1.25, 0.66, -1.25], 0.14), DARK);
    paint.add(limb([side * 0.5, 0.85, -1.55], [side * 0.55, 1.62, -2.0], 0.08), CHROME); // spoiler strut
    paint.add(blob(0.09, 0.26, 0.4, 0.45), trim, [side * 1.28, 1.68, -2.05]);
    paint.add(limb([side * 0.52, 0.75, -1.6], [side * 0.72, 0.82, -2.3], 0.17, 0.2), CHROME); // exhaust
    paint.add(blob(0.13, 0.13, 0.06, 1, 10, 6), DARK, [side * 0.72, 0.82, -2.33]);
    paint.add(blob(0.24, 0.24, 0.2, 1, 12, 8), CHROME, [side * 0.55, 0.82, 2.22]);
    glow.add(blob(0.17, 0.17, 0.1, 1, 10, 6), 0xfff6c0, [side * 0.55, 0.82, 2.38]); // headlight
    glow.add(blob(0.2, 0.11, 0.06, 0.5, 10, 6), 0xff2d55, [side * 0.55, 1.02, -1.98]); // tail light
  }
  // from behind, where the player sees it all the race: the tail lights are eyes over a smile
  const grin = (i) => [((i - 4) / 4) * 0.42, 0.68 + ((i - 4) / 4) ** 2 * 0.2, -2.1];
  for (let i = 0; i < 8; i += 1) paint.add(limb(grin(i), grin(i + 1), 0.055, 0.055, 7), WHITE);
  paint.add(blob(1.28, 0.09, 0.34, 0.4), body, [0, 1.66, -2.05]); // wing
  paint.add(blob(1.3, 0.07, 0.13, 0.4), WHITE, [0, 1.72, -2.3]);
  paint.add(blob(0.16, 0.05, 0.75, 0.5), WHITE, [0, 1.12, 1.45], [0.1, 0, 0]); // racing stripe
  paint.add(blob(1.05, 0.17, 0.22, 0.45), CHROME, [0, 0.45, 2.5]); // front bumper
  paint.add(blob(0.62, 0.42, 0.14, 0.4), darken(trim, 0.15), [0, 1.3, -0.72], [-0.2, 0, 0]); // seat back
  paint.add(ring(0.33, 0.07, 18, 6), DARK, [0, 1.4, 0.68], [-1.0, 0, 0]);
  paint.add(limb([0, 1.0, 0.95], [0, 1.4, 0.68], 0.07), DARK);
}

function bikeBody(T, paint, glow, body, trim) {
  const points = [[0.02, -1.0], [0.34, -0.8], [0.52, -0.2], [0.46, 0.45], [0.26, 0.85], [0.02, 1.0]].map(([x, y]) => new T.Vector2(x, y));
  const tank = new T.LatheGeometry(points, 20);
  tank.rotateX(Math.PI / 2);
  paint.add(fromGeometry(tank), body, [0, 1.14, 0.35], [0, 0, 0], [1.05, 1, 1.05]);
  paint.add(sideExtrude(T, [[-2.0, 1.35], [-0.4, 0.95], [0.1, 1.2], [-0.5, 1.4], [-1.3, 1.6, -2.0, 1.55]], 0.6, 0.12), body);
  paint.add(blob(0.36, 0.17, 0.6, 0.55), DARK, [0, 1.46, -0.62]); // seat
  paint.add(blob(0.62, 0.55, 0.42, 0.75), lighten(body, 0.15), [0, 1.32, 1.3]); // nose fairing
  paint.add(blob(0.44, 0.3, 0.07, 0.6), 0xbfeaff, [0, 1.92, 1.32], [-0.5, 0, 0]); // windscreen
  glow.add(blob(0.24, 0.19, 0.12, 0.8, 12, 8), 0xfff6c0, [0, 1.3, 1.72]);
  glow.add(blob(0.22, 0.1, 0.07, 0.5, 10, 6), 0xff2d55, [0, 1.45, -2.08]);
  paint.add(limb([-0.95, 1.84, 0.82], [0.95, 1.84, 0.82], 0.08), DARK);
  for (const side of [-1, 1]) {
    paint.add(limb([side * 0.95, 1.84, 0.82], [side * 0.68, 1.84, 0.82], 0.13), trim);
    paint.add(limb([side * 0.24, 1.55, 1.15], [side * 0.26, 0.72, 1.65], 0.09), CHROME); // fork
    paint.add(limb([side * 0.24, 1.0, -0.5], [side * 0.26, 0.72, -1.5], 0.1), CHROME);
    paint.add(limb([side * 0.4, 0.72, -0.2], [side * 0.5, 0.95, -1.95], 0.14, 0.2), CHROME); // exhaust
    paint.add(blob(0.13, 0.13, 0.06, 1, 10, 6), DARK, [side * 0.51, 0.96, -1.98]);
    paint.add(blob(0.06, 0.2, 0.75, 0.5), WHITE, [side * 0.53, 1.18, 0.35]);
    paint.add(blob(0.2, 0.26, 0.55, 0.6), trim, [side * 0.34, 0.82, 0.3]); // engine covers
    paint.add(blob(0.26, 0.34, 0.5, 0.45), trim, [side * 0.55, 1.3, -1.25]); // saddle bags
    paint.add(blob(0.04, 0.1, 0.36, 0.4), WHITE, [side * 0.81, 1.36, -1.25]);
  }
  paint.add(ring(0.88, 0.14, 16, 8, 2.1, -1.05), trim, [0, 0.72, 1.65], [0, 0, Math.PI / 2], [1, 2.6, 1]);
  paint.add(ring(0.9, 0.15, 16, 8, 1.9, -0.6), trim, [0, 0.72, -1.55], [0, 0, Math.PI / 2], [1, 2.8, 1]);
}

function floatBody(T, paint, glow, body, trim) {
  paint.add(blob(1.55, 0.34, 2.15, 0.35, 28, 10), body, [0, 0.82, 0]);
  paint.add(blob(1.42, 0.12, 2.0, 0.3, 28, 8), lighten(body, 0.14), [0, 1.14, 0]);
  const PETALS = [0xff5fa8, WHITE, 0x7ad7ff];
  let n = 0;
  const scallop = (x, z) => {
    paint.add(blob(0.3, 0.36, 0.3, 1, 10, 7), PETALS[n % 3], [x, 0.66, z]);
    paint.add(blob(0.11, 0.11, 0.11, 1, 8, 5), GOLD, [x * 1.1, 0.72, z * 1.08]);
    n += 1;
  };
  for (let z = -1.7; z <= 1.75; z += 0.57) for (const x of [-1.46, 1.46]) scallop(x, z);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) for (const z of [-2.05, 2.05]) scallop(x, z);
  // a rainbow behind the seat and a heart on the bow
  [0xff4d6d, 0xffa53d, 0xffe14a, 0x5ad17a, 0x3fa7ff, 0xa66bff].forEach((c, i) => {
    paint.add(ring(1.32 - i * 0.11, 0.065, 20, 6, Math.PI, Math.PI), c, [0, 1.2, -1.55], [Math.PI / 2, 0, 0]);
  });
  for (const x of [-1.05, 1.05]) paint.add(blob(0.36, 0.24, 0.3, 1, 10, 7), WHITE, [x, 1.28, -1.55]);
  for (const side of [-1, 1]) paint.add(blob(0.27, 0.27, 0.2, 1, 12, 8), trim, [side * 0.19, 1.72, 1.75]);
  paint.add(blob(0.3, 0.36, 0.18, 1.5, 12, 8), trim, [0, 1.53, 1.75]);
  paint.add(limb([0, 1.1, 1.75], [0, 1.4, 1.75], 0.07), CHROME);
  paint.add(blob(0.66, 0.34, 0.16, 0.45), darken(trim, 0.1), [0, 1.42, -0.78], [-0.15, 0, 0]); // throne back
  paint.add(blob(0.72, 0.13, 0.62, 0.45), darken(trim, 0.2), [0, 1.24, -0.15]);
  for (const side of [-1, 1]) {
    paint.add(limb([side * 1.2, 1.1, 1.3], [side * 1.2, 2.15, 1.3], 0.04, 0.04, 6), CHROME);
    paint.add(blob(0.33, 0.4, 0.33, 1, 12, 9), side < 0 ? 0x7ad7ff : 0xff5fa8, [side * 1.2, 2.45, 1.3]);
    paint.add(limb([side * 0.7, 0.6, -2.0], [side * 0.8, 0.65, -2.45], 0.15, 0.18), CHROME);
    glow.add(blob(0.17, 0.17, 0.1, 1, 10, 6), 0xfff6c0, [side * 0.95, 0.95, 2.12]);
    glow.add(blob(0.2, 0.1, 0.06, 0.5, 10, 6), 0xff2d55, [side * 0.95, 0.95, -2.14]);
  }
}

function buggyBody(T, paint, glow, body, trim) {
  paint.add(sideExtrude(T, [[-1.8, 0.75], [1.6, 0.7], [2.2, 0.8, 2.1, 1.1], [1.6, 1.3, 0.8, 1.3], [0.6, 1.0], [-0.7, 1.0], [-0.9, 1.35], [-1.85, 1.3]], 1.5), body);
  paint.add(blob(0.5, 0.1, 0.6, 0.4), trim, [0, 1.32, 1.35]);
  paint.add(blob(0.62, 0.4, 0.14, 0.4), darken(trim, 0.15), [0, 1.5, -0.75], [-0.2, 0, 0]);
  paint.add(ring(0.3, 0.07, 18, 6), DARK, [0, 1.6, 0.62], [-1.0, 0, 0]);
  // engine on show at the back, spare wheel over it
  paint.add(blob(0.5, 0.32, 0.4, 0.4), CHROME, [0, 1.55, -1.5]);
  paint.add(ring(0.42, 0.2, 18, 8), RUBBER, [0, 2.0, -1.75], [0.5, 0, 0]);
  paint.add(blob(0.24, 0.1, 0.24, 1, 10, 6), trim, [0, 2.02, -1.75], [0.5, 0, 0]);
  for (const side of [-1, 1]) {
    // roll cage, open above the driver so the pet stays in view
    paint.add(limb([side * 0.72, 1.2, -0.95], [side * 0.72, 2.5, -1.05], 0.08), WHITE);
    paint.add(limb([side * 0.72, 2.5, -1.05], [side * 0.72, 1.3, -1.9], 0.07), WHITE);
    paint.add(blob(0.42, 0.12, 0.72, 0.5), trim, [side * 1.42, 1.72, 1.5]);
    paint.add(blob(0.45, 0.12, 0.8, 0.5), trim, [side * 1.48, 1.92, -1.35]);
    paint.add(limb([side * 0.6, 1.05, 1.3], [side * 1.35, 0.9, 1.5], 0.11), DARK);
    paint.add(limb([side * 0.6, 1.05, -1.2], [side * 1.4, 1.0, -1.35], 0.13), DARK);
    paint.add(limb([side * 0.7, 1.5, 1.0], [side * 1.2, 1.0, 1.5], 0.13, 0.13), GOLD); // spring
    paint.add(blob(0.05, 0.14, 0.8, 0.4), WHITE, [side * 0.8, 1.02, 0.1]);
    paint.add(limb([side * 0.4, 1.3, -1.7], [side * 0.55, 1.4, -2.3], 0.14, 0.18), CHROME);
    glow.add(blob(0.24, 0.24, 0.12, 1, 12, 8), 0xfff6c0, [side * 0.5, 1.2, 2.12]);
    glow.add(blob(0.16, 0.16, 0.08, 1, 10, 6), 0xffe08a, [side * 0.3, 2.62, -1.0]);
    glow.add(blob(0.16, 0.12, 0.06, 0.5, 10, 6), 0xff2d55, [side * 0.6, 1.15, -1.98]);
  }
  paint.add(limb([-0.72, 2.5, -1.05], [0.72, 2.5, -1.05], 0.08), WHITE);
  paint.add(limb([-0.75, 0.75, 2.3], [0.75, 0.75, 2.3], 0.13), CHROME);
}

function unicornBody(T, paint, glow, body, trim) {
  const MANE = [0xff7ab8, 0xffb45a, 0xffe66b, 0x7be0a0, 0x6fc4ff, 0xb48aff];
  paint.add(blob(0.95, 0.62, 1.75, 0.8, 20, 12), body, [0, 1.0, -0.2]);
  paint.add(limb([0, 1.15, 1.15], [0, 2.0, 1.75], 0.52, 0.36, 14), body); // neck
  paint.add(blob(0.42, 0.4, 0.62, 0.9, 14, 10), body, [0, 2.2, 1.98], [0.3, 0, 0]);
  paint.add(blob(0.3, 0.26, 0.28, 1, 12, 8), 0xffc4dc, [0, 2.02, 2.48]);
  for (let i = 0; i < 5; i += 1) paint.add(limb([0, 2.55 + i * 0.17, 2.05 + i * 0.07], [0, 2.72 + i * 0.17, 2.12 + i * 0.07], 0.13 - i * 0.024, 0.11 - i * 0.024, 10), i % 2 ? 0xfff0a8 : GOLD); // horn
  MANE.forEach((c, i) => {
    paint.add(blob(0.2, 0.26, 0.3, 1, 10, 7), c, [0, 2.6 - i * 0.24, 1.55 - i * 0.1]);
    paint.add(blob(0.2, 0.3, 0.24, 1, 10, 7), c, [Math.sin(i * 1.3) * 0.2, 1.25 + Math.sin(i * 0.8) * 0.25, -1.85 - i * 0.14]); // tail
  });
  for (const side of [-1, 1]) {
    paint.add(limb([side * 0.24, 2.5, 1.75], [side * 0.3, 2.85, 1.72], 0.13, 0.02, 8), body);
    paint.add(blob(0.07, 0.1, 0.07, 1, 8, 6), INK_EYE, [side * 0.38, 2.28, 2.2]);
    paint.add(blob(0.13, 0.07, 0.1, 1, 8, 5), 0xff9ac4, [side * 0.36, 2.08, 2.25]);
    // folded wings with three feathers
    for (let f = 0; f < 3; f += 1) paint.add(blob(0.07, 0.2, 0.62 - f * 0.1, 0.9, 8, 6), [WHITE, 0xffd6ec, 0xcfe6ff][f], [side * (1.0 + f * 0.05), 1.45 - f * 0.24, -0.55 - f * 0.15], [0.35, side * 0.25, 0]);
    paint.add(limb([side * 0.6, 0.8, 1.0], [side * 1.05, 0.55, 1.35], 0.13), trim);
    paint.add(limb([side * 0.6, 0.8, -1.1], [side * 1.05, 0.6, -1.25], 0.14), trim);
    paint.add(limb([side * 0.4, 0.75, -1.6], [side * 0.45, 0.8, -2.2], 0.14, 0.19), GOLD);
    glow.add(blob(0.14, 0.14, 0.08, 1, 10, 6), 0xfff6c0, [side * 0.62, 1.0, 1.42]);
    glow.add(blob(0.16, 0.1, 0.06, 0.5, 10, 6), 0xff2d55, [side * 0.62, 1.1, -1.8]);
  }
  paint.add(blob(0.62, 0.14, 0.62, 0.5), trim, [0, 1.6, -0.35]); // saddle
  paint.add(blob(0.6, 0.32, 0.14, 0.45), darken(trim, 0.12), [0, 1.8, -0.95], [-0.2, 0, 0]);
}

function rocketBody(T, paint, glow, body, trim) {
  const points = [[0.02, 2.75], [0.34, 2.3], [0.66, 1.5], [0.84, 0.4], [0.84, -0.8], [0.66, -1.7], [0.5, -1.95], [0.02, -1.95]].map(([x, y]) => new T.Vector2(x, y)).reverse();
  const hull = new T.LatheGeometry(points, 24);
  hull.rotateX(Math.PI / 2);
  paint.add(fromGeometry(hull), WHITE, [0, 1.0, 0], [0, 0, 0], [1.1, 0.82, 1]);
  paint.add(blob(0.47, 0.36, 0.72, 1, 16, 10), body, [0, 1.0, 2.12]); // nose
  paint.add(ring(0.93, 0.07, 28, 6), body, [0, 1.0, 0.75], [Math.PI / 2, 0, 0], [0.96, 1, 0.76]);
  paint.add(ring(0.9, 0.09, 28, 6), trim, [0, 1.0, -1.1], [Math.PI / 2, 0, 0], [0.98, 1, 0.78]);
  paint.add(blob(0.58, 0.16, 0.7, 0.6), DARK, [0, 1.62, -0.25]); // cockpit
  paint.add(blob(0.56, 0.34, 0.14, 0.45), darken(trim, 0.15), [0, 1.86, -0.95], [-0.2, 0, 0]);
  paint.add(blob(0.42, 0.24, 0.06, 0.7), 0xbfeaff, [0, 1.86, 0.62], [-0.6, 0, 0]);
  paint.add(sideExtrude(T, [[-2.35, 1.6], [-1.2, 1.6], [-1.9, 2.75], [-2.4, 2.75]], 0.22, 0.06), body); // tail fin
  for (const side of [-1, 1]) {
    paint.add(blob(0.62, 0.08, 0.62, 0.5), body, [side * 1.18, 0.95, -1.35], [0, side * 0.35, 0]);
    paint.add(blob(0.1, 0.4, 0.6, 0.45), trim, [side * 1.72, 1.12, -1.6]);
    paint.add(limb([side * 0.5, 0.7, 1.35], [side * 1.1, 0.5, 1.4], 0.1), CHROME);
    paint.add(limb([side * 0.5, 0.7, -1.2], [side * 1.2, 0.55, -1.2], 0.12), CHROME);
    paint.add(limb([side * 0.42, 1.0, -1.75], [side * 0.46, 1.0, -2.35], 0.26, 0.34, 14), CHROME);
    paint.add(blob(0.27, 0.27, 0.05, 1, 12, 6), DARK, [side * 0.46, 1.0, -2.35]);
    for (const z of [0.2, -0.45]) paint.add(blob(0.05, 0.17, 0.17, 1, 10, 6), z > 0 ? 0x7ad7ff : 0xffd92e, [side * 0.91, 1.12, z]); // portholes
    glow.add(blob(0.15, 0.13, 0.1, 1, 10, 6), 0xfff6c0, [side * 0.42, 0.86, 2.36]);
  }
}

// seat: where the driver's paws rest. wheels: [x, y, z, radius, width, steers]. flames: the exhaust mouths.
export const VEHICLE_SHAPES = {
  kart: {
    build: kartBody, seat: [0, 1.0, -0.18], flames: [[-0.72, 0.82, -2.36], [0.72, 0.82, -2.36]], lean: -0.06, rear: 1.25,
    wheels: [[-1.4, 0.56, 1.45, 0.56, 0.5, true], [1.4, 0.56, 1.45, 0.56, 0.5, true], [-1.56, 0.7, -1.3, 0.7, 0.68, false], [1.56, 0.7, -1.3, 0.7, 0.68, false]],
  },
  bike: {
    build: bikeBody, seat: [0, 1.5, -0.5], flames: [[-0.51, 0.96, -2.02], [0.51, 0.96, -2.02]], lean: 0.34, rear: 0.3,
    wheels: [[0, 0.72, 1.65, 0.72, 0.44, true], [0, 0.72, -1.55, 0.72, 0.54, false]],
  },
  float: {
    build: floatBody, seat: [0, 1.32, -0.15], flames: [[-0.8, 0.65, -2.48], [0.8, 0.65, -2.48]], lean: -0.04, rear: 1.45,
    wheels: [[-1.55, 0.45, 1.35, 0.45, 0.4, true], [1.55, 0.45, 1.35, 0.45, 0.4, true], [-1.55, 0.45, -1.35, 0.45, 0.4, false], [1.55, 0.45, -1.35, 0.45, 0.4, false]],
  },
  buggy: {
    build: buggyBody, seat: [0, 1.2, -0.2], flames: [[-0.55, 1.4, -2.34], [0.55, 1.4, -2.34]], lean: -0.09, rear: 1.4,
    wheels: [[-1.45, 0.78, 1.5, 0.78, 0.66, true], [1.45, 0.78, 1.5, 0.78, 0.66, true], [-1.55, 0.9, -1.35, 0.9, 0.84, false], [1.55, 0.9, -1.35, 0.9, 0.84, false]],
  },
  unicorn: {
    build: unicornBody, seat: [0, 1.7, -0.35], flames: [[-0.45, 0.8, -2.24], [0.45, 0.8, -2.24]], lean: 0.12, rear: 1.1,
    wheels: [[-1.15, 0.55, 1.35, 0.55, 0.36, true], [1.15, 0.55, 1.35, 0.55, 0.36, true], [-1.15, 0.6, -1.25, 0.6, 0.42, false], [1.15, 0.6, -1.25, 0.6, 0.42, false]],
  },
  rocket: {
    build: rocketBody, seat: [0, 1.66, -0.3], flames: [[-0.46, 1.0, -2.42], [0.46, 1.0, -2.42]], lean: -0.05, rear: 1.2,
    wheels: [[-1.2, 0.5, 1.4, 0.5, 0.42, true], [1.2, 0.5, 1.4, 0.5, 0.42, true], [-1.35, 0.55, -1.2, 0.55, 0.5, false], [1.35, 0.55, -1.2, 0.55, 0.5, false]],
  },
};

// Geometries and materials are built once per look and shared by every vehicle that wears it.
export function createGarage(T, envMap = null) {
  const materials = {
    paint: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.08, envMap, envMapIntensity: 0.75 }),
    glow: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    wheel: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 }),
  };
  const cache = new Map();
  const parts = (shape, body, trim) => {
    const key = `${shape}:${body}:${trim}`;
    if (!cache.has(key)) {
      const spec = VEHICLE_SHAPES[shape] ?? VEHICLE_SHAPES.kart;
      const paint = createKit(T);
      const glow = createKit(T);
      spec.build(T, paint, glow, body, trim);
      cache.set(key, {
        spec,
        paint: paint.geometry(),
        glow: glow.geometry(),
        wheels: spec.wheels.map(([, , , r, w]) => wheelGeometry(T, r, w, trim)),
      });
    }
    return cache.get(key);
  };
  return {
    materials,
    // A vehicle: `root` is placed by the caller, `chassis` leans, front pivots steer, wheel meshes spin.
    build(shape, body, trim) {
      const { spec, paint, glow, wheels } = parts(shape, body, trim);
      const root = new T.Group();
      const chassis = new T.Group();
      const shell = new T.Mesh(paint, materials.paint);
      shell.castShadow = true;
      shell.receiveShadow = true;
      chassis.add(shell, new T.Mesh(glow, materials.glow));
      root.add(chassis);
      const rolling = spec.wheels.map(([x, y, z, r, , steers], i) => {
        const pivot = new T.Group();
        pivot.position.set(x, y, z);
        const mesh = new T.Mesh(wheels[i], materials.wheel);
        mesh.castShadow = true;
        pivot.add(mesh);
        (x === 0 ? chassis : root).add(pivot); // a bike's wheels lean with it
        return { pivot, mesh, radius: r, steers };
      });
      return { root, chassis, wheels: rolling, seat: spec.seat, flames: spec.flames, lean: spec.lean, rear: spec.rear };
    },
  };
}
