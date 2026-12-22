// Casa de Patitas hearts shop (pass 2 of the game loop). Hearts (1 per successful care action) buy decor that dresses the rooms: three
// props per room, drawn behind or beside her, never over a control or the floor she walks on. Pure: no DOM, no clock, no random. The
// painters take a canvas context that is passed in and draw flat fills only (no gradients: the frame loop must stay gradient free).
//
// State: the pet state of logic.js plus the optional `owned: string[]` (ids of CATALOG). A state without it (a v0.13.0 save) owns nothing.
// A house outlives a pet: `adopt` keeps `owned` (not the hearts), see logic.js.
//
//   CATALOG        12 items { id, room, price, kind }, 3 per room, cheapest first inside a room; kind says where it goes:
//                  'wall' (hangs or sits on a wall shelf), 'floor' (stands on the floor beside the walking area), 'flat' (a rug on it)
//   PRICES         hearts per tier [6, 12, 24]: about half a day, a day and two and a half days of normal care (9-13 actions a day). The
//                  owner's first guess was 6, 14 and 30; an injected-clock simulation (lazy policy: act under 70, 9.5-9.8 actions a day)
//                  needed 21-22 days for all twelve, past the 12-18 target, so the two upper tiers came down. With these prices: the
//                  first item on day 1, all twelve on day 18 (lazy), 15 (four visits, 11.5 a day) or 12 (diligent), and never more than
//                  3 days between two purchases.
//   itemOf(id) -> the catalog item | null (any non-string, 'toString' and the like are unknown)
//   ownedIds(state) -> ids owned, valid and unique, in the order they were bought
//   decorOf(state, room) -> the catalog items of that room the player owns (catalog order)
//   canBuy(state, id) -> { ok, reason: null|'unknown'|'owned'|'poor', missing } (missing: hearts still needed, 0 unless 'poor')
//   buy(state, id) -> { ok, state, reason }. Success: price spent, id added; a refusal returns the SAME state object, so a second tap on
//       the same item (or a poor one) changes nothing and hearts never go below 0. The input is never mutated.
//   nextGoal(state) -> the cheapest unowned item (ties by catalog order) | null when the house is complete
//   missing(state, id) -> hearts still needed for that item (0 when affordable or unknown)
//   drawItem(ctx, id, rect) -> paints that item inside { x, y, w, h } (flat fills only; an unknown id draws nothing)
export const PRICES = [6, 12, 24];

const ITEMS = [
  ['sala', 'plant', 'floor'], ['sala', 'picture', 'wall'], ['sala', 'rug', 'flat'],
  ['cocina', 'curtains', 'wall'], ['cocina', 'basket', 'floor'], ['cocina', 'cake', 'wall'],
  ['bano', 'duck', 'floor'], ['bano', 'plant', 'wall'], ['bano', 'mat', 'flat'],
  ['dormitorio', 'light', 'wall'], ['dormitorio', 'teddy', 'floor'], ['dormitorio', 'garland', 'wall'],
];
export const CATALOG = ITEMS.map(([room, name, kind], i) => ({ id: `${room}:${name}`, room, price: PRICES[i % 3], kind }));

const BY_ID = new Map(CATALOG.map((it) => [it.id, it]));
export const itemOf = (id) => (typeof id === 'string' ? BY_ID.get(id) ?? null : null);

export function ownedIds(state) {
  const list = Array.isArray(state?.owned) ? state.owned : [];
  const seen = new Set();
  for (const id of list) if (itemOf(id)) seen.add(id);
  return [...seen];
}

export const decorOf = (state, room) => {
  const mine = new Set(ownedIds(state));
  return CATALOG.filter((it) => it.room === room && mine.has(it.id));
};

const heartsOf = (state) => (Number.isFinite(state?.hearts) ? Math.max(0, state.hearts) : 0);

export function canBuy(state, id) {
  const item = itemOf(id);
  if (!item) return { ok: false, reason: 'unknown', missing: 0 };
  if (ownedIds(state).includes(item.id)) return { ok: false, reason: 'owned', missing: 0 };
  const lack = item.price - heartsOf(state);
  if (lack > 0) return { ok: false, reason: 'poor', missing: lack };
  return { ok: true, reason: null, missing: 0 };
}

export function buy(state, id) {
  const c = canBuy(state, id);
  if (!c.ok) return { ok: false, state, reason: c.reason };
  const item = itemOf(id);
  return { ok: true, reason: null, state: { ...state, hearts: heartsOf(state) - item.price, owned: [...ownedIds(state), item.id] } };
}

export function nextGoal(state) {
  const mine = new Set(ownedIds(state));
  let best = null;
  for (const it of CATALOG) if (!mine.has(it.id) && (!best || it.price < best.price)) best = it;
  return best;
}

export const missing = (state, id) => canBuy(state, id).missing;

// ---- Painters: layered fills lit from the top left, like the furniture in rooms.js; no gradients (some callers draw live) ----
const TAU = Math.PI * 2;
function ell(g, cx, cy, rx, ry, fill, stroke, rot = 0) {
  g.beginPath();
  g.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
  if (!fill || Math.min(rx, ry) < 4 || rx > ry * 1.7) return; // eyes, dots, rugs and plates stay flat
  g.beginPath(); // a crescent of shade on the lower right, then a soft highlight
  g.ellipse(cx, cy, rx * 0.96, ry * 0.96, rot, 0, TAU);
  g.ellipse(cx - rx * 0.12, cy - ry * 0.16, rx * 0.84, ry * 0.8, rot, 0, TAU);
  g.fillStyle = 'rgba(60,15,60,0.16)';
  g.fill('evenodd');
  g.beginPath();
  g.ellipse(cx - rx * 0.32, cy - ry * 0.4, rx * 0.3, ry * 0.2, rot - 0.3, 0, TAU);
  g.fillStyle = 'rgba(255,255,255,0.38)';
  g.fill();
}
function block(g, x, y, w, h, fill, stroke) {
  if (fill) {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    if (Math.min(w, h) >= 6) {
      g.fillStyle = 'rgba(60,15,60,0.14)';
      g.fillRect(x + w * 0.72, y, w * 0.28, h);
      g.fillStyle = 'rgba(255,255,255,0.32)';
      g.fillRect(x + w * 0.08, y, w * 0.12, h);
    }
  }
  if (stroke) { g.strokeStyle = stroke; g.strokeRect(x, y, w, h); }
}
function poly(g, pts, fill, stroke) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.stroke(); }
}
function star(g, cx, cy, s, fill) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? 0.45 : 1;
    pts.push([cx + Math.cos(a) * s * k, cy + Math.sin(a) * s * k]);
  }
  poly(g, pts, fill);
}
function leaves(g, cx, by, w, h, color) {
  for (const [dx, dy, rot, k] of [[0, -0.55, 0, 1], [-0.28, -0.4, -0.7, 0.85], [0.28, -0.4, 0.7, 0.85], [-0.12, -0.78, -0.3, 0.7], [0.12, -0.74, 0.3, 0.7]]) ell(g, cx + dx * w, by + dy * h, w * 0.14 * k, h * 0.3 * k, color, null, rot);
}

const PAINT = {
  'sala:plant': (g, r) => {
    const cx = r.x + r.w / 2;
    leaves(g, cx, r.y + r.h * 0.62, r.w, r.h * 0.62, '#4caf6a'); // leaves top out at the rect's top edge
    poly(g, [[cx - r.w * 0.3, r.y + r.h * 0.6], [cx + r.w * 0.3, r.y + r.h * 0.6], [cx + r.w * 0.22, r.y + r.h], [cx - r.w * 0.22, r.y + r.h]], '#e07a5f', '#b2552f');
  },
  'sala:picture': (g, r) => {
    g.lineWidth = Math.max(2, r.w * 0.06);
    block(g, r.x + 4, r.y + 2, r.w - 8, r.h - 4, '#fff1f8', '#b2276f');
    ell(g, r.x + r.w * 0.68, r.y + r.h * 0.34, r.w * 0.1, r.w * 0.1, '#ffd23f');
    poly(g, [[r.x + r.w * 0.16, r.y + r.h * 0.84], [r.x + r.w * 0.42, r.y + r.h * 0.42], [r.x + r.w * 0.66, r.y + r.h * 0.84]], '#7bd6c4');
    poly(g, [[r.x + r.w * 0.5, r.y + r.h * 0.84], [r.x + r.w * 0.7, r.y + r.h * 0.56], [r.x + r.w * 0.86, r.y + r.h * 0.84]], '#5db8a6');
  },
  'sala:rug': (g, r) => {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    g.lineWidth = 3;
    ell(g, cx, cy, r.w / 2, r.h / 2, '#7bd6c4', '#3f9d8c');
    ell(g, cx, cy, r.w * 0.38, r.h * 0.36, null, '#ffffff');
    ell(g, cx, cy, r.w * 0.22, r.h * 0.2, '#ffe28a');
  },
  'cocina:curtains': (g, r) => {
    g.lineWidth = 4;
    g.strokeStyle = '#8c4a2f';
    g.beginPath();
    g.moveTo(r.x, r.y + 3);
    g.lineTo(r.x + r.w, r.y + 3);
    g.stroke();
    const cw = r.w * 0.34;
    for (const x of [r.x + 2, r.x + r.w - cw - 2]) {
      block(g, x, r.y + 6, cw, r.h - 8, '#ff8fb8', '#c4527f');
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      for (let i = 1; i < 3; i += 1) { g.beginPath(); g.moveTo(x + (cw * i) / 3, r.y + 8); g.lineTo(x + (cw * i) / 3, r.y + r.h - 4); g.stroke(); }
    }
  },
  'cocina:basket': (g, r) => {
    const cx = r.x + r.w / 2;
    for (const [dx, dy, c] of [[-0.18, 0.3, '#ff5d73'], [0.16, 0.28, '#ffd23f'], [0, 0.18, '#7ccf5b']]) ell(g, cx + dx * r.w, r.y + r.h * dy, r.w * 0.17, r.w * 0.17, c, 'rgba(0,0,0,0.18)');
    poly(g, [[r.x + r.w * 0.06, r.y + r.h * 0.4], [r.x + r.w * 0.94, r.y + r.h * 0.4], [r.x + r.w * 0.8, r.y + r.h], [r.x + r.w * 0.2, r.y + r.h]], '#c98a4b', '#8d5a28');
    g.strokeStyle = 'rgba(90,50,20,0.45)';
    for (let i = 1; i < 4; i += 1) { g.beginPath(); g.moveTo(r.x + r.w * 0.1, r.y + r.h * (0.4 + i * 0.15)); g.lineTo(r.x + r.w * 0.9, r.y + r.h * (0.4 + i * 0.15)); g.stroke(); }
  },
  'cocina:cake': (g, r) => {
    const cx = r.x + r.w / 2;
    block(g, r.x, r.y + r.h - 8, r.w, 8, '#c98f5c');
    block(g, cx - 3, r.y + r.h * 0.62, 6, r.h * 0.38 - 8, '#e8e0f5', '#a99bc9');
    ell(g, cx, r.y + r.h * 0.62, r.w * 0.34, r.h * 0.07, '#ffffff', '#a99bc9');
    block(g, cx - r.w * 0.24, r.y + r.h * 0.34, r.w * 0.48, r.h * 0.26, '#ffd0e6', '#c4527f');
    block(g, cx - r.w * 0.24, r.y + r.h * 0.34, r.w * 0.48, r.h * 0.08, '#ffffff');
    ell(g, cx, r.y + r.h * 0.28, r.w * 0.06, r.w * 0.06, '#e0213a');
  },
  'bano:duck': (g, r) => {
    const cx = r.x + r.w / 2;
    g.lineWidth = 2;
    ell(g, cx - r.w * 0.04, r.y + r.h * 0.7, r.w * 0.4, r.h * 0.26, '#ffd23f', '#d99a00');
    ell(g, cx + r.w * 0.16, r.y + r.h * 0.34, r.w * 0.22, r.w * 0.22, '#ffd23f', '#d99a00');
    poly(g, [[cx + r.w * 0.34, r.y + r.h * 0.34], [cx + r.w * 0.5, r.y + r.h * 0.4], [cx + r.w * 0.34, r.y + r.h * 0.46]], '#ff8a3c');
    ell(g, cx + r.w * 0.2, r.y + r.h * 0.3, r.w * 0.035, r.w * 0.035, '#3a2a4a');
    ell(g, cx - r.w * 0.12, r.y + r.h * 0.68, r.w * 0.16, r.h * 0.1, '#ffe48a', null, -0.3);
  },
  'bano:plant': (g, r) => {
    const cx = r.x + r.w / 2;
    block(g, r.x + r.w * 0.12, r.y + r.h - 7, r.w * 0.76, 7, '#c98f5c');
    for (const [dx, h] of [[-0.3, 0.5], [-0.12, 0.62], [0.08, 0.55], [0.28, 0.45]]) ell(g, cx + dx * r.w, r.y + r.h * (0.78 - h * 0.3) , r.w * 0.07, r.h * h * 0.5, '#4caf6a', null, dx);
    poly(g, [[cx - r.w * 0.24, r.y + r.h * 0.6], [cx + r.w * 0.24, r.y + r.h * 0.6], [cx + r.w * 0.18, r.y + r.h - 7], [cx - r.w * 0.18, r.y + r.h - 7]], '#8fd6ff', '#4a9ac9');
  },
  'bano:mat': (g, r) => {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    g.lineWidth = 3;
    ell(g, cx, cy, r.w / 2, r.h / 2, '#ffb3d1', '#e0218a');
    for (let i = -1; i <= 1; i += 1) block(g, cx + i * r.w * 0.2 - r.w * 0.04, cy - r.h * 0.28, r.w * 0.08, r.h * 0.56, 'rgba(255,255,255,0.7)');
  },
  'dormitorio:light': (g, r) => {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const s = Math.min(r.w, r.h) / 2;
    g.globalAlpha = 0.25;
    ell(g, cx, cy, s, s, '#fff3b0');
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(cx, cy, s * 0.62, 0, TAU);
    g.arc(cx + s * 0.28, cy - s * 0.18, s * 0.52, 0, TAU, true);
    g.fillStyle = '#ffe28a';
    g.fill('evenodd');
    star(g, cx + s * 0.34, cy + s * 0.12, s * 0.2, '#ffffff');
  },
  'dormitorio:teddy': (g, r) => {
    const cx = r.x + r.w / 2;
    const u = r.w / 2;
    g.lineWidth = 2;
    for (const dx of [-0.5, 0.5]) ell(g, cx + dx * u, r.y + r.h * 0.2, u * 0.2, u * 0.2, '#b87a45', '#7a4a22');
    ell(g, cx, r.y + r.h * 0.75, u * 0.62, r.h * 0.24, '#c98a4b', '#7a4a22');
    ell(g, cx, r.y + r.h * 0.3, u * 0.55, u * 0.5, '#c98a4b', '#7a4a22');
    ell(g, cx, r.y + r.h * 0.37, u * 0.22, u * 0.16, '#f1d1a4');
    for (const dx of [-0.2, 0.2]) ell(g, cx + dx * u, r.y + r.h * 0.26, u * 0.06, u * 0.06, '#3a2a4a');
    ell(g, cx, r.y + r.h * 0.35, u * 0.07, u * 0.05, '#3a2a4a');
    poly(g, [[cx, r.y + r.h * 0.52], [cx - u * 0.3, r.y + r.h * 0.46], [cx - u * 0.3, r.y + r.h * 0.58]], '#e0218a');
    poly(g, [[cx, r.y + r.h * 0.52], [cx + u * 0.3, r.y + r.h * 0.46], [cx + u * 0.3, r.y + r.h * 0.58]], '#e0218a');
  },
  'dormitorio:garland': (g, r) => {
    g.lineWidth = 2;
    g.strokeStyle = '#c4527f';
    g.beginPath();
    g.moveTo(r.x, r.y + 2);
    g.quadraticCurveTo(r.x + r.w / 2, r.y + r.h * 0.55, r.x + r.w, r.y + 2);
    g.stroke();
    const s = Math.max(4, Math.min(r.w * 0.11, r.h * 0.2));
    [[0.14, '#ffd23f'], [0.32, '#ff9ec8'], [0.5, '#ffffff'], [0.68, '#ff9ec8'], [0.86, '#ffd23f']].forEach(([k, c]) => {
      const sag = 2 * k * (1 - k) * (r.h * 0.55 - 2); // the curve's own height at k (a quadratic with its control at 0.55 h)
      star(g, r.x + r.w * k, r.y + 2 + sag + s * 0.9, s, c);
    });
  },
};

export function drawItem(ctx, id, rect) {
  const paint = Object.hasOwn(PAINT, id) ? PAINT[id] : null;
  if (!paint || !rect || !(rect.w > 0) || !(rect.h > 0)) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash?.([]);
  paint(ctx, rect);
  ctx.restore();
}
