#!/usr/bin/env node
// When each item and pack entered the catalog (operations/catalog-added-date.md): data/added.json keeps the day each id
// first showed up in data/catalog.json. A run gives a new id the run day and drops an id that left. It never reads the
// git history (the Actions checkout is shallow), except `--seed`, run once by hand on a full clone.
// Usage: node scripts/added.mjs [--seed]  (or npm run added)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const ADDED_FILE = join(ROOT, "data", "added.json");
/** A day as the file keeps it (R2). */
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v) => typeof v === "string" && DAY_RE.test(v);

/**
 * The next file for a catalog (R2 to R4): each item and pack id of `catalogo` with its stored day, or `date` when it has
 * none or a malformed one; ids that left are dropped. Ids sorted, so the same data gives the same file.
 */
export function nextAdded(stored, catalogo, date) {
  const pick = (ids, known) => Object.fromEntries([...new Set(ids)].sort().map((id) => [id, isDay(known?.[id]) ? known[id] : date]));
  return {
    version: 1,
    items: pick((catalogo.itens || []).map((m) => m.id), stored?.items),
    packs: pick((catalogo.pacotes || []).map((p) => p.id), stored?.packs),
  };
}

/** The day of an item or pack for the public catalog (R6): the stored one, otherwise `today`. */
export function addedDay(added, kind, id, today) {
  const day = added?.[kind]?.[id];
  return isDay(day) ? day : today;
}

/** The text of a file, or null when it does not exist (read once, with no check before it). */
function readText(file) {
  try {
    return readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

/** The stored file, or null when it does not exist. Invalid JSON throws (R5). */
export function readStored(file = ADDED_FILE) {
  const raw = readText(file);
  return raw === null ? null : JSON.parse(raw);
}

/**
 * The first day of each id in the git history of data/catalog.json, oldest commit first (R7), following the file across
 * renames (english-names R17): each commit is read under the name the file had then. Needs a full clone.
 */
export function seedFromHistory(root = ROOT) {
  const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  const items = {};
  const packs = {};
  const commits = git(["log", "--follow", "--name-only", "--format=%x00%H %cs", "--", "data/catalog.json"])
    .split("\0")
    .slice(1)
    .map((chunk) => {
      const [head, ...names] = chunk.trim().split("\n");
      const [sha, day] = head.split(" ");
      return { sha, day, path: names.map((name) => name.trim()).filter(Boolean).pop() };
    })
    .reverse();
  for (const { sha, day, path } of commits) {
    let c;
    try {
      c = JSON.parse(git(["show", `${sha}:${path}`]));
    } catch {
      continue;
    }
    for (const m of c.itens || []) items[m.id] ??= day;
    for (const p of c.pacotes || []) packs[p.id] ??= day;
  }
  return { version: 1, items, packs };
}

const text = (value) => JSON.stringify(value, null, 1) + "\n";

/** Runs on data/ and writes the file when it changes (R5). Returns how many ids came in and left. */
export function run({ file = ADDED_FILE, date = new Date().toISOString().slice(0, 10), catalogo, seed = false } = {}) {
  const current = readText(file);
  const stored = seed ? seedFromHistory() : current === null ? null : JSON.parse(current);
  const next = nextAdded(stored, catalogo || JSON.parse(readFileSync(join(ROOT, "data", "catalog.json"), "utf8")), date);
  const count = (kind, a, b) => Object.keys(a?.[kind] || {}).filter((id) => !(id in (b?.[kind] || {}))).length;
  const came = count("items", next, stored) + count("packs", next, stored);
  const left = count("items", stored, next) + count("packs", stored, next);
  if (current === text(next)) return { written: false, came, left };
  writeFileSync(file, text(next));
  return { written: true, came, left };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = run({ seed: process.argv.includes("--seed") });
    console.log(r.written ? `Entrada no catálogo: ${r.came} id(s) novo(s), ${r.left} saíram.` : "Entrada no catálogo: nada novo.");
  } catch (e) {
    console.error(`Entrada no catálogo parada: ${e.message}`);
    process.exit(1);
  }
}
