// Cloud Glide rules: pure, no DOM. `random` is injected through createGame.
export const W = 960;
export const H = 540;
export const DOG_X = 200;
export const DOG_R = 22;
export const GAP = 170;
export const COL_W = 76;
export const COL_SPACING = 340;
export const GAP_MARGIN = 40;
export const MAX_HEARTS = 3;
export const INVULN = 1.5;
export const STAR_POINTS = 10;
export const STAR_R = 16;
export const STAGE_LENGTH = 3200;
export const STAGES = [
  { id: 'dawn', speed: 170 },
  { id: 'afternoon', speed: 230 },
  { id: 'night', speed: 290 },
];
const RISE_ACCEL = -1500;
const SINK_ACCEL = 1000;
const MAX_VY = 380;
const HITBOX = 0.8;

export function createGame({ random = Math.random, best = 0 } = {}) {
  return {
    status: 'select', random, dog: 'barbie', stage: 0, distance: 0, y: H / 2, vy: 0,
    hearts: MAX_HEARTS, invuln: 0, score: 0, best, columns: [], nextId: 1,
  };
}

export function startGame(state, dog) {
  return { ...createGame({ random: state.random, best: state.best }), status: 'playing', dog: dog === 'lula' ? 'lula' : 'barbie' };
}

export function nextStage(state) {
  if (state.status !== 'stageComplete') return state;
  return { ...state, status: 'playing', stage: state.stage + 1, distance: 0, columns: [], y: H / 2, vy: 0 };
}

function hitsColumn(y, col) {
  const r = DOG_R * HITBOX;
  if (DOG_X + r <= col.x || DOG_X - r >= col.x + COL_W) return false;
  return y - r < col.gapY - col.gapH / 2 || y + r > col.gapY + col.gapH / 2;
}

function withBest(s) {
  return s.score > s.best ? { ...s, best: s.score } : s;
}

export function step(state, input, dt) {
  if (state.status === 'paused') return input.pause ? { ...state, status: 'playing' } : state;
  if (state.status !== 'playing') return state;
  if (input.pause) return { ...state, status: 'paused' };

  const speed = STAGES[state.stage].speed;
  let s = { ...state };
  s.vy = Math.max(-MAX_VY, Math.min(MAX_VY, s.vy + (input.rise ? RISE_ACCEL : SINK_ACCEL) * dt));
  s.y += s.vy * dt;
  s.distance += speed * dt;
  s.invuln = Math.max(0, s.invuln - dt);

  let columns = s.columns.map((c) => ({ ...c, x: c.x - speed * dt, star: { ...c.star } }))
    .filter((c) => c.x + COL_W > 0);
  const last = columns[columns.length - 1];
  if (!last || last.x <= W - COL_SPACING) {
    const span = H - 2 * GAP_MARGIN - GAP;
    const gapY = GAP_MARGIN + GAP / 2 + Math.round(s.random() * span);
    columns.push({ id: s.nextId, x: W, gapY, gapH: GAP, star: { taken: false } });
    s.nextId += 1;
  }

  for (const c of columns) {
    if (c.star.taken) continue;
    const dx = c.x + COL_W / 2 - DOG_X;
    if (Math.hypot(dx, c.gapY - s.y) < STAR_R + DOG_R) {
      c.star.taken = true;
      s.score += STAR_POINTS;
    }
  }
  s.columns = columns;

  let hit = columns.some((c) => hitsColumn(s.y, c));
  if (s.y - DOG_R <= 0) { s.y = DOG_R + 2; s.vy = Math.max(0, s.vy); hit = true; }
  else if (s.y + DOG_R >= H) { s.y = H - DOG_R - 2; s.vy = Math.min(0, s.vy); hit = true; }
  if (hit && s.invuln === 0) {
    s.hearts -= 1;
    s.invuln = INVULN;
  }

  if (s.hearts <= 0) return withBest({ ...s, status: 'gameover' });
  if (s.distance >= STAGE_LENGTH) {
    if (s.stage >= STAGES.length - 1) return withBest({ ...s, status: 'won' });
    return withBest({ ...s, status: 'stageComplete' });
  }
  return withBest(s);
}
