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
- [ ] **The owner tries the variants** on the iPad 11", the iPad mini and the phone: `uv run prototype/serve.py --host 0.0.0.0`, with `data=sample`, then `data=real`. Record the choice of `situi` and `standing` here and in `CLAUDE.md` → Settled design.
- [ ] **Stage 3, port the chosen variant to `app/`**: see below.

## Stage 3: the port

Copy only the chosen variant. The harness and the other variants stay in the prototype.

1. **Shared modules.** `prototype/agenda.js` was refactored (`row` options, `listBody`, `groupToggle`): copy that to `app/agenda.js`. `ui.js` differs between the trees, so port only `tagList`'s `hits` option into `app/ui.js`.
2. **The view module.** Make `app/situation.js` from `prototype/situation.js`, without the `situi` branches that were not chosen.
3. **State.**
   - `app/state.js`: add `sit` to `URL_KEYS` and `NAV_KEYS`, reset it in `restoreFromUrl`, and keep the last situation as a setting, not in localStorage.
   - `app/app.js`: the actions `openView("situations")` and `openSituation`; `openFile` and `openView` clear `sit`.
   - The saved place, `app/app.js:197-215`: line 215 maps every other view back to agenda, so add situations and `sit`.
4. **Shell and views list.** Route `view=situations` in `app/shell.js` (line 173); `pane()` takes the chip strip as `sub` if chips are chosen. Add the `VIEWS` entry (icon `my_location`) in `app/tree.js`, plus the overlay for `sheet: "sits"` if the sheet or the picker's switcher is chosen.
5. **Icons.** Without these changes, situation tasks never get on-device guesses, and their guesses are dropped:
   - `app/icons.js`: `missingTasks` and `agendaKeys` must also cover the open situation's items.
   - `schedule()` must run when `view === "situations"`, not only on the agenda.
   - The redraw hook at `app/app.js:44` must redraw the situation view as well.
6. **CSS.** Copy the situations block of `prototype/proto.css` into `app/app.css`, only the chosen variant's rules.
7. **Docs.**
   - `CLAUDE.md`: the status, the file table (`situations.js`, `situation.js`) and Settled design.
   - `docs/plans/real-app.md` "Later": take situation views off that list.
8. **Check against Emacs.** Add a read-only `tools/situation-check.mjs` that prints each situation's count on the real vault, to compare with `C-c p S <key>` in Emacs. On 2026-12-07 the counts were m 1, f 5, h 16, s 33, o 19, b 8, d 2.
9. **Verify.**
   - `npm test`.
   - Playwright WebKit shots at 820×1180, 744×1133 and 393×851, in a light and a dark theme; check the console for errors.
   - On a phone build: Back from a list, a reopen that restores the situation, and an on-device icon guess for a task that is in a situation but not in the agenda.

## Decisions so far

- **Not in the views list.** Situations is one entry under Views, never one row per situation.
- **The same order as Emacs.** Open states only, all five (WAIT and MAYB included); priority first, then file order.
- **State shapes on the rows.** Every row shows its state shape, because states are mixed here.
- **Read-only.** No editing in the situation views, as in the agenda.
- **Standing.** The standing treatment applies only when `workspace.org` defines a `standing` tag.
