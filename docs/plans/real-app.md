# Rumbo: the real app

*Rumbo* is Spanish for "course, heading, bearing": a plan is a heading to steer by, and Org files are made of headings. It is the new name of Plan Viewer. The repo had no GitHub remote before, so step 0 created it as `rumbo`. The steps of §10 were built in eight sessions, finished on 2026-11-24; their hand-offs are in the git history of `docs/plans/NEXT.md`.

This plan turns the prototype into the app used every day: offline-first, read-write, on the iPad 11" and iPad mini (first), a large Android phone, perhaps an Android e-ink reader, and later the Mac. The look and the editing design are settled (CLAUDE.md, "Settled design"); this document settles how the app is built, deployed and synced, and how it edits without disturbing the files.

The two parts that matter most, and get the most care and tests, are **sync** (§3) and **blank lines** (§5).

Sibling projects are cited by name (`agentic-org-planner/…`, `calorie-logger/…`). They are the owner's own repos and are meant to be reused.

## 1. Decisions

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

## 2. Platform, hosting and updates

### Why a PWA
- iOS without a paid developer account has no durable native install: a self-signed app expires after 7 days.
- Android installs a PWA as a WebAPK, a real entry in the app list. A TWA or an APK would add signing keys and sideloading for every update; Acervo evaluated this and decided against it (`acervo-llm-dictionary/docs/plans/capture-transports.md`).
- The Mac can later use Safari's "Add to Dock". Emacs stays the desktop editor.

### Hosting on GitHub Pages
- Free Pages needs a public repo. The repo already holds no personal data (CLAUDE.md, "Data rules"). Before it goes public, check the whole history for personal paths and vault text.
- The address will be `<user>.github.io/rumbo/`.
- **The origin is chosen once.** Storage, the token and unpushed edits all belong to the origin. Moving to another address loses them on every device. An iOS Home Screen app also has storage separate from Safari's, so set it up from the Home Screen app itself.
- Notes never pass through Pages. Pages serves only the app's code; the vault goes directly between the device and `api.github.com`.
- The deploy workflow follows `vim-wilds/.github/workflows/deploy.yml`:
  - on push to `main`, run the tests, build, then `upload-pages-artifact` and `deploy-pages`;
  - every URL is relative to the base (vim-wilds `appUrl()`), so the app works under `/rumbo/` and on a local server alike.

### Updates
- The service worker is hand-written and build-free, like vim-wilds':
  - It precaches the whole shell under a cache named by a hash of its files (`rumbo-<version>-<hash>`).
  - It serves the shell cache-first and never caches API responses.
  - It does not precache a 404 page, and precaches pages under their directory URLs.
- **The app never updates itself under the user.** A new version downloads quietly and waits. A dot on Settings offers "Update Rumbo", which applies it only when no sync is running. No automatic `skipWaiting()` or `clients.claim()`. This is the calorie-logger and Acervo rule: a new worker that activates on its own reloads the page under whoever is typing (`calorie-logger/AGENTS.md`).
- The page calls `registration.update()` on `visibilitychange` and hourly.
- A build test asserts the rules above: no automatic activation, manifest at the root, relative URLs, the whole shell precached (`calorie-logger/scripts/verify-pwa.py`, `vim-wilds/tests/pwa-build.test.mjs`).
- The local database has its own schema version. A change that would drop unpushed edits is never allowed: if pending commits exist, they are migrated or pushed first. Wiping and re-pulling, as calorie-logger does, is allowed only when nothing is pending.

### Build and libraries
- Source stays plain ES modules with no bundler, as in the prototype. `node --test` runs without `npm install`.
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
- Fonts and Material Symbols are self-hosted in `app/fonts/`, from their npm packages (Fontsource, `material-symbols`), with their licences beside them. The prototype still loads them from Google Fonts.

### Device testing needs HTTPS
Service workers, `crypto.subtle` (for blob SHAs) and `navigator.storage.persist()` exist only in a secure context. `http://<laptop-ip>` from the iPad doesn't count. Use `tailscale serve --https=443` (as lectern does) or a Pages deploy.

## 3. Sync

### Why git, and through the API
Options considered:
- **Dropbox** (what beorg and Orgzly use). A PWA would need Dropbox OAuth. Dropbox has no history and no atomic multi-file write, and it leaves conflicted copies. Letting it sync `.git` once corrupted the repository (`agentic-org-planner/docs/Dropbox-and-git.org`).
- **The Mac or the Synology NAS as a server.** Works only while that machine is reachable, and needs a server to maintain. It stays possible later behind the same `Remote` interface (for example Gitea or Forgejo on the NAS).
- **Git on GitHub.** It already holds every version of every file. Emacs already commits and pushes every minute. Commits are atomic and leave no conflicted copies. It works with the Mac asleep, and every state has a name (a commit SHA) the owner can inspect and fix in Magit.

Git it is. In the browser, **isomorphic-git is ruled out**: github.com's git endpoints send no CORS headers, so it needs a proxy server. `api.github.com` does allow CORS, and its Git Data API (blobs, trees, commits, refs) is enough to read a tree and write real commits. No proxy, and no third party sees the vault.

### Remote interface
`remote-github.js` implements one interface, so another host can be added later:

| Method | GitHub call |
|---|---|
| `head()` | `GET /repos/{o}/{r}/git/ref/heads/{branch}` with `If-None-Match` |
| `tree(sha)` | `GET /git/trees/{sha}?recursive=1` |
| `blob(sha)` | `GET /git/blobs/{sha}` |
| `makeCommit(parent, baseTree, files, message)` | `POST /git/blobs` for each changed file (its SHA checked against the one computed here), then `POST /git/trees` with `base_tree`, then `POST /git/commits` |
| `updateRef(sha)` | `PATCH /git/refs/heads/{branch}` with `force: false` |
| `compare(base, head)` | `GET /compare/{base}...{head}` (is the new head a descendant?) |
| `log(path?)` | `GET /commits?sha={branch}&path=…` |
| `createBranch(name, sha)` | `POST /git/refs` |

- Every request has a 15 s timeout (`AbortSignal.timeout`), as in calorie-logger.
- A `304 Not Modified` on a conditional request does not count against the rate limit (5,000 requests an hour with a token), so polling the head is free.

### Authentication
- A **fine-grained personal access token**, made once on GitHub and pasted into Setup (copy on the Mac, paste on the iPad through Universal Clipboard).
  - The vault repo: *Contents* read and write (*Metadata* read comes with it).
  - The Obsidian repo: *Contents* read only.
- OAuth's device flow is not possible from a browser: `github.com/login/*` has no CORS.
- The token is stored in IndexedDB on the device, in the app's origin.
- GitHub reports a token's expiry in the `github-authentication-token-expiration` response header, but its CORS policy doesn't expose that header to a browser (checked 2026-11-22). So Setup asks for the expiry date GitHub shows when the token is made, and Rumbo shows a warning two weeks ahead. A `401` means "sign in again", and nothing local is lost.
- **Tokens without an expiry are supported.** Setup offers "The token has no expiry" in place of a date (the owner's token is one). Rumbo then shows no expiry warning, and Settings says the token never expires and that revoking it on GitHub is how to cut off a lost device. A `401` still means "sign in again".
- Protecting the token:
  - a strict Content Security Policy;
  - no third-party scripts;
  - vault text only ever enters the page as text nodes (already a rule);
  - rendered Markdown goes through DOMPurify.

### The local replica
One IndexedDB database, `rumbo`:

| Store | Holds |
|---|---|
| `meta` | Repo, branch, **base commit** (the commit this device is at), base tree SHA, last check, last error, device name, schema version |
| `files` | Per path: the text at the base commit, its blob SHA, and the working text if it differs |
| `pending` | The **local commits** not yet pushed, in order (below) |
| `settings` | Theme, the Obsidian vault name and other per-device settings |
| `obsidian` | The note-name → path index, keyed by that repo's head |
| `log` | The last ~100 sync events |

A local commit is plain data:

```js
{
  id, created, message,          // "Rumbo: Done \"Book dentist\" (iPad)"
  base,                          // the commit SHA it was made on
  ops: [{ path, op, key, args, v }],   // serialisable edits (§5)
  files: { [path]: { before, after } }, // text before and after, per file
  parts: [{ edit, label, n, opaque, summary, paths }], // the edits folded in; opaque = an undo, no ops
  ctx: { [path]: { rule, memory } },   // the spacing context the edits used, for the replay
  sealed,                              // a push has started; it takes no more edits
  attempt                              // { sha, tree, blobs } of the commit made on GitHub
}
```

The id is a counter kept in `meta`, so the commits read back in order. The spacing context keeps only the edge memory that the commit's own text doesn't give (`commits.js`).

Rules, most of them lessons from the sibling projects:
- **Each edit is one transaction**: the new working text and the new local commit, together (calorie-logger `localDatabase.ts`). A crash leaves either both or neither.
- **Every IndexedDB call times out after 2 s**, and the database is reopened on the next call. After a long time in the background, WebKit can leave a request unanswered forever, and every later one with it (lectern `reader.js`, `KEPT_WAIT`).
- `navigator.storage.persist()` is asked once, right after Setup succeeds (Acervo `dictionaryStore.ts`). Home Screen apps on iOS are exempt from Safari's 7-day storage cap. Eviction would cost only unpushed edits, because everything else is on GitHub.
- **Opening the app does no network work before the first paint** (calorie-logger `AGENTS.md`): it paints from the replica, then syncs.
- iOS reopens a Home Screen app at its start page, so the last place (view, file, focus, scroll) is saved in IndexedDB and restored (lectern `ac9468c`).

### Git objects on the device
`gitobj.js` computes a blob's SHA the way git does: `sha1("blob " + byteLength + "\0" + bytes)` with `crypto.subtle`. Comparing a remote tree with the replica then needs no downloads. The version of a file is its blob SHA; the prototype's own `sha256[:32]` goes.

### Which files
- The same rules as Emacs (`agentic-org-planner/lisp/ps-org-files.el:33-52`):
  - skip dot folders, `Journal/` and `Archive/`;
  - skip `init.org` and `workspace.org` as agenda files, and anything containing `conflicted copy`.
- `workspace.org` is downloaded too (icons, folder order, tag meanings), as is `.ps/task-icons.json` (§7).
- Files with CR line endings, or that fail to parse, are shown but read-only, as in the prototype.

### Pull
1. `head()` with the last ETag. On `304`, nothing changed.
2. If the head moved, `compare(base, head)`. If the new head does not descend from the base, the branch was rewritten (a force-push). **Stop and ask; never wipe** (Acervo `guardDataset`): offer "push my changes to a branch" and "reset to GitHub".
3. `tree(head)`. For each included file whose blob SHA differs from the replica's, `blob(sha)`. The first clone is one tree request plus about 37 blobs.
4. If nothing is pending, the new texts become the base and the working texts, in one transaction. If commits are pending, rebase (below) before anything is shown as current.

### Commit and push
- An edit becomes a local commit at once. Edits less than about 3 s apart are folded into one commit, so a burst of reordering is one commit, not ten.
- Messages are short and say what was done and where: `Rumbo: Done "Book dentist" (iPad)`, `Rumbo: Move 2 tasks to Errands (iPhone)`. Emacs writes `Auto backup: <time> (<host>)`, so the two are easy to tell apart in `git log`.
- **Push** takes the pending commits in order. For each:
  - **seal** it, so no later edit folds into a commit that may already be on GitHub;
  - `makeCommit(parent, baseTree, files, message)`;
  - store the new commit's SHA as the commit's **attempt**;
  - `updateRef` with `force: false`.
  One remote commit per local commit, so history is as fine-grained as the edits. A refused ref update (someone pushed meanwhile) starts the sync again from the head, up to three times.
- After a successful ref update, that local commit leaves `pending` and its text becomes the base, in one transaction.
- **A lost answer:** at the start of a sync, while the first pending commit has an attempt, and the head is that commit or descends from it, it is counted as pushed. The attempt is stored before the ref update is asked for, so a kill at any point leaves either an attempt to check or nothing on `main`.
- Undo before a push takes the edit off its commit (or drops the commit), as long as the commit isn't sealed.

### When GitHub moved on: rebase
Emacs or another device pushed while this device had unpushed commits. The ref update fails, or the pull found a newer head. Unpushed commits exist only on this device, so rewriting them is safe, and the history stays linear.

For each pending commit, in order, and for each file it touches (`merge.js`, built in session 5). Each commit rebases onto the text the commits before it left:

1. **The file did not change upstream** since the commit's base → keep the commit's text.
2. **Replay the commit's ops** on the new upstream text, finding each heading by its title path (`headingKey` / `findHeading` in `org-edit.js`). If every op lands → that is the new text. This is the best result, because it repeats the *intent* ("mark this task done") on the new text.
   - The spacing context is the saved one on top of the edge memory of the commit's `before` text (`restoreContext`).
   - Once any file of a commit changed upstream, **all** its files are replayed together. A section moved across files then carries what the Mac changed inside it: the insert takes the lines the replayed extract took.
   - A commit with an opaque part (an undo, or a "Keep mine") has no ops, so it goes straight to step 3.
3. **3-way merge** with node-diff3 (base = the commit's `before`, ours = its `after`, theirs = the new upstream text). It counts as clean only if:
   - diff3 reports no conflict (changes on adjacent lines clash, as in git);
   - there are no more marker lines than either side had;
   - every heading line is from one of the two sides, and the text parses.
4. **Conflict**: a clash, or a file deleted upstream or now read-only there (CR, not UTF-8). Stop pushing, keep everything local, and record the conflict in `meta.conflict` (base, mine and theirs per file, so the screen survives a restart). Show it (§4) and wait for the owner. Every file in conflict is listed at once.

The rebased commits and the pulled files are written in **one transaction** (`applyPull` with `rebased`), and only if `pending` is still what was rebased. An edit made during the pull refuses it, and the sync starts again. An edit still queued in the page when the pull lands is refused by the store as stale; `edits.js` then runs its ops again on the stored text. A rebased commit loses its `attempt`. A commit whose changes upstream already made is dropped.

The result of 2 also passes the edit invariants (§5), because `applyOp` checks every op. **No text with conflict markers is ever committed**: Emacs's `git add -A` would commit them as ordinary text (`agentic-org-planner/lisp/ps-git-sync.el:624-660`).

### The sync engine
- One sync at a time. A trigger during a sync sets an `again` flag and gets one more pass (Acervo `web/src/sync.ts`, `syncNow`).
- Triggers:
  - a local edit (debounced about 3 s);
  - the app becoming visible, and window focus;
  - `online`;
  - every 60 s while visible.
- `navigator.onLine` is a hint, never the answer. Android Chrome reported "online" with every radio off (device check, 2026-11-22), while WebKit reported "offline" correctly. "Offline" on screen comes from the last request's failure class. When `onLine` is false the app may skip a sync, since false is reliable; a true proves nothing.
- Backoff on failures that are expected to clear: 5 s, 15 s, 60 s, then every minute.
- Failure classes, after Emacs's (`agentic-org-planner/lisp/ps-git-sync.el:99-166`). Each one says what happened in one line, and what the owner can do about it:

| Class | Cause | Effect |
|---|---|---|
| offline | network error or timeout | retry with backoff; edits stay local |
| auth | `401`, or `403` without rate-limit headers | stop; "sign in again" |
| rate-limited | `403`/`429` with `x-ratelimit-remaining: 0` or `retry-after` | wait until `x-ratelimit-reset` |
| missing | `404`: a wrong repo or branch, or a private repo the token can't see | stop; check Setup |
| rejected | `409`/`422`, such as a ref update that is not a fast-forward | pull and rebase, then push again |
| server | `5xx` | retry with backoff |
| conflict | a rebase step 4 | stop pushing; the conflict screen |
| diverged | the branch was rewritten | stop; ask |

### Edge cases with a defined answer
Each one gets a scenario test (§8).

| Case | Answer |
|---|---|
| The ref update succeeded but its response was lost | On retry, the head equals our commit's SHA, or descends from it with our commit's tree: count it as pushed |
| Blobs or a tree were created but the ref update failed | Unreferenced objects are harmless; retry |
| The app is killed in the middle of a sync | State changes only in whole transactions; the next sync starts from `pending` |
| The branch was force-pushed | Stop and ask; nothing is wiped |
| A file was deleted or renamed upstream while edited here | Conflict |
| A file was added upstream | Picked up by the next pull if included |
| Two devices edit the same file offline | The second to push rebases onto the first |
| The token expired or was revoked | Stop with "sign in again"; pending commits wait |
| Same heading changed on the Mac and here | Replay usually still lands (it finds the heading by its path); if it doesn't, 3-way merge; then conflict |
| A file's line endings are CR | Read-only, as now |

### How it meets Emacs
- The Mac pulls an app commit within about a minute, on its next sync tick.
- An Emacs buffer with unsaved changes is never overwritten by the pulled file: `ps-org-save.el` already refuses to save over a newer file, and auto-revert refreshes the buffers that have no unsaved changes.
- If the Mac and the app change the same lines inside the same minute, Emacs sees an ordinary merge conflict and pauses its sync, as it does today.
- **Emacs keeps its merge-based pull.** Its reasons for not rebasing still hold (`agentic-org-planner/design/foundations/data-safety.md:149-159`):
  - Dropbox delivers files ahead of their commits;
  - a stopped rebase leaves a detached HEAD for the timer to commit onto;
  - a rebase swaps "ours" and "theirs" in the conflict the owner has to resolve.
  Because Emacs pushes every minute, a merge commit appears only when both sides commit inside the same minute (2 merges in about 2,000 commits so far). The Sync page counts merge commits, so this can be revisited if they become common.
- beorg, Orgzly and Dropbox keep working alongside: their edits reach git through the Mac. Rumbo never touches Dropbox. Once Rumbo replaces the mobile apps, Dropbox can stay as a plain-text fallback or be dropped.

## 4. Transparency and ways out

The owner wants to see where things stand in git terms, and to be able to fix them by hand. A **Sync** page, reached from Settings and from the sync mark in the header:

- **Where this device is:**
  - branch;
  - base commit: short SHA, message, author, time;
  - "2 local commits not pushed" / "GitHub is 3 commits ahead";
  - last check, last error with its class.
- **Local commits**, each with its message and diff, newest last.
- **History** from GitHub, for the vault and for the open file.
- **Push my changes to a branch.** The pending commits are pushed, on their real parent, to a new branch `rumbo/rescue-<yyyy-mm-dd>-<hhmm>`, so they can be merged in Magit on the Mac. This is the main way out of a conflict, and it is always safe: it never touches `main`.
- **Reset to GitHub.** Forget the local state and pull the latest `main`. If anything is unpushed, first offers the rescue branch or the zip.
- **Download everything.** A zip of:
  - the working files;
  - the pending commits as patches;
  - a JSON of the replica's state.
  It is shared through the Web Share sheet (Mail, Files, AirDrop), or downloaded where sharing is not available.
- **Sync log**: the last ~100 events (pulls, pushes, rebases, errors) with times.

**The conflict screen**, at the top of the Sync page, shows per file the clashes in context (this device's lines against GitHub's, two lines around each) and offers (`rescue.js`):
- **Keep GitHub's.** Mine is pushed to a rescue branch first, so nothing is lost. Then every local commit loses its changes to that file. A commit left with nothing is dropped. A commit that loses half of a move across files becomes opaque (no ops to replay).
- **Keep mine.** The local commits lose their changes to the file, and one new local commit on top writes my text over GitHub's (`Rumbo: Keep this device's Inbox (iPad)`). GitHub's text stays in the history. For a file deleted upstream, it writes the file again.
- **Rescue and stop.** Push mine to a rescue branch, take GitHub's, and finish on the Mac.

The rescue branch holds one GitHub commit per local commit, chained on their real parent. A name already taken that minute gets `-2`, `-3` and so on. The zip's patches are in `git am` format; the zip leaves out the token. "Reset to GitHub" is always offered; with commits pending, it pushes them to a rescue branch first.

## 5. Editing without disturbing the file

The rules in CLAUDE.md ("Editing rules") stand: span edits on the raw lines, never serialise a parsed tree, keep every byte that wasn't edited. This section replaces how `org-edit.js` handles blank lines when entries are inserted, deleted or moved, and makes edits serialisable for replay.

### What the vault does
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

### Who owns a blank line
The prototype's `org-edit.js` says an entry owns the blank lines after it (`removalSpan`) and that a new entry copies its neighbour's spacing (`insertChunk`). Both disagree with the vault. For example, moving a section that has children to after a leaf sibling leaves no blank line where the closed subtree needs one.

Rumbo adopts the Emacs model instead (`agentic-org-planner/lisp/ps-blank-lines-tree.el`, design notes `blank-line-recovery.md` "The model"). Every blank line belongs to exactly one slot:

- **`lead(X)`**: the blank lines right after X's heading line (or its planning line), before its body or first child. They belong to X and travel with X.
- **X's body** is opaque: its internal blank lines are part of it, never split or normalised.
- **The boundary gap** between two neighbours: the blank lines before a heading, after the previous body or subtree. It belongs to the **seam**, not to either entry. The blank line between a parent's text and its first child is such a gap. When the parent moves, it moves along, because the whole subtree moves. When the child moves away, it stays, and the seam is resolved again for the new first child.
- **`bof` and `eof`**: blank lines at the start and end of the file.

### Which gaps an edit may change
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

### The style rule has one source: the vault
- The cells are counted from the vault's own files every time it loads, built from the shapes of `ps/blank-lines-rule-cell`, decided with the owner's spacing review (2026-11-22):
  - `l1` for a top-level heading; below level 1 the **shape alone**, at any depth: `after-preamble` (the first heading), `parent-prose` / `-bare` (the first child, after its parent's own text or a bare parent), `from-deeper-prose` / `-bare` (after a closed subtree), `sibling-section` (a section, a heading that is not a task, after its sibling), `sibling-prose` / `-bare` (a task after its sibling).
  - Why the shape alone: once the owner made the vault consistent, every shape agreed at levels 2, 3 and 4 (the first child after its parent's text 174 of 174, 33 of 33 and 2 of 2; a section after its sibling 17 of 17, 3 of 3, 1 of 1), and the deep levels have too few examples to count apart.
  - Why sections apart: a section after its sibling starts a new part (21 of 21 have a blank line), a task after a task almost never does (3 of 2,350).
  - The counts after the review: a blank line before 277 of 277 level-1 headings, 209 of 209 first children after their parent's text, 215 of 215 headings after a closed subtree with notes (6 of 7 without), 21 of 21 sections after a sibling; 3 of 2,405 tasks after a task. Only boundary gaps are counted, never leads. A cell needs at least 5 examples to be used; a tie goes to the built-in default.
- The built-in default, used before the counts exist, is the rule above.
- `tools/spacing-report.mjs` prints the counted cells (`spacingTable` in `spacing.js`).
- No spacing setting is stored separately in the app: the vault is the setting.

### Spacing review
`tools/spacing-report.mjs` reads a vault (path given on the command line), counts the cells and lists every heading that goes against its cell's majority as `file:line — cell — has/lacks blank`. It is local and read-only, and its output is never committed. The owner reviews the list once, fixes in Emacs what was accidental, and keeps what was meant. The counts then get sharper on their own. After the review (2026-11-22) there are 4, three of them in `Inbox.org`, which is messy by design. The first count, 79, included 4 blank lines before the first child of a bare parent, which this model reads as that parent's lead; the shape cells and the owner's fixes in Emacs took care of the rest.

### Serialisable edits
- Every edit is data: `{ path, op, key, args, v }`.
  - `op` is one of the `org-edit.js` operations: `setState`, `setPriority`, `setTitle`, `setTags`, `setHeading`, `setPlanning`, `setBody`, `insertHeading`, `deleteSubtree`, `removeDone`, `moveSubtree`, `promote`, `demote`, `moveUp`, `moveDown`, `extractSubtree`, `insertSubtree`.
  - Headings in `args` (a move's target, an insert's reference, removeDone's scope) are keys too. `insertSubtree` carries the moved lines.
  - `key` is the heading's `headingKey` (its title path and its place among same-named headings).
  - `v` is the op format's version.
- One entry point, `applyOp(lines, doc, op)`, runs an op for an edit and for replay alike. It replaces the closures in the edit journal (`prototype/edits.js:115`), which can't be stored or replayed after a restart.
- A move across files is two ops in one local commit: `extractSubtree` in one file, `insertSubtree` with the taken lines in the other.
- The task dialog sends `setPlanning`, `setBody`, then `setHeading` as one edit: the heading goes last, so a new title can't hide the heading from the ops before it.

### Invariants checked before a local commit
Each edit, and each rebased commit, must pass all of these, or it is refused with a message and nothing is written. The hunks and the expected text come from the op and the old text alone (`ops.js`), not from the edit code:
- Lines outside the edit's own hunks are byte-identical to before.
- With all blank lines removed, old and new differ only in the edited content.
- No line starts with `<<<<<<<`, `=======` or `>>>>>>>` unless it did before.
- The file still parses, with the same headings apart from the edited ones.

### Heading format
Unchanged from CLAUDE.md:
- `** TODO [#A] Title :tag1:tag2:`, with tags one space after the title and no alignment;
- old aligned tags stay as they are;
- the planning line goes right under the heading, with an English weekday;
- no `CLOSED:` line;
- notes start at column 0.

### Undo
- Undo stays per session (and ⌘Z).
- Before a push, undo replaces or drops the pending commit.
- After a push, undo is a new commit with the old text. History is never rewritten once pushed.

## 6. Obsidian notes

The vault links to notes as `[[obsidian:Note name]]`: 491 links to 357 notes, always a bare note name, no folder, no `.md`. Every note name is unique in the Obsidian vault (its `AGENTS.md` requires it, and 1,359 notes have no collisions, even ignoring case), so a name finds exactly one file.

- **A tap on such a link shows the note in Rumbo**, read-only, with an **Open in Obsidian** button. The note is a page of its own (`view=note&note=<name>`), so Back and Forward work as for files, and a wiki link in it opens the next note the same way.
- **Open in Obsidian** uses `obsidian://open?vault=<vault name>&file=<note name>`, the link Emacs opens (`agentic-org-planner/lisp/ps-links.el:15-21`). Obsidian documents it for iOS and Android too. Some users report it opening the last note instead when Obsidian was not running; step 1 tests it on both devices. The vault name is a per-device setting (`obsidian` on the Mac).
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

## 7. Task icons

The agenda shows an icon per task. **Emacs's icons are the source.** A task Emacs hasn't seen yet gets a guess from a small model on the device until Emacs's icon arrives.

### Emacs's icons
Emacs keeps its icons in a cache outside the vault (`~/.cache/ps-task-icons/task_cache.json`).

**A change in `agentic-org-planner`** (made 2026-11-24):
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

**On the devices** (2026-11-24, int8, measured with the since-removed Diagnostics page): one guess p50 23 ms on the iPad Air 11", 22 ms on the iPad mini (which held the model's memory) and 67 ms on the Android phone.

## 8. Tests

Most of the testing effort goes to sync and blank lines, as asked. Everything runs under `node --test` with no installs, except the opt-in end-to-end script.

### A fake GitHub
`tests/fake-github.mjs`: an in-memory implementation of the endpoints in §3.
- Objects are hashed the way git hashes them.
- The ref is updated only by compare-and-swap.
- Commits have parents, and `compare` works.
- Failures can be injected:
  - a timeout before, or after, the ref update;
  - `401`, a `403` rate limit, `5xx`;
  - a force-push;
  - a slow response.
- `remote-github.js` runs against it through an injected `fetch`.

### Sync scenarios
One test per edge case in §3, plus:
- **Actors:**
  - "Emacs on the Mac" commits and pushes between any two steps of a sync;
  - "the phone" is a second Rumbo replica on the same fake.
- **Offline, then online:** edits across several files while offline, then a pull that brings changes to the same and to other files.
- **Rebase outcomes:**
  - replay succeeds;
  - replay fails but the 3-way merge succeeds;
  - both fail, giving a conflict; then each of the three ways out.
- **Rescue branch, reset, zip:** the contents are exactly the pending commits and the working files.
- **Interrupted at every step:** a sync stopped after each request, the app restarted from IndexedDB, and the sync completed. No edit is lost or doubled.
- **Seeded random interleavings** of the actors' edits and syncs (`tests/interleavings.test.mjs`: 40 seeds by default, `RUMBO_SEEDS` for more; injected failures; a random way out of each conflict), checking after each run:
  - every unique title still meant to exist is on `main`, or, after a way out dropped it, on a rescue branch or in main's history;
  - nothing pushed contains conflict markers;
  - each local commit reached `main` at most once, and history is a line;
  - all replicas converge to `main`.
- **IndexedDB:** the store runs on `fake-indexeddb` in tests, and a hanging request is simulated to test the 2 s guard.

### Blank lines and edits
- **Property tests** over the sample vault and generated outlines, for every op on every heading:
  - the invariants of §5 hold;
  - gaps away from the touched seams are byte-identical;
  - move then move back, and delete then undo, give the original bytes;
  - an insert follows the cell rule;
  - a file round-trips unchanged when nothing is edited (already tested).
- **Rule tests:** `spacing-report.mjs`'s counting on fixtures with known answers.
- **`tools/vault-check.mjs`**, local only, given the vault's path:
  - runs every op on every heading of the real vault in memory;
  - reports any invariant failure.
  It writes nothing and its output is not committed.

### End to end, opt-in
`tools/e2e-github.mjs`, given a throwaway private repo and a token for it (`RUMBO_E2E_REPO`, `RUMBO_E2E_TOKEN`):
- runs the real API;
- runs real `git` beside it with the same commit, pull and push commands as Emacs's sync, to check that the two work together: a push pulled byte for byte, a pull, a replay that git fast-forwards, a rescue branch.
- It refuses a repo with commits that lacks the `.rumbo-e2e` file it leaves behind, so it can't be pointed at the vault.
It is never run in CI.

### UI and build
- Playwright WebKit screenshots at the three device sizes, as now.
- The PWA build test (§2).

## 9. Code layout

- `prototype/` stays as it is, for future design rounds.
- `app/` is the real app. It starts as a copy of the prototype modules and drops the harness.

| Module | From the prototype | What changes |
|---|---|---|
| `org.js`, `inline.js`, `workspace.js` | as is | — |
| `org-edit.js` | as is | the gap model of §5, `applyOp`, invariants |
| `edits.js` | as is | writes local commits through `store.js` instead of `POST /api/save`; ops replace closures |
| `data.js` | as is | builds the model from `store.js` instead of `/api/*` |
| `ui.js`, `tree.js`, `outline.js`, `agenda.js`, `shell.js`, `state.js`, `edit-ui.js`, `gestures.js` | as is | Setup, Sync and note views added; last place restored |
| `store.js` | new | IndexedDB, transactions, the 2 s guard |
| `gitobj.js` | new | blob SHA |
| `remote-github.js` | new | the `Remote` interface on GitHub |
| `sync.js` | new | pull, push, rebase, the engine and its triggers |
| `merge.js` | new | replay, then 3-way merge |
| `rescue.js` | new | the rescue branch, the zip, the three answers to a conflict |
| `notes.js` | new | the Obsidian index, fetching and rendering |
| `sync-ui.js` | new | the Sync page and the conflict screen |
| `sw.js` | new | the service worker |

Also new: `tools/build.mjs`, `tools/spacing-report.mjs`, `tools/vault-check.mjs`, `tools/e2e-github.mjs`, `tests/fake-github.mjs`, `.github/workflows/deploy.yml`.

iOS details to carry over from calorie-logger and lectern:
- lay dialogs out against `visualViewport`, because the keyboard covers the page instead of shrinking it;
- use a non-passive `touchmove` to keep Safari from scrolling during a swipe;
- detect an iPad from `MacIntel` plus touch points;
- turn off `overscroll-behavior-y`, because pull-to-refresh can discard an open dialog.

All four are in `app/`: `edit-ui.js` (the keyboard), `gestures.js` (the swipe), `setup.js` (the iPad), and the root of `app.css` (overscroll).

## 10. Order of work

0. **Rename to Rumbo:**
   - create the public GitHub repo `rumbo` (there was no remote) and rename the local folder;
   - update CLAUDE.md, README and memory (the memory folder is keyed by the project path);
   - check the history for private data;
   - make the repo public and turn on Pages.
1. **Device checks (one short session).** A small page on Pages, opened from the iPad's Home Screen and from the Android phone:
   - reads the vault's head and one blob with a token;
   - computes a blob SHA;
   - calls `persist()`;
   - opens a note through `obsidian://open`.

   This confirms the platform assumptions before anything is built on them.
2. **The app, read-only, offline:**
   - `app/`, `store.js`, `remote-github.js` (pull only);
   - Setup, the service worker, the deploy workflow;
   - the read side of the Sync page.

   (The owner starts using Rumbo only when every step is done, so the steps in between stay lean.)
3. **Blank lines:** the gap model in `org-edit.js`, serialisable ops, invariants, `spacing-report.mjs` and `vault-check.mjs`, with the property tests. The owner reviews the spacing report.
4. **The write path:** the fake GitHub and the scenario suite first, then:
   - local commits and push;
   - rebase with replay and 3-way merge;
   - the conflict screen, the rescue branch, reset and zip.
5. **Obsidian notes.**
6. **Task icons:** the Emacs change (in its own repo) and the on-device fallback model.
7. **Hardening on the devices:** swipe beside edit mode, the iOS details of §9, then the owner's round on the devices (all passed, 2026-11-24). The device-check page was removed afterwards.

All steps were done by 2026-11-24.

Later, as before: the calendar and time grid, more settings. Situation views came after, in 2026-12 (`docs/plans/situations.md`).
