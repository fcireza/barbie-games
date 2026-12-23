# Fixes from the whole-repository judgment

Two blind judges audited `18a7bc3` (no severe finding, about 20 minor ones). Branch `fix/judgment-findings`. Local commits; push is the
user's decision. Tests: `node --test`; build: `node scripts/build.js`.

## Specs

- **S1 Request.** Verbatim (L1): "fixealos", answering the proposal in L2.
- **S2 Catalog.** Only Archive items approved by hand in `data/review.json` are published. "Barbie Murderer", "Barbie Pregnant Shopping" and
  "Barbie Might Runaway" are hidden. `collect` lists what waits for a review.
- **S3 Page.** Typing in the header search or the menu never reaches the game. Opening the menu pauses the game and makes the page behind
  inert. Favorites and theme are read again when the page comes back from the back/forward cache or another tab changes them. The pause and
  turn cards stop claiming `aria-modal`: the page around them stays usable.
- **S4 Saves.** Paw Home and Style Chests take the newer save of another tab before they act or write. Console games write their
  battery save every few seconds. A slower Kart time never replaces a faster one. A game file that does not play is not kept.
- **S5 Kart Racer.** Backing over the line owes a lap. Engine and music stop on pause, also with the tab hidden; resuming neither repeats
  "go" nor restarts the song. RT only accelerates. A gamepad chooses racer, vehicle, track and mode. A failed download offers Retry.
- **S6 Paw Home.** C adopts another pet from the keyboard (twice to confirm, as with a tap).
- **S7 Supply chain.** Archive frames are sandboxed, actions pinned by commit, no token left in the checkout, engine licences shipped.

## Tasks

- [x] T1 (S2) Catalog review. Route: inline. Commit: fd24bc2
- [x] T2 (S3, S7) Page, frames, workflows, licences. Route: inline. Commits: 7f52601, 7007231, fd24bc2 (licences)
- [x] T3 (S4, S6) Saves, console saves, Paw Home key. Route: inline. Commit: 0c35a29
- [x] T4 (S5) Kart Racer. Route: inline. Commit: 1ebeda8
- [x] T5 Chrome replay, build, final checks. Route: inline

## Log

- L1 (request, verbatim): "fixealos"
- L2 (proposal answered): remove the three games and require manual approval for new ones; protect progress (two tabs, console saves,
  favorites); fix the search, the menu and Kart Racer. The suggestions with a clear fix are included.
- L3 (evidence): RED on the old source for the new tests, then 1041/1041. Build: 316 pages (322 minus three games in two languages). In the
  app's browser: search keys reach the search; the menu pauses eight games and holds the focus; Kart engine gain 0 and no notes while
  paused; the battery save of Barbie Diaries is stored within seconds and survives Stop; two Paw Home tabs keep hearts and gift; the
  Commodore 64 emulator of the Archive starts inside the sandbox (Chrome).
- L4 (not checked): a real gamepad, a real phone, sound by ear, the pinned workflows on GitHub, the Archive's PlayStation and MS-DOS players
  inside the sandbox. The approved list is every item published before minus the three: nobody played them one by one.

Risk: item 1 (when a tab replaces or writes stored progress) and item 3 (shared page script and frames).

- L5 (independent verification): no progress lost. Fixed what it found with two tabs: Style Chests erasing took the other tab's dog, its
  sound could stay silent, a chest piece erased elsewhere could be worn, Paw Home cooldowns restarted. The hidden games also left the Flash list.
- L6 (request, verbatim): "generame un filtro por consolea". A console filter, by the emulator a game runs in (`src/catalog/consoles.js`).
- L7 (request, verbatim): "y y hace el 2 y 3": sync of the Gentle AI assets, and "teh barbie girl" hidden from the site and the Flash player.
- L8 (request, verbatim): "Que el filtro sea un select, cómo los demás en el menu". The filter is a select of the menu, not buttons on the page.
