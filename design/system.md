# Barbie Games design system

Synced read-only from `src/assets/style.css`. Records only values found there; the game canvas art in
`src/game/main.js` has its own palette and is not part of these site tokens.

## Colors

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--pink` | `#e0218a` | Brand: headings, links, borders of inputs, featured/play cards and the game frame | `src/assets/style.css` |
| `--pink-light` | `#fde4f2` | Soft surfaces: featured section, notices, card borders, canvas focus ring | `src/assets/style.css` |
| `--ink` | `#2b1b25` | Body text | `src/assets/style.css` |

Literal colors (not custom properties), same source `src/assets/style.css`:

| Value | Usage |
| --- | --- |
| `#fff7fb` | Page background |
| `#fff` | Card and input surface |
| `#8fd3ff` | Game frame background before the canvas paints |
| `#f3e6ff` | End of the play card gradient `linear-gradient(135deg, #fff, #f3e6ff)` |
| `#000` | Emulator iframe background |

## Typography

| Role | Value | Source |
| --- | --- | --- |
| Family | `system-ui, sans-serif` | `src/assets/style.css` (`:root`) |
| Page title (`header h1`) | `2.5rem`, color `--pink` | `src/assets/style.css` |
| Card title (`.title`) | weight `600` | `src/assets/style.css` |
| Meta and footer | `0.85rem`, opacity `0.75` | `src/assets/style.css` |
| Definition terms (`.details dt`) | weight `600` | `src/assets/style.css` |

## Spacing

Values used in `src/assets/style.css`: `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`.
Page: `max-width: 1100px`, `padding: 1rem`; play page `max-width: 960px`. Card grid: `minmax(240px, 1fr)`, gap `0.75rem`.

## Radius

| Value | Usage | Source |
| --- | --- | --- |
| `8px` | Notice | `src/assets/style.css` |
| `12px` | Game card, emulator iframe | `src/assets/style.css` |
| `16px` | Featured section, game frame | `src/assets/style.css` |
| `999px` | Search input and select (pill) | `src/assets/style.css` |

## Shadows

No elevation shadows in the sources. The only `box-shadow` is the canvas focus ring:
`inset 0 0 0 4px var(--pink-light)` on `.game-frame canvas:focus-visible` (`src/assets/style.css`).

## Motion

No CSS durations, easings or transitions in the sources. Game animation runs in canvas code
(`src/game/main.js`), outside these tokens.

## Components

- **Filters** (`.filters`): wrapped flex row, gap `0.5rem`; search and select are pills with a `2px solid --pink` border on `#fff`.
- **Game card** (`.game a`, `.featured-game a`): column flex, `0.75rem` padding, `12px` radius, `#fff`, `1px solid --pink-light` border that turns `--pink` on hover/focus.
- **Featured section** (`.featured`): `--pink-light` surface, `16px` radius, `1rem` padding, heading in `--pink`.
- **Play card** (`.play-card a`): `--pink` border on the `#fff → #f3e6ff` gradient.
- **Details list** (`.details`): two-column grid, terms bold.
- **Notice** (`.notice`): `--pink-light`, `0.75rem` padding, `8px` radius.
- **Game frame** (`.game-frame`): 16:9, `16px` radius, `3px solid --pink` border, canvas fills it; focus ring as above.
