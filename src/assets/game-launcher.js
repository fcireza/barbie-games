// Start screen of the original games: Play imports the game module (data-game-module) and the poster goes away once the
// first frame is drawn. Thin DOM wiring with no test harness (the rules are in launcher-state.js, the markup in site.test.js).
import { nextState } from './launcher-state.js';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

export function initGameLauncher(doc) {
  const frame = doc.getElementById('game');
  const poster = frame?.querySelector('.game-poster');
  const path = frame?.dataset.gameModule;
  if (!poster || !path) return;
  const button = poster.querySelector('.poster-play');
  const status = poster.querySelector('.poster-status');
  let state = 'idle';

  const send = (event) => {
    state = nextState(state, event);
    poster.dataset.state = state;
    poster.setAttribute('aria-busy', String(state === 'loading'));
    button.hidden = state === 'loading';
    status.textContent = state === 'loading' ? poster.dataset.loading : state === 'error' ? poster.dataset.loadError : '';
    button.textContent = state === 'error' ? poster.dataset.retry : poster.dataset.play;
    if (state === 'error') button.focus();
  };

  async function load() {
    try {
      await import(new URL(path, doc.baseURI).href);
      await nextFrame();
      await nextFrame();
    } catch {
      send('failed');
      return;
    }
    send('loaded');
    poster.remove();
    frame.querySelector('canvas')?.focus();
  }

  button.addEventListener('click', () => {
    const before = state;
    send(state === 'error' ? 'retry' : 'play');
    if (state === 'loading' && before !== 'loading') load();
  });
}
