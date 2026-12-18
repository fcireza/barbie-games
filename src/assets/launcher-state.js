// The start-screen state machine of an original game (pure, no DOM): idle -> loading -> running, or loading -> error -> loading (retry).
const NEXT = {
  idle: { play: 'loading' },
  loading: { loaded: 'running', failed: 'error' },
  error: { retry: 'loading' },
};

// Any other event leaves the state as it is.
export const nextState = (state, event) => NEXT[state]?.[event] ?? state;
