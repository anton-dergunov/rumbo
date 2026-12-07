// Situations: saved tag searches named by circumstance ("On foot", "Screen in hand, offline"),
// declared in the vault's workspace.org as `ps/situations`. Each runs as Emacs's `tags-todo`:
// the open tasks whose tags (inherited the way Org inherits them) match the query, in Emacs's
// order: priority first, then file order. Pure, no DOM.

import { isOpen } from "./org.js";

/**
 * An Org tag match ("phone-online|video-online", "easy+fun") as clauses: a task matches when
 * any clause does, and a clause when every `need` tag is there and no `not` tag is. Org's match
 * syntax has no parentheses. Anything beyond tags (property tests, {regexps}, a /TODO part)
 * gives {error}: the view says it can't read the query rather than guess.
 */
export function parseMatch(query) {
  const q = (query || "").trim();
  if (!q) return { error: "The query is empty." };
  const clauses = [];
  for (const part of q.split("|")) {
    const text = part.trim();
    if (!text) return { error: `Rumbo can't read "${q}".` };
    const clause = { need: [], not: [] };
    let rest = text;
    while (rest) {
      const m = /^([+&-]?)([\w@#%]+)/.exec(rest);
      if (!m) return { error: `Rumbo can't read "${q}".` };
      (m[1] === "-" ? clause.not : clause.need).push(m[2]);
      rest = rest.slice(m[0].length).trimStart();
    }
    clauses.push(clause);
  }
  return { clauses };
}

/** Whether a set of tags matches parsed clauses. */
export function matches(clauses, tags) {
  return clauses.some((c) => c.need.every((t) => tags.has(t)) && c.not.every((t) => !tags.has(t)));
}

/** The tags a heading carries as Org sees them: #+FILETAGS, the ancestors' tags, then its own. */
export function headingTags(doc, h) {
  const out = new Set((doc.keywords.FILETAGS || "").split(/[:\s]+/).filter(Boolean));
  for (const p of h.path) for (const t of p.tags) out.add(t);
  for (const t of h.tags) out.add(t);
  return out;
}

// Org's priority-down with the default cookies: [#A] first, then none or [#B], then [#C].
const prioRank = (p) => (p === "A" ? 0 : p === "C" ? 2 : 1);

/**
 * The open tasks that match a situation, as {file, heading, tags} items in Emacs's order.
 * `files` must already be in agenda order. A query Rumbo can't read gives {error, items: []}.
 */
export function situationItems(files, sit) {
  const parsed = parseMatch(sit.query);
  if (parsed.error) return { error: parsed.error, items: [] };
  const items = [];
  for (const file of files) {
    for (const h of file.doc.headings) {
      if (!isOpen(h)) continue;
      const tags = headingTags(file.doc, h);
      if (matches(parsed.clauses, tags)) items.push({ file, heading: h, tags });
    }
  }
  // Array.prototype.sort is stable, so file order holds within a priority.
  items.sort((a, b) => prioRank(a.heading.priority) - prioRank(b.heading.priority));
  return { items };
}

/** The tags in a query that a task must have: drawn a little stronger on its row. */
export function queryTags(query) {
  const parsed = parseMatch(query);
  return new Set(parsed.error ? [] : parsed.clauses.flatMap((c) => c.need));
}
