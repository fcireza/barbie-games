// How an original game starts on a phone. They are drawn 16:9, so they need the whole width of a phone on its side.
const PHONE = 500; // CSS px: no tablet has a shorter side this small

// 'turn': ask to turn the phone first; 'fullscreen': already sideways, use the whole screen; 'plain': start in the page.
export function startMode({ coarse, width, height }) {
  if (!coarse || Math.min(width, height) >= PHONE) return 'plain';
  return height > width ? 'turn' : 'fullscreen';
}

// Runs before the game loads and resolves when it may start. Going fullscreen presses the page's own button, inside
// the player's tap, as browsers ask.
export function prepareScreen(frame, win) {
  const card = frame.querySelector('.turn-card');
  const goFullscreen = () => { if (!frame.classList.contains('is-fullscreen')) frame.querySelector('.fs-toggle').click(); };
  const mode = startMode({ coarse: win.matchMedia('(pointer: coarse)').matches, width: win.innerWidth, height: win.innerHeight });
  if (!card || mode === 'plain' || frame.classList.contains('is-fullscreen')) return Promise.resolve();
  if (mode === 'fullscreen') {
    goFullscreen();
    return Promise.resolve();
  }
  const sideways = win.matchMedia('(orientation: landscape)');
  return new Promise((resolve) => {
    const done = (full) => {
      sideways.removeEventListener('change', turned);
      card.removeEventListener('click', pressed);
      card.hidden = true;
      if (full) goFullscreen();
      resolve();
    };
    const turned = () => { if (sideways.matches) done(true); };
    const pressed = (event) => {
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action) done(action === 'fullscreen');
    };
    sideways.addEventListener('change', turned);
    card.addEventListener('click', pressed);
    card.hidden = false;
    card.querySelector('[data-action]').focus({ preventScroll: true });
  });
}
