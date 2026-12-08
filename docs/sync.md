# Sync

How Rumbo keeps its copy of the vault in step with the vault's git repository on GitHub, and with Emacs on the Mac. The parts that touch blank lines and edits are in [editing-model.md](editing-model.md); the tests are in [development.md](development.md#what-the-tests-cover).

## Why git, and through the API
Options considered:
- **Dropbox** (what beorg and Orgzly use). A PWA would need Dropbox OAuth. Dropbox has no history and no atomic multi-file write, and it leaves conflicted copies. Letting it sync `.git` once corrupted the repository (`agentic-org-planner/docs/Dropbox-and-git.org`).
- **The Mac or the Synology NAS as a server.** Works only while that machine is reachable, and needs a server to maintain. It stays possible later behind the same `Remote` interface (for example Gitea or Forgejo on the NAS).
- **Git on GitHub.** It already holds every version of every file. Emacs already commits and pushes every minute. Commits are atomic and leave no conflicted copies. It works with the Mac asleep, and every state has a name (a commit SHA) the owner can inspect and fix in Magit.

Git it is. In the browser, **isomorphic-git is ruled out**: github.com's git endpoints send no CORS headers, so it needs a proxy server. `api.github.com` does allow CORS, and its Git Data API (blobs, trees, commits, refs) is enough to read a tree and write real commits. No proxy, and no third party sees the vault.

## Remote interface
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

## Authentication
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

## The local replica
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
  ops: [{ path, op, key, args, v }],   // serialisable edits (editing-model.md)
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

## Git objects on the device
`gitobj.js` computes a blob's SHA the way git does: `sha1("blob " + byteLength + "\0" + bytes)` with `crypto.subtle`. Comparing a remote tree with the replica then needs no downloads. The version of a file is its blob SHA.

## Which files
- The same rules as Emacs (`agentic-org-planner/lisp/ps-org-files.el:33-52`):
  - skip dot folders, `Journal/` and `Archive/`;
  - skip `init.org` and `workspace.org` as agenda files, and anything containing `conflicted copy`.
- `workspace.org` is downloaded too (icons, folder order, tag meanings), as is `.ps/task-icons.json` ([task icons](architecture.md#task-icons)).
- Files with CR line endings, or that fail to parse, are shown but read-only.

## Pull
1. `head()` with the last ETag. On `304`, nothing changed.
2. If the head moved, `compare(base, head)`. If the new head does not descend from the base, the branch was rewritten (a force-push). **Stop and ask; never wipe** (Acervo `guardDataset`): offer "push my changes to a branch" and "reset to GitHub".
3. `tree(head)`. For each included file whose blob SHA differs from the replica's, `blob(sha)`. The first clone is one tree request plus about 37 blobs.
4. If nothing is pending, the new texts become the base and the working texts, in one transaction. If commits are pending, rebase (below) before anything is shown as current.

## Commit and push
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

## When GitHub moved on: rebase
Emacs or another device pushed while this device had unpushed commits. The ref update fails, or the pull found a newer head. Unpushed commits exist only on this device, so rewriting them is safe, and the history stays linear.

For each pending commit, in order, and for each file it touches (`merge.js`). Each commit rebases onto the text the commits before it left:

1. **The file did not change upstream** since the commit's base → keep the commit's text.
2. **Replay the commit's ops** on the new upstream text, finding each heading by its title path (`headingKey` / `findHeading` in `org-edit.js`). If every op lands → that is the new text. This is the best result, because it repeats the *intent* ("mark this task done") on the new text.
   - The spacing context is the saved one on top of the edge memory of the commit's `before` text (`restoreContext`).
   - Once any file of a commit changed upstream, **all** its files are replayed together. A section moved across files then carries what the Mac changed inside it: the insert takes the lines the replayed extract took.
   - A commit with an opaque part (an undo, or a "Keep mine") has no ops, so it goes straight to step 3.
3. **3-way merge** with node-diff3 (base = the commit's `before`, ours = its `after`, theirs = the new upstream text). It counts as clean only if:
   - diff3 reports no conflict (changes on adjacent lines clash, as in git);
   - there are no more marker lines than either side had;
   - every heading line is from one of the two sides, and the text parses.
4. **Conflict**: a clash, or a file deleted upstream or now read-only there (CR, not UTF-8). Stop pushing, keep everything local, and record the conflict in `meta.conflict` (base, mine and theirs per file, so the screen survives a restart). Show it ([below](#transparency-and-ways-out)) and wait for the owner. Every file in conflict is listed at once.

The rebased commits and the pulled files are written in **one transaction** (`applyPull` with `rebased`), and only if `pending` is still what was rebased. An edit made during the pull refuses it, and the sync starts again. An edit still queued in the page when the pull lands is refused by the store as stale; `edits.js` then runs its ops again on the stored text. A rebased commit loses its `attempt`. A commit whose changes upstream already made is dropped.

The result of 2 also passes the edit invariants ([editing-model.md](editing-model.md#invariants-checked-before-a-local-commit)), because `applyOp` checks every op. **No text with conflict markers is ever committed**: Emacs's `git add -A` would commit them as ordinary text (`agentic-org-planner/lisp/ps-git-sync.el:624-660`).

## The sync engine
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

## Edge cases with a defined answer
Each one has a scenario test ([development.md](development.md#sync-scenarios)).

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

## How it meets Emacs
- The Mac pulls an app commit within about a minute, on its next sync tick.
- An Emacs buffer with unsaved changes is never overwritten by the pulled file: `ps-org-save.el` already refuses to save over a newer file, and auto-revert refreshes the buffers that have no unsaved changes.
- If the Mac and the app change the same lines inside the same minute, Emacs sees an ordinary merge conflict and pauses its sync, as it does today.
- **Emacs keeps its merge-based pull.** Its reasons for not rebasing still hold (`agentic-org-planner/design/foundations/data-safety.md:149-159`):
  - Dropbox delivers files ahead of their commits;
  - a stopped rebase leaves a detached HEAD for the timer to commit onto;
  - a rebase swaps "ours" and "theirs" in the conflict the owner has to resolve.
  Because Emacs pushes every minute, a merge commit appears only when both sides commit inside the same minute (2 merges in about 2,000 commits so far). If they become common, this can be revisited (a count of merge commits on the Sync page is planned).
- beorg, Orgzly and Dropbox keep working alongside: their edits reach git through the Mac. Rumbo never touches Dropbox. Once Rumbo replaces the mobile apps, Dropbox can stay as a plain-text fallback or be dropped.

## Transparency and ways out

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

