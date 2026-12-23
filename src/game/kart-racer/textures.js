// Kart Racer surfaces: every texture is painted once on a small canvas (no image files). `doc` and `T` (three.js)
// are passed in, so this file imports in Node. Tiling canvases repeat without seams: marks near an edge are wrapped.

export function seeded(seed) {
  let a = (seed | 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const css = (n) => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;
export function blend(a, b, t) {
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

function paint(doc, w, h, draw) {
  const cv = doc.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  return cv;
}

// A canvas as an sRGB colour texture; `repeat` makes it tile. The caller disposes it.
export function toTexture(T, cv, { repeat = false, anisotropy = 8 } = {}) {
  const t = new T.CanvasTexture(cv);
  if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
  if (repeat) {
    t.wrapS = T.RepeatWrapping;
    t.wrapT = T.RepeatWrapping;
    t.anisotropy = anisotropy;
  }
  return t;
}

// Draws a mark at (x, y) and again across any edge it spills over.
function wrapped(w, h, x, y, reach, draw) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
    if (x + dx + reach > 0 && x + dx - reach < w && y + dy + reach > 0 && y + dy - reach < h) draw(x + dx, y + dy);
  }
}

function speckle(g, w, h, rand, count, colors, size) {
  for (let i = 0; i < count; i += 1) {
    g.fillStyle = colors[i % colors.length];
    const s = size * (0.5 + rand());
    g.fillRect(rand() * w, rand() * h, s, s);
  }
}

// Road: x runs across the road (edge to edge), y runs along it. Grain, two rubbered tyre lanes, painted edges, dashes.
export const roadCanvas = (doc, { base, line = '#f4f1ea', sand = false }) => paint(doc, 512, 512, (g, w, h) => {
  const rand = seeded(17);
  g.fillStyle = css(base);
  g.fillRect(0, 0, w, h);
  speckle(g, w, h, rand, 5200, sand
    ? ['rgba(255,250,225,0.4)', 'rgba(150,115,60,0.3)', 'rgba(255,235,180,0.3)']
    : ['rgba(255,255,255,0.13)', 'rgba(0,0,0,0.2)', 'rgba(200,205,230,0.1)'], 2.4);
  for (const cx of [0.34, 0.66]) {
    for (let k = 0; k < 4; k += 1) {
      g.fillStyle = sand ? 'rgba(130,95,45,0.07)' : 'rgba(8,6,20,0.07)';
      const half = w * (0.11 - k * 0.022);
      g.fillRect(cx * w - half, 0, half * 2, h);
    }
  }
  g.fillStyle = line;
  g.fillRect(w * 0.03, 0, w * 0.022, h);
  g.fillRect(w * 0.948, 0, w * 0.022, h);
  g.globalAlpha = 0.85;
  g.fillRect(w * 0.488, h * 0.08, w * 0.024, h * 0.42);
  g.globalAlpha = 1;
});

// Lawn: one mown band and one plain band with blade flecks.
export const grassCanvas = (doc, { base }) => paint(doc, 512, 512, (g, w, h) => {
  const rand = seeded(29);
  g.fillStyle = css(base);
  g.fillRect(0, 0, w, h);
  g.fillStyle = css(blend(base, 0xf4ff9a, 0.2));
  g.fillRect(0, 0, w, h / 2);
  const tones = [css(blend(base, 0x0c4a20, 0.4)), css(blend(base, 0xe9ff8a, 0.4)), css(blend(base, 0x2f7a2c, 0.3))];
  g.lineWidth = 2;
  for (let i = 0; i < 2600; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 4 + rand() * 7;
    g.strokeStyle = tones[i % 3];
    wrapped(w, h, x, y, len, (px, py) => {
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + (i % 5) - 2, py - len);
      g.stroke();
    });
  }
});

// Sand: grain and wind ripples.
export const sandCanvas = (doc, { base = 0xf2d999 } = {}) => paint(doc, 512, 512, (g, w, h) => {
  const rand = seeded(41);
  g.fillStyle = css(base);
  g.fillRect(0, 0, w, h);
  speckle(g, w, h, rand, 4200, ['rgba(255,252,230,0.6)', 'rgba(180,135,70,0.28)', 'rgba(255,190,120,0.25)'], 2.6);
  g.lineWidth = 5;
  g.lineCap = 'round';
  for (let row = 0; row < 16; row += 1) {
    for (const [dy, style] of [[0, 'rgba(176,130,62,0.26)'], [5, 'rgba(255,249,220,0.55)']]) {
      g.strokeStyle = style;
      g.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const y = row * 32 + dy + Math.sin((x / w) * Math.PI * 4 + row * 1.7) * 7;
        if (x) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
    }
  }
});

// Sea: deep blue with lighter swell strokes.
export const seaCanvas = (doc, { base }) => paint(doc, 512, 512, (g, w, h) => {
  const rand = seeded(53);
  g.fillStyle = css(base);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 380; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 20 + rand() * 50;
    g.fillStyle = i % 2 ? 'rgba(190,250,255,0.24)' : 'rgba(0,70,150,0.22)';
    wrapped(w, h, x, y, len, (px, py) => {
      g.beginPath();
      g.ellipse(px, py, len, 2 + (i % 3), 0, 0, Math.PI * 2);
      g.fill();
    });
  }
});

// Sparse four-point glints on black, for an additive layer over the sea.
export const glintCanvas = (doc) => paint(doc, 256, 256, (g, w, h) => {
  const rand = seeded(61);
  g.fillStyle = '#000000';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 46; i += 1) {
    const x = 10 + rand() * (w - 20);
    const y = 10 + rand() * (h - 20);
    const r = 3 + rand() * 6;
    g.fillStyle = `rgba(255,255,240,${(0.4 + rand() * 0.6).toFixed(2)})`;
    g.fillRect(x - r, y - 0.8, r * 2, 1.6);
    g.fillRect(x - 0.8, y - r * 0.6, 1.6, r * 1.2);
  }
});

// Two kerb blocks along y, with a lit inner lip.
export const kerbCanvas = (doc, a, b) => paint(doc, 64, 128, (g, w, h) => {
  g.fillStyle = css(a);
  g.fillRect(0, 0, w, h / 2);
  g.fillStyle = css(b);
  g.fillRect(0, h / 2, w, h / 2);
  g.fillStyle = 'rgba(255,255,255,0.3)';
  g.fillRect(8, 0, 12, h);
  g.fillStyle = 'rgba(0,0,0,0.22)';
  g.fillRect(w - 10, 0, 10, h);
});

export const checkerCanvas = (doc, cols = 32, rows = 4) => paint(doc, cols * 8, rows * 8, (g) => {
  for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) {
    g.fillStyle = (i + j) % 2 ? '#171425' : '#ffffff';
    g.fillRect(i * 8, j * 8, 8, 8);
  }
});

// A round soft white dot (particles, glows, light pools).
export const dotCanvas = (doc, core = 0.15) => paint(doc, 64, 64, (g) => {
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, 'rgba(255,255,255,1)');
  f.addColorStop(core, 'rgba(255,255,255,0.95)');
  f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
});

export const cloudCanvas = (doc) => paint(doc, 256, 128, (g) => {
  const rand = seeded(5);
  const puffs = Array.from({ length: 11 }, (_, i) => {
    const x = 46 + (i / 10) * 164;
    const lift = Math.sin((i / 10) * Math.PI);
    return [x, 88 - lift * 26 - rand() * 8, 18 + lift * 24 + rand() * 6];
  });
  for (const [color, dy, k] of [['#c6dcfa', 7, 1], ['#e9f3ff', 1, 0.9], ['#ffffff', -5, 0.72]]) {
    g.fillStyle = color;
    for (const [x, y, r] of puffs) {
      g.beginPath();
      g.arc(x, y + dy, r * k, 0, Math.PI * 2);
      g.fill();
    }
  }
});

// The sky from zenith (top) to horizon; the canvas's lower half sits below the horizon.
export const skyCanvas = (doc, { zenith, mid, horizon, stars = false, glow = null }) => paint(doc, stars ? 2048 : 512, stars ? 1024 : 512, (g, w, h) => {
  const f = g.createLinearGradient(0, 0, 0, h);
  f.addColorStop(0, css(zenith));
  f.addColorStop(0.3, css(mid));
  f.addColorStop(0.48, css(horizon));
  f.addColorStop(1, css(horizon));
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  if (glow !== null) {
    for (let k = 0; k < 5; k += 1) {
      g.fillStyle = `rgba(${(glow >> 16) & 255},${(glow >> 8) & 255},${glow & 255},0.07)`;
      g.fillRect(0, h * (0.4 + k * 0.016), w, h);
    }
  }
  if (stars) {
    const rand = seeded(11);
    for (let i = 0; i < 1100; i += 1) {
      const x = rand() * w;
      const y = rand() * h * 0.45;
      const big = rand() < 0.07;
      g.fillStyle = `rgba(255,${230 + Math.floor(rand() * 25)},${200 + Math.floor(rand() * 55)},${(0.35 + rand() * 0.65).toFixed(2)})`;
      g.fillRect(x, y, big ? 3.5 : 1.6, big ? 2.5 : 1.4);
    }
  }
});

export const moonCanvas = (doc) => paint(doc, 128, 128, (g) => {
  for (const [r, a] of [[64, 0.08], [50, 0.1], [40, 0.16]]) {
    g.fillStyle = `rgba(210,220,255,${a})`;
    g.beginPath();
    g.arc(64, 64, r, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fdf8e2';
  g.beginPath();
  g.arc(64, 64, 30, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(180,170,190,0.45)';
  for (const [x, y, r] of [[54, 54, 7], [76, 66, 5], [60, 78, 4], [72, 48, 3]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
});

// Corner board: three chevrons pointing to +x.
export const chevronCanvas = (doc, back, fore) => paint(doc, 256, 96, (g, w, h) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = css(back);
  g.fillRect(6, 6, w - 12, h - 12);
  g.fillStyle = css(fore);
  for (let i = 0; i < 3; i += 1) {
    const x = 34 + i * 68;
    g.beginPath();
    g.moveTo(x, 14);
    g.lineTo(x + 34, 14);
    g.lineTo(x + 66, h / 2);
    g.lineTo(x + 34, h - 14);
    g.lineTo(x, h - 14);
    g.lineTo(x + 32, h / 2);
    g.closePath();
    g.fill();
  }
});

// A building face: dark wall with a grid of windows, most of them lit.
export const windowCanvas = (doc) => paint(doc, 128, 256, (g, w, h) => {
  const rand = seeded(71);
  g.fillStyle = '#262a62';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#3a3f85';
  g.fillRect(0, 0, w, 10);
  const lit = ['#ffe9a0', '#ffd36b', '#9fe8ff', '#ffb3e0'];
  for (let y = 22; y < h - 14; y += 30) {
    for (let x = 12; x < w - 14; x += 29) {
      const on = rand() < 0.6;
      g.fillStyle = on ? lit[Math.floor(rand() * rand() * 4)] : '#141640';
      g.fillRect(x, y, 17, 18);
      if (on) {
        g.fillStyle = 'rgba(60,30,60,0.35)';
        g.fillRect(x + 8, y, 2, 18);
      }
    }
  }
});

// Neon tube art on a transparent background: 'heart', 'star' or 'paw'.
export const neonCanvas = (doc, kind, color) => paint(doc, 256, 256, (g) => {
  const path = () => {
    g.beginPath();
    if (kind === 'heart') {
      g.moveTo(128, 196);
      g.bezierCurveTo(20, 128, 52, 42, 128, 96);
      g.bezierCurveTo(204, 42, 236, 128, 128, 196);
    } else if (kind === 'star') {
      for (let i = 0; i <= 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 40 : 88;
        g.lineTo(128 + Math.cos(a) * r, 130 + Math.sin(a) * r);
      }
    } else {
      g.ellipse(128, 162, 48, 40, 0, 0, Math.PI * 2);
      for (const [x, y] of [[62, 110], [102, 68], [154, 68], [194, 110]]) {
        g.moveTo(x + 20, y);
        g.arc(x, y, 20, 0, Math.PI * 2);
      }
    }
  };
  g.fillStyle = 'rgba(16,12,48,0.92)';
  g.beginPath();
  g.arc(128, 128, 122, 0, Math.PI * 2);
  g.fill();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  path();
  g.globalAlpha = 0.3;
  g.strokeStyle = css(color);
  g.lineWidth = 30;
  g.stroke();
  g.globalAlpha = 1;
  g.lineWidth = 13;
  g.stroke();
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.arc(128, 128, 118, 0, Math.PI * 2);
  g.strokeStyle = css(color);
  g.lineWidth = 7;
  g.stroke();
});

// Item box face: a white question mark on a soft frame (the material colour tints it).
export const boxCanvas = (doc) => paint(doc, 128, 128, (g) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#b9b9d0';
  g.fillRect(10, 10, 108, 108);
  g.fillStyle = '#d9d9ee';
  g.fillRect(16, 16, 96, 46);
  g.font = '900 92px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 14;
  g.strokeStyle = '#4a3a70';
  g.strokeText('?', 64, 70);
  g.fillStyle = '#ffffff';
  g.fillText('?', 64, 70);
});

// Fresh snow: soft blue dents and a few glints.
export const snowCanvas = (doc, { base }) => paint(doc, 512, 512, (g, w, h) => {
  g.fillStyle = css(base);
  g.fillRect(0, 0, w, h);
  const rand = seeded(29);
  for (let i = 0; i < 120; i += 1) {
    g.fillStyle = i % 2 ? 'rgba(170,205,240,0.16)' : 'rgba(255,255,255,0.4)';
    g.beginPath();
    g.ellipse(50 + rand() * (w - 100), 30 + rand() * (h - 60), 14 + rand() * 34, 5 + rand() * 12, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 160; i += 1) g.fillRect(rand() * w, rand() * h, 2, 2);
});

// Cooled lava: dark plates with glowing cracks between them.
export const lavaCanvas = (doc, { base }) => paint(doc, 512, 512, (g, w, h) => {
  const rand = seeded(83);
  g.fillStyle = css(base);
  g.fillRect(0, 0, w, h);
  speckle(g, w, h, rand, 2600, ['rgba(255,190,190,0.07)', 'rgba(0,0,0,0.22)', 'rgba(150,90,120,0.16)'], 4);
  const cell = w / 4;
  const at = (i, j) => { // the corner (i, j) of the plates, the same across the seams
    const r = seeded(((i + 4) % 4) * 17 + ((j + 4) % 4) * 71);
    return [i * cell + (r() - 0.5) * cell * 0.6, j * cell + (r() - 0.5) * cell * 0.6];
  };
  g.lineCap = 'round';
  for (const [color, width] of [['rgba(255,80,20,0.28)', 17], ['#e8481a', 6], ['#ffd05a', 2]]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let i = -1; i <= 4; i += 1) for (let j = -1; j <= 4; j += 1) {
      if ((i + 4) % 4 !== 1 || (j + 4) % 4 !== 2) { g.moveTo(...at(i, j)); g.lineTo(...at(i + 1, j)); }
      if ((i + 4) % 4 !== 3 || (j + 4) % 4 !== 0) { g.moveTo(...at(i, j)); g.lineTo(...at(i, j + 1)); }
    }
    g.stroke();
  }
});

// Seven stripes across the road with a glitter of small stars.
export const rainbowCanvas = (doc) => paint(doc, 512, 512, (g, w, h) => {
  const colors = [0xff4d6d, 0xff9a3d, 0xffe14a, 0x4fd07a, 0x3fb8ff, 0x5a6bff, 0xb35aff];
  const step = w / colors.length;
  colors.forEach((c, i) => {
    g.fillStyle = css(c);
    g.fillRect(i * step, 0, step + 1, h);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(i * step, 0, 4, h);
  });
  const rand = seeded(17);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 90; i += 1) {
    const [x, y, r] = [rand() * w, 6 + rand() * (h - 12), 2 + rand() * 5];
    g.beginPath();
    g.moveTo(x, y - r); g.lineTo(x + r * 0.3, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.3, y);
    g.fill();
    g.fillRect(x - r, y - 1, r * 2, 2);
  }
});

// A boost pad: bright arrows that point along +v.
export const padCanvas = (doc) => paint(doc, 128, 128, (g, w, h) => {
  g.fillStyle = '#ff7a1f';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i += 1) {
    const y = i * 64;
    g.fillStyle = '#fff06a';
    g.beginPath();
    g.moveTo(8, y + 56); g.lineTo(64, y + 8); g.lineTo(120, y + 56); g.lineTo(120, y + 34); g.lineTo(64, y - 12); g.lineTo(8, y + 34);
    g.fill();
  }
});
