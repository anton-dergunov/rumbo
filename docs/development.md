# Development

How to run, test, build and ship Rumbo. What the parts are is in [architecture.md](architecture.md).

## Setup

- Node 22 or later, and [uv](https://docs.astral.sh/uv/) for the Python helpers.
- `npm install` once. It fetches only test dependencies (fake-indexeddb, fast-check); the app itself has no build-time dependencies.

## Run

```sh
uv run prototype/serve.py                  # the prototype at http://127.0.0.1:8650/
uv run prototype/serve.py --host 0.0.0.0   # open it from the iPad or phone on the same network
uv run prototype/serve.py --sample         # with the synthetic sample vault only
node tools/build.mjs                       # app/ → dist/, with the version, precache list and the icon model
node tools/build.mjs --no-model            # the same without the icon model, for a quick local build
```

The prototype and the vault tools find the vault the way the Emacs config does: `--vault DIR`, then `$PS_ORG_BASE`, then `:current` in `~/.emacs.d/vaults.eld`. They only read it.

To try the built app with its service worker, serve `dist/` from a local server. localhost counts as a secure context; serve it under a `/rumbo/` path, as on Pages. The app can also be served unbuilt from `app/`. It then has no service worker, and the icon model is missing.

### Device testing needs HTTPS

Service workers, `crypto.subtle` (for blob SHAs) and `navigator.storage.persist()` exist only in a secure context. `http://<laptop-ip>` from the iPad doesn't count. Use `tailscale serve --https=443` (as lectern does), or the Pages deploy.

## Test

```sh
npm test                                   # all JS tests
uv run python -m unittest discover tests   # the prototype server's save endpoint
RUMBO_SEEDS=300 node --test tests/interleavings.test.mjs   # more seeded random interleavings (default 40)
```

Opt-in and read-only checks against real data. These run locally only, and their output is never committed:

```sh
node tools/spacing-report.mjs              # the vault's blank-line cells, and the headings that go against them
node tools/vault-check.mjs                 # every op on every heading of the vault, in memory
node tools/situation-check.mjs [--list]    # each situation's count, to compare with Emacs's C-c p S
node tools/icon-check.mjs                  # .ps/task-icons.json keys against the vault (needs uv)
RUMBO_ICON_MODEL_DIR=.cache/icon-model node --test tests/icon-model.test.mjs   # the icon model against Python's picks
RUMBO_E2E_REPO=owner/name RUMBO_E2E_TOKEN=… node tools/e2e-github.mjs        # the real API and real git, on a throwaway repo only
```

Run `tools/e2e-github.mjs` again after changing `remote-github.js`, `sync.js`, `merge.js` or `rescue.js`. Its setup is in its header.

Other maintenance commands:

```sh
node tools/icon-golden.mjs                               # after changing app/icon-model/: regenerate tests/icon-golden.json
uv run --with playwright python tools/render-icons.py    # after changing app/icons/icon.svg
```

### Looking at UI changes

- After any CSS or JS change, take Playwright WebKit screenshots (`uv run --with playwright python <script>`). Keep the script and the shots outside the repo.
- Check at least iPad 11" 820×1180, iPad mini 744×1133 and phone 393×851. Opened from the Home Screen, the window is about 32 px shorter on the iPad and 60 px shorter on the phone.
- Check the console for errors. Playwright's own screenshot stylesheet is the only expected CSP refusal. Unbuilt, `icon-model/files.json` is a 404.
- `?harness=0` hides the prototype's toolbar.
- The app needs a replica to show anything but Setup. In a script, open the page, then seed it through the app's own module: `const { openStore } = await import('./store.js')`, then `applyPull({ meta: { repo, token, device, base }, put: [{ path, sha, text }] })` with the sample vault's files. Block `api.github.com` so nothing leaves the machine.
- Never take screenshots of the real vault for the repo.

## From a push to the devices

1. **Push to `main`.** `.github/workflows/deploy.yml` checks every module's syntax, runs the JS and Python tests, builds `dist/` (with the icon model, cached between runs) and deploys it to GitHub Pages. Follow it with `gh run list` / `gh run watch`.
2. **Pages serves the new build** at <https://anton-dergunov.github.io/rumbo/>, usually within a minute of the run finishing. To see which build is live: `curl -s https://anton-dergunov.github.io/rumbo/version.js`.
3. **Each device finds it** the next time Rumbo comes to the foreground, or within the hour while it is open. The service worker downloads the new shell and **waits**.
4. **The owner applies it.** A dot appears on ☰ and on Settings; Settings → **Update Rumbo** switches to it once no sync is running, and reloads.

Until step 4, a device keeps running the old version, however often the app is reopened. This is deliberate: an update that activated on its own would reload the page under whoever is typing ([architecture.md](architecture.md#updates)). To check a device, compare Settings → About → Version with the live `version.js`. What the owner sees is described in the [user guide](user-guide.md#getting-a-new-version).

The build stamps `version.js` with the `package.json` version and a hash of the shell's files. The hash changes whenever any shipped file does; the version number changes only by hand.

**Changes that need care when shipping:**
- The IndexedDB schema has its own version. A change must never drop unpushed edits: migrate them, or push them first. Wiping and re-pulling is allowed only when nothing is pending.
- The origin, `anton-dergunov.github.io/rumbo/`, holds every device's token and unpushed edits. Moving the app to another address starts every device from scratch.

## What the tests cover

Most of the testing effort goes to sync and blank lines. Everything runs under `node --test`; the store, sync, interleaving and property tests need `npm install` (fake-indexeddb, fast-check) and are skipped without it. The end-to-end script is opt-in.

### A fake GitHub
`tests/fake-github.mjs`: an in-memory implementation of the endpoints `remote-github.js` uses ([sync.md](sync.md#remote-interface)).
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
One test per edge case in [sync.md](sync.md#edge-cases-with-a-defined-answer), plus:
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
  - the invariants hold ([editing-model.md](editing-model.md#invariants-checked-before-a-local-commit));
  - gaps away from the touched seams are byte-identical;
  - move then move back, and delete then undo, give the original bytes;
  - an insert follows the cell rule;
  - a file round-trips unchanged when nothing is edited.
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
- Playwright WebKit screenshots at the three device sizes (below).
- `tests/pwa-build.test.mjs` checks the update and offline rules of the build ([architecture.md](architecture.md#updates)).
