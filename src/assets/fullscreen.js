// Fullscreen toggle of every game (S5). Pure decisions first (unit-tested), then the page wiring.
// Native: the Fullscreen API on the container (the .game-frame or the figure.player), so the button stays visible.
// Simulated (iPhone Safari has no element fullscreen): the container is fixed over the viewport by CSS (.is-fullscreen)
// and the page scroll is locked (html.fs-lock). Never rotates with CSS: the canvas pointer mapping must stay true.

export const chooseMode = ({ hasApi }) => (hasApi ? 'native' : 'simulated');
// S6: one Esc = one action. In simulated fullscreen Esc only exits it; the game's own Esc/pause never sees it.
export const shouldSwallowEscape = ({ key, mode, active }) => key === 'Escape' && mode === 'simulated' && Boolean(active);
export const shouldLockOrientation = ({ coarse, canLock }) => Boolean(coarse && canLock);

const requestOf = (el) => el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
const exitOf = (doc) => (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.bind(doc);
const currentOf = (doc) => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
const ignore = () => {};

// `onChange` runs after every enter or exit (app.js measures the game offset again there).
export function initFullscreen(doc, win, onChange = ignore) {
  const root = doc.documentElement;
  let active = null; // the container in fullscreen, real or simulated
  let mode = null;

  const orientation = win.screen?.orientation;
  const lock = () => {
    const coarse = win.matchMedia?.('(pointer: coarse)').matches;
    if (!shouldLockOrientation({ coarse, canLock: typeof orientation?.lock === 'function' })) return;
    try {
      Promise.resolve(orientation.lock('landscape')).catch(ignore);
    } catch {
      // not allowed here: the phone keeps its orientation
    }
  };
  const unlock = () => {
    try {
      orientation?.unlock?.();
    } catch {
      // nothing was locked
    }
  };

  function show(container, on) {
    container.classList.toggle('is-fullscreen', on);
    root.classList.toggle('fs-lock', on && mode === 'simulated');
    const button = container.querySelector(':scope > .fs-toggle');
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? button.dataset.exit : button.dataset.enter);
    active = on ? container : null;
    if (!on) mode = null;
    onChange();
  }

  function enter(container) {
    const request = requestOf(container);
    mode = chooseMode({ hasApi: Boolean(request) });
    if (mode === 'simulated') return show(container, true);
    // The state follows the fullscreenchange event. A refused request (the phone was turned with no tap) fills the window instead.
    Promise.resolve(request()).then(lock, () => {
      mode = 'simulated';
      show(container, true);
    });
  }

  function exit() {
    if (mode === 'native') Promise.resolve(exitOf(doc)?.()).catch(ignore);
    else if (active) show(active, false);
  }

  // Real fullscreen changed, by our button, Esc or the browser UI: the button state follows the document.
  function sync() {
    const el = currentOf(doc);
    if (active && el !== active) {
      show(active, false);
      unlock();
    }
    if (el?.querySelector?.(':scope > .fs-toggle')) show(el, true);
  }

  doc.addEventListener('click', (event) => {
    const button = event.target.closest?.('.fs-toggle');
    if (!button) return;
    const container = button.parentElement;
    if (active === container) exit();
    else enter(container);
  });
  doc.addEventListener('fullscreenchange', sync);
  doc.addEventListener('webkitfullscreenchange', sync);
  // Capture phase: runs before the game's own keydown handlers.
  doc.addEventListener(
    'keydown',
    (event) => {
      if (!shouldSwallowEscape({ key: event.key, mode, active })) return;
      exit();
      event.stopImmediatePropagation();
    },
    true,
  );
}
