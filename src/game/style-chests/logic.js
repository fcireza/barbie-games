// Style Chests rules (S4, S5). Pure: no DOM; luck uses the injected `random` (() => [0,1)).
// Every transition returns NEW objects; inputs are never mutated (frozen input is fine).
//
// State: { owned: string[] piece ids (defaults are implied, never listed), tickets, brillos, pityRare,
//          pityMagic, stars: { themeId: 0-3 }, dog }
//   pityRare  = chests opened since the last rare-or-better (0-6); at 6 the next chest is at least rare.
//   pityMagic = chests opened since the last magic (0-19); at 19 the next chest is magic.
//
// API
//   newState(dog)                -> state (5 tickets; unknown dog -> 'barbie')
//   canOpen(state)               -> boolean (tickets >= 1)
//   rollChest(state, random)     -> { state, piece, rarity, duplicate, brillosGained, ticketsFromBrillos,
//                                     pityTriggered: 'rare'|'magic'|null }; without tickets returns the same
//                                     state, piece null and error 'no-tickets'. Calls random exactly twice.
//   ownedBySlot(state)           -> { slot: [optionId] } owned options per slot, defaults first
//   collectionProgress(state)    -> { owned, total } pieces (defaults not counted; total 15)
//   scoreLook(look, themeId)     -> { score, matches, bonusComplete } (matches = slots matching the theme)
//   starsFor(score)              -> 1 | 2 | 3
//   performShow(state, themeId, look) -> { state, score, stars, ticketsEarned } or, on a look using a piece
//                                     not owned / invalid / unknown theme, { state (same), score:0, stars:0,
//                                     ticketsEarned:0, error: 'not-owned'|'invalid-look'|'unknown-theme' }
//   nextTheme(state, afterId?)   -> theme id: first theme (after `afterId`, cyclic) with < 3 stars, else the next one
//   isComplete(state)            -> every piece owned and 3 stars on every theme
// Events for effects (game feel): the roll result carries rarity, duplicate, brillosGained,
// ticketsFromBrillos and pityTriggered, so the screen decides bursts, "+n brillos" and the converted ticket.
import { DOGS } from '../look.js';
import {
  SLOTS, DEFAULTS, RARITIES, PIECES, PIECE_BY_ID, THEMES, ODDS, PITY, BRILLOS, BRILLOS_PER_TICKET,
  START_TICKETS, STAR_THRESHOLDS, MAX_COUNT,
} from './data.js';

export function newState(dog) {
  return {
    owned: [],
    tickets: START_TICKETS,
    brillos: 0,
    pityRare: 0,
    pityMagic: 0,
    stars: Object.fromEntries(THEMES.map((t) => [t.id, 0])),
    dog: DOGS.includes(dog) ? dog : 'barbie',
  };
}

export const canOpen = (state) => state.tickets >= 1;

const pickIndex = (random, length) => Math.min(length - 1, Math.floor(random() * length));

// Rarity of one chest: base odds, narrowed by the pity guarantees.
function rollRarity(state, value) {
  if (state.pityMagic >= PITY.magic - 1) return { rarity: 'magic', pityTriggered: 'magic' };
  const forceRare = state.pityRare >= PITY.rare - 1;
  const weights = forceRare ? { rare: ODDS.rare, magic: ODDS.magic } : ODDS;
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let x = value * total;
  for (const rarity of RARITIES) {
    if (!(rarity in weights)) continue;
    if (x < weights[rarity]) return { rarity, pityTriggered: forceRare && rarity !== 'common' ? 'rare' : null };
    x -= weights[rarity];
  }
  return { rarity: 'magic', pityTriggered: forceRare ? 'rare' : null };
}

export function rollChest(state, random) {
  if (!canOpen(state)) {
    return { state, piece: null, rarity: null, duplicate: false, brillosGained: 0, ticketsFromBrillos: 0, pityTriggered: null, error: 'no-tickets' };
  }
  const { rarity, pityTriggered } = rollRarity(state, random());
  const ofRarity = PIECES.filter((p) => p.rarity === rarity);
  const unowned = ofRarity.filter((p) => !state.owned.includes(p.id));
  const pool = unowned.length > 0 ? unowned : ofRarity;
  const piece = pool[pickIndex(random, pool.length)];
  const duplicate = state.owned.includes(piece.id);
  const brillosGained = duplicate ? BRILLOS[rarity] : 0;
  const totalBrillos = state.brillos + brillosGained;
  const ticketsFromBrillos = Math.floor(totalBrillos / BRILLOS_PER_TICKET);
  const next = {
    ...state,
    owned: duplicate ? [...state.owned] : [...state.owned, piece.id],
    tickets: Math.min(MAX_COUNT, state.tickets - 1 + ticketsFromBrillos),
    brillos: totalBrillos % BRILLOS_PER_TICKET,
    pityRare: rarity === 'common' ? state.pityRare + 1 : 0,
    pityMagic: rarity === 'magic' ? 0 : state.pityMagic + 1,
    stars: { ...state.stars },
  };
  return { state: next, piece, rarity, duplicate, brillosGained, ticketsFromBrillos, pityTriggered };
}

export function ownedBySlot(state) {
  return Object.fromEntries(
    SLOTS.map((slot) => [slot, [DEFAULTS[slot], ...PIECES.filter((p) => p.slot === slot && state.owned.includes(p.id)).map((p) => p.option)]]),
  );
}

export const collectionProgress = (state) => ({
  owned: PIECES.filter((p) => state.owned.includes(p.id)).length,
  total: PIECES.length,
});

const RARITY_BONUS = { common: 0, rare: 1, magic: 2 };

export function scoreLook(look, themeId) {
  const theme = THEMES.find((t) => t.id === themeId);
  let score = 0;
  let matches = 0;
  let filled = 0;
  for (const slot of SLOTS) {
    const option = look?.[slot];
    const piece = PIECE_BY_ID[`${slot}:${option}`];
    if (!piece) continue;
    filled += 1;
    score += RARITY_BONUS[piece.rarity];
    if (theme?.likes[slot]?.includes(option)) {
      matches += 1;
      score += 2;
    }
  }
  const bonusComplete = filled === SLOTS.length;
  if (bonusComplete) score += 2;
  return { score, matches, bonusComplete };
}

export const starsFor = (score) => (score >= STAR_THRESHOLDS.three ? 3 : score >= STAR_THRESHOLDS.two ? 2 : 1);

export function performShow(state, themeId, look) {
  const fail = (error) => ({ state, score: 0, stars: 0, ticketsEarned: 0, error });
  if (!THEMES.some((t) => t.id === themeId)) return fail('unknown-theme');
  const have = ownedBySlot(state);
  for (const slot of SLOTS) {
    const option = look?.[slot];
    if (typeof option !== 'string') return fail('invalid-look');
    const known = option === DEFAULTS[slot] || PIECE_BY_ID[`${slot}:${option}`];
    if (!known) return fail('invalid-look');
    if (!have[slot].includes(option)) return fail('not-owned');
  }
  const { score } = scoreLook(look, themeId);
  const stars = starsFor(score);
  return {
    state: {
      ...state,
      owned: [...state.owned],
      tickets: Math.min(MAX_COUNT, state.tickets + stars),
      stars: { ...state.stars, [themeId]: Math.max(state.stars[themeId] ?? 0, stars) },
    },
    score,
    stars,
    ticketsEarned: stars,
  };
}

export function nextTheme(state, afterId) {
  const start = THEMES.findIndex((t) => t.id === afterId) + 1; // 0 when afterId is missing or unknown
  const order = THEMES.map((_, i) => THEMES[(start + i) % THEMES.length]);
  return (order.find((t) => (state.stars[t.id] ?? 0) < 3) ?? order[0]).id;
}

export const isComplete = (state) =>
  collectionProgress(state).owned === PIECES.length && THEMES.every((t) => (state.stars[t.id] ?? 0) >= 3);
