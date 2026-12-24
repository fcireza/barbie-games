// The Flash page inside a player frame: plays the movie of ?game=<Archive item> with Ruffle and tells the page around it
// (game-launcher.js) when the movie is ready or cannot play. A movie is code from someone else, so it gets no access to
// the page, opens no links and reaches only the addresses of the page's CSP.
import { swfUrl } from '../catalog/flash.js';
import { download, forget } from './download.js';
import { PLAYER_FAILED, PLAYER_READY, connect } from './player-messages.js';

// ruffle.js runs after this script, so that the movie is asked for first.
const ruffleOf = (win) => new Promise((resolve) => {
  const now = () => resolve(win.RufflePlayer?.newest?.());
  const script = win.document.getElementById?.('ruffle');
  if (!script || win.RufflePlayer?.newest) return now();
  script.addEventListener('load', now);
  script.addEventListener('error', () => resolve(null));
});

export async function playFlash(win) {
  const { tell, play } = connect(win);
  const url = swfUrl(new URLSearchParams(win.location.search).get('game'));
  if (!url) return tell(PLAYER_FAILED);
  const movie = download(url, win, (progress) => tell({ progress }));
  movie.catch(() => {}); // awaited below, once Ruffle is ready
  const ruffle = await ruffleOf(win);
  if (!ruffle) return tell(PLAYER_FAILED);
  try {
    const data = await movie;
    await play;
    const player = ruffle.createPlayer();
    player.addEventListener('loadeddata', () => tell(PLAYER_READY), { once: true });
    win.addEventListener('focus', () => player.focus());
    win.document.body.append(player);
    // `base`: the other movies and data of a game sit next to its main movie, not next to this page.
    await player.ruffle().load({
      data, swfFileName: decodeURIComponent(url.split('/').at(-1)), base: new URL('.', url).href, autoplay: 'on', unmuteOverlay: 'hidden', splashScreen: false, letterbox: 'on', backgroundColor: '#000000',
      warnOnUnsupportedContent: false, allowScriptAccess: false, allowNetworking: 'internal', openUrlMode: 'deny',
    });
  } catch {
    forget(url, win);
    tell(PLAYER_FAILED);
  }
}

if (typeof document !== 'undefined') playFlash(window);
