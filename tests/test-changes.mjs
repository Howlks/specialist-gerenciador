// What changed in the catalog (scripts/changes.mjs): the snapshot, the entries, the cut and the file
// (docs/specs/operations/catalog-changes-feed.md R1 to R7). Each test uses its own temp folder and removes it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_ENTRIES, compareCatalogs, compareSnapshots, nextChanges, readStored, run, snapshotOf } from "../scripts/changes.mjs";

const COMMIT_A = "a".repeat(40);
const COMMIT_B = "b".repeat(40);
const pub = (id, { name = id, level = "ok", reviewed, commit, archived = false, findings = [], read = true } = {}) => ({
  id,
  name,
  gh: { archived },
  security: { level, findings, reading: { coverage: read ? "full" : "none" }, ...(reviewed ? { reviewed: { level: reviewed } } : {}), ...(commit ? { commit } : {}) },
});
const catalog = (...items) => ({ items });
const snap = (o = {}) => ({ name: "x", seal: "ok", version: null, archived: false, stale: false, ...o });
const DAY = "2026-12-05";

function withTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "sa-changes-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the snapshot of an item: name, effective seal, released commit, archived and stale (R2)", () => {
  const s = snapshotOf(catalog(
    pub("a", { name: "A", level: "warning", reviewed: "ok", commit: COMMIT_A }),
    pub("b", { level: "risk", archived: true, findings: [{ id: "arquivado", level: "risk" }] }),
    pub("c", { level: "warning", findings: [{ id: "parado", level: "warning" }] }),
  ));
  assert.deepEqual(s.a, { name: "A", seal: "ok", version: COMMIT_A, archived: false, stale: false });
  assert.deepEqual(s.b, { name: "b", seal: "risk", version: null, archived: true, stale: false });
  assert.deepEqual(s.c, { name: "c", seal: "warning", version: null, archived: false, stale: true });
});

test("each kind of entry, with only the fields that changed (R3)", () => {
  const before = { kept: snap({ name: "Kept" }), gone: snap({ name: "Gone" }), seal: snap({ name: "Seal", version: COMMIT_A }), renamed: snap({ name: "Old" }) };
  const after = { kept: snap({ name: "Kept" }), fresh: snap({ name: "Fresh" }), seal: snap({ name: "Seal", seal: "warning", version: COMMIT_B }), renamed: snap({ name: "New" }) };
  assert.deepEqual(compareSnapshots(before, after, DAY), [
    { date: DAY, kind: "added", id: "fresh", name: "Fresh" },
    { date: DAY, kind: "removed", id: "gone", name: "Gone" },
    { date: DAY, kind: "updated", id: "renamed", name: "New", changes: { name: { from: "Old", to: "New" } } },
    { date: DAY, kind: "updated", id: "seal", name: "Seal", changes: { seal: { from: "ok", to: "warning" }, version: { from: COMMIT_A, to: COMMIT_B } } },
  ]);
});

test("the version alone writes no entry: neither the first release nor a new commit (R3)", () => {
  const before = { first: snap({ name: "First" }), moved: snap({ name: "Moved", version: COMMIT_A }), sealed: snap({ name: "Sealed" }) };
  const after = { first: snap({ name: "First", version: COMMIT_A }), moved: snap({ name: "Moved", version: COMMIT_B }), sealed: snap({ name: "Sealed", seal: "risk", version: COMMIT_B }) };
  // The seal change keeps its entry; the first release (from null) is never listed as a version change.
  assert.deepEqual(compareSnapshots(before, after, DAY), [
    { date: DAY, kind: "updated", id: "sealed", name: "Sealed", changes: { seal: { from: "ok", to: "risk" } } },
  ]);
  // The snapshot still moves, so the file is rewritten without a new entry.
  const versionsOnly = { first: after.first, moved: after.moved };
  const next = nextChanges({ version: 2, snapshot: { first: before.first, moved: before.moved }, entries: [] }, versionsOnly, DAY);
  assert.deepEqual(next, { version: 2, snapshot: versionsOnly, entries: [] });
});

test("items in another order are no change: the snapshot is sorted by id and the file is not rewritten (R5)", () => {
  const ordered = snapshotOf(catalog(pub("b"), pub("a"), pub("c")));
  assert.deepEqual(Object.keys(ordered), ["a", "b", "c"]);
  const stored = { version: 2, snapshot: { c: snap({ name: "c" }), a: snap({ name: "a" }), b: snap({ name: "b" }) }, entries: [] };
  assert.equal(nextChanges(stored, { a: snap({ name: "a" }), b: snap({ name: "b" }), c: snap({ name: "c" }) }, DAY), null);
});

test("stalled: archived turned true, or parado appeared on an item that is not archived (R3)", () => {
  const before = { arch: snap({ stale: true }), stale: snap(), both: snap(), still: snap({ stale: true }), back: snap({ archived: true }) };
  const after = { arch: snap({ archived: true, seal: "risk" }), stale: snap({ stale: true, seal: "warning" }), both: snap({ archived: true, stale: true }), still: snap({ stale: true }), back: snap({ archived: true, stale: true }) };
  const entries = compareSnapshots(before, after, DAY);
  assert.deepEqual(entries.filter((e) => e.kind === "stalled").map((e) => [e.id, e.reason]), [["arch", "archived"], ["both", "archived"], ["stale", "stale"]]);
  // The archived item that also changed seal gets both entries.
  assert.deepEqual(entries.filter((e) => e.id === "arch").map((e) => e.kind), ["updated", "stalled"]);
});

test("compareCatalogs compares two public catalogs with their seals (R7)", () => {
  const entries = compareCatalogs(catalog(pub("a", { commit: COMMIT_A })), catalog(pub("a", { level: "risk", commit: COMMIT_A }), pub("b")), DAY);
  assert.deepEqual(entries.map((e) => [e.kind, e.id]), [["added", "b"], ["updated", "a"]]);
  assert.deepEqual(entries[1].changes, { seal: { from: "ok", to: "risk" } });
});

test("the seal of the snapshot says when the code was not read, as the card does (R2)", () => {
  const seals = snapshotOf(catalog(pub("a"), pub("b", { read: false }), pub("c", { level: "warning", read: false }), pub("d", { level: "risk", reviewed: "ok", read: false })));
  assert.deepEqual(Object.values(seals).map((s) => s.seal), ["ok", "not-analyzed", "warning+not-analyzed", "not-analyzed"]);
  const entries = compareCatalogs(catalog(pub("a")), catalog(pub("a", { read: false })), DAY);
  assert.deepEqual(entries.map((e) => e.changes), [{ seal: { from: "ok", to: "not-analyzed" } }]);
});

test("a file of version 1, with the level alone, lists no item as changed on the first run, but a new level is (R6)", () => {
  const now = { a: snap({ seal: "not-analyzed" }), b: snap({ seal: "warning+not-analyzed" }), c: snap({ seal: "risk" }) };
  const next = nextChanges({ version: 1, snapshot: { a: snap(), b: snap({ seal: "warning" }), c: snap() }, entries: [] }, now, DAY);
  assert.deepEqual(next, { version: 2, snapshot: now, entries: [{ date: DAY, kind: "updated", id: "c", name: "x", changes: { seal: { from: "ok", to: "risk" } } }] });
  assert.equal(nextChanges(next, now, DAY), null);
});

test("the first run only stores the snapshot; a run with nothing new rewrites nothing (R5)", () => {
  const s = { a: snap() };
  assert.deepEqual(nextChanges(null, s, DAY), { version: 2, snapshot: s, entries: [] });
  assert.deepEqual(nextChanges({ version: 2 }, s, DAY), { version: 2, snapshot: s, entries: [] });
  assert.equal(nextChanges({ version: 2, snapshot: s, entries: [] }, s, DAY), null);
});

test("new entries go first and only the newest 200 stay (R4)", () => {
  const old = Array.from({ length: MAX_ENTRIES }, (_, n) => ({ date: "2026-11-01", kind: "added", id: `old-${n}`, name: "x" }));
  const next = nextChanges({ version: 2, snapshot: { a: snap() }, entries: old }, { a: snap(), b: snap({ name: "B" }) }, DAY);
  assert.equal(next.entries.length, MAX_ENTRIES);
  assert.deepEqual(next.entries[0], { date: DAY, kind: "added", id: "b", name: "B" });
  assert.equal(next.entries.at(-1).id, `old-${MAX_ENTRIES - 2}`);
});

const inputs = (items, security = { repos: {} }) => ({
  catalog: { version: 1, categories: {}, kinds: {}, environments: {}, prerequisites: {}, items, packs: [] },
  stats: { updatedAt: DAY, repos: { "o/a": { stars: 900, push: DAY }, "o/b": { stars: 900, push: DAY, archived: true } } },
  config: { brand: { name: "SA" }, curation: { starThreshold: 500 } },
  security,
  review: {},
});
const item = (id, repo, name = id) => ({ id, name, repo, kind: "app", env: ["ccpc"], i: { t: "info", msg: "x" } });

test("run: builds the public catalog, stores the snapshot, then writes the entries of the next run (R1, R5, R6)", () => {
  withTemp((dir) => {
    const file = join(dir, "changes.json");
    assert.deepEqual(run({ file, date: DAY, inputs: inputs([item("a", "o/a")]) }), { written: true, added: 0, first: true });
    const first = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(Object.keys(first), ["version", "snapshot", "entries"]);
    assert.deepEqual(first.entries, []);
    // The seal is the build's own: the fake repository lacks some of the stats the checks read.
    assert.ok(["not-analyzed", "warning+not-analyzed"].includes(first.snapshot.a.seal), first.snapshot.a.seal);
    assert.deepEqual(run({ file, date: DAY, inputs: inputs([item("a", "o/a")]) }), { written: false, added: 0, first: false });
    // An item that comes in already archived is only "added"; the one that left keeps its stored name.
    assert.deepEqual(run({ file, date: "2026-12-06", inputs: inputs([item("b", "o/b", "Bee")]) }), { written: true, added: 2, first: false });
    const stored = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(stored.entries, [
      { date: "2026-12-06", kind: "added", id: "b", name: "Bee" },
      { date: "2026-12-06", kind: "removed", id: "a", name: "a" },
    ]);
    assert.deepEqual(stored.snapshot.b, { name: "Bee", seal: "risk+not-analyzed", version: null, archived: true, stale: false });
  });
});

test("a snapshot stored before the English seal keys reads the same seal and version from them (english-names R22)", () => {
  withTemp((dir) => {
    const file = join(dir, "changes.json");
    // What the build stored when the record still said `achados`, `nivel` and `verificadoEm`.
    writeFileSync(file, JSON.stringify({ version: 1, snapshot: { a: { name: "a", seal: "risk", version: COMMIT_A, archived: false, stale: false } }, entries: [] }));
    const reading = { commit: COMMIT_A, checkedAt: DAY, regras: 4, files: 2, filesSha256: "f".repeat(64), reading: { large: 0, overLimit: 0, binaries: 0, otherSource: 0 } };
    const finding = { id: "ofuscado", level: "risk", file: "x.js" };
    const english = { repos: { "o/a": { ...reading, findings: [finding], released: { ...reading, findings: [finding] } } } };
    assert.deepEqual(run({ file, date: DAY, inputs: inputs([item("a", "o/a")], english) }), { written: true, added: 0, first: false });
    assert.deepEqual(run({ file, date: DAY, inputs: inputs([item("a", "o/a")], english) }), { written: false, added: 0, first: false });
    // The same record in the old keys is no seal at all to the build: the feed would list a change for every item.
    const before = { commit: COMMIT_A, verificadoEm: DAY, regras: 4, arquivos: 2, achados: [{ id: "ofuscado", nivel: "risk", arquivo: "x.js" }] };
    const old = { repos: { "o/a": before } };
    assert.equal(run({ file, date: DAY, inputs: inputs([item("a", "o/a")], old) }).added, 1);
  });
});

test("invalid JSON in the stored file throws and writes nothing (R6)", () => {
  withTemp((dir) => {
    const file = join(dir, "changes.json");
    writeFileSync(file, "{ not json");
    assert.throws(() => readStored(file), SyntaxError);
    assert.throws(() => run({ file, date: DAY, inputs: inputs([item("a", "o/a")]) }), SyntaxError);
    assert.equal(readFileSync(file, "utf8"), "{ not json");
    assert.equal(readStored(join(dir, "missing.json")), null);
    assert.equal(existsSync(join(dir, "missing.json")), false);
  });
});
