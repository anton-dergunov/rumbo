import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseOrg } from "../app/org.js";
import { parseWorkspace } from "../app/workspace.js";
import { parseMatch, matches, headingTags, situationItems, queryTags } from "../app/situations.js";

const file = (path, text) => ({ path, doc: parseOrg(text) });
const titles = (r) => r.items.map((i) => i.heading.title);

test("match: clauses, AND, NOT and the no-parentheses distribution", () => {
  assert.deepEqual(parseMatch("think|micro").clauses, [{ need: ["think"], not: [] }, { need: ["micro"], not: [] }]);
  assert.deepEqual(parseMatch("easy+fun").clauses, [{ need: ["easy", "fun"], not: [] }]);
  assert.deepEqual(parseMatch("easy&fun").clauses, [{ need: ["easy", "fun"], not: [] }]);
  const off = parseMatch("phone-online|video-online").clauses;
  assert.deepEqual(off, [{ need: ["phone"], not: ["online"] }, { need: ["video"], not: ["online"] }]);
  assert.ok(matches(off, new Set(["phone"])));
  assert.ok(!matches(off, new Set(["phone", "online"])));
  assert.ok(matches(off, new Set(["video", "easy"])));
  assert.ok(!matches(off, new Set(["easy"])));
  assert.ok(matches(parseMatch("-online").clauses, new Set([])), "a lone NOT matches untagged tasks, as in Org");
  assert.deepEqual(parseMatch(" download ").clauses, [{ need: ["download"], not: [] }]);
});

test("match: what Rumbo can't read is an error, never a guess", () => {
  for (const q of ["", "phone/NEXT", 'PRIORITY="A"', "{^ph}", "phone||video", "(phone|video)-online"]) {
    assert.ok(parseMatch(q).error, q);
  }
  assert.deepEqual([...queryTags("phone-online|video-online")], ["phone", "video"]);
  assert.deepEqual([...queryTags("phone/NEXT")], []);
});

test("tags are inherited as Org does: FILETAGS, ancestors, own", () => {
  const f = file("a.org", "#+FILETAGS: :home:\n* Section :think:\n** TODO Task :phone:\n* Other\n** TODO Plain\n");
  const [, task, , plain] = f.doc.headings;
  assert.deepEqual([...headingTags(f.doc, task)].sort(), ["home", "phone", "think"]);
  assert.deepEqual([...headingTags(f.doc, plain)], ["home"]);
});

test("situation items: open tasks only, priority first, then file order", () => {
  const a = file("a.org", "* TODO One :phone:\n* DONE Done :phone:\n* Heading :phone:\n* WAIT Waiting :phone:\n* TODO [#C] Low :phone:\n");
  const b = file("b.org", "* MAYB Maybe :video:\n* TODO [#A] Urgent :phone:\n* TODO Online :phone:online:\n* NEXT Next :phone:\n");
  const r = situationItems([a, b], { query: "phone-online|video-online" });
  assert.equal(r.error, undefined);
  assert.deepEqual(titles(r), ["Urgent", "One", "Waiting", "Maybe", "Next", "Low"]);
  assert.ok(r.items[0].tags.has("phone"));
  const bad = situationItems([a, b], { query: "phone/NEXT" });
  assert.ok(bad.error);
  assert.deepEqual(bad.items, []);
});

test("workspace: situations and context tags, in the order written", () => {
  const ws = parseWorkspace(readFileSync(new URL("../prototype/sample-vault/workspace.org", import.meta.url), "utf8"));
  assert.deepEqual(ws.situations[0], { key: "m", name: "A spare minute", hint: "gym sets, a queue, waiting", icon: "hourglass_top", query: "think|micro" });
  assert.equal(ws.situations.find((s) => s.key === "o").query, "phone-online|video-online");
  assert.equal(ws.tags.online.kind, "restriction");
  assert.equal(ws.tags.audio.kind, "affordance");
  assert.equal(ws.tags["A spare minute"], undefined, "situations are not tags");
});

test("workspace: parentheses and semicolons inside strings, comments and dropped entries", () => {
  const org = `#+begin_src emacs-lisp
  (setq ps/context-tags
        '((:name "fun" :key ?f :kind "affordance" :means "Enjoyable (really); not virtuous.")
          ;; (:name "gone" :means "commented out")
          (:name "semi" :key ?\\; :means "A key that is a semicolon.")))
  (setq ps/situations
        '((:key "b" :name "Low battery" :hint "evening; a bad day" :icon "battery_low" :query "easy+fun")
          (:name "No key" :query "fun")
          (:key "x" :name "No query")))
#+end_src
`;
  const ws = parseWorkspace(org);
  assert.equal(ws.tags.fun.means, "Enjoyable (really); not virtuous.");
  assert.equal(ws.tags.gone, undefined);
  assert.equal(ws.tags.semi.means, "A key that is a semicolon.");
  assert.deepEqual(ws.situations.map((s) => [s.key, s.hint]), [["b", "evening; a bad day"]]);
  assert.deepEqual(parseWorkspace("").situations, []);
});
