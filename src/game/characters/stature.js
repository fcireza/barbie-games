// How tall a pet stands next to the others where they are shown to be chosen: Barbie, Lula and Michi are alike, Milo is bigger and Chapó, a
// German Shepherd, the biggest. Only for the eye: `scale` (definitions.js) is the size in play.
const TALLER = { milo: 1.3, chapo: 1.55 };
const TALLEST = Math.max(...Object.values(TALLER));

export const stature = (id) => TALLER[id] ?? 1;
export const standing = (id) => stature(id) / TALLEST; // 0..1, 1 for the tallest: how much of the room for a pet it takes
