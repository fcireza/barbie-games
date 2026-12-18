# Header redesign: title + burger menu, centered search, theme as icons

A portfolio-style header: title row with a burger that opens the filters, and one centered search control below it.
Branch `feat/header-menu` from main (bae0395 + 2983813). Commits stay local until the user asks for a push. Read until
`## Log`.

## Specs

- **S1 Request.** Verbatim (L1, L2): "necesitamos mejorar la ux. Arranquemos por el header, similiar al del portfolio.
  Que el buscador este en el medio y swa uno solo el Input y el boton (ahora icono), arriba del mismo el titulo con el
  menu burger de los filtros: los filtros actuales, mas uno de para filtrar los favs" and "los modos que sean iconos,
  no la palabra". Decisions, verbatim: theme and language → "Dentro del menú burger"; favorites filter → "Interruptor
  aparte: 'Solo favoritos'"; apply → "En vivo, como ahora".
- **S2 Header layout** (every page, es and en). Row 1: the site title (link to the home page) on the left and the burger
  button on the right. Row 2: the search, centered, as ONE control: the text input `q` and a submit button that shows
  an icon (magnifier, inline SVG) with an accessible name ("Buscar" / "Search"); no word on the button. The header
  stays inside the page width; the search is centered and capped in width (about 36rem).
- **S3 Burger menu** (portfolio style: overlay + floating card). The burger is a `<button>` with `aria-expanded`,
  `aria-controls` and an accessible name; three bars that turn into an X when open. Opening shows a dim, blurred
  overlay and a rounded card panel with a header (menu title + close button), the controls, and locks page scroll.
  It closes with the close button, the overlay, and Escape; focus moves into the panel on open and returns to the burger
  on close; the panel has `role="dialog"` and a label. The panel exists on every page.
- **S4 Panel contents.** On the home page: the current filters, live as now (no Apply button): category select `cat`
  (Todos / Juegos originales / Catálogo del Internet Archive; Favoritos leaves this list), platform `platform`, decade
  `decade`, and a new switch "Solo favoritos" / "Favorites only" (`fav`) that combines with all the others. Then, on
  every page, the theme and the language. On pages other than the home page the panel holds only theme and language.
  The platform and decade selects move out of the home page body into the panel.
- **S5 Theme as icons.** The three modes (Claro, Oscuro, Lectura) are icon buttons (sun, moon, open book), a
  radio-style group with `aria-pressed` or radios, each with an accessible name from the existing theme strings. No mode
  word is shown. Behavior as today: applies at once, remembers the choice, shows the mode in force. Language switch
  keeps its link.
- **S6 Filter rules.** `src/assets/filters.js` stays pure. The favorites-only rule hides every card that is not a
  favorite, in any category; the featured section shows only with no filter active (favorites-only counts as active);
  the empty state ("Todavía no tenés favoritos…") shows when favorites-only is on and there are no favorites.
  Params from other pages: `?q=&cat=&platform=&decade=&fav=1`, applied on load; unknown values fall back to the
  default. The submit of the header search on other pages opens the home page with `?q=…`.
- **S7 Quality.** Every control is at least 44 px to touch, has a visible focus style, works with the keyboard, respects
  `prefers-reduced-motion` (no panel animation then), and the three themes keep AA contrast (test/theme.test.js rules).
  Spanish and English pages both get everything. Help text, README and the design system document the new header.
- **S8 Refinements** (L6). (a) The close X is smaller. (b) The open menu card takes almost the full viewport height.
  (c) Its controls sit centered, in the middle of the card, with the three theme icon buttons at the bottom. (d) A
  subtitle "Filtros" / "Filters" heads the filter controls (home page). (e) The language is a two-state switcher
  "ESP | ENG" placed in the card header, to the LEFT of the X, replacing the language link at the bottom; the current
  language is marked (`aria-current`), the other is the link to the other-language page. (f) When the page scrolls, the
  header with the search stays pinned at the top (sticky), so the search stays reachable like a hero; it keeps an opaque
  `--bg` background and a bottom rule so content does not show through. Game pages keep fitting the screen.
- **S9 Second refinements** (L8). (a) The ESP | ENG switcher has the same size as the X (the same 28 px visible control
  height, hit areas kept at 44 px). (b) The menu card's filters sit at the TOP, right under the header row; only the
  theme icon buttons stay at the bottom (no vertical centering of the filters). (c) The home page separates the original
  games from the Barbie catalog games, both in the Destacado section and in the main list: each group has its own
  title, "Propios" / "Originals" for the original games and "Juegos de Barbie" / "Barbie games" for the catalog games,
  originals first; a group title hides when none of its cards is visible; filtering and the count keep working across
  groups. (d) On desktop (from 641px wide) the title, the search and the burger are on ONE header row: title left,
  search centered (capped width), burger right; on phones they stay on two rows.
- **S10 Direction-aware header** (L10). Scrolling down leaves ONLY the search pinned at the top (the title and the burger
  go away); scrolling up brings the title and the menu button back; near the top of the page (about 10 px) the full
  header always shows; while the burger menu is open the header does not hide. No layout shift while it hides (the
  header keeps its height in the flow; it is moved or its title/burger are hidden). Motion only under
  `prefers-reduced-motion: no-preference`.
- **S11 Shrinking header on phones** (L11). On phones (up to 640px wide) the header components get smaller as soon as the
  page is scrolled (more than about 10px from the top): the title text, the burger and the search control (input and
  icon button) use a compact size, and go back to full size at the top of the page. Applies to what is visible in both
  the compact (only search) and the scrolled-up states. Desktop is unchanged. Motion only under
  `prefers-reduced-motion: no-preference`; colours stay tokens.

## Tasks

- [x] T1 (S6) Pure filter rules and URL params: favorites-only, params, empty state; tests first. Route: inline-able
  worker. Commit: 19bf449
- [x] T2 (S2-S5, S7) Header markup (shell.js, strings.js), burger panel and theme icons (app.js, style.css), move the
  platform/decade selects out of entries.js; site and theme tests. Commit: 4631bee
- [x] T3 (S7) Docs and demos: README, design/system.md and system.html, design/barbie-games-overview recorrido. Commit: f37e1e0
- [x] T4 (S8) Menu and header refinements: shell.js, strings.js, style.css, app.js if needed, site and theme tests. Commit: 187b11e
- [x] T5 (S9) Group titles on the home page, filters on top of the menu, switcher size, one-row desktop header. Commit: 800fbaf
- [x] T6 (S10) Scroll-direction header (app.js + style.css + tests). Commit: d6782b2, 81ce562
- [x] T7 (S11) Header components shrink while scrolled on phones. Commit: baa1326

## Log

- L1 (user): "necesitamos mejorar la ux. Arranquemos por el header, similiar al del portfolio. Que el buscador este en
  el medio y swa uno solo el Input y el boton (ahora icono), arriba del mismo el titulo con el menu burger de los
  filtros: los filtros actuales, mas uno de para filtrar los favs"
- L2 (user): "los modos que sean iconos, no la palabra"
- L3 (decisions, user answers): theme and language inside the burger menu; favorites as a separate switch "Solo
  favoritos"; filters applied live.
- L4 (evidence): portfolio Navbar (`~/dev/my/portfolio/src/components/layout/Navbar.tsx`): floating pill, burger of
  three CSS bars that turn into an X, overlay `bg-background/80 backdrop-blur-md`, panel `rounded-2xl` card with its own
  header and close button, scroll lock; it has NO Escape handling, no focus trap and no dialog role, so S3 adds them.
- L5 (slice boundary): T1 19bf449 + T2 4631bee are one 454-line slice (feat), T3 is docs; push/merge is the user's decision. Verified in headless Chrome via CDP: burger opens with focus in the panel, Escape closes and restores focus, favorites-only switch and ?q=&fav=1 params work, game page keeps --game-top.
- L6 (user): "1. Acjicame la X de cierre del menu. 2. el menu al abrir que ocupe casi todo la pantalla de alto. 3. dejalo centrado y al medio, abajo los modos. 4. agrega un subtitle Filtros. 5. Los idiomas que sea un switcher a la izq. de la X ESP|ENG. 6. cuando scrolle debe quedar como hero el search"
- L7 (verification): headless Chrome via CDP at 390x844: panel 820 of 844 px high, close hit area 44x44 with a 28 px circle, ESP|ENG left of the X, Filtros subtitle, theme icons pinned at the bottom, header pinned at top 0 after scrolling 900 px, game page still fits (game bottom 456 of 844). On pages without filters the full-height card is mostly empty.
- L8 (user): "1. dejal mismo tamaño que la X, los idiomas. 2. sube los filtros arriba, solo los modos quedan abajo. 3.Separame los Juegos de Barbie y los Propios en Destacado asi como en los title del catalogo. 4. en desktop el titulo,search,menu deben estar en la misma linea del header"
- L9 (verification): headless Chrome via CDP. Desktop 1280: title, search and burger share one row (top 31/20/20). Mobile 390: two rows, menu filters at the top, themes at the bottom, switcher 28 px. Group titles Propios / Juegos de Barbie in Destacado (h3) and in the list (h2); searching "fairytopia" hides the Propios list group and the featured section and keeps Juegos de Barbie. 282 tests pass.
- L10 (user): "cua do scrolle para abajo solo debe quedar el hero del search, si lo hago para arriba aparece el titulo y el menu"
- L11 (user): "tambien al scrollear se achica esos xomponentes del header, esto siempre en mobile" (interpreted: title, burger and search shrink once scrolled, phones only).
- L12 (verification): headless Chrome via CDP at 390x844: top = title 20px / burger 39 / input 44 / header 109; scrolled down = compact (header top -36, only the search at top 2) with title 15.2px / burger 32 / input 36; scrolling up restores title and menu; back at the top restores full sizes. Two real bugs found only by running it: build.js did not copy header-scroll.js (app.js failed to load in dist; fixed 81ce562 with a test) and the min-width block sat before the base rules so desktop got burger 39 and the slide (fixed baa1326 with an order test).
