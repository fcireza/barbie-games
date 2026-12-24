// The pets as drivers and on the 2D screens of Kart Racer. They come from their 3D models, seen from 24 sides (../pets/drive-art.js), with the
// look of the wardrobe; a pet whose picture did not come is drawn with the shared canvas renderer. Import-safe in Node: `doc` and the
// pictures are injected (`sheets`: id -> picture or null).
//
//   driverAtlas(doc, id, look, px, sheets) -> { canvas, cols, rows, center }: every view in a grid (one view for the drawn art).
//   viewOf(kart, camera, face) -> the view of a kart from where the camera is; `face` 0..1 turns the pet round to look at the camera.
//   loadDriver(id, look) -> a promise of the picture of a pet, or null for one without a 3D model.
//   drawPet(ctx, id, x, y, r, { look, sheets, view, time }) -> the pet where characters.drawFitted would draw it.
import { characters } from '../characters/index.js';
import { parseLook } from '../look.js';
import { DRIVE, DRIVERS } from '../pets/drive-art.js';
import { UNIT, loadWorn, paintDressed } from '../pets/sheet.js';

const LOOK_FIELDS = ['bow', 'wings', 'collar', 'accessory'];
const PAWS = 1.1; // the paws of the drawn dog sit this many radii below its centre
const TAU = Math.PI * 2;
export const VIEWS = DRIVE.frames;
export const FRONT = 1; // a little from one side, as on a portrait

export const loadDriver = (id, look) => (Object.hasOwn(DRIVERS, id) ? loadWorn(id, 'drive-', look) : Promise.resolve(null));

// Cache key of a drawn driver: the pet plus every look field, in a fixed order.
export const driverKey = (characterId, look) => [characterId, ...LOOK_FIELDS.map((f) => look?.[f] ?? '')].join('|');

export function viewOf(kart, camera, face = 0) {
  const seen = Math.atan2(camera.x - kart.x, camera.z - kart.z) - kart.heading;
  const turn = Math.atan2(Math.sin(seen), Math.cos(seen)) * (1 - face);
  return ((Math.round((turn / TAU) * VIEWS) % VIEWS) + VIEWS) % VIEWS;
}

// One view with what the pet wears, on a square of `size`: from behind, the wings cover the back and nothing shows of the face.
function paintView(g, id, picture, k, look, size) {
  const { views, tie, bowBox } = DRIVERS[id];
  const { side, cols, frames, units, bows } = DRIVE;
  const cell = [(k % cols) * side, Math.floor(k / cols) * side, side];
  const bow = [bows.indexOf(look.bow) * side, (frames / cols) * side, side];
  paintDressed(g, id, picture, { at: views[k], front: Math.cos((k / VIEWS) * TAU), cell, bow, units, eye: 0.37, neck: 0.68, tie, bowBox }, look, size);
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
