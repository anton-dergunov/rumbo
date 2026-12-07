// The situation views: "what can I do here?". A situation is a saved tag search from the vault's
// workspace.org (situations.js has the matching); its page lists the open tasks it finds with the
// agenda's rows, each with its state shape.
//
// Three ways to choose one, compared with the harness switch `situi`:
//   picker  "Situations" opens a page of large cards; the list's title is a ▾ switcher
//   chips   "Situations" opens the last situation, with a strip of chips over the list
//   sheet   "Situations" (and a button in the agenda's header) opens a sheet of rows
// Tasks tagged :standing: (never done) get a group of their own at the end, or a mark on the
// row (`standing`).

import { h, icon } from "./ui.js";
import { state, update, actions, lastSit } from "./state.js";
import { listBody, groupToggle } from "./agenda.js";
import { closeBtn } from "./outline.js";
import { queryTags } from "./situations.js";

const PAGE_ICON = "my_location";

/** The situation the page shows: the one in the URL, else (chips, sheet) the last one or the first. */
export function shownSit(model) {
  const has = (k) => k && model.situations.some((s) => s.key === k);
  if (has(state.sit)) return state.sit;
  if (state.situi === "picker") return null;
  return has(lastSit()) ? lastSit() : model.situations[0]?.key || null;
}

/** Where "Situations" in the views list lands: the cards, the last situation, or the sheet. */
export function openSituations(model) {
  if (state.situi === "sheet") return update({ sheet: "sits", drawer: false });
  const sit = state.situi === "chips" ? shownSit(model) : null;
  update({ view: "situations", sit, focus: null, drawer: false, sheet: null });
}

function count(model, s) {
  const r = model.situation(s.key);
  return r.error ? "?" : r.items.length;
}

const sitIcon = (s, cls = "") => icon(s.icon || PAGE_ICON, cls);

// ------------------------------------------------------------ choosing

/** The picker's page: a large card per situation. */
function cards(model) {
  const last = lastSit();
  return h(
    "div",
    { class: "sit-pick" },
    h("h2", { class: "sit-ask" }, "Where are you?"),
    h(
      "div",
      { class: "sit-cards" },
      model.situations.map((s) => {
        const n = count(model, s);
        return h(
          "button",
          {
            class: `sit-card${n === 0 ? " none" : ""}${s.key === last ? " last" : ""}`,
            "aria-label": `${s.name}, ${n} tasks`,
            onclick: () => actions.openSituation(s.key),
          },
          h("span", { class: "sc-top" }, sitIcon(s, "sc-ic"), h("span", { class: "sc-n" }, n)),
          h("span", { class: "sc-name" }, s.name),
          s.hint ? h("span", { class: "sc-hint" }, s.hint) : null,
        );
      }),
    ),
  );
}

/** The situations as rows, for the sheet and the picker's switcher. */
function sitRows(model, { compact = false } = {}) {
  const on = state.view === "situations" ? shownSit(model) : null;
  return h(
    "div",
    { class: `sit-rows${compact ? " compact" : ""}` },
    model.situations.map((s) =>
      h(
        "button",
        { class: `sit-row${s.key === on ? " on" : ""}`, onclick: () => actions.openSituation(s.key) },
        h("span", { class: "sr-ic" }, sitIcon(s)),
        h("span", { class: "sr-txt" }, h("span", { class: "sr-name" }, s.name), s.hint ? h("span", { class: "sr-hint" }, s.hint) : null),
        h("span", { class: "sr-n" }, count(model, s)),
      ),
    ),
  );
}

/** The sheet (variant `sheet`), or the switcher under the list's title (variant `picker`). */
export function sitSheet(model) {
  const pop = state.situi === "picker";
  return h(
    "div",
    { class: `sheet sit-sheet${pop ? " sit-pop" : ""}` },
    h("div", { class: "sheet-head" }, h("strong", null, pop ? "Situations" : "Where are you?"), h("span", { class: "muted" }), closeBtn()),
    h("div", { class: "sheet-body" }, sitRows(model, { compact: pop })),
  );
}

/** The chip strip over the list (variant `chips`). */
export function chipStrip(model) {
  const on = shownSit(model);
  if (!on) return null;
  return h(
    "div",
    { class: "sit-chips" },
    h(
      "div",
      { class: "sit-chips-in", role: "tablist", "aria-label": "Situations" },
      model.situations.map((s) =>
        h(
          "button",
          { class: `sit-chip${s.key === on ? " on" : ""}`, role: "tab", "aria-selected": String(s.key === on), onclick: () => actions.openSituation(s.key) },
          sitIcon(s),
          h("span", { class: "ch-name" }, s.name),
          h("span", { class: "ch-n" }, count(model, s)),
        ),
      ),
    ),
  );
}

/** The button that opens the sheet, in the agenda's and the situation's header (variant `sheet`). */
export function sitButton() {
  return h("button", { class: "btn icon-btn sit-open", title: "Situations", "aria-label": "Situations", onclick: () => update({ sheet: "sits" }) }, icon(PAGE_ICON));
}

// ------------------------------------------------------------ the page

/** Header items: the title (a switcher in the picker variant), the hint, List / By file. */
export function situationTools(model) {
  const key = shownSit(model);
  const sit = key && model.situations.find((s) => s.key === key);
  const pageTitle = h("span", { class: "view-title" }, icon(PAGE_ICON), h("span", { class: "t" }, "Situations"));
  if (!sit) return [h("div", { class: "titlebar" }, pageTitle)];
  let title;
  if (state.situi === "chips") title = pageTitle;
  else if (state.situi === "picker")
    title = h(
      "button",
      { class: "view-title sit-switch", "aria-haspopup": "dialog", onclick: () => update({ sheet: "sits" }) },
      sitIcon(sit),
      h("span", { class: "t" }, sit.name),
      icon("expand_more", "sw-ic"),
    );
  else title = h("span", { class: "view-title" }, sitIcon(sit), h("span", { class: "t" }, sit.name));
  return [
    h("div", { class: "titlebar" }, title, state.situi === "chips" || !sit.hint ? null : h("span", { class: "ag-date sit-hint" }, sit.hint)),
    h("span", { class: "spacer" }),
    groupToggle(),
    state.situi === "sheet" ? sitButton() : null,
  ];
}

function summary(sit, items) {
  const files = new Set(items.map((it) => it.file)).size;
  const bits = [`${items.length} ${items.length === 1 ? "task" : "tasks"}`];
  if (files > 1) bits.push(`in ${files} files`);
  return h("p", { class: "sit-sum" }, state.situi === "chips" && sit.hint ? h("span", { class: "sit-sum-hint" }, sit.hint) : null, bits.join(" "));
}

export function renderSituation(model) {
  const key = shownSit(model);
  if (!model.situations.length) {
    return h(
      "div",
      { class: "agenda situation" },
      h("p", { class: "empty" }, "No situations yet. They are declared in the vault's workspace.org, under Situations (ps/situations)."),
    );
  }
  if (!key) return h("div", { class: "agenda situation" }, cards(model));

  const { sit, items, error } = model.situation(key);
  const root = h("div", { class: "agenda situation" });
  if (model.sample) root.append(h("p", { class: "ag-sample" }, "Sample data"));
  if (error) {
    root.append(h("p", { class: "empty" }, error, h("br"), h("span", { class: "muted" }, "Org's tag matches with |, + and - are understood.")));
    return root;
  }
  if (!items.length) {
    root.append(h("p", { class: "empty" }, "Nothing matches this situation right now."));
    return root;
  }
  root.append(summary(sit, items));

  const hits = queryTags(sit.query);
  const hasStanding = !!model.ws.tags.standing;
  const isStanding = (it) => hasStanding && it.tags.has("standing");
  const base = { showState: true, hits, hideTags: hasStanding ? ["standing"] : null };

  if (hasStanding && state.standing === "group") {
    const once = items.filter((it) => !isStanding(it));
    const any = items.filter(isStanding);
    if (once.length) root.append(listBody(model, once, base));
    if (any.length) {
      root.append(
        h(
          "section",
          { class: "sit-any" },
          h(
            "h3",
            { class: "sit-any-head", title: model.ws.tags.standing.means || "" },
            icon("all_inclusive"),
            h("span", null, "Any time"),
            h("span", { class: "n" }, any.length),
          ),
          listBody(model, any, base),
        ),
      );
    }
  } else {
    const mark = { icon: "all_inclusive", title: "Standing: never done, worth doing again" };
    root.append(listBody(model, items, (it) => (isStanding(it) ? { ...base, mark } : base)));
  }
  return root;
}
