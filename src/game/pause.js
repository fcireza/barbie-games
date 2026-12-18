// Shared pause protocol between the game page and a game (S4). No DOM at import time: browser and Node safe.
// The page button sends PAUSE_REQUEST on the game container; the game answers with PAUSE_STATE through `sync()`.
export const PAUSE_REQUEST = 'game:pause-request';
export const PAUSE_STATE = 'game:pause-state';

// What a request means for the current state: 'pause', 'resume' or null (nothing to do).
export function nextPauseAction(request, paused) {
  if (request === 'toggle') return paused ? 'resume' : 'pause';
  if (request === 'pause') return paused ? null : 'pause';
  if (request === 'resume') return paused ? 'resume' : null;
  return null;
}

// The game keeps its own pause state; call `sync()` after any change of it (P, Esc, ...).
export function bindPause({ container, isPaused, pause, resume, autoPause = true, doc = document }) {
  const onRequest = (event) => {
    const action = nextPauseAction(event.detail, isPaused());
    if (action === 'pause') pause();
    else if (action === 'resume') resume();
  };
  const onVisibility = () => {
    if (doc.visibilityState === 'hidden' && !isPaused()) pause();
  };
  container.addEventListener(PAUSE_REQUEST, onRequest);
  if (autoPause) doc.addEventListener('visibilitychange', onVisibility);
  return {
    sync: () => container.dispatchEvent(new CustomEvent(PAUSE_STATE, { detail: { paused: isPaused() } })),
    dispose: () => {
      container.removeEventListener(PAUSE_REQUEST, onRequest);
      doc.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

// For games without their own pause screen: a translucent veil over the whole frame and the centered label.
export function drawPauseOverlay(ctx, w, h, label) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 1)';
  ctx.font = `700 ${Math.round(h / 10)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2);
  ctx.restore();
}
