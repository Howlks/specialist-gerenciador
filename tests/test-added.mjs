// When each item and pack entered the catalog (scripts/added.mjs and the public catalog): the next file, the write, the
// public field and the robots (docs/specs/operations/catalog-added-date.md R1 to R8). Each test uses its own temp folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ADDED_FILE, addedDay, nextAdded, readStored, run, seedFromHistory } from "../scripts/added.mjs";
import { buildPublicCatalog } from "../scripts/public-catalog.mjs";

const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const catalog = (items, packs = []) => ({ itens: items.map((id) => ({ id })), pacotes: packs.map((id) => ({ id, mods: [] })) });
const DAY = "2026-12-12";

function withTemp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "sa-added-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a stored day stays, a new id takes the run day, an id that left goes, a malformed day is replaced; ids sorted (R2 to R4)", () => {
  const stored = { version: 1, items: { b: "2026-11-01", gone: "2026-11-01", bad: "ontem" }, packs: { p: "2026-11-20" } };
  const next = nextAdded(stored, catalog(["b", "a", "bad"], ["q", "p"]), DAY);
  assert.deepEqual(next, { version: 1, items: { a: DAY, b: "2026-11-01", bad: DAY }, packs: { p: "2026-11-20", q: DAY } });
  assert.deepEqual(Object.keys(next.items), ["a", "b", "bad"]);
  // Without a stored file every id takes the run day.
  assert.deepEqual(nextAdded(null, catalog(["x"], ["y"]), DAY), { version: 1, items: { x: DAY }, packs: { y: DAY } });
});

test("the file is written only when it changes, with the count of ids that came and left; invalid JSON stops (R5)", () => {
  withTemp((dir) => {
    const file = join(dir, "added.json");
    assert.deepEqual(run({ file, date: DAY, catalogo: catalog(["a"], ["p"]) }), { written: true, came: 2, left: 0 });
    assert.deepEqual(read(file), { version: 1, items: { a: DAY }, packs: { p: DAY } });
    assert.deepEqual(run({ file, date: "2026-12-13", catalogo: catalog(["a"], ["p"]) }), { written: false, came: 0, left: 0 });
    assert.deepEqual(run({ file, date: "2026-12-13", catalogo: catalog(["b"], ["p"]) }), { written: true, came: 1, left: 1 });
    assert.deepEqual(read(file).items, { b: "2026-12-13" });
    writeFileSync(file, "{ quebrado");
    assert.throws(() => readStored(file), SyntaxError);
    assert.throws(() => run({ file, date: DAY, catalogo: catalog(["a"]) }), SyntaxError);
    assert.equal(readFileSync(file, "utf8"), "{ quebrado");
  });
});

test("the public catalog: each item and pack carries its day, today without one, and a hand-written day is dropped (R6)", () => {
  const base = { estatisticas: read("data/stats.json"), config: read("data/config.json"), seguranca: { conteudo: {} }, revisao: {} };
  const real = read("data/catalog.json");
  const [first, second] = real.itens;
  const pack = real.pacotes[0];
  const catalogo = { ...real, itens: real.itens.map((m) => (m.id === second.id ? { ...m, added: "1999-01-01" } : m)), pacotes: real.pacotes.map((p) => (p.id === pack.id ? { ...p, added: "1999-01-01" } : p)) };
  const pub = buildPublicCatalog({ ...base, catalogo, added: { items: { [first.id]: "2026-11-01" }, packs: {} }, today: DAY });
  assert.equal(pub.itens.find((m) => m.id === first.id).added, "2026-11-01");
  assert.equal(pub.itens.find((m) => m.id === second.id).added, DAY);
  assert.equal(pub.pacotes.find((p) => p.id === pack.id).added, DAY);
  assert.equal(addedDay({ items: { a: "mal" } }, "items", "a", DAY), DAY);
});

test("data/added.json has a valid day for every item and pack of data/catalog.json (R1, R7)", () => {
  const stored = read(ADDED_FILE);
  const real = read("data/catalog.json");
  assert.equal(stored.version, 1);
  for (const m of real.itens) assert.match(stored.items[m.id] ?? "", /^\d{4}-\d{2}-\d{2}$/, `item ${m.id}: run npm run added`);
  for (const p of real.pacotes) assert.match(stored.packs[p.id] ?? "", /^\d{4}-\d{2}-\d{2}$/, `pack ${p.id}: run npm run added`);
});

test("both robots record the days before the catalog build and save the file (R8)", () => {
  for (const name of ["atualizar-catalogo.yml", "seguranca.yml"]) {
    const yml = readFileSync(join(".github", "workflows", name), "utf8");
    const at = yml.indexOf("run: node scripts/added.mjs");
    assert.ok(at > 0, name);
    assert.ok(at < yml.indexOf("run: node scripts/build.mjs"), `${name}: before the build`);
    assert.match(yml, /git add [^\n]*data\/added\.json/, name);
  }
});

test("--seed follows data/catalog.json across a rename: a commit from before it is read under its name of then (R7, english-names R17)", () => {
  withTemp((dir) => {
    const git = (args, date) =>
      execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], {
        cwd: dir,
        encoding: "utf8",
        env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) },
        stdio: ["ignore", "pipe", "pipe"],
      });
    git(["init", "-q", "-b", "main"]);
    mkdirSync(join(dir, "data"));
    writeFileSync(join(dir, "data", "old-catalog.json"), JSON.stringify(catalog(["a"], ["p"]), null, 1));
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "first"], "2026-01-05T10:00:00Z");
    git(["mv", "data/old-catalog.json", "data/catalog.json"]);
    git(["commit", "-q", "-m", "rename"], "2026-02-05T10:00:00Z");
    writeFileSync(join(dir, "data", "catalog.json"), JSON.stringify(catalog(["a", "b"], ["p"]), null, 1));
    git(["commit", "-q", "-am", "b"], "2026-03-05T10:00:00Z");
    assert.deepEqual(seedFromHistory(dir), { version: 1, items: { a: "2026-01-05", b: "2026-03-05" }, packs: { p: "2026-01-05" } });
  });
});