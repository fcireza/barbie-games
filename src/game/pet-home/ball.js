// Casa de Patitas ball (S7). Pure: no DOM, no clock; main.js gives the finger, the frame dt and where her mouth is. Canvas units,
// y down. The box holds the centre of the ball: y1 is where it lies on the floor, so it can never leave the stage.
//
//   flingOf(samples, now) -> { vx, vy }: the speed of the finger in the last FLING_S seconds of samples { x, y, t }; zero when it
//       stopped before letting go or moved slower than WEAK_SPEED (the ball is just dropped), at most MAX_SPEED
//   stepBall(b, dt, box) -> a new { x, y, vx, vy, rest }: falls, bounces on the floor, the walls and the top, rolls to a stop
//   throwBall(from, v) -> the fetch game; stepFetch(game, dt, { box, arrived, mouth, home }) -> the next one, null once the ball
//       is back at its place. Phases: fly -> chase (it lies still, she runs to it) -> carry (at her mouth) -> drop (into its place).
//       `arrived`: she is no longer running. A phase never lasts longer than FETCH_MAX_S, so the ball cannot get stuck.
import { arcAt } from './view.js';

export const GRAVITY = 1600;
export const FRICTION = 450; // units/s lost per second of rolling
export const MAX_SPEED = 1800;
export const WEAK_SPEED = 150;
export const FLING_S = 0.12;
export const FETCH_MAX_S = 6;
export const DROP_S = 0.35;
const FLOOR_BOUNCE = 0.6;
const WALL_BOUNCE = 0.7;
const SETTLE = 90; // a bounce slower than this is over

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function flingOf(samples, now) {
  const recent = (samples ?? []).filter((s) => now - s.t <= FLING_S);
  const first = recent[0];
  const last = recent.at(-1);
  const dt = first ? now - first.t : 0;
  if (!(dt > 0.005)) return { vx: 0, vy: 0 };
  const vx = (last.x - first.x) / dt;
  const vy = (last.y - first.y) / dt;
  const speed = Math.hypot(vx, vy);
  if (!(speed >= WEAK_SPEED)) return { vx: 0, vy: 0 };
  const k = Math.min(1, MAX_SPEED / speed);
  return { vx: vx * k, vy: vy * k };
}

export function stepBall(b, dt, box) {
  const d = clamp(num(dt), 0, 0.05);
  let x = num(b.x, box.x0);
  let y = clamp(num(b.y, box.y1), box.y0, box.y1);
  let vx = num(b.vx);
  let vy = num(b.vy);
  if (y >= box.y1 && vy === 0) vx = Math.sign(vx) * Math.max(0, Math.abs(vx) - FRICTION * d); // rolling
  else {
    vy += GRAVITY * d;
    y += vy * d;
    if (y >= box.y1) {
      y = box.y1;
      vy = -vy * FLOOR_BOUNCE;
      vx *= 0.85;
      if (Math.abs(vy) < SETTLE) vy = 0;
    } else if (y < box.y0) { y = box.y0; vy = Math.abs(vy) * FLOOR_BOUNCE; }
  }
  x += vx * d;
  if (x < box.x0) { x = box.x0; vx = Math.abs(vx) * WALL_BOUNCE; } else if (x > box.x1) { x = box.x1; vx = -Math.abs(vx) * WALL_BOUNCE; }
  vx ||= 0; // never -0
  return { x, y, vx, vy, rest: y >= box.y1 && vy === 0 && vx === 0 };
}

export const throwBall = (from, v) => ({ phase: 'fly', t: 0, x: from.x, y: from.y, vx: v.vx, vy: v.vy });

export function stepFetch(game, dt, { box, arrived, mouth, home }) {
  const t = game.t + num(dt);
  const late = t >= FETCH_MAX_S;
  if (game.phase === 'fly') {
    const b = stepBall(game, dt, box);
    return b.rest || late ? { ...game, phase: 'chase', t: 0, x: b.x, y: box.y1, vx: 0, vy: 0 } : { ...game, ...b, t };
  }
  if (game.phase === 'chase') return arrived || late ? { phase: 'carry', t: 0, x: mouth.x, y: mouth.y } : { ...game, t };
  if (game.phase === 'carry') return arrived || late ? { phase: 'drop', t: 0, x: mouth.x, y: mouth.y, from: mouth } : { ...game, t, x: mouth.x, y: mouth.y };
  return t >= DROP_S ? null : { ...game, t, ...arcAt(t, DROP_S, game.from, home, 30) };
}
