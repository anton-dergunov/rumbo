#!/usr/bin/env node
// Each situation of the vault's workspace.org with the number of open tasks Rumbo finds for it, to
// compare with Emacs (C-c p S <key>). Local and read-only; the output names the vault's tasks with
// --list, so never commit it.
//
//   node tools/situation-check.mjs [--vault DIR] [--list]

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { buildModel } from "../app/data.js";
import { args, readVault } from "./vault.mjs";

const USAGE = "Usage: node tools/situation-check.mjs [--vault DIR] [--list]\nThe vault defaults to $PS_ORG_BASE, then :current in ~/.emacs.d/vaults.eld. --list also prints each situation's tasks.";

const { root } = args(USAGE);
const list = process.argv.includes("--list");
const wsPath = join(root, "workspace.org");
const records = readVault(root).map((f, i) => ({ ...f, sha: String(i), work: null }));
if (existsSync(wsPath)) records.push({ path: "workspace.org", sha: "ws", text: readFileSync(wsPath, "utf8"), work: null });
const model = buildModel(records);

if (!model.situations.length) {
  console.log("No situations in workspace.org (ps/situations).");
  process.exit(0);
}
const tagged = new Set();
for (const s of model.situations) {
  const { items, error } = model.situation(s.key);
  for (const it of items) tagged.add(it.heading.id);
  const files = new Set(items.map((it) => it.file)).size;
  console.log(`${s.key.padEnd(3)} ${(error ? "?" : String(items.length)).padStart(4)}  ${s.name}${error ? `  — ${error}` : `  (${files} file${files === 1 ? "" : "s"})`}   ${s.query}`);
  if (list) for (const it of items) console.log(`         ${it.heading.state.padEnd(5)}${it.heading.priority ? `[#${it.heading.priority}] ` : ""}${it.heading.title}  — ${it.file.path}`);
}
console.log(`\n${tagged.size} open tasks are in at least one situation.`);
