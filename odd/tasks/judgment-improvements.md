# Improvements from the project judgment

Load times first, then phones, then repeated code. Branch `feat/judgment-improvements` from `main` (1c62c1c, v0.26.0).

## Specs

- **S1 Console games.** EmulatorJS 4.2.3 loads `cores/<core>-legacy-wasm.data` and `cores/reports/<core>.json` with our options; prefetch those, never the
  unused `<core>-wasm.data`. The unused files do not ship.
- **S2 Flash games.** The movie starts to download before ruffle.js has run. Pages with our own players preconnect to https://cors.archive.org.
- **S3 Start of our games.** With no data saving and no slow connection (`shouldPreload`), the files of the game are requested when the page is idle, also on touch.
  With data saving, opening the page still downloads nothing.
- **S4 Gift page.** gift-head.webp well under 771 kB with no visible loss.
- **S5 Pick screen while it loads.** The drawn pet shows until its 3D turn arrives; the turns weigh less.
- **S6 Kart Racer.** Neither the pick screen nor a race waits for the driver pictures: they come while the player chooses, and one that is late takes the place of the
  drawn driver when it arrives.
- **S7 Pick screen in small frames.** Name, pet, arrows and button are whole inside the frame at 844x390 (not fullscreen) and in a 358px frame.
- **S8 Back to the catalog.** Search and filters live in the address (`history.replaceState`, the parameters `readParams` knows). "Volver" goes back to them.
  A search with no match says so and offers to clear search and filters.
- **S9 Sound.** One mute for every game, kept once (the old choices are read once), and the switch is on every pause card.
- **S10 Phones.** Kart Racer's mute button and step tabs reach 44 CSS px to the finger. No canvas text that matters under about 11 CSS px on touch.
- **S11 Keyboard on the pick screen.** Left and right wrap around in every game, like the arrows on the screen.
- **S12 Repeated code.** One `toCanvas`, one `shownStrings`, one audio graph, one painter of a dressed 3D pet, one table of units; the card layouts of the old pick
  screens go; the pure drawing of pet-home/main.js moves to its own module. Nothing changes for the player.

## Tasks

- [x] T1 (S1, S2, S3, S4, S7, S8) Site, launcher and emulators: `src/assets`, `src/catalog`. Route: worker
- [x] T2 (S5, S6, S11) Pick screen and Kart Racer's start. Route: inline
- [x] T3 (S9, S10) Sound and sizes. Route: inline
- [x] T4 (S12) Repeated and unused code. Route: inline
- [x] T5 Check in the browser, measure again. Route: inline

## Log

- L1 (user, verbatim): "Aplica un juicio al proyecto, para ver puntos de mejora: Arquitectura (evitar codigo inecesario, repetitivo), Performance (mejora los tiempos de los
  juegos propios como en la carga de los emulados), ux/ui". Two blind judges: APPROVED, 14 improvements each.
- L2 (user, verbatim, to the list of improvements): "soluciona todos". Left out, as said in the list: the factories of characters and vehicles stay.
- L3 (measured before): Kart Racer 2166 kB and Paw Home 895 kB until the game runs; every game 60 fps with 0 to 3 ms of script a frame on a Mac.
- L4 (measured after, headless Chrome, gzip as on GitHub Pages, 4 Mbps and 100 ms, against 1c62c1c): Kart Racer from Play to the pick screen 3053 -> 359 ms and to a visible
  pet 3996 -> 635 ms; Paw Home to a visible pet 1290 -> 42 ms (Play after 1.5 s on the page); a Game Boy game from Play to running, cartridge ready, 8 Mbps:
  2864 and 2540 -> 1329 and 1173 ms. Flash: 4577 -> 4191 ms cold, within the noise of the Archive; the movie is asked for before ruffle.js runs.
  gift-head.webp 771 -> 401 kB, the five turns 2.4 -> 1.2 MB. No page errors in the ten games, and one mute works from every pause card.
- L5 (check that failed and what it changed): splitting pet-home/main.js lost three imports (`ROOMS`, `arcAt`, `missingFor`); the import test did not see `...NAME`
  nor draw.js, now it does. 753 dressed 3D pets drawn with the same canvas calls as before.
- L6 (not done): a real phone. The rule of 11 CSS px yields to at most a third more than the designed size, so in an upright frame of 358px small text stays near 6-7 px.
- L7 (user, verbatim): "publicalo", knowing that it goes straight to `main` past its protection rule.
