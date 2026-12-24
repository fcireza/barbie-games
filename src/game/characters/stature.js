// How tall a pet stands next to the others where they are shown to be chosen: Barbie and Lula are alike, Michi a little smaller, Milo bigger and Chapó, a
// German Shepherd, the biggest. Only for the eye: `scale` (definitions.js) is the size in play.
const STATURES = { michi: 0.88, milo: 1.3, chapo: 1.55 }; // the others, 1
const TALLEST = Math.max(...Object.values(STATURES));

export const stature = (id) => STATURES[id] ?? 1;
export const standing = (id) => stature(id) / TALLEST; // 0..1, 1 for the tallest: how much of the room for a pet it takes
