// The Flash page inside a player frame: plays the movie of ?game=<Archive item> with Ruffle and tells the page around it
// (game-launcher.js) when the movie is ready or cannot play. A movie is code from someone else, so it gets no access to
// the page, opens no links and reaches only the addresses of the page's CSP.
import { swfUrl } from '../catalog/flash.js';

export const FLASH_READY = 'flash:ready';
export const FLASH_FAILED = 'flash:failed';

const TRIES = 3;

// Reads a whole movie. The Archive often cuts a transfer half way and its CORS address ignores ranges, so a cut movie
// starts again.
export async function download(url, fetch) {
  for (let left = TRIES - 1; ; left -= 1) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (left === 0) throw error;
    }
  }
}

export async function playFlash(win) {
  const tell = (message) => win.parent.postMessage(message, win.location.origin);
  const url = swfUrl(new URLSearchParams(win.location.search).get('game'));
  const ruffle = win.RufflePlayer?.newest?.();
  if (!url || !ruffle) return tell(FLASH_FAILED);
  try {
    const player = ruffle.createPlayer();
    player.addEventListener('loadeddata', () => tell(FLASH_READY), { once: true });
    win.addEventListener('focus', () => player.focus());
    win.document.body.append(player);
    // `base`: the other movies and data of a game sit next to its main movie, not next to this page.
    await player.ruffle().load({
      data: await download(url, win.fetch.bind(win)), swfFileName: url.split('/').at(-1), base: new URL('.', url).href, autoplay: 'on', unmuteOverlay: 'hidden', splashScreen: false, letterbox: 'on', backgroundColor: '#000000',
      warnOnUnsupportedContent: false, allowScriptAccess: false, allowNetworking: 'internal', openUrlMode: 'deny',
    });
  } catch {
    tell(FLASH_FAILED);
  }
}

// The launcher imports the two messages, so this file also ends up in app.js: only the Flash page itself plays.
if (typeof document !== 'undefined' && document.documentElement.dataset.page === 'flash') playFlash(window);
