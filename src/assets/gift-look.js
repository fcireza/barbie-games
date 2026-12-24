// Barbie's head on the gift page. pets/gift-head.webp is a sheet of heads (window.gift in design/pets-3d/atlas.html), COLS from her right to
// her left by ROWS from up to down, one after the other in lines of PER_LINE. She always rests on one cell; while she turns, the cells around are blended.
const COLS = 15;
const ROWS = 7;
const STRAIGHT = 2.25; // the row in which she looks to the front: the first ones look up
const PER_LINE = 11;
const CELL = { w: 272, h: 204 }; // the part of her picture from 10% to 90% across and from 0 to 60% down
// How much each blended cell is moved, in the 600px picture, for a whole cell of distance: half of what her face moves, so that neither
// her eyes nor her outline look double.
const STEP = { x: 5.5, y: 7 };
const clamp = (value, max) => Math.min(max, Math.max(0, Math.round(value)));

// The cell that looks at a point: dx and dy are its distance from her face and size is the side of her picture, all in the same unit.
export function lookCell(dx, dy, size) {
  const reach = (d) => Math.atan(d / size) / (Math.PI / 2); // -1..1, softer the further away it is
  return { col: clamp((COLS - 1) / 2 + reach(dx) * 15, COLS - 1), row: clamp(STRAIGHT + reach(dy) * 6.75, ROWS - 1) };
}

// The cells around a place between them, with how much of each shows; the weights add up to 1.
export function blend({ col, row }) {
  const cells = [];
  for (const r of new Set([Math.floor(row), Math.ceil(row)])) {
    for (const c of new Set([Math.floor(col), Math.ceil(col)])) cells.push({ col: c, row: r, weight: (1 - Math.abs(col - c)) * (1 - Math.abs(row - r)) });
  }
  return cells;
}

// Where a head is in the sheet, in px.
export function headAt(col, row) {
  const i = row * COLS + col;
  return { x: (i % PER_LINE) * CELL.w, y: Math.floor(i / PER_LINE) * CELL.h, ...CELL };
}

function load(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => createImageBitmap(image)); // stays decoded, so no frame waits for it
}

// paint({ col, row }) draws her on the canvas; it does nothing until paint.ready.
export function createPainter(canvas) {
  const out = canvas.getContext('2d');
  const side = canvas.width;
  const layer = document.createElement('canvas');
  layer.width = layer.height = side;
  const mix = layer.getContext('2d');
  mix.globalCompositeOperation = 'lighter'; // adds the weighted cells up to a solid head
  let body = null;
  let heads = null;

  const paint = (at) => {
    if (!heads) return;
    mix.clearRect(0, 0, side, side);
    for (const { col, row, weight } of blend(at)) {
      mix.globalAlpha = weight;
      const { x, y, w, h } = headAt(col, row);
      mix.drawImage(heads, x, y, w, h, side * 0.1 + (at.col - col) * STEP.x, (at.row - row) * STEP.y, side * 0.8, side * 0.6);
    }
    out.clearRect(0, 0, side, side);
    out.drawImage(body, 0, 0, side, side);
    out.drawImage(layer, 0, 0);
  };
  paint.ready = Promise.all([load('../pets/gift-body.webp'), load('../pets/gift-head.webp')]).then((images) => { [body, heads] = images; });
  return paint;
}
