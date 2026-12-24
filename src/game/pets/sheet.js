// The dogs rendered from their 3D models (design/pets-3d): a sheet of poses per dog (src/assets/pets/<dog>.webp) and its numbers
// (<dog>-art.js) for Paw Home, and their drivers for Kart Racer (drive-<id>.webp, drive-art.js, painted in ../kart-racer/drivers.js).
//
//   SHEETS[dog] -> the numbers of a sheet; every sheet has the same poses, and Barbie's also idleWink and begWink. UNIT[dog] -> radii of the drawn dog per unit of the model.
//   paintSheet(g, dog, sheet, name, look, size) -> a pose with the look of the wardrobe over it, on a square of `size`.
//   loadSheet(dog, kind, ending) -> a promise of the picture (kind 'drive-': the driver; ending '-sweater': with the sweater on), or of
//       null when it does not come. The page names Barbie's (data-art on #game) and the others sit next to it.
//   sheetOf(dog, look) -> the picture for the look if it is here, else null (and it is asked for). loadWorn(dog, kind, look) -> a
//       promise of it. A dog in a sweater whose picture is not here shows the plain one; it has the same cells and numbers.
import { drawWings, drawHeadWear, drawNeckWear } from '../dog.js';
import { ART as BARBIE } from './barbie-art.js';
import { ART as MILO } from './milo-art.js';
import { ART as LULA } from './lula-art.js';
import { ART as MICHI } from './michi-art.js';
import { ART as CHAPO } from './chapo-art.js';

export const SHEETS = { barbie: BARBIE, milo: MILO, lula: LULA, michi: MICHI, chapo: CHAPO };
export const UNIT = { barbie: 0.56, milo: 0.58, lula: 0.55, michi: 0.5, chapo: 0.58, coco: 0.5 };

const TIE_DROP = { eat: 0.38, sad: 0.26 }; // model units: with the head down, a bow tie goes lower than the mouth
// Paints a picture of a pet with the look on g, over a square of `size`. `at`: where things are, { head, crown, neck, back } in the maps of the
// *-art.js tables; `front`: how much of the face shows (under 0 it is seen from behind); `cell` and `bow`: [x, y, side] of the pet and of its bow in the
// picture; `units`: model units across the square; `eye` and `neck`: half the distance of the eyes and half the collar, in model units;
// `tie`: the bow goes at the neck, `drop` lower; `bowBox`: [left, bottom, side] of the bow in model units.
export function paintDressed(g, pet, picture, { at, front, cell, bow, units, eye, neck, tie, drop = 0, bowBox }, look, size) {
  const on = (m, k, draw) => { // on a flat piece of the pet: x right, y down, k model units per 1
    g.save();
    g.transform(m[0] * size * k, m[1] * size * k, -m[2] * size * k, -m[3] * size * k, m[4] * size, m[5] * size);
    draw();
    g.restore();
  };
  const wings = () => {
    g.save();
    g.translate(at.back[0] * size, at.back[1] * size);
    g.scale(Math.max(0.35, Math.abs(front)), 1);
    drawWings(g, size / units / UNIT[pet], look); // the radius of the drawn pet at this size
    g.restore();
  };
  if (front >= 0) wings();
  g.drawImage(picture, cell[0], cell[1], cell[2], cell[2], 0, 0, size, size);
  // drawn at 100 so that no line gets the 1 px minimum, then scaled: eyes on eyes, collar on collar
  if (front > 0.15) {
    if (look.collar !== 'none' || look.accessory === 'scarf') on(at.neck, neck / 31, () => { g.translate(0, -42); drawNeckWear(g, 100, look); });
    on(at.head, eye / 24, () => { g.translate(0, 30); drawHeadWear(g, 100, look); });
  }
  const [left, bottom, side] = bowBox;
  if (!tie || front > 0.1) on(tie ? at.neck : at.crown, 1, () => g.drawImage(picture, bow[0], bow[1], bow[2], bow[2], left, -bottom - side + (tie ? drop : 0), side, side));
  if (front < 0) wings();
}

export function paintSheet(g, dog, sheet, name, look, size) {
  const { poses, bows, cell: side, cols, units, eye, neck, tie, bowBox } = SHEETS[dog];
  const at = poses[name]; // `front` only in the turned cells of the spin
  const cell = [(at.cell % cols) * side, Math.floor(at.cell / cols) * side, side];
  paintDressed(g, dog, sheet, { at, front: at.front ?? 1, cell, bow: bows[look.bow], units, eye, neck, tie, drop: TIE_DROP[name], bowBox }, look, size);
}

const loads = new Map(); // kind and dog -> { promise, image }
export function loadSheet(dog, kind = '', ending = '') {
  const key = kind + dog + ending;
  if (!loads.has(key)) {
    const load = { image: null, promise: Promise.resolve(null) };
    loads.set(key, load);
    const src = kind || Object.hasOwn(SHEETS, dog) ? document.getElementById('game')?.dataset.art : null;
    if (src) {
      const image = new Image();
      image.src = src.replace(/barbie(?=\.webp$)/, key);
      load.promise = image.decode().then(() => (load.image = image), () => null); // without it the dog keeps the drawn art
    }
  }
  return loads.get(key).promise;
}
const ending = (look) => (look?.accessory === 'sweater' ? '-sweater' : '');
export function sheetOf(dog, look) {
  const worn = ending(look);
  if (worn) {
    loadSheet(dog, '', worn);
    const { image } = loads.get(dog + worn);
    if (image) return image;
  }
  loadSheet(dog);
  return loads.get(dog).image;
}
export async function loadWorn(dog, kind, look) {
  const worn = ending(look);
  return (worn && (await loadSheet(dog, kind, worn))) || loadSheet(dog, kind);
}
