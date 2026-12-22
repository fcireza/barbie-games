// The crystal cave behind Crystal Memory: painted once per backing scale, then blitted (see art.js createBaker).
import { mix, stops, glow, sparkle } from '../dog.js';
import { polygon, paintSky, paintVignette, pseudo, vertical } from '../art.js';

const CRYSTALS = ['#5fd4ff', '#b47bff', '#ff7cc4', '#7af0c8'];

// One faceted shard growing from (x, y) along `angle` (0 = up): lit left face, dark right face, bright edge.
function shard(g, x, y, len, wid, angle, color) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const tip = -len;
  const neck = -len * 0.74;
  polygon(g, [[-wid, 0], [-wid, neck], [0, tip], [-wid * 0.15, neck * 0.92], [-wid * 0.15, 0]], vertical(g, tip, 0, [[0, mix(color, 0.75)], [1, mix(color, -0.15)]]));
  polygon(g, [[-wid * 0.15, 0], [-wid * 0.15, neck * 0.92], [0, tip], [wid, neck], [wid, 0]], vertical(g, tip, 0, [[0, mix(color, 0.25)], [1, mix(color, -0.6)]]));
  g.strokeStyle = mix(color, 0.8, 0.7);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-wid * 0.15, 0);
  g.lineTo(-wid * 0.15, neck * 0.92);
  g.lineTo(0, tip);
  g.stroke();
  g.restore();
}

function cluster(g, x, y, size, seed, flip = false) {
  const color = CRYSTALS[seed % CRYSTALS.length];
  g.save();
  g.translate(x, y);
  if (flip) g.scale(1, -1);
  glow(g, 0, -size * 0.45, size * 1.5, color === '#ff7cc4' ? '255,124,196' : color === '#b47bff' ? '180,123,255' : '95,212,255', 0.34);
  for (const i of [0, 4, 1, 3, 2]) {
    const lean = (i - 2) * 0.32 + (pseudo(seed + i) - 0.5) * 0.16;
    const len = size * (1 - Math.abs(i - 2) * 0.2) * (0.8 + pseudo(seed * 3 + i) * 0.35);
    shard(g, (i - 2) * size * 0.15, 6, len, size * 0.1 * (0.8 + pseudo(seed + i * 9) * 0.5), lean, i % 2 ? mix2(color) : color);
  }
  g.restore();
}
const mix2 = (hex) => CRYSTALS[(CRYSTALS.indexOf(hex) + 1) % CRYSTALS.length];

function rock(g, w, h, { base, height, seed, fill, top }) {
  g.beginPath();
  g.moveTo(0, top ? 0 : h);
  for (let i = 0; i <= 24; i += 1) {
    const u = i / 24;
    const edge = Math.abs(u - 0.5) * 2; // walls close in at the sides, the middle stays open for the board
    const y = height * (0.25 + edge * edge * 0.75) * (0.7 + pseudo(seed + i) * 0.5);
    g.lineTo(u * w, top ? base + y : base - y);
  }
  g.lineTo(w, top ? 0 : h);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

export function paintCave(g, w, h) {
  paintSky(g, w, h, [[0, '#1b1147'], [0.5, '#3a2280'], [1, '#1c1250']]);
  glow(g, w / 2, h * 0.52, w * 0.52, '150,120,255', 0.65);
  glow(g, w * 0.2, h * 0.8, w * 0.3, '95,212,255', 0.35);
  glow(g, w * 0.82, h * 0.75, w * 0.3, '255,124,196', 0.35);
  rock(g, w, h, { base: 0, height: 190, seed: 11, fill: '#2f1d6b', top: true });
  rock(g, w, h, { base: h, height: 190, seed: 23, fill: '#2f1d6b' });
  for (const [x, y, s, seed, up] of [[210, 92, 60, 5, 1], [770, 84, 66, 2, 1], [330, 490, 62, 3], [640, 496, 58, 0]]) cluster(g, x, y, s, seed, Boolean(up));
  rock(g, w, h, { base: 0, height: 128, seed: 31, fill: vertical(g, 0, 150, [[0, '#0e0830'], [1, '#22144f']]), top: true });
  rock(g, w, h, { base: h, height: 120, seed: 47, fill: vertical(g, h - 130, h, [[0, '#22144f'], [1, '#0e0830']]) });
  for (const [x, y, s, seed, up] of [[52, 112, 96, 1, 1], [905, 118, 104, 6, 1], [70, 486, 170, 4], [900, 490, 180, 5], [160, 520, 84, 2], [812, 522, 88, 3]]) cluster(g, x, y, s, seed, Boolean(up));
  for (let i = 0; i < 46; i += 1) sparkle(g, pseudo(i) * w, pseudo(i + 60) * h, 1.5 + pseudo(i + 120) * 4, `rgba(220,235,255,${(0.25 + pseudo(i + 7) * 0.5).toFixed(2)})`);
  paintVignette(g, w, h, '8,3,30', 0.55);
}

// Card back: a deep jewel set in gold.
export function paintBack(g, w, h) {
  const f = g.createLinearGradient(0, 0, w, h);
  g.fillStyle = stops(f, [[0, '#7b4dff'], [0.5, '#4a25b8'], [1, '#c0398f']]);
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const s = Math.min(w, h) * 0.36;
  g.strokeStyle = 'rgba(255,255,255,0.1)';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = -8; i < 16; i += 1) {
    g.moveTo(i * 18, 0);
    g.lineTo(i * 18 + h, h);
    g.moveTo(i * 18 + h, 0);
    g.lineTo(i * 18, h);
  }
  g.stroke();
  glow(g, cx, cy, s * 1.9, '190,225,255', 0.55);
  const ring = (r) => Array.from({ length: 6 }, (_, i) => [cx + Math.sin((i * Math.PI) / 3) * r, cy - Math.cos((i * Math.PI) / 3) * r]);
  const outer = ring(s);
  const inner = ring(s * 0.52);
  const tones = [0.75, 0.3, -0.1, -0.3, 0.05, 0.5];
  for (let i = 0; i < 6; i += 1) polygon(g, [outer[i], outer[(i + 1) % 6], inner[(i + 1) % 6], inner[i]], mix('#6fc8ff', tones[i]));
  polygon(g, inner, mix('#6fc8ff', 0.55));
  polygon(g, outer);
  g.strokeStyle = '#ffe08a';
  g.lineWidth = 3;
  g.stroke();
  sparkle(g, cx - s * 0.25, cy - s * 0.3, s * 0.32, '#ffffff');
}
