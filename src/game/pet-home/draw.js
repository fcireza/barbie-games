// The pieces Paw Home draws with: text, plates, buttons, icons and the art that is painted once per scale and then copied. No state of the game here.
import { heart } from '../dog.js';
import { createBaker, roundRect, drawPanel } from '../art.js';
import { paintRoom, paintBowl, paintBall, paintBallShine, paintSponge, paintShelf, paintLamp, paintPiece, BED, paintBed, paintCan } from './rooms.js';
import { skyOf } from './garden.js';
import { W, H, ROOMS, fitText } from './view.js';

export const PINK = '#e0218a';
export const INK = '#5a2a6a';
const FONT = 'system-ui, sans-serif';

export function text(ctx, str, x, y, size, color, align = 'center', maxWidth) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (maxWidth) ctx.fillText(str, x, y, maxWidth);
  else ctx.fillText(str, x, y);
}
export function textBox(ctx, str, r, color, max = 18) {
  const f = fitText(str, r.w - 8, r.h, max);
  const lh = f.size * 1.2;
  const y0 = r.y + r.h / 2 - (f.lines.length * lh) / 2 + lh / 2;
  f.lines.forEach((line, i) => text(ctx, line, r.x + r.w / 2, y0 + i * lh, f.size, color, 'center', r.w - 8));
}
// ---- Baked art: painted once per backing scale, then blitted (art.js createBaker). Keys hold sizes and states only. ----
export const baker = createBaker();
export let artScale = 1; // the backing scale the sprites are baked at
export const setArtScale = (scale) => {
  artScale = scale;
  baker.setScale(scale);
};
// A rounded card with depth, a gold rim and a soft shadow, behind everything that carries text.
export function plate(ctx, r, alpha = 0.94, radius = 14) {
  const rad = Math.min(radius, r.h / 2);
  baker.draw(ctx, `plate:${Math.round(r.w)}x${Math.round(r.h)}:${alpha}:${radius}`, r.x, r.y, r.w, r.h, (g) => {
    drawPanel(g, 0, 0, r.w, r.h, { r: rad, top: `rgba(255,252,248,${alpha})`, bottom: `rgba(252,230,240,${alpha})`, stroke: '#c9822f', line: 2 });
  }, 24);
}
// A button with a lip. `kind`: cream, on (selected), alarm (armed or muted), gift.
const BUTTON = {
  cream: { top: '#ffffff', bottom: '#fbdcec', lip: '#b8588c', stroke: '#c4337a' },
  on: { top: '#e8388f', bottom: '#b50f6c', lip: '#6e0a44', stroke: '#ffd566' },
  alarm: { top: '#fff0ee', bottom: '#ffd0ca', lip: '#a63a30', stroke: '#b3261e' },
  gift: { top: '#fff8c8', bottom: '#ffdc6a', lip: '#b98a1c', stroke: '#c4337a' },
};
export function candy(ctx, r, kind, radius = 18) {
  const c = BUTTON[kind];
  baker.draw(ctx, `candy:${Math.round(r.w)}x${Math.round(r.h)}:${kind}`, r.x, r.y, r.w, r.h, (g) => {
    const k = Math.min(radius, r.h / 2);
    roundRect(g, 0, 3, r.w, r.h - 1, k);
    g.fillStyle = c.lip;
    g.fill();
    drawPanel(g, 0, 0, r.w, r.h - 2, { r: k, top: c.top, bottom: c.bottom, stroke: c.stroke, line: 2.5, shadow: false, sheen: 'rgba(255,255,255,0.55)' });
  }, 6);
}
const skyKey = (room, hour) => (room === 'jardin' ? skyOf(hour) : '');
export function roomArt(ctx, room, hour) {
  const sky = skyKey(room, hour);
  baker.draw(ctx, `room:${room}:${sky}`, 0, 0, W, H, (g) => paintRoom(g, room, W, H, sky));
}

// The tub and the bed are two pieces each, baked per pet size: the BACK is drawn before the pet and the FRONT after it, so the pet
// stands in the water and lies under the blanket. Every piece is anchored the same way: its floor line is `ch - 0.1 rr` from the top.
const PIECES = ['tubBack', 'tubFront', 'bedBack', 'bedFront'];
const pieceRadius = (r) => Math.max(8, Math.round(r / 4) * 4);
export function drawPiece(ctx, kind, r, x, floorY) {
  const rr = pieceRadius(r);
  const cw = Math.ceil(rr * 2.6);
  const ch = Math.ceil(rr * 1.7);
  const k = r / rr;
  ctx.save();
  ctx.translate(x, floorY);
  ctx.scale(k, k);
  baker.draw(ctx, `piece:${kind}:${rr}`, -cw / 2, -(ch - 0.1 * rr), cw, ch, (g) => paintPiece(kind, g, cw, ch, rr));
  ctx.restore();
}
// One sprite per call, drawn off the canvas so it is only baked (rooms first, then the pieces of the current pet size).
// True when it baked one: there may be more.
export const warmed = new Set();
export function warmSprites(ctx, r, hour) {
  const jobs = [...ROOMS.map((room) => [`room:${room}:${skyKey(room, hour)}`, () => roomArt(ctx, room, hour)]), ...PIECES.map((kind) => [`piece:${kind}:${pieceRadius(r)}`, () => drawPiece(ctx, kind, r, 0, 0)])];
  const missing = jobs.find(([key]) => !warmed.has(key));
  if (!missing) return false;
  warmed.add(missing[0]);
  ctx.save();
  ctx.translate(-4000, -4000);
  missing[1]();
  ctx.restore();
  return true;
}

// ---- Objects and need icons ----
export function drawBowl(ctx, r, kibble) {
  const n = Math.max(0, Math.min(8, kibble));
  baker.draw(ctx, `bowl:${Math.round(r.w)}:${n}`, r.x, r.y, r.w, r.h, (g) => paintBowl(g, r.w, n), 8);
}
export function drawBall(ctx, cx, cy, rad, spin) {
  const k = Math.round(rad);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.save();
  ctx.rotate(spin);
  baker.draw(ctx, `ball:${k}`, -rad, -rad, rad * 2, rad * 2, (g) => paintBall(g, rad), 2);
  ctx.restore();
  baker.draw(ctx, `ball-shine:${k}`, -rad, -rad, rad * 2, rad * 2, (g) => paintBallShine(g, rad), 3);
  ctx.restore();
}
export function drawSponge(ctx, cx, cy, s, foam) {
  baker.draw(ctx, `sponge:${Math.round(s)}:${foam}`, cx - s, cy - s, s * 2, s * 1.7, (g) => paintSponge(g, s, s, s, foam), 6);
}
// The shelf of the Baño: a plank with a soap bar and the sponge (an empty plank while the sponge is in the player's hand).
export function drawShelf(ctx, r, withSponge) {
  const y = r.y + r.h - 26;
  baker.draw(ctx, `shelf:${Math.round(r.w)}x${Math.round(r.h)}`, r.x, r.y, r.w, r.h, (g) => paintShelf(g, r.w, r.h), 8);
  if (withSponge) drawSponge(ctx, r.x + r.w * 0.38, y - r.h * 0.17, r.h * 0.28, false);
  else { ctx.setLineDash([6, 5]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; roundRect(ctx, r.x + r.w * 0.38 - r.h * 0.22, y - r.h * 0.17 - r.h * 0.14, r.h * 0.44, r.h * 0.28, 8); ctx.stroke(); ctx.setLineDash([]); }
}
// The bedside table and lamp of the Dormitorio; it glows unless she sleeps.
export function drawLamp(ctx, r, on) {
  baker.draw(ctx, `lamp:${Math.round(r.w)}:${on}`, r.x, r.y, r.w, r.h, (g) => paintLamp(g, r.w, on), 34);
}
// The watering can and the flower bed of the garden.
export function drawCan(ctx, r) {
  baker.draw(ctx, `can:${Math.round(r.w)}`, r.x, r.y, r.w, r.h, (g) => paintCan(g, r.w), 10);
}
export function drawBed(ctx, { flowers, growing }) {
  baker.draw(ctx, `bed:${flowers}:${growing}`, BED.x, BED.y, BED.w, BED.h, (g) => paintBed(g, flowers, growing), 10);
}
// The paw of the garden button while there is a visitor.
export function pawMark(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#8a4fc0';
  ctx.stroke();
  ctx.fillStyle = '#8a4fc0';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.45, r * 0.8, r * 0.65, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [dx, dy] of [[-0.95, -0.35], [-0.35, -0.95], [0.35, -0.95], [0.95, -0.35]]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
// Room button icons: a house, a bowl, soap bubbles, a bed, a flower.
export function roomIcon(ctx, room, cx, cy, s, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (room === 'sala') {
    ctx.moveTo(cx - s, cy - s * 0.05);
    ctx.lineTo(cx, cy - s * 0.95);
    ctx.lineTo(cx + s, cy - s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - s * 0.7, cy - s * 0.05, s * 1.4, s * 0.95);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(cx - s * 0.18, cy + s * 0.25, s * 0.36, s * 0.65);
  } else if (room === 'cocina') {
    ctx.moveTo(cx - s, cy - s * 0.1);
    ctx.quadraticCurveTo(cx - s * 0.8, cy + s * 0.9, cx, cy + s * 0.9);
    ctx.quadraticCurveTo(cx + s * 0.8, cy + s * 0.9, cx + s, cy - s * 0.1);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy - s * 0.35, s * 0.22, 0, Math.PI * 2); ctx.fill(); }
  } else if (room === 'bano') {
    for (const [dx, dy, k] of [[-0.4, 0.35, 0.5], [0.45, 0.5, 0.38], [0.05, -0.45, 0.55]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * k, 0, Math.PI * 2); ctx.stroke(); }
    ctx.beginPath();
    ctx.arc(cx - s * 0.05, cy - s * 0.55, s * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (room === 'jardin') {
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * s * 0.55, cy + Math.sin(a) * s * 0.55, s * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  } else {
    ctx.fillRect(cx - s, cy - s * 0.75, s * 0.28, s * 1.65);
    ctx.fillRect(cx - s, cy + s * 0.1, s * 2, s * 0.32);
    ctx.fillRect(cx + s * 0.78, cy - s * 0.05, s * 0.22, s * 0.95);
    roundRect(ctx, cx - s * 0.6, cy - s * 0.3, s * 0.7, s * 0.34, s * 0.14);
    ctx.fill();
  }
}
export function needIcon(ctx, need, r, color) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const s = r.w / 2;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (need === 'food') {
    ctx.moveTo(cx - s, cy - s * 0.1);
    ctx.quadraticCurveTo(cx - s * 0.8, cy + s * 0.9, cx, cy + s * 0.9);
    ctx.quadraticCurveTo(cx + s * 0.8, cy + s * 0.9, cx + s, cy - s * 0.1);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy - s * 0.35, s * 0.2, 0, Math.PI * 2); ctx.fill(); }
  } else if (need === 'play') {
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.5, -0.9, 0.9);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  } else if (need === 'sleep') {
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.45, cy - s * 0.25, s * 0.75, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  } else if (need === 'clean') {
    for (const [dx, dy, k] of [[-0.35, 0.3, 0.5], [0.35, 0.45, 0.4], [0.05, -0.4, 0.55]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * k, 0, Math.PI * 2); ctx.stroke(); }
  } else heart(ctx, cx, cy, s * 0.95, color);
}

// The shop button's bag: a handle and a body with a heart.
export function bagIcon(ctx, cx, cy, s, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.35, s * 0.42, Math.PI, 0);
  ctx.stroke();
  roundRect(ctx, cx - s * 0.85, cy - s * 0.35, s * 1.7, s * 1.3, s * 0.2);
  ctx.fillStyle = color;
  ctx.fill();
  heart(ctx, cx, cy + s * 0.3, s * 0.34, color === '#ffffff' ? PINK : '#ffffff');
}

// The gift button's icon: a wrapped present (box, lid, ribbon and a bow), flat fills.
export function giftIcon(ctx, cx, cy, s) {
  roundRect(ctx, cx - s * 0.85, cy - s * 0.1, s * 1.7, s * 1.05, s * 0.12);
  ctx.fillStyle = '#ff7eb6';
  ctx.fill();
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.strokeStyle = '#b2276f';
  ctx.stroke();
  roundRect(ctx, cx - s * 0.95, cy - s * 0.5, s * 1.9, s * 0.45, s * 0.1);
  ctx.fillStyle = '#ffa8d0';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(cx - s * 0.14, cy - s * 0.5, s * 0.28, s * 1.45);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * s * 0.34, cy - s * 0.7, s * 0.34, s * 0.2, side * -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, s * 0.08);
    ctx.strokeStyle = '#d99a00';
    ctx.stroke();
  }
}

// The speaker button's icon: a speaker with sound waves, or struck through when muted (drawn, no emoji fonts).
export function drawSpeaker(ctx, r, muted) {
  const u = Math.min(r.w, r.h) / 44;
  ctx.save();
  ctx.translate(r.x + r.w / 2 - 3 * u, r.y + r.h / 2);
  ctx.scale(u, u);
  ctx.beginPath();
  ctx.moveTo(-11, -5);
  ctx.lineTo(-5, -5);
  ctx.lineTo(3, -12);
  ctx.lineTo(3, 12);
  ctx.lineTo(-5, 5);
  ctx.lineTo(-11, 5);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  if (!muted) {
    for (const rad of [7, 13]) {
      ctx.beginPath();
      ctx.arc(3, 0, rad, -0.85, 0.85);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(16, 14);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#b3261e';
    ctx.stroke();
  }
  ctx.restore();
}
