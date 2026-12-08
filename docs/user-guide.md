# Using Rumbo

Rumbo shows your Org-mode planning vault on an iPad or an Android phone, and lets you make light
edits to it. Your vault stays in its git repository on GitHub. Each device keeps a full copy, so
Rumbo opens and works without a network, and sends your edits when it is back online. Emacs on the
desktop keeps working on the same files.

- [Installing](#installing)
- [Setup](#setup)
- [Getting a new version](#getting-a-new-version)
- [Finding your way](#finding-your-way)
- [A plan file](#a-plan-file)
- [The agenda](#the-agenda)
- [Situations](#situations)
- [Editing](#editing)
- [Obsidian notes](#obsidian-notes)
- [Sync](#sync)
- [Settings](#settings)
- [When something is wrong](#when-something-is-wrong)

## Installing

Rumbo is a web app that you add to the Home Screen. Open
**<https://anton-dergunov.github.io/rumbo/>**, then:

- **iPad:** in Safari, tap Share, then **Add to Home Screen**.
- **Android:** in Chrome, open the ⋮ menu and choose **Install app** (or **Add to Home screen**).

Then **open Rumbo from the Home Screen icon and do the Setup there.** On an iPad, the Home Screen
app keeps its data apart from Safari. A setup done in a Safari tab is not visible to the
installed app.

Always use the same address. Rumbo keeps your token and any unsent edits under the address it was
opened from, so a copy opened from another address starts empty.

## Setup

Rumbo asks for these once on each device:

| Field | What to enter |
|---|---|
| Vault repo | `owner/repo` of the GitHub repository that holds the Org vault |
| Branch | usually `main` |
| Token | a GitHub token (below) |
| Token expires on | the date GitHub showed when you made the token, or tick **The token has no expiry** |
| This device's name | a short name, such as `iPad` or `Phone`; it appears in the messages of the commits this device makes |
| Notes repo, Obsidian vault name | optional, for [Obsidian notes](#obsidian-notes) |

**Making the token.** On GitHub, go to Settings → Developer settings → Fine-grained tokens and
generate a new token:

- Repository access: the vault repository, plus the Obsidian notes repository if you use notes.
- Permissions: **Contents: Read and write** on the vault (Metadata: read comes with it).
  For the notes repository, read access is enough.

A simple way to get the token onto the iPad is to make it on the Mac and paste it through
Universal Clipboard. The token stays on the device and is sent only to GitHub.

**Connect and download** fetches the vault. After that, Rumbo opens from its own copy right away
and checks GitHub in the background.

## Getting a new version

**Rumbo never updates itself while you use it.** A new version would reload the page, and it could
interrupt you mid-edit. Instead:

1. When Rumbo comes to the foreground, and once an hour while it is open, it checks quietly for a
   new version and downloads it.
2. A small **dot** then appears on the **☰** button and next to **Settings**.
3. Open **Settings** and tap **Update Rumbo**. Rumbo waits for any sync to finish, then reloads
   as the new version.

Until you tap **Update Rumbo**, you keep the version you have, even after closing and reopening the
app.

**To see which version is running,** open Settings → About → **Version**. It shows a version
number and a build code, such as `0.1.0 (d4b9e5fc84)`. The build code changes with every published
version.

**If you expect a new version and see no dot:**

- A newly published version takes a minute or two to reach the website.
- Switch to another app and back, so Rumbo checks again. Closing Rumbo from the app switcher and
  opening it again works too.
- Give it a few seconds to download, then look for the dot again.

**Don't delete and reinstall the app to force an update.** That deletes the device's copy, its
setup and any edits it hasn't sent yet.

## Finding your way

The navigation list has **Views** first (Agenda and Situations), then your folders and files. At
the bottom are **What the marks mean** and **Settings**.

- **Phone:** ☰ opens the list as a drawer.
- **Tablet:** a narrow rail of icons sits at the side. ☰ on the rail opens the list with names. In
  Settings → Tablet navigation, you can hide the rail and use the drawer, as on a phone.
- **Wide screens:** the list is a sidebar.

The main area shows one view or one file at a time. The **‹ ›** buttons in the header go back and
forward through the places you have opened, and each place keeps its scroll position. When you
reopen the app, Rumbo returns to where you were.

## A plan file

The header shows the file's name and the path of the section you are focused on. Each part of the
path can be tapped.

**Task states** are drawn as a shape before the title, never as words:

| Shape | State |
|---|---|
| empty ring | to do |
| filled dot | next |
| half-filled dot | in progress |
| pause bars | waiting |
| dashed ring | maybe |

A faint task is done. It stays in place until you delete it. An outlined **A** in the right margin
marks high priority. **What the marks mean**, at the bottom of the navigation list, shows all of
these.

- **Folding:** **Sections**, **Tasks** and **All** work like Shift-Tab in Emacs. On a phone it is one
  button that cycles through them, and a keyboard's Shift-Tab does the same. Tapping a heading opens
  or closes just that heading. A collapsed section shows a small chip with its counts.
- **Focus:** the **›** button on a section narrows the page to that section. Tap the file name, or a
  higher section in the header's path, to go back up.
- **Contents** (the list icon in the header) lists the top sections, for jumping around a long file.
- **Notes:** a tap on a task shows or hides its notes. A plain tap never edits anything.

## The agenda

The agenda collects three groups from every file: **High priority**, **In progress** and
**Next up**. A task appears only once, in the first group that fits it.

- Each row shows the task's icon, its title, and below that its file, section and tags.
- Tap a row to see its notes, and **Open in …** to jump to the task in its file.
- **List / By file** switches between one list and the same rows grouped by file.
- The task icons come from Emacs. When Emacs hasn't chosen an icon for a new task yet, Rumbo guesses
  one on the device. The first guess downloads a small model (about 145 MB) once. Guesses stay on
  this device and are replaced when Emacs's icon arrives.

The agenda is read-only. Edit tasks in their files.

## Situations

A situation is a saved tag search from the vault's `workspace.org`, named after where you are or
what you have at hand, such as "On foot" or "Screen in hand, offline". It answers "what can I do
here, now?"

- **Situations** under Views opens **Where are you?**: a card for each situation with its icon,
  name, hint and number of tasks. The one you opened last is outlined.
- A card opens that situation's list. Tap the title (with its **▾**) to switch to another
  situation. Back returns to the cards.
- The list shows open tasks in the same order as Emacs: priority A first, then file order. Tags
  inherited from the file and from parent headings count.
- Tasks tagged `:standing:` (things that can be done again and again) are gathered in an
  **Any time** group at the end.
- If Rumbo can't read a situation's search, it says so rather than guess.

Situations are read-only, like the agenda.

## Editing

Edits happen in a file's view only. There are two ways in, and both work at any time.

**Swipe** a task row for quick changes:

- **Right:** **Done** and **State**.
- **Left:** **More** (the full action menu) and **Delete**.

A swipe only reveals the buttons. Nothing changes until you tap one.

**Edit mode** is for bigger changes and reordering. Tap the pencil in the header (or press E on a
keyboard), and tap **Done** to leave. In edit mode:

- every row shows **⋯** (actions) and a drag handle; drag a row to move it;
- tap a state shape to change the state;
- tap a task to open its dialog;
- **Add task** and **Add section** rows appear.

**The action menu** has the states, priority, tags, scheduled and deadline dates, Edit…, adding a
task or section, **Move…** (up, down, promote, demote, or to any section of any file), **Remove done
tasks** for a section, and **Delete**. Deleting a section asks first. A task is deleted at once,
and Undo brings it back.

**The task dialog** edits the title, state, priority, dates, tags (from `workspace.org`, with
their meanings) and the notes, as raw Org text kept exactly as typed. The same dialog adds new
tasks and sections.

**Undo:** each edit shows a message with **Undo**. ⌘Z on a keyboard also undoes.

Rumbo changes only the lines you edit. Every other line of the file, including blank lines and
spacing, stays exactly as it was. Files with old Mac (CR) line endings are shown but can't be
edited.

## Obsidian notes

Links such as `[[obsidian:Note name]]` open the note inside Rumbo, read-only, with an
**Open in Obsidian** button. Back returns to where you were. Links inside the note open further
notes the same way.

This needs **Notes repo** and **Obsidian vault name** in Setup, and a network connection. Rumbo
fetches notes from GitHub when you open them and doesn't keep them after the app closes. Offline,
only **Open in Obsidian** is offered, except for notes already opened in this session.

## Sync

Every edit is saved on the device at once, as a commit. Rumbo sends it to GitHub a few seconds
later, and it reaches Emacs on the Mac within about a minute. Rumbo also checks GitHub every minute
while it is open, and whenever it comes to the foreground.

When everything is up to date, the header shows nothing. Otherwise a mark appears; tap it for the
**Sync** page:

| Mark | Meaning |
|---|---|
| cloud crossed out — **Offline** | No connection, or GitHub itself failed. Edits are kept, and Rumbo retries on its own. |
| clock — **Sync is waiting** | GitHub's hourly request limit was reached. Rumbo waits until it resets. |
| warning — **Sync needs you** | Something only you can decide: a conflict, an expired token, or a missing repo. |

**The Sync page** (also in Settings → Sync) shows where this device stands: the branch, the commit
it is at, the commits it hasn't sent yet with their changes, the history on GitHub, and a log.
**Check now** syncs at once.

**When the Mac changed the same file.** Usually Rumbo repeats your edit on the new text, such as
"mark this task done", and nothing needs doing. If your edit and the Mac's change touch the same
lines, Rumbo stops sending and shows **A file to settle** at the top of the Sync page, with both
versions side by side. Choose one:

- **Keep GitHub's:** take the Mac's version of that file. Your edits to it are first saved to a
  rescue branch on GitHub, so nothing is lost.
- **Keep mine:** your version is written over GitHub's. GitHub's text stays in the history.
- **Rescue and stop:** save your edits to a rescue branch, take GitHub's version, and finish the
  merge on the Mac (in Magit).

**Ways out**, always on the Sync page:

- **Push my changes to a branch:** sends your unsent commits to a new branch named
  `rumbo/rescue-<date>-<time>`, without touching `main`.
- **Download everything:** a zip of the files, the unsent commits as patches and the sync state
  (never the token), to share or save.
- **Reset to GitHub:** forget this device's copy and download it again. If anything is unsent, it
  offers the rescue branch first.

Rumbo never sends a file with conflict markers in it, and never overwrites GitHub's history.

## Settings

- **Update Rumbo:** shown only when a new version is ready (see
  [Getting a new version](#getting-a-new-version)).
- **Theme:** Paper (the default), Slate, Dusk or Night.
- **Tablet navigation:** the icon rail, or the drawer as on a phone.
- **Sync:** the Sync page.
- **Token:** when it expires. Rumbo warns two weeks before. To cut off a lost device, revoke its
  token on GitHub.
- **This device:** the name used in commit messages.
- **About → Version:** the running version and its build code.

## When something is wrong

| What you see | What to do |
|---|---|
| A change you published doesn't show up | See [Getting a new version](#getting-a-new-version): look for the dot on ☰, then Settings → Update Rumbo. |
| **Offline** while online | Tap the mark, then **Check now**. Edits are safe on the device in the meantime. |
| **Sync needs you**, "sign in again" | The token expired or was revoked. Make a new one and enter it in Setup; unsent edits wait. |
| **A file to settle** | Choose one of the three answers above. If unsure, **Rescue and stop** loses nothing. |
| The vault on GitHub was rewritten (force-pushed) | Rumbo stops and asks. Push your changes to a branch, then reset to GitHub. |
