// The pets as drivers and on the 2D screens of Kart Racer. They come from their 3D models (../pets/sheet.js) with the look of the
// wardrobe; a pet whose sheet did not come is drawn with the shared canvas renderer. Import-safe in Node: `doc` and the sheets are injected.
import { characters } from '../characters/index.js';
import { parseLook } from '../look.js';
import { SHEETS, UNIT, paintSheet } from '../pets/sheet.js';

const LOOK_FIELDS = ['bow', 'wings', 'collar', 'accessory'];
const PAWS = 1.1; // the paws of the drawn dog sit this many radii below its centre

// Cache key of a drawn driver: the pet plus every look field, in a fixed order.
export const driverKey = (characterId, look) => [characterId, ...LOOK_FIELDS.map((f) => look?.[f] ?? '')].join('|');

// Where the paws rest, as a share of the square's height from its bottom edge.
export const DRIVER_PAWS = 0.5 - 0.36 * PAWS;

// Draws the pet where characters.drawFitted would: centre and radius of the drawn dog, paws in the same place. `sheets`: id -> picture.
export function drawPet(ctx, id, x, y, r, { look, sheets = {}, pose = 'idle', time = 0 } = {}) {
  const sheet = sheets[id];
  if (!sheet) { characters.drawFitted(ctx, id, x, y, r, time, look); return; }
  const size = r * UNIT[id] * SHEETS[id].units;
  const [fx, fy] = SHEETS[id].poses[pose].floor;
  ctx.save();
  ctx.translate(x - size * fx, y + r * PAWS - size * fy);
  paintSheet(ctx, id, sheet, pose, parseLook(look, id), size);
  ctx.restore();
}

// A square canvas with the pet fitted inside it on a transparent background.
export function driverCanvas(doc, characterId, look, size = 256, sheets = {}) {
  const canvas = doc.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  drawPet(canvas.getContext('2d'), characterId, size / 2, size / 2, size * 0.36, { look, sheets });
  return canvas;
}
