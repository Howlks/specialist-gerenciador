#!/usr/bin/env node
// What changed in the catalog (operations/catalog-changes-feed.md): compares today's public catalog with the snapshot
// stored in data/changes.json and keeps the newest 200 entries, which the site publishes as /feed.xml.
// Never reads the git history: the Actions checkout is shallow. Usage: node scripts/changes.mjs  (or npm run changes)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sealMarks } from "../packages/core/src/filters.ts";
import { buildPublicCatalog, effectiveLevel } from "./public-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const CHANGES_FILE = join(ROOT, "data", "changes.json");
/** How many entries the file keeps (R4). */
export const MAX_ENTRIES = 200;
const KIND_ORDER = ["added", "removed", "updated", "stalled"];
const FIELDS = ["seal", "version", "name"];

/** The version of the file: 2 since the seal says when the code was not read (R6). */
const FILE_VERSION = 2;

/** The seal of an item as its card shows it, by the core's rule: the effective level, "not-analyzed", or both joined with "+" (R2). */
export const sealOf = (item) => sealMarks(item, effectiveLevel(item.security)).join("+");
/** The level a seal stands for. */
const levelOf = (seal) => (seal === "not-analyzed" ? "ok" : String(seal).split("+")[0]);

/**
 * The snapshot of a public catalog (one that carries `security` and `gh`), by item id: name, seal, released commit,
 * archived and stale (R2).
 */
export function snapshotOf(catalog) {
  const out = {};
  const itens = [...(catalog.items || [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const item of itens) {
    out[item.id] = {
      name: item.name,
      seal: sealOf(item),
      version: item.security?.commit || null,
      archived: !!item.gh?.archived,
      stale: !!item.security?.findings?.some((a) => a.id === "parado"),
    };
  }
  return out;
}

/** The entries between two snapshots, for one day, in the order of R4. */
export function compareSnapshots(before, after, date) {
  const entries = [];
  for (const [id, now] of Object.entries(after)) {
    const was = before[id];
    if (!was) {
      entries.push({ date, kind: "added", id, name: now.name });
      continue;
    }
    const changes = {};
    for (const f of FIELDS) if ((was[f] ?? null) !== (now[f] ?? null)) changes[f] = { from: was[f] ?? null, to: now[f] ?? null };
    // The first release (no commit before) is not news, and a new commit alone moves every day on an active repository:
    // the version only shows next to a seal or name change, so it never floods the feed (R3).
    if (changes.version && changes.version.from === null) delete changes.version;
    if (changes.seal || changes.name) entries.push({ date, kind: "updated", id, name: now.name, changes });
    if (now.archived && !was.archived) entries.push({ date, kind: "stalled", id, name: now.name, reason: "archived" });
    else if (now.stale && !now.archived && !was.stale && !was.archived) entries.push({ date, kind: "stalled", id, name: now.name, reason: "stale" });
  }
  for (const [id, was] of Object.entries(before)) if (!after[id]) entries.push({ date, kind: "removed", id, name: was.name });
  return entries.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The comparison of two public catalogs with their seals, for the newsletter to reuse (R7). */
export const compareCatalogs = (oldCatalog, newCatalog, date) => compareSnapshots(snapshotOf(oldCatalog), snapshotOf(newCatalog), date);

/** A snapshot as text that ignores the order of ids and of keys, to tell a real change from a reorder (R5). */
const canonical = (snapshot) =>
  JSON.stringify(
    Object.keys(snapshot)
      .sort()
      .map((id) => [id, ...SNAPSHOT_KEYS.map((k) => snapshot[id]?.[k] ?? null)]),
  );
const SNAPSHOT_KEYS = ["name", "seal", "version", "archived", "stale"];

/**
 * The stored snapshot, to compare with `now`. A file of version 1 has the level alone: with the same level today, the seal
 * is taken as today's, so the first run after the change lists no item as changed (R6).
 */
function storedSnapshot(stored, now) {
  if (stored.version === FILE_VERSION) return stored.snapshot;
  return Object.fromEntries(Object.entries(stored.snapshot).map(([id, was]) => [id, now[id] && levelOf(now[id].seal) === was.seal ? { ...was, seal: now[id].seal } : was]));
}

/**
 * The next data/changes.json, or null when nothing changes (R5): without a stored snapshot, it only stores one; otherwise
 * the new entries go before the old ones and only the newest 200 stay. Items in another order are no change.
 */
export function nextChanges(stored, snapshot, date) {
  if (!stored || !stored.snapshot || typeof stored.snapshot !== "object") return { version: FILE_VERSION, snapshot, entries: [] };
  const fresh = compareSnapshots(storedSnapshot(stored, snapshot), snapshot, date);
  const old = Array.isArray(stored.entries) ? stored.entries : [];
  if (!fresh.length && stored.version === FILE_VERSION && old.length <= MAX_ENTRIES && canonical(stored.snapshot) === canonical(snapshot)) return null;
  return { version: FILE_VERSION, snapshot, entries: [...fresh, ...old].slice(0, MAX_ENTRIES) };
}

/** The stored file, or null when it does not exist. Invalid JSON throws (R6). */
export function readStored(file = CHANGES_FILE) {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8"));
}

const read = (name) => JSON.parse(readFileSync(join(ROOT, "data", name), "utf8"));
const readOptional = (name, fallback) => (existsSync(join(ROOT, "data", name)) ? read(name) : fallback);

/** Runs the comparison on data/ and writes the file when something changed. Returns what happened. */
export function run({ file = CHANGES_FILE, date = new Date().toISOString().slice(0, 10), inputs } = {}) {
  const stored = readStored(file);
  const data = inputs || {
    catalog: read("catalog.json"),
    stats: read("stats.json"),
    config: read("config.json"),
    security: readOptional("security.json", { repos: {} }),
    review: readOptional("security-review.json", {}),
  };
  const snapshot = snapshotOf(buildPublicCatalog(data));
  const next = nextChanges(stored, snapshot, date);
  if (!next) return { written: false, added: 0, first: false };
  writeFileSync(file, JSON.stringify(next, null, 1) + "\n");
  const first = !stored?.snapshot;
  return { written: true, added: first ? 0 : compareSnapshots(storedSnapshot(stored, snapshot), snapshot, date).length, first };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = run();
    if (!r.written) console.log("Mudanças do catálogo: nada novo.");
    else if (r.first) console.log("Mudanças do catálogo: retrato guardado, sem entradas na primeira vez.");
    else console.log(`Mudanças do catálogo: ${r.added} entrada(s) nova(s).`);
  } catch (e) {
    console.error(`Mudanças do catálogo paradas: ${e.message}`);
    process.exit(1);
  }
}
