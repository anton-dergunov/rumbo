// Entry point: load the vault, wire actions, and redraw on every state change.

import { state, readUrl, setRenderer, update, actions, restoreFromUrl, FRAMES, rememberSit } from "./state.js";
import { openSituations } from "./situation.js";
import { loadVault } from "./data.js";
import { setModel, h } from "./ui.js";
import { setOutlineModel, reveal } from "./outline.js";
import { renderShell, sizeClass } from "./shell.js";
import { renderHarness } from "./harness.js";
import { setEditModel, onRedraw, undo } from "./edits.js";
import { mountLayer, setEditUiModel, setLayerSize, panelOpen } from "./edit-ui.js";

const viewport = document.getElementById("viewport");
// The app redraws into its own root; the editing layer beside it (dialogs, menus, the toast) is
// never redrawn, so a dialog keeps its text and the keyboard while the page under it changes.
const appRoot = h("div", { id: "app-root" });
viewport.append(appRoot);
mountLayer(viewport);
const models = new Map();
const scrolls = new Map();
let model = null;
let loading = null;

function viewportWidth() {
  return FRAMES[state.frame] ? FRAMES[state.frame][0] : window.innerWidth;
}

function applyFrame() {
  const f = FRAMES[state.frame];
  document.body.classList.toggle("framed", !!f);
  if (f) {
    const [w, hgt] = f;
    const scale = Math.min(1, (window.innerWidth - 40) / (w + 20), (window.innerHeight - 90) / (hgt + 20));
    viewport.style.setProperty("--fw", `${w}px`);
    viewport.style.setProperty("--fh", `${hgt}px`);
    viewport.style.setProperty("--fscale", scale.toFixed(3));
  }
  document.documentElement.dataset.theme = state.theme;
  const dark = state.theme === "dusk" || state.theme === "night";
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || (dark ? "#000" : "#fff");
  viewport.className = "";
}

function pickDefaultFile() {
  if (state.file && model.byPath.has(state.file)) return;
  const pref = ["ML/Ranking.org", "ML/ML.org"].find((p) => model.byPath.has(p));
  state.file = pref || (model.files.find((f) => f.counts.NEXT) || model.files[0])?.path || null;
}

async function ensureModel() {
  if (models.has(state.data)) {
    model = models.get(state.data);
    return true;
  }
  if (loading) return false;
  loading = loadVault(state.data)
    .then((m) => {
      models.set(state.data, m);
      loading = null;
      render();
    })
    .catch((err) => {
      loading = null;
      appRoot.replaceChildren(h("div", { class: "loading error" }, `Could not load the vault: ${err.message}`));
    });
  appRoot.replaceChildren(h("div", { class: "loading" }, "Reading the vault…"));
  return false;
}

function render() {
  applyFrame();
  renderHarness();
  if (!models.has(state.data)) {
    ensureModel();
    return;
  }
  model = models.get(state.data);
  setModel(model);
  setOutlineModel(model);
  setEditModel(model);
  setEditUiModel(model);
  pickDefaultFile();

  // Remember every scroller's position by name (data-scroll), so redraws and Back/Forward return
  // to where the reader was.
  for (const el of viewport.querySelectorAll("[data-scroll]")) scrolls.set(el.dataset.scroll, el.scrollTop);
  const width = viewportWidth();
  viewport.dataset.size = sizeClass(width);
  setLayerSize(sizeClass(width));
  appRoot.replaceChildren(renderShell(model, width));
  for (const el of viewport.querySelectorAll("[data-scroll]")) {
    if (scrolls.has(el.dataset.scroll)) el.scrollTop = scrolls.get(el.dataset.scroll);
  }
  // The chip strip scrolls sideways on a phone: keep the open situation's chip in sight.
  appRoot.querySelector(".sit-chips .sit-chip.on")?.scrollIntoView({ block: "nearest", inline: "center" });
}

actions.openFile = (path) => update({ view: "file", file: path, focus: null, sit: null, drawer: false, sheet: null });
actions.openView = (view) => (view === "situations" ? openSituations(model) : update({ view, focus: null, sit: null, drawer: false, sheet: null }));
actions.openSituation = (key) => {
  rememberSit(key);
  update({ view: "situations", sit: key, focus: null, drawer: false, sheet: null });
};

actions.reveal = (id) => reveal(id);

// Redraws that change the page's height above the reader (turning edit mode on or off, an edit) keep
// the row at the top of the file page where it was: same row, same distance from the top edge.
// A plain scrollTop would land somewhere else once "Add task" rows appear or titles wrap differently.
function fileScroller() {
  return appRoot.querySelector(".file-pane .pane-scroll");
}
const frameScale = () => viewport.getBoundingClientRect().width / viewport.offsetWidth || 1;

function topAnchor() {
  const sc = fileScroller();
  if (!sc) return null;
  const top = sc.getBoundingClientRect().top;
  for (const head of sc.querySelectorAll(".node > .head")) {
    const r = head.getBoundingClientRect();
    if (r.height && r.bottom > top + 1) return { id: head.parentElement.dataset.id, offset: (r.top - top) / frameScale(), scrollTop: sc.scrollTop };
  }
  return { id: null, offset: 0, scrollTop: sc.scrollTop };
}

function restoreAnchor(a, idMap = null) {
  const sc = fileScroller();
  if (!sc || !a) return;
  const id = a.id && idMap ? idMap.get(a.id) : a.id;
  const head = id && sc.querySelector(`.node[data-id="${id}"] > .head`);
  if (!head) {
    sc.scrollTop = a.scrollTop;
    return;
  }
  sc.scrollTop += (head.getBoundingClientRect().top - sc.getBoundingClientRect().top) / frameScale() - a.offset;
}

function anchored(fn, idMap) {
  const a = topAnchor();
  fn();
  restoreAnchor(a, idMap);
}

actions.setEditing = (on) => anchored(() => update({ editing: on }));
onRedraw((idMap) => anchored(() => update(), idMap));

actions.openHeading = (path, id) => {
  actions.openFile(path);
  requestAnimationFrame(() => requestAnimationFrame(() => reveal(id)));
};

readUrl();
if (window.innerWidth < 700 && state.frame === "none" && !new URLSearchParams(location.search).has("harness")) state.harness = false;
setRenderer(render);
window.addEventListener("popstate", restoreFromUrl);
let resizeRaf = 0;
window.addEventListener("resize", () => (resizeRaf ||= requestAnimationFrame(() => ((resizeRaf = 0), render()))));
const typing = (e) => e.target.closest?.("input, textarea, [contenteditable]");
document.addEventListener("keydown", (e) => {
  if (panelOpen()) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey && !typing(e) && state.view === "file") {
    e.preventDefault();
    undo();
    return;
  }
  if (e.key.toLowerCase() === "e" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e) && state.view === "file" && state.edit === "mode") {
    actions.setEditing(!state.editing);
    return;
  }
  if (e.key === "Escape" && state.editing && !state.sheet && !state.drawer) actions.setEditing(false);
  if (e.key === "Escape" && (state.sheet || state.drawer)) update({ sheet: null, drawer: false });
  if (e.key === "Tab" && e.shiftKey) {
    e.preventDefault();
    const order = ["overview", "tasks", "all"];
    state.overrides.delete(state.file);
    update({ fold: order[(order.indexOf(state.fold) + 1) % order.length] });
  }
});
update();
