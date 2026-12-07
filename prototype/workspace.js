// Read the viewer's settings out of the vault's own workspace.org, so Emacs and the viewer share
// one source: file icons, folder icons, whole-folder icons, the folder order, the context tags
// (their meanings and kinds) and the situations. Only the literal forms workspace.org uses are
// understood; anything else is ignored.

/** Drop `;` comments, but not a `;` inside a string (or the character `?;`). */
function stripComments(src) {
  let out = "";
  let inStr = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      out += c;
      if (c === "\\") out += src[++i] ?? "";
      else if (c === '"') inStr = false;
    } else if (c === '"') {
      inStr = true;
      out += c;
    } else if (c === "?" && i + 1 < src.length) {
      // A character literal: ?a, ?\; or ?\" never starts a string or a comment.
      out += c + src[++i];
      if (src[i] === "\\" && i + 1 < src.length) out += src[++i];
    } else if (c === ";") {
      while (i < src.length && src[i] !== "\n") i++;
      if (i < src.length) out += "\n";
    } else out += c;
  }
  return out;
}

function lispBlocks(text) {
  const out = [];
  const re = /#\+begin_src\s+emacs-lisp[^\n]*\n([\s\S]*?)#\+end_src/gi;
  for (const m of text.matchAll(re)) out.push(stripComments(m[1]));
  return out.join("\n");
}

/** The parenthesised form that starts at `start` (which must point at "("), or "". */
function sexpAt(src, start) {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return src.slice(start, i + 1);
  }
  return "";
}

function formAfter(src, head) {
  const at = src.indexOf(head);
  if (at < 0) return "";
  let open = src.lastIndexOf("(", at);
  return sexpAt(src, open);
}

/** The entries of the quoted list set to `name` (`(setq name '((…) (…)))`), each as its source. */
function listEntries(src, name) {
  const at = src.search(new RegExp(`\\bsetq\\s+${name.replace(/[/]/g, "\\/")}\\s`));
  if (at < 0) return [];
  const q = src.indexOf("'(", at);
  if (q < 0) return [];
  const list = sexpAt(src, q + 1);
  const out = [];
  for (let i = 1; i < list.length - 1; i++) {
    if (list[i] !== "(") continue;
    const entry = sexpAt(list, i);
    if (!entry) break;
    out.push(entry);
    i += entry.length - 1;
  }
  return out;
}

/** A plist's string values: `(:name "audio" :means "…")` → {name: "audio", means: "…"}. */
function plistStrings(entry) {
  const out = {};
  for (const m of entry.matchAll(/:([\w-]+)\s+"((?:[^"\\]|\\.)*)"/g)) out[m[1]] = m[2].replace(/\\(.)/g, "$1");
  return out;
}

function pairs(form) {
  const map = {};
  for (const m of form.matchAll(/\(\s*"([^"]+)"\s*\.\s*"([^"]+)"\s*\)/g)) map[m[1]] = m[2];
  return map;
}

export function parseWorkspace(text) {
  const src = lispBlocks(text || "");
  const fileIcons = {};
  // ps/material-icons-add may be called more than once; merge them all.
  let idx = 0;
  while ((idx = src.indexOf("ps/material-icons-add", idx)) >= 0) {
    Object.assign(fileIcons, pairs(sexpAt(src, src.lastIndexOf("(", idx))));
    idx += 10;
  }
  const folderIcons = pairs(formAfter(src, "ps/material-icons-folder-map"));
  const folderContentIcons = pairs(formAfter(src, "ps/material-icons-folder-contents-map"));

  let order = { head: [], tail: [] };
  const orderForm = formAfter(src, "ps/file-tree-order");
  if (orderForm) {
    const tokens = [...orderForm.matchAll(/"([^"]+)"|(:rest)/g)].map((m) => m[1] || m[2]);
    const rest = tokens.indexOf(":rest");
    order = rest < 0 ? { head: tokens, tail: [] } : { head: tokens.slice(0, rest), tail: tokens.slice(rest + 1) };
  }

  // ps/context-tags: (:name "audio" :key ?a :kind "affordance" :means "…"), in the order written.
  const tags = {};
  for (const entry of listEntries(src, "ps/context-tags")) {
    const p = plistStrings(entry);
    if (p.name) tags[p.name] = { means: p.means || "", kind: p.kind || "" };
  }

  // ps/situations: (:key "m" :name "A spare minute" :hint "…" :icon "…" :query "think|micro").
  // As in Emacs, an entry without a key or a query is dropped.
  const situations = [];
  for (const entry of listEntries(src, "ps/situations")) {
    const p = plistStrings(entry);
    if (!p.key || !p.query) continue;
    situations.push({ key: p.key, name: p.name || p.key, hint: p.hint || "", icon: p.icon || "", query: p.query });
  }

  return { fileIcons, folderIcons, folderContentIcons, order, tags, situations };
}

/** Sort folder names the way the Emacs file tree does: pinned head, alphabetical middle, pinned tail. */
export function sortFolders(names, order) {
  const rank = (n) => {
    const h = order.head.indexOf(n);
    if (h >= 0) return [0, h];
    const t = order.tail.indexOf(n);
    if (t >= 0) return [2, t];
    return [1, 0];
  };
  return [...names].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    return ra[0] - rb[0] || ra[1] - rb[1] || (a < b ? -1 : a > b ? 1 : 0);
  });
}
