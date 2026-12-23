// The studio around the model: lights, reflections and camera, shared by the viewer and the renders.
import * as THREE from '../../src/game/vendor/three/three.module.js';
import { createBarbie } from './model.js';

export { THREE, createBarbie };

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
  const key = new THREE.DirectionalLight(0xfff1dd, 2.6); key.position.set(-5.5, 8.5, 7.5);
  const fill = new THREE.DirectionalLight(0xcfdcff, 0.7); fill.position.set(6, 3, 4);
  scene.add(key, fill, new THREE.HemisphereLight(0xdfe8ff, 0x6b5560, 1.1));
  // a room with a window, only to be reflected in the eyes, the nose and the tag
  const room = new THREE.Scene();
  const box = (w, h, d, color, p) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(...p); room.add(m); };
  box(20, 12, 20, 0x2c2630, [0, 0, 0]); box(5, 5, 0.2, 0xffffff, [-5, 4, 9]); box(4, 1.5, 0.2, 0x93a2bd, [6, 2, 9]); box(20, 0.2, 20, 0x2e2630, [0, -5.9, 0]);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture;
  // contact shadow
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const r = g.createRadialGradient(128, 128, 8, 128, 128, 126);
  r.addColorStop(0, 'rgba(45,20,40,0.55)'); r.addColorStop(0.55, 'rgba(45,20,40,0.28)'); r.addColorStop(1, 'rgba(45,20,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002; scene.add(shadow);

  let dog = null;
  return {
    renderer, scene, camera, shadow,
    show(options) {
      if (dog) { scene.remove(dog.group); dog.dispose(); }
      dog = createBarbie(THREE, options);
      scene.add(dog.group);
      const long = options.pose !== 'sit';
      shadow.scale.set(3.1, long ? 5.2 : 3.6, 1); shadow.position.z = long ? 0.1 : -0.05;
      return dog;
    },
    size(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    // turn and rise in radians, around the height `y`
    look({ turn = 0, rise = 0.12, far = 11, y = 1.75 }) {
      camera.position.set(Math.sin(turn) * Math.cos(rise) * far, y + Math.sin(rise) * far, Math.cos(turn) * Math.cos(rise) * far);
      camera.lookAt(0, y, 0);
    },
    draw(t = 0) { dog?.update(t); renderer.render(scene, camera); },
  };
}
