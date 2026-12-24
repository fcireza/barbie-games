// Barbie, Milo, Lula, Michi and Chapó in 3D, sculpted from their photos: soft shapes (signed distance fields) covered with strands of fur.
// createDog(THREE, options) -> { group, update(seconds) }. Units: a head is about 2 wide; y is up and the dog looks at +z.
export const POSES = ['sit', 'lie', 'stand', 'sleep'];

// What makes each dog. Colours are linear. trim: how much of the coat is left (head, body); slim: how wide the trunk is; muzzle: how much longer than Barbie's;
// tall: how much longer the legs; ear: [length of the leather, of the hair, waves]; tail: its line and the length of its hair.
export const DOGS = {
  barbie: {
    coat: [0.93, 0.885, 0.82], warm: [0.93, 0.885, 0.82], paw: [0.66, 0.53, 0.4], ear: [0.93, 0.885, 0.82], tip: [0.9, 0.82, 0.72],
    lips: [0.4, 0.2, 0.105], lipsMix: 0.7, eyeShade: 0, trim: [0.68, 0.68], muzzle: 0, tall: 0, head: 0.88, nose: 1, patch: 0.75, paws: 0.14,
    ears: [0.8, 0.26, 0.12], flare: 0.75, earInner: [0.8, 0.38, 0.34], tail: [[0, -0.06, 0.1], [0, 0.2, -0.12], [0.02, 0.46, -0.1]], tailHair: 0.32, tailScale: 2 / 3, collar: true, tie: false, bow: 0xe01f68,
  },
  milo: { // blond: a clipped pale face, golden ears and a long shaggy coat; big, with a plume of a tail
    coat: [0.72, 0.52, 0.29], warm: [0.56, 0.33, 0.14], paw: [0.62, 0.51, 0.36], ear: [0.5, 0.285, 0.12], tip: [0.74, 0.55, 0.32],
    face: [0.83, 0.69, 0.48], lips: [0.55, 0.38, 0.2], lipsMix: 0.35, eyeShade: 0.62, skull: [0.79, 0.63, 0.8], shaggy: true, trim: [0.72, 1.45], muzzle: 0.24, tall: 0.34, head: 0.84, nose: 1.14, patch: 0.08, paws: 0.24,
    ears: [1.65, 0.52, 0.5], tail: [[0, -0.06, 0.1], [0, 0.34, -0.3], [0.03, 0.72, -0.42], [0.05, 1.0, -0.24]], tailHair: 0.24, tailScale: 1, collar: false, tie: true, bow: 0x1f7fe0,
  },
  coco: { // the rabbit of Paw Valley, a guest: tall ears, a short face, a pink nose and a cotton tail
    coat: [0.62, 0.42, 0.25], warm: [0.5, 0.31, 0.17], paw: [0.86, 0.74, 0.58], ear: [0.56, 0.36, 0.2], tip: [0.78, 0.6, 0.42],
    lips: [0.9, 0.82, 0.7], lipsMix: 1, beard: [0.9, 0.82, 0.7], iris: 1.6, eyeShade: 0, skull: [0.76, 0.7, 0.72], trim: [0.62, 0.62], slim: 0.95,
    muzzle: -0.2, tall: 0, head: 0.92, nose: 0.62, noseColor: [0.75, 0.24, 0.3], patch: 0, paws: 0.14, upright: true,
    ears: [1, 0.13, 0.05], tail: [[0, -0.02, 0.1], [0, 0.14, -0.1], [0, 0.2, -0.16]], tailHair: 0.34, tailColor: [0.95, 0.92, 0.88], tailScale: 0.9, collar: false, tie: false, bow: 0x17a673,
  },
  lula: { // black and slim: small ears that fold over, a grey beard, brown around the mouth and a thin tail that curls over with a tuft
    coat: [0.034, 0.03, 0.036], warm: [0.05, 0.042, 0.046], paw: [0.05, 0.04, 0.042], ear: [0.026, 0.023, 0.028], tip: [0.075, 0.062, 0.066],
    lips: [0.155, 0.085, 0.06], lipsMix: 0.95, beard: [0.33, 0.3, 0.29], brow: [0.1, 0.075, 0.066], iris: 3.4, eyeOut: 0.05, gloss: 0.055, eyeShade: 0, skull: [0.71, 0.6, 0.74], cheek: 0.36, trim: [0.6, 0.5], slim: 0.84,
    muzzle: 0.22, tall: 0.36, head: 0.82, nose: 1, patch: 0.05, paws: 0.13, fold: true,
    ears: [1, 0.2, 0.12], tail: [[0, -0.06, 0.1], [0, 0.42, -0.24], [0, 0.88, -0.24], [0, 1.16, 0.04], [0, 1.1, 0.34]], tailHair: 0.13, tuft: 0.36, thin: 0.75, tailScale: 0.92, collar: false, tie: false, bow: 0x8a35c4,
  },
};

// Michi, a long-haired brown tabby cat: stripes almost black, olive eyes with an upright pupil, a pale muzzle and a bushy tail with a dark tip.
// Chapó, a German Shepherd: a rusty coat, a black mask that takes in the eyes, a black back, a white spot on the chest and a dark tail tip.
// ruff: how much longer the hair of the cheeks and the chest is; point: [width, height] of an ear that stands; earInner: the bare skin in it; stripe: the colour of the stripes; saddle: of the back, mask and ears.
Object.assign(DOGS, {
  michi: {
    coat: [0.43, 0.29, 0.16], warm: [0.43, 0.29, 0.16], paw: [0.52, 0.38, 0.23], ear: [0.3, 0.19, 0.1], tip: [0.52, 0.37, 0.22],
    lips: [0.86, 0.76, 0.6], lipsMix: 0.95, beard: [0.86, 0.76, 0.6], eyeShade: 0, eyeColor: [0.42, 0.36, 0.07], skull: [0.78, 0.64, 0.7], cheek: 0.4, trim: [0.6, 1.45], ruff: 0.75, slim: 0.86,
    muzzle: -0.24, tall: 0.1, head: 0.84, nose: 0.58, noseColor: [0.42, 0.13, 0.09], patch: 0, paws: 0.12, point: [0.33, 0.72], earInner: [0.66, 0.4, 0.31], stripe: [0.045, 0.028, 0.017], whiskers: true,
    ears: [1, 0.15, 0.08], tail: [[0, -0.06, 0.1], [0.02, 0.36, -0.3], [0.05, 0.8, -0.4], [0.05, 1.2, -0.2], [0, 1.45, 0.05]], tailHair: 0.4, tailTip: [0.04, 0.027, 0.018], thin: 0.9, tailScale: 1, collar: false, tie: true, bow: 0xf0a400,
  },
  chapo: {
    coat: [0.46, 0.2, 0.065], warm: [0.46, 0.2, 0.065], paw: [0.56, 0.33, 0.16], ear: [0.03, 0.023, 0.02], tip: [0.05, 0.036, 0.03],
    lips: [0.03, 0.022, 0.02], lipsMix: 1, iris: 5, eyeShade: 0, skull: [0.76, 0.64, 0.78], cheek: 0.42, trim: [0.52, 0.95], slim: 0.95,
    muzzle: 0.3, tall: 0.38, head: 0.84, nose: 1.12, patch: 0, paws: 0.13, point: [0.4, 0.94], earInner: [0.1, 0.06, 0.048], saddle: [0.028, 0.022, 0.021], spot: [0.86, 0.74, 0.58],
    ears: [1, 0.09, 0.04], tail: [[0, -0.06, 0.1], [0, 0.34, -0.3], [0.03, 0.72, -0.42], [0.05, 1.0, -0.3]], tailHair: 0.24, tailTip: [0.03, 0.022, 0.02], tailScale: 1, collar: false, tie: true, bow: 0x17a673,
  },
});

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function random(seed) { // mulberry32: the same dog every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const wave3 = (p, f, o) => Math.sin(p[0] * f + o) * Math.cos(p[1] * f * 1.13 + o * 1.7) + Math.sin(p[2] * f * 0.91 + o * 2.3) * Math.cos(p[0] * f * 0.7 - o);

// ---- Shapes. A part is an ellipsoid (c, r, turn about x) or a limb from a to b (ra, rb). ----
const E = (c, r, fur, turn = 0) => ({ c, r, turn, fur });
const L = (a, b, ra, rb, fur) => ({ a, b, ra, rb, fur });
function partDistance(p, s) {
  if (s.a) {
    const ab = V.sub(s.b, s.a);
    const t = clamp(V.dot(V.sub(p, s.a), ab) / V.dot(ab, ab));
    return V.len(V.sub(p, V.mix(s.a, s.b, t))) - (s.ra + (s.rb - s.ra) * t);
  }
  let q = V.sub(p, s.c);
  if (s.turn) { const c = Math.cos(s.turn), n = Math.sin(s.turn); q = [q[0], q[1] * c + q[2] * n, -q[1] * n + q[2] * c]; }
  const k0 = Math.hypot(q[0] / s.r[0], q[1] / s.r[1], q[2] / s.r[2]);
  const k1 = Math.hypot(q[0] / s.r[0] ** 2, q[1] / s.r[1] ** 2, q[2] / s.r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...s.r) : (k0 * (k0 - 1)) / k1;
}
function field(parts, k) {
  const d = (p) => {
    let m = 1e9;
    for (const s of parts) { const e = partDistance(p, s); const h = clamp(0.5 + (0.5 * (m - e)) / k); m = m + (e - m) * h - k * h * (1 - h); }
    return m;
  };
  const n = (p) => { const e = 0.01; const o = d(p); return V.norm([d([p[0] + e, p[1], p[2]]) - o, d([p[0], p[1] + e, p[2]]) - o, d([p[0], p[1], p[2] + e]) - o]); };
  return { d, n };
}

// ---- Coat colours (linear light) ----
const PINK = [0.86, 0.36, 0.56];
const TEAL = [0.25, 0.68, 0.66];
const MAGENTA = [0.72, 0.045, 0.26];

const LIGHT = V.norm([-0.55, 0.85, 0.75]);

// ---- Strands: clumps of hair that share a line and close at the tip ----
function growFur(parts, shape, { seed, count, fine = 1, trim = 1, flow, tint, reject, shadow = shape, perClump = 9 }) {
  let rnd = random(seed);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  const area = parts.map((s) => (s.a ? 6.3 * (s.ra + s.rb) * 0.5 * (V.len(V.sub(s.b, s.a)) + s.ra + s.rb) : 12.6 * ((s.r[0] * s.r[1] + s.r[1] * s.r[2] + s.r[0] * s.r[2]) / 3)) * (s.fur.dense ?? 1));
  const total = area.reduce((a, b) => a + b, 0);
  const SEG = 8;
  const pos = [], tan = [], nor = [], col = [], info = [], index = [];
  let made = 0;
  for (let tries = 0; made < count && tries < count * 3; tries += 1) {
    rnd = random(seed * 7919 + tries * 104729);
    let pick = rnd() * total, i = 0;
    while (pick > area[i] && i < parts.length - 1) { pick -= area[i]; i += 1; }
    const s = parts[i];
    const dir = V.norm([gauss(), gauss(), gauss()]);
    let p;
    if (s.a) { const t = rnd() * 1.3 - 0.15; const tc = clamp(t); p = V.add(V.mix(s.a, s.b, tc), V.mul(dir, s.ra + (s.rb - s.ra) * tc)); }
    else {
      p = [dir[0] * s.r[0], dir[1] * s.r[1], dir[2] * s.r[2]];
      if (s.turn) { const c = Math.cos(s.turn), n = Math.sin(s.turn); p = [p[0], p[1] * c - p[2] * n, p[1] * n + p[2] * c]; }
      p = V.add(p, s.c);
    }
    if (shape.d(p) < -0.07) continue; // inside another part
    for (let k = 0; k < 3; k += 1) p = V.sub(p, V.mul(shape.n(p), shape.d(p)));
    const n = shape.n(p);
    const f = flow(p, n, s, rnd);
    if (!f || f.len <= 0) continue;
    const side = V.norm(V.cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const up = V.cross(n, side);
    // the line of the clump
    const len = f.len * (f.whole ? 1 : trim) * (0.78 + rnd() * 0.4);
    let at = p;
    const swirl = 0.28 * (f.messy ?? 1);
    let d = V.norm(V.add(f.dir, V.mul([wave3(p, 3.1, seed), wave3(p, 2.7, seed + 3), wave3(p, 3.4, seed + 7)], swirl)));
    d = V.norm(V.add(d, V.mul([gauss(), gauss(), gauss()], 0.2 * (f.messy ?? 1))));
    const phase = rnd() * 6.3, bend = V.norm(V.cross(d, n));
    const line = [at], dirs = [d];
    for (let j = 1; j < SEG; j += 1) {
      const t = j / (SEG - 1);
      d = V.norm(V.add(V.add(d, [0, -(f.fall ?? 0.2) * 0.45, 0]), V.mul(bend, Math.cos(phase + t * (f.freq ?? 7)) * (f.wave ?? 0.15))));
      at = V.add(at, V.mul(d, len / (SEG - 1)));
      const gap = 0.015 + 0.05 * Math.min(1, t * 2) * (f.loft ?? 1);
      const inside = shape.d(at);
      if (inside < gap) at = V.add(at, V.mul(shape.n(at), gap - inside));
      line.push(at); dirs.push(d);
    }
    if (reject?.(line)) continue;
    // light that reaches this clump: open sky around it and the way to the lamp
    let ao = 1;
    for (let j = 1; j <= 4; j += 1) { const h = j * 0.16; ao -= Math.max(0, h - shadow.d(V.add(p, V.mul(n, h)))) * (0.85 / j); }
    let lit = 1;
    for (let h = 0.18; h < 2.2; h += 0.2) lit = Math.min(lit, 0.5 + (4 * shadow.d(V.add(V.add(p, V.mul(n, 0.12)), V.mul(LIGHT, h)))) / h);
    lit = smooth(0, 1, lit);
    const base = tint(p, s, rnd);
    const lock = 0.84 + rnd() * 0.2;
    const spread = f.spread ?? 0.075;
    const kids = f.kids ?? perClump;
    for (let c = 0; c < kids && made < count; c += 1) {
      const ox = gauss() * spread, oy = gauss() * spread;
      const root = V.add(p, V.add(V.mul(side, ox), V.mul(up, oy)));
      const drop = shape.d(root);
      const off = V.sub(V.sub(root, V.mul(n, drop)), p);
      const reach = 0.75 + rnd() * 0.4;
      const tone = lock * (0.95 + rnd() * 0.1);
      const w = (f.width ?? 0.0125) * fine * (0.75 + rnd() * 0.5);
      const stray = V.mul([gauss(), gauss(), gauss()], 0.045 * (f.messy ?? 1));
      const first = pos.length / 3;
      for (let j = 0; j < SEG; j += 1) {
        const t = j / (SEG - 1);
        const q = V.add(V.add(V.mix(line[0], line[j], reach), V.mul(off, 1 - 0.72 * t ** 1.2)), V.mul(stray, t * t));
        const tc = f.tip ? V.mix(base, f.tip, smooth(0.35, 1, t) * f.tipMix) : base;
        for (const e of [-1, 1]) {
          pos.push(q[0], q[1], q[2]); tan.push(dirs[j][0], dirs[j][1], dirs[j][2]); nor.push(n[0], n[1], n[2]);
          col.push(tc[0] * tone, tc[1] * tone, tc[2] * tone);
          info.push(e * w * (1 - t ** 2.2), f.even ? 0.55 + 0.45 * t : t, clamp(ao, 0.12, 1), lit);
        }
        if (j) { const v = first + j * 2; index.push(v - 2, v - 1, v, v - 1, v + 1, v); }
      }
      made += 1;
    }
  }
  return { pos, tan, nor, col, info, index };
}

const FUR_VERTEX = `
attribute vec3 tangentDir; attribute vec3 tint; attribute vec4 info;
varying vec3 vTan; varying vec3 vNor; varying vec3 vTint; varying vec3 vInfo; varying vec3 vView;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vTan = normalize(mat3(modelMatrix) * tangentDir);
  vNor = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - w.xyz);
  vec3 side = cross(vTan, vView);
  w.xyz += side / max(length(side), 0.12) * info.x;
  vTint = tint; vInfo = info.yzw;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FUR_FRAGMENT = `
uniform vec3 lamp;
uniform float shine;
uniform float soft;
varying vec3 vTan; varying vec3 vNor; varying vec3 vTint; varying vec3 vInfo; varying vec3 vView;
void main() {
  vec3 T = normalize(vTan), N = normalize(vNor), Vw = normalize(vView);
  float t = vInfo.x, ao = vInfo.y, lit = mix(vInfo.z, 1.0, soft);
  float deep = mix(0.34, 1.0, smoothstep(0.0, 0.7, t));            // the roots sit in shade
  float wrap = clamp(dot(N, lamp) * 0.62 + 0.38, 0.0, 1.0);
  float tl = dot(T, lamp);
  float strand = sqrt(max(0.0, 1.0 - tl * tl));
  float key = wrap * mix(0.55, 1.0, strand) * mix(0.22, 1.0, lit);
  vec3 sky = mix(vec3(0.24, 0.20, 0.21), vec3(0.46, 0.50, 0.60), N.y * 0.5 + 0.5);
  vec3 c = vTint * deep * (key * vec3(1.02, 0.95, 0.85) + sky * ao);
  vec3 H = normalize(lamp + Vw);
  float th = dot(T, H);
  float gloss = pow(max(0.0, 1.0 - th * th), 55.0) * lit * smoothstep(0.2, 0.8, t);
  c += vec3(1.0, 0.96, 0.9) * gloss * shine * wrap;
  float rim = pow(1.0 - clamp(dot(N, Vw), 0.0, 1.0), 3.0);
  c += vTint * rim * 0.16 * ao * t;                                 // light through the edge of the coat
  c = c / (1.0 + max(c - 0.75, 0.0) * 0.6);                         // soft shoulder: white fur keeps its detail
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function createDog(THREE, { dog = 'barbie', pose = 'sit', sweater = false, collar = DOGS[dog].collar, bow = true, bowColor = DOGS[dog].bow, density = 1, eyes = 'open', mouth = 'smile', look = null, step = 0, around = false, paw: giving = false } = {}) {
  const D = DOGS[dog];
  const mz = D.muzzle;
  const group = new THREE.Group();
  const fine = density ** -0.6; // more strands, thinner strands
  const furMaterial = new THREE.ShaderMaterial({ vertexShader: FUR_VERTEX, fragmentShader: FUR_FRAGMENT, side: THREE.DoubleSide, uniforms: { soft: { value: around ? 0.65 : 0 }, shine: { value: D.gloss ?? 0.09 }, lamp: { value: new THREE.Vector3(...LIGHT) } } });
  const addFur = (to, f) => {
    const g = new THREE.BufferGeometry();
    const set = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    set('position', f.pos, 3); set('tangentDir', f.tan, 3); set('normal', f.nor, 3); set('tint', f.col, 3); set('info', f.info, 4);
    g.setIndex(f.index);
    const m = new THREE.Mesh(g, furMaterial);
    m.frustumCulled = false;
    to.add(m);
  };
  // The skin under the coat: every part, pressed onto the common surface.
  const addSkin = (to, parts, shape, tint, bright = () => 0.5, shrink = 0.035) => {
    for (const s of parts) {
      const g = new THREE.IcosahedronGeometry(1, 12);
      const a = g.attributes.position; const colors = [];
      for (let i = 0; i < a.count; i += 1) {
        const u = [a.getX(i), a.getY(i), a.getZ(i)];
        let p;
        if (s.a) { const axis = V.norm(V.sub(s.b, s.a)); const h = V.dot(u, axis); const t = clamp(h * 0.75 + 0.5); p = V.add(V.mix(s.a, s.b, t), V.mul(u, s.ra + (s.rb - s.ra) * t)); }
        else { p = [u[0] * s.r[0], u[1] * s.r[1], u[2] * s.r[2]]; if (s.turn) { const c = Math.cos(s.turn), n = Math.sin(s.turn); p = [p[0], p[1] * c - p[2] * n, p[1] * n + p[2] * c]; } p = V.add(p, s.c); }
        const d = shape.d(p);
        if (d > -0.1) p = V.sub(p, V.mul(shape.n(p), d + shrink));
        a.setXYZ(i, ...p);
        colors.push(...V.mul(tint(p, s, () => 0.5), bright(p, s)));
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      to.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
    }
  };
  const solid = (color, roughness = 0.5, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
  const ball = (to, c, r, material) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), material); m.position.set(...c); m.scale.set(...(Array.isArray(r) ? r : [r, r, r])); to.add(m); return m; };

  // ---- Head, around its own centre ----
  // around: seen from every side, so the tail of the sit pose starts at the middle of the back and not at the hip that a front view shows
  // eyes 'open' | 'closed' | 'wink', mouth 'smile' | 'open' | 'sad', look: the turn of the head, step: -1..1, the stride of the stand pose,
  // paw: sitting, one front leg is held up to shake hands
  const asleep = pose === 'sleep';
  const closed = asleep || eyes === 'closed';
  const shut = (x) => closed || (eyes === 'wink' && x > 0); // she winks her left eye
  const head = new THREE.Group();
  const EYE = [0.37, 0.05, 0.735 + (D.eyeOut ?? 0)];
  const NOSE = [0, -0.17 - mz * 0.25, 1.2 + mz];
  const headParts = [
    E([0, 0.1, 0], D.skull ?? [0.86, 0.68, 0.78], { kind: 'skull' }),
    ...[-1, 1].map((x) => E([0.4 * x * ((D.cheek ?? 0.45) / 0.45), -0.2, 0.3], Array(3).fill(D.cheek ?? 0.45), { kind: 'cheek' })),
    E([0, -0.2 - mz * 0.1, 0.78 + mz * 0.5], [0.33, 0.25, 0.42 + mz * 0.5], { kind: 'muzzle', dense: 2.2 }),
    E([-0.15, -0.27 - mz * 0.2, 0.93 + mz], [0.2, 0.17, 0.2], { kind: 'muzzle', dense: 2.2 }), E([0.15, -0.27 - mz * 0.2, 0.93 + mz], [0.2, 0.17, 0.2], { kind: 'muzzle', dense: 2.2 }),
    E([0, -0.46 - mz * 0.15, 0.72 + mz * 0.6], [0.26, 0.17, 0.3 + mz * 0.4], { kind: 'chin', dense: 2 }),
  ];
  const headShape = field(headParts, 0.16);
  // Michi's lines run along the hair: five on the forehead that go on over the head, and two from each cheek to the back
  const line = (at, half) => smooth(half, half * 0.35, Math.abs(at));
  const tabbyHead = (p, side) => {
    const top = smooth(0.24, 0.34, p[1]) * Math.max(...[0, 0.15, 0.31, 0.5].map((k) => line(side - k * (1 + 0.25 * smooth(0.3, 0.7, p[1])), 0.06)));
    const cheeks = smooth(0.46, 0.58, side) * Math.max(line(p[1] - 0.06 - 0.18 * (0.6 - p[2]), 0.05), line(p[1] + 0.2 - 0.1 * (0.6 - p[2]), 0.05));
    const corner = line(p[1] - EYE[1] - 0.02 - 0.3 * (side - 0.5), 0.035) * smooth(0.48, 0.52, side) * smooth(0.8, 0.7, side);
    return Math.max(top, cheeks, corner);
  };
  const headTint = (p) => {
    const side = Math.abs(p[0]);
    if (D.saddle) {
      const mask = smooth(0.3, 0.52, p[2]) * smooth(0.33, 0.2, p[1]) * smooth(0.68, 0.54, side);
      const up = 0.8 * smooth(0.15, 0.05, side) * smooth(0.1, 0.25, p[1]) * smooth(-0.2, 0.2, p[2]);
      return V.mix(D.coat, D.saddle, Math.max(mask, up, 0.7 * smooth(-0.1, -0.5, p[2])));
    }
    const lips = smooth(0.27, 0.05, Math.hypot((side - 0.2) * 0.9, (p[1] + 0.33) * 1.5, (p[2] - 1.0 - mz) * 0.7)) * smooth(-0.5, -0.4, p[1]);
    const tears = 0.4 * smooth(0.17, 0.04, Math.hypot(side - 0.27, p[1] + 0.09, p[2] - 0.82));
    if (!D.face) {
      let c = V.mix(D.coat, D.lips, clamp(lips * D.lipsMix + tears * 0.6));
      if (D.brow) c = V.mix(c, D.brow, 0.8 * smooth(0.2, 0.06, Math.hypot(side - EYE[0], p[1] - EYE[1] - 0.17)) * smooth(0.4, 0.7, p[2]));
      if (D.eyeColor) c = V.mix(c, D.lips, 0.45 * smooth(0.24, 0.15, Math.hypot(side - EYE[0], p[1] - EYE[1])) * smooth(0.4, 0.6, p[2])); // pale around the eyes
      if (D.stripe) c = V.mix(c, D.stripe, 0.92 * tabbyHead(p, side));
      if (D.beard) c = V.mix(c, D.beard, smooth(-0.36, -0.52, p[1]) * smooth(0.45, 0.7, p[2]) * smooth(0.34, 0.16, side));
      return c;
    }
    // pale on the crown and the sides of the muzzle, golden between the eyes and towards the neck, dark around the eyes
    const gold = Math.max(0.75 * smooth(0.34, 0.05, Math.hypot(side, p[1] - 0.0)) * smooth(0.4, 0.8, p[2]), 0.8 * smooth(0.25, -0.5, p[2]), 0.5 * smooth(-0.35, -0.6, p[1]));
    const dark = D.eyeShade * smooth(0.24, 0.13, Math.hypot((side - EYE[0]) * 0.85, p[1] - EYE[1], (p[2] - EYE[2]) * 0.6));
    return V.mix(V.mix(V.mix(D.face, D.warm, gold), D.lips, lips * D.lipsMix), [0.06, 0.035, 0.022], dark);
  };
  const nearEye = (q, r) => !shut(q[0]) && Math.hypot(Math.abs(q[0]) - EYE[0], q[1] - EYE[1]) < r * (D.eyeOut ? 1.12 : 1) && q[2] > 0.3;
  addSkin(head, headParts, headShape, headTint);
  addFur(head, growFur(headParts, headShape, {
    seed: 11, fine, trim: D.trim[0], count: Math.round(52000 * density), tint: headTint,
    flow(p, n, s, rnd) {
      if (Math.hypot(p[0], p[1] - NOSE[1], p[2] - NOSE[2]) < 0.16) return null;
      if (nearEye(p, 0.14)) return null;
      // hair fans out from the bridge of the nose
      const out = V.sub(p, [0, -0.1, 1.05 + mz]);
      let t = V.sub(out, V.mul(n, V.dot(out, n)));
      t = V.norm(t);
      const top = smooth(0.35, 0.85, p[1]);
      const low = smooth(-0.3, -0.55, p[1]);
      const front = smooth(0.55, 0.95, p[2]);
      const clipped = D.face && p[2] > 0; // Milo's face has no beard
      const back = smooth(0.1, -0.4, p[2]);
      let len = 0.27 + 0.03 * top + 0.12 * low;
      len = len + (0.105 - len) * front * (1 - low);
      if (Math.hypot(Math.abs(p[0]) - EYE[0], p[1] - EYE[1], p[2] - EYE[2]) < 0.3) len = Math.min(len, 0.1);
      const cheek = D.ruff ? smooth(0.42, 0.66, Math.abs(p[0])) * smooth(0.2, -0.15, p[1]) : 0;
      len += (D.ruff ?? 0) * cheek;
      if (p[1] < -0.42 && p[2] > 0.45) len = clipped ? 0.2 : 0.36; // the goatee
      const dir = V.norm(V.add(V.add(V.mul(t, 1), V.mul(n, 0.42 + 0.3 * top + 0.35 * cheek)), [0, -0.3 * low - 0.25 * back - 0.35 * cheek, 0]));
      return { dir, len, fall: 0.14 + 0.35 * low + 0.3 * back - 0.08 * top, wave: 0.2 * (1 - front), messy: 0.8 + 0.4 * top, spread: front > 0.5 ? 0.045 : 0.07, width: front > 0.5 ? 0.0085 : 0.0115 };
    },
    reject: (line) => line.some((q) => nearEye(q, 0.136) || (mouth === 'open' && q[2] > 0.95 + mz && Math.hypot(q[0] / 0.13, (q[1] + 0.455 + mz * 0.2) / 0.1) < 1) || (q[2] > 1.0 + mz && Math.hypot(q[0] / 0.17, (q[1] - NOSE[1]) / 0.125) < 1) || (q[2] > 0.9 + mz && Math.abs(q[0]) < 0.24 && Math.abs(q[1] + mz * 0.2 - (-0.365 - 0.05 * Math.sin(Math.min(1, Math.abs(q[0]) / 0.2) * 3.14))) < 0.006)),
  }));

  // Eyes: almost black, wet, with dark rims
  for (const x of [-1, 1]) {
    const c = [EYE[0] * x, EYE[1], EYE[2]];
    if (shut(x)) {
      const up = closed ? 1 : -1.5; // a wink is a merry arch
      const lid = new THREE.CatmullRomCurve3([[-0.13, 0.02, 0.0], [-0.05, -0.035, 0.05], [0.05, -0.035, 0.05], [0.13, 0.02, 0.0]].map((q) => new THREE.Vector3(c[0] + q[0], c[1] + q[1] * up, c[2] + 0.11 + q[2])));
      head.add(new THREE.Mesh(new THREE.TubeGeometry(lid, 20, closed ? 0.017 : 0.022, 8), solid(D.saddle ? 0x8a5a40 : 0x17100e, 0.6)));
      continue;
    }
    const rim = ball(head, c, [0.134, 0.13, 0.105], solid(D.saddle ? 0x7a4a2c : 0x1a1210, 0.55));
    rim.rotation.y = x * 0.32;
    const eye = ball(head, [c[0] + x * 0.004, c[1], c[2] + 0.02], 0.116, solid(0xffffff, 0.05, { vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.18 }));
    const at = eye.geometry.attributes.position; const shades = [];
    for (let i = 0; i < at.count; i += 1) { // brown where the light leaves the iris, black in the middle and at the edge
      const q = Math.hypot(at.getX(i), at.getY(i));
      if (D.eyeColor) { shades.push(...V.mix(V.mul(D.eyeColor, 0.75 + 0.5 * smooth(0.4, -0.6, at.getY(i))), [0.006, 0.004, 0.004], Math.max(smooth(1.1, 0.8, Math.hypot(at.getX(i) / 0.3, at.getY(i) / 0.72)), smooth(0.8, 0.92, q)))); continue; }
      shades.push(...V.mix([0.006, 0.004, 0.004], V.mul([0.075, 0.028, 0.012], D.iris ?? 1), smooth(0.36, 0.5, q) * smooth(0.86, 0.66, q) * smooth(0.45, -0.6, at.getY(i))));
    }
    eye.geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
    ball(head, [c[0] - 0.036, c[1] + 0.046, c[2] + 0.128], [0.027, 0.03, 0.012], new THREE.MeshBasicMaterial({ color: 0xffffff }));
    ball(head, [c[0] + 0.04, c[1] - 0.04, c[2] + 0.126], [0.009, 0.009, 0.005], new THREE.MeshBasicMaterial({ color: 0x8c93a3 }));
  }

  // Nose: wide on top, two nostrils, the pinkish patch of the photos
  {
    const g = new THREE.SphereGeometry(1, 64, 48);
    const a = g.attributes.position; const colors = [];
    for (let i = 0; i < a.count; i += 1) {
      let [x, y, z] = [a.getX(i), a.getY(i), a.getZ(i)];
      const w = 1 - 0.34 * smooth(0.2, -1, y);
      const hole = Math.exp(-(((Math.abs(x) - 0.45) / 0.2) ** 2 + ((y + 0.12) / 0.2) ** 2)) * (z > 0 ? 1 : 0);
      const groove = Math.exp(-((x / 0.07) ** 2)) * smooth(0.25, -0.4, y) * (z > 0 ? 1 : 0);
      const patch = smooth(0.62, 0.12, Math.hypot(x * 0.8 + 0.08, y - 0.62)) * (z > -0.2 ? 1 : 0);
      const c = V.mul(V.mix(D.noseColor ?? [0.045, 0.027, 0.026], [0.3, 0.13, 0.115], patch * D.patch), 1 - 0.92 * hole);
      z -= hole * 0.3 + groove * 0.12;
      a.setXYZ(i, x * w * 0.168, y * 0.124, z * 0.125);
      colors.push(...c);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const nose = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.3 }));
    nose.position.set(...NOSE); nose.scale.setScalar(D.nose);
    head.add(nose);
  }
  if (D.whiskers) for (const x of [-1, 1]) for (const [y0, y1, z1] of [[-0.24, -0.1, 0.75], [-0.28, -0.24, 0.85], [-0.32, -0.38, 0.85], [-0.35, -0.52, 0.8]]) {
    const hair = new THREE.CatmullRomCurve3([[0.22 * x, y0, 1.08 + mz], [0.62 * x, (y0 + y1) / 2 + 0.05, 1.12 + mz], [1.12 * x, y1, z1]].map((q) => new THREE.Vector3(...q)));
    head.add(new THREE.Mesh(new THREE.TubeGeometry(hair, 20, 0.0065, 6), new THREE.MeshBasicMaterial({ color: 0xf4efe6 })));
  }
  // Mouth: the line under the nose and a small smile
  const turnDown = mouth === 'sad' ? (p) => [p[0] * 0.8, -0.365 - (p[1] + 0.365) * 0.8 - 0.02, p[2]] : (p) => p;
  for (const pts of [[[0, -0.27, 1.235], [0, -0.365, 1.245]], [[0, -0.36, 1.245], [0.075, -0.405, 1.245], [0.16, -0.395, 1.215], [0.235, -0.345, 1.14]], [[0, -0.36, 1.245], [-0.075, -0.405, 1.245], [-0.16, -0.395, 1.215], [-0.235, -0.345, 1.14]]]) {
    head.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3((pts[0][1] === -0.27 ? pts : pts.map(turnDown)).map((p) => new THREE.Vector3(p[0], p[1] - mz * 0.2, p[2] + mz))), 24, 0.013, 8), solid(0x1d0f0d, 0.6)));
  }

  if (mouth === 'open') {
    ball(head, [0, -0.45 - mz * 0.2, 1.12 + mz], [0.115, 0.085, 0.09], solid(0x3a0f14, 0.7));
    ball(head, [0, -0.485 - mz * 0.2, 1.17 + mz], [0.075, 0.07, 0.07], solid(0xe8778f, 0.45, { clearcoat: 0.4 }));
  }

  // Ears: straight silky hair, down to the jaw, that hangs clear of the cheeks and swings on its own
  const ears = [-1, 1].map((x) => {
    const ear = new THREE.Group();
    const [long, hair, curl] = D.ears;
    ear.position.set(0.76 * x, 0.42, 0.02);
    const parts = [E([0.13 * x, -0.08, 0], [0.18, 0.2, 0.23], { kind: 'ear' }), E([0.29 * x, -0.29 * long, 0.03], [0.11, 0.25 * long, 0.24], { kind: 'ear' })];
    if (D.upright) { // a rabbit: long leaves that stand, a little apart
      ear.position.set(0.3 * x, 0.62, -0.05);
      parts.splice(0, 2, L([0, 0, 0], [0.1 * x, 0.75, -0.04], 0.15, 0.21, { kind: 'ear' }), L([0.1 * x, 0.75, -0.04], [0.2 * x, 1.4, -0.12], 0.21, 0.08, { kind: 'ear' }));
    }
    if (D.fold) { // it stands up and the tip falls forward and out
      ear.position.set(0.5 * x, 0.52, 0.06);
      parts.splice(0, 2, E([0.02 * x, 0.08, -0.02], [0.17, 0.17, 0.1], { kind: 'ear' }), L([0.12 * x, 0.17, 0.03], [0.4 * x, -0.12, 0.2], 0.15, 0.05, { kind: 'ear' }));
    }
    if (D.point) { // it stands, wide at the base, and opens to the front
      const [w, h] = D.point;
      ear.position.set(0.47 * x, 0.5, -0.05); ear.rotation.y = 0.3 * x; ear.scale.z = 0.5;
      parts.splice(0, 2, L([0, 0, 0], [0.1 * x, h * 0.55, 0], w, w * 0.6, { kind: 'ear' }), L([0.1 * x, h * 0.55, 0], [0.17 * x, h, 0], w * 0.6, 0.03, { kind: 'ear' }));
    }
    const shape = field(parts, D.point ? 0.05 : 0.15);
    // The bare skin of the opening: the front of an ear that stands, the lower edge of one that the wind lifts
    const opening = (p) => smooth(0.02, 0.09, p[2]) * smooth(1.05, 0.75, Math.hypot((p[0] * x - 0.17) / 0.16, (p[1] + 0.27) / 0.24));
    const inner = (p) => {
      if (D.point) { const [w, h] = D.point; const t = p[1] / h; return smooth(0.02, 0.1, p[2]) * smooth(0.78, 0.6, Math.abs(p[0] - 0.17 * x * t) / (w * (1.02 - 0.92 * clamp(t)))) * smooth(-0.1, 0.05, t); }
      return D.flare ? opening(p) : 0;
    };
    const tint = (p, s, rnd) => V.mix(V.mix(D.ear, D.tip, clamp(0.12 + (D.face ? 0.7 : 0.34) * smooth(-0.1, -0.8, p[1]) + 0.08 * (rnd() - 0.5))), D.earInner ?? D.ear, inner(p));
    addSkin(ear, parts, shape, tint, (p) => 0.5 + 0.5 * inner(p));
    addFur(ear, growFur(parts, shape, {
      seed: 40 + x, fine, count: Math.round(17000 * long * density), tint,
      flow: (p, n) => (inner(p) > 0.4 ? null : { dir: V.norm(V.add(V.add(D.point ? [0.16 * x, 0.95, 0] : D.upright ? [0.12 * x, 0.95, -0.05] : [0.3 * x, -0.95, 0.03], V.mul(n, 0.28)), [0, 0, p[2] * 0.4])), len: hair + 0.1 * smooth(0, -0.5, p[1]), whole: true, fall: D.upright || D.point ? 0 : 0.5, wave: curl, freq: 8, messy: 0.45 + curl, spread: 0.06, tip: D.tip, tipMix: 0.35 }),
      reject: (line) => Boolean(D.flare) && line.some((q) => opening(q) > 0.45),
    }));
    if (D.flare) ball(ear, [0.17 * x, -0.27, 0.25], [0.12, 0.2, 0.1], solid(new THREE.Color(...D.earInner), 0.75, { emissive: new THREE.Color(...D.earInner), emissiveIntensity: 0.3 }));
    const flare = (D.flare ?? 0) * x; // how much the wind lifts it
    ear.rotation.z = flare;
    head.add(ear);
    return { ear, x, flare };
  });

  let ribbon = null;
  if (bow) { // a satin ribbon on her left, as in the photo
    const satin = solid(bowColor, 0.34, { sheen: 0.6, sheenColor: new THREE.Color(0xffa8cc), side: THREE.DoubleSide });
    ribbon = new THREE.Group();
    for (const x of [-1, 1]) {
      const g = new THREE.SphereGeometry(1, 36, 24);
      const a = g.attributes.position;
      for (let i = 0; i < a.count; i += 1) {
        const [px, py, pz] = [a.getX(i), a.getY(i), a.getZ(i)];
        const u = (px + 1) / 2; const open = 0.22 + 0.78 * Math.sin(Math.min(1, u * 1.12) * 1.75) ** 1.1;
        a.setXYZ(i, u * 0.4 * x, py * 0.19 * open, pz * 0.055 * (0.4 + open * 0.6) - Math.exp(-((py / 0.22) ** 2)) * 0.05 * Math.sign(pz) * u + Math.sin(py * 9) * 0.014 * (1 - u));
      }
      g.computeVertexNormals();
      const loop = new THREE.Mesh(g, satin); loop.rotation.z = x * 0.2; ribbon.add(loop);
      const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.34, 4, 12), satin);
      const b = tail.geometry.attributes.position;
      for (let i = 0; i < b.count; i += 1) { const y = b.getY(i); b.setZ(i, Math.sin(y * 13 + x) * 0.025); if (y < -0.16 && Math.abs(b.getX(i)) < 0.02) b.setY(i, y + 0.05); }
      tail.geometry.computeVertexNormals();
      tail.position.set(0.1 * x, -0.16, 0.03); tail.rotation.z = x * 0.42; if (!D.tie) ribbon.add(tail);
    }
    ball(ribbon, [0, 0, 0.03], [0.065, 0.075, 0.07], satin);
    if (!D.tie) { ribbon.position.set(0.42, 0.98, 0.5); ribbon.rotation.set(-0.35, 0.25, -0.3); head.add(ribbon); }
  }

  // ---- Body, by pose ----
  const leg = { kind: 'leg' }, paw = { kind: 'paw', dense: 1.4 }, torso = { kind: 'torso' };
  // a front leg of the sit pose: on the floor, or held up and out to the side so that it reads at a small size
  const foreLeg = (x) => (giving && x < 0
    ? [L([0.43 * x, 1.5, 0.42], [0.92 * x, 1.12, 0.85], 0.31, 0.21, leg), L([0.92 * x, 1.12, 0.85], [1.28 * x, 1.86, 1.2], 0.19, 0.16, leg), E([1.33 * x, 2.1, 1.3], [0.27, 0.3, 0.18], paw)]
    : [L([0.43 * x, 1.5, 0.42], [0.5 * x, 0.72, 0.66], 0.31, 0.23, leg), L([0.5 * x, 0.72, 0.66], [0.52 * x, 0.2, 0.74], 0.23, 0.2, leg), E([0.52 * x, 0.15, 0.9], [0.25, 0.16, 0.31], paw)]);
  const pair = (make) => [make(-1), make(1)].flat();
  const BODIES = {
    sit: {
      head: [0, 3.04, 0.5], look: [0.06, 0, 0],
      parts: [
        E([0, 2.2, 0.2], [0.5, 0.55, 0.48], torso), E([0, 1.68, 0.18], [0.66, 0.72, 0.6], torso), E([0, 1.0, -0.25], [0.8, 0.8, 0.82], torso), E([0, 0.6, -0.5], [0.8, 0.55, 0.72], torso),
        ...pair((x) => [...foreLeg(x),
          E([0.72 * x, 0.56, -0.05], [0.36, 0.48, 0.62], leg), E([0.84 * x, 0.16, 0.5], [0.23, 0.16, 0.4], paw)]),
      ],
      tail: { at: [0.98, 0.84, -0.6], turn: [-0.2, 0, -0.95] }, back: [0, 1.85, -0.3], collar: [[0, 2.27, 0.27], 0.54, 0.2],
    },
    lie: {
      head: [0, 2.0, 0.95], look: [0.02, 0.18, 0.08],
      parts: [
        E([0, 1.25, 0.55], [0.5, 0.55, 0.5], torso), E([0, 0.86, 0.35], [0.7, 0.66, 0.72], torso), E([0.06, 0.78, -0.55], [0.76, 0.68, 0.95], torso), E([0.12, 0.7, -1.2], [0.76, 0.6, 0.7], torso),
        ...pair((x) => [L([0.5 * x, 0.55, 0.6], [0.56 * x, 0.22, 1.35], 0.28, 0.21, leg), L([0.56 * x, 0.22, 1.35], [0.54 * x, 0.18, 1.8], 0.21, 0.19, leg), E([0.54 * x, 0.15, 2.0], [0.24, 0.155, 0.31], paw),
          E([0.75 * x + 0.1, 0.5, -1.1], [0.36, 0.45, 0.6], leg), E([0.92 * x + 0.1, 0.16, -0.55], [0.22, 0.15, 0.42], paw)]),
      ],
      tail: { at: [0.32, 1.02, -1.72], turn: [-0.25, 0, -0.3] }, back: [0, 1.3, -0.1], collar: [[0, 1.33, 0.66], 0.54, 0.3],
    },
    stand: {
      head: [0, 2.75, 1.25], look: [0.05, 0, 0],
      parts: [
        L([0, 1.75, 0.72], [0, 2.35, 1.0], 0.5, 0.43, torso), E([0, 1.52, 0.55], [0.6, 0.62, 0.62], torso), E([0, 1.46, -0.15], [0.6, 0.55, 0.85], torso), E([0, 1.5, -0.85], [0.6, 0.56, 0.58], torso),
        ...pair((x) => [L([0.36 * x, 1.25, 0.72], [0.4 * x, 0.25, 0.78 + 0.36 * step * x], 0.26, 0.2, leg), E([0.4 * x, 0.15, 0.9 + 0.36 * step * x], [0.23, 0.155, 0.29], paw),
          L([0.38 * x, 1.25, -0.9], [0.42 * x, 0.68, -0.85 - 0.16 * step * x], 0.36, 0.23, leg), L([0.42 * x, 0.68, -0.85 - 0.16 * step * x], [0.42 * x, 0.25, -1.08 - 0.36 * step * x], 0.22, 0.19, leg), E([0.42 * x, 0.15, -0.95 - 0.36 * step * x], [0.22, 0.155, 0.29], paw)]),
      ],
      tail: { at: [0, 1.86, -1.32], turn: [-0.5, 0, 0] }, back: [0, 1.9, 0.1], collar: [[0, 2.02, 0.88], 0.5, 0.42],
    },
    sleep: {
      head: [0.35, 0.86, 1.35], look: [0.12, 0.35, 0.3],
      parts: [
        E([0.16, 0.8, 0.72], [0.56, 0.52, 0.56], torso), E([0, 0.8, 0.05], [0.76, 0.66, 0.78], torso), E([-0.12, 0.82, -0.7], [0.82, 0.7, 0.82], torso), E([-0.1, 0.72, -1.2], [0.78, 0.6, 0.62], torso),
        ...pair((x) => [L([0.5 * x + 0.1, 0.4, 0.75], [0.72 * x + 0.2, 0.2, 1.55], 0.26, 0.19, leg), E([0.74 * x + 0.22, 0.15, 1.78], [0.23, 0.15, 0.3], paw),
          E([0.72 * x - 0.1, 0.48, -0.85], [0.36, 0.44, 0.6], leg), E([0.88 * x - 0.1, 0.16, -0.3], [0.22, 0.15, 0.4], paw)]),
      ],
      tail: { at: [-0.05, 0.98, -1.62], turn: [-0.5, 0.2, 0.1] }, back: [0, 1.25, 0.1], collar: [[0.24, 0.84, 0.98], 0.5, 0.9],
    },
  };
  const B = BODIES[pose];
  if (around && pose === 'sit') B.tail = { at: [0.3, 0.66, -1.08], turn: [-0.4, 0, -0.55] };
  const isTorso = (s) => s.fur.kind === 'torso';
  const isTrunk = (s) => isTorso(s) && s.r;
  { // longer legs: everything above the feet goes up
    const tall = D.tall * { sit: 0.4, stand: 1, lie: 0, sleep: 0 }[pose];
    const up = (p) => { p[1] += tall * smooth(0.3, 1.2, p[1]); };
    for (const s of B.parts) { if (s.a) { up(s.a); up(s.b); } else up(s.c); if (D.slim && isTrunk(s)) s.r[0] *= D.slim; if (sweater && D.shaggy && isTrunk(s)) s.r = V.mul(s.r, 1.1); } // the fleece stands out of a long coat
    up(B.head); up(B.tail.at); up(B.collar[0]); up(B.back);
    B.head[1] -= (0.88 - D.head) * 0.8;
  }
  const bodyShape = field(B.parts, 0.2);
  const shade = field([...B.parts, E(B.head, [0.84, 0.75, 0.84], {})], 0.12); // the head casts its shadow on the chest
  const along = pose === 'sit' ? [0, 1] : [2, 1]; // sitting she is upright; otherwise the back runs along z
  // The sweater covers the trunk from the neck to the waist, with holes for the front legs.
  const legHoles = B.parts.filter((s) => s.fur.kind === 'leg' && s.a).slice(0).filter((s) => s.ra > 0.24 && (pose !== 'stand' || s.a[2] > 0));
  const [cc, cr, ct] = B.collar;
  const neckAxis = [0, Math.cos(ct), Math.sin(ct)]; // up the neck: the collar lies across it
  const onTrunk = (p) => (pose === 'sit' ? p[1] < 2.32 && p[1] > 0.62 : p[2] > (pose === 'stand' ? -1.0 : -1.15) && V.dot(V.sub(p, cc), neckAxis) < 0.02);
  const dressed = (p, s) => {
    if (!sweater) return false;
    if (s.fur.kind === 'paw') return false;
    if (s.fur.kind === 'leg') return legHoles.includes(s) && V.dot(V.sub(p, s.a), V.norm(V.sub(s.b, s.a))) < 0.14;
    return onTrunk(p);
  };
  // No loose hair of the neck or the legs lies over the fleece.
  const nearest = (p, parts) => Math.min(...parts.map((s) => partDistance(p, s)));
  const trunk = B.parts.filter(isTorso), limbs = B.parts.filter((s) => !isTorso(s));
  const covered = (p) => { if (!onTrunk(p)) return false; const d = nearest(p, trunk); return d < 0.16 && d < nearest(p, limbs); };
  const overSweater = (line) => sweater && !covered(line[0]) && line.some(covered);
  const cloud = (p) => {
    const a = wave3(p, 2.3, 1.3) + 0.5 * wave3(p, 4.6, 4.1);
    const b = wave3(p, 2.0, 5.2) + 0.5 * wave3(p, 5.1, 0.4);
    return V.mix(V.mix([0.88, 0.5, 0.68], TEAL, smooth(0.15, 0.95, a) * 0.85), PINK, smooth(0.3, 1.0, b) * 0.9);
  };
  // Michi's bars go round the legs and the trunk; Chapó's black back is what is behind when he sits and above in the other poses
  const bars = (p, s) => {
    if (s.fur.kind === 'paw') return 0;
    const wobble = 0.5 * wave3(p, 2.6, 3);
    if (s.a) return smooth(0.25, 0.75, Math.sin(V.dot(V.sub(p, s.a), V.norm(V.sub(s.b, s.a))) * 17 + wobble));
    const run = pose === 'sit' ? p[1] - 0.35 * Math.abs(p[0]) : p[2] + 0.25 * p[1];
    const belly = pose === 'sit' ? smooth(0.62, 0.35, p[2]) + smooth(0.2, 0.42, Math.abs(p[0])) : smooth(0.45, 0.8, p[1]);
    return smooth(0.2, 0.7, Math.sin(run * 13 + wobble * 1.6)) * clamp(belly) * 0.95;
  };
  const top = { lie: 0.85, stand: 1.42 + D.tall, sleep: 0.85 }[pose];
  const saddle = (p, s) => {
    if (!isTorso(s) && !(s.r && s.fur.kind === 'leg')) return 0;
    const edge = 0.12 * wave3(p, 2.4, 1);
    return pose === 'sit' ? smooth(0.0, -0.3, p[2] + edge) * smooth(0.5, 0.95, p[1] + edge) : smooth(top, top + 0.22, p[1] + edge) * smooth(B.collar[0][2] + 0.1, B.collar[0][2] - 0.35, p[2]);
  };
  const markings = (p, s) => {
    if (D.stripe) return [D.stripe, 0.88 * bars(p, s)];
    if (!D.saddle) return null;
    const spot = pose === 'sleep' ? 0 : smooth(0.2, 0.08, Math.hypot(p[0] - cc[0], (p[1] - cc[1] + 0.62) * 0.7)) * smooth(0, 0.3, p[2] - cc[2] + 0.2);
    return spot > 0 ? [D.spot, spot * 0.9] : [D.saddle, saddle(p, s)];
  };
  const onChest = (p) => smooth(0.8, 0.3, V.len(V.sub(p, [cc[0], cc[1] - 0.35, cc[2] + 0.4])));
  const bodyTint = (p, s, rnd) => {
    if (dressed(p, s)) return cloud(p);
    const c = D.ruff && isTorso(s) ? V.mix(plainTint(p, s, rnd), D.lips, 0.4 * onChest(p)) : plainTint(p, s, rnd);
    const mark = markings(p, s);
    return mark ? V.mix(c, mark[0], mark[1]) : c;
  };
  const plainTint = (p, s, rnd) => {
    const low = smooth(0.55, 0.05, p[1]);
    const dirt = s.fur.kind === 'paw' ? 0.3 + 0.35 * low : s.fur.kind === 'leg' ? 0.3 * low : 0.1 * low;
    const base = D.face ? V.mix(D.coat, D.warm, clamp(0.75 * smooth(1.1, 0.35, V.len(V.sub(p, [0, B.collar[0][1] - 0.25, B.collar[0][2] + 0.25]))) + 0.22 * wave3(p, 1.7, 5))) : D.coat;
    return V.mix(base, D.paw, clamp((D.face ? 1.7 : 1) * dirt + 0.07 * wave3(p, 2.2, 2) + 0.05 * (rnd() - 0.5)));
  };
  const underCollar = (q) => { const y = q[1] - cc[1], z = q[2] - cc[2]; const up = y * Math.cos(ct) + z * Math.sin(ct), out = Math.hypot(q[0] - cc[0], z * Math.cos(ct) - y * Math.sin(ct)); return collar && Math.abs(up) < 0.085 && out > cr + 0.1 && out < cr + 0.6; };
  const underTag = (q) => { const y = q[1] - cc[1], z = q[2] - cc[2]; const up = y * Math.cos(ct) + z * Math.sin(ct), far = z * Math.cos(ct) - y * Math.sin(ct); return collar && Math.abs(q[0] - cc[0]) < 0.12 && up < 0 && up > -0.5 && far > cr + 0.16; };
  const lying = pose === 'lie' || pose === 'sleep';
  addSkin(group, B.parts, bodyShape, bodyTint, (p, s) => (dressed(p, s) ? 0.95 : 0.5));
  addFur(group, growFur(B.parts, bodyShape, {
    seed: 77, fine, trim: D.trim[1], count: Math.round((sweater ? 230000 : 150000) * density), tint: bodyTint, shadow: shade,
    flow(p, n, s, rnd) {
      if (p[1] < 0.03) return null;
      if (dressed(p, s)) return { dir: V.norm(V.add(n, V.mul([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5], 2.2))), len: 0.045, fall: 0, wave: 0.9, messy: 1, loft: 0.35, even: true, whole: true, spread: 0.06, width: 0.011, kids: 22 };
      const kind = s.fur.kind;
      let run = [0, -1, 0];
      if (kind === 'torso' && pose !== 'sit') run = V.norm([p[0] * 0.5, -0.55, -0.75]);
      if (kind === 'paw') run = [0, -0.35, 0.9];
      if (kind === 'leg' && s.a) run = V.norm(V.add(V.norm(V.sub(s.b, s.a)), [0, -0.25, 0]));
      const t = V.norm(V.sub(run, V.mul(n, V.dot(run, n))));
      const chest = D.ruff && kind === 'torso' ? D.ruff * 0.5 * onChest(p) : 0;
      const len = { torso: 0.36, leg: 0.27, paw: D.paws }[kind] + chest;
      return { dir: V.norm(V.add(t, V.mul(n, kind === 'paw' ? 0.35 : 0.5 + (chest ? 0.45 * onChest(p) : 0)))), len, fall: lying ? 0.18 : 0.24, wave: kind === 'paw' ? 0.15 : D.shaggy ? 0.85 : 1.0, freq: D.shaggy ? 6 : 9, messy: D.shaggy ? 1.75 : 1.2, spread: kind === 'paw' ? 0.045 : D.shaggy ? 0.05 : 0.068, width: D.shaggy ? 0.0135 : 0.0115, kids: D.shaggy ? 18 : 15, loft: D.shaggy ? 1.8 : 1, tip: D.shaggy ? [0.8, 0.59, 0.32] : null, tipMix: 0.5 };
    },
    reject: (line) => overSweater(line) || line.some((q) => q[1] < 0.012 || underCollar(q) || underTag(q)),
  }));

  // Toes: a hint of dark claws under the hair
  for (const s of B.parts.filter((q) => q.fur.kind === 'paw' && q.c[1] > 1)) { // the held up paw shows its pads
    const pad = solid(0xf08aa0, 0.55);
    ball(group, [s.c[0], s.c[1] - 0.07, s.c[2] + s.r[2] + 0.17], [0.13, 0.105, 0.06], pad);
    for (const [dx, dy] of [[-0.14, 0.07], [-0.05, 0.14], [0.06, 0.14], [0.15, 0.07]]) ball(group, [s.c[0] + dx, s.c[1] + dy, s.c[2] + s.r[2] + 0.16], [0.052, 0.06, 0.045], pad);
  }
  for (const s of B.parts.filter((q) => q.fur.kind === 'paw' && q.c[1] <= 1)) for (const k of [-1.2, -0.4, 0.4, 1.2]) ball(group, [s.c[0] + k * 0.085, 0.085, s.c[2] + s.r[2] * (0.99 - 0.07 * k * k)], [0.02, 0.026, 0.05], solid(0x2b211e, 0.45));

  // Tail: Barbie's is short, a tuft that stands clear of the back; Milo's is a plume
  const tail = new THREE.Group();
  tail.position.set(...B.tail.at);
  {
    const curl = D.tail;
    const parts = curl.slice(1).map((_, i) => L(curl[i], curl[i + 1], (0.13 - i * 0.03) * (D.thin ?? 1) + (D.thin ? 0.02 * i : 0), (0.11 - i * 0.03) * (D.thin ?? 1) + (D.thin ? 0.02 * i : 0), { kind: 'tail' }));
    const shape = field(parts, 0.1);
    const end = curl.at(-1);
    const mark = (p, c) => {
      if (!D.tailTip) return c;
      const far = V.len(V.sub(p, end)) / V.len(V.sub(end, curl[0]));
      return V.mix(c, D.tailTip, Math.max(smooth(D.stripe ? 0.42 : 0.3, 0.18, far), D.stripe ? smooth(0.1, 0.6, Math.sin(far * 24)) : 0));
    };
    addSkin(tail, parts, shape, (p) => mark(p, D.tailColor ?? D.coat));
    addFur(tail, growFur(parts, shape, {
      seed: 91, fine, count: Math.round(5000 * parts.length * density), tint: (p, s, rnd) => mark(p, V.mix(D.tailColor ?? D.coat, D.tailColor ?? D.tip, 0.1 + 0.1 * rnd())),
      flow: (p, n, s) => ({ dir: V.norm(V.add(V.mul(V.norm(V.sub(s.b, s.a)), 0.75), V.mul(n, 0.65))), len: D.tuft && s === parts.at(-1) ? D.tuft : D.tailHair, whole: true, fall: 0.4, wave: D.face ? 0.5 : 0.15, messy: 1, spread: 0.05, tip: D.tip, tipMix: D.tailColor || D.tailTip ? 0 : 0.2 }),
    }));
  }
  tail.rotation.set(...B.tail.turn);
  tail.scale.setScalar(D.tailScale);
  group.add(tail);

  head.scale.setScalar(D.head);
  head.position.set(...B.head);
  head.rotation.set(...(look ?? B.look));
  group.add(head);

  const ring = new THREE.Group();
  ring.position.set(...B.collar[0]); ring.rotation.x = B.collar[2];
  if (ribbon && D.tie) { ribbon.position.set(0, -0.02, B.collar[1] + (pose === 'stand' ? 0.24 : 0.34)); ribbon.scale.setScalar(1.15); ring.add(ribbon); }
  group.add(ring);
  if (collar) {
    const [, r, tilt] = B.collar;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.14, 0.14, 72, 1, true), solid(0xf0609c, 0.6, { side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color(0xffc4dc) }));
    ring.add(band);
    const steel = solid(0xd7dade, 0.22, { metalness: 0.55 });
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.013, 10, 28), steel); link.position.set(0, -0.11, r + 0.17); ring.add(link);
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.02, 44), steel); tag.scale.set(0.82, 1, 1.2); tag.rotation.x = Math.PI / 2 - tilt * 0.6; tag.position.set(0, -0.31, r + 0.2); ring.add(tag);
  }
  if (sweater) {
    const rib = (at, axis, r) => {
      const g = new THREE.TorusGeometry(r, 0.062, 14, 120); const a = g.attributes.position;
      for (let i = 0; i < a.count; i += 1) { const x = a.getX(i), y = a.getY(i), h = Math.atan2(y, x); const k = 1 + Math.sin(h * 46) * 0.011; a.setXYZ(i, x * k, y * k, a.getZ(i) * 1.45); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, solid(new THREE.Color(...MAGENTA), 0.9, { sheen: 0.5, sheenColor: new THREE.Color(0xff8fbc) }));
      m.position.set(...at); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...axis).normalize());
      group.add(m);
    };
    for (const s of legHoles) { const axis = V.norm(V.sub(s.b, s.a)); rib(V.add(s.a, V.mul(axis, 0.17)), axis, s.ra + (D.shaggy ? 0.15 : 0.075)); }
    if (!collar) rib(B.collar[0], [0, Math.cos(B.collar[2]), Math.sin(B.collar[2])], B.collar[1] + (D.shaggy ? 0.14 : 0)); // where there is a collar, it is the neckline
  }

  // Alive: breathing, a tail that wags, ears that follow, a tilt of the head
  const rest = head.rotation.clone();
  return {
    // The lamp goes round with the viewer (turn in radians), so a pet seen from behind is not in its own shadow.
    lightFrom(turn) { const [x, y, z] = LIGHT; furMaterial.uniforms.lamp.value.set(x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)); },
    group, head, ribbon, ring, eye: EYE, mouth: [0, -0.4 - mz * 0.2, 1.2 + mz], neck: B.collar[1] + 0.14, tie: D.tie, back: B.back,
    update(t) {
      const calm = asleep ? 0.25 : 1;
      group.scale.set(1 + Math.sin(t * 2) * 0.004, 1 + Math.sin(t * 2) * 0.006, 1 + Math.sin(t * 2) * 0.004);
      tail.rotation.z = B.tail.turn[2] + Math.sin(t * 9) * 0.28 * (asleep ? 0 : smooth(-0.2, 0.5, Math.sin(t * 0.7)));
      head.rotation.z = rest.z + Math.sin(t * 0.8) * 0.07 * calm;
      head.rotation.y = rest.y + Math.sin(t * 0.53) * 0.16 * calm;
      head.rotation.x = rest.x + Math.sin(t * 2) * 0.012;
      for (const { ear, x, flare } of ears) ear.rotation.z = flare + Math.sin(t * 0.8 - 0.5) * (D.point ? 0 : -0.07) * calm + x * 0.015 * Math.sin(t * 2.2);
    },
    dispose() { group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); },
  };
}
