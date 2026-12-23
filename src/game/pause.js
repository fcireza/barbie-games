// Shared pause protocol between the game page and a game (S4). No DOM at import time: browser and Node safe.
// The page (pause button and pause card) sends PAUSE_REQUEST on the game container; the game answers with PAUSE_STATE
// through `sync()`, which also names what else the card may offer: 'restart' and 'menu', for the games that pass them, and
// 'sound' for the games whose only mute is on that card (`sound`: { muted(), toggle() }, see sound.js).
export const PAUSE_REQUEST = 'game:pause-request';
export const PAUSE_STATE = 'game:pause-state';

// What a request means for the current state: 'pause', 'resume', 'restart', 'menu', 'sound' or null (nothing to do).
export function nextPauseAction(request, paused) {
  if (request === 'toggle') return paused ? 'resume' : 'pause';
  if (request === 'pause') return paused ? null : 'pause';
  if (['resume', 'restart', 'menu', 'sound'].includes(request)) return paused ? request : null;
  return null;
}

// The game keeps its own pause state; call `sync()` after any change of it (P, Esc, ...).
export function bindPause({ container, isPaused, pause, resume, restart, menu, sound, autoPause = true, doc = document }) {
  const actions = [restart && 'restart', menu && 'menu', sound && 'sound'].filter(Boolean);
  const sync = () => container.dispatchEvent(new CustomEvent(PAUSE_STATE, { detail: { paused: isPaused(), actions, ...(sound && { muted: sound.muted() }) } }));
  const onRequest = (event) => {
    const action = nextPauseAction(event.detail, isPaused());
    if (action === 'pause') pause();
    else if (action === 'resume') resume();
    else if (action === 'restart' && restart) { restart(); sync(); }
    else if (action === 'menu' && menu) { menu(); sync(); }
    else if (action === 'sound' && sound) { sound.toggle(); sync(); }
  };
  const onVisibility = () => {
    if (doc.visibilityState === 'hidden' && !isPaused()) pause();
  };
  container.addEventListener(PAUSE_REQUEST, onRequest);
  if (autoPause) doc.addEventListener('visibilitychange', onVisibility);
  return {
    sync,
    dispose: () => {
      container.removeEventListener(PAUSE_REQUEST, onRequest);
      doc.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
