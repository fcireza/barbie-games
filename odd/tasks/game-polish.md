# Polish the original games, one by one, with the game skills

Fourth feature on the Patitas Pixel site. Branch `feat/game-polish` from main (79cb0eb). One game per task; each task is
reviewed by the user before the next starts. Read until `## Log`.

## Specs

- **S1 Request.** Verbatim (L1): "apligñca las skills de game para mejorar los juegos propios, vamos uno a unis".
- **S2 Method.** For each original game, in this order: Patitas del Arcoíris (`src/game/main.js`), Vuelo entre Nubes,
  Taller de Colores, Ritmo del Arcoíris, Memoria de Cristales, Valle de las Patitas, Vestidor de Patitas. A worker opens
  the relevant skills from `/Users/federico/.agents/skills/<name>/SKILL.md` (always `game-feel`; plus the ones that fit
  the game: `input-systems`, `game-ui-ux`, `performance-optimization`, `game-visuals`, `audio-design`, and the genre
  skill: `platformer`, `puzzle`, `rpg`...), audits the game against them, picks the few changes with the best effect on
  how it plays and feels, and implements them. Bounded: about 300 authored lines per game, in reviewable commits.
- **S3 Shared helpers.** Reusable, pure helpers live in `src/game/feel.js` (created by the first task, reused by the
  rest): easing functions, a trauma-based shake (`shakeOffset(trauma, t)` and decay), a hit-stop timer, a
  `reducedMotion()` check. Unit tests in `test/feel.test.js`. Games import them; no engine, no new dependencies.
- **S4 Hard rules.** (a) Existing game logic keeps passing its tests (`logic.js` tests pin state and names such as
  `paused`; add cases, do not rewrite them). (b) Nothing that flashes or shakes runs under
  `prefers-reduced-motion: reduce` (shake, flashes, big squash). (c) The page contract is unchanged: the `#game`
  container, `bindPause`/`sync`, the `data-strings` JSON, fullscreen, the poster launcher and the controls strip keep
  working. (d) New texts go to the game's own `strings.js` in es and en. (e) Pure rules are tested first; drawing and
  DOM wiring are checked by the parent in a real Chrome. (f) No new asset files unless the game needs them, and the CSP
  (`default-src 'self'`) holds: no inline scripts, no `data:` images.
- **S5 Per game report.** The worker lists what it changed, which skill each change came from, the measured effect
  where measurable (for example gradients created per frame before and after), what it left out, and any risk.
- **S6 Chrome outside the canvas on small frames** (L7). On small screens the pause and fullscreen buttons and the controls
  strip no longer sit over the game. The game frame becomes a column: a 44 px bar on top with the buttons (right aligned),
  the game (16:9 canvas, or the 4:3 emulator) in the middle, the controls strip below it as normal text (still one line,
  still faint, still hidden while the poster shows). On large screens, and in fullscreen (real or simulated), the current
  overlay layout stays. The size maths includes the extra height so the whole frame still fits `--game-room`. The games'
  top-right HUD reserve (`measureReserve`) only counts buttons that actually overlap the canvas, so it is 0 when the
  buttons are in the bar. Emulator players get the same bar (Detener on the left, fullscreen on the right).
- **S7 Mobile adaptation** (L9). A phone has no keyboard. Every original game must be fully playable with touch alone,
  and no text on a phone may ask for a key. (a) Shared `src/game/input-mode.js` (`createInputMode(document)`,
  `hintFor`): touch is on for a coarse pointer and follows the player (touch or pen press = touch, key press or mouse
  press = keyboard). A string table may hold `<key>Touch` next to `<key>`; on touch the game shows the touch variant.
  (b) Every on-canvas prompt that names Enter, Space, Esc, P, E, M, arrows, WASD or letters gets a touch variant
  ("Tocá para empezar", "Tocá para seguir") and the game shows it through the input mode. (c) No dead ends on touch:
  Color Workshop needs a way to change the pup, Rainbow Beat needs a Back button from the songs to the dog select.
  (d) Touch targets of the canvas buttons are at least 44 CSS px at the current scale (Rainbow Beat mute and result
  buttons are about 14 and 21 CSS px; Color Workshop already has `touchSize`); the mute button shows on every screen.
  (e) Rainbow Beat lanes are wide enough to hit with a thumb (now about 33 CSS px on a phone). (f) The page-level
  controls text above the game and the strip keep working on desktop; on touch they use the touch wording when the
  game's string table has one. Wardrobe already works with DOM controls.
- **S8 Page-level touch wording** (L15). The paragraph "Controles: ..." above each game and the controls strip inside the
  frame are server-rendered. Each original game gets a `controlsTouch` string (es and en, no key names) next to
  `controls`. The page renders both variants and CSS shows the touch one when the primary pointer is coarse
  (`@media (pointer: coarse)`), the key one otherwise; no JS. The strip keeps its one-line ellipsis. The Wardrobe text
  already works for touch.

## Tasks

- [x] T16 Patitas del Arcoíris (also creates `src/game/feel.js` and `test/feel.test.js`). Commit: b87e0c6, 2320645
- [x] T16b HUD safe area: the page buttons no longer cover the HUD (`src/game/safe-area.js`, reused by the next games). Commit: 4b1887b
- [x] T17 Vuelo entre Nubes. Commit: 7247414
- [x] T18 Taller de Colores. Commit: 34ed8f0
- [x] T19 Ritmo del Arcoíris. Commit: ab84423
- [x] T20 Memoria de Cristales. Commit: 756bb29
- [x] T21 Valle de las Patitas. Commit: 13c1b11
- [x] T22 Vestidor de Patitas. Commit: 772b169
- [x] T23 Chrome outside the canvas on small frames (S6). Commit: 5c45658
- [x] T24 Shared input mode (`src/game/input-mode.js`, `test/input-mode.test.js`). Commit: 4eb0b18
- [x] T25 Rainbow Beat: Back button, bigger mute/result buttons, wider lanes, touch wording. Commit: 47e1753
- [x] T26 Color Workshop (change pup) and Paw Valley (touch wording). Commit: 06a4bdc
- [x] T27 Rainbow Paws, Cloud Glide, Crystal Memory (touch wording). Commit: 9abd70a + 31b5e4b
- [x] T28 Page-level controls text and strip with a touch variant (S7f). Commit: 36d3ab2

## Log

- L1 (user): "apligñca las skills de game para mejorar los juegos propios, vamos uno a unis"
- L2 (evidence): src/game/main.js (Rainbow Paws) is 551 lines with a 170-line logic.js; no shake, hit-stop or easing exists;
  gradients are created inside the draw functions each frame (main.js:126,157,164,178,309,400,413,433; dog.js:37-222);
  only paw-wardrobe handles reduced motion; seven independent rAF loops, no shared game loop.
- L3 (T16 verification): headless Chrome via CDP, no console errors. Rainbow Paws now has hit/catch feedback (shake only on hit, 55 ms hit-stop, squash, floating +10, sparkle burst, smooth invulnerability pulse), a 8 px forgiving catch radius for crystals only, keys released on visibilitychange, reduced-motion handling, and cached sprites for glows/clouds/HUD dots: radial gradients per frame 67 -> 22 (counted with a mock context, not frame time). Left out on purpose: a dog pose cache (about 12 MB for Barbie, 48 MB for Milo) and touch-drag steering (it would contradict the controls text).
- L4 (T16b finding): the pause and fullscreen buttons covered 'Puntos' in the HUD (and the select-screen title on phones). Fixed with `measureReserve`; verified at 1280x800, 844x390 and 390x844. The controls strip (0.8rem, fixed in CSS px) looks large over a small landscape frame and covers the dog's feet: a candidate for a later pass, it belongs to the page, not to a game.
- L5 (verification, T17-T22): headless Chrome via CDP on a clean worktree build of the committed code, no console errors. Seen working: Cloud Glide HUD and select title clear of the page buttons; Color Workshop wrong-mix hint ("Sobró 1 × Rojo"); Wardrobe caption chip, checkmarks, focus kept after swapping the character, save and reset messages; Crystal Memory cursor, flip and HUD; Paw Valley "E / Enter: hablar" prompt and HUD. NOT exercised: Rainbow Beat hit feedback and every sound (needs a listen), Paw Valley help celebration, Crystal Memory match/streak effects, real touch input, reduced-motion paths by eye.
- L6 (new finding, open): the page strip and buttons still sit over game content on small frames. (a) Portrait phone: the top-right card of the Crystal Memory board is partly under the pause/fullscreen buttons. (b) Landscape phone: the bottom row of that board and the game's own bottom hints sit under the controls strip. Games reserve the top-right for text (safe-area.js) but not the bottom strip or board cells. Options: a bottom reserve in each game, or lay the buttons and the strip out of the canvas on small frames (a flex column frame; changes the --game-room sizing).
- L7 (user, after the report): chose "sacar botones y franja del lienzo en pantallas chicas" ("si vamos con esa").
- L8 (T23 verification): headless Chrome via CDP. Portrait phone 390x844: Crystal Memory frame 480-750 of 844, buttons in the bar above the canvas, strip below, nothing over the board. Landscape 844x390: frame 70-369 of 390. Desktop 1280x800 unchanged (buttons over the canvas). Simulated fullscreen on the phone returns to the overlay layout. Emulator player on a phone: iframe 358x269 with the fullscreen button in a bar above it. Cost: in landscape the game is smaller (canvas about 396x223 instead of about 540x304) because the bar and strip now take height; fullscreen is the way to play big on a phone. The emulator's fullscreen button sits alone in its bar with no background, a little detached from the player.
- L9 (user): "adaptame los juegos a mobile. por ejemplo algunos me piden enter pero no lo tengo el teclado"
- L10 (audit, explore): all games already accept tap on cards and tap-anywhere to continue; the real gaps are Color Workshop change-pup (Esc only), Rainbow Beat back from songs (Esc only), tiny Rainbow Beat mute (14 CSS px) and result buttons (21 CSS px), lanes of about 33 CSS px, and many on-canvas hints that name Enter/Esc/E/P (worst: Paw Valley "Enter to start", "E / Enter: talk").
- L11 (verification, T24-T27): headless Chrome via CDP with touch emulation (pointer: coarse true) at 844x390. Touch wording shows ("Tocá una tarjeta para empezar", "Tocá una perrita para empezar", "Tocá quien va a bailar"). Tapping a card starts Rainbow Beat, Color Workshop, Paw Valley, Crystal Memory, Rainbow Paws and Cloud Glide with no keyboard. Rainbow Beat: tap card -> songs screen with a '← Volver' button -> tap it -> dog select. Color Workshop shows 'Cambiar de perrita' and no 1/2/3 key badges on touch.
- L12 (a real bug found only by running it): T27's commit 9abd70a broke Rainbow Paws (empty frame, 'input.hint is not a function' on every frame) because `const input = createInputMode(...)` in start() was shadowed by `const input = {...}` (the key state) in the frame function. Fixed by renaming to `inputMode`; guarded by a test that no game redeclares the variable that holds its input mode. All 437+ unit tests had passed with the bug present: the DOM wiring has no harness.
- L13 (harness lesson): with touch emulation a tap outside the visible viewport is silently lost; on a landscape phone the game sits below the description, so scroll it into view before tapping, and wait until the poster is really gone. Several early 'taps do nothing' readings were my own taps landing on the poster button.
- L14 (open): the page text above the game and the controls strip are server-rendered and still name keys on a phone ('Controles: D F J K o ←↓↑→, o tocá un carril. M silencia el sonido...'). Not changed by T24-T27.
- L15 (user): "si" to "adapto tambien el texto de arriba y la franja, y despues hago el merge a main con push".
- L16 (T28 verification): Chrome via CDP. Desktop: key variant displayed, touch variant display:none, in the paragraph and in the strip. Phone with touch emulation (pointer: coarse true): touch variant displayed, key variant display:none, es and en. The strip is display:none while the poster shows (measured by computed display, not innerText). The worker did not see its new tests fail first.
