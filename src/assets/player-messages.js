// What our own players (flash.js, retro.js) and the page around them (game-launcher.js) tell each other. A player greets,
// gets its game ready while the visitor reads the page, reporting { progress: percent }, and starts it when it is told to.
export const PLAYER_HELLO = 'player:hello';
export const PLAYER_PLAY = 'player:play';
export const PLAYER_READY = 'player:ready';
export const PLAYER_FAILED = 'player:failed';

// The player's side: tell() talks to the page around it, `play` resolves when that page says so.
export function connect(win) {
  const tell = (message) => win.parent.postMessage(message, win.location.origin);
  const play = new Promise((resolve) => {
    win.addEventListener('message', (event) => {
      if (event.source === win.parent && event.origin === win.location.origin && event.data === PLAYER_PLAY) resolve();
    });
  });
  tell(PLAYER_HELLO);
  return { tell, play };
}
