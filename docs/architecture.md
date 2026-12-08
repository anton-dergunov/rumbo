# Architecture

How the Rumbo app is built: where the data lives, how the app is served and updated, and what each part of the code does. Sync has its own page, [sync.md](sync.md), as does the way edits keep a file's bytes, [editing-model.md](editing-model.md). Running, building and testing are in [development.md](development.md).

## Overview

```
 iPad / Android phone                        GitHub                          Mac
┌──────────────────────────┐  REST API  ┌───────────────────┐  git, every  ┌───────────────┐
│ Rumbo (a PWA)            │ ─────────▶ │ the vault's repo  │ ◀──minute──▶ │ Emacs         │
│  a replica in IndexedDB  │ ◀───────── │  (main)           │              │ (agentic-org- │
│  one local commit per    │            ├───────────────────┤              │  planner)     │
│  edit, then pushed       │ ◀───────── │ the Obsidian repo │              └───────────────┘
└──────────────────────────┘  read-only └───────────────────┘
             ▲
             │ the app's code only: HTML, JS, CSS, fonts, the icon model
   GitHub Pages, built from this repo on every push to main
```

- **The vault's git repo on GitHub is the source of truth.** Each device keeps a full replica in IndexedDB, paints from it with no network, and syncs in the background. Each edit is a local commit, pushed as a real git commit and rebased onto newer work from Emacs or another device when needed ([sync.md](sync.md)).
- **Pages serves only the code.** The vault goes directly between each device and `api.github.com`, with a token that never leaves the device.
- **Emacs keeps its own merge-based sync.** Its only addition for Rumbo is writing `.ps/task-icons.json`.
- **Configuration has one source.** Icons, folder order, tag meanings and situations come from the vault's `workspace.org`, and the excluded files follow Emacs's rules. The app stores only per-device settings: theme, navigation, token and device name.

## Decisions

| Question | Decision |
|---|---|
| Platform | A PWA on every device |
| Hosting | GitHub Pages, from this repo made public |
| Source of truth | The vault's git repo on GitHub, through the GitHub REST API |
| Local copy | A full replica in IndexedDB; the app opens from it with no network |
| Unpushed edits when GitHub moved on | Rebase them: linear history, one commit per edit |
| Emacs | Keeps its merge-based sync; no change, except one addition for task icons |
| Blank lines | The Emacs ownership model (lead / boundary gaps), with the spacing rule fitted from the vault |
| Obsidian links | The note is shown in the app (online, read-only), with "Open in Obsidian" |
| Task icons | Emacs commits a copy of its icon cache into the vault |
| Name | Rumbo |

## Platform, hosting and updates

### Why a PWA
- iOS without a paid developer account has no durable native install: a self-signed app expires after 7 days.
- Android installs a PWA as a WebAPK, a real entry in the app list. A TWA or an APK would add signing keys and sideloading for every update; Acervo evaluated this and decided against it (`acervo-llm-dictionary/docs/plans/capture-transports.md`).
- The Mac can later use Safari's "Add to Dock". Emacs stays the desktop editor.

### Hosting on GitHub Pages
- Free Pages needs a public repo. The repo holds no personal data: no vault text, no personal paths and no screenshots of the vault (CLAUDE.md, "Data rules").
- The address is `https://anton-dergunov.github.io/rumbo/`.
- **The origin is chosen once.** Storage, the token and unpushed edits all belong to the origin. Moving to another address loses them on every device. An iOS Home Screen app also has storage separate from Safari's, so set it up from the Home Screen app itself.
- Notes never pass through Pages. Pages serves only the app's code; the vault goes directly between the device and `api.github.com`.
- The deploy workflow (`.github/workflows/deploy.yml`) follows `vim-wilds/.github/workflows/deploy.yml`:
  - on push to `main`, run the tests, build, then `upload-pages-artifact` and `deploy-pages`;
  - every URL is relative to the base (vim-wilds `appUrl()`), so the app works under `/rumbo/` and on a local server alike.

### Updates
- The service worker is hand-written and build-free, like vim-wilds':
  - It precaches the whole shell under a cache named by a hash of its files (`rumbo-<version>-<hash>`).
  - It serves the shell cache-first and never caches API responses.
  - It does not precache a 404 page, and precaches pages under their directory URLs.
- **The app never updates itself under the user.** A new version downloads quietly and waits. A dot on ☰ and on Settings offers "Update Rumbo", which applies it only when no sync is running (`pwa.js`, `sw.js`). What the owner sees is in the [user guide](user-guide.md#getting-a-new-version). No automatic `skipWaiting()` or `clients.claim()`. This is the calorie-logger and Acervo rule: a new worker that activates on its own reloads the page under whoever is typing (`calorie-logger/AGENTS.md`).
- The page calls `registration.update()` on `visibilitychange` and hourly.
- A build test (`tests/pwa-build.test.mjs`) asserts the rules above: no automatic activation, manifest at the root, relative URLs, the whole shell precached (`calorie-logger/scripts/verify-pwa.py`, `vim-wilds/tests/pwa-build.test.mjs`).
- The local database has its own schema version. A change that would drop unpushed edits is never allowed: if pending commits exist, they are migrated or pushed first. Wiping and re-pulling, as calorie-logger does, is allowed only when nothing is pending.

### Build and libraries
- The source is plain ES modules with no bundler. `node --test` runs without `npm install`.
- `tools/build.mjs` copies `app/` to `dist/`, stamps the version and writes the precache list with hashes.
- Vendored ES-module files, each with its licence beside it:

| Library | Use | Licence |
|---|---|---|
| marked 18.1.0 | Markdown for Obsidian notes (via carrel's module) | MIT |
| DOMPurify 3.4.16 | Sanitising rendered notes | Apache 2.0 / MPL 2.0 |
| KaTeX 0.19.0 | Maths in notes (woff2 fonts only; three style attributes set through the CSSOM) | MIT |
| node-diff3 3.2.1 | 3-way merge of a file, diffs, conflict hunks | MIT |
| fflate 0.8.3 | The "download everything" zip (only `zipSync`) | MIT |
| onnxruntime-web 1.31.1 | The task icon model, in a worker (the WebAssembly-only build; its `.wasm` is downloaded with the model, not precached) | MIT |
| @huggingface/tokenizers 0.2.0 | The icon model's tokenizer | Apache 2.0 |

The vendored files are in `app/vendor/`, with their licences and a README saying where each came from.

- **The CSP** is `'self'` plus `api.github.com`, and `'wasm-unsafe-eval'` in `script-src` for the icon model's WebAssembly. Safari has supported that keyword since 16. The model runs in a worker, but the page allows it too, in case a browser applies the page's policy to its workers.
- Fonts and Material Symbols are self-hosted in `app/fonts/`, from their npm packages (Fontsource, `material-symbols`), with their licences beside them. (The prototype loads them from Google Fonts.)

## Obsidian notes

The vault links to notes as `[[obsidian:Note name]]`: 491 links to 357 notes, always a bare note name, no folder, no `.md`. Every note name is unique in the Obsidian vault (its `AGENTS.md` requires it, and 1,359 notes have no collisions, even ignoring case), so a name finds exactly one file.

- **A tap on such a link shows the note in Rumbo**, read-only, with an **Open in Obsidian** button. The note is a page of its own (`view=note&note=<name>`), so Back and Forward work as for files, and a wiki link in it opens the next note the same way.
- **Open in Obsidian** uses `obsidian://open?vault=<vault name>&file=<note name>`, the link Emacs opens (`agentic-org-planner/lisp/ps-links.el:15-21`). Obsidian documents it for iOS and Android too. Some users report it opening the last note instead when Obsidian was not running. The vault name is a per-device setting in Setup (`obsidian` on the Mac).
- **How the note is fetched:**
  - The Obsidian repo's tree (`GET /git/trees/{head}?recursive=1`) gives a name → path index, skipping dot folders. It is kept in IndexedDB (the `obsidian` store, with the repo's name, so another repo's index is never used) and refreshed when that repo's head changes. The head is checked with its ETag (a free 304) at most once a minute. The branch is `main`.
  - The note and the images it embeds (`![[picture.png]]`, in `90 Meta/Images/`) are fetched as blobs by the SHA the index gives, so they always match the indexed tree. Images are shown through object URLs. Both are kept in memory for the session, never on the device.
- **Rendering** reuses carrel's browser Markdown module (`carrel/src/carrel/static/markdown.js`: marked, DOMPurify, Obsidian callouts, maths with KaTeX, loaded only when a note has maths). Rumbo adds, each as a marked extension so nothing changes inside code:
  - `[[wiki links]]` with an alias, a heading or both, found by name in any case; `[[#Heading]]` scrolls within the note. One not in the vault is shown as not found (78 names across the vault, notes never written);
  - `![[embeds]]` for images (with a width); an embedded note is a link to it, other files are named only;
  - footnotes, numbered in order of use, listed at the end, with a way back;
  - `==highlight==`, `%%comments%%` left out, front matter left out, and a single newline as a line break, as in Obsidian;
  - a wiki link's `|` in a table works unescaped, as Obsidian allows.
- **Style attributes** in a note's raw HTML (`<mark style="…">`, 50 in the vault) are stripped before any parser sees them: the CSP forbids them, and WebKit reports a violation even while DOMPurify parses them in an inert document.
- **Mermaid diagrams stay as their source.** Drawing them would need `style-src 'unsafe-inline'` for Mermaid's SVG `<style>`, and 3.4 MB, for 3 linked notes.
- **Not cached:** offline, a note not read this session offers only "Open in Obsidian". A note read this session stays.
- 12 links name notes that no longer exist: they show as "not found".
- `[[file:~/…]]` links point at the Mac's disk. They show as plain text.

## Task icons

The agenda shows an icon per task. **Emacs's icons are the source.** A task Emacs hasn't seen yet gets a guess from a small model on the device until Emacs's icon arrives.

### Emacs's icons
Emacs keeps its icons in a cache outside the vault (`~/.cache/ps-task-icons/task_cache.json`).

**On the Emacs side** (`agentic-org-planner`):
- Whenever the cache changes, Emacs also writes this vault's entries to `<vault>/.ps/task-icons.json`.
- The file is `{"tag", "inputs", "map"}`, one map entry per line.
- Emacs's normal sync commits it. `.ps/` is already tracked (`.ps/state.el`).

**In Rumbo** (`app/icon-keys.js`):
- The file is read like any other.
- **A key is the task's fields as JSON, in Emacs's order**, built from the fields the file's `inputs` names (today `title` and `parents`):
  - `title` as `org-get-heading t t t t` gives it: markup and cookies kept; keyword, priority, tags and `COMMENT` dropped.
  - `parents` as `org-get-outline-path` gives it: statistics cookies removed, links shown as their description, else their target.
- Each key in the file is parsed and written again, so JSON escaping never decides a match.
- `""` means Emacs found no icon. It is an answer, not a gap.
- `tools/icon-check.mjs` checks the vault's file against the vault and Emacs's cache (29 of 29 keys match, and agree with the cache, on 2026-11-24).

### The fallback model
**When:**
- after the agenda is drawn, for agenda tasks with no entry in Emacs's file;
- in one request, about a second after the draw, and never while a sync is running.

**The model** is `F1@all-kd-final` from task-concept-retrieval (multilingual-e5-small, fine-tuned and distilled from Emacs's model), int8.
- Silver nDCG@5 0.498 against the big model's 0.567.
- It is acceptable for a guess; responsiveness matters more.

**How** (`icon-query.js`, `icon-matcher.js`, `icon-worker.js`), mirroring Emacs's `org_task_icon_matcher.py`:
- The query is `"<nearest parent>: <title>"`, org-plain, with `query: ` in front. JS reproduces Python's Unicode `\w`, `\s` and `\b`.
- Tokens come from the XLM-R tokenizer (@huggingface/tokenizers), cut at 64.
- One text at a time with no padding (int8 must not batch).
- Mean pool, L2 normalize, then `dense · q + prior` over 2,862 icons.
- The top-1 is shown when `z = (max − mean) / std` reaches the manifest's threshold (2.9951, almost every task).
- ORT Web's WebAssembly int8 kernels round differently from native ORT: 600 of 619 golden picks agree with Python, and the rest are near-ties.

**Hosting:**
- **The repo** commits only the bundle (`app/icon-model/`: names, icon vectors, prior, manifest; 2.3 MB).
- **The build** takes the encoder (118 MB) and tokenizer from the manifest's URLs (a pinned Hugging Face revision; Actions caches them between deploys) and checks their sha256s. It writes them into the site as parts under GitHub's 100 MiB limit, with `icon-model/files.json` listing every file's size and sha256.
- **What is precached:** only `files.json`.
- **The app fetches only from its own site**, so the CSP needs no new host:
  - the parts one at a time, each checked, then the joined file checked;
  - all of it into Cache Storage under `icon-model-<id>`, which the service worker's clean-up of `rumbo-` caches leaves alone.
- **The download** is about 145 MB with ORT's `.wasm`, made once per model.

**Memory and time:**
- The model runs in a worker, which is ended after a minute idle, giving its memory back. In Node the session peaks near 730 MB RSS.
- In WebKit on the Mac: load 1.1–1.6 s from the cache; one guess p50 about 25–30 ms.

**Guesses:**
- They are kept in this device's settings (`iconGuesses`, tagged with the model), so a reopen shows them without the model.
- They are never written to the vault.
- A guess is dropped when Emacs's icon for that task arrives, or when the task leaves the agenda.

**On the devices** (int8): one guess p50 23 ms on the iPad Air 11", 22 ms on the iPad mini (which held the model's memory) and 67 ms on the Android phone.

## Situations

A situation is a saved tag search in the vault's `workspace.org` (`ps/situations`), named by circumstance ("On foot", "Screen in hand, offline"). It answers "what can I do here, in the next ten minutes". The Emacs side is `agentic-org-planner/lisp/ps-situations.el` (`C-c p S <key>`), with its design in `design/planning/situations.md`.

- **Reading them.** `workspace.js` reads `ps/situations` and the context tags with their kinds as real lists, so a `)` or `;` inside a string doesn't cut them short.
- **Matching.** `situations.js` implements Org's tag match for `|`, `+`, `-` and `&`. Anything else is reported on the page, never guessed. Tags are inherited as Org inherits them, from `#+FILETAGS` and parent headings.
- **Order.** Open tasks only (all five open states, WAIT and MAYB included), priority A first, then file order, as in Emacs. `tools/situation-check.mjs` prints each situation's count on the real vault, to compare with Emacs.
- **Caching.** `model.situation(key)` in `data.js` works a list out once and keeps it until a file changes.
- **The view** (`situation.js`):
  - "Situations" is one entry under Views, never a row per situation.
  - It opens a page of cards ("Where are you?"). A card opens the list, whose title is a ▾ switcher to the others.
  - The rows are the agenda's (`agenda.js`, `listBody`). They show the state shape, because states are mixed here, and draw the matched tags a little stronger.
  - The view is read-only, like the agenda.
- **Standing tasks.** When `workspace.org` defines a `standing` context tag, tasks tagged `:standing:` go in an "Any time" group at the end.
- **State.** `sit` is a URL key and a history entry. The last situation opened is the `lastSit` setting, and its card is outlined. Task icons are guessed for every situation's tasks as well as the agenda's.
- **In the prototype.** It keeps two other ways to choose a situation, and a margin mark for standing tasks, for comparison ([prototype.md](prototype.md)).

## Code layout

`app/` is plain ES modules, served as they are. `tools/build.mjs` copies them to `dist/` and stamps the version and the service worker's precache list. Many view modules began as copies of the prototype's.

| Area | Modules in `app/` |
|---|---|
| Start-up | `index.html`; `app.js`: paints from the replica, then starts sync; shows Setup when there is no repo or token; restores the last place. `state.js`: one state object, the URL, history entries and per-device settings. |
| Org text | `org.js`: the parser, keeping each heading's line span. `inline.js`: inline markup. `workspace.js`: reads `workspace.org`. `data.js`: the model the views read, built from the replica. |
| Views | `shell.js`: layout, header, Settings and the note page. `tree.js`: the navigation list and rail. `outline.js`: a file. `agenda.js`: the agenda and the shared rows. `situation.js` and `situations.js`: situations. `ui.js`: DOM helpers; vault text enters the page only as text nodes. |
| Editing ([editing-model.md](editing-model.md)) | `org-edit.js`: span edits. `spacing.js`: the blank-line model. `ops.js`: edits as data, with the invariants. `edits.js`: applies an edit, stores it as a local commit, undoes. `edit-ui.js`: menus, the dialog, pickers and the toast. `gestures.js`: swipe and drag. `commits.js`: commit messages. |
| Sync ([sync.md](sync.md)) | `store.js`: IndexedDB. `remote-github.js`: the GitHub API. `gitobj.js`: blob SHAs. `sync.js`: pull, push and the engine. `merge.js`: the rebase, by replay or 3-way merge. `rescue.js`: the ways out. `setup.js`. `sync-ui.js`: the Sync page. `vault-files.js`: which files are kept. |
| Notes | `notes.js`: the index and fetching. `markdown.js`: rendering. |
| Task icons | `icon-keys.js`: Emacs's keys. `icons.js`, `icon-model.js`, `icon-worker.js`, `icon-matcher.js`, `icon-files.js`, `icon-query.js`: the on-device fallback. `icon-model/`: the model's bundle. |
| Offline and install | `sw.js`, `pwa.js`, `version.js`, `manifest.webmanifest`, `icons/`. |
| Third-party | `vendor/` (the table above) and `fonts/`. |

**iOS details**, from calorie-logger and lectern:
- Dialogs are laid out against `visualViewport`, because the keyboard covers the page instead of shrinking it (`edit-ui.js`).
- A non-passive `touchmove` keeps Safari from scrolling during a swipe (`gestures.js`).
- An iPad is detected from `MacIntel` plus touch points (`setup.js`).
- `overscroll-behavior-y` is off, because pull-to-refresh can discard an open dialog (`app.css`).

`prototype/` is kept for design rounds. It runs the same views against a local vault, with switches between design variants ([prototype.md](prototype.md)).
