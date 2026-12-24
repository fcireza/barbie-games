// Start screen of the games: Play imports the game module (data-game-module) and the poster goes away once the
// first frame is drawn. Thin DOM wiring (the rules are in launcher-state.js, the markup in site.test.js).
import { PLAYER_FAILED, PLAYER_HELLO, PLAYER_PLAY, PLAYER_READY } from './player-messages.js';
import { prepareScreen } from './turn-card.js';
import { GIVE_UP_MS, SLOW_MS, nextState, shouldPreload } from './launcher-state.js';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const FADE_MS = 300;
const IDLE_MS = 1000; // Safari has no requestIdleCallback
const CONTROLS_MS = 8000; // the controls strip over a game steps aside after this long; the pause card has them too

// A catalog player (figure.player): start() sets the iframe src from data-src, the poster stays over it until the iframe
// fires load, then fades out; Stop clears the src and brings the poster back. Cross-origin failures cannot be detected,
// so there is no error path, only the slow-load hint after SLOW_MS. Returns { start(byUser), prepare(), halt(), active() }; only the user's
// own start moves the focus. `players` are all the players of the page: one runs at a time.
function initPlayer(figure, win, players) {
  const poster = figure.querySelector(':scope > .player-poster');
  const iframe = figure.querySelector(':scope > iframe[data-src]');
  const stop = figure.querySelector(':scope > .player-stop');
  if (!poster || !iframe || !stop) return null;
  const play = poster.querySelector('.poster-play');
  const status = poster.querySelector('.poster-status');
  const slow = poster.querySelector('.poster-slow');
  const open = poster.querySelector('.poster-open');
  const bar = poster.querySelector('.poster-progress');
  let state = 'idle';
  let slowTimer = 0;
  let giveUpTimer = 0;
  let fadeTimer = 0;
  let started = false; // once started or stopped by hand, it never starts by itself again
  let takeFocus = false;

  const send = (event) => {
    state = nextState(state, event);
    poster.dataset.state = state;
    poster.setAttribute('aria-busy', String(state === 'loading'));
    play.hidden = state !== 'idle';
    status.textContent = state === 'loading' ? poster.dataset.loading : '';
    stop.hidden = state === 'idle';
    if (state !== 'loading') {
      win.clearTimeout(slowTimer);
      win.clearTimeout(giveUpTimer);
      slow.hidden = true;
      open.hidden = true;
    }
    showProgress();
  };

  // How much of the game has arrived. The percent is drawn from an attribute, so a screen reader is not told every step.
  const showProgress = () => {
    const known = state === 'loading' && progress > 0;
    for (const el of [status, bar]) {
      if (known) el?.setAttribute('data-percent', progress);
      else el?.removeAttribute('data-percent');
    }
    if (bar) bar.firstElementChild.style.width = known ? `${progress}%` : '';
  };

  const start = (byUser) => {
    const others = players.filter((p) => p !== player && p.active());
    if (state !== 'idle' || (!byUser && (started || others.length > 0))) return;
    for (const other of others) other.halt();
    started = true;
    takeFocus = byUser;
    win.clearTimeout(fadeTimer);
    send('play');
    poster.hidden = false;
    if (!frame) load();
    else if (frame === 'greeted') tellPlay();
    slowTimer = win.setTimeout(() => {
      slow.hidden = false;
      open.hidden = false;
    }, SLOW_MS);
    if (frame === 'failed') useFallback();
    else if (ownPlayer) waitForNews();
  };
  play.addEventListener('click', () => start(true));

  const ready = () => {
    if (state !== 'loading') return;
    send('loaded');
    const calm = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    fadeTimer = win.setTimeout(() => { poster.hidden = true; }, calm ? 0 : FADE_MS);
    if (takeFocus) iframe.focus();
  };
  // Our own players (data-fallback) load long before their game: they greet, get it ready, start it when told to and say
  // when it runs. If it cannot play, the Archive's player takes its place.
  const { fallback } = iframe.dataset;
  let ownPlayer = false;
  let frame = ''; // the page in the iframe: '' none, 'loading', and for our own players 'greeted' or 'failed'
  let progress = 0;
  const load = () => {
    ownPlayer = Boolean(fallback);
    frame = 'loading';
    progress = 0;
    iframe.src = iframe.dataset.src;
  };
  const waitForNews = () => {
    win.clearTimeout(giveUpTimer);
    giveUpTimer = win.setTimeout(useFallback, GIVE_UP_MS);
  };
  const tellPlay = () => iframe.contentWindow.postMessage(PLAYER_PLAY, win.location.origin);
  const useFallback = () => {
    ownPlayer = false;
    iframe.src = fallback;
  };
  iframe.addEventListener('load', () => { if (!ownPlayer) ready(); });
  if (fallback) {
    win.addEventListener('message', (event) => {
      if (!ownPlayer || !frame || state === 'running' || event.source !== iframe.contentWindow || event.origin !== win.location.origin) return;
      if (event.data === PLAYER_READY) ready();
      else if (event.data === PLAYER_HELLO) {
        frame = 'greeted';
        if (state === 'loading') tellPlay();
      } else if (event.data === PLAYER_FAILED) {
        frame = 'failed';
        win.clearTimeout(giveUpTimer);
        if (state === 'loading') useFallback();
      } else if (Number.isFinite(event.data?.progress)) {
        progress = event.data.progress;
        if (state === 'loading') waitForNews();
        showProgress();
      }
    });
  }

  const halt = () => {
    win.clearTimeout(fadeTimer);
    iframe.removeAttribute('src');
    frame = '';
    progress = 0;
    send('stop');
    poster.hidden = false;
  };
  stop.addEventListener('click', () => {
    halt();
    play.focus();
  });
  // Gets the game ready without showing or starting anything. The Archive's player cannot: loading it is starting it.
  const prepare = () => {
    if (!fallback) start(false);
    else if (!frame && !started) load();
  };
  const player = { start, prepare, halt, active: () => state !== 'idle' };
  return player;
}

// Almost all the wait is the Archive sending the game, or its own page, so the first player of a page gets ready when it
// comes near the screen, while the visitor reads.
function preloadPlayer(figure, player, win) {
  if (!player || typeof win.IntersectionObserver !== 'function' || !shouldPreload(win.navigator.connection)) return;
  const observer = new win.IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    player.prepare();
  }, { rootMargin: '50% 0px' });
  observer.observe(figure);
}

export function initGameLauncher(doc) {
  const players = [];
  [...doc.querySelectorAll('figure.player')].forEach((figure, i) => {
    const player = initPlayer(figure, doc.defaultView, players);
    if (player) players.push(player);
    if (i === 0) preloadPlayer(figure, player, doc.defaultView);
  });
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

  // The files of the game (data-game-preload, written by the build) are requested together, so the import does not discover
  // them one level at a time: once the page is idle, or when the player reaches for Play. With data saving or a slow
  // network, only the latter, and opening the page downloads nothing.
  let requested = false;
  const preload = () => {
    if (requested) return;
    requested = true;
    for (const href of frame.dataset.gamePreload?.split(' ') ?? []) {
      doc.head.append(Object.assign(doc.createElement('link'), { rel: 'modulepreload', href }));
    }
  };
  button.addEventListener('pointerenter', preload);
  button.addEventListener('focus', preload);
  const win = doc.defaultView;
  if (shouldPreload(win.navigator.connection)) {
    const whenIdle = () => (win.requestIdleCallback ? win.requestIdleCallback(preload) : win.setTimeout(preload, IDLE_MS));
    if (doc.readyState === 'complete') whenIdle();
    else win.addEventListener('load', whenIdle, { once: true });
  }

  async function load() {
    preload(); // a click can come with no pointerenter or focus before it (assistive technology)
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
    doc.defaultView.setTimeout(() => frame.querySelector('.game-controls')?.classList.add('is-read'), CONTROLS_MS);
  }

  let asking = false; // the turn card is open
  button.addEventListener('click', async () => {
    if (asking) return;
    // The hashed files of an old page are gone after a deploy, and browsers remember a failed import: a fresh page fixes both.
    if (state === 'error') {
      doc.defaultView.location.reload();
      return;
    }
    asking = true;
    preload();
    await prepareScreen(frame, doc.defaultView);
    asking = false;
    const before = state;
    send('play');
    if (state === 'loading' && before !== 'loading') load();
  });
}
