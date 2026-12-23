// The page pause controls (S4): the button asks the game to toggle and the card offers what the game can do. Both follow
// the state the game reports; if no game answers there is no state event, so nothing changes by itself.
import { PAUSE_REQUEST, PAUSE_STATE } from '../game/pause.js';

// Keys that work the card, not the game behind it. P goes through: the game itself closes the pause with it.
const CARD_KEYS = ['Enter', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export function initPauseButton(doc) {
  for (const button of doc.querySelectorAll('.pause-toggle')) {
    const frame = button.parentElement;
    const card = frame.querySelector('.pause-card');
    const ask = (detail) => frame.dispatchEvent(new CustomEvent(PAUSE_REQUEST, { detail }));
    button.addEventListener('click', () => ask('toggle'));
    card?.addEventListener('click', (event) => {
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action) ask(action);
      else if (event.target === card) ask('resume'); // a tap outside the box
    });
    card?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        ask('resume');
      }
      if (event.key === 'Escape' || CARD_KEYS.includes(event.key)) event.stopPropagation();
    });
    frame.addEventListener(PAUSE_STATE, (event) => {
      const paused = Boolean(event.detail?.paused);
      button.setAttribute('aria-pressed', String(paused));
      button.setAttribute('aria-label', paused ? button.dataset.resume : button.dataset.pause);
      const sound = card?.querySelector('[data-action="sound"]');
      if (sound) sound.textContent = event.detail?.muted ? sound.dataset.off : sound.dataset.on;
      if (!card || card.hidden === !paused) return;
      for (const el of card.querySelectorAll('[data-action]')) el.hidden = el.dataset.action !== 'resume' && !event.detail.actions?.includes(el.dataset.action);
      card.hidden = !paused;
      (paused ? card.querySelector('[data-action="resume"]') : frame.querySelector('canvas'))?.focus({ preventScroll: true });
    });
  }
}
