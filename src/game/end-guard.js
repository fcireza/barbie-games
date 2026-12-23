// Result screens ignore presses for a moment, so the tap that ended a run never skips the score, the stars or the party.
// Call update() once a frame, after the rules; ask ready() before leaving an end screen. Pure: seconds come from the caller.
export const END_GUARD_S = 0.7;

export function createEndGuard(seconds = END_GUARD_S) {
  let ended = false;
  let left = 0;
  return {
    update(isEnd, dt) {
      if (isEnd && !ended) left = seconds;
      else left = isEnd ? Math.max(0, left - dt) : 0;
      ended = isEnd;
    },
    ready: () => left <= 0,
  };
}
