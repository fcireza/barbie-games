// Kart Racer 3D view: builds the three.js scene from the rules' state. The vehicle model (`shape`) and the
// racer palette come from the factories; nothing here changes the rules. `T` is the three.js module,
// passed in so this file stays importable in Node.
import { trackById } from './tracks.js';
import { driftLevel } from './logic.js';
import { createParticles, driftSparkColor } from './effects.js';
import { driverAtlas, driverKey, viewOf } from './drivers.js';
import { buildScenery, HORIZON } from './scenery.js';
import { createGarage, createKit, blob, limb, ring } from './vehicle-models.js';
import { toTexture, roadCanvas, grassCanvas, sandCanvas, seaCanvas, glintCanvas, kerbCanvas, checkerCanvas, dotCanvas, boxCanvas, skyCanvas, snowCanvas, lavaCanvas, rainbowCanvas, padCanvas } from './textures.js';

const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const VIEW_W = 960;
const VIEW_H = 540;

// A band following the centre line through lateral stops [offset, height]; `uv` gives each vertex its texture
// coordinates. Faces point up.
function strip(T, track, stops, uv) {
  const pos = [];
  const nor = [];
  const tex = [];
  const pts = track.points;
  const n = pts.length;
  const vert = (p, [lat, y], s, k) => {
    const x = p.x + p.nx * lat;
    const z = p.z + p.nz * lat;
    pos.push(x, y, z);
    nor.push(0, 1, 0);
    tex.push(...uv(x, z, s, k));
  };
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const s1 = i + 1 < n ? b.s : track.length;
    for (let k = 0; k < stops.length - 1; k += 1) {
      const u0 = k / (stops.length - 1);
      const u1 = (k + 1) / (stops.length - 1);
      vert(a, stops[k], a.s, u0); vert(b, stops[k + 1], s1, u1); vert(a, stops[k + 1], a.s, u1);
      vert(a, stops[k], a.s, u0); vert(b, stops[k], s1, u0); vert(b, stops[k + 1], s1, u1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  return g;
}

// A large lawn with soft light and dark patches, so the tiling never shows.
function lawn(T, map) {
  const geo = new T.PlaneGeometry(900, 900, 90, 90);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const v = 0.9 + Math.sin(x * 0.045 + Math.sin(z * 0.031) * 2) * Math.sin(z * 0.038) * 0.16 + (hash(i) - 0.5) * 0.08;
    col[i * 3] = v; col[i * 3 + 1] = v * 1.02; col[i * 3 + 2] = v * 0.96;
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  map.repeat.set(900 / 22, 900 / 22);
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ map, vertexColors: true }));
  mesh.position.y = -0.04;
  mesh.receiveShadow = true;
  return mesh;
}

// The colours of the ground, the road and the light of each kind of scenery. `ground`: its colour (grass unless `surface` paints another), or null when the
// kind has its own (the sea) or none (space). `edge`: the band beside the kerbs, or a pair of neon lines.
const THEMES = {
  trees: { ground: 0x66c24e, road: 0x6a6a80, edge: 0x4b9e3c, fog: [110, 390], hemi: [0xd4ecff, 0x78a860, 1.35], sun: [0xfff2d6, 2.2], shine: 0.75 },
  palms: { ground: null, road: 0xc9a873, sand: true, edge: 0xd9b877, fog: [110, 390], hemi: [0xd4ecff, 0xd8b478, 1.35], sun: [0xffedc8, 2.2], shine: 0.75 },
  lamps: { ground: 0x2c6a66, road: 0x4c4a74, line: '#cfd4ff', edge: [0x45e6ff, 0xff5fc8], fog: [60, 270], hemi: [0x93a4ff, 0x5a3c8a, 1.75], sun: [0xb8c4ff, 1.25], shine: 1.3, dark: true },
  snow: { ground: 0xf4f9ff, surface: snowCanvas, road: 0x86abcc, edge: 0xffffff, fog: [90, 340], hemi: [0xdcecff, 0xa8c4e8, 1.2], sun: [0xfff4e6, 1.7], shine: 0.9 },
  candy: { ground: 0xf79ccb, road: 0x8a5a48, line: '#fff0fa', edge: 0xfff2dc, fog: [110, 390], hemi: [0xffe4f6, 0xe89ac8, 1.3], sun: [0xfff0dc, 1.9], shine: 0.75 },
  stars: { ground: null, road: 'rainbow', edge: [0xffe14a, 0x6ff0ff], fog: [140, 460], hemi: [0xb8a8ff, 0x7a4ac8, 1.9], sun: [0xf0e6ff, 1.6], shine: 1.3, dark: true },
  desert: { ground: 0xf0c274, surface: sandCanvas, road: 0xa8684a, edge: 0xd9a05c, fog: [120, 400], hemi: [0xfff0d4, 0xe0a868, 1.3], sun: [0xffe8bc, 2.3], shine: 0.75 },
  lava: { ground: 0x43303f, surface: lavaCanvas, road: 0x7a6a88, line: '#ffd8a0', edge: [0xff8a2a, 0xffe14a], fog: [80, 330], hemi: [0xffb8a0, 0xa04a50, 1.7], sun: [0xffc8a0, 1.5], shine: 1.2, dark: true },
  reef: { ground: 0xeadfae, surface: sandCanvas, road: 0x5f8cb4, line: '#f4fffb', edge: 0xbfe0c8, fog: [55, 290], hemi: [0xe0fbff, 0x9ac0b8, 1.9], sun: [0xfff8e8, 1.9], shine: 0.9 },
};

// The ground, road and start line of one track.
function buildTrack(T, def, doc) {
  const group = new T.Group();
  const { track, look } = def;
  const w = track.width / 2;
  const theme = THEMES[def.scenery];
  const beach = def.scenery === 'palms';
  const tex = (cv, opts) => toTexture(T, cv, { repeat: true, ...opts });
  const add = (geo, mat, shadow = true) => {
    const m = new T.Mesh(geo, mat);
    m.receiveShadow = shadow;
    group.add(m);
    return m;
  };
  const along = (step) => (x, z, s, u) => [u, s / step];
  const flat = (size) => (x, z) => [x / size, -z / size];
  let animate = () => {};

  if (beach) {
    const seaMap = tex(seaCanvas(doc, { base: 0x1795d8 }));
    seaMap.repeat.set(900 / 48, 900 / 48);
    const sea = add(new T.PlaneGeometry(900, 900), new T.MeshLambertMaterial({ map: seaMap }), false);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.4;
    const glintMap = tex(glintCanvas(doc));
    glintMap.repeat.set(900 / 30, 900 / 30);
    const glints = add(new T.PlaneGeometry(900, 900), new T.MeshBasicMaterial({ map: glintMap, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false }), false);
    glints.rotation.x = -Math.PI / 2;
    glints.position.y = -0.36;
    // island: shallows, foam, then sand
    add(strip(T, track, [[-w - 21, -0.3], [w + 21, -0.3]], flat(20)), new T.MeshLambertMaterial({ color: 0x5fe6e0, transparent: true, opacity: 0.55, depthWrite: false }), false);
    add(strip(T, track, [[-w - 14.2, -0.2], [w + 14.2, -0.2]], flat(20)), new T.MeshBasicMaterial({ color: 0xf4ffff, transparent: true, opacity: 0.9 }), false);
    add(strip(T, track, [[-w - 13, -0.1], [w + 13, -0.1]], flat(20)), new T.MeshLambertMaterial({ color: 0xc9a86a }));
    add(strip(T, track, [[-w - 12, -0.02], [w + 12, -0.02]], flat(22)), new T.MeshLambertMaterial({ map: tex(sandCanvas(doc)) }));
    animate = (time) => {
      glintMap.offset.set(time * 0.012, time * 0.02);
      seaMap.offset.set(Math.sin(time * 0.3) * 0.02, time * 0.006);
      glints.material.opacity = 0.6 + Math.sin(time * 1.7) * 0.18;
    };
  } else if (theme.ground !== null) {
    group.add(lawn(T, tex((theme.surface ?? grassCanvas)(doc, { base: theme.ground }))));
  } else {
    // space: a glassy shoulder is all there is beside the road
    for (const side of [-1, 1]) {
      const stops = [[side * w, -0.02], [side * (w + 6.5), -0.02]];
      add(strip(T, track, side > 0 ? stops : stops.reverse(), flat(12)), new T.MeshBasicMaterial({ color: 0x8a6aff, transparent: true, opacity: 0.32, depthWrite: false }), false);
    }
  }

  const road = theme.road === 'rainbow' ? rainbowCanvas(doc) : roadCanvas(doc, { base: theme.road, sand: theme.sand, line: theme.line ?? '#fffdf6' });
  add(strip(T, track, [[-w, 0.02], [w, 0.02]], along(14)), new T.MeshLambertMaterial({ map: tex(road) }));
  const kerb = new T.MeshLambertMaterial({ map: tex(kerbCanvas(doc, look.curbA, look.curbB)) });
  for (const side of [-1, 1]) {
    const lip = [[side * w, 0.03], [side * (w + 0.7), 0.17], [side * (w + 1.5), 0.03]];
    add(strip(T, track, side > 0 ? lip : lip.reverse(), along(5)), kerb);
    if (Array.isArray(theme.edge)) add(strip(T, track, side > 0 ? [[w + 1.7, 0.05], [w + 2.05, 0.05]] : [[-w - 2.05, 0.05], [-w - 1.7, 0.05]], along(5)), new T.MeshBasicMaterial({ color: theme.edge[side > 0 ? 0 : 1], toneMapped: false }), false);
    else add(strip(T, track, side > 0 ? [[w + 1.5, 0], [w + 2.6, 0]] : [[-w - 2.6, 0], [-w - 1.5, 0]], flat(12)), new T.MeshLambertMaterial({ color: theme.edge }));
  }
  // Start line: a checkered strip across the road at sample 0.
  const p = track.points[0];
  const checker = toTexture(T, checkerCanvas(doc, Math.round(track.width / 1.1), 3));
  const line = new T.Mesh(new T.PlaneGeometry(track.width, 3), new T.MeshLambertMaterial({ map: checker }));
  line.rotation.order = 'YXZ'; // flatten first (X), then turn so its width runs along the road's lateral axis (Y)
  line.rotation.set(-Math.PI / 2, Math.atan2(-p.nz, p.nx), 0);
  line.position.set(p.x, 0.07, p.z);
  line.receiveShadow = true;
  group.add(line);
  if (track.pads.length) {
    const map = tex(padCanvas(doc));
    const geo = new T.PlaneGeometry(4.6, 5.2);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI); // the arrows point along +z, the way a kart faces
    const mat = new T.MeshBasicMaterial({ map, toneMapped: false });
    for (const pad of track.pads) {
      const m = add(geo, mat, false);
      m.position.set(pad.x, 0.09, pad.z);
      m.rotation.y = pad.heading;
    }
    const still = animate;
    animate = (time) => { still(time); map.offset.y = -(time * 1.6) % 1; };
  }
  return { group, animate };
}

const disposeTree = (obj) => obj.traverse((o) => {
  o.geometry?.dispose();
  for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.dispose(); }
});

const DRIVER_SIZE = 3.3; // world units of the square sprite, so the pet reads clearly from the chase camera
const DRIVER_PX = 256; // px of each of its views

// A fixed-size Points cloud fed from a particle list; one draw call, buffers reused every frame.
function pointCloud(T, map, max, size, additive) {
  const geo = new T.BufferGeometry();
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 3);
  geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('color', new T.BufferAttribute(col, 3).setUsage(T.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new T.PointsMaterial({ size, map, alphaTest: 0.02, vertexColors: true, transparent: true, opacity: additive ? 1 : 0.55, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending });
  const pts = new T.Points(geo, mat);
  pts.frustumCulled = false;
  const tmp = new T.Color();
  // Colours fade toward `fade` as a particle ages.
  const sync = (list, fade) => {
    const n = Math.min(max, list.length);
    for (let i = 0; i < n; i += 1) {
      const p = list[i];
      tmp.set(p.color).lerp(fade, 1 - Math.max(0, p.life / p.max));
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };
  return { pts, sync };
}

// `light`: start with fewer pixels and a smaller shadow (phones); slow frames lower them further.
// `sheets` maps a pet id to the picture of its 3D model (none: the drawn art); it may be filled in later. `looks` maps a pet id to its wardrobe look (none: each pet's default look).
export function createWorld(T, canvas, { looks = {}, sheets = {}, light = false } = {}) {
  const doc = canvas.ownerDocument ?? document;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.fog = new T.Fog(0xffffff, 90, 330);
  const hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1.2);
  const sun = new T.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(light ? 512 : 1024, light ? 512 : 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 5, far: 170 });
  scene.add(hemi, sun, sun.target);
  const sunFrom = new T.Vector3(34, 52, 22);

  // What glossy paint reflects: a bright sky over a darker floor.
  const envMap = (() => {
    const env = new T.Scene();
    const map = toTexture(T, skyCanvas(doc, { zenith: 0x3f8fe0, mid: 0xbfe6ff, horizon: 0xfff6e8 }));
    const dome = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.MeshBasicMaterial({ map, side: T.BackSide }));
    const floor = new T.Mesh(new T.CircleGeometry(9, 16), new T.MeshBasicMaterial({ color: 0x5a5470 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2;
    env.add(dome, floor);
    const pmrem = new T.PMREMGenerator(renderer);
    const out = pmrem.fromScene(env, 0.02).texture;
    pmrem.dispose();
    disposeTree(env);
    return out;
  })();
  const garage = createGarage(T, envMap);

  const driverTextures = new Map(); // driverKey -> { map, cols, rows, center } per pet and look
  const driverTexture = (id) => {
    const key = `${driverKey(id, looks[id])}|${Boolean(sheets[id])}`;
    if (!driverTextures.has(key)) {
      const { canvas: cv, ...grid } = driverAtlas(doc, id, looks[id], DRIVER_PX, sheets);
      driverTextures.set(key, { map: toTexture(T, cv), ...grid });
    }
    return driverTextures.get(key);
  };

  // --- resolution: follows the page canvas (at most 2x) and drops if frames are slow ---
  let pageScale = 1;
  let quality = light ? 0.75 : 1;
  let applied = '';
  let slow = 0;
  let frames = 0;
  let average = 1 / 60;
  const applySize = () => {
    const scale = Math.max(0.75, Math.min(2, pageScale) * quality);
    const w = Math.round(VIEW_W * scale);
    const h = Math.round(VIEW_H * scale);
    if (applied === `${w}x${h}`) return;
    applied = `${w}x${h}`;
    renderer.setSize(w, h, false);
  };
  const budget = (dt) => {
    frames += 1;
    if (frames < 120 || dt <= 0) return; // the first frames compile shaders
    average += (dt - average) * 0.05;
    slow = average > 0.022 ? slow + 1 : 0;
    if (slow > 60 && quality > 0.45) {
      quality *= 0.75;
      slow = 0;
      average = 1 / 60;
      if (quality < 0.6) {
        sun.shadow.mapSize.set(512, 512);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    }
  };

  let trackMeshes = null;
  let ground = null;
  let scenery = null; // sky, mountains, plants, stands and the rest (scenery.js), rebuilt per track
  let shownTrack = null;
  let dark = false; // night and space: karts get a rim light
  const reducedQuery = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // Swap the track group, the sky, the fog and the light to the race's track (the old meshes are disposed).
  const showTrack = (id) => {
    const def = trackById(id);
    const theme = THEMES[def.scenery];
    if (trackMeshes) { scene.remove(trackMeshes); disposeTree(trackMeshes); }
    ground = buildTrack(T, def, doc);
    trackMeshes = ground.group;
    scene.add(trackMeshes);
    scenery?.dispose();
    scenery = buildScenery(T, scene, def.track, { ...def.look, kind: def.scenery }, { doc, reduced: reducedQuery() });
    const haze = HORIZON[def.scenery].sky.horizon;
    scene.background = new T.Color(haze);
    scene.fog.color.set(haze);
    [scene.fog.near, scene.fog.far] = theme.fog;
    hemi.color.set(theme.hemi[0]);
    hemi.groundColor.set(theme.hemi[1]);
    hemi.intensity = theme.hemi[2];
    sun.color.set(theme.sun[0]);
    sun.intensity = theme.sun[1];
    garage.materials.paint.envMapIntensity = theme.shine;
    dark = Boolean(theme.dark);
    shownTrack = id;
  };

  const camera = new T.PerspectiveCamera(60, VIEW_W / VIEW_H, 0.5, 600);
  const state = { signature: '', karts: new Map(), group: new T.Group(), boxes: [], shells: [], winged: [], obstacles: [], camHeading: 0, fov: 60 };
  scene.add(state.group);

  // --- shared effect and pickup parts; nothing here is created per frame ---
  const dot = toTexture(T, dotCanvas(doc));
  const lit = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, envMap, envMapIntensity: 0.6 });
  const shellGeo = createKit(T)
    .add(blob(0.95, 0.7, 0.95, 1, 16, 10), 0x2fcf74, [0, 0.05, 0])
    .add(ring(0.9, 0.17, 20, 8), 0xfff6e0, [0, -0.1, 0])
    .add(blob(0.3, 0.12, 0.3, 1, 8, 6), 0x9dffb8, [0, 0.72, 0])
    .add(blob(0.24, 0.12, 0.24, 1, 8, 6), 0x9dffb8, [0.55, 0.52, 0.2])
    .add(blob(0.24, 0.12, 0.24, 1, 8, 6), 0x9dffb8, [-0.45, 0.52, 0.35])
    .add(blob(0.24, 0.12, 0.24, 1, 8, 6), 0x9dffb8, [-0.1, 0.52, -0.55])
    .geometry();
  const wingedKit = createKit(T)
    .add(blob(0.95, 0.7, 0.95, 1, 16, 10), 0x3f7fff, [0, 0.05, 0])
    .add(ring(0.9, 0.17, 20, 8), 0xfff6e0, [0, -0.1, 0])
    .add(blob(0.3, 0.16, 0.3, 1, 8, 6), 0xffe14a, [0, 0.72, 0]);
  for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) wingedKit.add(blob(0.75 - i * 0.12, 0.08, 0.24, 0.8, 10, 6), i % 2 ? 0xdcecff : 0xffffff, [side * (1.4 - i * 0.12), 0.55 - i * 0.05, -0.3 - i * 0.3], [0, side * 0.35, side * 0.45]);
  const wingedGeo = wingedKit.geometry();
  const bubbleGeo = new T.SphereGeometry(2.5, 24, 16);
  const bubbleMat = new T.MeshStandardMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.2, envMap, envMapIntensity: 1.6, depthWrite: false });
  const peel = createKit(T);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const at = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    peel.add(limb(at(0.1, 0.55), at(0.75, 0.25), 0.3, 0.26, 8), 0xffd92e).add(limb(at(0.75, 0.25), at(1.25, 0.05), 0.26, 0.05, 8), 0xffee7a);
  }
  const peelGeo = peel.add(limb([0, 0.5, 0], [0.1, 1.05, 0], 0.2, 0.09, 8), 0x8a5a2a).geometry();
  const boxGeo = new T.BoxGeometry(1.6, 1.6, 1.6);
  const boxMap = toTexture(T, boxCanvas(doc));
  const boxShell = new T.MeshBasicMaterial({ color: 0xffffff, side: T.BackSide, toneMapped: false });
  const glow = (color, size, opacity = 0.8) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: dot, color, transparent: true, opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    s.scale.set(size, size, 1);
    return s;
  };
  const makeBox = () => {
    const root = new T.Group();
    const prism = new T.Group();
    const face = new T.Mesh(boxGeo, new T.MeshBasicMaterial({ map: boxMap, toneMapped: false }));
    const edge = new T.Mesh(boxGeo, boxShell);
    edge.scale.setScalar(1.1);
    face.castShadow = true;
    prism.add(edge, face);
    const halo = glow(0xffffff, 3.6, 0.45);
    const floor = new T.Mesh(new T.PlaneGeometry(3.8, 3.8), new T.MeshBasicMaterial({ map: dot, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
    floor.rotation.x = -Math.PI / 2;
    root.add(prism, halo, floor);
    Object.assign(root.userData, { prism, face, halo, floor });
    return root;
  };

  const smoke = createParticles(160);
  const sparks = createParticles(220);
  const trail = createParticles(160);
  const smokeCloud = pointCloud(T, dot, 160, 1.9, false);
  const sparkCloud = pointCloud(T, dot, 220, 0.62, true);
  const trailCloud = pointCloud(T, dot, 160, 0.9, true);
  scene.add(smokeCloud.pts, sparkCloud.pts, trailCloud.pts);
  const black = new T.Color(0x000000);
  const bg = new T.Color();
  const flameGeo = new T.ConeGeometry(0.27, 1, 12, 1, true);
  flameGeo.translate(0, 0.5, 0);
  const flameOuter = new T.MeshBasicMaterial({ color: 0xff6a10, transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending });
  const flameInner = new T.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false });
  const contactGeo = new T.PlaneGeometry(4.4, 5.6);
  const contactMat = new T.MeshBasicMaterial({ map: dot, color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false });
  const poolMat = new T.MeshBasicMaterial({ map: dot, color: 0x8a78ff, transparent: true, opacity: 0.42, depthWrite: false, blending: T.AdditiveBlending });
  const starGeo = new T.OctahedronGeometry(0.34);
  const starMat = new T.MeshBasicMaterial({ color: 0xffe14a, toneMapped: false });
  const markerGeo = new T.ConeGeometry(0.36, 0.6, 4);
  const markerMat = new T.MeshBasicMaterial({ color: 0xffe14a, toneMapped: false });
  const placeTex = [];
  const placeTexture = (n) => {
    if (!placeTex[n]) {
      const cv = doc.createElement('canvas');
      cv.width = 128; cv.height = 128;
      const c = cv.getContext('2d');
      c.fillStyle = 'rgba(30,14,48,0.82)';
      c.beginPath(); c.arc(64, 64, 56, 0, Math.PI * 2); c.fill();
      c.lineWidth = 8; c.strokeStyle = '#fff'; c.stroke();
      c.fillStyle = '#fff'; c.font = '900 76px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(n), 64, 69);
      placeTex[n] = toTexture(T, cv);
    }
    return placeTex[n];
  };

  const buildKart = (k) => {
    const car = garage.build(k.vehicle.model.shape, k.vehicle.model.body, k.palette.main);
    const [sx, sy, sz] = car.seat;
    // The driver is a sprite that shows the pet from the side the camera is at, its paws resting on the seat.
    const views = driverTexture(k.characterId);
    const driver = new T.Sprite(new T.SpriteMaterial({ map: views.map.clone(), transparent: true, alphaTest: 0.05, toneMapped: false }));
    driver.material.map.repeat.set(1 / views.cols, 1 / views.rows);
    driver.center.set(...views.center);
    driver.scale.set(DRIVER_SIZE, DRIVER_SIZE, 1);
    driver.position.set(sx, sy, sz);
    car.chassis.add(driver);

    const contact = new T.Mesh(contactGeo, contactMat);
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.09;
    car.root.add(contact);

    const flames = car.flames.map((at) => {
      const flame = new T.Group();
      flame.add(new T.Mesh(flameGeo, flameOuter), new T.Mesh(flameGeo, flameInner));
      flame.rotation.x = -Math.PI / 2; // the tip points backwards
      flame.position.set(...at);
      const flare = glow(0xff9a30, 1.3);
      flare.position.set(at[0], at[1], at[2] - 0.3);
      flame.visible = false;
      flare.visible = false;
      car.chassis.add(flame, flare);
      return { flame, flare };
    });
    // at night a soft rim light behind the pet and a pool on the road keep it readable
    const rim = glow(0xb9a8ff, 3.4, 0.34);
    rim.position.set(sx, sy + 1.2, sz + 0.3);
    car.chassis.add(rim);
    const lightPool = new T.Mesh(contactGeo, poolMat);
    lightPool.rotation.x = -Math.PI / 2;
    lightPool.position.y = 0.11;
    lightPool.scale.set(1.8, 1.6, 1);
    car.root.add(lightPool);
    const wheelGlow = [-1, 1].map((side) => {
      const s = glow(0xffffff, 1.7, 0.85);
      s.position.set(side * car.rear, 0.4, -1.6);
      s.visible = false;
      car.root.add(s);
      return s;
    });
    const badge = new T.Sprite(new T.SpriteMaterial({ transparent: true, toneMapped: false }));
    badge.scale.set(0.9, 0.9, 1);
    badge.position.y = sy + 3.7;
    badge.visible = false;
    const aura = glow(0xffe14a, 7.5, 0.85);
    aura.position.y = sy + 0.6;
    aura.visible = false;
    const bubble = new T.Mesh(bubbleGeo, bubbleMat);
    bubble.position.y = sy + 0.7;
    bubble.visible = false;
    car.root.add(aura, bubble);
    const orbit = [0, 1, 2].map(() => { const st = new T.Mesh(starGeo, starMat); st.visible = false; return st; });
    car.root.add(badge, ...orbit);
    let marker = null;
    if (k.player) {
      marker = new T.Mesh(markerGeo, markerMat);
      marker.rotation.x = Math.PI;
      marker.position.y = sy + 3.4;
      car.root.add(marker);
    }
    return { ...car, driver, views, face: 1, glance: 0, held: null, flames, rim, pool: lightPool, wheelGlow, badge, orbit, aura, bubble, size: 1, marker, place: 0, acc: 0, seatY: sy, heading: k.heading, steer: 0, player: k.player };
  };

  const pool = (list, count, make) => {
    while (list.length < count) { const m = make(); state.group.add(m); list.push(m); }
    list.forEach((m, i) => { m.visible = i < count; });
  };

  // Per-kart effects from the kart's state; fields a kart does not have count as zero.
  const kartEffects = (k, e, time, step, reduced) => {
    const drifting = (k.drift ?? 0) !== 0 && (k.spin ?? 0) <= 0;
    const sliding = drifting || (k.offTrack && (k.speed ?? 0) > 4);
    const sin = Math.sin(k.heading);
    const cos = Math.cos(k.heading);
    const rear = (side, back) => [k.x + side * cos - back * sin, k.z - side * sin - back * cos];
    const spark = driftSparkColor(driftLevel(k));
    e.wheelGlow.forEach((s, i) => {
      s.visible = drifting;
      if (!drifting) return;
      s.material.color.set(spark);
      s.scale.setScalar(1.3 + driftLevel(k) * 0.4 + (reduced ? 0 : hash(time * 50 + i) * 0.5));
    });
    if (!reduced) {
      e.acc += step;
      const every = 1 / 34;
      while (e.acc >= every) {
        e.acc -= every;
        if (sliding && Math.abs(k.speed ?? 0) > 3) {
          const [x, z] = rear(Math.sign(Math.sin(time * 40)) * e.rear, 1.9);
          smoke.emit({ x, y: 0.4, z, vx: (hash(time * 91 + e.acc) - 0.5) * 2, vy: 0.9, vz: (hash(time * 57 + e.acc) - 0.5) * 2, life: 0.6, size: 1.7, color: k.offTrack ? 0xd2b070 : 0xf0f0fa });
        }
        if (drifting) {
          for (const side of [-e.rear, e.rear]) {
            const [x, z] = rear(side, 1.6);
            sparks.emit({ x, y: 0.3, z, vx: (hash(time * 33 + side) - 0.5) * 9, vy: 2 + hash(time * 71 + side) * 4, vz: (hash(time * 19 - side) - 0.5) * 9, life: 0.32, size: 0.6, color: spark });
          }
        }
        if ((k.boost ?? 0) > 0) {
          const [x, z] = rear((hash(time * 87 + e.acc) - 0.5) * 0.8, 2.8);
          trail.emit({ x, y: e.seatY - 0.2, z, vx: 0, vy: 0.6, vz: 0, life: 0.3, size: 0.8, color: 0xff9a30 });
        }
      }
    }
    e.orbit.forEach((st, i) => {
      const on = !reduced && (k.spin ?? 0) > 0;
      st.visible = on;
      if (!on) return;
      const a = time * 7 + i * 2.094;
      st.position.set(Math.cos(a) * 1.3, e.seatY + 2.7 + Math.sin(a * 2) * 0.12, Math.sin(a) * 1.3);
      st.rotation.y = a * 2;
    });
    const boost = k.boost ?? 0;
    const len = 0.7 + Math.min(1, boost / 1.4) * 1.1;
    const flick = reduced ? 1 : 0.85 + Math.sin(time * 60 + k.index * 3) * 0.15;
    for (const { flame, flare } of e.flames) {
      flame.visible = boost > 0;
      flare.visible = boost > 0;
      flame.children[0].scale.set(1, len * flick, 1);
      flame.children[1].scale.set(0.5, len * 0.65 * flick, 0.5);
    }
    const place = e.player ? 0 : k.place ?? 0; // the player's own place is on the HUD
    if (place !== e.place) {
      e.place = place;
      e.badge.visible = place >= 1 && place <= 4;
      if (e.badge.visible) { e.badge.material.map = placeTexture(place); e.badge.material.needsUpdate = true; }
    }
  };

  // The powers as seen on a kart: the star's rainbow glow, the bubble around it, the size the bolt left it, paint drips.
  const powerEffects = (k, e, time, step, reduced) => {
    e.aura.visible = k.star > 0;
    if (k.star > 0) {
      const hue = reduced ? 0.14 : (time * 1.4) % 1;
      e.aura.material.color.setHSL(hue, 1, 0.6);
      // under two seconds left it pulses, so the end does not come as a surprise
      e.aura.scale.setScalar(k.star < 2 && !reduced ? 6 + Math.sin(time * 18) * 1.4 : 7.5);
      if (!reduced && step > 0) sparks.emit({ x: k.x + (hash(time * 41) - 0.5) * 3.4, y: 0.6 + hash(time * 23) * 3, z: k.z + (hash(time * 67) - 0.5) * 3.4, vy: 3, life: 0.6, size: 0.7, color: [0xffe14a, 0xff7ab8, 0x6fe0ff][Math.floor(hash(time * 13) * 3)] });
    }
    e.bubble.visible = k.bubble > 0;
    if (k.bubble > 0) e.bubble.scale.setScalar(reduced ? 1 : 1 + Math.sin(time * 4) * 0.03);
    const size = k.shrink > 0 ? 0.5 : 1;
    e.size = reduced ? size : e.size + (size - e.size) * Math.min(1, 9 * step);
    e.root.scale.setScalar(e.size);
    if (k.paint > 0 && !e.player && !reduced && step > 0 && hash(time * 31 + k.index) > 0.6) smoke.emit({ x: k.x, y: e.seatY + 2, z: k.z, vx: (hash(time * 91) - 0.5) * 2, vy: 0.5, vz: (hash(time * 57) - 0.5) * 2, life: 0.6, size: 1.6, color: 0xa24bff });
  };

  // Wheels roll and steer, the body leans; all of it read from how the heading changed.
  const GLANCE = 0.9; // seconds
  const pose = (k, e, step, rolling, waiting) => {
    const turned = wrap(k.heading - e.heading);
    e.heading = k.heading;
    // It looks at the player while the lights are red, and for a moment after a boost or a power: the rest of the race it looks at the road.
    if (k.player && k.item && !e.held) e.glance = GLANCE;
    e.held = k.item;
    e.glance = Math.max(0, e.glance - step);
    const looking = waiting || e.glance > 0 || k.finished ? 1 : 0;
    e.face += (looking - e.face) * (1 - Math.exp(-9 * step));
    if (step <= 0 || !rolling) return;
    const target = (k.spin ?? 0) > 0 ? 0 : clamp(-turned / step / 1.6, -1, 1); // +1 = turning right
    e.steer += (target - e.steer) * Math.min(1, 10 * step);
    const pace = clamp((k.speed ?? 0) / 30, -1, 1.5);
    for (const wheel of e.wheels) {
      wheel.mesh.rotation.x += ((k.speed ?? 0) * step) / wheel.radius;
      if (wheel.steers) wheel.pivot.rotation.y = -e.steer * 0.42;
    }
    e.chassis.rotation.z = e.lean * e.steer * Math.min(1, Math.abs(pace));
    e.driver.material.rotation = -e.steer * 0.17 * Math.min(1, Math.abs(pace)); // it leans into the bend
    e.chassis.rotation.x = (k.boost ?? 0) > 0 ? -0.035 : 0;
  };

  // Vehicle art for the select screen: the real model, rendered once per look onto its own canvas.
  const shots = new Map();
  const portrait = (shape, body, trim) => {
    const key = `${shape}:${body}:${trim}`;
    if (shots.has(key)) return shots.get(key);
    const out = doc.createElement('canvas');
    out.width = 360;
    out.height = 220;
    const stage = new T.Scene();
    stage.add(new T.HemisphereLight(0xffffff, 0x8a7ab0, 1.6));
    const key1 = new T.DirectionalLight(0xffffff, 2);
    key1.position.set(4, 7, 5);
    stage.add(key1, garage.build(shape, body, trim).root);
    const eye = new T.PerspectiveCamera(23, out.width / out.height, 0.5, 60);
    eye.position.set(9.2, 4.2, 5.6);
    eye.lookAt(0, 1.05, 0);
    renderer.setSize(out.width, out.height, false);
    applied = '';
    renderer.setClearColor(0x000000, 0);
    renderer.render(stage, eye);
    out.getContext('2d').drawImage(canvas, 0, 0, out.width, out.height);
    shots.set(key, out);
    return out;
  };

  return {
    portrait,
    // The page canvas's backing scale; the 3D view renders at the same density (lower if frames are slow).
    resize(scale) { pageScale = scale; },
    // Draw the state. `reduced` keeps the camera from kicking; dt is real seconds since the last frame.
    render(s, time, dt, reduced) {
      const r = s.race;
      const step = Math.min(0.1, dt || 0);
      const rolling = s.status === 'racing' || s.status === 'finished';
      budget(rolling ? step : 0);
      applySize();
      if (r.trackId !== shownTrack) showTrack(r.trackId);
      bg.copy(scene.background);
      const sig = r.karts.map((k) => `${k.racerId}:${k.vehicle.type}:${Boolean(sheets[k.characterId])}`).join(); // a picture that arrives late takes the place of the drawn driver
      if (sig !== state.signature) {
        for (const e of state.karts.values()) {
          state.group.remove(e.root);
          e.root.traverse((o) => { if (o.isSprite) { if (o === e.driver) o.material.map.dispose(); o.material.dispose(); } });
        }
        state.karts.clear();
        r.karts.forEach((k) => {
          const e = buildKart(k);
          state.karts.set(k.id, e);
          state.group.add(e.root);
        });
        state.signature = sig;
        state.camHeading = r.karts[0].heading;
      }
      for (const k of r.karts) {
        const e = state.karts.get(k.id);
        e.root.position.set(k.x, 0, k.z);
        e.root.rotation.y = k.heading;
        if (e.marker) e.marker.position.y = e.seatY + 3.4 + (reduced ? 0 : Math.sin(time * 4) * 0.18);
        e.root.visible = !(k.invuln > 0 && !k.spin && Math.floor(time * 5) % 2 === 0 && !reduced) || k.player;
        pose(k, e, step, rolling, r.countdown > 1.1);
        kartEffects(k, e, time, rolling ? step : 0, reduced);
        e.rim.visible = dark;
        e.pool.visible = dark && k.player;
        powerEffects(k, e, time, step, reduced);
      }
      // a rival passing close to the camera fades out instead of filling the screen
      for (const k of r.karts) {
        if (k.player) continue;
        const e = state.karts.get(k.id);
        const near = Math.hypot(k.x - camera.position.x, k.z - camera.position.z);
        e.driver.material.opacity = clamp((near - 4.5) / 3.5, 0.35, 1);
        e.badge.visible = e.place >= 1 && near > 17;
        if (near < 5.8) e.root.visible = false;
      }
      if (rolling) {
        smoke.update(step, -1.2);
        sparks.update(step, 14);
        trail.update(step);
      }
      smokeCloud.sync(smoke.list, bg);
      sparkCloud.sync(sparks.list, black);
      trailCloud.sync(trail.list, black);
      pool(state.boxes, r.boxes.length, makeBox);
      r.boxes.forEach((b, i) => {
        const m = state.boxes[i];
        const { prism, face, halo, floor } = m.userData;
        m.visible = b.timer <= 0;
        const bob = reduced ? 0 : Math.sin(time * 2 + i) * 0.22;
        m.position.set(b.x, 0, b.z);
        prism.position.y = 1.7 + bob;
        halo.position.y = 1.7 + bob;
        floor.position.y = 0.12;
        prism.rotation.set(0.5, (reduced ? 0.7 : time * 1.5) + i, 0.6);
        const hue = ((reduced ? 0 : time * 0.25) + i * 0.13) % 1;
        face.material.color.setHSL(hue, 0.9, 0.66);
        halo.material.color.setHSL(hue, 0.9, 0.5);
        floor.material.color.setHSL(hue, 0.9, 0.55);
      });
      const plain = r.shells.filter((sh) => sh.kind !== 'winged');
      const winged = r.shells.filter((sh) => sh.kind === 'winged');
      pool(state.winged, winged.length, () => new T.Mesh(wingedGeo, lit));
      winged.forEach((sh, i) => {
        state.winged[i].position.set(sh.x, 3.4 + (reduced ? 0 : Math.sin(time * 9) * 0.3), sh.z);
        state.winged[i].rotation.set(0, sh.heading, reduced ? 0 : Math.sin(time * 14) * 0.25);
        if (step > 0 && rolling) trail.emit({ x: sh.x, y: 3.3, z: sh.z, life: 0.4, size: 0.9, color: 0x6fb0ff });
      });
      pool(state.shells, plain.length, () => new T.Mesh(shellGeo, lit));
      plain.forEach((sh, i) => {
        state.shells[i].position.set(sh.x, 1, sh.z);
        state.shells[i].rotation.y = time * 14;
        if (step > 0 && rolling) trail.emit({ x: sh.x, y: 0.9, z: sh.z, life: 0.3, size: 0.7, color: 0x6dffa8 });
      });
      pool(state.obstacles, r.obstacles.length, () => { const m = new T.Mesh(peelGeo, lit); m.castShadow = true; return m; });
      r.obstacles.forEach((o, i) => { state.obstacles[i].position.set(o.x, 0.05, o.z); state.obstacles[i].rotation.y = i; });

      const me = r.karts[0];
      state.camHeading += wrap(me.heading - state.camHeading) * Math.min(1, 4 * dt);
      const f = [Math.sin(state.camHeading), Math.cos(state.camHeading)];
      camera.position.set(me.x - f[0] * 10.2, 5.3, me.z - f[1] * 10.2);
      camera.lookAt(me.x + f[0] * 6, 2, me.z + f[1] * 6);
      const targetFov = !reduced && me.boost > 0 ? 72 : 60;
      state.fov += (targetFov - state.fov) * Math.min(1, 5 * dt);
      camera.fov = state.fov;
      camera.updateProjectionMatrix();

      for (const k of r.karts) { // the side of each pet that the camera sees now
        const e = state.karts.get(k.id);
        const { cols, rows } = e.views;
        const view = cols > 1 ? viewOf(k, camera.position, e.face) : 0;
        e.driver.material.map.offset.set((view % cols) / cols, 1 - (Math.floor(view / cols) + 1) / rows);
      }

      // the shadow box travels ahead of the player, snapped to whole texels so edges do not crawl
      const snap = 72 / sun.shadow.mapSize.x;
      const fx = Math.round((me.x + f[0] * 18) / snap) * snap;
      const fz = Math.round((me.z + f[1] * 18) / snap) * snap;
      sun.target.position.set(fx, 0, fz);
      sun.position.set(fx + sunFrom.x, sunFrom.y, fz + sunFrom.z);

      if (!reduced) ground.animate(time);
      scenery?.update(time, camera);
      renderer.render(scene, camera);
    },
  };
}
