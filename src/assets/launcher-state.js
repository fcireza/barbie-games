// The start-screen state machine of a game (pure, no DOM): idle -> loading -> running, or loading -> error -> loading (retry).
// A catalog player can also be stopped: loading or running -> idle (S5).
const NEXT = {
  idle: { play: 'loading' },
  loading: { loaded: 'running', failed: 'error', stop: 'idle' },
  running: { stop: 'idle' },
  error: { retry: 'loading' },
};

// Any other event leaves the state as it is.
export const nextState = (state, event) => NEXT[state]?.[event] ?? state;

// A catalog emulator that has not fired load after this long gets the slow-load hint (L4).
export const SLOW_MS = 20000;
