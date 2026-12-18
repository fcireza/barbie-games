// The page pause button (S4): asks the game to toggle and mirrors the state the game reports. If no game answers
// there is no state event, so the button never changes by itself.
// build.js copies this script next to game/, so the shared module is ./game/pause.js in dist/ (the only place it runs).
import { PAUSE_REQUEST, PAUSE_STATE } from './game/pause.js';

export function initPauseButton(doc) {
  for (const button of doc.querySelectorAll('.pause-toggle')) {
    const frame = button.parentElement;
    button.addEventListener('click', () => frame.dispatchEvent(new CustomEvent(PAUSE_REQUEST, { detail: 'toggle' })));
    frame.addEventListener(PAUSE_STATE, (event) => {
      const paused = Boolean(event.detail?.paused);
      button.setAttribute('aria-pressed', String(paused));
      button.setAttribute('aria-label', paused ? button.dataset.resume : button.dataset.pause);
    });
  }
}
