# Rainbow Paws: an original fairy-dog browser game

An original browser game in the "fly and collect rainbow crystals" genre, starring the
user's own dogs as playable characters, published as a page of the Barbie Games site.
Branch: feat/fairy-dogs-game. No Mattel names, characters, art or game files are used.

## Specs

- S1: "hace el juego en base al remake" — an original side-scrolling flying game inspired by the genre (a fairy flies through the sky collecting rainbow crystals), not a recreation of Barbie Fairytopia: Rainbow Adventure. No Fairytopia names, characters, story, art, music or levels.
- S2: "agrega como opciomes de personaje a perros. ejemplo mi Maltes llamada Barbie de pelo blanco, o Lula similar a una maltes perode pelo negro" — a character select screen with two playable dogs, each with small fairy wings: "Barbie", a white-haired Maltese, and "Lula", a Maltese-like dog with black hair. Both drawn with canvas code (no image files).
- S3: Gameplay (closest allowed to the original's mechanic: fly left or right to catch crystals): the dog flies LEFT/RIGHT along the lower sky (Left/Right arrows or A/D, and touch/hold on the left/right half on mobile); crystals in the 7 rainbow colors and dark storm clouds float down from the top; collecting a crystal adds points; a cloud costs one of 3 hearts; collecting one crystal of every color completes the level; 3 levels with rising fall speed; then a win screen. Game over at 0 hearts with restart. P or Esc pauses.
- S4: Bilingual like the site: Spanish page at `dist/play/` and English at `dist/en/play/`, each with the site's language switch and a back link; the home pages link to the game from the featured section.
- S5: Game rules live in a pure module tested with node:test (movement bounds, collision, scoring, hearts, level completion, level progression, win/game over). Rendering and input stay in a browser module.
- S6: Works under the site's CSP (`default-src 'self'`): external script only, no inline script, no third-party requests.
- S7: "hazlo en una nueva rama" — work on branch feat/fairy-dogs-game; pushing waits for the user's permission.

## Tasks

- T1 (S1-S6) game logic module + tests, canvas renderer with the two dogs, play pages and home links, README — worker — commit: ecfe35e (done)
- T2 (S2-S4, S6) browser check: headless Chrome screenshots of the character select and gameplay — inline — commit: n/a (done)
- T3 (S7) push branch — blocked on user permission — commit: n/a

## Log

- L1 (user): "hace el juego en base al remake, y agrega como opciomes de personaje a perros. ejemplo mi Maltes llamada Barbie de pelo blanco, o Lula similar a una maltes perode pelo negro.. hazlo en una nueva rama yo me viy a descansae asi que pide los permisos" then "sigue".
- L2 (decision): a remake of the specific Mattel game is declined (earlier, L10 of barbie-games.md); this is an original game in the genre with the user's own dogs as characters. Name: "Patitas del Arcoíris" (es) / "Rainbow Paws" (en).
- L3 (user): "si es posible me gustaria.lo mas parecido a ese juego. lo mas fiel posible". Decision: the game mechanic (fly left/right to catch magic crystals, per Mattel's product description of the DVD game) is generic and adopted; the original's characters, names, art, scenery, levels and music are not recreated. S3 rewritten; T1 worker informed mid-run.
- L4 (evidence): worker built T1 (22 logic tests). Two existing site tests were updated by the parent for S4 (file list now includes play/ pages; link pattern allows play/ and game/main.js). Browser check (puppeteer-core + Chrome, scratch dir /tmp/rp-check): select screen es/en renders Barbie (white) and Lula (black); Enter after ArrowRight starts with Lula; holding ArrowLeft moves her; P pauses; home links to play/. Found and fixed: the dog was clamped by its 30px hitbox and the drawing with wings was cut at the edges; added DOG_EDGE_MARGIN=64 (RED: missing export, GREEN 49/49). Only console error: 404 favicon.ico (site has none).
