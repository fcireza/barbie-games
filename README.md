# Patitas Pixel

A catalog of every Barbie video game, from the 1984 Commodore 64 game to today's mobile
apps, plus a static site where you can play the ones that run in the browser.

Play it at **<https://fcireza.github.io/patitas-pixel/>**, or scan the code:

<img src="design/site-identity/qr-patitas-pixel.png" alt="QR code that opens https://fcireza.github.io/patitas-pixel/" width="200">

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

## Browsing the site

Every page has a sticky header: on desktop (641px wide and up) one row with the site title on the left, one centered search control
(a text box joined to a magnifier button) and the burger button on the right; on phones two rows, the title with the burger and the search below. The burger opens a menu card with an overlay (close it with its button, the
overlay or Escape). On the home page the menu holds the filters, which apply as you change them: category (All,
Original games, Internet Archive catalog), platform, console, decade and a **Favorites only** switch that combines with the
rest. Console (`src/catalog/consoles.js`) is where a game is played here, taken from its
emulator; platform matches every system the title was sold for. On every page it also holds the theme (three icon buttons at the bottom). Its header holds the **ESP | ENG** language switcher, left of the close button. The header with the search stays pinned at the top while the page scrolls; scrolling down leaves only the search (the title and the burger slide away), scrolling up or returning to the top brings them back, and an open menu keeps the full header. On phones the title, the burger and the search shrink as soon as the page is scrolled and return to full size at the top. The search filters as you
type on the home page; from any other page it opens the home page with `?q=…`, and the home page also reads
`?cat=`, `?platform=`, `?console=` (`gb`, `gba`, `genesis`, `pc`…), `?decade=` and `?fav=1`. The home page keeps its own address in step with those
parameters, the "Volver" link of a game page goes back to it as it was left, and a search with no match offers to clear search and filters. The home page groups the games: originals ("Propios" / "Originals") first, with one large lead game (`LEAD` in `src/catalog/facade.js`) and large covers, then the Fairytopia games, then the rest of the catalog ("Juegos de Barbie" / "Barbie games"); a group hides when none of its cards matches, and a filtered result shows every match as a compact card. Each game appears once, as
the same card: a cover (the Internet Archive thumbnail of its playable item, or a gameplay shot of an original game
from `src/assets/covers/`), its title, a meta line and a heart. The site's CSP allows images from `https://archive.org`
for those thumbnails.

Favorites need no login: the heart keeps the game's id in the browser's `localStorage` (`barbie-games-favorites`,
validated when read). If the browser blocks storage, hearts still work on the current page and a notice says favorites
can't be saved.

The menu also has the theme as three icon buttons: Light (sun), Dark (moon) or Reading (open book, a warm sepia palette; the typeface, text size and line spacing are the same in every theme). Until you choose,
the site follows the system's light or dark preference; your choice is kept in `localStorage` (`barbie-games-theme`)
and applied before the first paint by `src/assets/theme-init.js`. Every palette meets WCAG AA contrast, checked in
`test/theme.test.js`.

While you play, the game uses the largest 16:9 box (original games) or 4:3 box (Internet Archive player) that fits the
screen width and the height left below the header, so it never makes the page scroll sideways; on a narrow portrait
screen a hint suggests turning the phone for a bigger game. Every game has a fullscreen button in its top-right corner
(`src/assets/fullscreen.js`): it uses the Fullscreen API on the game container and, on phones, locks the screen to
landscape; where the API is missing (iPhone Safari) it simulates fullscreen with a fixed, scroll-locking container (no
CSS rotation, so canvas input stays exact). Esc or the same button exit. The original games also show their controls
text as a faint, click-through strip at the bottom of the game, in fullscreen too. Original game pages also have a pause button next to the fullscreen one (`src/assets/pause-button.js`): it asks the game to pause or resume through the `game:pause-request` event and shows the state the game reports with `game:pause-state` (shared helper `src/game/pause.js`). Each original game opens on a start screen (cover, title and a Play button, `src/assets/game-launcher.js`): its module is imported only after the click, with a loading state, and a failed import offers Retry. Catalog (Internet Archive) players start the same way: the first emulator of a page gets ready when it comes near the screen (not with data saving on or a slow connection; the others wait for Play). The Archive's player also shows itself then, because it has its own start button; ours wait for Play; it loads under a blurred-cover loading scene that fades out when the frame loads (with a slow-load hint and an archive.org link after 20 seconds), and a Stop button unloads it and brings the poster back. Each original game also has a `controlsTouch` string without key names: the paragraph and the strip render both wordings (`for-keys`, `for-touch`) and CSS shows the touch one when the primary pointer is coarse (`@media (pointer: coarse)`), with no JS and the inactive one `display: none`. On screens narrower than 901px or shorter than 521px (and outside fullscreen) the pause and fullscreen buttons sit in a 44px bar above the game and the controls strip below it, so nothing covers the canvas; on larger screens and in fullscreen they stay an overlay. The stylesheet is mobile-first: phone rules first, larger
layouts through `min-width` breakpoints. The filter rules live
in `src/assets/filters.js` and the favorites rules in `src/assets/favorites.js`, both pure modules tested with
`node:test`.

## The gift page

`/regalo/` (Spanish only, `src/catalog/gift.js`) is the way into the site: a wrapped gift that opens by itself when the right key is
typed (it shows as asterisks), and then goes to the games. Every other page, the players included, loads `src/assets/gift-gate.js`, which sends there whoever does not carry the session cookie
`patitas-pixel-gift`; the gift leaves it when it opens, and it goes when the browser closes.
`GIFT_KEY_HASH` (`src/catalog/gate.js`) holds the SHA-256 of the key in lower case, never the key; while it is empty nothing opens the gift. To get it:
`node -e "import('./src/assets/gift-key.js').then(async (m) => console.log(await m.keyHash(process.argv[1])))" "the key"`.
It keeps visitors out, not someone determined: the site is static, so the check runs in their browser and the files are public.

## Rainbow Paws

An original browser game ("Patitas del Arcoíris" in Spanish) lives at `/play/` and `/en/play/`.
You fly a fairy dog, Barbie (white Maltese), Lula (black-haired Maltese-like), Milo (big blond pup, twice their size), Michi (long-haired brown tabby cat) or Chapó (German Shepherd, as big as Milo), left and right
to catch rainbow crystals falling from the sky and dodge storm clouds. Collect one crystal of each of the
7 colors to finish a level; there are 5 levels and 3 hearts. Each level has its own theme: Clover Meadow,
Sea of Clouds, Candy Sunset, Starry Night and Aurora Sky. Later levels add wind that pushes the dog
(and flips direction every few seconds) and crystals that bounce sideways off the walls. Controls: ← → or A/D (or hold the left/right
side of the screen), P or Esc to pause, Enter or a tap to continue.

The rules are a pure module (`src/game/logic.js`, tested in `test/game.test.js`); `src/game/main.js` draws
the dogs on a canvas and handles input. It uses no images, no third-party requests and no inline script
(the site CSP is `default-src 'self'`). It is not affiliated with Mattel and reuses no Fairytopia names,
characters, art or music. `pnpm build` bundles each game with esbuild
into minified files with hashed names; the start page requests them once it is idle, or when the player reaches for Play. With data saving on or a
slow network, only the latter, and opening the page downloads none of them.

## Original games

Nine original games star Barbie, Lula, Milo, Michi and Chapó (in Dream Karts they are the racers, drawn in 3D as sprites with their wardrobe look). Eight are drawn with canvas code (logical 960x540, no images, no network); Dream Karts renders 3D with a vendored copy of three.js (`src/game/vendor/three/`). Each has a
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
| Style Chests / Cofres de Estilo | `play/style-chests/` |
| Paw Home / Casa de Patitas | `play/pet-home/` |
| Dream Karts / Karts de Ensueño | `play/kart-racer/` |

### Dream Karts (`src/game/kart-racer/`)

A three-lap kart race against three rivals, a cup of three races or a solo time trial, in Easy (the first time), Normal or Hard, driven by the five pets Barbie, Lula, Milo, Michi and Chapó, and
six vehicle types, on nine tracks (Meadow, Beach, Night, Snow, Candy, Rainbow, Desert, Volcano, Under the sea). Two small factories keep what is chosen apart from how it is built:

- `vehicles.js`: `createVehicleFactory()` registers vehicles made with `vehicleBuilder(id)` (kart, bike, float, buggy, unicorn, rocket, each
  with `topSpeed`, `accel`, `grip`, `weight` and an optional `offroad`); `create(id)` returns a fresh instance, so a boost never edits the type.
- `racers.js`: `createRacerFactory({ vehicles })` registers racers made with `racerBuilder(id)` (the shared pets Barbie, Lula, Milo, Michi and Chapó, each with a `characterId`);
  `create(racerId, vehicleId)` pairs a racer with a vehicle from the vehicle factory. It mirrors, and deliberately does
  not extend, the shared canvas-2D character factory above.
- `logic.js` holds the pure rules (track, physics, laps, rival AI, items, time trial; seeded, no DOM). `world.js` builds
  the three.js scene from that state and `main.js` adds the select screen, HUD and input. The rivals are Coco, the rabbit of Paw Valley (a guest: she cannot be picked),
  and two of the pets you did not pick, drawn per race (a cup keeps the same ones), each in a different vehicle taken from the seed.
- `LEVELS` in `logic.js`: how fast the rivals are, how much they wait or chase, and how much an easy level guides the wheel near the edge.
- `cups.js`: the three cups, their points and the medal kept per cup and level (`kart-racer-cups`). The chosen level is in `kart-racer-level`.
- Items: `ODDS` in `logic.js` lists the nine powers with their odds for the leader and for the last kart; `useItem` applies
  them, `canUse` holds back paint and the winged shell while nobody is ahead, and `FIRE` in `aiInput` says when a rival uses each.
  To add one, give it odds, an effect, a rival rule, an icon in `hud.js`, a sound in `audio.js` and a name in `strings.js`.
- `roadHelp` in `logic.js` turns a player who is on the grass and not steering gently back to the road; it stops as soon as they steer.
- `tracks.js`: a track is data (control points, width, look, scenery kind) plus optional boost `pads`, `grip` and drift
  `charge`; its colours and light are in `THEMES` in `world.js` and its plants and buildings in `scenery.js`.
- `drivers.js`: `driverAtlas` puts the 24 views of a pet with its look in one texture (`src/assets/pets/drive-<id>.webp`, made from the 3D
  models; the drawn pet when it does not come) and `viewOf` picks the one the camera sees; `world.js` shows it as a sprite on each vehicle.

The CSP allows only same-origin scripts, so three.js is vendored (minified) in `src/game/vendor/three/` and imported
on Play.

The dogs share a look (bow, wings, collar, accessory) chosen in Paw Wardrobe and kept in `localStorage`
(`rainbow-paws-look-<dog>`, one per player); the chosen dog is kept under `rainbow-paws-dog`. `src/game/look.js` reads and
validates both, and `src/game/dog.js` draws the dog with that look in every game. Two choices are owned from the start
everywhere: no wings, and the fleece sweater.

Style Chests keeps its own save under `barbie-games-closet` (`{ v: 1, owned, tickets, brillos, pityRare, pityMagic, stars, dog, refillAt, muted }`; `muted` is optional, a save without it plays with sound);
only its optional "use this look in all games" button writes the shared look of the chosen dog.
Its three chests are tiers (`TIERS` in `src/game/style-chests/data.js`): Wood 1 ticket (common 70, rare 25, magic 5), Silver 2 tickets (rare 85, magic 15), Gold 4 tickets (rare 50, magic 50); the pity guarantees apply to every tier.
The collection has 21 pieces: 15 clothes plus 6 runway backdrops (`BACKDROPS`, one per theme; an owned own backdrop adds +3 jury points, `SCENE_BONUS`).
Its collection has 21 pieces: 15 clothes and 6 runway scenes (party, beach, snow, garden, night, rainbow). The scenes are drawn with canvas primitives in `src/game/style-chests/scenes.js`, baked lazily (one per frame) into offscreen canvases; the Runway shows the theme's own scene when owned (+3 jury points), the Collection has a Scenes row and a rolled scene is revealed as a framed picture.

Its sound is synthesized with Web Audio (no audio files, `src/game/style-chests/sound.js` holds the voices as data): created on the first tap or key, buses into a master gain (the mute, button or M) into a -6 dB limiter, suspended on pause.

Paw Home (Casa de Patitas) is a virtual pet that lives in real time: its own save `barbie-games-pet` (`{ v: 1, dog, name, needs, asleep, sleepSince, awakeOverride, lastSeen, bornAt, hearts, careDays, stats, owned?, tricks?, garden? }`: `owned` is optional, an older save reads as `[]`; `tricks` `{ sit, paw, spin }` (0 to 5 practices) is optional too, an older save reads as zeros; `garden` `{ day, water }` is optional too, an older save reads as an empty flower bed; the version stays 1) is caught up with `advance` on every visit (at most 24 h of decay per return) and the game tells what happened while the player was away.
The rules are pure (`src/game/pet-home/{data,logic,save}.js`), the layout and timings are pure (`view.js`, with `floorRect` for where her paws may stand), her life is a pure state machine with an injected random and dt (`behavior.js`: she idles, rests, wanders at 0.18 floor widths per second, walks to the bowl, the ball or the lamp when that need is under 60 and waits there begging, trots to a tapped floor spot, greets when a room opens, goes to her sleep spot, stays in the tub in the Baño and stands still under reduced motion) and the pet is drawn only through `src/game/pet-home/rig.js`, the art slot: today it composes the character factory with the look of the shared `rainbow-paws-look-<dog>` save; photo cutouts will replace that one file. Five rooms with a room bar (icons, with the names when the width allows, and an attention dot on the room of the need that is low): the Sala (play and pet), the Cocina (feed), the Baño (drag the sponge over the pet for 1.5 s, or Enter or Space, to wash: the `clean` need has no other way back) and the Dormitorio (tap the lamp to put her to bed for a nap, tap her to wake her; sleep refills in real time and she wakes by herself when it is full). Spanish text is gendered per dog (`strings.js` `genderOf`/`localize`: Milo and Chapó are male, Barbie, Lula and Michi female; English is neutral; a cat's first stage is 'gatita' / 'kitten') and the pick screen shows a 'Volver' button when a pet already lives there. The hearts shop (`shop.js`, pure: 12 decor items, 3 per room, 6, 12 and 24 hearts each, priced from an injected-clock simulation: the first item on day 1 and all twelve in 12-18 days at 9-13 care actions a day): a bag button next to the hearts counter (or `S`) opens a panel over the stage with the room's three items (preview, price, buy, owned or the hearts missing), `Esc` or the close button shuts it, `← →` pick and `Enter` buys; the prop shows in the room at once (drawn behind her, never over a control or her floor), the purchase persists in the optional `owned` of the save, adopting another pet keeps the house but not the hearts, and the hint line shows the next goal when it is within 5 hearts. Sound (`sound.js`, pass 3): small synthesized cues, no files (soft sine and triangle voices as data: a munch when she eats, a purr while you pet her, bubble blips per scrub stroke, a chime when you buy, a gentle double note when something is refused, a yip when she greets a room, a lullaby when she falls asleep, a sparkle when something becomes affordable, a tiny tick per heart). Master gain 0.18 into a -6 dB limiter, at most 4 voices at once (the newest is dropped), every cue under 1.2 s and throttled, silent while paused or in a hidden tab, created and resumed on the first tap or key, and a missing or failing AudioContext just leaves the game silent. Reduced motion does not silence it: only the mute does. A speaker button next to the shop bag (or `M`) mutes; the mute is the one of every game (`barbie-games-muted`, `src/game/audio.js`, which also reads the choices of the games that used to keep their own), and the switch is on every pause card. The sound itself has been checked with a fake AudioContext in tests, not by ear. Daily gift (`gift.js`, pass 4, pure with an injected clock): once per local day (the same day key as the care days, midnight and daylight saving safe) a present button appears next to the hearts counter (key `G` too) and the player taps it: the hearts fly to the counter, a bubble says `+N, racha K` (`+N, streak K` in English), she does the happy pose and the existing `goal` cue plays. It is never claimed by itself on load. The hearts are 3, 3, 4, 4, 4, 4 and 10 on the 7th day, and again 10 on every 7th streak day (a +6 bonus), added through the 99999 cap (the number shown is what was really added). A missed day, one or ten, is soft: the streak becomes max(1, half of it) and nothing is ever taken from the pet or the hearts; a clock set back never allows a second claim in the same day. This table was tuned from the first draft (3 to 7 hearts and +10 on the 7th day: 33-56% of the 9-13 care hearts a day at streak 1-3 and 77% in the long run, so the gift would have dominated care) to 23-44% at streak 1-3 and about 45% in the long run. The save has an optional `gift: { day, streak }` (an older save, the exact v0.13.0 shape and the shop-era one, loads with none; a bad day is dropped, the streak is clamped 1..9999 and a day beyond tomorrow is dropped; the version stays 1); adopting another pet keeps it, like the house. The page text and the in-game help (`controls`, `controlsTouch`) name the gift. Ball (`ball.js`, pure): in the Sala the ball can be dragged and let go. It flies with the speed of the finger, bounces on the floor and walls and rolls to a stop; she runs to it, takes it in her mouth and trots back to its place. A tap or Enter still throws it by itself. A throw counts as the `play` care when that is allowed; when it is refused (not in the mood, cooldown) she still fetches, for fun, with no points and no message. Under reduced motion there is no dragging. Tricks (`tricks.js`, pure): sit, give the paw and spin, asked with the treat jar on the Sala floor (three buttons with a star per practice) or keys 1, 2 and 3. Each is learnt after 5 practices; while learning she sometimes does something else, and it still counts. Practising never changes needs or cooldowns, learning one gives 3 hearts once, and tricks belong to the pet (a new adoption starts again). The poses are cells of the sheets of the pets (`design/pets-3d/atlas.html`: standing, giving the paw and seven more views for the spin). Garden and visits (`garden.js`, pure): the fifth room, Jardín / Garden, with the sky of the real hour (day, sunset, night with the same night tint and lanterns). The watering can (tap or Enter) grows the flower bed once per local day, three waterings per flower, up to seven; it is saved in `garden` and kept when another pet is adopted, gives no hearts and touches no need. A butterfly flies by day: tap it (or `B`) and she runs after it. From 10:00 to 19:00 local one of the other pets visits, in turn by the day and nothing saved: it wears its own look, strolls on its own, greets her, sits beside her now and then, and tapping it (or `V`) makes them run round together, which counts as the `play` care only when that is allowed. The garden button shows a paw while there is a visitor. The garden has no shop items. Under reduced motion both stand side by side.

Shared art kit (`src/game/art.js`, tested in `test/art.test.js`): `fitCanvas` sizes the backing store to the CSS width and
the device pixel ratio (at most 2x) and leaves the context in logical units, so games and safe areas never see real pixels;
`createBaker` paints gradient-heavy sprites once per scale; titles, panels, buttons, hints and scene pieces give
the games one level of finish. Each game keeps its own world in a sibling module (`scenes.js`, `sky.js`, `atelier.js`,
`stage.js`, `cave.js`, `map-art.js`, `boutique.js`, `boutique-art.js`, `rooms.js`). The covers in `src/assets/covers/` are
WebP gameplay captures: `<slug>.webp` (672x420, under 60 kB) for the cards and `<slug>-poster.webp` (1280x720) for the lead
and the start screen.

Shared runtime (`src/game/runtime.js`, tested in `test/runtime.test.js`): `createGameRuntime` owns the frame loop, the clamped
step, the canvas size and the strips under the page controls, and measures the page only when its size changes. A game passes
`update`, `render` and `idle()`; while `idle()` is true (paused and nothing moving) the loop sleeps until the player does
something. Call `wake()` after any other change, and use `idleInterval` when real time matters during pause (Pet Home, Style Chests).

Shared pause (`src/game/pause.js`, tested in `test/pause.test.js`): a game calls `bindPause` with `isPaused`, `pause` and
`resume`, plus `restart` and `menu` if it can do them, and draws nothing: the page shows the pause card
(`src/assets/pause-button.js`). `src/assets/turn-card.js` decides how a game starts on a phone.

Shared play pieces, each with its test:

- `src/game/sound.js`: `createSound({ storage })` plays short synthesised effects (`play('collect', { streak })`). Pass it to
  `bindPause({ sound })` and the pause card gets the sound switch. The mute is kept under `barbie-games-muted`, which Rainbow
  Beat reads too; Style Chests, Pet Home and Dream Karts keep their own mute.
- `src/game/records.js`: `createRecords(storage, slug)` keeps personal bests under `barbie-games-records`; `submit()` says
  whether the result is a new record.
- `src/game/end-guard.js`: result screens ignore presses for 0.7 s, so the tap that ended a run never skips them.

Folder convention: each game lives in `src/game/<slug>/{logic,main,strings}.js` with its tests in
`test/<slug>.test.js`. `src/game/registry.js` lists the nine slugs; `src/site.js` builds both pages of each from its
`strings.js` and lists them on the home page after Rainbow Paws.

## Architecture

### Characters (`src/game/characters/`)

- **Builder** (`builder.js`): `characterBuilder(id)` is fluent: `role('player' | 'creature')`, `species(name)`,
  `name({ es, en })`, `description({ es, en })`, `palette(object)`, `parts(object)` (for dogs `{ bow: 'topknot' | 'tie' }`),
  `scale(number)` (default 1), `defaultLook(partialLook)`. `build()` validates and returns a deep-frozen character
  `{ id, role, species, name, description, palette, parts, scale, defaultLook }`. It throws an `Error` naming the
  character and the field (`character "milo": name.en is required`) for an id outside `/^[a-z][a-z0-9-]*$/`, a role
  other than the two, an empty species or name, or a scale that is not a finite number above 0.
- **Factory** (`factory.js`): `createCharacterFactory()` returns `{ register, get, list, registerRenderer, draw, drawFitted }`.
  `register(character)` takes only built characters and rejects duplicate ids; `get(id)` throws
  `unknown character "<id>"`; `list({ role })` keeps registration order. `registerRenderer(species, fn, { requires })`
  lists the dotted character fields the renderer reads (`'palette.fur'`), and a character missing one is rejected
  when it is registered, never when it is drawn.
  - `draw(ctx, id, x, y, r, time, look)` takes the **base** radius and draws at `r × scale`: use it where characters
    appear together (pick and results screens).
  - `drawFitted(ctx, id, x, y, r, time, look)` draws at exactly `r` whatever the scale: use it for a single character in
    a frame (memory portraits, the wardrobe preview).
  - `pickLayout(players, area)` (`pick.js`) lays out one card per player; each card has `r` (drawn radius) and `base`
    (`r / scale`, what `draw` takes), so no game divides by a scale.
- **Definitions** (`definitions.js`) register every character; `index.js` exports the ready `characters` factory with
  the renderers registered.

Adding a character is one definition in `definitions.js`. Milo, the big blond pup:

```js
dog('milo')
  .name({ es: 'Milo', en: 'Milo' })
  .description({ es: 'Rubio, el doble de grande', en: 'Big blond pup, twice the size' })
  .palette({ fur: '#f5c35a', hi: '#ffe7a3', shade: '#d28f2c', ear: '#e8ab45', earShade: '#b97a1f', bow: '#4aa8ff', eye: '#5a3a1e', blush: '255,150,110', glow: '255,215,120', rim: 'rgba(214,160,70,0.7)' })
  .parts({ bow: 'tie' })
  .scale(2)
  .defaultLook(lookOf('sky')),
```

Pick screens, looks and names follow from the definition with no game change. A new **species** also needs a renderer,
registered in `index.js` with `characters.registerRenderer(species, fn, { requires })` (dogs draw in `dog.js`, creatures
in `creatures.js`). Species `cat` (Michi) is drawn by `dog.js` with its own parts (ears `pointed`, tail `long`, face `tabby`). Chapó is a dog with ears `pointed`, face `masked` and a black `saddle` in his palette.

**To be chosen** (the pick screen, the Wardrobe and the covers) a pet is as tall as `characters/stature.js` says, whatever its `scale`.

**Scale rule.** `scale` is the size of the character both on screen and in play. Hitboxes scale with it: Rainbow Paws
uses `DOG_RADIUS × scale` and the edge margin `DOG_EDGE_MARGIN × scale`; Cloud Glide uses `DOG_R × scale` and widens the
gap by `2 × DOG_R × HITBOX × (scale − 1)` so a big dog has the same clearance; Paw Valley uses `DOG_RADIUS × scale`,
samples collisions at least every `TILE / 2`, and grows the talk and pickup ranges by the extra radius. Color Workshop,
Rainbow Beat, Crystal Memory, Paw Wardrobe and Style Chests have no hitbox, only the visual rule.

### The covers

The covers of the original games follow one pattern (`design/covers/pattern.js`): the scene of the game painted with its own art, every playable pet lined up
in it and something of the game in front. To make them again run `node design/covers/make.js` (it needs `cwebp`) and open the address it prints: the page
draws them all and the command saves them, with `made.json` as the record. `test/covers.test.js` fails when a pet is added and the covers were not made again.

### The pets from their photos

`design/pets-3d/` holds 3D models of the real pets, built in code (`model.js`; `DOGS` has what makes each one). Open its `index.html` through a local
server to turn them around. `atlas.html` renders the poses, expressions and bows of a dog into one sheet for the games:
`window.atlas({ dog })` resolves to the picture (`src/assets/pets/<dog>.webp`) and its numbers (`src/game/pets/<dog>-art.js`). Paw Home
and Kart Racer draw them with it (`src/game/pets/sheet.js`), with the wardrobe over them; a dog whose picture does not arrive keeps the drawn
art. With the sweater worn they use `<dog>-sweater.webp` and `drive-<dog>-sweater.webp` (same cells and numbers, from
`window.atlas` and `window.drive` with `sweater: true`), downloaded only then; until one arrives the plain picture shows. The drawn dogs of the 2D games (`src/game/dog.js`, `parts` and `palette` in `characters/definitions.js`) follow the same traits: ears, tail,
face and collar of each one; `design/pets-3d/drawn.html` shows them side by side.
A pet without a sheet is never asked for: it uses the drawn art. Barbie winks her left eye now and then: the part `wink` in the drawn art, the poses `idleWink` and `begWink` in her sheet.

`window.turn({ dog })` renders a whole turn in 36 pictures (`src/assets/pets/turn-<dog>.webp`) for the pick screen of Paw Home.

Nine games share the pick screen `src/game/pet-picker.js`: one big pet, arrows for the others and a button to play. The pet is the one of the
game: the drawn art with its wardrobe, or in Paw Home and Kart Racer (`turns`, the ids that have a model) the 3D model, which turns with the finger. It lies over the canvas; each
game keeps its background, keys and choice, and calls `sync()` once a frame. In Kart Racer it is the
first of three steps (`kart-racer/select.js`: driver, car, track). Paw Wardrobe chooses its dog in its own way.

### Flash games in our own Ruffle

The games listed in `src/catalog/flash.js` run in our copy of [Ruffle](https://ruffle.rs) (`@ruffle-rs/ruffle`, MIT or Apache-2.0)
instead of the Archive's player: one click instead of two, and one engine download, cached for all of them. We host only the emulator; each movie
still comes from the Internet Archive, and is asked for before Ruffle has run. The build adds `flash/index.html`, the only page whose CSP allows WebAssembly, and copies
Ruffle to `ruffle/<version>/`. The catalog page shows it in a frame, and goes to the Archive's player when the movie does not
arrive. The first player of a page gets its game ready while the visitor reads (not with data saving on or a slow network), and Play only starts it;
the browser keeps the last 40 games (`src/assets/download.js`), and the poster shows the percent of a download in progress. Movies get no script access, no links and no other hosts. To add a game, list its Archive item and main movie, then try
it: games made of several files may not work.

### Console games in our own EmulatorJS

The Game Boy, Game Boy Advance, Genesis and Game Gear games listed in `src/catalog/retro.js` run in our copy of
[EmulatorJS](https://emulatorjs.org) (GPL-3.0) with two libretro engines: mGBA (MPL-2.0) and Genesis Plus GX (free for non-commercial
use only). Each engine is about 1 MB; the Archive's are over 4 MB. The page, `retro/index.html`, works like the Flash one: its own
CSP, the cartridge from the Internet Archive, and the Archive's player as fallback. Only the `-legacy` engines ship and run (no WebGL2 switch). It adds touch controls on phones. The build
makes EmulatorJS's minified files from the package's sources. PlayStation, MS-DOS, Commodore 64, Atari and MC-10 keep the Archive's player.

### Catalog (`src/catalog/`)

- `entries.js`: `createEntryFactory()` with `register(kind, create)` and `create(kind, data)`. Each entry has
  `group` (`'featured'` or `'list'`), `card(t)` (its home-page HTML) and `pages(t, prefix)` (`[{ path, html }]`).
  Kinds: `catalog-game` (a playable item of `data/games.json`), `original-game` (each registry slug at `play/<slug>/`)
  and `rainbow-paws` (the game at `play/`).
- Sources are `{ kind, data }` items; `defaultSources(games)` lists Rainbow Paws, each registry game, then the playable
  catalog games.
- `facade.js`: `createCatalog(games)` returns `{ files(), home(lang) }` and hides the entry factory, the registry, the
  strings (`strings.js`), the featured selection and the page shell (`shell.js`). `src/site.js` keeps
  `renderSite(catalog)` and `escapeHtml` as thin delegates for `scripts/build.js`.

To add an entry kind, call `factory.register('my-kind', (data) => ({ group, card(t), pages(t, prefix) }))` on an entry
factory, add `{ kind: 'my-kind', data }` to the sources and pass both to `createCatalog(games, { sources, factory })`;
the home page and the files include it without editing the facade.

## Publishing

`.github/workflows/release.yml` runs on every push to `main`. It tests, picks the next version
from the Conventional Commits since the last `vX.Y.Z` tag (`feat` → minor; `fix`, `perf` or `revert` →
patch; `!` or `BREAKING CHANGE` → major; `docs`, `ci` or `chore` alone release nothing), then creates the
tag and a GitHub Release whose notes list the breaking changes, features and fixes since the previous tag
(`node scripts/next-version.js --notes`), with the built site attached as `barbie-games-site.zip`.

To play a release locally, unzip `barbie-games-site.zip` and serve the folder, for example with
`python3 -m http.server 8000` inside it, then open <http://localhost:8000/>. Opening the pages straight
from disk does not run the original games: browsers do not load JavaScript modules from `file://` pages.

`.github/workflows/pages.yml` deploys `dist/` to GitHub Pages on every push to `main` (and on demand with
`workflow_dispatch`), with **Pages → Source** set to **GitHub Actions**. The site is published at
<https://fcireza.github.io/patitas-pixel/>. `main` is protected by the `protect-main` ruleset: only the
repository admin can update it, and nobody can delete it or force-push.

Run `pnpm collect` and commit `data/games.json` to refresh the catalog. The Internet Archive takes uploads from anyone, so a new item is
not published by itself: `collect` lists those that wait, and a person plays each one and adds its identifier to `approved` or `hidden`
in `data/review.json`.

## Requirements

Node.js 22 or newer and pnpm.
