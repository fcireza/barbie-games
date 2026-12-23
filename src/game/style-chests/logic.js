// Style Chests rules (S4, S5). Pure: no DOM; luck uses the injected `random` (() => [0,1)).
// Every transition returns NEW objects; inputs are never mutated (frozen input is fine).
//
// State: { owned: string[] piece ids (defaults are implied, never listed), tickets, brillos, pityRare,
//          pityMagic, stars: { themeId: 0-3 }, dog, refillAt }
//   refillAt  = ms timestamp of the next free ticket (0 = the refill timer is idle).
//   pityRare  = chests opened since the last rare-or-better (0-6); at 6 the next chest is at least rare.
//   pityMagic = chests opened since the last magic (0-19); at 19 the next chest is magic.
//
// API
//   newState(dog)                -> state (5 tickets, refillAt 0, muted false = sound on; unknown dog -> 'barbie')
//   canOpen(state, tier='wood')  -> boolean (tickets >= the tier's cost; unknown tier -> false)
//   rollChest(state, random, tier='wood') -> { state, piece, rarity, duplicate, brillosGained, ticketsFromBrillos,
//                                     pityTriggered: 'rare'|'magic'|null, tier, cost }; spends the tier's cost and rolls
//                                     with the tier's odds. Without enough tickets returns the same state, piece null and
//                                     error 'no-tickets' (an unknown tier: 'unknown-tier'). Calls random exactly twice.
//                                     pityTriggered 'rare' only when the guarantee changed the odds (never for silver/gold).
//   bestTierFor(state)           -> the most expensive tier the tickets pay for, or null when not even wood
//   tierValueHint(state, tier)   -> { unownedRarePieces, unownedMagicPieces, chanceNew 0..1 }: the chance that one roll of the
//                                     tier gives a piece not owned yet, from the tier's base odds (pity is not counted)
//   ownedBySlot(state)           -> { slot: [optionId] } owned options per slot, defaults and free ones first
//   collectionProgress(state)    -> { owned, total } pieces (defaults not counted; total 21: 15 clothes + 6 backdrops)
//   collectionByKind(state)      -> { clothing: { owned, total: 15 }, scenes: { owned, total: 6 } }
//   ownedScenes(state)           -> the owned backdrop option ids (BACKDROPS order); the stage is implied, never listed
//   sceneFor(state, themeId)     -> the backdrop id to draw for that theme: its own if owned, else DEFAULT_BACKDROP ('stage')
//   scoreLook(look, themeId)     -> { score, matches, bonusComplete, sceneBonus } (matches = slots matching the theme);
//                                     an optional look.backdrop equal to the theme's own backdrop adds SCENE_BONUS (3)
//   starsFor(score)              -> 1 | 2 | 3
//   breakdown(look, themeId)     -> { slots: { slot: { liked, rarityPoints, points } }, setBonus 0|2, scene: { owned, points 0|3 }, score, stars, nextStars 2|3|null,
//                                     pointsToNext|null } the live jury meter; sums (slots + setBonus + scene) to scoreLook's score
//   refill(state, now)           -> state: free tickets accrue only while tickets < FREE_TICKET_CAP, one per
//                                     FREE_TICKET_MS (`now` in ms is injected; rollChest/performShow never read the clock)
//   nextFreeIn(state, now)       -> ms until the next free ticket, or null when none is pending (tickets >= cap)
//   performShow(state, themeId, look) -> { state, score, stars, ticketsEarned, sceneBonus } (the scene comes from sceneFor, never
//                                     from the caller) or, on a look using a piece
//                                     not owned / invalid / unknown theme, { state (same), score:0, stars:0,
//                                     ticketsEarned:0, sceneBonus:0, error: 'not-owned'|'invalid-look'|'unknown-theme' }
//                                     Tickets are paid only for milestones: every level above the stored best of the
//                                     theme that this show reaches pays MILESTONE_TICKETS[level] (0 -> 3 pays 1+1+2 = 4);
//                                     a show with stars <= the stored best pays 0 and the best stays.
//   nextTheme(state, afterId?)   -> theme id: first theme (after `afterId`, cyclic) with < 3 stars, else the next one
//   isComplete(state)            -> every piece owned and 3 stars on every theme
// Events for effects (game feel): the roll result carries rarity, duplicate, brillosGained,
// ticketsFromBrillos and pityTriggered, so the screen decides bursts, "+n brillos" and the converted ticket.
import { DOGS } from '../look.js';
import {
  SLOTS, DEFAULTS, FREE, RARITIES, PIECES, CLOTHING_PIECES, BACKDROP_PIECES, DEFAULT_BACKDROP, SCENE_BONUS, PIECE_BY_ID, THEMES, TIERS, TIER_ORDER, PITY, BRILLOS, BRILLOS_PER_TICKET,
  START_TICKETS, STAR_THRESHOLDS, MAX_COUNT, MILESTONE_TICKETS, FREE_TICKET_MS, FREE_TICKET_CAP,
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
    refillAt: 0,
    muted: false,
  };
}

// Free ticket timer. Pure: the caller passes the clock. Idempotent for the same `now`.
export function refill(state, now) {
  let { tickets, refillAt = 0 } = state;
  if (tickets >= FREE_TICKET_CAP) refillAt = 0;
  else if (refillAt === 0 || refillAt > now + FREE_TICKET_MS) refillAt = now + FREE_TICKET_MS; // idle, or the clock was set back
  else {
    while (now >= refillAt && tickets < FREE_TICKET_CAP) {
      tickets += 1;
      refillAt += FREE_TICKET_MS;
    }
    if (tickets >= FREE_TICKET_CAP) refillAt = 0;
  }
  return tickets === state.tickets && refillAt === state.refillAt ? state : { ...state, tickets, refillAt };
}

export function nextFreeIn(state, now) {
  if (state.tickets >= FREE_TICKET_CAP) return null;
  return state.refillAt > 0 ? Math.max(0, Math.min(FREE_TICKET_MS, state.refillAt - now)) : FREE_TICKET_MS;
}

export const canOpen = (state, tier = 'wood') => Object.hasOwn(TIERS, tier) && state.tickets >= TIERS[tier].cost;

export const bestTierFor = (state) => [...TIER_ORDER].reverse().find((tier) => canOpen(state, tier)) ?? null;

const pickIndex = (random, length) => Math.min(length - 1, Math.floor(random() * length));

// Rarity of one chest: the tier's odds, narrowed by the pity guarantees.
function rollRarity(state, value, odds) {
  if (state.pityMagic >= PITY.magic - 1) return { rarity: 'magic', pityTriggered: 'magic' };
  const forceRare = state.pityRare >= PITY.rare - 1;
  const weights = forceRare ? { rare: odds.rare, magic: odds.magic } : odds;
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let x = value * total;
  for (const rarity of RARITIES) {
    if (!(rarity in weights)) continue;
    if (x < weights[rarity]) return { rarity, pityTriggered: forceRare && odds.common > 0 && rarity !== 'common' ? 'rare' : null };
    x -= weights[rarity];
  }
  return { rarity: 'magic', pityTriggered: forceRare && odds.common > 0 ? 'rare' : null };
}

// Chance (0..1) that a roll of `tier` gives a piece the player does not own: a rolled rarity with an unowned piece always
// does, a fully owned one gives a duplicate (the rule rollChest follows). Base odds only; the pity counters are not read.
export function tierValueHint(state, tier) {
  const odds = TIERS[tier]?.odds;
  const unowned = (rarity) => PIECES.filter((p) => p.rarity === rarity && !state.owned.includes(p.id)).length;
  const unownedRarePieces = unowned('rare');
  const unownedMagicPieces = unowned('magic');
  if (!odds) return { unownedRarePieces, unownedMagicPieces, chanceNew: 0 };
  const total = Object.values(odds).reduce((a, b) => a + b, 0);
  const chanceNew = RARITIES.reduce((sum, rarity) => sum + (unowned(rarity) > 0 ? odds[rarity] : 0), 0) / total;
  return { unownedRarePieces, unownedMagicPieces, chanceNew };
}

export function rollChest(state, random, tier = 'wood') {
  const spec = TIERS[tier];
  const cost = spec?.cost ?? 0;
  if (!canOpen(state, tier)) {
    return { state, piece: null, rarity: null, duplicate: false, brillosGained: 0, ticketsFromBrillos: 0, pityTriggered: null, tier, cost, error: spec ? 'no-tickets' : 'unknown-tier' };
  }
  const { rarity, pityTriggered } = rollRarity(state, random(), spec.odds);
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
    tickets: Math.min(MAX_COUNT, state.tickets - cost + ticketsFromBrillos),
    brillos: totalBrillos % BRILLOS_PER_TICKET,
    pityRare: rarity === 'common' ? state.pityRare + 1 : 0,
    pityMagic: rarity === 'magic' ? 0 : state.pityMagic + 1,
    stars: { ...state.stars },
  };
  return { state: next, piece, rarity, duplicate, brillosGained, ticketsFromBrillos, pityTriggered, tier, cost };
}

export function ownedBySlot(state) {
  return Object.fromEntries(
    SLOTS.map((slot) => [slot, [DEFAULTS[slot], ...(FREE[slot] ?? []), ...PIECES.filter((p) => p.slot === slot && state.owned.includes(p.id)).map((p) => p.option)]]),
  );
}

export const collectionProgress = (state) => ({
  owned: PIECES.filter((p) => state.owned.includes(p.id)).length,
  total: PIECES.length,
});

export const collectionByKind = (state) => ({
  clothing: { owned: CLOTHING_PIECES.filter((p) => state.owned.includes(p.id)).length, total: CLOTHING_PIECES.length },
  scenes: { owned: BACKDROP_PIECES.filter((p) => state.owned.includes(p.id)).length, total: BACKDROP_PIECES.length },
});

export const ownedScenes = (state) => BACKDROP_PIECES.filter((p) => state.owned.includes(p.id)).map((p) => p.option);

// The scene to draw for a theme: its own backdrop once owned, else the default stage.
export function sceneFor(state, themeId) {
  const backdrop = THEMES.find((t) => t.id === themeId)?.backdrop;
  return backdrop && state.owned.includes(`backdrop:${backdrop}`) ? backdrop : DEFAULT_BACKDROP;
}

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
  const sceneBonus = theme && look?.backdrop === theme.backdrop ? SCENE_BONUS : 0;
  return { score: score + sceneBonus, matches, bonusComplete, sceneBonus };
}

// The jury's reasoning, live: the same rules as scoreLook, split per slot. Pure; the sum of the slot points and the
// set bonus is always scoreLook(look, themeId).score. nextStars / pointsToNext say what the next star costs (null at 3).
export function breakdown(look, themeId) {
  const theme = THEMES.find((t) => t.id === themeId);
  const slots = {};
  let filled = 0;
  let score = 0;
  for (const slot of SLOTS) {
    const option = look?.[slot];
    const piece = PIECE_BY_ID[`${slot}:${option}`];
    const liked = Boolean(piece) && Boolean(theme?.likes[slot]?.includes(option));
    const rarityPoints = piece ? RARITY_BONUS[piece.rarity] : 0;
    const points = rarityPoints + (liked ? 2 : 0);
    if (piece) filled += 1;
    score += points;
    slots[slot] = { liked, rarityPoints, points };
  }
  const setBonus = filled === SLOTS.length ? 2 : 0;
  const owned = Boolean(theme) && look?.backdrop === theme.backdrop;
  const scene = { owned, points: owned ? SCENE_BONUS : 0 };
  score += setBonus + scene.points;
  const stars = starsFor(score);
  const nextStars = stars === 3 ? null : stars + 1;
  const pointsToNext = nextStars === null ? null : (nextStars === 3 ? STAR_THRESHOLDS.three : STAR_THRESHOLDS.two) - score;
  return { slots, setBonus, scene, score, stars, nextStars, pointsToNext };
}

export const starsFor = (score) => (score >= STAR_THRESHOLDS.three ? 3 : score >= STAR_THRESHOLDS.two ? 2 : 1);

export function performShow(state, themeId, look) {
  const fail = (error) => ({ state, score: 0, stars: 0, ticketsEarned: 0, sceneBonus: 0, error });
  if (!THEMES.some((t) => t.id === themeId)) return fail('unknown-theme');
  const have = ownedBySlot(state);
  for (const slot of SLOTS) {
    const option = look?.[slot];
    if (typeof option !== 'string') return fail('invalid-look');
    const known = option === DEFAULTS[slot] || FREE[slot]?.includes(option) || PIECE_BY_ID[`${slot}:${option}`];
    if (!known) return fail('invalid-look');
    if (!have[slot].includes(option)) return fail('not-owned');
  }
  const { score, sceneBonus } = scoreLook({ ...look, backdrop: sceneFor(state, themeId) }, themeId);
  const stars = starsFor(score);
  let ticketsEarned = 0;
  for (let level = (state.stars[themeId] ?? 0) + 1; level <= stars; level += 1) ticketsEarned += MILESTONE_TICKETS[level];
  return {
    state: {
      ...state,
      owned: [...state.owned],
      tickets: Math.min(MAX_COUNT, state.tickets + ticketsEarned),
      stars: { ...state.stars, [themeId]: Math.max(state.stars[themeId] ?? 0, stars) },
    },
    score,
    stars,
    ticketsEarned,
    sceneBonus,
  };
}

export function nextTheme(state, afterId) {
  const start = THEMES.findIndex((t) => t.id === afterId) + 1; // 0 when afterId is missing or unknown
  const order = THEMES.map((_, i) => THEMES[(start + i) % THEMES.length]);
  return (order.find((t) => (state.stars[t.id] ?? 0) < 3) ?? order[0]).id;
}

export const isComplete = (state) =>
  collectionProgress(state).owned === PIECES.length && THEMES.every((t) => (state.stars[t.id] ?? 0) >= 3);
