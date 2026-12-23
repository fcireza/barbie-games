// Style Chests data (S3-S6). Pure: no DOM. Stable API for the game screens:
//   SLOTS              ['bow','wings','collar','accessory'] (the four look slots, in drawing order)
//   DEFAULTS           { slot: optionId } options the player owns from the start (never a piece)
//   FREE               { slot: [optionId] } more options owned from the start (no wings, the sweater): no piece, no points
//   RARITIES           ['common','rare','magic'] (low to high)
//   PIECES             [{ id: 'bow:violet', slot, option, rarity }] the 21 collectibles: the 15 clothing pieces (ordered by slot
//                      then option) followed by the 6 backdrops { id: 'backdrop:beach', slot: 'backdrop', option: 'beach', rarity }
//   CLOTHING_PIECES, BACKDROP_PIECES  the 15 and the 6 (SLOTS and DEFAULTS stay clothing-only)
//   BACKDROPS          [{ id, theme, rarity }] the 6 runway scenes, each the own scene of one theme (bijection)
//   DEFAULT_BACKDROP   'stage': the scene everybody owns; it gives nothing. SCENE_BONUS: jury points of an owned own scene
//   PIECE_BY_ID        { id: piece } lookup
//   RARITY_TABLE       { pieceId: rarity } for every non-default look option and every backdrop
//   THEMES             [{ id, backdrop, likes: { slot: [optionId] } }] the 6 runway themes (likes are non-default options)
//   TIERS, TIER_ORDER  the three chests { wood, silver, gold }: { cost: tickets, odds: percent per rarity (sum 100) }, cheapest first
//   ODDS               the wood odds (kept for backward compatibility; same object as TIERS.wood.odds)
//   PITY               { rare: 7, magic: 20 } chests after which a rare-or-better / a magic is guaranteed
//   BRILLOS            sparkles a duplicate gives per rarity
//   MILESTONE_TICKETS  { stars: tickets paid once for reaching that level of a theme } (1+1+2 = 4 per theme, 24 in all)
//   FREE_TICKET_MS, FREE_TICKET_CAP  one free ticket every FREE_TICKET_MS while the player holds fewer than FREE_TICKET_CAP
//   BRILLOS_PER_TICKET, START_TICKETS, STAR_THRESHOLDS { two, three }, MAX_COUNT (cap of every counter)
import { LOOK_OPTIONS } from '../look.js';

export const SLOTS = ['bow', 'wings', 'collar', 'accessory'];
export const DEFAULTS = { bow: 'pink', wings: 'rainbow', collar: 'none', accessory: 'none' };
// Also owned from the start, never a piece.
export const FREE = { wings: ['none'], accessory: ['sweater'] };
export const RARITIES = ['common', 'rare', 'magic'];

// Fixed rarity of every non-default option: gold is magic, the colourful or unique ones are rare.
const RARITY_OF = {
  'bow:violet': 'rare',
  'bow:sky': 'common',
  'bow:mint': 'common',
  'bow:gold': 'magic',
  'wings:sky': 'common',
  'wings:rose': 'rare',
  'wings:gold': 'magic',
  'collar:pearls': 'common',
  'collar:hearts': 'common',
  'collar:stars': 'rare',
  'collar:bell': 'common',
  'accessory:flowerCrown': 'rare',
  'accessory:starClip': 'rare',
  'accessory:scarf': 'common',
  'accessory:glasses': 'common',
};

// Pass 5: a fifth kind of collectible, the runway backdrops. Each theme owns exactly one (BACKDROPS.theme <-> THEMES.backdrop).
export const BACKDROPS = [
  { id: 'party', theme: 'fiesta', rarity: 'rare' },
  { id: 'beach', theme: 'playa', rarity: 'common' },
  { id: 'snow', theme: 'nieve', rarity: 'rare' },
  { id: 'garden', theme: 'jardin', rarity: 'common' },
  { id: 'night', theme: 'noche', rarity: 'rare' },
  { id: 'rainbow', theme: 'arcoiris', rarity: 'magic' },
];
export const DEFAULT_BACKDROP = 'stage';
export const SCENE_BONUS = 3;

// Built from LOOK_OPTIONS so a new option without a rarity is caught by the tests (rarity undefined).
export const CLOTHING_PIECES = SLOTS.flatMap((slot) =>
  LOOK_OPTIONS[slot]
    .filter((option) => option !== DEFAULTS[slot] && !FREE[slot]?.includes(option))
    .map((option) => ({ id: `${slot}:${option}`, slot, option, rarity: RARITY_OF[`${slot}:${option}`] })),
);
export const BACKDROP_PIECES = BACKDROPS.map((b) => ({ id: `backdrop:${b.id}`, slot: 'backdrop', option: b.id, rarity: b.rarity }));
export const PIECES = [...CLOTHING_PIECES, ...BACKDROP_PIECES];
export const PIECE_BY_ID = Object.fromEntries(PIECES.map((p) => [p.id, p]));
export const RARITY_TABLE = { ...RARITY_OF, ...Object.fromEntries(BACKDROP_PIECES.map((p) => [p.id, p.rarity])) };

export const THEMES = [
  { id: 'fiesta', backdrop: 'party', likes: { bow: ['violet', 'gold'], wings: ['rose', 'gold'], collar: ['stars', 'bell'], accessory: ['starClip', 'glasses'] } },
  { id: 'playa', backdrop: 'beach', likes: { bow: ['sky', 'mint'], wings: ['sky'], collar: ['pearls', 'bell'], accessory: ['glasses', 'scarf'] } },
  { id: 'nieve', backdrop: 'snow', likes: { bow: ['sky', 'violet'], wings: ['sky', 'rose'], collar: ['pearls', 'hearts'], accessory: ['scarf', 'starClip'] } },
  { id: 'jardin', backdrop: 'garden', likes: { bow: ['mint', 'violet'], wings: ['rose'], collar: ['hearts', 'bell'], accessory: ['flowerCrown'] } },
  { id: 'noche', backdrop: 'night', likes: { bow: ['violet', 'gold'], wings: ['gold', 'sky'], collar: ['stars', 'pearls'], accessory: ['starClip', 'glasses'] } },
  { id: 'arcoiris', backdrop: 'rainbow', likes: { bow: ['gold', 'sky', 'mint'], wings: ['rose', 'gold'], collar: ['stars', 'hearts'], accessory: ['flowerCrown', 'starClip'] } },
];

// Chest tiers (pass 3): a real choice between price and odds. Silver and gold never give a common.
export const TIERS = {
  wood: { cost: 1, odds: { common: 70, rare: 25, magic: 5 } },
  silver: { cost: 2, odds: { common: 0, rare: 85, magic: 15 } },
  gold: { cost: 4, odds: { common: 0, rare: 50, magic: 50 } },
};
export const TIER_ORDER = ['wood', 'silver', 'gold'];
export const ODDS = TIERS.wood.odds;
export const PITY = { rare: 7, magic: 20 };
export const BRILLOS = { common: 1, rare: 3, magic: 6 };
export const BRILLOS_PER_TICKET = 5;
export const START_TICKETS = 5;
export const STAR_THRESHOLDS = { two: 5, three: 9 };
export const MAX_COUNT = 999;
// Economy: tickets are earned (stars) or wait-refilled, never free for ever.
export const MILESTONE_TICKETS = { 1: 1, 2: 1, 3: 2 };
export const FREE_TICKET_MS = 180000;
export const FREE_TICKET_CAP = 3;
