# Game page redesign (follow-up of the header work)

Second feature on the same branch `feat/header-menu`: the page of a game (play pages of the original games and the
catalog game pages, es and en). Read until `## Log`.

## Specs

- **S1 Request.** Verbatim (L1): "ahora vamos a modificar la pagina del juego. 1. El Volver atras dejalo con flecha y
  "Voover" sin decoration y con un holder sobre el mismo. 2. el fav colocalo a la derecha del title del juego.3. la
  descripcion va antes del juego. 4. el juego debe permitr en desktop como mobile la pantalla completa, en mobile se
  coloca horizontal. 5. dentro del juego de forma transparente figura los controles en la oarte inferior". Answers,
  verbatim: controls → "Siempre visibles, muy tenues"; iPhone → "Pantalla completa simulada".
- **S2 Back link.** The back link reads "← Volver" (en: "← Back"), no underline, with a visible hover effect (and the
  same effect on keyboard focus). Same place as today; it still goes to the home page of the language.
- **S3 Favorite next to the title.** On game pages the favorite heart sits on the RIGHT of the game title, on the same
  row: the title takes the left, the heart is pushed to the far right of that row.
- **S4 Description first.** On the play pages of the original games the description and the controls text paragraphs
  that follow the game today move ABOVE the game frame (after the title row, before the rotate hint and the game). On
  catalog game pages the existing text/details that follow the players also come before the players. Order on every
  game page: back link, title row (title + heart), description/details, rotate hint, game.
- **S5 Fullscreen.** Every game (the 16:9 `.game-frame` of the original games and the 4:3 archive players) gets a
  fullscreen toggle button (icon button inside the game area, corner, with an accessible name "Pantalla completa" /
  "Salir de pantalla completa" and en equivalents, at least 44px to touch). Desktop and mobile. It uses the Fullscreen
  API when available and, on phones, asks the screen to lock to landscape (`screen.orientation.lock('landscape')`,
  errors ignored). Where the API is not available (iPhone Safari) it uses a SIMULATED fullscreen: the game container
  gets `position: fixed; inset: 0` over the viewport (z-index above the sticky header), page scroll locked, with the
  rotate hint shown while the phone is upright. Esc and the same button exit; leaving real fullscreen by any other
  means (the browser) also resets the button state. The game keeps its aspect ratio and fits the screen; canvas pointer
  input must keep working (no CSS rotation).
- **S6 Controls overlay.** Inside the game area, at the bottom, a translucent text strip shows the controls of the game
  ("Controles: …", the same text the page already has per game, es and en), always visible, very faint
  (low-opacity background, readable text with AA contrast against its own background token), `pointer-events: none` so
  it never blocks play. It is shown for the original games (they have a controls text); archive players have none.
  It is also shown in fullscreen.
- **S7 Quality.** Spanish and English; colours are tokens (test/theme.test.js); keyboard operable; reduced motion
  respected; README and the design system document the new page.

## Tasks

- [ ] T8 (S2, S3, S4) Back link, favorite beside the title, description before the game: markup (src/catalog/*) and CSS
  + tests. Commit: -
- [ ] T9 (S5, S6) Fullscreen button, simulated fullscreen fallback, controls overlay: client code + CSS + tests.
  Commit: -
- [ ] T10 (S7) README, design system and demo refresh. Commit: -

## Log

- L1 (user): "ahora vamos a modificar la pagina del juego. 1. El Volver atras dejalo con flecha y "Voover" sin decoration y con un holder sobre el mismo. 2. el fav colocalo a la derecha del title del juego.3. la descripcion va antes del juego. 4. el juego debe permitr en desktop como mobile la pantalla completa, en mobile se coloca horizontal. 5. dentro del juego de forma transparente figura los controles en la oarte inferior"
- L2 (user answers): controls always visible and very faint; iPhone gets a simulated fullscreen.
