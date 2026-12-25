#!/usr/bin/env node
// Tests of the check before a commit (docs/specs/operations/delivery-commands.md R2), with made-up commands in place of
// npm and node.
//   node --test tests/test-check.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { MODULES, main, nodeOk, parseArgs, plan } from "../scripts/check.mjs";

/** A `run` that records each command and answers with the exit code of the first matching entry in `fail`. */
function fakeRun(fail = {}) {
  const calls = [];
  const run = (cmd, args) => {
    const line = [cmd, ...args].join(" ");
    calls.push(line);
    return Object.entries(fail).find(([part]) => line.includes(part))?.[1] ?? 0;
  };
  return { run, calls };
}

const world = (over = {}) => {
  const lines = [];
  const { run, calls } = fakeRun(over.fail);
  const io = { run, out: (l) => lines.push(l), node: over.node ?? "24.1.0", range: ">=22.22", exists: over.exists ?? (() => true) };
  return { io, lines, calls };
};

test("the modules: the six workspaces and the root", () => {
  assert.deepEqual(Object.keys(MODULES), ["manager", "web", "core", "cli", "sync", "brand", "root"]);
  assert.deepEqual(parseArgs(["core", "root", "core"]), ["core", "root"]);
  assert.throws(() => parseArgs([]), /which module/);
  assert.throws(() => parseArgs(["nope"]), /unknown module: nope/);
});

test("the Node version: at least the one in engines.node", () => {
  assert.equal(nodeOk("22.22.0", ">=22.22"), true);
  assert.equal(nodeOk("24.1.0", ">=22.22"), true);
  assert.equal(nodeOk("22.18.0", ">=22.22"), false);
  assert.equal(nodeOk("20.30.0", ">=22.22"), false);
  assert.equal(nodeOk("22.22.1", ">=22.22.2"), false);
  assert.equal(nodeOk("22.18.0", "*"), true);
});

test("the plan: types and tests of the module, then the checks every change needs, the spec index among them", () => {
  const only = (file) => (path) => path.endsWith(file);
  const lines = (modules, exists = () => false) => plan(modules, { exists }).map((s) => [s.cmd, ...s.args].join(" "));
  assert.deepEqual(lines(["core"]), [
    "npm run typecheck -w packages/core --if-present",
    "npm run test -w packages/core --if-present",
    "node scripts/check-spec-refs.mjs",
    "node scripts/spec-index.mjs",
  ]);
  assert.deepEqual(lines(["root"]), ["node scripts/validate.mjs", "npm run test:root", "node scripts/check-spec-refs.mjs", "node scripts/spec-index.mjs"]);
  // A fresh clone has no generated site data: the web module builds it first, and only then.
  assert.deepEqual(lines(["sync", "web"]), [
    "npm run typecheck -w packages/sync --if-present",
    "npm run test -w packages/sync --if-present",
    "node scripts/data.mjs",
    "npm run typecheck -w apps/web --if-present",
    "npm run test -w apps/web --if-present",
    "node scripts/check-spec-refs.mjs",
    "node scripts/spec-index.mjs",
  ]);
  // A clone from before a page read a new generated file has the others and lacks that one: it builds them again.
  const GENERATED = ["app.json", "courses.json", "npm.json", "repo.json", "community.json", "newsletter.json", "tips.json", "numbers.json"];
  const allBut = (missing) => (path) => GENERATED.some((f) => f !== missing && path.endsWith(f));
  for (const missing of GENERATED) assert.ok(lines(["web"], allBut(missing)).includes("node scripts/data.mjs"), missing);
  assert.ok(!lines(["web"], allBut("")).includes("node scripts/data.mjs"));
  // The boundaries and the context budget tests join when they exist.
  assert.equal(lines(["brand"], only("test-boundaries.mjs")).at(-1), "node --test tests/test-boundaries.mjs");
  assert.deepEqual(lines(["brand"], () => true).slice(-2), ["node --test tests/test-boundaries.mjs", "node --test tests/test-context-budget.mjs"]);
});

test("every step passes: exit 0 and the last line says so", async () => {
  const w = world({ exists: (p) => p.endsWith("node_modules") });
  assert.equal(await main(["core"], w.io), 0);
  assert.equal(w.calls.length, 4);
  assert.match(w.lines.at(-1), /^check: ok \(core\)/);
});

test("a step fails: it stops there and says how to run it again", async () => {
  const w = world({ fail: { "run test": 1 }, exists: (p) => p.endsWith("node_modules") });
  assert.equal(await main(["core", "cli"], w.io), 1);
  assert.deepEqual(w.calls, ["npm run typecheck -w packages/core --if-present", "npm run test -w packages/core --if-present"]);
  assert.match(w.lines.at(-1), /^check: failed at "tests of core"\. Fix it and run again: npm run check -- core cli$/);
});

test("it stops before any step: old Node, no dependencies, no module", async () => {
  const old = world({ node: "22.18.0" });
  assert.equal(await main(["core"], old.io), 1);
  assert.equal(old.calls.length, 0);
  assert.match(old.lines.at(-1), /Node 22\.18\.0 is older than this repository needs \(>=22\.22/);

  const bare = world({ exists: () => false });
  assert.equal(await main(["core"], bare.io), 1);
  assert.equal(bare.calls.length, 0);
  assert.match(bare.lines.at(-1), /npm ci/);

  const none = world();
  assert.equal(await main([], none.io), 2);
  assert.equal(none.calls.length, 0);
  assert.match(none.lines.join("\n"), /manager, web, core, cli, sync, brand, root/);

  const wrong = world();
  assert.equal(await main(["core", "nope"], wrong.io), 2);
  assert.equal(wrong.calls.length, 0);
  assert.match(wrong.lines.join("\n"), /unknown module: nope\. One or more of: manager, web, core, cli, sync, brand, root/);
});

test("the root tests are a pattern, not a list: npm test runs every tests/test-*.mjs (method-gates R14)", () => {
  const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(scripts.test, /&& npm run test:root$/);
  // Quoted, so Node expands it the same way on every system; no file is named.
  assert.equal(scripts["test:root"], 'node --test "tests/test-*.mjs"');
  // Every script in tests/ is a test the pattern finds: a helper would live in a folder.
  const here = readdirSync(new URL("./", import.meta.url), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
  assert.ok(here.length > 15);
  for (const name of here) assert.match(name, /^test-[\w-]+\.mjs$/, `tests/${name} is outside the pattern of npm test`);
  assert.equal(scripts.check, "node scripts/check.mjs");
});
