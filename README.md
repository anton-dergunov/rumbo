# Rumbo

*Rumbo* is Spanish for "course, heading": a plan is a heading to steer by, and Org files are made of
headings.

Rumbo is a calm reader and light editor for an Org-mode planning vault, made for the iPad (11" and
mini) and a large Android phone. Emacs stays the desktop editor. Rumbo is for looking at the plans
often, away from the desk, and making quick changes.

It was made to replace beorg and Orgzly, which strip blank lines and whitespace from the files,
render the outline poorly and slip into editing on a tap. **Rumbo keeps every byte of a file that
wasn't edited.**

## What it does

- **Your plans as an outline.** Folders of plan files; each file a foldable outline with clear
  marks for task states and priority, focus on one section, and Back / Forward between places.
- **An agenda** of what is high priority, in progress and next up, with an icon per task.
- **Situations:** "On foot", "Screen in hand, offline". Saved tag searches that answer "what can I
  do here, now?"
- **Quick edits:** swipe a task for Done or a new state, or use edit mode to add, reorder and move
  tasks between files. Every edit has Undo.
- **Works offline.** Each device keeps a full copy of the vault and opens without a network.
- **Git underneath.** The vault lives in its own GitHub repository. Each edit becomes a commit, changes
  from Emacs are woven in, and when both sides touch the same lines Rumbo asks rather than guesses.
  `main` is never force-pushed, and local work is saved to a rescue branch before anything would
  drop it.
- **Obsidian notes** linked from the plans open inside the app.

## Use it

1. Open **<https://anton-dergunov.github.io/rumbo/>** and add it to the Home Screen (iPad: Share →
   Add to Home Screen; Android: Install app).
2. Open it from the Home Screen and enter the vault's repository and a GitHub token.
3. **New versions wait for you:** when one has downloaded, a dot appears on ☰ and on Settings. Tap
   Settings → **Update Rumbo** to switch to it.

The [user guide](docs/user-guide.md) covers all of it: setup, reading, editing, sync and conflicts,
and updates.

## Documentation

| For | Read |
|---|---|
| Using the app | [docs/user-guide.md](docs/user-guide.md) |
| How it is built | [docs/architecture.md](docs/architecture.md) |
| Sync with GitHub and Emacs | [docs/sync.md](docs/sync.md) |
| How edits keep the file's bytes and blank lines | [docs/editing-model.md](docs/editing-model.md) |
| Running, testing, building and shipping | [docs/development.md](docs/development.md) |
| The design prototype and its switches | [docs/prototype.md](docs/prototype.md) |

## Develop

```sh
npm install                  # once: the test dependencies
npm test                     # the tests
uv run prototype/serve.py    # the design prototype at http://127.0.0.1:8650/
node tools/build.mjs         # build the app into dist/
```

A push to `main` tests, builds and publishes the app to GitHub Pages. See
[docs/development.md](docs/development.md) for everything else.

## Licences

Fonts are under the SIL Open Font License; Material Symbols under Apache 2.0. The vendored
libraries' licences are beside them in `app/vendor/`. The Rumbo icon was drawn for this project.
