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
const pub = (id, { name = id, nivel = "ok", revisado, commit, arquivado = false, achados = [] } = {}) => ({
  id,
  name,
  gh: { arquivado },
  seg: { nivel, achados, ...(revisado ? { revisado: { nivel: revisado } } : {}), ...(commit ? { commit } : {}) },
});
const catalog = (...itens) => ({ itens });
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
    pub("a", { name: "A", nivel: "atencao", revisado: "ok", commit: COMMIT_A }),
    pub("b", { nivel: "risco", arquivado: true, achados: [{ id: "arquivado", nivel: "risco" }] }),
    pub("c", { nivel: "atencao", achados: [{ id: "parado", nivel: "atencao" }] }),
  ));
  assert.deepEqual(s.a, { name: "A", seal: "ok", version: COMMIT_A, archived: false, stale: false });
  assert.deepEqual(s.b, { name: "b", seal: "risco", version: null, archived: true, stale: false });
  assert.deepEqual(s.c, { name: "c", seal: "atencao", version: null, archived: false, stale: true });
});

test("each kind of entry, with only the fields that changed (R3)", () => {
  const before = { kept: snap({ name: "Kept" }), gone: snap({ name: "Gone" }), seal: snap({ name: "Seal", version: COMMIT_A }), renamed: snap({ name: "Old" }) };
  const after = { kept: snap({ name: "Kept" }), fresh: snap({ name: "Fresh" }), seal: snap({ name: "Seal", seal: "atencao", version: COMMIT_B }), renamed: snap({ name: "New" }) };
  assert.deepEqual(compareSnapshots(before, after, DAY), [
    { date: DAY, kind: "added", id: "fresh", name: "Fresh" },
    { date: DAY, kind: "removed", id: "gone", name: "Gone" },
    { date: DAY, kind: "updated", id: "renamed", name: "New", changes: { name: { from: "Old", to: "New" } } },
    { date: DAY, kind: "updated", id: "seal", name: "Seal", changes: { seal: { from: "ok", to: "atencao" }, version: { from: COMMIT_A, to: COMMIT_B } } },
  ]);
});

test("stalled: archived turned true, or parado appeared on an item that is not archived (R3)", () => {
  const before = { arch: snap({ stale: true }), stale: snap(), both: snap(), still: snap({ stale: true }), back: snap({ archived: true }) };
  const after = { arch: snap({ archived: true, seal: "risco" }), stale: snap({ stale: true, seal: "atencao" }), both: snap({ archived: true, stale: true }), still: snap({ stale: true }), back: snap({ archived: true, stale: true }) };
  const entries = compareSnapshots(before, after, DAY);
  assert.deepEqual(entries.filter((e) => e.kind === "stalled").map((e) => [e.id, e.reason]), [["arch", "archived"], ["both", "archived"], ["stale", "stale"]]);
  // The archived item that also changed seal gets both entries.
  assert.deepEqual(entries.filter((e) => e.id === "arch").map((e) => e.kind), ["updated", "stalled"]);
});

test("compareCatalogs compares two public catalogs with their seals (R7)", () => {
  const entries = compareCatalogs(catalog(pub("a", { commit: COMMIT_A })), catalog(pub("a", { nivel: "risco", commit: COMMIT_A }), pub("b")), DAY);
  assert.deepEqual(entries.map((e) => [e.kind, e.id]), [["added", "b"], ["updated", "a"]]);
  assert.deepEqual(entries[1].changes, { seal: { from: "ok", to: "risco" } });
});

test("the first run only stores the snapshot; a run with nothing new rewrites nothing (R5)", () => {
  const s = { a: snap() };
  assert.deepEqual(nextChanges(null, s, DAY), { version: 1, snapshot: s, entries: [] });
  assert.deepEqual(nextChanges({ version: 1 }, s, DAY), { version: 1, snapshot: s, entries: [] });
  assert.equal(nextChanges({ version: 1, snapshot: s, entries: [] }, s, DAY), null);
});

test("new entries go first and only the newest 200 stay (R4)", () => {
  const old = Array.from({ length: MAX_ENTRIES }, (_, n) => ({ date: "2026-11-01", kind: "added", id: `old-${n}`, name: "x" }));
  const next = nextChanges({ version: 1, snapshot: { a: snap() }, entries: old }, { a: snap(), b: snap({ name: "B" }) }, DAY);
  assert.equal(next.entries.length, MAX_ENTRIES);
  assert.deepEqual(next.entries[0], { date: DAY, kind: "added", id: "b", name: "B" });
  assert.equal(next.entries.at(-1).id, `old-${MAX_ENTRIES - 2}`);
});

const inputs = (itens, seguranca = { conteudo: {} }) => ({
  catalogo: { versao: 1, categorias: {}, tipos: {}, ambientes: {}, prerequisitos: {}, itens, pacotes: [] },
  estatisticas: { atualizadoEm: DAY, repos: { "o/a": { estrelas: 900, push: DAY }, "o/b": { estrelas: 900, push: DAY, arquivado: true } } },
  config: { marca: { nome: "SA" }, curadoria: { limiteEstrelas: 500 } },
  seguranca,
  revisao: {},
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
    assert.ok(["ok", "atencao"].includes(first.snapshot.a.seal), first.snapshot.a.seal);
    assert.deepEqual(run({ file, date: DAY, inputs: inputs([item("a", "o/a")]) }), { written: false, added: 0, first: false });
    // An item that comes in already archived is only "added"; the one that left keeps its stored name.
    assert.deepEqual(run({ file, date: "2026-12-06", inputs: inputs([item("b", "o/b", "Bee")]) }), { written: true, added: 2, first: false });
    const stored = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(stored.entries, [
      { date: "2026-12-06", kind: "added", id: "b", name: "Bee" },
      { date: "2026-12-06", kind: "removed", id: "a", name: "a" },
    ]);
    assert.deepEqual(stored.snapshot.b, { name: "Bee", seal: "risco", version: null, archived: true, stale: false });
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
