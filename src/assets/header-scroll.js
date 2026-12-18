// Direction-aware header, pure (no DOM): should the header be compact (only the search pinned) after a scroll?
export const DELTA = 6; // px of movement that counts as a direction
export const TOP = 10; // px from the top where the full header always shows

// y: scroll position now; lastY: position at the last counted move; open: burger menu open; compact: current state.
export function nextState({ y, lastY, open, compact }) {
  if (open || y <= TOP) return false;
  if (y - lastY >= DELTA) return true;
  if (lastY - y >= DELTA) return false;
  return compact;
}

// S11: the header shrinks on phones as soon as the page is more than TOP px from the top (independent of compact).
export const isScrolled = (y) => y > TOP;
