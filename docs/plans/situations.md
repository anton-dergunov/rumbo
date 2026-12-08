# Situations

A situation is a saved tag search from the vault's `workspace.org` (`ps/situations`), named by
circumstance ("On foot", "Screen in hand, offline"). It answers "what can I do here, in the next
ten minutes". The Emacs side is `agentic-org-planner/lisp/ps-situations.el` and
`design/planning/situations.md`.

## Status

- [x] **Stage 1, the shared core.** It is the same in `app/` and `prototype/`.
  - `workspace.js` reads `ps/situations` and the context tags with their kinds, as real lists, so a `)` or `;` inside a string no longer cuts it short.
  - `situations.js` has Org's tag match (`|`, `+`, `-`, `&`; anything else is reported, never guessed) and Org's tag inheritance (`#+FILETAGS`, parents). It returns the open tasks of a situation in Emacs's order: priority A first, then file order.
  - In `data.js`, `model.situation(key)` works the list out once and keeps it until a file changes.
  - Tests: `tests/situations.test.mjs`.
- [x] **Stage 2, the prototype variants.** `prototype/situation.js` has three switches:
  - `situi`: `picker` (a page of cards, with a ▾ switcher in the list's title), `chips` (a strip over the list) or `sheet` (from the views list and a header button).
  - `standing`: `group` (an "Any time" group at the end) or `mark` (a mark in the right margin).
  - The sample vault tags about 150 tasks, so its lists are as long as the real vault will have them.
  - `prototype/README.md` describes all of it.
- [x] **The owner's choice (2026-12-08):** `situi=picker` (the page of cards, with the ▾ switcher in the list's title) and `standing=group` (an "Any time" group at the end). Recorded in `CLAUDE.md` → Settled design.
- [x] **Stage 3, the port to `app/`**: done, below.
- [ ] **The owner checks the app on the devices** (see "Left for the owner" below).

## Stage 3: the port (done 2026-12-08)

Only the chosen pair was copied; the harness and the other variants stay in the prototype.

- **Shared rows.** `app/agenda.js` is the prototype's again (`row` options, `listBody`, `groupToggle`); `app/ui.js` got `tagList`'s `hits` option.
- **The view.** `app/situation.js`: the page of cards, the list with the ▾ switcher (the overlay for `sheet: "sits"`), and the "Any time" group.
- **State.** `sit` is a URL key and a history entry (written only with `view=situations`); `openFile` and `openView` clear it. The last situation opened is the `lastSit` setting, read at boot into `state.lastSit`, and its card is outlined. The saved place keeps `view=situations` and `sit`, so a reopen from the Home Screen comes back to the same list.
- **Views list.** `app/tree.js` has the Situations entry (`my_location`); `app/shell.js` routes `view=situations`.
- **Icons.** `app/icons.js` asks for guesses for every situation's tasks as well as the agenda's (not only the open situation's, so switching never drops a guess), from either page, and the guesses redraw either page.
- **CSS.** The prototype's situations block in `app/app.css`, without the chips, the sheet button and the margin mark; the switcher's rows are the prototype's compact ones.
- **Check against Emacs.** `node tools/situation-check.mjs [--list]` prints each situation's count on the real vault (read-only). On 2026-12-08 it gave the same counts as Emacs on 2026-12-07: m 1, f 5, h 16, s 33, o 19, b 8, d 2.
- **Verified.** `npm test` (with a test that a situation's task gets a guess and keeps it); WebKit shots at 820×1180, 744×1133 and 393×851 in Paper and Night with no console errors; card → list → switcher → Back → cards, and a reopen that restores the list.
- **Left for the owner:** the same on the devices, and an on-device icon guess for a task that is in a situation but not in the agenda.

## Decisions

- **Not in the views list.** Situations is one entry under Views, never one row per situation.
- **The same order as Emacs.** Open states only, all five (WAIT and MAYB included); priority first, then file order.
- **State shapes on the rows.** Every row shows its state shape, because states are mixed here.
- **Read-only.** No editing in the situation views, as in the agenda.
- **Choosing a situation.** A page of large cards ("Where are you?"), each with its icon, name, hint and count, the last one opened outlined; a card opens the list, whose title is a ▾ switcher to the others. Chosen over a chip strip and a sheet.
- **Standing.** `:standing:` tasks go in an "Any time" group at the end (chosen over a mark on the row), and only when `workspace.org` defines a `standing` tag.
