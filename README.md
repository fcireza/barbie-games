# Barbie Games

A catalog of every Barbie video game, from the 1984 Commodore 64 game to today's mobile
apps, plus a static site where you can play the ones that run in the browser.

## How it works

1. **Collect** (`pnpm collect`): fetches public sources and writes `data/games.json`.
   - Wikipedia: [List of Barbie video games](https://en.wikipedia.org/wiki/List_of_Barbie_video_games)
   - Internet Archive: search API for Barbie software items
   - Wikidata: video games in the Barbie franchise
2. **Build** (`pnpm build`): generates the static site in `dist/` from `data/games.json`. The site lists only playable games (those with an in-browser emulator) and is published in Spanish (root) and English (`/en/`).
3. **Test** (`pnpm test`).

## Playing in the browser

This repository and the site **never host game files** (ROMs, ISOs, SWFs). A game is
playable only when the Internet Archive runs it with an in-browser emulator (Ruffle
for Flash, DOSBox, or console emulators); the site embeds
`https://archive.org/embed/<identifier>`, and the Archive serves the file. Archived
items without an emulator stay in `data/games.json` but are not listed on the site.

The home page features the *Barbie: Fairytopia* games first.

Some PC games, like *Barbie: Fairytopia Rainbow Adventure* (2006), are preserved only as
DVD images that need Windows, so they cannot run in the browser.

## Rainbow Paws

An original browser game ("Patitas del Arcoíris" in Spanish) lives at `/play/` and `/en/play/`.
You fly a fairy dog, either Barbie (white Maltese) or Lula (black-haired Maltese-like), left and right
to catch rainbow crystals falling from the sky and dodge storm clouds. Collect one crystal of each of the
7 colors to finish a level; there are 5 levels and 3 hearts. Each level has its own theme: Clover Meadow,
Sea of Clouds, Candy Sunset, Starry Night and Aurora Sky. Later levels add wind that pushes the dog
(and flips direction every few seconds) and crystals that bounce sideways off the walls. Controls: ← → or A/D (or hold the left/right
side of the screen), P or Esc to pause, Enter or a tap to continue.

The rules are a pure module (`src/game/logic.js`, tested in `test/game.test.js`); `src/game/main.js` draws
the dogs on a canvas and handles input. It uses no images, no third-party requests and no inline script
(the site CSP is `default-src 'self'`). It is not affiliated with Mattel and reuses no Fairytopia names,
characters, art or music. `pnpm build` copies every `.js` under `src/game/` (subfolders included) to `dist/game/`.

## Original games

Seven original games star Barbie and Lula, all drawn with canvas code (960x540, no images, no network). Each has a
Spanish page and an English page under `en/`.

| Game | Page |
| --- | --- |
| Rainbow Paws / Patitas del Arcoíris | `play/` |
| Cloud Glide / Vuelo entre Nubes | `play/cloud-glide/` |
| Color Workshop / Taller de Colores | `play/color-workshop/` |
| Rainbow Beat / Ritmo del Arcoíris | `play/rainbow-beat/` |
| Crystal Memory / Memoria de Cristales | `play/crystal-memory/` |
| Paw Valley / Valle de las Patitas | `play/paw-valley/` |
| Paw Wardrobe / Vestidor de Patitas | `play/paw-wardrobe/` |

The dogs share a look (bow, wings, collar, accessory) chosen in Paw Wardrobe and kept in `localStorage`
(`rainbow-paws-look-<dog>`); the chosen dog is kept under `rainbow-paws-dog`. `src/game/look.js` reads and
validates both, and `src/game/dog.js` draws the dog with that look in every game.

Folder convention: each game lives in `src/game/<slug>/{logic,main,strings}.js` with its tests in
`test/<slug>.test.js`. `src/game/registry.js` lists the six slugs; `src/site.js` builds both pages of each from its
`strings.js` and lists them on the home page after Rainbow Paws.

## Publishing

`.github/workflows/release.yml` runs on every push to `main`. It tests, picks the next version
from the Conventional Commits since the last `vX.Y.Z` tag (`feat` → minor; `fix`, `perf` or `revert` →
patch; `!` or `BREAKING CHANGE` → major; `docs`, `ci` or `chore` alone release nothing), then creates the
tag and a GitHub Release with generated notes and the built site as `barbie-games-site.zip`.

`.github/workflows/pages.yml` deploys `dist/` to GitHub Pages, but only when run by hand
(`workflow_dispatch`): on a private repository, Pages and branch protection need GitHub Pro. To deploy
on every push again, restore its `push` trigger and set **Pages → Source** to **GitHub Actions**.

Run `pnpm collect` and commit `data/games.json` to refresh the catalog.

## Requirements

Node.js 22 or newer and pnpm.
