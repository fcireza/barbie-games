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

// A game in our own player that is not ready goes to the Archive's player after this long with no news of its download.
export const GIVE_UP_MS = 90000;

// May an emulator (about 1 MB of archive.org page) load before the click? Not when the visitor saves data or the network
// is slow. `connection` is navigator.connection, which Safari and Firefox do not have.
export const shouldPreload = (connection) => !connection?.saveData && !/(2|3)g$/.test(connection?.effectiveType ?? '');
