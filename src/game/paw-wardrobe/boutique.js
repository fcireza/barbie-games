// The Paw Wardrobe dressing stage: a fashion boutique painted once per backing scale, plus its few live lights.
import { mix, circle, ellipse, glow, sparkle, heart, stops } from '../dog.js';
import { polygon, roundRect, vertical, pseudo, paintVignette, withShadow, drawPanel } from '../art.js';

const TAU = Math.PI * 2;
export const FLOOR_Y = 410;
export const PODIUM_Y = 456; // where the paws stand

const gold = (g, x0, y0, x1, y1) => stops(g.createLinearGradient(x0, y0, x1, y1), [[0, '#fff1b8'], [0.3, '#e9b44c'], [0.55, '#a96f22'], [0.75, '#f6d47a'], [1, '#a8701f']]);

// The arched mirror outline, `grow` units outside its glass.
function arch(g, grow) {
  const x = 298 - grow;
  const w = 364 + grow * 2;
  const r = w / 2;
  g.beginPath();
  g.moveTo(x, FLOOR_Y + 24 + grow * 0.4);
  g.lineTo(x, 92 + 182 - grow * 0.2);
  g.arc(480, 92 + 182, r, Math.PI, 0);
  g.lineTo(x + w, FLOOR_Y + 24 + grow * 0.4);
  g.closePath();
}

// Bulb positions along the frame.
export const BULBS = (() => {
  const out = [];
  const r = 199;
  for (let i = 0; i <= 12; i += 1) {
    const a = Math.PI + (i / 12) * Math.PI;
    out.push([480 + Math.cos(a) * r, 274 + Math.sin(a) * r]);
  }
  for (const y of [318, 362, 404]) out.push([480 - r, y], [480 + r, y]);
  return out;
})();

function wallpaper(g, w) {
  g.fillStyle = vertical(g, 0, FLOOR_Y, [[0, '#4a1650'], [1, '#8a2f6e']]);
  g.fillRect(0, 0, w, FLOOR_Y);
  g.fillStyle = 'rgba(255,190,225,0.07)';
  for (let x = 10; x < w; x += 56) g.fillRect(x, 0, 24, FLOOR_Y);
  for (let y = 26, row = 0; y < 320; y += 42, row += 1) {
    for (let x = 22 + (row % 2) * 28; x < w; x += 56) {
      heart(g, x, y, 7, 'rgba(255,200,228,0.16)');
      circle(g, x + 28, y + 20, 1.8, 'rgba(255,222,150,0.35)');
    }
  }
  // wainscoting
  g.fillStyle = vertical(g, 330, FLOOR_Y, [[0, '#f3d3e4'], [1, '#c792b4']]);
  g.fillRect(0, 334, w, FLOOR_Y - 334);
  g.fillStyle = gold(g, 0, 326, 0, 338);
  g.fillRect(0, 328, w, 8);
  for (let x = 12; x < w; x += 78) {
    roundRect(g, x, 346, 62, 52, 6);
    g.strokeStyle = 'rgba(120,45,95,0.45)';
    g.lineWidth = 2.5;
    g.stroke();
  }
}

function floor(g, w, h) {
  g.fillStyle = vertical(g, FLOOR_Y, h, [[0, '#6d3350'], [0.25, '#a5586f'], [1, '#5a2442']]);
  g.fillRect(0, FLOOR_Y, w, h - FLOOR_Y);
  // parquet seams running towards the viewer
  g.strokeStyle = 'rgba(50,10,35,0.4)';
  g.lineWidth = 1.5;
  for (let i = -12; i <= 12; i += 1) {
    g.beginPath();
    g.moveTo(480 + i * 46, FLOOR_Y);
    g.lineTo(480 + i * 96, h);
    g.stroke();
  }
  for (const y of [430, 462, 506]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  // polish: the lights mirrored in the boards
  for (const [x, rx] of [[480, 190], [150, 80], [815, 80]]) {
    g.save();
    g.translate(x, 500);
    g.scale(1, 0.25);
    glow(g, 0, 0, rx, '255,220,240', 0.4);
    g.restore();
  }
  g.fillStyle = 'rgba(30,5,30,0.45)';
  g.fillRect(0, FLOOR_Y, w, 5);
}

function mirror(g) {
  withShadow(g, { blur: 34, dy: 10, color: 'rgba(20,0,30,0.65)' }, () => {
    arch(g, 34);
    g.fillStyle = gold(g, 264, 60, 696, 440);
    g.fill();
  });
  for (const [grow, color, width] of [[29, '#7a4a12', 2], [9, '#7a4a12', 3], [4, '#fff0bc', 2]]) {
    arch(g, grow);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  // glass: a middle value, so white and black fur both stand out
  g.save();
  arch(g, 0);
  g.clip();
  g.fillStyle = vertical(g, 92, FLOOR_Y + 24, [[0, '#46489c'], [0.55, '#776ec4'], [1, '#9a6fba']]);
  g.fillRect(280, 80, 400, 370);
  glow(g, 480, 270, 210, '255,236,250', 0.3);
  g.globalAlpha = 0.14;
  polygon(g, [[316, 440], [420, 92], [462, 92], [358, 440]], '#ffffff');
  polygon(g, [[376, 440], [478, 100], [492, 100], [390, 440]], '#ffffff');
  g.restore();
  // crest
  for (const [dx, dy, r] of [[-30, 8, 12], [30, 8, 12], [-16, -4, 14], [16, -4, 14]]) circle(g, 480 + dx, 56 + dy, r, gold(g, 450, 40, 510, 80));
  heart(g, 480, 62, 30, '#e0218a');
  heart(g, 476, 56, 10, 'rgba(255,255,255,0.6)');
  for (const [x, y] of BULBS) {
    circle(g, x, y, 10, '#8a5a18');
    glow(g, x, y, 22, '255,226,150', 0.7);
    circle(g, x, y, 6.5, '#fff6d2');
  }
}

function curtain(g, side) {
  g.save();
  if (side < 0) {
    g.translate(960, 0);
    g.scale(-1, 1);
  }
  const shape = () => {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(108, 0);
    g.bezierCurveTo(98, 130, 56, 210, 30, 262);
    g.bezierCurveTo(52, 320, 66, 400, 72, 490);
    g.lineTo(0, 496);
    g.closePath();
  };
  withShadow(g, { blur: 18, dy: 6 }, () => {
    shape();
    g.fillStyle = '#b01466';
    g.fill();
  });
  g.save();
  shape();
  g.clip();
  for (let i = 0; i < 6; i += 1) {
    const x = i * 22;
    g.fillStyle = stops(g.createLinearGradient(x, 0, x + 22, 0), [[0, 'rgba(40,0,30,0.55)'], [0.5, 'rgba(255,150,205,0.35)'], [1, 'rgba(40,0,30,0.55)']]);
    g.fillRect(x, 0, 22, 500);
  }
  g.restore();
  roundRect(g, -6, 252, 46, 18, 9);
  g.fillStyle = gold(g, 0, 250, 0, 272);
  g.fill();
  circle(g, 30, 284, 8, '#f6d47a');
  g.restore();
}

function hanger(g, x, color, long) {
  g.strokeStyle = '#f6d47a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(x, 148, 5, Math.PI, Math.PI * 2.3);
  g.moveTo(x, 153);
  g.lineTo(x - 17, 166);
  g.moveTo(x, 153);
  g.lineTo(x + 17, 166);
  g.stroke();
  const hem = long ? 292 : 252;
  g.beginPath();
  g.moveTo(x - 17, 164);
  g.quadraticCurveTo(x, 176, x + 17, 164);
  g.lineTo(x + 11, 202);
  g.lineTo(x + (long ? 27 : 19), hem);
  g.quadraticCurveTo(x, hem + 9, x - (long ? 27 : 19), hem);
  g.lineTo(x - 11, 202);
  g.closePath();
  g.fillStyle = vertical(g, 164, hem, [[0, mix(color, 0.3)], [1, mix(color, -0.3)]]);
  g.fill();
  g.fillStyle = mix(color, 0.65);
  g.fillRect(x - 11, 198, 22, 5);
  for (let i = -1; i <= 1; i += 1) polygon(g, [[x + i * 5, 206], [x + i * 16 + 3, hem - 2], [x + i * 16 - 3, hem - 2]], 'rgba(255,255,255,0.18)');
}

function rack(g) {
  ellipse(g, 172, 436, 92, 12, 'rgba(25,0,25,0.4)');
  g.fillStyle = gold(g, 90, 0, 100, 0);
  g.fillRect(90, 134, 7, 298);
  g.fillRect(250, 134, 7, 298);
  roundRect(g, 82, 130, 184, 8, 4);
  g.fill();
  for (const x of [93, 253]) {
    circle(g, x, 130, 8, '#f6d47a');
    ellipse(g, x, 434, 17, 5, '#a96f22');
  }
  [['#ff5fa8', true], ['#4cc7d8', false], ['#ffc94a', true], ['#9b6bff', false]].forEach(([c, long], i) => hanger(g, 117 + i * 36, c, long));
}

function shoe(g, x, y, color) {
  g.beginPath();
  g.moveTo(x, y - 22);
  g.quadraticCurveTo(x + 9, y - 8, x + 24, y - 10);
  g.quadraticCurveTo(x + 36, y - 8, x + 34, y);
  g.lineTo(x + 15, y);
  g.quadraticCurveTo(x + 9, y - 7, x + 5, y - 4);
  g.lineTo(x + 4, y);
  g.lineTo(x + 1, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  ellipse(g, x + 25, y - 8, 5, 1.6, 'rgba(255,255,255,0.6)');
}

function shelves(g) {
  withShadow(g, { blur: 18, dy: 8 }, () => {
    roundRect(g, 716, 112, 152, 196, 14);
    g.fillStyle = '#5a1d52';
    g.fill();
  });
  roundRect(g, 716, 112, 152, 196, 14);
  g.strokeStyle = gold(g, 716, 112, 868, 308);
  g.lineWidth = 5;
  g.stroke();
  const colors = ['#ff6fae', '#4cc7d8', '#ffc94a', '#b98bff', '#ff7a6b', '#7fe0a0'];
  [170, 232, 294].forEach((y, row) => {
    glow(g, 792, y - 34, 70, '255,210,240', 0.3);
    for (let i = 0; i < 2; i += 1) shoe(g, 732 + i * 70, y - 2, colors[row * 2 + i]);
    g.fillStyle = gold(g, 0, y - 2, 0, y + 6);
    g.fillRect(722, y - 2, 140, 6);
  });
}

function hatBox(g, cx, bottom, w, h, color) {
  ellipse(g, cx + 6, bottom, w / 2 + 8, 9, 'rgba(25,0,25,0.35)');
  g.fillStyle = stops(g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0), [[0, mix(color, 0.3)], [0.5, color], [1, mix(color, -0.4)]]);
  g.fillRect(cx - w / 2, bottom - h, w, h);
  ellipse(g, cx, bottom, w / 2, 8, mix(color, -0.3));
  g.fillStyle = 'rgba(255,255,255,0.3)';
  for (let x = cx - w / 2 + 8; x < cx + w / 2 - 6; x += 18) g.fillRect(x, bottom - h, 7, h);
  g.fillStyle = mix(color, -0.1);
  g.fillRect(cx - w / 2 - 3, bottom - h - 4, w + 6, 12);
  ellipse(g, cx, bottom - h - 4, w / 2 + 3, 9, mix(color, 0.45));
  for (const s of [-1, 1]) ellipse(g, cx + s * 11, bottom - h - 8, 11, 6, '#f6d47a', s * 0.4);
  circle(g, cx, bottom - h - 6, 4.5, '#a96f22');
}

function podium(g) {
  ellipse(g, 480, PODIUM_Y + 40, 210, 26, 'rgba(25,0,25,0.45)');
  g.fillStyle = stops(g.createLinearGradient(298, 0, 662, 0), [[0, '#7c1b5c'], [0.45, '#e0489c'], [1, '#6a1450']]);
  g.fillRect(298, PODIUM_Y, 364, 30);
  ellipse(g, 480, PODIUM_Y + 30, 182, 24, '#8a1f66');
  ellipse(g, 480, PODIUM_Y, 182, 26, gold(g, 298, PODIUM_Y - 26, 662, PODIUM_Y + 26));
  ellipse(g, 480, PODIUM_Y - 1, 168, 21, '#f8c9e2');
  ellipse(g, 480, PODIUM_Y - 1, 132, 15, '#ffe4f2');
  for (let i = 0; i < 11; i += 1) {
    const a = 0.12 + (i / 10) * (Math.PI - 0.24);
    const x = 480 - Math.cos(a) * 180;
    const y = PODIUM_Y + 16 + Math.sin(a) * 24;
    glow(g, x, y, 11, '255,226,150', 0.75);
    circle(g, x, y, 3.2, '#fff6d2');
  }
}

export function paintBoutique(g, w, h) {
  wallpaper(g, w);
  floor(g, w, h);
  shelves(g);
  rack(g);
  mirror(g);
  hatBox(g, 772, 458, 96, 62, '#3fb6c9');
  hatBox(g, 776, 392, 72, 44, '#ffb13d');
  hatBox(g, 848, 476, 66, 46, '#9b6bff');
  podium(g);
  curtain(g, 1);
  curtain(g, -1);
  // valance
  g.fillStyle = '#8f0f55';
  g.fillRect(0, 0, w, 12);
  for (let x = 20; x < w; x += 46) {
    ellipse(g, x, 10, 27, 14, '#8f0f55');
    if (x < 250 || x > 710) circle(g, x, 27, 4, '#f6d47a');
  }
  // spotlights
  for (const [x, to] of [[190, 450], [770, 510]]) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    polygon(g, [[x - 10, 26], [x + 10, 26], [to + 130, PODIUM_Y], [to - 130, PODIUM_Y]], vertical(g, 26, PODIUM_Y, [[0, 'rgba(255,230,190,0.3)'], [1, 'rgba(255,230,190,0.02)']]));
    g.restore();
    g.save();
    g.translate(x, 22);
    g.rotate(Math.atan2(to - x, PODIUM_Y) * -1);
    roundRect(g, -13, -16, 26, 30, 7);
    g.fillStyle = '#2b1030';
    g.fill();
    ellipse(g, 0, 14, 13, 5, '#fff3cc');
    g.restore();
    glow(g, x, 36, 34, '255,240,200', 0.7);
  }
  paintVignette(g, w, h, '20,0,30', 0.42);
}

// The slow shimmer of the mirror bulbs and a few glints; still (time 0) under reduced motion.
export function drawLights(ctx, baker, time) {
  BULBS.forEach(([x, y], i) => {
    const a = Math.sin(time * 2 + i * 0.9);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = a * 0.7;
    baker.draw(ctx, 'bulb', x - 16, y - 16, 32, 32, (g) => glow(g, 16, 16, 16, '255,244,200', 0.9));
    ctx.restore();
  });
  [[334, 196], [630, 160], [252, 112], [706, 340], [846, 96], [60, 330]].forEach(([x, y], i) => {
    sparkle(ctx, x, y, 6 + 4 * Math.abs(Math.sin(time * 1.4 + i * 1.7)), 'rgba(255,250,225,0.85)');
  });
}

// Celebration of a changed option: a gold ring and stars around the pup. `progress` runs 0..1.
export function drawPopSparks(ctx, x, y, progress) {
  if (progress === null) return;
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#ffe28a';
  ctx.lineWidth = 6 * (1 - progress) + 1;
  ctx.beginPath();
  ctx.arc(x, y, 120 + 70 * progress, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * TAU + 0.4;
    const r = 135 + 65 * progress + pseudo(i) * 20;
    sparkle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9, 14 * (1 - progress) + 4, i % 2 ? '#ffd84a' : '#ffffff');
  }
  ctx.restore();
}

// Caption plate: plum enamel in a gold frame. Paint inside a baker.
export const paintPlate = (g, w, h) => drawPanel(g, 0, 0, w, h, { r: h / 2, top: '#6d1f66', bottom: '#3a0d3f', stroke: '#f0c25a', line: 3, sheen: 'rgba(255,220,240,0.35)' });
