# The prototype

`prototype/` is where Rumbo's design is tried out before it goes into the app. It runs the same
views against a local vault, and keeps every design alternative behind a switch, so variants can be
compared side by side on the devices. The app in `app/` carries only the chosen variants. How those
behave is described in the [user guide](user-guide.md).

It is static HTML and ES modules with no build step, served by `prototype/serve.py` (Python
standard library only):

```sh
uv run prototype/serve.py                  # http://127.0.0.1:8650/
uv run prototype/serve.py --host 0.0.0.0   # open it from a tablet or phone on the same network
uv run prototype/serve.py --sample         # the synthetic sample vault only
```

## Switches

A floating toolbar in the bottom-right corner switches between the variants; `?harness=0` hides
it. Tap a button to move to the next option. Right-click or long-press it to move back. Every
switch is mirrored in the URL, so any combination can be bookmarked.

| Switch     | URL key | Options |
|------------|---------|---------|
| Frame      | `frame` | `none` (real window), `ipad11p` 834×1210, `ipad11l` 1210×834, `minip` 744×1133, `minil` 1133×744, `phone` 412×915 |
| Theme      | `theme` | `paper` (warm, serif reading; the default), `slate` (cool, all sans), `dusk` (warm dark), `night` (cool dark) |
| Tablet nav | `nav`   | `rail` (an icon rail, with ☰ for names) · `drawer` (the page alone, as on a phone) |
| Data       | `data`  | `real` vault · `sample` synthetic vault in `prototype/sample-vault/` |
| Edit       | `edit`  | how editing is entered: `mode` · `press` · `swipe` (below) |
| Situations | `situi` | how a situation is chosen: `picker` · `chips` · `sheet` (below) |
| Standing   | `standing` | tasks tagged `:standing:`: `group` (their own group at the end) · `mark` (a mark in the right margin) |

With `data=sample` the toolbar also has **Sample · reset**, which throws away every edit to the sample.

### Editing variants

| `edit` | Way in |
|---|---|
| `mode` | A pencil in the header turns on edit mode (also the E key): ⋯ and a drag handle on every row, a tap on a state shape for the state, a tap on a task for its dialog, "Add task" / "Add section" rows. Done turns it off. |
| `press` | Hold a row for about half a second. Let go for the action menu, or move to drag it. With a mouse, right-click for the menu, or hold and drag. |
| `swipe` | Swipe a row right for Done and State, or left for More and Delete. Nothing changes until a button is tapped. |

In every variant, right-clicking a row opens the action menu, and ⌘Z / Ctrl-Z undoes. The app
has `mode` and `swipe` together; long-press was left out because a slightly imperfect hold
sometimes became a drag.

### Situation variants

| `situi` | Way in |
|---|---|
| `picker` | "Situations" opens "Where are you?", a card per situation. A card opens its list, whose title is a ▾ switcher to the others. Back returns to the cards. |
| `chips` | "Situations" opens the last situation, with a strip of chips over the list: sideways on a phone, wrapped on a tablet. Tapping a chip swaps the list. |
| `sheet` | "Situations", or a button in the agenda's and the situation's header, opens a "Where are you?" sheet with a row per situation. |

The app has `picker` with `standing=group`. The sample vault tags about 150 of its tasks, so its
lists are about as long as the real vault's.

## Other URL keys

- `view`: `agenda`, `situations` or `file`.
- `sit`: the open situation's key (with `view=situations`); none on the picker's cards.
- `file`: vault-relative path.
- `focus`: id of the focused section.
- `fold`: `overview` / `tasks` / `all`.
- `group`: List or By file, in the agenda and situations.
- `editing=1`: edit mode is on (the `mode` variant).
- `harness=0`: hides the toolbar.

## Saving and data rules

- The real vault is read through `/api/*` and never copied into this repository.
- Only `.org` files that pass the same exclusions as Emacs are served. Excluded: `init.org`,
  `workspace.org`, conflicted copies, dot folders, `Journal/` and `Archive/`.
- `prototype/sample-vault/` is a synthetic copy of the Emacs config's `samples/realistic` vault.
- Edits to the sample go to `prototype/.sample-work/`, a gitignored copy that `serve.py` makes from
  `sample-vault/` when it starts. The committed sample is never written. With `data=real`, edits
  stay on the page and are never written.
- Each edit is saved at once. If the file changed on disk since it was read, the edit is applied
  again to the new text; if its heading is gone, the file is reloaded and the toast says so.
- The prototype keeps an older blank-line rule than the app: an entry owns the blank lines after it,
  and a new one copies its neighbour's spacing ([editing-model.md](editing-model.md) has the app's).

## Files

- `org.js`: the Org parser. It is pure and keeps each heading's line span for later edits.
- `org-edit.js`: the edits, as span edits on the raw lines; every other line stays byte-identical.
- `edits.js`: applies an edit to the model, keeps undo, saves, and handles a file changed underneath.
- `edit-ui.js`: the action menu, dialog, pickers and toast, in a layer the page redraws never touch.
- `gestures.js`: long-press, swipe, and drag to reorder with auto-scroll.
- `inline.js`: inline markup.
- `workspace.js`: reads `workspace.org`.
- `situations.js`, `situation.js`: situation queries and their views, with the three variants.
- `data.js`: loads the vault through `/api/*` and builds the model.
- `tree.js`, `outline.js`, `agenda.js`, `shell.js`: the views.
- `state.js`: one state object; view, file and focus changes are history entries.
- `harness.js`: the toolbar.
- `app.js`: the entry point.
- `tokens.css`: all colours and fonts.
- `proto.css`: the layout.

## Licences of external assets

The prototype loads these from Google Fonts:

| Asset | Licence |
|---|---|
| Literata, IBM Plex Sans, IBM Plex Mono, Inter | SIL Open Font License 1.1 |
| Material Symbols Outlined (the same icon names the Emacs config uses) | Apache License 2.0 |
