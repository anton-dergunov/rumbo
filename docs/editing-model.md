# The editing model

How the app changes a file without disturbing it. Three rules come first:

- An edit is a span edit on the raw lines: it replaces exactly the heading line, the planning line, the notes or the subtree being edited.
- A parsed tree is never serialised back to text.
- Every byte that wasn't edited is kept. beorg and Orgzly strip blank lines and trailing whitespace, and avoiding that is why Rumbo exists.

This page covers the hard part, the blank lines around headings that are inserted, deleted or moved, and how edits are stored as data so they can be replayed on newer text ([sync.md](sync.md#when-github-moved-on-rebase)). The code is `app/spacing.js`, `app/org-edit.js` and `app/ops.js`.

## What the vault does
Measured on the vault, read-only, 2026-11-22. 35 included files, 3,500 headings.
- **Bodies:**
  - Bodies almost never contain blank lines: about 50 in the whole vault.
  - A body starts on the line right after its heading (3,071 of 3,073).
  - No file has two blank lines in a row before a heading.
- **Blank before a heading**, by its level and what comes before it:

| Level | After a leaf sibling | After a closed subtree | First child, parent has text | First child, parent bare |
|---|---|---|---|---|
| 1 | always (2/2) | always (243/243) | — | — |
| 2 | 1% (14/1,134) | **97%** (191/198) | **84%** (147/174) | 4% (4/100) |
| 3 | 1% (7/1,216) | 32% (8/25) | 36% (12/33) | 0% (0/236) |
| 4+ | never (0/75) | — | never (0/2) | never (0/29) |

*(The first heading in a file always has a blank before it: 33 of 33.)*

- **Read as intent, the rule is:** a blank line marks a change of shape. It goes before a level-1 heading, and before a level-2 heading that closes a subtree or that follows its parent's text; otherwise there is none.
- This is the same rule the Emacs recovery engine found (`agentic-org-planner/design/editing/blank-line-recovery.md`, cells in `ps/blank-lines-rule-cell`, `lisp/ps-blank-lines-engine.el:235-256`). Taking the majority of each cell fits 3,421 of 3,500 headings (97.7%).
- **The level-3 cells are genuinely split** (about one in three has a blank line). These, and the other exceptions, go into the spacing review below for the owner to decide.

## Who owns a blank line
The prototype's simpler `org-edit.js` says an entry owns the blank lines after it (`removalSpan`) and that a new entry copies its neighbour's spacing (`insertChunk`). Both disagree with the vault. For example, moving a section that has children to after a leaf sibling leaves no blank line where the closed subtree needs one.

The app uses the Emacs model instead (`agentic-org-planner/lisp/ps-blank-lines-tree.el`, design notes `blank-line-recovery.md` "The model"). Every blank line belongs to exactly one slot:

- **`lead(X)`**: the blank lines right after X's heading line (or its planning line), before its body or first child. They belong to X and travel with X.
- **X's body** is opaque: its internal blank lines are part of it, never split or normalised.
- **The boundary gap** between two neighbours: the blank lines before a heading, after the previous body or subtree. It belongs to the **seam**, not to either entry. The blank line between a parent's text and its first child is such a gap. When the parent moves, it moves along, because the whole subtree moves. When the child moves away, it stays, and the seam is resolved again for the new first child.
- **`bof` and `eof`**: blank lines at the start and end of the file.

## Which gaps an edit may change
- **Edits inside an entry** (state, priority, title, tags, planning, notes) never touch any gap.
- **Insert, delete, move, promote, demote** change the text only at the seams they create or remove:
  - a delete removes the entry with its `lead` and leaves one seam where there were two;
  - an insert or move creates two seams around the new place and closes one at the old place.
- **Resolving a seam**, first rule that applies:
  1. **Known edge:** the same two neighbours were adjacent before the edit (a move back, an undo) → their old gap. "Before" is the text being edited, then the **edge memory**: the runs between neighbours in earlier versions of the file (as loaded, and after each edit on this page), keyed by each heading's identity (its title and its own non-blank notes; not its state or level). Headings whose identity isn't unique in the file are left out.
  2. **A bare heading's lead:** when the next heading is deeper than a heading with no notes, the run is that heading's `lead`. It keeps the lead it has; one that lost its lead (its only child went) gets it back from the edge memory, else none.
  3. **The next heading keeps its own blank lines** when it stayed where it was, in the same kind of place: the same rule cell as before the edit. The blank lines before a heading are part of the file's own formatting (a section set off after a run of tasks, for example), so an insert or a reorder next to it doesn't re-decide them. Where the heading before it was taken out, the longer of the two runs that met stays (on a tie, its own). Decided with the owner on 2026-11-22, after a reorder in the real vault lost such a blank line.
  4. **The style rule:** the cell for (level, what precedes it) → its majority, from the table above. It decides for a new or moved heading, and for one now in a different kind of place (a later sibling that became the first child, for example).
  5. **Keep** the gap that is there: at an insert both new seams take it; where two gaps merge, the longer one stays. Never zero it for lack of evidence: that deletes blank lines put in by hand (the Emacs "keep" rung).
- The blank lines at the start and end of the file never move, and promote and demote keep every gap (their neighbours are the same).
- All other gaps stay byte-identical.

## The style rule has one source: the vault
- The cells are counted from the vault's own files every time it loads, built from the shapes of `ps/blank-lines-rule-cell`, decided with the owner's spacing review (2026-11-22):
  - `l1` for a top-level heading; below level 1 the **shape alone**, at any depth: `after-preamble` (the first heading), `parent-prose` / `-bare` (the first child, after its parent's own text or a bare parent), `from-deeper-prose` / `-bare` (after a closed subtree), `sibling-section` (a section, a heading that is not a task, after its sibling), `sibling-prose` / `-bare` (a task after its sibling).
  - Why the shape alone: once the owner made the vault consistent, every shape agreed at levels 2, 3 and 4 (the first child after its parent's text 174 of 174, 33 of 33 and 2 of 2; a section after its sibling 17 of 17, 3 of 3, 1 of 1), and the deep levels have too few examples to count apart.
  - Why sections apart: a section after its sibling starts a new part (21 of 21 have a blank line), a task after a task almost never does (3 of 2,350).
  - The counts after the review: a blank line before 277 of 277 level-1 headings, 209 of 209 first children after their parent's text, 215 of 215 headings after a closed subtree with notes (6 of 7 without), 21 of 21 sections after a sibling; 3 of 2,405 tasks after a task. Only boundary gaps are counted, never leads. A cell needs at least 5 examples to be used; a tie goes to the built-in default.
- The built-in default, used before the counts exist, is the rule above.
- `tools/spacing-report.mjs` prints the counted cells (`spacingTable` in `spacing.js`).
- No spacing setting is stored separately in the app: the vault is the setting.

## Spacing review
`tools/spacing-report.mjs` reads a vault (path given on the command line), counts the cells and lists every heading that goes against its cell's majority as `file:line — cell — has/lacks blank`. It is local and read-only, and its output is never committed. The owner reviews the list once, fixes in Emacs what was accidental, and keeps what was meant. The counts then get sharper on their own. After the review (2026-11-22) there are 4, three of them in `Inbox.org`, which is messy by design. The first count, 79, included 4 blank lines before the first child of a bare parent, which this model reads as that parent's lead; the shape cells and the owner's fixes in Emacs took care of the rest.

## Serialisable edits
- Every edit is data: `{ path, op, key, args, v }`.
  - `op` is one of the `org-edit.js` operations: `setState`, `setPriority`, `setTitle`, `setTags`, `setHeading`, `setPlanning`, `setBody`, `insertHeading`, `deleteSubtree`, `removeDone`, `moveSubtree`, `promote`, `demote`, `moveUp`, `moveDown`, `extractSubtree`, `insertSubtree`.
  - Headings in `args` (a move's target, an insert's reference, removeDone's scope) are keys too. `insertSubtree` carries the moved lines.
  - `key` is the heading's `headingKey` (its title path and its place among same-named headings).
  - `v` is the op format's version.
- One entry point, `applyOp(lines, doc, op)`, runs an op for an edit and for replay alike. Ops are data rather than closures (as the prototype's `edits.js` keeps them), so they can be stored and replayed after a restart.
- A move across files is two ops in one local commit: `extractSubtree` in one file, `insertSubtree` with the taken lines in the other.
- The task dialog sends `setPlanning`, `setBody`, then `setHeading` as one edit: the heading goes last, so a new title can't hide the heading from the ops before it.

## Invariants checked before a local commit
Each edit, and each rebased commit, must pass all of these, or it is refused with a message and nothing is written. The hunks and the expected text come from the op and the old text alone (`ops.js`), not from the edit code:
- Lines outside the edit's own hunks are byte-identical to before.
- With all blank lines removed, old and new differ only in the edited content.
- No line starts with `<<<<<<<`, `=======` or `>>>>>>>` unless it did before.
- The file still parses, with the same headings apart from the edited ones.

## Heading format
Headings are written the way Emacs writes them in this vault (`org-auto-align-tags nil`, `org-log-done nil`):
- `** TODO [#A] Title :tag1:tag2:`, with tags one space after the title and no alignment;
- old aligned tags stay as they are;
- the planning line goes right under the heading, with an English weekday;
- no `CLOSED:` line;
- notes start at column 0.

## Undo
- Undo stays per session (and ⌘Z).
- Before a push, undo replaces or drops the pending commit.
- After a push, undo is a new commit with the old text. History is never rewritten once pushed.

