// Paw Valley creature art (S4), one renderer per species (hedgehog, turtle, firefly, rabbit, owl), copied from paw-valley/main.js drawCreature.
// Each draws around (x, y) at the art's native size when r = 20 (the radius Paw Valley draws its dog at).
import { circle, ellipse, glow } from '../dog.js';

// Shared frame: gentle bob, ground shadow and r-based scaling; `art` draws the species at the origin.
function creature(art) {
  return (ctx, character, x, y, r, time) => {
    const bob = Math.sin(time * 2.4 + x) * 1.5 * (r / 20);
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(r / 20, r / 20);
    ellipse(ctx, 0, 14, 13, 4, 'rgba(60,30,90,0.18)');
    art(ctx, time);
    ctx.restore();
  };
}

const hedgehog = creature((ctx) => {
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 4 - 3, -2);
    ctx.lineTo(i * 4 - 8, -16 - Math.abs(i));
    ctx.lineTo(i * 4 + 2, -4);
    ctx.fillStyle = '#6b4a35';
    ctx.fill();
  }
  ellipse(ctx, 0, 2, 14, 12, '#946a4a');
  ellipse(ctx, 7, 6, 8, 7, '#f2d3b0');
  circle(ctx, 11, 3, 1.8, '#2a1a30');
  circle(ctx, 15, 6, 2.2, '#2a1a30');
  ellipse(ctx, 0, -14, 8, 5, '#fff'); // chef hat
  ctx.fillStyle = '#fff';
  ctx.fillRect(-7, -14, 14, 6);
});

const turtle = creature((ctx) => {
  ellipse(ctx, -2, 4, 15, 11, '#3d9a6a');
  ellipse(ctx, -2, 2, 11, 7, '#58bd88');
  circle(ctx, 14, 6, 6, '#a6dca0');
  circle(ctx, 16, 4, 1.6, '#2a1a30');
  ellipse(ctx, -2, -2, 7, 4, '#e0218a'); // mail bag
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-7, -5, 10, 6);
});

const firefly = creature((ctx, time) => {
  ellipse(ctx, -8, -8 + Math.sin(time * 14) * 2, 9, 4, 'rgba(200,235,255,0.8)', -0.6);
  ellipse(ctx, 0, -9 + Math.sin(time * 14 + 1) * 2, 9, 4, 'rgba(200,235,255,0.8)', 0.4);
  glow(ctx, -7, 6, 24, '255,235,120', 0.55 + Math.sin(time * 4) * 0.15);
  ellipse(ctx, -7, 6, 8, 6, '#ffe46a');
  ellipse(ctx, 4, 0, 9, 7, '#5b4a78');
  circle(ctx, 11, -1, 1.6, '#fff');
});

const rabbit = creature((ctx) => {
  ellipse(ctx, -5, -20, 3.5, 11, '#f4ece6', -0.15);
  ellipse(ctx, 5, -20, 3.5, 11, '#f4ece6', 0.15);
  ellipse(ctx, -5, -20, 1.6, 8, '#f7b7d2', -0.15);
  ellipse(ctx, 5, -20, 1.6, 8, '#f7b7d2', 0.15);
  ellipse(ctx, 0, 4, 13, 12, '#f4ece6');
  circle(ctx, -4, 0, 1.8, '#2a1a30');
  circle(ctx, 4, 0, 1.8, '#2a1a30');
  circle(ctx, 0, 4, 2, '#f08cb4');
  ellipse(ctx, 0, -9, 13, 3.5, '#e8c46a'); // straw hat brim
  ellipse(ctx, 0, -12, 7, 5, '#f0d27c');
});

const owl = creature((ctx) => {
  ellipse(ctx, 0, 2, 13, 15, '#8a6a52');
  ellipse(ctx, 0, 6, 8, 9, '#d8bf9f');
  circle(ctx, -5, -4, 6, '#fff');
  circle(ctx, 5, -4, 6, '#fff');
  circle(ctx, -5, -4, 2.6, '#2a1a30');
  circle(ctx, 5, -4, 2.6, '#2a1a30');
  ctx.strokeStyle = '#4a2a5e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-5, -4, 6, 0, Math.PI * 2);
  ctx.arc(5, -4, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.lineTo(0, 4);
  ctx.lineTo(3, 0);
  ctx.fillStyle = '#f2b44a';
  ctx.fill();
});

export const CREATURE_RENDERERS = { hedgehog, turtle, firefly, rabbit, owl };
