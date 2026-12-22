// Kart Racer 3D view: builds the three.js scene from the rules' state. The vehicle model (`shape`) and the
// racer palette come from the factories; nothing here changes the rules. `T` is the three.js module,
// passed in so this file stays importable in Node.
import { TRACK } from './logic.js';

const hash = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// A flat strip between two lateral offsets of the centre line, one colour per quad.
function ribbon(T, from, to, y, colorAt) {
  const pos = [];
  const col = [];
  const pts = TRACK.points;
  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const c = new T.Color(colorAt(i));
    if (c.r < 0) continue;
    const q = [[a, from], [a, to], [b, to], [a, from], [b, to], [b, from]];
    for (const [p, lat] of q) { pos.push(p.x + p.nx * lat, y, p.z + p.nz * lat); col.push(c.r, c.g, c.b); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
}

function buildTrack(T, scene) {
  const w = TRACK.width / 2;
  const ground = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshLambertMaterial({ color: 0x78d46f }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.1;
  scene.add(ground);
  scene.add(ribbon(T, -w, w, 0, () => 0x5b5b6b));
  scene.add(ribbon(T, -0.3, 0.3, 0.02, (i) => (i % 2 ? 0xffffff : 0x5b5b6b)));
  for (const side of [-1, 1]) scene.add(ribbon(T, side * w, side * (w + 1.6), 0.03, (i) => (Math.floor(i / 2) % 2 ? 0xff3b6b : 0xffffff)));
  // Start line: a checkered strip across the road at sample 0.
  const p = TRACK.points[0];
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 8;
  const c = cv.getContext('2d');
  for (let i = 0; i < 16; i += 1) for (let j = 0; j < 2; j += 1) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 4, j * 4, 4, 4); }
  const tex = new T.CanvasTexture(cv);
  tex.magFilter = T.NearestFilter;
  const line = new T.Mesh(new T.PlaneGeometry(TRACK.width, 3), new T.MeshLambertMaterial({ map: tex }));
  line.rotation.order = 'YXZ'; // flatten first (X), then turn so its width runs along the road's lateral axis (Y)
  line.rotation.set(-Math.PI / 2, Math.atan2(-p.nz, p.nx), 0);
  line.position.set(p.x, 0.05, p.z);
  scene.add(line);
  // Trees (deterministic), kept off the road.
  const trunk = new T.MeshLambertMaterial({ color: 0x8a5a3c });
  const leaf = new T.MeshLambertMaterial({ color: 0x2f9e5b });
  for (let i = 0; i < 90; i += 1) {
    const x = (hash(i) * 2 - 1) * 260;
    const z = (hash(i + 500) * 2 - 1) * 220;
    if (TRACK.points.some((q) => Math.hypot(q.x - x, q.z - z) < TRACK.width + 4)) continue;
    const tree = new T.Group();
    const t = new T.Mesh(new T.CylinderGeometry(0.5, 0.7, 3), trunk);
    t.position.y = 1.5;
    const top = new T.Mesh(new T.ConeGeometry(2.4, 5.5, 8), leaf);
    top.position.y = 5;
    tree.add(t, top);
    tree.position.set(x, 0, z);
    tree.scale.setScalar(0.8 + hash(i + 900) * 0.8);
    scene.add(tree);
  }
}

function buildKart(T, k, isPlayer) {
  const g = new T.Group();
  const add = (geo, color, x, y, z, rot) => {
    const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color }));
    m.position.set(x, y, z);
    if (rot) m.rotation.set(...rot);
    g.add(m);
    return m;
  };
  const body = k.vehicle.model.body;
  const wheel = (x, y, z, r, w) => add(new T.CylinderGeometry(r, r, w, 14), 0x222233, x, y, z, [0, 0, Math.PI / 2]);
  let seat = 1.3;
  if (k.vehicle.model.shape === 'kart') {
    add(new T.BoxGeometry(2.2, 0.7, 3.6), body, 0, 0.75, 0);
    add(new T.BoxGeometry(1.5, 0.5, 1.3), body, 0, 0.7, 2.2);
    for (const x of [-1.25, 1.25]) for (const z of [-1.2, 1.4]) wheel(x, 0.55, z, 0.55, 0.5);
  } else if (k.vehicle.model.shape === 'bike') {
    add(new T.BoxGeometry(0.8, 0.8, 3), body, 0, 1, 0);
    add(new T.BoxGeometry(1.8, 0.2, 0.2), 0x333344, 0, 1.7, 1.2);
    for (const z of [-1.5, 1.6]) wheel(0, 0.7, z, 0.7, 0.35);
    seat = 1.55;
  } else {
    add(new T.BoxGeometry(3.2, 0.5, 4.2), body, 0, 0.75, 0);
    add(new T.SphereGeometry(1, 12, 10), 0xff8fc7, 0, 1.6, -1.5);
    add(new T.SphereGeometry(0.6, 10, 8), 0xffffff, 0, 2.5, -1.5);
    for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) wheel(x, 0.45, z, 0.45, 0.4);
    seat = 1.15;
  }
  const pal = k.palette;
  add(new T.CylinderGeometry(0.5, 0.55, 1, 10), pal.main, 0, seat + 0.6, 0);
  add(new T.SphereGeometry(0.45, 12, 10), pal.skin, 0, seat + 1.45, 0);
  add(new T.SphereGeometry(0.5, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), pal.hair, 0, seat + 1.55, -0.08);
  if (k.racerId === 'barbie') add(new T.SphereGeometry(0.3, 8, 8), pal.hair, 0, seat + 1.3, -0.7); // ponytail
  if (isPlayer) {
    const arrow = add(new T.ConeGeometry(0.55, 1.1, 4), 0xffffff, 0, seat + 3.4, 0, [Math.PI, 0, 0]);
    arrow.userData.marker = true;
  }
  return g;
}

export function createWorld(T, canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(canvas.width, canvas.height, false);
  const scene = new T.Scene();
  scene.background = new T.Color(0x9bdcff);
  scene.fog = new T.Fog(0x9bdcff, 90, 330);
  scene.add(new T.HemisphereLight(0xffffff, 0x88aa77, 1.5));
  const sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.position.set(60, 100, 30);
  scene.add(sun);
  buildTrack(T, scene);
  const camera = new T.PerspectiveCamera(62, canvas.width / canvas.height, 0.5, 500);
  const state = { signature: '', karts: new Map(), group: new T.Group(), boxes: [], shells: [], obstacles: [], camHeading: 0, fov: 62 };
  scene.add(state.group);
  const shellGeo = new T.SphereGeometry(0.9, 10, 8);
  const shellMat = new T.MeshLambertMaterial({ color: 0x3ddc84 });
  const peelGeo = new T.BoxGeometry(1.4, 0.4, 1.4);
  const peelMat = new T.MeshLambertMaterial({ color: 0xffe14a });
  const boxGeo = new T.BoxGeometry(1.8, 1.8, 1.8);
  const pool = (list, count, make) => {
    while (list.length < count) { const m = make(); state.group.add(m); list.push(m); }
    list.forEach((m, i) => { m.visible = i < count; });
  };

  return {
    // Draw the state. `reduced` keeps the camera from kicking; dt is real seconds since the last frame.
    render(s, time, dt, reduced) {
      const r = s.race;
      const sig = r.karts.map((k) => `${k.racerId}:${k.vehicle.type}`).join();
      if (sig !== state.signature) {
        for (const m of state.karts.values()) state.group.remove(m);
        state.karts.clear();
        r.karts.forEach((k) => { const m = buildKart(T, k, k.player); state.karts.set(k.id, m); state.group.add(m); });
        state.signature = sig;
        state.camHeading = r.karts[0].heading;
      }
      for (const k of r.karts) {
        const m = state.karts.get(k.id);
        m.position.set(k.x, 0, k.z);
        m.rotation.y = k.heading;
        m.children.forEach((c) => { if (c.userData.marker) c.position.y = 4.4 + Math.sin(time * 4) * 0.25; });
        m.visible = !(k.invuln > 0 && !k.spin && Math.floor(time * 12) % 2 === 0 && !reduced) || k.player;
      }
      pool(state.boxes, r.boxes.length, () => new T.Mesh(boxGeo, new T.MeshLambertMaterial({ color: 0xffffff })));
      r.boxes.forEach((b, i) => {
        const m = state.boxes[i];
        m.visible = b.timer <= 0;
        m.position.set(b.x, 1.6 + Math.sin(time * 2 + i) * 0.2, b.z);
        m.rotation.y = time * 1.5 + i;
        m.material.color.setHSL((time * 0.4 + i * 0.13) % 1, 0.85, 0.62);
      });
      pool(state.shells, r.shells.length, () => new T.Mesh(shellGeo, shellMat));
      r.shells.forEach((sh, i) => state.shells[i].position.set(sh.x, 1, sh.z));
      pool(state.obstacles, r.obstacles.length, () => new T.Mesh(peelGeo, peelMat));
      r.obstacles.forEach((o, i) => { state.obstacles[i].position.set(o.x, 0.3, o.z); state.obstacles[i].rotation.y = i; });
      const me = r.karts[0];
      state.camHeading += wrap(me.heading - state.camHeading) * Math.min(1, 4 * dt);
      const f = [Math.sin(state.camHeading), Math.cos(state.camHeading)];
      camera.position.set(me.x - f[0] * 11, 5.2, me.z - f[1] * 11);
      camera.lookAt(me.x + f[0] * 6, 1.6, me.z + f[1] * 6);
      const targetFov = !reduced && me.boost > 0 ? 78 : 62;
      state.fov += (targetFov - state.fov) * Math.min(1, 6 * dt);
      camera.fov = state.fov;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
  };
}
