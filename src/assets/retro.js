// The console page inside a player frame: plays the cartridge of ?game=<Archive item> with EmulatorJS and tells the page
// around it (game-launcher.js) when the game starts or cannot play. EmulatorJS reads its options from window.EJS_*.
import { cartridge } from '../catalog/retro.js';
import { download, forget } from './download.js';
import { PLAYER_FAILED, PLAYER_READY, connect } from './player-messages.js';

const SAVE_EVERY_MS = 5000; // the emulator alone writes the battery save every five minutes, and Stop would lose it

export async function playRetro(win) {
  const { tell, play } = connect(win);
  const params = new URLSearchParams(win.location.search);
  const game = cartridge(params.get('game'));
  if (!game) return tell(PLAYER_FAILED);
  const doc = win.document;
  const loader = new URL(doc.body.dataset.emulator, doc.baseURI).href;
  const data = new URL('.', loader).href;
  // The page around it focuses this frame after Play; the emulator only hears the keyboard on its own element.
  win.addEventListener('focus', () => win.EJS_emulator?.elements?.parent?.focus());
  try {
    // The emulator and the cartridge travel together; the emulator then finds its files in the browser cache.
    for (const file of [`cores/${game.core}-legacy-wasm.data`, `cores/reports/${game.core}.json`, 'emulator.min.js', 'emulator.min.css', 'compression/extract7z.js']) win.fetch(data + file).catch(() => {});
    const rom = await download(game.url, win, (progress) => tell({ progress }));
    await play;
    // An error only shows as a text inside the emulator.
    const errors = new win.MutationObserver(() => {
      if (!doc.querySelector('#game .ejs_error_text')) return;
      errors.disconnect();
      forget(game.url, win);
      tell(PLAYER_FAILED);
    });
    errors.observe(doc.querySelector('#game'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    Object.assign(win, {
      EJS_player: '#game',
      EJS_pathtodata: data,
      EJS_core: game.core,
      EJS_forceLegacyCores: true, // the only engines we ship; it also takes the WebGL2 switch out of the emulator's menu
      EJS_controlScheme: game.system,
      EJS_gameName: params.get('game'), // names its saves
      EJS_gameUrl: new win.File([rom], `${params.get('game')}.${game.extension}`),
      EJS_language: params.get('lang') === 'es' ? 'es-ES' : 'en-US',
      EJS_disableAutoLang: false,
      EJS_startOnLoaded: true,
      EJS_backgroundColor: '#000000',
      // Our page has its own fullscreen button; the rest needs servers we do not use.
      EJS_Buttons: { netplay: false, cacheManager: false, fullscreen: false, exitEmulation: false, screenRecord: false },
      EJS_onGameStart: () => {
        errors.disconnect();
        // The emulator shows its touch controls after a touch on its own start button, which nobody presses here.
        const emulator = win.EJS_emulator;
        if (win.matchMedia('(pointer: coarse)').matches && emulator?.getSettingValue('virtual-gamepad') !== 'disabled') emulator?.toggleVirtualGamepad(true);
        setTimeout(() => emulator?.menu?.close()); // it opens over the game and its controls at the start
        win.setInterval(() => emulator?.gameManager?.saveSaveFiles(), SAVE_EVERY_MS);
        tell(PLAYER_READY);
      },
    });
    const script = doc.createElement('script');
    script.src = loader;
    script.addEventListener('error', () => tell(PLAYER_FAILED));
    doc.body.append(script);
  } catch {
    tell(PLAYER_FAILED);
  }
}

if (typeof document !== 'undefined') playRetro(window);
