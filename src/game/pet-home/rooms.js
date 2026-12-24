// The four furnished rooms and the garden of Casa de Patitas, the room objects and the tub and bed. Every painter runs inside a baker
// (see art.js createBaker): gradients and shadows cost nothing per frame. Original canvas art only.
// Scenery rules: the wall ends at FLOOR_Y; tall furniture stands on that line, behind the pet; the left margin under the needs
// panel holds the low pieces; the walls behind the pet stay mid-toned so a white dog reads.
import { mix, circle, ellipse, stops, glow, heart, sparkle } from '../dog.js';
import { polygon, roundRect, vertical, paintVignette, paintCloud, pseudo, withShadow } from '../art.js';

const TAU = Math.PI * 2;
export const FLOOR_Y = 330;
const VX = 480; // the vanishing point of every floor
const VY = 150;

const atDepth = (x, y) => VX + (x - VX) * ((y - VY) / (540 - VY)); // x of the floor line that leaves the bottom edge at x

const shadow = (g, x, y, rx, ry = rx * 0.16, alpha = 0.28) => ellipse(g, x, y, rx, ry, `rgba(50,15,60,${alpha})`);

function box(g, x, y, w, h, r, fill, stroke = '', line = 2.5) {
  roundRect(g, x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.lineWidth = line;
    g.strokeStyle = stroke;
    g.stroke();
  }
}
const shade = (g, y0, y1, color, up = 0.25, down = -0.2) => vertical(g, y0, y1, [[0, mix(color, up)], [1, mix(color, down)]]);
function path(g, fill, draw, stroke = '', line = 2.5) {
  g.beginPath();
  draw();
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.lineWidth = line;
    g.strokeStyle = stroke;
    g.stroke();
  }
}

// ---- Walls and floors ----

function wall(g, w, top, bottom) {
  g.fillStyle = vertical(g, 0, FLOOR_Y, [[0, top], [1, bottom]]);
  g.fillRect(0, 0, w, FLOOR_Y);
  const ao = g.createLinearGradient(0, FLOOR_Y - 60, 0, FLOOR_Y);
  stops(ao, [[0, 'rgba(60,20,70,0)'], [1, 'rgba(60,20,70,0.18)']]);
  g.fillStyle = ao;
  g.fillRect(0, FLOOR_Y - 60, w, 60);
}

function skirting(g, w, color = '#fff6ee') {
  g.fillStyle = color;
  g.fillRect(0, FLOOR_Y - 14, w, 16);
  g.fillStyle = mix(color, -0.18);
  g.fillRect(0, FLOOR_Y + 2, w, 4);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillRect(0, FLOOR_Y - 14, w, 2);
}

function planks(g, w, h, light, dark) {
  g.fillStyle = vertical(g, FLOOR_Y, h, [[0, dark], [1, light]]);
  g.fillRect(0, FLOOR_Y, w, h - FLOOR_Y);
  const n = 18;
  for (let i = 0; i < n; i += 1) {
    const a = -600 + (i * 2160) / n;
    const b = -600 + ((i + 1) * 2160) / n;
    polygon(g, [[atDepth(a, FLOOR_Y), FLOOR_Y], [atDepth(b, FLOOR_Y), FLOOR_Y], [atDepth(b, h), h], [atDepth(a, h), h]], i % 2 ? 'rgba(255,220,180,0.14)' : 'rgba(90,40,10,0.07)');
    g.strokeStyle = 'rgba(90,40,10,0.28)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(atDepth(a, FLOOR_Y), FLOOR_Y);
    g.lineTo(atDepth(a, h), h);
    const y = FLOOR_Y + 20 + pseudo(i + 3) * 150;
    g.moveTo(atDepth(a, y), y);
    g.lineTo(atDepth(b, y), y);
    g.stroke();
  }
}

function tiles(g, w, h, a, b) {
  g.fillStyle = a;
  g.fillRect(0, FLOOR_Y, w, h - FLOOR_Y);
  const rows = [FLOOR_Y, 346, 366, 392, 424, 466, 520, h + 60];
  const n = 26;
  for (let r = 0; r < rows.length - 1; r += 1) {
    for (let i = 0; i < n; i += 1) {
      if ((r + i) % 2) continue;
      const x0 = -900 + i * 108;
      polygon(g, [[atDepth(x0, rows[r]), rows[r]], [atDepth(x0 + 108, rows[r]), rows[r]], [atDepth(x0 + 108, rows[r + 1]), rows[r + 1]], [atDepth(x0, rows[r + 1]), rows[r + 1]]], b);
    }
  }
  const sheen = g.createLinearGradient(0, FLOOR_Y, 0, h);
  stops(sheen, [[0, 'rgba(60,20,80,0.22)'], [0.4, 'rgba(255,255,255,0.06)'], [1, 'rgba(255,255,255,0.16)']]);
  g.fillStyle = sheen;
  g.fillRect(0, FLOOR_Y, w, h - FLOOR_Y);
}

// A rug lying on the floor: an ellipse with a fringe and two rings.
function rug(g, cx, cy, rx, ry, color, ring) {
  shadow(g, cx, cy + 4, rx + 6, ry + 4, 0.16);
  g.strokeStyle = mix(color, 0.5);
  g.lineWidth = 2;
  for (let i = 0; i < 70; i += 1) {
    const a = (i / 70) * TAU;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    g.lineTo(cx + Math.cos(a) * (rx + 9), cy + Math.sin(a) * (ry + 4));
    g.stroke();
  }
  ellipse(g, cx, cy, rx, ry, color);
  ellipse(g, cx, cy, rx * 0.84, ry * 0.82, ring);
  ellipse(g, cx, cy, rx * 0.76, ry * 0.72, color);
  ellipse(g, cx, cy, rx * 0.42, ry * 0.4, mix(color, 0.22));
}

// ---- Window: sky, outside view, frame, sill and curtains ----
function windowView(g, x, y, w, h, { night = false, curtains = '' } = {}) {
  g.save();
  roundRect(g, x, y, w, h, 10);
  g.clip();
  g.fillStyle = vertical(g, y, y + h, night ? [[0, '#0b1150'], [1, '#48368f']] : [[0, '#6fc6ff'], [1, '#e8fbff']]);
  g.fillRect(x, y, w, h);
  if (night) {
    for (let i = 0; i < 22; i += 1) sparkle(g, x + pseudo(i) * w, y + pseudo(i + 30) * h * 0.75, 1.5 + pseudo(i + 9) * 2.5, '#f4f6ff');
    const mx = x + w * 0.66;
    const my = y + h * 0.3;
    glow(g, mx, my, w * 0.45, '255,244,180', 0.6);
    circle(g, mx, my, w * 0.15, '#fff3b0');
    for (const [dx, dy, r] of [[-0.05, -0.03, 0.035], [0.05, 0.05, 0.025], [0.04, -0.07, 0.018]]) circle(g, mx + dx * w, my + dy * w, r * w, '#e8d98e');
  } else {
    glow(g, x + w * 0.78, y + h * 0.2, w * 0.4, '255,240,170', 0.8);
    circle(g, x + w * 0.78, y + h * 0.2, w * 0.09, '#ffe37a');
    paintCloud(g, x + w * 0.3, y + h * 0.3, w * 0.16, { seed: 4 });
  }
  const hill = (base, amp, fill) => path(g, fill, () => {
    g.moveTo(x, y + h);
    g.lineTo(x, y + h * base);
    g.quadraticCurveTo(x + w * 0.3, y + h * (base - amp), x + w * 0.55, y + h * base);
    g.quadraticCurveTo(x + w * 0.82, y + h * (base + amp), x + w, y + h * (base - amp * 0.6));
    g.lineTo(x + w, y + h);
  });
  hill(0.72, 0.16, night ? '#2c2a72' : '#8fd97a');
  hill(0.86, 0.09, night ? '#1d1b58' : '#4fb865');
  if (!night) {
    circle(g, x + w * 0.2, y + h * 0.66, w * 0.09, '#3d9a52');
    g.fillStyle = '#8a5a34';
    g.fillRect(x + w * 0.19, y + h * 0.7, 4, h * 0.12);
  }
  polygon(g, [[x + w * 0.1, y], [x + w * 0.3, y], [x + w * 0.02, y + h], [x - w * 0.18, y + h]], 'rgba(255,255,255,0.16)');
  g.restore();
  g.lineWidth = 9;
  g.strokeStyle = '#fff8f0';
  roundRect(g, x, y, w, h, 10);
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(110,60,90,0.45)';
  roundRect(g, x - 5, y - 5, w + 10, h + 10, 14);
  g.stroke();
  g.fillStyle = '#fff8f0';
  g.fillRect(x + w / 2 - 3, y, 6, h);
  g.fillRect(x, y + h * 0.56 - 3, w, 6);
  box(g, x - 12, y + h + 2, w + 24, 11, 4, shade(g, y + h, y + h + 13, '#fff0e4', 0.4, -0.2));
  if (curtains) {
    for (const s of [-1, 1]) {
      const edge = s < 0 ? x - 18 : x + w + 18;
      withShadow(g, { blur: 8, dy: 4 }, () => path(g, curtains, () => {
        g.moveTo(edge, y - 12);
        g.lineTo(edge - s * w * 0.3, y - 12);
        g.quadraticCurveTo(edge - s * w * 0.24, y + h * 0.45, edge - s * w * 0.06, y + h * 0.62);
        g.quadraticCurveTo(edge - s * w * 0.22, y + h * 0.85, edge - s * w * 0.2, y + h + 22);
        g.lineTo(edge + s * 4, y + h + 22);
      }));
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = 3;
      for (const k of [0.07, 0.15]) {
        g.beginPath();
        g.moveTo(edge - s * w * k, y - 8);
        g.quadraticCurveTo(edge - s * w * k, y + h * 0.4, edge - s * w * 0.05, y + h * 0.6);
        g.stroke();
      }
      box(g, edge - s * w * 0.12 - 9, y + h * 0.58, 18, 9, 4, '#ffd566');
    }
    box(g, x - 26, y - 18, w + 52, 8, 4, '#c98f2e');
    for (const cx of [x - 28, x + w + 28]) circle(g, cx, y - 14, 7, '#ffd566');
  }
}

// The light a window throws on the floor.
function lightPatch(g, x, w, rgb, alpha) {
  const f = g.createLinearGradient(x, FLOOR_Y, x - 110, 520);
  stops(f, [[0, `rgba(${rgb},${alpha})`], [1, `rgba(${rgb},0)`]]);
  polygon(g, [[x, FLOOR_Y + 8], [x + w * 0.46, FLOOR_Y + 8], [x + w * 0.46 - 70, 520], [x - 150, 520]], f);
  polygon(g, [[x + w * 0.54, FLOOR_Y + 8], [x + w, FLOOR_Y + 8], [x + w - 70, 520], [x + w * 0.54 - 90, 520]], f);
}

// ---- Furniture ----

function frameArt(g, x, y, w, h, kind) {
  withShadow(g, { blur: 8, dy: 5 }, () => box(g, x, y, w, h, 5, '#c98f2e'));
  box(g, x + 4, y + 4, w - 8, h - 8, 2, '#fff3f8');
  if (kind === 'heart') heart(g, x + w / 2, y + h / 2, Math.min(w, h) * 0.24, '#e0218a');
  else if (kind === 'paw') paw(g, x + w / 2, y + h / 2 + 3, Math.min(w, h) * 0.18, '#8a4fc0');
  else {
    g.fillStyle = vertical(g, y, y + h, [[0, '#9fd8ff'], [1, '#e8f8ff']]);
    g.fillRect(x + 6, y + 6, w - 12, h - 12);
    circle(g, x + w * 0.68, y + h * 0.34, h * 0.1, '#ffd23f');
    polygon(g, [[x + 6, y + h - 6], [x + w * 0.4, y + h * 0.45], [x + w * 0.7, y + h - 6]], '#4fb865');
    polygon(g, [[x + w * 0.45, y + h - 6], [x + w * 0.72, y + h * 0.6], [x + w - 6, y + h - 6]], '#3d9a52');
  }
}

function paw(g, x, y, r, color) {
  ellipse(g, x, y + r * 0.2, r, r * 0.8, color);
  for (const [dx, dy] of [[-1.1, -0.75], [-0.4, -1.35], [0.4, -1.35], [1.1, -0.75]]) circle(g, x + dx * r, y + dy * r, r * 0.36, color);
}

function potPlant(g, x, foot, s, pot = '#e07a5f') {
  shadow(g, x, foot, 36 * s, 8 * s);
  const leaf = (dx, dy, rx, ry, rot, color) => {
    ellipse(g, x + dx * s, foot + dy * s, rx * s, ry * s, color, rot);
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x + dx * s - Math.sin(rot) * -ry * s * 0.8, foot + dy * s + Math.cos(rot) * ry * s * 0.8);
    g.lineTo(x + dx * s + Math.sin(rot) * ry * s * 0.8, foot + dy * s - Math.cos(rot) * ry * s * 0.8);
    g.stroke();
  };
  for (const [dx, dy, rot, c] of [[-26, -66, -0.9, '#2f8a52'], [26, -70, 0.9, '#3b9d5c'], [-16, -92, -0.45, '#48b06a'], [17, -96, 0.45, '#2f8a52'], [0, -108, 0, '#57c077'], [-22, -48, -1.3, '#48b06a'], [23, -50, 1.3, '#57c077'], [0, -74, 0.1, '#3b9d5c']]) leaf(dx, dy, 11, 28, rot, c);
  path(g, shade(g, foot - 44 * s, foot, pot, 0.2, -0.25), () => {
    g.moveTo(x - 27 * s, foot - 42 * s);
    g.lineTo(x + 27 * s, foot - 42 * s);
    g.lineTo(x + 19 * s, foot);
    g.lineTo(x - 19 * s, foot);
  });
  box(g, x - 31 * s, foot - 48 * s, 62 * s, 11 * s, 4 * s, shade(g, foot - 48 * s, foot - 37 * s, pot, 0.35, -0.05));
}

function sofa(g, cx, foot) {
  const color = '#2f9c9a';
  const w = 370;
  const x = cx - w / 2;
  shadow(g, cx, foot + 6, w * 0.55, 16, 0.3);
  for (const lx of [x + 24, x + w - 40]) polygon(g, [[lx, foot - 12], [lx + 16, foot - 12], [lx + 12, foot + 8], [lx + 4, foot + 8]], '#6b3a20');
  withShadow(g, { blur: 12, dy: 5 }, () => box(g, x + 22, foot - 112, w - 44, 80, 26, shade(g, foot - 112, foot - 32, color)));
  for (let i = 0; i < 2; i += 1) {
    const bx = x + 36 + i * ((w - 72) / 2);
    box(g, bx, foot - 102, (w - 80) / 2, 62, 16, shade(g, foot - 102, foot - 40, color, 0.3, -0.05), 'rgba(10,50,60,0.25)');
    circle(g, bx + (w - 80) / 4, foot - 70, 3.5, 'rgba(10,50,60,0.45)');
  }
  box(g, x + 14, foot - 52, w - 28, 44, 10, shade(g, foot - 52, foot - 8, color, 0.12, -0.3));
  box(g, x + 30, foot - 56, w - 60, 20, 9, shade(g, foot - 56, foot - 36, color, 0.45, 0.05), 'rgba(10,50,60,0.3)');
  for (const ax of [x, x + w - 46]) {
    box(g, ax, foot - 72, 46, 66, 20, shade(g, foot - 72, foot - 6, color, 0.28, -0.28));
    ellipse(g, ax + 23, foot - 62, 16, 6, 'rgba(255,255,255,0.25)');
  }
  for (const [px, c] of [[x + 62, '#ffcf4a'], [x + w - 100, '#ff7cb0']]) {
    g.save();
    g.translate(px + 19, foot - 68);
    g.rotate(px < cx ? -0.2 : 0.2);
    box(g, -20, -20, 40, 38, 11, shade(g, -20, 18, c), mix(c, -0.35));
    heart(g, 0, -1, 7, '#ffffff');
    g.restore();
  }
}

function bookcase(g, x, foot, w, h, rows, wood = '#a8663a') {
  shadow(g, x + w / 2, foot + 3, w * 0.62, 10);
  withShadow(g, { blur: 10, dy: 4 }, () => box(g, x, foot - h, w, h, 6, shade(g, foot - h, foot, wood)));
  box(g, x - 5, foot - h - 7, w + 10, 10, 3, mix(wood, 0.3));
  const rh = (h - 10) / rows;
  for (let r = 0; r < rows; r += 1) {
    const y = foot - h + 6 + r * rh;
    g.fillStyle = mix(wood, -0.45);
    g.fillRect(x + 6, y, w - 12, rh - 6);
    let bx = x + 9;
    let i = 0;
    while (bx < x + w - 20) {
      const bw = 7 + pseudo(r * 13 + i) * 8;
      const bh = (rh - 8) * (0.65 + pseudo(r * 7 + i + 2) * 0.32);
      const c = ['#ff7cb0', '#6fc8ff', '#ffd566', '#8ee0a0', '#c79bff', '#ff9a6a'][(i + r * 2) % 6];
      g.fillStyle = c;
      g.fillRect(bx, y + rh - 6 - bh, bw, bh);
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.fillRect(bx + 1, y + rh - 6 - bh + 4, bw - 2, 2);
      bx += bw + 1.5;
      i += 1;
    }
    g.fillStyle = mix(wood, 0.25);
    g.fillRect(x + 4, y + rh - 6, w - 8, 4);
  }
}

function floorLamp(g, x, foot, h) {
  shadow(g, x, foot, 24, 6);
  g.strokeStyle = '#8a6a4a';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(x, foot - 4);
  g.lineTo(x, foot - h + 34);
  g.stroke();
  ellipse(g, x, foot - 2, 22, 6, '#6b4a30');
  glow(g, x, foot - h + 34, 80, '255,220,140', 0.55);
  path(g, shade(g, foot - h, foot - h + 40, '#ffd9a0', 0.4, -0.1), () => {
    g.moveTo(x - 18, foot - h);
    g.lineTo(x + 18, foot - h);
    g.lineTo(x + 30, foot - h + 38);
    g.lineTo(x - 30, foot - h + 38);
  }, '#c98a4b');
}

function toys(g, x, foot) {
  shadow(g, x + 52, foot + 2, 82, 12);
  box(g, x, foot - 62, 104, 62, 8, shade(g, foot - 62, foot, '#ff8fbc'), '#b2336f');
  box(g, x - 4, foot - 72, 112, 14, 6, shade(g, foot - 72, foot - 58, '#ffd566'), '#b98a1c');
  paw(g, x + 52, foot - 28, 11, '#ffffff');
  circle(g, x + 24, foot - 80, 15, '#6fc8ff');
  ellipse(g, x + 19, foot - 86, 5, 3, '#ffffff', -0.5);
  // a teddy peeking out
  for (const dx of [-13, 13]) circle(g, x + 70 + dx, foot - 102, 7, '#a96a38');
  circle(g, x + 70, foot - 89, 18, '#c98a4b');
  ellipse(g, x + 70, foot - 83, 8, 6, '#f1d1a4');
  for (const dx of [-7, 7]) circle(g, x + 70 + dx, foot - 93, 2.3, '#3a2a4a');
  circle(g, x + 70, foot - 85, 2.6, '#3a2a4a');
  for (const [dx, c, ch] of [[116, '#8ee0a0', 'A'], [142, '#c79bff', 'B']]) {
    box(g, x + dx, foot - 24, 24, 24, 4, shade(g, foot - 24, foot, c), mix(c, -0.35));
    g.fillStyle = '#ffffff';
    g.font = '800 15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ch, x + dx + 12, foot - 11);
  }
}

// ---- The rooms ----

function paintSala(g, w, h) {
  wall(g, w, '#d886b4', '#eea9c4');
  for (let x = 24; x < w; x += 58) {
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(x, 0, 16, FLOOR_Y);
    for (let y = 30 + ((x / 58) % 2) * 30; y < FLOOR_Y - 30; y += 64) heart(g, x + 37, y, 4.5, 'rgba(255,240,248,0.45)');
  }
  skirting(g, w);
  planks(g, w, h, '#d89a64', '#a86c44');
  windowView(g, 806, 100, 120, 130, { curtains: '#8a4fb8' });
  lightPatch(g, 806, 130, '255,244,200', 0.45);
  frameArt(g, 545, 106, 76, 62, 'view');
  frameArt(g, 640, 130, 50, 58, 'paw');
  frameArt(g, 322, 118, 52, 48, 'heart');
  rug(g, 540, 438, 265, 66, '#c4568f', '#ffe0a8');
  floorLamp(g, 758, 342, 190);
  sofa(g, 530, 350);
  potPlant(g, 310, 356, 1.05);
  // side table under the window with a mug and a vase
  shadow(g, 866, 356, 58, 9);
  for (const x of [826, 900]) box(g, x, 300, 7, 56, 3, '#7a4526');
  box(g, 814, 290, 104, 14, 5, shade(g, 290, 304, '#b8744a'));
  box(g, 836, 264, 20, 27, 8, shade(g, 264, 291, '#6fc8ff'), '#3a80b0');
  for (const [dx, dy, c] of [[-9, -18, '#ff7cb0'], [3, -26, '#ffd566'], [12, -15, '#ffffff']]) {
    g.strokeStyle = '#3b9d5c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(846, 266);
    g.lineTo(846 + dx, 264 + dy);
    g.stroke();
    circle(g, 846 + dx, 264 + dy, 6, c);
    circle(g, 846 + dx, 264 + dy, 2.2, '#ffb000');
  }
  box(g, 874, 274, 22, 17, 4, '#fff1d6', '#c98a4b');
  bookcase(g, 34, 452, 128, 150, 3);
  potPlant(g, 222, 468, 0.82, '#8a4fb8');
  paintVignette(g, w, h, '70,10,50', 0.3);
}

function paintCocina(g, w, h) {
  wall(g, w, '#ffc765', '#ffe09a');
  // tiled backsplash
  g.fillStyle = '#f7f3ea';
  g.fillRect(0, 196, w, 70);
  for (let row = 0; row < 3; row += 1) {
    for (let col = -1; col < 26; col += 1) {
      const x = col * 40 + (row % 2) * 20;
      box(g, x + 1.5, 197 + row * 23, 37, 20, 3, (row + col) % 5 === 0 ? '#7cc6c0' : (row * 3 + col) % 7 === 0 ? '#ff9d8a' : '#fffdf6');
    }
  }
  skirting(g, w, '#e8d6c0');
  tiles(g, w, h, '#f2e8d8', '#c2564f');
  windowView(g, 468, 96, 132, 124, {});
  lightPatch(g, 468, 140, '255,250,215', 0.5);
  // hanging rail with copper pots and a ladle
  box(g, 630, 98, 140, 6, 3, '#8a5a34');
  for (const [x, len, r, c] of [[652, 20, 22, '#c96a3a'], [705, 34, 18, '#4f9f9a'], [748, 18, 14, '#c96a3a']]) {
    g.strokeStyle = '#5a3a22';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(x, 102);
    g.lineTo(x, 104 + len);
    g.stroke();
    box(g, x - 3.5, 104 + len - 4, 7, 16, 3, '#5a3a22');
    withShadow(g, { blur: 6, dy: 4 }, () => circle(g, x, 118 + len + r * 0.6, r, mix(c, -0.25)));
    circle(g, x, 118 + len + r * 0.6, r * 0.78, c);
    ellipse(g, x - r * 0.3, 118 + len + r * 0.3, r * 0.25, r * 0.14, 'rgba(255,255,255,0.65)', -0.6);
  }
  // shelf with jars, left of the window
  box(g, 296, 150, 140, 8, 3, '#8a5a34');
  for (const [x, hh, c] of [[304, 34, '#d99a5a'], [338, 44, '#ff8fa8'], [372, 30, '#8ee0a0'], [404, 38, '#ffd566']]) {
    box(g, x, 150 - hh, 26, hh, 7, 'rgba(255,255,255,0.75)', 'rgba(110,70,40,0.6)');
    box(g, x + 3, 150 - hh * 0.65, 20, hh * 0.65 - 3, 5, c);
    box(g, x + 2, 150 - hh - 5, 22, 7, 2, '#8a5a34');
  }
  // lower cabinets and counter
  shadow(g, 430, 356, 460, 10, 0.25);
  box(g, -6, 264, 850, 88, 4, shade(g, 264, 352, '#4f9f9a', 0.1, -0.22));
  for (let x = 4; x < 830; x += 104) {
    box(g, x + 4, 278, 94, 66, 6, shade(g, 278, 344, '#63b3ac', 0.15, -0.12), 'rgba(10,60,60,0.35)');
    box(g, x + 14, 288, 74, 46, 4, '', 'rgba(255,255,255,0.3)', 2);
    box(g, x + 36, 283, 30, 6, 3, '#ffe0a0', '#a87a2c', 1.5);
  }
  box(g, -6, 254, 858, 16, 4, shade(g, 254, 270, '#a8663a', 0.4, -0.15));
  // oven window and a simmering pot
  box(g, 634, 278, 112, 70, 7, '#d9dfea', '#76809a');
  box(g, 646, 296, 88, 42, 6, '#3a2a3a', '#76809a');
  glow(g, 690, 322, 34, '255,150,60', 0.8);
  for (const x of [654, 690, 726]) circle(g, x, 287, 4.5, '#5a6078');
  box(g, 656, 222, 66, 34, 8, shade(g, 222, 256, '#d9465f', 0.3, -0.2), '#8c2038');
  box(g, 650, 216, 78, 9, 4, '#f0d0d6', '#8c2038');
  circle(g, 689, 212, 5, '#8c2038');
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 3;
  for (const x of [674, 700]) {
    g.beginPath();
    g.moveTo(x, 204);
    g.bezierCurveTo(x - 10, 190, x + 10, 184, x, 168);
    g.stroke();
  }
  // fruit bowl
  for (const [x, y, c] of [[532, 238, '#ff5d73'], [552, 232, '#ffd23f'], [572, 239, '#7ccf5b']]) circle(g, x, y, 12, c);
  path(g, shade(g, 240, 256, '#fff6ee', 0.3, -0.2), () => {
    g.moveTo(514, 240);
    g.lineTo(590, 240);
    g.quadraticCurveTo(552, 270, 514, 240);
  }, '#a98bb0', 2);
  // the fridge
  shadow(g, 896, 360, 64, 10);
  withShadow(g, { blur: 12, dy: 5 }, () => box(g, 848, 120, 100, 238, 18, vertical(g, 120, 358, [[0, '#f4fbff'], [1, '#a9cfe6']]), '#5f8fb0', 3));
  g.fillStyle = '#5f8fb0';
  g.fillRect(850, 206, 96, 3);
  for (const [y, hh] of [[150, 44], [222, 70]]) box(g, 862, y, 8, hh, 4, '#6b8aa8');
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillRect(932, 134, 6, 200);
  heart(g, 906, 162, 9, '#e0218a');
  paw(g, 912, 250, 8, '#8a4fc0');
  box(g, 890, 186, 24, 16, 3, '#ffd566');
  // a stool and a sack of kibble in the left corner
  shadow(g, 86, 462, 60, 10);
  path(g, shade(g, 340, 460, '#d9a066', 0.2, -0.3), () => {
    g.moveTo(48, 356);
    g.quadraticCurveTo(86, 342, 124, 356);
    g.lineTo(136, 460);
    g.lineTo(36, 460);
  }, '#8d5a28');
  box(g, 50, 388, 72, 46, 8, '#fff1d6', '#8d5a28', 2);
  paw(g, 86, 416, 11, '#c2564f');
  potPlant(g, 206, 466, 0.75);
  paintVignette(g, w, h, '90,40,10', 0.28);
}

function paintBano(g, w, h) {
  wall(g, w, '#3fa9c4', '#7fd0dc');
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 22; col += 1) {
      const x = col * 46;
      const y = row * 42 - 6;
      const band = row === 4;
      box(g, x + 2, y + 2, 42, 38, 6, band ? (col % 2 ? '#ffffff' : '#2b7f9c') : 'rgba(255,255,255,0.16)');
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x + 7, y + 6, 16, 3);
    }
  }
  skirting(g, w, '#eafaff');
  tiles(g, w, h, '#e6f6fa', '#6fb8cc');
  // porthole window with an outside view
  g.save();
  g.beginPath();
  g.arc(894, 140, 42, 0, TAU);
  g.clip();
  windowView(g, 846, 92, 96, 96, {});
  g.restore();
  g.lineWidth = 10;
  g.strokeStyle = '#fff8f0';
  g.beginPath();
  g.arc(894, 140, 46, 0, TAU);
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#c98f2e';
  g.beginPath();
  g.arc(894, 140, 52, 0, TAU);
  g.stroke();
  lightPatch(g, 850, 100, '255,255,230', 0.4);
  // mirror, light and vanity
  glow(g, 746, 100, 70, '255,240,190', 0.8);
  box(g, 712, 92, 68, 10, 5, '#ffe9a8', '#c98f2e');
  withShadow(g, { blur: 10, dy: 5 }, () => ellipse(g, 746, 172, 54, 66, '#e2a93a'));
  ellipse(g, 746, 172, 46, 58, vertical(g, 114, 230, [[0, '#e9fbff'], [1, '#9fd4e6']]));
  g.save();
  g.beginPath();
  g.ellipse(746, 172, 46, 58, 0, 0, TAU);
  g.clip();
  polygon(g, [[720, 114], [744, 114], [704, 210], [690, 190]], 'rgba(255,255,255,0.75)');
  polygon(g, [[756, 114], [766, 114], [724, 232], [716, 228]], 'rgba(255,255,255,0.55)');
  g.restore();
  shadow(g, 746, 358, 66, 9);
  box(g, 694, 276, 104, 80, 8, shade(g, 276, 356, '#b8744a'), '#7a4526');
  for (const x of [702, 750]) box(g, x, 292, 42, 54, 5, '', 'rgba(255,225,190,0.55)', 2);
  for (const x of [738, 754]) circle(g, x, 320, 3.5, '#ffd566');
  box(g, 684, 260, 124, 20, 9, shade(g, 260, 280, '#ffffff', 0, -0.16), '#7fa8bc', 2);
  g.strokeStyle = '#8fa0b8';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(746, 260);
  g.quadraticCurveTo(746, 240, 762, 244);
  g.stroke();
  for (const [x, c, hh] of [[700, '#ff7cb0', 26], [720, '#c79bff', 20], [784, '#8ee0a0', 24]]) {
    box(g, x, 260 - hh, 14, hh, 5, shade(g, 260 - hh, 260, c), mix(c, -0.35), 1.5);
    box(g, x + 4, 260 - hh - 6, 6, 7, 2, '#ffffff');
  }
  // towel rail with two towels
  box(g, 296, 132, 120, 7, 3, '#e2a93a');
  for (const x of [300, 412]) circle(g, x, 135, 7, '#ffd566');
  for (const [x, c, hh] of [[308, '#ff8fbc', 104], [360, '#ffd566', 86]]) {
    withShadow(g, { blur: 8, dy: 4 }, () => box(g, x, 134, 46, hh, 8, shade(g, 134, 134 + hh, c, 0.3, -0.12)));
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillRect(x, 134 + hh - 26, 46, 7);
    g.fillRect(x, 134 + hh - 14, 46, 3);
  }
  rug(g, 540, 448, 205, 46, '#ff9ec8', '#fff1f8');
  // low cabinet with rolled towels and bottles, and a laundry basket
  shadow(g, 98, 458, 84, 11);
  box(g, 34, 362, 128, 94, 8, shade(g, 362, 456, '#fdfdff', 0, -0.18), '#7fa8bc');
  g.fillStyle = '#7fa8bc';
  g.fillRect(40, 408, 116, 4);
  for (const [x, y, c] of [[60, 394, '#ff8fbc'], [96, 394, '#8fd6ff'], [78, 440, '#ffd566'], [120, 440, '#c79bff']]) {
    circle(g, x + 4, y - 2, 15, c);
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(x + 4, y - 2, 8, 0, 5);
    g.stroke();
  }
  for (const [x, c, hh] of [[46, '#ff7cb0', 34], [70, '#6fc8ff', 46], [94, '#8ee0a0', 28]]) {
    box(g, x, 360 - hh, 19, hh, 7, shade(g, 360 - hh, 360, c), mix(c, -0.35), 1.5);
    box(g, x + 5, 360 - hh - 8, 9, 9, 2, '#ffffff', '#7fa8bc', 1.5);
  }
  shadow(g, 220, 466, 40, 8);
  path(g, shade(g, 404, 464, '#d9a066', 0.2, -0.25), () => {
    g.moveTo(186, 408);
    g.lineTo(254, 408);
    g.lineTo(244, 464);
    g.lineTo(196, 464);
  }, '#8d5a28');
  g.strokeStyle = 'rgba(100,60,20,0.5)';
  g.lineWidth = 2;
  for (let y = 420; y < 460; y += 11) {
    g.beginPath();
    g.moveTo(190, y);
    g.lineTo(250, y);
    g.stroke();
  }
  ellipse(g, 214, 406, 26, 11, '#ffffff');
  ellipse(g, 234, 404, 16, 9, '#ff8fbc');
  paintVignette(g, w, h, '5,45,75', 0.3);
}

function paintDormitorio(g, w, h) {
  wall(g, w, '#3d3182', '#7a5fb8');
  for (let row = 0; row < 6; row += 1) {
    for (let col = 0; col < 14; col += 1) {
      const x = 20 + col * 74 + (row % 2) * 37;
      const y = 26 + row * 50;
      if ((row + col) % 3 === 0) {
        circle(g, x, y, 7, 'rgba(255,240,190,0.28)');
        circle(g, x + 3.5, y - 2, 6, '#55429a');
      } else sparkle(g, x, y, 5, 'rgba(255,240,200,0.35)');
    }
  }
  skirting(g, w, '#e9d8ff');
  planks(g, w, h, '#a8764e', '#6e4634');
  windowView(g, 786, 110, 128, 138, { night: true, curtains: '#d9569a' });
  lightPatch(g, 786, 140, '190,205,255', 0.34);
  rug(g, 540, 440, 250, 62, '#6a52b8', '#ffd9ee');
  // headboard and the canopy over it
  withShadow(g, { blur: 14, dy: 6 }, () => path(g, shade(g, 214, 346, '#f08fc0', 0.3, -0.15), () => {
    g.moveTo(388, 348);
    g.lineTo(388, 268);
    g.bezierCurveTo(398, 196, 662, 196, 672, 268);
    g.lineTo(672, 348);
  }, '#ffd566', 4));
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 7 - (row === 0 ? 2 : 0); col += 1) circle(g, 414 + col * 39 + (row === 0 ? 39 : 0), 250 + row * 34, 3.5, '#ffd9ee');
  for (const s of [-1, 1]) {
    const x = 530 + s * 188;
    box(g, x - 4, 118, 8, 232, 3, '#c98f2e');
    circle(g, x, 116, 8, '#ffd566');
    withShadow(g, { blur: 8, dy: 4 }, () => path(g, shade(g, 90, 350, '#e8a6d8', 0.2, -0.28), () => {
      g.moveTo(530, 98);
      g.quadraticCurveTo(530 + s * 150, 108, x + s * 16, 170);
      g.quadraticCurveTo(x + s * 2, 240, x + s * 6, 262);
      g.quadraticCurveTo(x + s * 34, 300, x + s * 36, 352);
      g.lineTo(x - s * 14, 350);
      g.quadraticCurveTo(x - s * 10, 296, x - s * 6, 262);
      g.quadraticCurveTo(x - s * 14, 150, 530, 122);
    }));
    box(g, x - 12, 256, 24, 11, 5, '#ffd566');
  }
  path(g, '#c4568f', () => {
    g.moveTo(492, 102);
    g.quadraticCurveTo(530, 74, 568, 102);
    g.quadraticCurveTo(549, 120, 530, 104);
    g.quadraticCurveTo(511, 120, 492, 102);
  }, '#ffd566', 3);
  // shelf with books and a star frame left of the canopy
  box(g, 292, 190, 58, 7, 3, '#c98f5c');
  for (const [x, c, hh] of [[298, '#ff7cb0', 32], [309, '#6fc8ff', 40], [320, '#ffd566', 28]]) box(g, x, 190 - hh, 10, hh, 2, c);
  circle(g, 340, 180, 10, '#8ee0a0');
  toys(g, 36, 450);
  // a small nightstand with a clock under the window
  shadow(g, 842, 358, 46, 8);
  box(g, 806, 300, 72, 56, 7, shade(g, 300, 356, '#c98f5c'), '#7a4526');
  box(g, 816, 318, 52, 14, 4, '', 'rgba(255,230,200,0.6)', 2);
  circle(g, 842, 325, 3.5, '#ffd566');
  circle(g, 842, 282, 19, '#ff8fbc');
  circle(g, 842, 282, 14, '#fff8f0');
  g.strokeStyle = '#3a2a4a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(842, 272);
  g.lineTo(842, 282);
  g.lineTo(850, 286);
  g.stroke();
  fairyLights(g, w, true);
  paintVignette(g, w, h, '10,4,40', 0.42);
}

// ---- The garden (S11): its sky follows the hour (garden.js skyOf), so it is baked once per sky ----

const SKY = {
  day: { sky: [[0, '#58b4f5'], [1, '#dff6ff']], far: '#9ed3a6', near: '#73c06a', lawn: ['#63ad4a', '#96d466'], wood: '#fff6ea', leaf: ['#2f8a48', '#46a855', '#6cc562'] },
  sunset: { sky: [[0, '#5c4aa8'], [0.55, '#ef7f9b'], [1, '#ffd089']], far: '#9a76a0', near: '#6f8a62', lawn: ['#4f8a45', '#93b458'], wood: '#ffe3d0', leaf: ['#2f6f45', '#4b8a4a', '#86a24e'] },
  night: { sky: [[0, '#0a0f46'], [1, '#4a3c90']], far: '#34407a', near: '#2c5a55', lawn: ['#2f6a4c', '#4a8c58'], wood: '#d8d4f0', leaf: ['#1f5a46', '#2c7250', '#3f8a5a'] },
};

function moon(g) {
  glow(g, 612, 126, 90, '255,244,180', 0.55);
  circle(g, 612, 126, 26, '#fff3b0');
  for (const [dx, dy, r] of [[-8, -5, 6], [9, 8, 4.5], [6, -11, 3]]) circle(g, 612 + dx, 126 + dy, r, '#e8d98e');
}

function canopy(g, x, y, s, leaf) {
  const blobs = [[-62, 18, 46], [58, 22, 48], [-30, -30, 50], [34, -36, 52], [0, 14, 62], [-8, -58, 38]];
  blobs.forEach(([dx, dy, r]) => circle(g, x + dx * s, y + (dy + 6) * s, r * s, leaf[0]));
  blobs.forEach(([dx, dy, r]) => circle(g, x + dx * s - 4 * s, y + (dy - 3) * s, r * 0.86 * s, leaf[1]));
  for (let i = 0; i < 46; i += 1) {
    const dx = (pseudo(i + 11) - 0.55) * 170 * s;
    const dy = (pseudo(i + 71) - 0.66) * 120 * s;
    ellipse(g, x + dx, y + dy, 9 * s, 5 * s, leaf[2], pseudo(i + 5) * 3);
  }
}

function bush(g, x, foot, s, leaf, bloom) {
  shadow(g, x, foot, 52 * s, 9 * s);
  for (const [dx, dy, r] of [[-30, -18, 24], [28, -20, 26], [0, -34, 32], [-8, -14, 26], [14, -12, 24]]) circle(g, x + dx * s, foot + dy * s, r * s, dy < -30 ? leaf[1] : leaf[0]);
  for (let i = 0; i < 14; i += 1) ellipse(g, x + (pseudo(i + 3) - 0.5) * 76 * s, foot - (10 + pseudo(i + 23) * 44) * s, 7 * s, 4 * s, leaf[2], pseudo(i) * 3);
  for (let i = 0; i < 7; i += 1) circle(g, x + (pseudo(i + 41) - 0.5) * 72 * s, foot - (12 + pseudo(i + 61) * 40) * s, 4.5 * s, bloom);
}

function paintJardin(g, w, h, sky) {
  const c = SKY[sky] ?? SKY.day;
  g.fillStyle = vertical(g, 0, FLOOR_Y, c.sky);
  g.fillRect(0, 0, w, FLOOR_Y);
  if (sky === 'night') {
    for (let i = 0; i < 70; i += 1) sparkle(g, pseudo(i + 1) * w, 60 + pseudo(i + 90) * 190, 1.2 + pseudo(i + 7) * 2.6, '#eef2ff');
    moon(g);
  } else {
    const [sx, sy, r] = sky === 'sunset' ? [590, 214, 34] : [612, 122, 30];
    glow(g, sx, sy, r * 4.5, sky === 'sunset' ? '255,190,110' : '255,240,170', 0.8);
    circle(g, sx, sy, r, sky === 'sunset' ? '#ffb35c' : '#ffe37a');
    for (const [x, y, s, seed] of [[372, 128, 30, 2], [735, 108, 24, 6], [150, 96, 26, 9], [505, 176, 17, 4]]) paintCloud(g, x, y, s, { seed, alpha: sky === 'sunset' ? 0.7 : 1 });
  }
  const hill = (base, amp, fill, phase) => path(g, fill, () => {
    g.moveTo(0, FLOOR_Y);
    for (let x = 0; x <= w; x += 30) g.lineTo(x, base + Math.sin(x / 150 + phase) * amp);
    g.lineTo(w, FLOOR_Y);
  });
  hill(232, 22, c.far, 0.6);
  hill(268, 16, c.near, 2.8);
  // the picket fence, with a gate where the path starts
  for (const y of [272, 304]) box(g, -10, y, w + 20, 10, 3, mix(c.wood, -0.16));
  for (let x = 6; x < w; x += 34) {
    if (x > 268 && x < 350) continue;
    path(g, vertical(g, 248, FLOOR_Y, [[0, c.wood], [1, mix(c.wood, -0.2)]]), () => {
      g.moveTo(x, FLOOR_Y + 2);
      g.lineTo(x, 260);
      g.lineTo(x + 10, 248);
      g.lineTo(x + 20, 260);
      g.lineTo(x + 20, FLOOR_Y + 2);
    }, 'rgba(90,60,90,0.35)', 1.5);
  }
  for (const x of [260, 346]) {
    box(g, x, 240, 16, FLOOR_Y - 236, 4, shade(g, 240, FLOOR_Y, c.wood, 0.2, -0.2), 'rgba(90,60,90,0.45)', 1.5);
    circle(g, x + 8, 238, 9, '#ffd566');
  }
  // the lawn: mown stripes going to the vanishing point
  g.fillStyle = vertical(g, FLOOR_Y, h, [[0, c.lawn[0]], [1, c.lawn[1]]]);
  g.fillRect(0, FLOOR_Y, w, h - FLOOR_Y);
  for (let i = 0; i < 16; i += 2) {
    const a = -700 + i * 150;
    polygon(g, [[atDepth(a, FLOOR_Y), FLOOR_Y], [atDepth(a + 150, FLOOR_Y), FLOOR_Y], [atDepth(a + 150, h), h], [atDepth(a, h), h]], 'rgba(255,255,220,0.09)');
  }
  g.fillStyle = vertical(g, FLOOR_Y, FLOOR_Y + 50, [[0, 'rgba(10,40,30,0.3)'], [1, 'rgba(10,40,30,0)']]);
  g.fillRect(0, FLOOR_Y, w, 50);
  // stepping stones from the gate
  for (const [x, y, rx] of [[312, 344, 20], [330, 366, 25], [334, 394, 31], [318, 428, 38], [300, 470, 46], [296, 522, 56]]) {
    ellipse(g, x, y + 3, rx, rx * 0.32, 'rgba(20,50,30,0.3)');
    ellipse(g, x, y, rx, rx * 0.32, '#d9d2c4');
    ellipse(g, x - rx * 0.15, y - rx * 0.06, rx * 0.65, rx * 0.18, '#eee8dc');
  }
  for (let i = 0; i < 170; i += 1) {
    const y = FLOOR_Y + 14 + pseudo(i + 17) * (h - FLOOR_Y - 14);
    const x = pseudo(i + 101) * w;
    const s = 3 + ((y - FLOOR_Y) / 210) * 6;
    g.strokeStyle = i % 2 ? 'rgba(230,255,180,0.4)' : 'rgba(20,80,40,0.35)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x - s * 0.6, y - s);
    g.lineTo(x, y);
    g.lineTo(x + s * 0.2, y - s * 1.3);
    g.moveTo(x, y);
    g.lineTo(x + s * 0.8, y - s * 0.8);
    g.stroke();
  }
  for (let i = 0; i < 34; i += 1) {
    const x = pseudo(i + 201) * w;
    const y = FLOOR_Y + 40 + pseudo(i + 301) * (h - FLOOR_Y - 44);
    for (let k = 0; k < 5; k += 1) circle(g, x + Math.cos(k * 1.257) * 3.4, y + Math.sin(k * 1.257) * 2.4, 2.6, '#ffffff');
    circle(g, x, y, 2.2, '#ffcf3f');
  }
  // the tree, with a swing
  shadow(g, 858, 350, 90, 14, 0.3);
  path(g, shade(g, 150, 346, '#8a5a34', 0.15, -0.25), () => {
    g.moveTo(838, 348);
    g.quadraticCurveTo(856, 320, 850, 250);
    g.quadraticCurveTo(848, 210, 822, 184);
    g.lineTo(844, 176);
    g.quadraticCurveTo(858, 196, 864, 214);
    g.quadraticCurveTo(872, 182, 900, 170);
    g.lineTo(908, 184);
    g.quadraticCurveTo(874, 206, 874, 260);
    g.quadraticCurveTo(870, 322, 892, 348);
  }, '#5a3a22', 2);
  canopy(g, 862, 150, 1.05, c.leaf);
  for (const [x, y] of [[806, 168], [884, 118], [916, 184], [842, 108]]) {
    circle(g, x, y, 7, '#e8435f');
    circle(g, x - 2, y - 2, 2.2, '#ffd0d8');
  }
  g.strokeStyle = '#e8d6b0';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(790, 182);
  g.lineTo(790, 276);
  g.moveTo(822, 186);
  g.lineTo(822, 276);
  g.stroke();
  box(g, 782, 274, 48, 9, 4, '#e0563f', '#8c2038', 2);
  bush(g, 930, 356, 0.85, c.leaf, '#ff8fbc');
  bush(g, 240, 352, 0.9, c.leaf, '#ffd23f');
  // a doghouse and a pot under the needs panel
  shadow(g, 104, 470, 92, 13);
  box(g, 42, 382, 124, 86, 6, shade(g, 382, 468, '#e0975a', 0.2, -0.2), '#8d5a28');
  path(g, shade(g, 322, 390, '#d9465f', 0.2, -0.2), () => {
    g.moveTo(28, 392);
    g.lineTo(104, 328);
    g.lineTo(180, 392);
  }, '#8c2038', 3);
  path(g, '#4a2a3a', () => {
    g.moveTo(80, 468);
    g.lineTo(80, 430);
    g.quadraticCurveTo(104, 394, 128, 430);
    g.lineTo(128, 468);
  });
  paw(g, 104, 380, 9, '#fff1d6');
  potPlant(g, 214, 474, 0.72, '#c4568f');
  paintVignette(g, w, h, '10,40,60', 0.22);
}

// The flower bed: BED in canvas units. `flowers` in bloom, the next spot grows with `growing` waterings (0: just earth).
export const BED = { x: 362, y: 214, w: 420, h: 156 };
const SPOTS = [3, 4, 2, 5, 1, 6, 0]; // the order they bloom in, from the middle out
const PETALS = ['#ff5d8f', '#ffd23f', '#b06cf0', '#ff8a3d', '#ffffff', '#5fb8ff', '#ff86c8'];
export function paintBed(g, flowers, growing) {
  const soil = 130;
  shadow(g, BED.w / 2, soil + 22, BED.w / 2 + 6, 9, 0.28);
  box(g, 4, soil - 12, BED.w - 8, 18, 8, '#6b3f26', '#4a2a18', 2);
  for (let i = 0; i < 40; i += 1) circle(g, 14 + pseudo(i + 5) * (BED.w - 28), soil - 8 + pseudo(i + 55) * 8, 2.4, i % 2 ? '#8a5636' : '#533020');
  SPOTS.forEach((slot, i) => {
    const x = 36 + slot * ((BED.w - 72) / 6);
    const stem = (top) => {
      g.strokeStyle = '#2f8a48';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x, soil - 4);
      g.quadraticCurveTo(x + 5, (soil + top) / 2, x, top);
      g.stroke();
      for (const s of [-1, 1]) ellipse(g, x + s * 9, soil - 14 - (s > 0 ? 8 : 0), 10, 4.5, '#4fb865', s * -0.6);
    };
    if (i < flowers) {
      const top = soil - 84 - (slot % 2) * 20;
      stem(top);
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * TAU;
        ellipse(g, x + Math.cos(a) * 13, top + Math.sin(a) * 13, 12, 9, PETALS[i], a);
      }
      g.strokeStyle = 'rgba(110,30,80,0.35)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(x, top, 24, 0, TAU);
      g.stroke();
      circle(g, x, top, 9, i === 1 ? '#c96a1a' : '#ffc61a');
      circle(g, x - 2, top - 2, 2.4, '#fff6d0');
    } else if (i === flowers && growing > 0) {
      const top = soil - 10 - growing * 22;
      stem(top);
      if (growing > 1) ellipse(g, x, top - 4, 6, 9, PETALS[i]);
      for (const s of [-1, 1]) ellipse(g, x + s * 6, top, 7, 4, '#6fd07a', s * -0.5);
    } else circle(g, x, soil - 4, 3.5, '#3a2014');
  });
  box(g, 0, soil, BED.w, 22, 7, vertical(g, soil, soil + 22, [[0, '#d99a66'], [1, '#96592c']]), '#6b3a18', 2);
  g.strokeStyle = 'rgba(255,230,200,0.5)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(8, soil + 8);
  g.lineTo(BED.w - 8, soil + 8);
  g.stroke();
  for (let x = 24; x < BED.w; x += 81) circle(g, x, soil + 14, 2.6, '#5a3014');
}

// The watering can, `s` square, spout to the left (toward the bed).
export function paintCan(g, s) {
  shadow(g, s * 0.56, s * 0.93, s * 0.36, s * 0.065, 0.32);
  g.strokeStyle = '#1f7f9c';
  g.lineWidth = s * 0.07;
  g.beginPath();
  g.arc(s * 0.62, s * 0.42, s * 0.24, Math.PI * 1.02, Math.PI * 1.98);
  g.stroke();
  g.beginPath();
  g.arc(s * 0.82, s * 0.62, s * 0.15, -Math.PI * 0.5, Math.PI * 0.5);
  g.stroke();
  path(g, '#2f9cc0', () => {
    g.moveTo(s * 0.4, s * 0.66);
    g.lineTo(s * 0.12, s * 0.36);
    g.lineTo(s * 0.2, s * 0.3);
    g.lineTo(s * 0.44, s * 0.52);
  }, '#14607a', 2);
  ellipse(g, s * 0.14, s * 0.31, s * 0.1, s * 0.055, '#ffd566', -0.8);
  box(g, s * 0.34, s * 0.42, s * 0.52, s * 0.5, s * 0.1, vertical(g, s * 0.42, s * 0.92, [[0, '#6fd0ee'], [1, '#1f7f9c']]), '#14607a', 2.5);
  ellipse(g, s * 0.6, s * 0.44, s * 0.25, s * 0.06, '#14607a');
  heart(g, s * 0.6, s * 0.68, s * 0.1, '#ffffff');
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(s * 0.39, s * 0.52, s * 0.05, s * 0.3);
}

const LIGHT_COLORS = ['#ffe27a', '#ff9ec8', '#9fe8ff', '#c6ff9f'];
function fairyLights(g, w, wire) {
  const y = (x) => 96 + 26 * Math.abs(Math.sin((x / 240) * Math.PI));
  if (wire) {
    g.strokeStyle = 'rgba(30,15,50,0.7)';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= w; x += 12) (x ? g.lineTo(x, y(x)) : g.moveTo(x, y(x)));
    g.stroke();
  }
  for (let i = 0; i < 32; i += 1) {
    const x = 14 + i * 30;
    const c = LIGHT_COLORS[i % 4];
    glow(g, x, y(x) + 8, 17, c === '#ff9ec8' ? '255,158,200' : c === '#9fe8ff' ? '159,232,255' : c === '#c6ff9f' ? '198,255,159' : '255,226,122', 0.75);
    ellipse(g, x, y(x) + 8, 4, 6, c);
  }
}

// What still shines once the night tint is over the room: fairy lights, the moon and the stars, the garden's lanterns.
export function paintNightLights(g, w, h, room) {
  if (room === 'jardin') {
    for (let i = 0; i < 34; i += 1) sparkle(g, pseudo(i + 1) * w, 60 + pseudo(i + 90) * 130, 1.2 + pseudo(i + 7) * 2.6, '#eef2ff');
    moon(g);
    for (const x of [268, 354, 516, 686]) {
      glow(g, x, 236, 62, '255,205,120', 0.75);
      box(g, x - 8, 225, 16, 21, 5, '#ffe9a0', '#8a5a34', 2);
      box(g, x - 10, 220, 20, 7, 3, '#8a5a34');
    }
    for (let i = 0; i < 9; i += 1) {
      const x = 788 + i * 19;
      const y = 190 + Math.sin(i * 0.9) * 12;
      glow(g, x, y, 16, '255,226,122', 0.8);
      ellipse(g, x, y, 3.5, 5, LIGHT_COLORS[i % 4]);
    }
  } else if (room === 'dormitorio') {
    fairyLights(g, w, false);
    glow(g, 786 + 128 * 0.66, 110 + 138 * 0.3, 90, '255,244,180', 0.55);
  } else if (room === 'sala') glow(g, 758, 186, 130, '255,205,130', 0.5);
  else if (room === 'cocina') glow(g, 690, 320, 50, '255,160,70', 0.6);
  else glow(g, 746, 100, 110, '255,235,180', 0.5);
}

const ROOM_PAINT = { sala: paintSala, cocina: paintCocina, bano: paintBano, dormitorio: paintDormitorio, jardin: paintJardin };
export const paintRoom = (g, room, w, h, sky) => (ROOM_PAINT[room] ?? paintSala)(g, w, h, sky); // `sky`: the garden's only

// ---- The room objects (painted in their own rect, origin at its top-left) ----

export function paintBowl(g, s, kibble) {
  const cx = s / 2;
  const base = s - 6;
  const w = s * 0.86;
  const rim = base - s * 0.34;
  shadow(g, cx, base, w * 0.56, s * 0.08, 0.34);
  path(g, vertical(g, rim, base, [[0, '#ff9ac6'], [1, '#c4337a']]), () => {
    g.moveTo(cx - w * 0.44, rim);
    g.quadraticCurveTo(cx - w * 0.5, base, cx - w * 0.36, base);
    g.lineTo(cx + w * 0.36, base);
    g.quadraticCurveTo(cx + w * 0.5, base, cx + w * 0.44, rim);
  }, '#8c1c56', 2.5);
  ellipse(g, cx, rim, w * 0.47, s * 0.11, '#ffd9ea');
  ellipse(g, cx, rim + 1, w * 0.39, s * 0.075, '#8c1c56');
  for (let i = 0; i < kibble; i += 1) {
    const x = cx + (((i * 37) % 11) - 5) * (w / 18);
    const y = rim - (i % 3) * 3.5;
    circle(g, x, y, s * 0.055, '#8d5a28');
    circle(g, x - 1, y - 1.5, s * 0.036, '#d99a5a');
  }
  g.strokeStyle = '#ffd9ea';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx - w * 0.47, rim);
  g.quadraticCurveTo(cx, rim + s * 0.22, cx + w * 0.47, rim);
  g.stroke();
  heart(g, cx, base - s * 0.11, s * 0.085, '#ffffff');
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.fillRect(cx - w * 0.36, rim + s * 0.14, 5, s * 0.13);
}

// The ball in two layers: the pattern turns, the light stays put.
// The treat jar of the tricks: a glass jar of bone biscuits with a pink lid and a paw on its label, on an s x s square.
export function paintJar(g, s) {
  const cx = s / 2;
  const top = s * 0.24;
  const foot = s * 0.94;
  const w = s * 0.66;
  shadow(g, cx, foot, w * 0.62, s * 0.07, 0.3);
  box(g, cx - w / 2, top, w, foot - top, s * 0.16, 'rgba(225,245,255,0.82)', '#5a8fb8', 2.5);
  for (const [x, y, turn] of [[-0.14, 0.82, 0.5], [0.12, 0.78, -0.7], [-0.02, 0.68, 0.1], [0.14, 0.45, 0.9], [-0.13, 0.42, -0.4]]) {
    g.save();
    g.translate(cx + x * s, y * s);
    g.rotate(turn);
    g.fillStyle = '#c98a4b';
    g.fillRect(-s * 0.09, -s * 0.028, s * 0.18, s * 0.056);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) circle(g, sx * s * 0.09, sy * s * 0.028, s * 0.036, '#c98a4b');
    g.restore();
  }
  box(g, cx - w * 0.56, s * 0.1, w * 1.12, s * 0.17, s * 0.06, '#ff7eb6', '#b2276f', 2.5);
  circle(g, cx, s * 0.09, s * 0.055, '#ffd23f');
  circle(g, cx, s * 0.6, s * 0.17, '#fff6d0');
  circle(g, cx, s * 0.63, s * 0.065, '#c4337a');
  for (const [dx, dy] of [[-0.085, -0.035], [-0.03, -0.085], [0.04, -0.085], [0.09, -0.035]]) circle(g, cx + dx * s, s * 0.61 + dy * s, s * 0.03, '#c4337a');
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillRect(cx - w * 0.38, top + s * 0.08, s * 0.05, s * 0.42);
}

export function paintBall(g, r) {
  circle(g, r, r, r, '#ffd23f');
  g.save();
  g.beginPath();
  g.arc(r, r, r, 0, TAU);
  g.clip();
  g.fillStyle = '#e8407a';
  g.beginPath();
  g.ellipse(r, r, r * 0.34, r * 1.1, 0, 0, TAU);
  g.fill();
  circle(g, r * 0.12, r, r * 0.3, '#3aa8e8');
  circle(g, r * 1.88, r, r * 0.3, '#3aa8e8');
  g.restore();
  circle(g, r, r, r * 0.15, '#fff6d0');
}
export function paintBallShine(g, r) {
  const f = g.createRadialGradient(r * 0.66, r * 0.6, r * 0.1, r, r, r);
  stops(f, [[0, 'rgba(255,255,255,0.55)'], [0.3, 'rgba(255,255,255,0.08)'], [0.75, 'rgba(90,20,60,0.1)'], [1, 'rgba(90,20,60,0.5)']]);
  g.fillStyle = f;
  g.beginPath();
  g.arc(r, r, r, 0, TAU);
  g.fill();
  ellipse(g, r * 0.62, r * 0.55, r * 0.2, r * 0.13, '#ffffff', -0.6);
  g.strokeStyle = '#8c4a00';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(r, r, r, 0, TAU);
  g.stroke();
}

// A sponge 2s wide, centred on (cx, cy).
export function paintSponge(g, cx, cy, s, foam) {
  box(g, cx - s * 0.8, cy - s * 0.34, s * 1.6, s * 0.84, s * 0.24, '#c98a10');
  box(g, cx - s * 0.8, cy - s * 0.52, s * 1.6, s * 0.84, s * 0.24, vertical(g, cy - s * 0.52, cy + s * 0.32, [[0, '#fff08a'], [1, '#f5bc1c']]), '#a86a00', 2);
  for (const [dx, dy, k] of [[-0.45, -0.2, 0.11], [0.08, 0.06, 0.09], [0.48, -0.18, 0.1], [-0.18, 0.14, 0.06], [0.22, -0.3, 0.06], [0.52, 0.12, 0.05]]) {
    circle(g, cx + dx * s, cy + dy * s, s * k, '#c98a10');
    circle(g, cx + dx * s + 1, cy + dy * s + 1, s * k * 0.6, '#f5cc40');
  }
  if (!foam) return;
  for (const [dx, dy, k] of [[-0.5, -0.55, 0.2], [-0.12, -0.72, 0.28], [0.3, -0.62, 0.23], [0.6, -0.46, 0.14]]) {
    circle(g, cx + dx * s, cy + dy * s, s * k, '#ffffff');
    g.strokeStyle = '#9fd4ee';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx + dx * s, cy + dy * s, s * k, 0, TAU);
    g.stroke();
    circle(g, cx + (dx - k * 0.35) * s, cy + (dy - k * 0.35) * s, s * k * 0.22, '#dff4ff');
  }
}

// The bath shelf: a plank on brass brackets with a soap bar.
export function paintShelf(g, w, h) {
  const y = h - 26;
  g.fillStyle = 'rgba(10,40,60,0.28)';
  g.fillRect(8, y + 12, w - 16, 6);
  for (const x of [14, w - 24]) polygon(g, [[x, y + 10], [x + 10, y + 10], [x + 10, y + 26]], '#c98f2e');
  box(g, 2, y, w - 4, 13, 5, vertical(g, y, y + 13, [[0, '#e8b47c'], [1, '#96592c']]), '#6b3a18', 2);
  box(g, w - 42, y - 16, 32, 16, 8, vertical(g, y - 16, y, [[0, '#ffc4de'], [1, '#e8508f']]), '#a8235f', 2);
  ellipse(g, w - 32, y - 11, 8, 3, '#ffffff', -0.2);
  for (const [dx, dy, r] of [[-6, -20, 4], [3, -25, 3]]) circle(g, w - 24 + dx, y + dy, r, 'rgba(255,255,255,0.9)');
}

// The bedside table and lamp, `s` square.
export function paintLamp(g, s, on) {
  const cx = s / 2;
  const top = s * 0.62;
  shadow(g, cx, s - 2, s * 0.48, s * 0.07, 0.34);
  if (on) glow(g, cx, s * 0.24, s * 0.72, '255,228,140', 0.75);
  for (const x of [s * 0.16, s * 0.76]) box(g, x, s * 0.88, s * 0.08, s * 0.12, 2, '#7a4526');
  box(g, s * 0.1, top, s * 0.8, s * 0.3, 7, vertical(g, top, s * 0.92, [[0, '#d99a66'], [1, '#96592c']]), '#6b3a18', 2);
  box(g, s * 0.06, top - 5, s * 0.88, 9, 4, '#e8b47c', '#6b3a18', 2);
  box(g, s * 0.26, top + s * 0.08, s * 0.48, s * 0.13, 4, '', 'rgba(255,230,200,0.65)', 2);
  circle(g, cx, top + s * 0.145, 3.5, '#ffd566');
  ellipse(g, cx, top - 6, s * 0.15, s * 0.045, '#8c1c56');
  path(g, vertical(g, top - s * 0.24, top - 6, [[0, '#ff9ac6'], [1, '#b2276f']]), () => {
    g.moveTo(cx - s * 0.05, top - s * 0.24);
    g.quadraticCurveTo(cx - s * 0.17, top - s * 0.1, cx - s * 0.1, top - 6);
    g.lineTo(cx + s * 0.1, top - 6);
    g.quadraticCurveTo(cx + s * 0.17, top - s * 0.1, cx + s * 0.05, top - s * 0.24);
  });
  path(g, vertical(g, s * 0.08, top - s * 0.22, on ? [[0, '#fff6c0'], [1, '#ffc640']] : [[0, '#c9b8d8'], [1, '#8a76a8']]), () => {
    g.moveTo(cx - s * 0.16, s * 0.08);
    g.lineTo(cx + s * 0.16, s * 0.08);
    g.lineTo(cx + s * 0.28, top - s * 0.22);
    g.lineTo(cx - s * 0.28, top - s * 0.22);
  }, on ? '#a86a00' : '#5a4a78', 2);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  polygon(g, [[cx - s * 0.12, s * 0.1], [cx - s * 0.05, s * 0.1], [cx - s * 0.12, top - s * 0.24], [cx - s * 0.2, top - s * 0.24]], 'rgba(255,255,255,0.45)');
  heart(g, cx, s * 0.24, s * 0.05, on ? '#ff6fa8' : '#e8dcf4');
}

// ---- The tub and the bed: two pieces each, so the pet stands in the water and lies under the blanket ----
// The canvas is cw x ch for the piece radius rr; its floor line is ch - 0.1 rr from the top.
export function paintPiece(kind, g, cw, ch, rr) {
  const cx = cw / 2;
  const y0 = ch - 0.1 * rr;
  g.lineJoin = 'round';
  const line = Math.max(2, rr * 0.028);
  const foam = (x, y, r) => {
    circle(g, x, y, r, '#ffffff');
    g.strokeStyle = 'rgba(90,170,215,0.65)';
    g.lineWidth = line * 0.6;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.stroke();
    circle(g, x - r * 0.35, y - r * 0.35, r * 0.22, '#cdeeff');
  };
  if (kind.startsWith('tub')) {
    const hw = 1.02 * rr;
    const rim = y0 - 0.62 * rr;
    if (kind === 'tubBack') {
      shadow(g, cx, y0, hw * 1.1, rr * 0.09, 0.32);
      // the tap behind the tub
      g.strokeStyle = '#c98f2e';
      g.lineWidth = rr * 0.07;
      g.beginPath();
      g.moveTo(cx - hw * 0.82, rim);
      g.lineTo(cx - hw * 0.82, rim - 0.34 * rr);
      g.quadraticCurveTo(cx - hw * 0.82, rim - 0.46 * rr, cx - hw * 0.66, rim - 0.42 * rr);
      g.stroke();
      circle(g, cx - hw * 0.82, rim - 0.45 * rr, rr * 0.05, '#ffd566');
      ellipse(g, cx, rim, hw * 1.04, 0.19 * rr, '#ffd566');
      ellipse(g, cx, rim - 0.015 * rr, hw, 0.16 * rr, '#ffffff');
      ellipse(g, cx, rim + 0.012 * rr, hw * 0.92, 0.12 * rr, '#5fc0ee');
      ellipse(g, cx - hw * 0.3, rim + 0.01 * rr, hw * 0.34, 0.045 * rr, 'rgba(255,255,255,0.6)');
      return;
    }
    for (const side of [-1, 1]) { // claw feet
      const x = cx + side * hw * 0.68;
      path(g, '#c98f2e', () => {
        g.moveTo(x - rr * 0.1, y0 - 0.14 * rr);
        g.quadraticCurveTo(x + side * rr * 0.2, y0 - 0.02 * rr, x + side * rr * 0.1, y0 + 0.08 * rr);
        g.lineTo(x - side * rr * 0.04, y0 + 0.08 * rr);
      });
      circle(g, x + side * rr * 0.04, y0 + 0.045 * rr, rr * 0.05, '#ffd566');
    }
    const body = () => {
      g.moveTo(cx - hw, rim);
      g.bezierCurveTo(cx - hw, y0 - 0.14 * rr, cx - hw * 0.82, y0 - 0.02 * rr, cx - hw * 0.5, y0 - 0.02 * rr);
      g.lineTo(cx + hw * 0.5, y0 - 0.02 * rr);
      g.bezierCurveTo(cx + hw * 0.82, y0 - 0.02 * rr, cx + hw, y0 - 0.14 * rr, cx + hw, rim);
      g.quadraticCurveTo(cx, rim + 0.2 * rr, cx - hw, rim);
    };
    path(g, vertical(g, rim, y0, [[0, '#ffffff'], [0.55, '#ffd3e8'], [1, '#d9669f']]), body, '#a8437a', line);
    ellipse(g, cx - hw * 0.62, rim + 0.26 * rr, rr * 0.07, rr * 0.17, 'rgba(255,255,255,0.85)', 0.25);
    paw(g, cx, rim + 0.38 * rr, rr * 0.085, '#c4337a');
    g.strokeStyle = '#ffd566';
    g.lineWidth = rr * 0.05;
    g.beginPath();
    g.moveTo(cx - hw, rim);
    g.quadraticCurveTo(cx, rim + 0.2 * rr, cx + hw, rim);
    g.stroke();
    for (let i = 0; i < 11; i += 1) {
      const u = i / 10;
      const sag = 2 * u * (1 - u) * 0.2 * rr;
      if (i > 2 && i < 8 && i % 2) continue;
      foam(cx - hw * 0.92 + u * hw * 1.84, rim + sag - 0.01 * rr, rr * (0.07 + 0.045 * pseudo(i + 2)));
    }
    for (const [dx, dy, r] of [[-0.88, -0.14, 0.07], [0.86, -0.13, 0.09], [0.7, -0.04, 0.06], [-1.04, -0.36, 0.04], [1.08, -0.42, 0.05]]) foam(cx + dx * rr, rim + dy * rr, r * rr);
    return;
  }
  const hw = 1.14 * rr;
  const mat = y0 - 0.42 * rr;
  if (kind === 'bedBack') {
    shadow(g, cx, y0, hw * 1.02, rr * 0.08, 0.34);
    box(g, cx - hw, mat - 0.62 * rr, 2 * hw, 0.7 * rr, 0.26 * rr, vertical(g, mat - 0.62 * rr, mat, [[0, '#ff9ac6'], [1, '#c4337a']]), '#8c1c56', line);
    for (const s of [-1, 1]) {
      box(g, cx + s * hw * 0.98 - 0.06 * rr, mat - 0.7 * rr, 0.12 * rr, y0 - mat + 0.72 * rr, 0.05 * rr, '#c98f2e');
      circle(g, cx + s * hw * 0.98, mat - 0.74 * rr, 0.09 * rr, '#ffd566');
    }
    box(g, cx - hw * 0.66, mat - 0.3 * rr, hw * 1.32, 0.34 * rr, 0.16 * rr, vertical(g, mat - 0.3 * rr, mat, [[0, '#ffffff'], [1, '#d9c8ee']]), '#a98bc8', line * 0.7);
    box(g, cx - hw - 0.04 * rr, mat, 2 * hw + 0.08 * rr, 0.26 * rr, 0.1 * rr, '#fff3fa', '#c9a0c0', line);
    box(g, cx - hw, mat + 0.22 * rr, 2 * hw, y0 - mat - 0.22 * rr, 0.06 * rr, vertical(g, mat + 0.22 * rr, y0, [[0, '#b8744a'], [1, '#6b3a18']]), '#4a2410', line);
    return;
  }
  const top = mat - 0.28 * rr;
  box(g, cx - hw - 0.05 * rr, top, 2 * hw + 0.1 * rr, 0.66 * rr, 0.15 * rr, vertical(g, top, mat + 0.38 * rr, [[0, '#b99cff'], [1, '#6a4fc0']]), '#4a358f', line);
  g.save();
  roundRect(g, cx - hw - 0.05 * rr, top, 2 * hw + 0.1 * rr, 0.66 * rr, 0.15 * rr);
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.2)';
  g.lineWidth = line;
  for (let x = -hw * 1.6; x < hw * 1.6; x += rr * 0.3) {
    g.beginPath();
    g.moveTo(cx + x, top);
    g.lineTo(cx + x + 0.66 * rr, top + 0.66 * rr);
    g.moveTo(cx + x + 0.66 * rr, top);
    g.lineTo(cx + x, top + 0.66 * rr);
    g.stroke();
  }
  g.restore();
  box(g, cx - hw - 0.07 * rr, top - 0.03 * rr, 2 * hw + 0.14 * rr, 0.15 * rr, 0.07 * rr, '#fff3fa', '#c9a0c0', line);
  for (let i = 0; i < 4; i += 1) sparkle(g, cx - hw * 0.7 + i * hw * 0.47, mat + 0.14 * rr, rr * 0.09, '#ffe28a');
}
