// The covers of the original games follow one pattern: the scene of the game, painted with its own art, and every playable pet lined up in
// it. The pets come from the character definitions, so a new one is in every cover the next time they are made (make.js).
//
//   SIZE: the drawing, in the units of the games. CARD: the part of it that the card shows (the poster shows it all).
//   lineUp(players, { floor, size, x, width }) -> [{ id, x, y, r }], back row first: y is where the paws are and r the radius of the drawn pet.
//   COVERS[slug] -> { scene(g, baker), line, pets, front(g, baker) }: line are the options of lineUp, pets 'drawn' (the default) or 'models', as in
//       the game, and front what stands before them;
//       looks, when it is there, is what each pet wears, in turn. A cover made another way has `make` instead (index.html).
import { stature } from '../../src/game/characters/stature.js';
import { ellipse, glow } from '../../src/game/dog.js';
import * as paws from '../../src/game/scenes.js';
import * as sky from '../../src/game/cloud-glide/sky.js';
import { paintAtelier, paintPot, splat } from '../../src/game/color-workshop/atelier.js';
import { POT_COLORS } from '../../src/game/color-workshop/logic.js';
import { STAGES, paintCrowd, paintNote, paintSpeakers, paintStage } from '../../src/game/rainbow-beat/stage.js';
import { paintCave } from '../../src/game/crystal-memory/cave.js';
import { drawAtmosphere, drawGround, drawWater, scenery } from '../../src/game/paw-valley/map-art.js';
import { QUEST_IDS } from '../../src/game/paw-valley/logic.js';
import { drawLights, paintBoutique } from '../../src/game/paw-wardrobe/boutique.js';
import { paintBoutique as paintShop, paintChestBase, paintChestInside, paintChestLid } from '../../src/game/style-chests/boutique-art.js';
import { paintBall, paintBallShine, paintRoom } from '../../src/game/pet-home/rooms.js';

export const SIZE = { w: 960, h: 540 };
export const CARD = { x: 48, y: 0, w: 864, h: 540 }; // 16:10

export function lineUp(players, { floor = 500, size = 82, x = SIZE.w / 2, width = 680 } = {}) {
  const big = players.filter((p) => p.scale > 1);
  // The front row goes from the ends to the middle, the tallest first: a small one at an end would have the tail of a big one over its head.
  const small = [];
  players.filter((p) => p.scale <= 1).sort((a, b) => stature(b.id) - stature(a.id)).forEach((p, i, { length }) => { small[i % 2 ? length - 1 - (i - 1) / 2 : i / 2] = p; });
  // Everybody has a place of its own from left to right, the big ones spread among the small ones and a step behind.
  const n = players.length;
  const taken = big.map((_, i) => Math.round(((i + 0.5) * n) / big.length - 0.5));
  const free = players.map((_, i) => i).filter((i) => !taken.includes(i));
  const at = (p, place, y) => ({ id: p.id, x: x + (n > 1 ? (place / (n - 1) - 0.5) * width : 0), y, r: size * stature(p.id) });
  return [...big.map((p, i) => at(p, taken[i], floor - size * 0.45)), ...small.map((p, i) => at(p, free[i], floor))];
}

const ALL_COLOURED = Object.fromEntries(QUEST_IDS.map((id) => [id, 1]));
const put = (g, x, y, k, paint) => { g.save(); g.translate(x, y); g.scale(k, k); paint(g); g.restore(); };
const pots = Object.values(POT_COLORS);
const gems = Object.keys(paws.GEM_HEX);

export const COVERS = {
  'rainbow-paws': {
    scene: (g, baker) => paws.drawWorld(g, baker, 'meadow', 3, true),
    line: { floor: 490, size: 84 },
    front: (g, baker) => gems.forEach((id, i) => { const a = (i / (gems.length - 1)) * 2 - 1; paws.drawGem(g, baker, id, 480 + a * 370, 105 + a * a * 85, 24, 0, i, true); }),
  },
  'cloud-glide': {
    scene: (g, baker) => { sky.drawWorld(g, baker, 'dawn', 200, 3, true); sky.drawPillars(g, baker, { id: 1, x: 40, gapY: 270, gapH: 330 }, 'dawn'); sky.drawPillars(g, baker, { id: 2, x: 830, gapY: 270, gapH: 330 }, 'dawn'); },
    line: { floor: 460, size: 80, width: 480 },
    front: (g, baker) => { for (const [x, y] of [[210, 110], [345, 75], [480, 62], [615, 75], [750, 110]]) sky.drawStar(g, baker, x, y, 1, true); },
  },
  'color-workshop': {
    scene: (g) => paintAtelier(g, SIZE.w, SIZE.h, 'select'),
    line: { floor: 455, size: 84 },
    front: (g) => { pots.forEach((color, i) => put(g, 480 + (i - (pots.length - 1) / 2) * 130, 482, 0.85, () => paintPot(g, 0, 0, color))); [[130, 505], [842, 505]].forEach(([x, y], i) => splat(g, x, y, 14, pots[i], i + 2)); },
  },
  'rainbow-beat': {
    scene: (g) => { paintStage(g, SIZE.w, SIZE.h, 0); paintSpeakers(g, STAGES[0], [[-14, 470, 62], [912, 470, 62]]); },
    line: { floor: 475, size: 82, width: 640 },
    front: (g) => {
      g.save(); g.translate(0, 482); paintCrowd(g, 0, SIZE.w, 28, STAGES[0], 3); g.restore();
      ['#ff5fa8', '#ffd23f', '#3fd6a0', '#4aa8ff'].forEach((color, i) => put(g, 165 + i * 210 - 42, [30, 0, 0, 30][i], 0.85, () => paintNote(g, i, color, '')));
    },
  },
  'crystal-memory': {
    scene: (g) => paintCave(g, SIZE.w, SIZE.h),
    line: { floor: 480, size: 82, width: 640 },
    front: (g, baker) => gems.forEach((id, i) => { const a = (i / (gems.length - 1)) * 2 - 1; paws.drawGem(g, baker, id, 480 + a * 330, 82 + a * a * 60, 27, 0, i, true); }),
  },
  'paw-valley': {
    scene: (g, baker) => { drawGround(g, ALL_COLOURED, 2); drawWater(g, ALL_COLOURED, 1, true); for (const t of scenery(baker, ALL_COLOURED, 0, true).sort((a, b) => a.y - b.y)) t.draw(g); drawAtmosphere(g, baker, ALL_COLOURED, 1, true); },
    line: { floor: 500, size: 80 },
  },
  'paw-wardrobe': {
    scene: (g, baker) => { paintBoutique(g, SIZE.w, SIZE.h); drawLights(g, baker, 0.8); },
    line: { floor: 500, size: 84, width: 620 },
    looks: [{ accessory: 'flowerCrown' }, { accessory: 'glasses' }, { accessory: 'scarf' }, { accessory: 'sweater' }, { collar: 'bell', wings: 'gold' }],
  },
  'style-chests': {
    scene: (g) => paintShop(g, SIZE.w, SIZE.h),
    line: { floor: 405, size: 78, width: 640 },
    front: (g) => ['wood', 'gold'].forEach((tier, i) => { // under the big pets, so no face is behind a lid
      put(g, 330 + i * 320, 528, 0.68, () => {
        glow(g, 0, -80, 130, '255,215,110', 0.6);
        put(g, -100, -134, 1, () => paintChestInside(g));
        put(g, -90, -98, 1, () => { g.rotate(-0.62); g.translate(-10, -80); paintChestLid(g, tier); });
        put(g, -100, -110, 1, () => paintChestBase(g, tier));
      });
    }),
  },
  'pet-home': {
    pets: 'models',
    scene: (g) => paintRoom(g, 'sala', SIZE.w, SIZE.h),
    line: { floor: 500, size: 88 },
    front: (g) => put(g, 842, 492, 1, () => { ellipse(g, 0, 26, 28, 6, 'rgba(60,20,50,0.3)'); paintBall(g, 26); paintBallShine(g, 26); }),
  },
  'kart-racer': { make: 'race' },
};

export const shadow = (g, { x, y, r }) => ellipse(g, x, y, r * 0.75, r * 0.13, 'rgba(40,10,60,0.32)');
