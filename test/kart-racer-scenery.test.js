import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archPose, straightSegments, placementsClear, ringPositions, buildScenery } from '../src/game/kart-racer/scenery.js';
import { TRACKS } from '../src/game/kart-racer/tracks.js';

// A straight of 100 units along +x, a quarter-turn-ish bend, then another straight.
function sampleTrack() {
  const points = [];
  let s = 0;
  for (let i = 0; i <= 20; i += 1) { points.push({ x: i * 5, z: 0, tx: 1, tz: 0, nx: 0, nz: -1, s }); s += 5; }
  for (let i = 1; i <= 10; i += 1) {
    const a = (i / 10) * (Math.PI / 2);
    points.push({ x: 100 + Math.sin(a) * 20, z: 20 - Math.cos(a) * 20, tx: Math.cos(a), tz: Math.sin(a), nx: Math.sin(a), nz: -Math.cos(a), s });
    s += 3;
  }
  for (let i = 1; i <= 20; i += 1) { points.push({ x: 120, z: 20 + i * 5, tx: 0, tz: 1, nx: 1, nz: 0, s }); s += 5; }
  return { points, length: s, width: 20 };
}

test('archPose stands on the first sample, faces along the road and spans past both edges', () => {
  const t = sampleTrack();
  const a = archPose(t);
  assert.equal(a.x, 0);
  assert.equal(a.z, 0);
  assert.ok(a.span > t.width);
  // the arch's local x axis (cos yaw, -sin yaw) must be the lateral normal
  assert.ok(Math.abs(Math.cos(a.yaw) - t.points[0].nx) < 1e-9);
  assert.ok(Math.abs(-Math.sin(a.yaw) - t.points[0].nz) < 1e-9);
});

test('straightSegments finds straights at least minLength long and skips the bend', () => {
  const t = sampleTrack();
  const segs = straightSegments(t, 40);
  assert.equal(segs.length, 2);
  assert.deepEqual([segs[0].start, segs[0].end], [0, 20]);
  assert.ok(segs[0].length >= 100);
  assert.ok(segs[1].start >= 30);
  assert.equal(straightSegments(t, 500).length, 0);
});

test('placementsClear rejects an item that is too near a centre sample (including its radius)', () => {
  const pts = [{ x: 0, z: 0 }, { x: 10, z: 0 }];
  assert.equal(placementsClear(pts, [{ x: 0, z: 20 }], 15), true);
  assert.equal(placementsClear(pts, [{ x: 0, z: 14 }], 15), false);
  assert.equal(placementsClear(pts, [{ x: 0, z: 20, r: 6 }], 15), false);
  assert.equal(placementsClear(pts, [], 15), true);
});

test('ringPositions is deterministic, sized, and lies near the radius', () => {
  const a = ringPositions(12, 100, 7);
  const b = ringPositions(12, 100, 7);
  assert.deepEqual(a, b);
  assert.equal(a.length, 12);
  assert.notDeepEqual(a, ringPositions(12, 100, 8));
  for (const p of a) {
    const r = Math.hypot(p.x, p.z);
    assert.ok(r > 85 && r < 115);
  }
});

// A tiny fake three.js: every class is a node that records what happens to it.
function fakeEnv() {
  const made = [];
  const vec = (v = 0) => ({ x: v, y: v, z: v, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; } });
  const classes = {};
  const T = new Proxy({}, {
    get(_, name) {
      if (typeof name !== 'string') return undefined;
      if (/Side$/.test(name) || /Filter$/.test(name) || /Space$/.test(name)) return name;
      classes[name] ??= class {
        constructor(...args) {
          this.kind = name;
          this.args = args;
          this.children = [];
          this.position = vec();
          this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
          this.scale = vec(1);
          this.disposed = false;
          made.push(this);
          return new Proxy(this, {
            get: (o, k) => (k in o || typeof k !== 'string' || k === 'then' ? o[k] : () => undefined),
          });
        }
        add(...c) { this.children.push(...c); }
        remove(c) { this.children = this.children.filter((x) => x !== c); }
        dispose() { this.disposed = true; }
      };
      return classes[name];
    },
  });
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
  const doc = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  return { T, doc, made };
}

test('buildScenery adds objects, follows the camera, and dispose frees everything it made', () => {
  for (const def of TRACKS) {
    const { T, doc, made } = fakeEnv();
    const scene = new T.Scene();
    const s = buildScenery(T, scene, def.track, { ...def.look, kind: def.scenery }, { doc, reduced: false });
    assert.ok(scene.children.length >= 1, def.id);
    const cam = { position: { x: 12, y: 3, z: -40 } };
    s.update(5, cam);
    const dome = made.find((m) => m.kind === 'SphereGeometry');
    assert.ok(dome);
    const owned = made.filter((m) => /(Geometry|Material|Texture)$/.test(m.kind));
    assert.ok(owned.length > 0 && owned.length < 80, `${def.id}: ${owned.length} resources`);
    s.dispose();
    assert.equal(scene.children.length, 0, def.id);
    assert.deepEqual(owned.filter((m) => !m.disposed).map((m) => m.kind), [], def.id);
  }
});

test('buildScenery with reduced motion keeps clouds still; night has a moon and no clouds', () => {
  const day = TRACKS.find((d) => d.scenery !== 'lamps');
  const night = TRACKS.find((d) => d.scenery === 'lamps');
  const count = (def, reduced) => {
    const { T, doc, made } = fakeEnv();
    const sc = new T.Scene();
    const s = buildScenery(T, sc, def.track, { ...def.look, kind: def.scenery }, { doc, reduced });
    const cam = { position: { x: 0, y: 0, z: 0 } };
    const groups = made.filter((m) => m.kind === 'Group');
    s.update(0, cam);
    const before = groups.map((g) => g.rotation.y);
    s.update(100, cam);
    const drifted = groups.filter((g, i) => g.rotation.y !== before[i]).length;
    return { sprites: made.filter((m) => m.kind === 'Sprite').length, drifted };
  };
  assert.equal(count(day, true).drifted, 0);
  assert.ok(count(day, false).drifted > 0);
  assert.ok(count(day, false).sprites >= 4);
  assert.equal(count(night, false).sprites, 1); // the moon only
});
