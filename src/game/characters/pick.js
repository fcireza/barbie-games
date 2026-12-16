// Pick-screen layout (S6): one card per player in a row, sharing a base radius chosen so the
// largest character fits its card; each card's r = base x scale and `base` is exposed so
// callers can pass it to characters.draw (which applies the scale itself).

// A drawn dog spans about 1.1 radii each way (wings, tail, top-knot), so the largest fits in 2.2 radii + margin.
export const FIT = 2.4;

export function pickLayout(players, area) {
  const n = players.length;
  if (!n) return [];
  const w = (area.w - area.gap * (n - 1)) / n;
  const h = area.h;
  const maxScale = Math.max(...players.map((p) => p.scale));
  const base = Math.min(w, h) / FIT / maxScale;
  return players.map((p, i) => {
    const x = area.x + i * (w + area.gap);
    return { id: p.id, x, y: area.y, w, h, cx: x + w / 2, cy: area.y + h / 2, r: base * p.scale, base };
  });
}
