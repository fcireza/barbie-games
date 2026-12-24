// The pets as drivers and on the 2D screens of Kart Racer. They come from their 3D models, seen from 24 sides (../pets/drive-art.js), with the
// look of the wardrobe; a pet whose picture did not come is drawn with the shared canvas renderer. Import-safe in Node: `doc` and the
// pictures are injected (`sheets`: id -> picture or null).
//
//   driverAtlas(doc, id, look, px, sheets) -> { canvas, cols, rows, center }: every view in a grid (one view for the drawn art).
//   viewOf(kart, camera, face) -> the view of a kart from where the camera is; `face` 0..1 turns the pet round to look at the camera.
//   loadDriver(id, look) -> a promise of the picture of a pet, or null for one without a 3D model.
//   drawPet(ctx, id, x, y, r, { look, sheets, view, time }) -> the pet where characters.drawFitted would draw it.
import { characters } from '../characters/index.js';
import { drawWings, drawHeadWear, drawNeckWear } from '../dog.js';
import { parseLook } from '../look.js';
import { DRIVE, DRIVERS } from '../pets/drive-art.js';
import { loadWorn } from '../pets/sheet.js';

const LOOK_FIELDS = ['bow', 'wings', 'collar', 'accessory'];
const PAWS = 1.1; // the paws of the drawn dog sit this many radii below its centre
const UNIT = { barbie: 0.56, milo: 0.58, lula: 0.55, coco: 0.5, michi: 0.55, chapo: 0.58 }; // radii of the drawn dog per unit of the model
const TAU = Math.PI * 2;
export const VIEWS = DRIVE.frames;
export const FRONT = 1; // a little from one side, as on a portrait

export const loadDriver = (id, look) => (Object.hasOwn(DRIVERS, id) ? loadWorn(id, 'drive-', look) : null);

// Cache key of a drawn driver: the pet plus every look field, in a fixed order.
export const driverKey = (characterId, look) => [characterId, ...LOOK_FIELDS.map((f) => look?.[f] ?? '')].join('|');

export function viewOf(kart, camera, face = 0) {
  const seen = Math.atan2(camera.x - kart.x, camera.z - kart.z) - kart.heading;
  const turn = Math.atan2(Math.sin(seen), Math.cos(seen)) * (1 - face);
  return ((Math.round((turn / TAU) * VIEWS) % VIEWS) + VIEWS) % VIEWS;
}

// One view with what the pet wears, on a square of `size`: from behind, the wings cover the back and nothing shows of the face.
function paintView(g, id, picture, k, look, size) {
  const art = DRIVERS[id];
  const { head, crown, neck, back } = art.views[k];
  const front = Math.cos((k / VIEWS) * TAU);
  const on = (m, scale, draw) => {
    g.save();
    g.transform(m[0] * size * scale, m[1] * size * scale, -m[2] * size * scale, -m[3] * size * scale, m[4] * size, m[5] * size);
    draw();
    g.restore();
  };
  const wings = () => {
    g.save();
    g.translate(back[0] * size, back[1] * size);
    g.scale(Math.max(0.35, Math.abs(front)), 1);
    drawWings(g, size / DRIVE.units / UNIT[id], look);
    g.restore();
  };
  if (front >= 0) wings();
  g.drawImage(picture, (k % DRIVE.cols) * DRIVE.side, Math.floor(k / DRIVE.cols) * DRIVE.side, DRIVE.side, DRIVE.side, 0, 0, size, size);
  if (front > 0.15) {
    if (look.collar !== 'none' || look.accessory === 'scarf') on(neck, 0.68 / 31, () => { g.translate(0, -42); drawNeckWear(g, 100, look); });
    on(head, 0.37 / 24, () => { g.translate(0, 30); drawHeadWear(g, 100, look); });
  }
  const [left, bottom, side] = art.bowBox;
  const row = DRIVE.frames / DRIVE.cols;
  if (!art.tie || front > 0.1) on(art.tie ? neck : crown, 1, () => g.drawImage(picture, DRIVE.bows.indexOf(look.bow) * DRIVE.side, row * DRIVE.side, DRIVE.side, DRIVE.side, left, -bottom - side, side, side));
  if (front < 0) wings();
}

export function drawPet(ctx, id, x, y, r, { look, sheets = {}, view = FRONT, time = 0 } = {}) {
  const picture = sheets[id];
  if (!picture) { characters.drawFitted(ctx, id, x, y, r, time, look); return; }
  const size = r * UNIT[id] * DRIVE.units;
  const [fx, fy] = DRIVERS[id].views[view].floor;
  ctx.save();
  ctx.translate(x - size * fx, y + r * PAWS - size * fy);
  paintView(ctx, id, picture, view, parseLook(look, id), size);
  ctx.restore();
}

export function driverAtlas(doc, id, look, px, sheets = {}) {
  const canvas = doc.createElement('canvas');
  const picture = sheets[id];
  const [cols, rows] = picture ? [DRIVE.cols, DRIVE.frames / DRIVE.cols] : [1, 1];
  canvas.width = cols * px;
  canvas.height = rows * px;
  const g = canvas.getContext('2d');
  if (!picture) {
    characters.drawFitted(g, id, px / 2, px / 2, px * 0.36, 0, look);
    return { canvas, cols, rows, center: [0.5, 0.5 - 0.36 * PAWS] };
  }
  for (let k = 0; k < VIEWS; k += 1) {
    g.save();
    g.translate((k % cols) * px, Math.floor(k / cols) * px);
    g.beginPath();
    g.rect(1, 1, px - 2, px - 2); // nothing of a view shows at the edge of the next one
    g.clip();
    paintView(g, id, picture, k, parseLook(look, id), px);
    g.restore();
  }
  const [fx, fy] = DRIVERS[id].views[0].floor;
  return { canvas, cols, rows, center: [fx, 1 - fy] };
}
