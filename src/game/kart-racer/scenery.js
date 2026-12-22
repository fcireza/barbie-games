// Kart Racer scenery: sky dome, hills/dunes, clouds, start arch, pennants and stands. Original art made of
// three.js primitives and canvas textures. `T` (three.js) and `doc` (document) are passed in, so this file
// imports in Node with no top-level DOM or three.js access. Nothing is placed on the road.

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

const hex = (n) => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;
function mix(a, b, t) {
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// --- the scene ----------------------------------------------------------------------------------

export function buildScenery(T, scene, track, look, { doc, reduced = false } = {}) {
  const night = look.kind === 'lamps';
  const pts = track.points;
  const w = track.width / 2;
  const owned = []; // geometries, materials, textures and instanced meshes we must dispose
  const own = (o) => { owned.push(o); return o; };
  const root = new T.Group();
  const dummy = new T.Object3D();
  const tint = new T.Color();

  const canvas = (cw, ch) => {
    const cv = doc.createElement('canvas');
    cv.width = cw; cv.height = ch;
    return [cv, cv.getContext('2d')];
  };
  const texture = (cv) => {
    const t = own(new T.CanvasTexture(cv));
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  const mesh = (geo, mat) => new T.Mesh(own(geo), own(mat));

  // Many copies of one shape: items are {x, y, z, ry, sx, sy, sz, color}.
  const instanced = (geo, mat, items) => {
    if (!items.length) return null;
    const m = own(new T.InstancedMesh(own(geo), own(mat), items.length));
    items.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(0, it.ry ?? 0, 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (it.color !== undefined) { tint.setHex(it.color); m.setColorAt(i, tint); }
    });
    root.add(m);
    return m;
  };

  // Sky dome: a vertical canvas gradient (sky colour overhead, lighter toward the horizon), stars at night.
  const sky = new T.Group();
  {
    const [cv, c] = canvas(256, 256);
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, hex(night ? mix(look.sky, 0x000010, 0.5) : look.sky));
    g.addColorStop(0.5, hex(night ? mix(look.fog, look.sky, 0.3) : mix(look.fog, 0xffffff, 0.25)));
    g.addColorStop(1, hex(mix(look.fog, 0xffffff, night ? 0 : 0.25)));
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    if (night) {
      const r = rng(11);
      for (let i = 0; i < 140; i += 1) {
        c.fillStyle = `rgba(255,255,230,${(0.4 + r() * 0.6).toFixed(2)})`;
        c.fillRect(Math.floor(r() * 256), Math.floor(r() * 110), r() < 0.15 ? 2 : 1, r() < 0.15 ? 2 : 1);
      }
    }
    const dome = mesh(new T.SphereGeometry(450, 24, 14), new T.MeshBasicMaterial({ map: texture(cv), side: T.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -10;
    sky.add(dome);
  }
  if (night) {
    const [cv, c] = canvas(64, 64);
    const g = c.createRadialGradient(32, 32, 8, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,235,1)');
    g.addColorStop(0.45, 'rgba(255,255,235,1)');
    g.addColorStop(0.5, 'rgba(255,255,235,0.35)');
    g.addColorStop(1, 'rgba(255,255,235,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    const moon = new T.Sprite(own(new T.SpriteMaterial({ map: texture(cv), fog: false, depthWrite: false })));
    moon.scale.set(70, 70, 1);
    moon.position.set(-170, 210, -320);
    moon.renderOrder = -9;
    sky.add(moon);
  }
  root.add(sky);

  // Hills (dunes on the beach): two rings of flat-shaded cones beyond the road, kept clear of it.
  let cx = 0; let cz = 0;
  for (const q of pts) { cx += q.x / pts.length; cz += q.z / pts.length; }
  const reach = Math.max(...pts.map((q) => Math.hypot(q.x - cx, q.z - cz)));
  const dunes = look.kind === 'palms';
  const groundHi = dunes ? mix(look.ground, 0xf3e2a9, 0.6) : mix(look.ground, 0xffffff, night ? 0.05 : 0.12);
  const groundLo = dunes ? mix(look.ground, 0xc9a45a, 0.5) : mix(look.ground, 0x000000, 0.25);
  const hillGeo = new T.ConeGeometry(1, 1, 6, 1);
  hillGeo.translate(0, 0.5, 0);
  own(hillGeo);
  const hillMat = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  own(hillMat);
  const hills = [];
  [[16, reach + 70, 3, 1], [12, reach + 150, 4, 1.7]].forEach(([n, ring, seed, big]) => {
    for (const p of ringPositions(n, ring, seed)) {
      const r = (dunes ? 46 : 34) * big * (0.7 + p.size * 0.6);
      const h = (dunes ? 12 : 26) * big * (0.6 + p.size * 0.8);
      hills.push({ x: cx + p.x, z: cz + p.z, y: -0.1, ry: p.angle, sx: r, sy: h, sz: r * (dunes ? 1.6 : 1), r, color: p.size > 0.5 ? groundHi : groundLo });
    }
  });
  instanced(hillGeo, hillMat, hills.filter((h) => placementsClear(pts, [h], w + CLEAR)));

  // Clouds: puff sprites that drift around the camera. Not at night.
  const clouds = new T.Group();
  if (!night) {
    const [cv, c] = canvas(128, 64);
    const r = rng(5);
    for (let i = 0; i < 9; i += 1) {
      const x = 24 + r() * 80; const y = 36 - Math.abs(x - 64) * 0.25 + (r() - 0.5) * 8; const rad = 14 + r() * 12;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 64);
    }
    const mat = own(new T.SpriteMaterial({ map: texture(cv), fog: false, depthWrite: false, transparent: true, opacity: 0.9 }));
    const rr = rng(9);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2 + rr() * 0.5;
      const d = 170 + rr() * 200;
      const s = new T.Sprite(mat);
      s.scale.set(90 + rr() * 80, 45 + rr() * 40, 1);
      s.position.set(Math.cos(a) * d, 70 + rr() * 50, Math.sin(a) * d);
      clouds.add(s);
    }
  }
  root.add(clouds);

  // Start/finish arch over sample 0, with a checkered banner.
  const arch = archPose(track);
  {
    const g = new T.Group();
    g.position.set(arch.x, 0, arch.z);
    g.rotation.set(0, arch.yaw, 0);
    const half = arch.span / 2;
    const postGeo = own(new T.BoxGeometry(1.2, 8, 1.2));
    const postA = own(new T.MeshLambertMaterial({ color: look.curbA }));
    const postB = own(new T.MeshLambertMaterial({ color: look.curbB }));
    [[-half, postA], [half, postB]].forEach(([x, m]) => {
      const p = new T.Mesh(postGeo, m);
      p.position.set(x, 4, 0);
      g.add(p);
    });
    const beam = mesh(new T.BoxGeometry(arch.span + 1.6, 1.4, 1.4), new T.MeshLambertMaterial({ color: look.curbA }));
    beam.position.set(0, 8.2, 0);
    g.add(beam);
    const [cv, c] = canvas(256, 32);
    for (let i = 0; i < 32; i += 1) for (let j = 0; j < 4; j += 1) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 8, j * 8, 8, 8); }
    const banner = mesh(new T.PlaneGeometry(arch.span - 1.2, 2.6), new T.MeshBasicMaterial({ map: texture(cv), side: T.DoubleSide }));
    banner.position.set(0, 6.6, 0);
    g.add(banner);
    root.add(g);
  }

  // Pennant strings and spectator stands along a few straights.
  const straights = straightSegments(track, 40).sort((a, b) => b.length - a.length).slice(0, 3);
  const p0 = pts[0];
  const farFromStart = (x, z, d) => Math.hypot(x - p0.x, z - p0.z) > d;
  {
    const poles = [];
    const flags = [];
    const lines = [];
    const colors = [look.curbA, look.curbB, 0xffe14a, 0xffffff];
    const flagGeo = new T.BufferGeometry();
    flagGeo.setAttribute('position', new T.Float32BufferAttribute([-0.7, 0, 0, 0.7, 0, 0, 0, -1.4, 0], 3));
    const top = 5;
    const off = w + CLEAR + 0.4;
    for (const seg of straights) {
      for (const side of [-1, 1]) {
        let prev = null;
        let lastS = -Infinity;
        for (let i = seg.start; i <= seg.end; i += 1) {
          const q = pts[i];
          if (q.s - lastS < 14) continue;
          lastS = q.s;
          const x = q.x + q.nx * side * off;
          const z = q.z + q.nz * side * off;
          if (!farFromStart(x, z, 10) || !placementsClear(pts, [{ x, z }], w + CLEAR)) { prev = null; continue; }
          poles.push({ x, y: top / 2, z, sx: 1, sy: top, sz: 1, color: 0xf2f2f2 });
          if (prev) {
            lines.push(prev.x, top, prev.z, x, top, z);
            const ry = Math.atan2(-(z - prev.z), x - prev.x);
            for (let k = 1; k <= 4; k += 1) {
              const f = k / 5;
              const sag = Math.sin(f * Math.PI) * 0.5;
              flags.push({ x: prev.x + (x - prev.x) * f, y: top - sag, z: prev.z + (z - prev.z) * f, ry, color: colors[(flags.length + k) % colors.length] });
            }
          }
          prev = { x, z };
        }
      }
    }
    instanced(new T.CylinderGeometry(0.12, 0.12, 1, 6), new T.MeshLambertMaterial({ color: 0xffffff }), poles);
    instanced(flagGeo, new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), flags);
    if (lines.length) {
      const lg = new T.BufferGeometry();
      lg.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
      const l = mesh(lg, new T.LineBasicMaterial({ color: 0xf2f2f2 }));
      root.add(l);
    }
  }
  {
    // A stand is 14 wide and 3 tiers deep; local +z faces the road. Pieces are instances in world space.
    const boxes = [];
    const heads = [];
    const seatColors = [0xe84a5f, 0xffd23f, 0x3fa7ff, 0x5ad17a];
    const spots = straights.length
      ? straights.map((s) => pts[Math.floor((s.start + s.end) / 2)])
      : [0.25, 0.5, 0.75].map((f) => pts[Math.floor(pts.length * f)]);
    const rand = rng(21);
    spots.forEach((q, n) => {
      const side = n % 2 ? 1 : -1;
      const d = w + 14;
      const cxs = q.x + q.nx * side * d;
      const czs = q.z + q.nz * side * d;
      const item = { x: cxs, z: czs, r: 8 };
      if (!farFromStart(cxs, czs, 30) || !placementsClear(pts, [item], w + CLEAR)) return;
      const ry = Math.atan2(-side * q.nx, -side * q.nz);
      const co = Math.cos(ry); const si = Math.sin(ry);
      const at = (lx, ly, lz) => ({ x: cxs + lx * co + lz * si, y: ly, z: czs - lx * si + lz * co });
      for (let t = 0; t < 3; t += 1) {
        const lz = 2 - t * 2.2;
        const h = 1.4 + t * 1.3;
        boxes.push({ ...at(0, h / 2, lz), ry, sx: 14, sy: h, sz: 2.2, color: 0xb9bccb });
        boxes.push({ ...at(0, h + 0.1, lz + 0.2), ry, sx: 14, sy: 0.25, sz: 1.5, color: seatColors[(n + t) % seatColors.length] });
        for (let k = 0; k < 9; k += 1) {
          const lx = -6 + k * 1.5 + (rand() - 0.5) * 0.4;
          heads.push({ ...at(lx, h + 0.7, lz - 0.1), color: [0xffd9b0, 0xe0a070, 0x8a5a3a, 0xffc0cb][Math.floor(rand() * 4)], sx: 1, sy: 1, sz: 1 });
        }
      }
      boxes.push({ ...at(0, 7, -3.4), ry, sx: 15, sy: 0.3, sz: 8, color: look.curbA });
      for (const lx of [-7, 7]) boxes.push({ ...at(lx, 3.5, -6.5), ry, sx: 0.4, sy: 7, sz: 0.4, color: 0x888899 });
    });
    instanced(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: 0xffffff }), boxes);
    instanced(new T.SphereGeometry(0.4, 6, 5), new T.MeshLambertMaterial({ color: 0xffffff }), heads);
  }

  scene.add(root);

  return {
    update(time, camera) {
      const c = camera.position;
      sky.position.set(c.x, c.y, c.z);
      clouds.position.set(c.x, 0, c.z);
      if (!reduced) clouds.rotation.set(0, time * 0.008, 0);
    },
    dispose() {
      scene.remove(root);
      for (const o of owned) o.dispose();
      owned.length = 0;
    },
  };
}
