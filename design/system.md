# Barbie Games design system

Synced read-only from `src/assets/style.css`. Records only values found there; the game canvas art in
`src/game/` has its own palette and is not part of these site tokens. Every color is a token and the site has
three themes: light (the `:root` default), dark and reading. With no stored choice, the system preference
picks light or dark (the `prefers-color-scheme` block repeats the dark palette).

## Colors

Light is the default; dark is `:root[data-theme='dark']`; reading is `:root[data-theme='reading']`.

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg` | `#fff7fb` | Page background (light) | `src/assets/style.css` |
| `--surface` | `#ffffff` | Card, input, wardrobe group and option surface (light) | `src/assets/style.css` |
| `--tint` | `#fde4f2` | Soft surface: lead game, Fairytopia group, notice, hint, card border, header rule, canvas focus ring (light) | `src/assets/style.css` |
| `--tint-2` | `#f3e6ff` | Second end of the cover placeholder gradient (light) | `src/assets/style.css` |
| `--ink` | `#2b1b25` | Body text, focus outlines (light) | `src/assets/style.css` |
| `--accent` | `#c5167a` | Brand: headings, links, input borders, primary buttons, selected options, game frame border (light) | `src/assets/style.css` |
| `--on-accent` | `#ffffff` | Text on `--accent` (light) | `src/assets/style.css` |
| `--frame-bg` | `#8fd3ff` | Game frame background before the canvas paints (light) | `src/assets/style.css` |
| `--player-bg` | `#000000` | Emulator iframe background, all themes | `src/assets/style.css` |

Dark palette (`:root[data-theme='dark']`, same values in the media block):

| Token | Value | Source |
| --- | --- | --- |
| `--bg` | `#1a1218` | `src/assets/style.css` |
| `--surface` | `#261a22` | `src/assets/style.css` |
| `--tint` | `#3a2231` | `src/assets/style.css` |
| `--tint-2` | `#2c2240` | `src/assets/style.css` |
| `--ink` | `#f6e9f1` | `src/assets/style.css` |
| `--accent` | `#ff8fc8` | `src/assets/style.css` |
| `--on-accent` | `#1a1218` | `src/assets/style.css` |
| `--frame-bg` | `#1f3a4d` | `src/assets/style.css` |

Reading palette (`:root[data-theme='reading']`):

| Token | Value | Source |
| --- | --- | --- |
| `--bg` | `#f4ecd8` | `src/assets/style.css` |
| `--surface` | `#fbf5e6` | `src/assets/style.css` |
| `--tint` | `#efe3c9` | `src/assets/style.css` |
| `--tint-2` | `#e6dcc3` | `src/assets/style.css` |
| `--ink` | `#3b2a1e` | `src/assets/style.css` |
| `--accent` | `#93445d` | `src/assets/style.css` |
| `--on-accent` | `#ffffff` | `src/assets/style.css` |
| `--frame-bg` | `#cfc3a5` | `src/assets/style.css` |

Layout tokens (not colors), same source:

| Token | Value | Usage |
| --- | --- | --- |
| `--game-top` | `9rem`; `163px` for original games on large screens | First-paint guess of the height above a game; `app.js` measures it on load and resize: the game's own place on the page for an original game on large screens, the pinned header everywhere else |
| `--game-room` | `calc(100dvh - var(--game-top) - 1rem)` | Height left for a game, keeping `1rem` at the bottom |

## Typography

| Role | Value | Source |
| --- | --- | --- |
| Family (all themes) | `system-ui, sans-serif` | `src/assets/style.css` (`:root`; the reading theme does not change it) |
| Site title (`.site-title`) | `1.1rem`, weight `700`, no underline | `src/assets/style.css` |
| Card title (`.title`) | weight `600`; lead `1.6rem`, `2rem` from 641px, weight `700`, color `--accent` | `src/assets/style.css` |
| Group and instructions titles (`.game-group h2`, `.instructions h2`) | `1.25rem`, color `--accent` | `src/assets/style.css` |
| Original game title (`.play h1`) | browser default; `1.6rem` on large screens | `src/assets/style.css` |
| Meta, footer, hint | `0.85rem` (hint `0.9rem`); meta and footer at opacity `0.75` | `src/assets/style.css` |
| Definition terms (`.details dt`) | weight `600` | `src/assets/style.css` |

## Spacing

Values used in `src/assets/style.css`: `0.2rem`, `0.25rem`, `0.4rem`, `0.5rem`, `0.6rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`.
Page: `max-width: 1100px`, `padding: 1rem`; pages with a game or player drop the max width. Card grid:
`repeat(auto-fill, minmax(min(300px, 100%), 1fr))`, gap `0.75rem`. Showcase grid: 2 columns, 3 from `641px` (gap `1rem`). Wardrobe groups: `minmax(min(260px, 100%), 1fr)`.
Touch targets: favorite button `44px`, wardrobe option and button `min-height: 44px`, `min-width: 44px`.
The header search switches layout at `min-width: 641px`; the rotate hint hides from `640px` wide up and in landscape.

## Radius

| Value | Usage | Source |
| --- | --- | --- |
| `8px` | Notice, rotate hint, cover, wardrobe status | `src/assets/style.css` |
| `12px` | Game card, emulator iframe, wardrobe group | `src/assets/style.css` |
| `16px` | Lead game, Fairytopia group, game frame | `src/assets/style.css` |
| `5px` | Search input and its icon button, selects | `src/assets/style.css` |
| `999px` | Buttons, wardrobe option (pill) | `src/assets/style.css` |
| `16px` | Burger menu card | `src/assets/style.css` |
| `50%` | Favorite button | `src/assets/style.css` |

## Shadows

No elevation shadows in the sources. The only `box-shadow` is the canvas focus ring:
`inset 0 0 0 4px var(--tint)` on `.game-frame canvas:focus-visible` (`src/assets/style.css`).

## Motion

Every transition and animation sits in the `prefers-reduced-motion: no-preference` block of `src/assets/style.css`: the
menu card, header, back link, posters, and a `0.25s` zoom to `1.04` of a showcase cover on hover. Game animation runs in
canvas code (`src/game/`), outside these tokens.

## Components

- **Site header** (`.site-header`): two rows, a `2px solid --tint` bottom rule. Row 1: the site title on the left and the burger on the right. Row 2: the search, centered, capped at about `36rem`.
- **Brand** (`.site-title`): the name "Patitas Pixel" (the same in Spanish and English) with its logo, a pixel paw with a bow (`.site-logo`, inline SVG, `1.5em`, so it scales with the title when the header shrinks). The paw takes the link colour (`currentColor`, `--accent`); the bow is `--accent` at 55% opacity. The favicon is `favicon.svg`: a `#c5167a` rounded square with a white paw and a `#fde4f2` bow (the only place the brand colours appear as literals, because a favicon cannot read the page's tokens).
- **Search** (`.site-search`): one joined control, a `5px`-radius input with a `2px solid --accent` border and an icon-only submit button filled `--accent` with `--on-accent` icon (magnifier, accessible name from the label); placeholder in `--ink` at opacity `0.75`.
- **Burger** (`.burger`): `44px` round button with three bars that turn into an X while the menu is open; `aria-expanded`, `aria-controls`.
- **Menu overlay and card** (`.menu-overlay`, `.menu-panel`): a blurred overlay tinted with `--bg`, and a `16px` floating card inset from the edges (`role="dialog"`), with its own title row and close button. Controls are full-width rows; selects keep the `5px` field style. The card opens without animation under `prefers-reduced-motion: reduce`. The card carries the logo as a watermark behind its content: `logo-mark.svg` used as a CSS mask, painted with `--accent` at 7% opacity, centered, `pointer-events: none`.
- **Favorites switch** (`Solo favoritos`): a switch row inside the card, `--accent` when on.
- **Theme buttons** (`.theme-btn`): three `44px` round icon buttons (sun, moon, open book), no mode words; the pressed one is filled `--accent`, with a visible focus ring.
- **Home order**: one count line ("159 juegos…", or "3 de 159 juegos" while a filter is active), then three groups (`.game-group`): the originals, Fairytopia and the catalog. Each game has exactly one card in the page, so filters only hide cards and empty groups.
- **Game card** (`.game a`): flex row, `0.6rem` padding (`3rem` on the right for the favorite), `12px` radius, `--surface`, `1px solid --tint` border that turns `--accent` on hover or focus; keyboard focus adds a `3px solid --ink` outline. The compact card of the catalog, and of every game in a filtered result.
- **Showcase** (`.showcase`, the originals' list): the same card with its cover on top, full width at 16:10, and the heart over the picture (`44px` target, `36px` `--surface` disc). `app.js` removes the class while a filter is active. On phones a last card left alone takes the row, cover on the left.
- **Lead game** (`.game-lead`): the first card of the showcase, across the row: `16px` radius, `--tint`, the 16:9 poster on the left (on top on phones), title, one line and a **Jugar** pill (`.lead-play`, `44px`, `--accent`; a span, because the whole card is one link) over the logo mask at 7% `--accent`. Change the game with `LEAD` in `src/catalog/facade.js`.
- **Card line** (`.meta`): what you do in the game, in at most 34 characters (`CARD_LINES` in `src/catalog/strings.js`); never "original" or "in the browser".
- **Cover** (`.cover`): `112px × 70px` in the compact card, `8px` radius, `--tint → --tint-2` gradient placeholder; `object-fit: cover`; image hidden when `no-cover`. Files: `<slug>.webp` (672x420, lazy) and `<slug>-poster.webp` (1280x720; eager with high priority in the lead).
- **Favorite** (`.fav`): `44px` circle, `--accent` heart glyph, outline heart `♡` that fills to `♥` when `aria-pressed='true'`; hover `--tint`; focus outline `3px solid --ink`.
- **Fairytopia group** (`.game-group[data-group='fairytopia']`): `--tint` surface, `16px` radius, `1rem` padding, compact cards.
- **Details list** (`.details`): two-column grid, terms bold.
- **Notice** (`.notice`): `--tint`, `0.75rem` padding, `8px` radius.
- **Back link** (`.back a`): "← Volver", no underline; hover and keyboard focus show a `--tint` background with a `5px` radius; the hit area is `44px` tall.
- **Title row** (`.title-row`): the game title on the left and the favorite heart pushed to the far right of the same row. Above an original game it is compact on large screens (`44px`) and, with the back link, keeps the edges of the frame.
- **Instructions** (`.instructions`): below an original game, "Cómo se juega" and two paragraphs (what to do, the controls); side by side on large screens, at most `70ch` wide below that.
- **Controls strip** (`.game-controls`): a faint bottom strip inside the game frame, `color-mix` of `--bg` at 50%, `--ink` text at `0.8rem`, `pointer-events: none`; shown only for the original games.
- **Fullscreen toggle** (`.fs-toggle`): `44px` round icon button in the top-right corner of the game area (expand / compress icons), `aria-pressed`; uses the Fullscreen API and a fixed full-viewport fallback on phones without it.
- **Pinned header on scroll**: the header is sticky; scrolling down leaves only the search (the title row slides away; from 641px the title and burger hide in place), scrolling up brings them back, and on phones the title, burger and search shrink while the page is scrolled.
- **Game poster** (`.game-poster`): the start screen inside a game frame or emulator player: the cover full-bleed (blurred on emulator players) under a `--bg` scrim, the game title and a large pill **Jugar** button (`--accent`, `44px` minimum); while loading it shows "Cargando…" with a spinner (originals) or an indeterminate progress bar (emulators), static under reduced motion. The Archive's player, first on a page, loads by itself and its poster fades out when it is ready. Our own players get the game ready in silence and wait for **Jugar**; if it is still arriving, the bar and the status show the percent. Emulators add a slow-load hint and an "Abrir en archive.org" link after 20 seconds.
- **Pause toggle** (`.pause-toggle`): `44px` round icon button, left of the fullscreen toggle, `aria-pressed`, Pausa / Reanudar.
- **Pause card** (`.pause-card`): the same card in every original game, page HTML over a `--player-bg` veil, never drawn on the canvas: title, **Seguir** (filled, focused), **Reiniciar** and **Menú** (outlined, only in games that offer them) and the full controls text. It covers the window on small screens and the frame on large ones; Esc, P or a tap outside resumes.
- **Turn card** (`.turn-card`): the same box on a phone held upright, after Jugar: "Girá el teléfono", **Pantalla completa** or **Jugar así igual**; turning the phone also starts. A phone already sideways goes fullscreen by itself. Not in Paw Wardrobe, which plays upright.
- **Controls strip** (`.game-controls`): where it lies over the game (large screens, fullscreen) it hides 8 seconds after the game loads.
- **Stop button** (`.player-stop`): top-left of an emulator player, icon plus "Detener"; unloads the emulator and shows the poster again.
- **Rotate hint** (`.rotate-hint`): `--tint`, `8px` radius; shown only on portrait phones narrower than `640px`.
- **Player** (`.player iframe`): 4:3, fills the room left below the header (`--game-room`), `12px` radius, `--player-bg`. It comes right after the title row, with the details of the game (`.about-game`) below, and on large screens the whole frame fits the window. Our own players (`data-own`) keep each game's proportions, so they take the whole screen in fullscreen; a console game on a touch screen takes all the room left, with the touch controls under the picture (upright) or beside it (sideways).
- **Chrome bar on small screens** (below 901px wide or 521px tall, not in fullscreen): `.game-frame` and `.player` are a column: a `44px` bar on top (pause + fullscreen right-aligned; Detener left and fullscreen right on emulators), the game in the middle, the controls strip below as one faint line of text; the frame height includes `--game-chrome`, so the whole column fits `--game-room`. Large screens and fullscreen keep the overlay.
- **Game frame** (`.game-frame`): 16:9, fits `--game-room`, `16px` radius, `3px solid --accent` border, `--frame-bg`, canvas fills it; focus ring as above.
- **Wardrobe** (`.wardrobe-*`): groups with `2px solid --tint` border on `--surface`; pill options that fill `--accent` when checked; `.wardrobe-button` filled `--accent`, secondary variant `--surface` with `--accent` text; status line on `--tint`. The pet stays in view while choosing: from 641px wide in landscape the options sit beside the preview (they scroll on their own in a short window) with Save, Reset and the status under it; upright, the preview stays pinned at the top, the options scroll under it and the header scrolls away. No fullscreen button once it runs: it would hide the options.
