// The situation views: "what can I do here?". A situation is a saved tag search from the vault's
// workspace.org (situations.js has the matching); its page lists the open tasks it finds with the
// agenda's rows, each with its state shape.
//
// "Situations" in the views list opens a page of large cards, one per situation. A card opens its
// list; the list's title is a ▾ switcher to the other situations, and Back returns to the cards.
// Tasks tagged :standing: (never done, worth doing again) go in an "Any time" group at the end.

import { h, icon } from "./ui.js";
import { state, update, actions } from "./state.js";
import { listBody, groupToggle } from "./agenda.js";
import { closeBtn } from "./outline.js";
import { queryTags } from "./situations.js";

const PAGE_ICON = "my_location";

/** The situation the page shows: the one in the URL if the vault still has it, else the cards. */
export function shownSit(model) {
  return state.sit && model.situations.some((s) => s.key === state.sit) ? state.sit : null;
}

function count(model, s) {
  const r = model.situation(s.key);
  return r.error ? "?" : r.items.length;
}

const sitIcon = (s, cls = "") => icon(s.icon || PAGE_ICON, cls);

// ------------------------------------------------------------ choosing

/** The page of cards: a large card per situation, the last one opened outlined. */
function cards(model) {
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
            class: `sit-card${n === 0 ? " none" : ""}${s.key === state.lastSit ? " last" : ""}`,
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

/** The switcher under the list's title: the situations as compact rows with their counts. */
export function sitSwitcher(model) {
  const on = state.view === "situations" ? shownSit(model) : null;
  return h(
    "div",
    { class: "sheet sit-sheet sit-pop" },
    h("div", { class: "sheet-head" }, h("strong", null, "Situations"), h("span", { class: "muted" }), closeBtn()),
    h(
      "div",
      { class: "sheet-body" },
      h(
        "div",
        { class: "sit-rows" },
        model.situations.map((s) =>
          h(
            "button",
            { class: `sit-row${s.key === on ? " on" : ""}`, onclick: () => actions.openSituation(s.key) },
            h("span", { class: "sr-ic" }, sitIcon(s)),
            h("span", { class: "sr-txt" }, h("span", { class: "sr-name" }, s.name)),
            h("span", { class: "sr-n" }, count(model, s)),
          ),
        ),
      ),
    ),
  );
}

// ------------------------------------------------------------ the page

/** Header items: the title (on a list, the ▾ switcher), the hint, List / By file. */
export function situationTools(model) {
  const key = shownSit(model);
  const sit = key && model.situations.find((s) => s.key === key);
  if (!sit) return [h("div", { class: "titlebar" }, h("span", { class: "view-title" }, icon(PAGE_ICON), h("span", { class: "t" }, "Situations"))), h("span", { class: "spacer" })];
  return [
    h(
      "div",
      { class: "titlebar" },
      h(
        "button",
        { class: "view-title sit-switch", "aria-haspopup": "dialog", title: "Other situations", onclick: () => update({ sheet: "sits" }) },
        sitIcon(sit),
        h("span", { class: "t" }, sit.name),
        icon("expand_more", "sw-ic"),
      ),
      sit.hint ? h("span", { class: "ag-date sit-hint" }, sit.hint) : null,
    ),
    h("span", { class: "spacer" }),
    groupToggle(),
  ];
}

function summary(items) {
  const files = new Set(items.map((it) => it.file)).size;
  return h("p", { class: "sit-sum" }, `${items.length} ${items.length === 1 ? "task" : "tasks"}${files > 1 ? ` in ${files} files` : ""}`);
}

export function renderSituation(model) {
  if (!model.situations.length) {
    return h(
      "div",
      { class: "agenda situation" },
      h("p", { class: "empty" }, "No situations yet. They are declared in the vault's workspace.org, under Situations (ps/situations)."),
    );
  }
  const key = shownSit(model);
  if (!key) return h("div", { class: "agenda situation" }, cards(model));

  const { sit, items, error } = model.situation(key);
  const root = h("div", { class: "agenda situation" });
  if (error) {
    root.append(h("p", { class: "empty" }, error, h("br"), h("span", { class: "muted" }, "Org's tag matches with |, + and - are understood.")));
    return root;
  }
  if (!items.length) {
    root.append(h("p", { class: "empty" }, "Nothing matches this situation right now."));
    return root;
  }
  root.append(summary(items));

  // Standing tasks get their own group only when the vault's context tags define :standing:.
  const standing = model.ws.tags.standing;
  const opts = { showState: true, hits: queryTags(sit.query), hideTags: standing ? ["standing"] : null };
  const any = standing ? items.filter((it) => it.tags.has("standing")) : [];
  const once = any.length ? items.filter((it) => !it.tags.has("standing")) : items;
  if (once.length) root.append(listBody(model, once, opts));
  if (any.length) {
    root.append(
      h(
        "section",
        { class: "sit-any" },
        h("h3", { class: "sit-any-head", title: standing.means || "" }, icon("all_inclusive"), h("span", null, "Any time"), h("span", { class: "n" }, any.length)),
        listBody(model, any, opts),
      ),
    );
  }
  return root;
}
