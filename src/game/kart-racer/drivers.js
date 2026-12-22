// The pets as 3D drivers: each pet is drawn once with the shared canvas character renderer (the same art as the
// other games, with its saved wardrobe look) and the world shows that canvas as a sprite. Import-safe in Node:
// `doc` is injected and the shared renderer only needs a 2D context.
import { characters } from '../characters/index.js';

const LOOK_FIELDS = ['bow', 'wings', 'collar', 'accessory'];

// Cache key of a drawn driver: the pet plus every look field, in a fixed order.
export const driverKey = (characterId, look) => [characterId, ...LOOK_FIELDS.map((f) => look?.[f] ?? '')].join('|');

// Where the paws rest, as a share of the square's height from its bottom edge (they sit 1.1 radii below the centre).
export const DRIVER_PAWS = 0.5 - 0.36 * 1.1;

// A square canvas with the pet fitted inside it on a transparent background.
export function driverCanvas(doc, characterId, look, size = 256) {
  const canvas = doc.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  characters.drawFitted(canvas.getContext('2d'), characterId, size / 2, size / 2, size * 0.36, 0, look);
  return canvas;
}
