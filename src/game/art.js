// Shared art kit of the original games: sharp canvas, sprite baker, lettering, panels, pick cards and scene pieces.
// Everything draws in logical units (960 x 540). No DOM at import time; original canvas art only, no image files.
// Rule of thumb: whatever needs gradients or blur is painted once through a baker and blitted every frame.
import { mix, circle, ellipse, stops, glow, sparkle } from './dog.js';
import { characters } from './characters/index.js';

export const LOGICAL_W = 960;
export const LOGICAL_H = 540;
const MAX_SCALE = 2;
const TAU = Math.PI * 2;

// Rounded faces first; every device falls back to its own system font.
export const DISPLAY_FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Quicksand", system-ui, sans-serif';
export const BODY_FONT = 'system-ui, sans-serif';

// ---- Sharp canvas ----

// Backing pixels per logical unit: rounded up in quarter steps so a resize drag does not rebake on every pixel.
export function backingScale(clientW, dpr = 1, logicalW = LOGICAL_W) {
  const raw = (clientW * dpr) / logicalW;
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  return Math.min(MAX_SCALE, Math.max(1, Math.ceil(raw * 4 - 1e-6) / 4));
}

// Call at the start of every frame: sizes the backing store and leaves ctx in logical units. Returns the scale.
// Writing canvas.width clears the canvas, so it only happens when the size changes.
export function fitCanvas(canvas, ctx, dpr = globalThis.devicePixelRatio || 1, w = LOGICAL_W, h = LOGICAL_H) {
  const scale = backingScale(canvas.clientWidth, dpr, w);
  canvas.logicalWidth = w; // safe-area.js measures in these units
  canvas.logicalHeight = h;
  const bw = Math.round(w * scale);
  const bh = Math.round(h * scale);
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return scale;
}

const domCanvas = () => (typeof document === 'undefined' ? null : document.createElement('canvas'));

// Paint-once sprites at the current backing scale. Keys must be bounded (no time or positions in them).
export function createBaker({ makeCanvas = domCanvas } = {}) {
  const cache = new Map();
  let scale = 1;
  return {
    setScale(next) {
      if (next === scale) return;
      scale = next;
      cache.clear();
    },
    clear: () => cache.clear(),
    // paint(g) draws in logical units with the origin at the sprite's top-left; `pad` leaves room for shadows and glows.
    draw(ctx, key, x, y, w, h, paint, pad = 0) {
      let c = cache.get(key);
      if (!c) {
        c = makeCanvas?.();
        if (c) {
          c.width = Math.max(1, Math.ceil((w + pad * 2) * scale));
          c.height = Math.max(1, Math.ceil((h + pad * 2) * scale));
          const g = c.getContext('2d');
          g.scale(scale, scale);
          g.translate(pad, pad);
          paint(g);
          cache.set(key, c);
        }
      }
      if (c) {
        ctx.drawImage(c, x - pad, y - pad, w + pad * 2, h + pad * 2);
        return;
      }
      ctx.save();
      ctx.translate(x, y);
      paint(ctx);
      ctx.restore();
    },
  };
}

// ---- Small tools ----

// Deterministic noise in [0, 1): scenery keeps its place between frames and reloads.
export function pseudo(n) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}
export const wrapHue = (h) => ((h % 360) + 360) % 360;

export function roundRect(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

export function vertical(ctx, y0, y1, list) {
  return stops(ctx.createLinearGradient(0, y0, 0, y1), list);
}

export function polygon(ctx, points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

// Runs paint with a drop shadow. Shadows are slow: only use this inside a baker.
export function withShadow(ctx, { color = 'rgba(30,10,50,0.35)', blur = 14, dy = 6 }, paint) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = dy;
  paint(ctx);
  ctx.restore();
}

// ---- Lettering and surfaces ----

// Plain text, shrunk (never squashed) to maxWidth. Returns the size used.
export function fitLabel(ctx, str, x, y, size, fill, { align = 'center', maxWidth = 0, weight = 700, font = BODY_FONT, outline = '', outlineWidth = 4 } = {}) {
  let px = size;
  ctx.font = `${weight} ${px}px ${font}`;
  if (maxWidth > 0) {
    const w = ctx.measureText(str)?.width || 0;
    if (w > maxWidth) {
      px = Math.floor((size * maxWidth) / w);
      ctx.font = `${weight} ${px}px ${font}`;
    }
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = outlineWidth;
    ctx.strokeStyle = outline;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
  return px;
}

// Sticker lettering for titles: dark edge, white rim and a two-tone fill.
export function drawTitle(ctx, str, x, y, size, { top = '#ffffff', bottom = '#ffd1ec', rim = '#c5167a', edge = 'rgba(40,8,60,0.55)', maxWidth = 0, align = 'center' } = {}) {
  let px = size;
  ctx.font = `900 ${px}px ${DISPLAY_FONT}`;
  const w = maxWidth > 0 ? ctx.measureText(str)?.width || 0 : 0;
  if (w > maxWidth) {
    px = Math.floor((size * maxWidth) / w);
    ctx.font = `900 ${px}px ${DISPLAY_FONT}`;
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = px * 0.34;
  ctx.strokeStyle = edge;
  ctx.strokeText(str, x, y + px * 0.07);
  ctx.lineWidth = px * 0.24;
  ctx.strokeStyle = rim;
  ctx.strokeText(str, x, y);
  ctx.fillStyle = vertical(ctx, y - px * 0.5, y + px * 0.5, [[0.1, top], [0.9, bottom]]);
  ctx.fillText(str, x, y);
}

// A solid surface with depth: soft shadow, vertical shade, light top edge. Bake it (see createBaker) when it is static.
export function drawPanel(ctx, x, y, w, h, { r = 18, top = '#ffffff', bottom = '#fdeaf6', stroke = 'rgba(197,22,122,0.45)', line = 2, shadow = true, sheen = 'rgba(255,255,255,0.7)' } = {}) {
  const body = (g) => {
    roundRect(g, x, y, w, h, r);
    g.fillStyle = vertical(g, y, y + h, [[0, top], [1, bottom]]);
    g.fill();
  };
  if (shadow) withShadow(ctx, {}, body);
  else body(ctx);
  roundRect(ctx, x + 1.5, y + 1.5, w - 3, h - 3, r - 1.5);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = sheen;
  ctx.stroke();
  if (stroke) {
    roundRect(ctx, x, y, w, h, r);
    ctx.lineWidth = line;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

// A chunky candy button with a lip; `pressed` sinks it onto the lip.
export function drawButton(ctx, x, y, w, h, str, { color = '#e0218a', ink = '#ffffff', size = 20, pressed = false, disabled = false } = {}) {
  const lip = Math.min(6, h * 0.12);
  const dy = pressed ? lip : 0;
  const base = disabled ? '#8d8398' : color;
  roundRect(ctx, x, y + lip, w, h - lip, h / 2);
  ctx.fillStyle = mix(base, -0.4);
  ctx.fill();
  roundRect(ctx, x, y + dy, w, h - lip, h / 2);
  ctx.fillStyle = vertical(ctx, y + dy, y + h - lip + dy, [[0, mix(base, disabled ? 0 : 0.12)], [1, mix(base, -0.14)]]);
  ctx.fill();
  roundRect(ctx, x + h * 0.22, y + dy + 3, w - h * 0.44, h * 0.2, h * 0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fill();
  fitLabel(ctx, str, x + w / 2, y + dy + (h - lip) / 2 + 1, size, ink, { maxWidth: w - h * 0.6 });
}

// A prompt on a dark pill, readable over any scene.
export function drawHint(ctx, str, x, y, { size = 18, maxWidth = LOGICAL_W - 80, fill = 'rgba(24,8,48,0.72)', ink = '#ffffff' } = {}) {
  ctx.font = `700 ${size}px ${BODY_FONT}`;
  const w = Math.min(maxWidth, ctx.measureText(str)?.width || 0) + size * 2;
  roundRect(ctx, x - w / 2, y - size, w, size * 2, size);
  ctx.fillStyle = fill;
  ctx.fill();
  fitLabel(ctx, str, x, y + 1, size, ink, { maxWidth });
}

// ---- Character pick cards ----

// Each dog gets a backdrop that contrasts with its fur: white Barbie on magenta, black Lula on lilac, golden Milo on blue.
export const PICK_THEMES = {
  barbie: { top: '#ff6fb5', bottom: '#a3146f', ray: 'rgba(255,214,236,0.2)', plate: '#7d0f55' },
  lula: { top: '#e3ccff', bottom: '#9a6be8', ray: 'rgba(255,255,255,0.3)', plate: '#4b2a92' },
  milo: { top: '#6fd0ff', bottom: '#2368c9', ray: 'rgba(235,250,255,0.24)', plate: '#154a94' },
};

// Real sizes differ by 2x; on a portrait card that leaves the small dogs lost, so the gap is softened, not removed.
export const portraitRadius = (scale, maxScale, maxR) => maxR * (scale / maxScale) ** 0.45;

function paintPickCard(g, w, h, theme) {
  withShadow(g, { blur: 16, dy: 7, color: 'rgba(20,5,45,0.45)' }, () => {
    roundRect(g, 0, 0, w, h, 22);
    g.fillStyle = '#ffffff';
    g.fill();
  });
  const m = 6;
  g.save();
  roundRect(g, m, m, w - m * 2, h - m * 2, 17);
  g.clip();
  g.fillStyle = vertical(g, 0, h, [[0, theme.top], [1, theme.bottom]]);
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h * 0.42;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU + 0.13;
    polygon(g, [[cx, cy], [cx + Math.cos(a) * h, cy + Math.sin(a) * h], [cx + Math.cos(a + 0.26) * h, cy + Math.sin(a + 0.26) * h]], theme.ray);
  }
  glow(g, cx, cy, h * 0.5, '255,255,255', 0.35);
  for (let i = 0; i < 9; i += 1) sparkle(g, w * (0.08 + pseudo(i) * 0.84), h * (0.05 + pseudo(i + 40) * 0.55), 3 + pseudo(i + 80) * 5, 'rgba(255,255,255,0.6)');
  // pedestal
  const py = h * 0.7;
  ellipse(g, cx, py + 9, w * 0.35, h * 0.055, 'rgba(20,5,45,0.3)');
  g.fillStyle = mix(theme.plate, 0.25);
  g.fillRect(cx - w * 0.33, py, w * 0.66, 8);
  ellipse(g, cx, py + 8, w * 0.33, h * 0.045, mix(theme.plate, 0.25));
  ellipse(g, cx, py, w * 0.33, h * 0.045, mix(theme.plate, 0.62));
  // name plate
  g.fillStyle = theme.plate;
  g.fillRect(0, h * 0.78, w, h);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(0, h * 0.78, w, 2);
  g.restore();
}

// A whole pick card in `rect`. `on` = selected: gold frame, a small lift, full light; the others are dimmed.
// options: { id, name, description, on, time, look, reduced }
export function drawPickCard(ctx, baker, rect, { id, name, description = '', on = false, time = 0, look, reduced = false, paint = null }) {
  const { w, h } = rect;
  const theme = PICK_THEMES[id] || PICK_THEMES.barbie;
  const lift = on ? 6 + (reduced ? 0 : Math.sin(time * 3) * 1.5) : 0;
  const x = rect.x;
  const y = rect.y - lift;
  baker.draw(ctx, `pick:${id}:${w}:${h}`, x, y, w, h, (g) => paintPickCard(g, w, h, theme), 26);
  const players = characters.list({ role: 'player' });
  const maxScale = Math.max(...players.map((p) => p.scale));
  const scale = players.find((p) => p.id === id)?.scale ?? 1;
  const r = portraitRadius(scale, maxScale, Math.min(w / 2.5, (h * 0.68) / 2.35));
  ellipse(ctx, x + w / 2, y + h * 0.7, r * 0.62, h * 0.022, 'rgba(20,5,45,0.35)');
  // the paws rest 1.1 radii below the centre, on the pedestal
  if (paint) paint(x + w / 2, y + h * 0.71, r);
  else characters.drawFitted(ctx, id, x + w / 2, y + h * 0.705 - r * 1.1, r, on && !reduced ? time : 0, look);
  fitLabel(ctx, name, x + w / 2, y + h * (description ? 0.85 : 0.88), Math.min(28, h * 0.1), '#ffffff', { maxWidth: w - 28, weight: 800, font: DISPLAY_FONT });
  if (description) fitLabel(ctx, description, x + w / 2, y + h * 0.935, Math.min(18, h * 0.064), '#ffffff', { maxWidth: w - 22, weight: 600 });
  roundRect(ctx, x + 1, y + 1, w - 2, h - 2, 21);
  if (on) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffd23f';
    ctx.stroke();
    // a pointer as well as the colour: the choice must read without hue
    polygon(ctx, [[x + w / 2 - 13, y - 14], [x + w / 2 + 13, y - 14], [x + w / 2, y + 3]], '#ffd23f');
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#7a4a00';
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(25,8,50,0.12)';
    ctx.fill();
  }
}

// ---- Scene pieces: paint these inside a baker ----

export function paintSky(g, w, h, list) {
  g.fillStyle = vertical(g, 0, h, list);
  g.fillRect(0, 0, w, h);
}

// Sun or moon: a disc in layered light.
export function paintSun(g, x, y, r, rgb, core = '#fffbe8') {
  glow(g, x, y, r * 6, rgb, 0.35);
  glow(g, x, y, r * 2.6, rgb, 0.6);
  circle(g, x, y, r, core);
}

// A ridge from x = 0 to w. `rough` 0 = rolling hills, 1 = jagged peaks. A light rim follows the crest.
export function paintRidge(g, w, h, { base, height, seed = 1, rough = 0, top, bottom, rim = '', step = 8 }) {
  const crest = (x) => {
    const u = x / w;
    const roll = Math.sin(u * 5.1 + seed) * 0.5 + Math.sin(u * 11.3 + seed * 2.7) * 0.25 + Math.sin(u * 2.3 + seed * 0.6) * 0.25;
    const peaks = Math.abs(((u * 6 + seed * 0.37) % 1) * 2 - 1) * 0.7 + Math.abs(((u * 15 + seed) % 1) * 2 - 1) * 0.3;
    return base - height * ((1 - rough) * (roll * 0.5 + 0.5) + rough * peaks);
  };
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += step) g.lineTo(x, crest(x));
  g.lineTo(w, crest(w));
  g.lineTo(w, h);
  g.closePath();
  g.fillStyle = vertical(g, base - height, h, [[0, top], [1, bottom]]);
  g.fill();
  if (rim) {
    g.beginPath();
    for (let x = 0; x <= w; x += step) (x ? g.lineTo(x, crest(x)) : g.moveTo(x, crest(x)));
    g.strokeStyle = rim;
    g.lineWidth = 2.5;
    g.stroke();
  }
  return crest;
}

// A cumulus about 2.6 x `s` wide centred on (x, y): shaded underside, lit crown.
export function paintCloud(g, x, y, s, { light = '#ffffff', shade = '#c9d8f2', seed = 1, alpha = 1 } = {}) {
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const u = i / 8 - 0.5;
    return [x + u * s * 2, y - Math.cos(u * Math.PI) * s * 0.42 * (0.7 + pseudo(seed + i) * 0.6), s * (0.3 + 0.24 * Math.cos(u * Math.PI) + pseudo(seed + i * 3) * 0.08)];
  });
  g.save();
  g.globalAlpha *= alpha;
  for (const [px, py, pr] of puffs) circle(g, px, py + pr * 0.22, pr, shade);
  for (const [px, py, pr] of puffs) circle(g, px - pr * 0.08, py - pr * 0.06, pr * 0.92, mix(shade, 0.5));
  for (const [px, py, pr] of puffs) circle(g, px - pr * 0.16, py - pr * 0.2, pr * 0.72, light);
  g.restore();
}

// Slanted beams from the top-left corner region; keep alpha low.
export function paintShafts(g, w, h, { rgb = '255,240,200', alpha = 0.16, count = 5, lean = 0.45, seed = 3 } = {}) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i += 1) {
    const x = w * (0.02 + (i / count) * 0.9 + pseudo(seed + i) * 0.06);
    const width = w * (0.03 + pseudo(seed + i * 7) * 0.06);
    const f = g.createLinearGradient(0, 0, 0, h);
    stops(f, [[0, `rgba(${rgb},${alpha})`], [1, `rgba(${rgb},0)`]]);
    polygon(g, [[x, 0], [x + width, 0], [x + width * 1.8 - h * lean, h], [x - h * lean, h]], f);
  }
  g.restore();
}

export function paintVignette(g, w, h, rgb = '30,8,50', alpha = 0.32) {
  const f = g.createRadialGradient(w / 2, h * 0.46, h * 0.42, w / 2, h / 2, w * 0.66);
  stops(f, [[0, `rgba(${rgb},0)`], [1, `rgba(${rgb},${alpha})`]]);
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
}

// Slow drifting motes over a scene (live, cheap: plain dots). Under reduced motion they hang still.
export function drawMotes(ctx, time, { w = LOGICAL_W, h = LOGICAL_H, count = 24, color = '#ffffff', size = 2.4, speed = 9, reduced = false, seed = 5 } = {}) {
  const t = reduced ? 0 : time;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const a = pseudo(seed + i);
    const b = pseudo(seed + i * 5 + 1);
    const y = h - (((b * h + t * speed * (0.5 + a)) % (h + 20)) - 10);
    const x = a * w + Math.sin(t * 0.5 + i * 1.7) * 14;
    ctx.globalAlpha = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.1));
    ctx.beginPath();
    ctx.arc(x, y, size * (0.5 + b), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
