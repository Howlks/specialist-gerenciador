// The `path:line` references in docs/ must point at the code they name.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyFixes,
  checkSpecRefs,
  createResolver,
  fileReader,
  findDeclarations,
  formatProblem,
  parseRefs,
  symbolName,
  trackedFiles,
} from "../scripts/check-spec-refs.mjs";

/** A small fake repository: { path: text }. */
function repo(files) {
  return { files: Object.keys(files), read: (f) => (f in files ? files[f] : null) };
}

const SOURCE = [
  "import { x } from './x'", // 1
  "", // 2
  "export function alpha(a: number) {", // 3
  "  return a", // 4
  "}", // 5
  "", // 6
  "const beta = () => alpha(1)", // 7
  "export class Store {", // 8
  "  load(id: string) {", // 9
  "    return beta()", // 10
  "  }", // 11
  "}", // 12
].join("\n") + "\n";

test("parser: path, range, symbol and continuation refs", () => {
  const text = [
    "# Spec",
    "- `src/a.ts:3` — `alpha`; `:7-8` — `beta`; `:9` loads",
    "- `src/b.ts` — module; `:4` — `gamma`",
    "- `localhost:4242`, `http://x:80`, `::1`, `10.0.0.1:22` and `R1` are not refs",
    "```",
    "`src/a.ts:999` inside a fence is ignored",
    "```",
    "- `:5` with no path",
  ].join("\n");
  const refs = parseRefs(text);
  assert.deepEqual(
    refs.map((r) => [r.line, r.path, r.start, r.end, r.symbol, r.continuation]),
    [
      [2, "src/a.ts", 3, null, "alpha", false],
      [2, "src/a.ts", 7, 8, "beta", true],
      [2, "src/a.ts", 9, null, null, true],
      [3, "src/b.ts", 4, null, "gamma", true],
      [8, null, 5, null, null, true],
    ],
  );
  assert.equal(refs[0].raw, "`src/a.ts:3`");
  assert.equal(refs[0].column, 2);
});

test("parser: only identifier-like names after the dash are symbols", () => {
  const [a, b, c] = parseRefs("`a/b.ts:1` — `--flag`; `:2` — `Store.load()`; `:3` — `AGENTS.override.md`");
  assert.equal(a.symbol, null);
  assert.equal(b.symbol, "Store.load()");
  assert.equal(c.symbol, "AGENTS.override.md");
  assert.equal(symbolName("Store.load()"), "load");
  assert.equal(symbolName("AGENTS.override.md"), "AGENTS.override.md");
});

test("parser: a list of references pairs with a list of names, in order", () => {
  const pairs = (line) => parseRefs(line).map((r) => [r.start, r.symbol]);
  assert.deepEqual(pairs("`a/b.ts:3` e `:9` — `x` e `y`"), [[3, "x"], [9, "y"]]);
  assert.deepEqual(pairs("`a/b.ts:3`, `:9` and `:12` — `x`, `y` and `z`"), [[3, "x"], [9, "y"], [12, "z"]]);
  assert.deepEqual(pairs("`a/b.ts:3` e `:9` — `x`, `y` e `z`"), [[3, null], [9, null]]);
  const shared = parseRefs("`a/b.ts:3`, `:9` e `c/d.ts:12` — `x`");
  assert.deepEqual(shared.map((r) => r.sharedSymbol), [undefined, undefined, "x"]);
  assert.deepEqual(shared[2].group, [
    { path: "a/b.ts", start: 3, end: null },
    { path: "a/b.ts", start: 9, end: null },
    { path: "c/d.ts", start: 12, end: null },
  ]);
  assert.deepEqual(pairs("`a/b.ts:3` — `x`, `y`; `:9` — `z`"), [[3, "x"], [9, "z"]]);
});

test("resolver: full path, unique suffix, unique name, elided prefix", () => {
  const resolve = createResolver(["apps/x/src/estado.ts", "apps/web/lib/estado.ts", "packages/core/src/plan.ts"]);
  assert.deepEqual(resolve("packages/core/src/plan.ts"), { file: "packages/core/src/plan.ts" });
  assert.deepEqual(resolve("core/src/plan.ts"), { file: "packages/core/src/plan.ts" });
  assert.deepEqual(resolve("plan.ts"), { file: "packages/core/src/plan.ts" });
  assert.deepEqual(resolve(".../src/plan.ts"), { file: "packages/core/src/plan.ts" });
  assert.deepEqual(resolve("x/src/estado.ts"), { file: "apps/x/src/estado.ts" });
  assert.deepEqual(resolve("estado.ts"), { ambiguous: ["apps/x/src/estado.ts", "apps/web/lib/estado.ts"] });
  assert.deepEqual(resolve("other/plan.ts"), { missing: true, sameName: ["packages/core/src/plan.ts"] });
  assert.deepEqual(resolve("core/src/plano.ts"), { missing: true, sameName: [] });
});

test("declarations: functions, variables, classes, methods and keys", () => {
  const lines = SOURCE.split("\n");
  assert.deepEqual(findDeclarations(lines, "alpha"), [3]);
  assert.deepEqual(findDeclarations(lines, "beta"), [7]);
  assert.deepEqual(findDeclarations(lines, "Store"), [8]);
  assert.deepEqual(findDeclarations(lines, "load"), [9]);
  assert.deepEqual(findDeclarations(["const o = {", "  porta: 4242,", "}"], "porta"), []);
  assert.deepEqual(findDeclarations(["const o = {", "  porta: 4242,", "}"], "porta", { keys: true }), [2]);
  assert.deepEqual(findDeclarations(["function Get-Pasta {", "}"], "Get-Pasta"), [1]);
  assert.deepEqual(findDeclarations(["baixar() {", "}"], "baixar"), [1]);
});

test("checker: a correct ref, a symbol on the line and inside a range pass", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:3` — `alpha`; `:9-11` — `beta`; `a.ts:12`; `:8` — `Store.load`\n",
  });
  // `Store.load`: the last segment, `load`, is on line 9, not 8.
  const problems = checkSpecRefs(files, read);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].ref, "`:8` — Store.load");
  assert.equal(problems[0].suggestion, "`load` is declared on line 9; check that it belongs to `Store.load`");
});

test("checker: unknown, ambiguous and out-of-range paths", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "lib/a.ts": SOURCE,
    "src/b.ts": "one\ntwo\n",
    "docs/x.md": "`a.ts:1`, `src/c.ts:1`, `src/b.ts:3`, `src/b.ts:0`, `src/b.ts:2-1`, `src/b.ts:1-2`\n`:4`\n",
  });
  const problems = checkSpecRefs(files, read);
  assert.deepEqual(
    problems.map((p) => [p.line, p.ref, p.reason]),
    [
      [1, "`a.ts:1`", "path matches 2 tracked files; write a longer path"],
      [1, "`src/c.ts:1`", "path matches no tracked file"],
      [1, "`src/b.ts:3`", "line 3 is outside the file (2 lines)"],
      [1, "`src/b.ts:0`", "line 0 is outside the file (2 lines)"],
      [1, "`src/b.ts:2-1`", "range 2-1 ends before it starts"],
      [2, "`:4`", "continuation reference with no path earlier on the line"],
    ],
  );
  assert.ok(problems.every((p) => p.fix === null));
  assert.match(formatProblem(problems[2]), /^docs\/x\.md:1 {2}`src\/b\.ts:3` {2}line 3 is outside/);
});

test("checker: a symbol that moved gets a fix; a missing or repeated one does not", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:1` — `alpha`; `:2-3` — `beta`\n- `src/a.ts:1` — `gone`; `:2` — `a`\n",
  });
  const problems = checkSpecRefs(files, read);
  assert.deepEqual(
    problems.map((p) => [p.ref, p.suggestion]),
    [
      ["`src/a.ts:1` — alpha", "src/a.ts:3"],
      ["`:2-3` — beta", ":7-8"],
      ["`src/a.ts:1` — gone", null],
      ["`:2` — a", "`a` is on lines 3, 4"],
    ],
  );
  assert.match(problems[2].reason, /`gone` is not in src\/a\.ts/);
  const fixed = applyFixes(read("docs/specs/x.md"), problems.filter((p) => p.fix).map((p) => p.fix));
  assert.equal(fixed, "- `src/a.ts:3` — `alpha`; `:7-8` — `beta`\n- `src/a.ts:1` — `gone`; `:2` — `a`\n");
});

test("checker: a symbol found only as a key gets a hint, not a fix", () => {
  const { files, read } = repo({
    "src/c.ts": "type A = {\n  motivo?: string\n}\nexport interface B {\n}\n",
    "docs/specs/x.md": "- `src/c.ts:4` — `motivo` (new field of `B`)\n",
  });
  const [problem] = checkSpecRefs(files, read);
  assert.equal(problem.suggestion, "`motivo` is a key on line 2");
  assert.equal(problem.fix, null);
});

test("checker: a dotted symbol gets a hint, not a fix", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:1` — `Other.beta`\n",
  });
  const [problem] = checkSpecRefs(files, read);
  assert.equal(problem.suggestion, "`beta` is declared on line 7; check that it belongs to `Other.beta`");
  assert.equal(problem.fix, null);
});

test("checker: one name after a list must be on one of its lines", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:1`, `:3` — `alpha`\n- `src/a.ts:1` e `:2` — `beta`\n- `src/a.ts:1` e `:99` — `beta`\n",
  });
  const problems = checkSpecRefs(files, read);
  assert.deepEqual(
    problems.map((p) => [p.line, p.ref, p.reason, p.suggestion, p.fix]),
    [
      [2, "`:2` (last of a list) — beta", "`beta` is not on any line of the list", "`beta` is declared on line 7", null],
      [3, "`:99` (last of a list) — beta", "line 99 is outside the file (12 lines)", null, null],
    ],
  );
});

test("applyFixes keeps CRLF and skips a fix whose text changed", () => {
  const text = "a `x.ts:1` b `:2`\r\nc\r\n";
  const out = applyFixes(text, [
    { line: 1, column: 2, from: "`x.ts:1`", to: "`x.ts:5`" },
    { line: 1, column: 13, from: "`:2`", to: "`:6`" },
    { line: 2, column: 0, from: "`zzz`", to: "`yyy`" },
  ]);
  assert.equal(out, "a `x.ts:5` b `:6`\r\nc\r\n");
});

test("every path:line reference in docs/ is correct (fix with: node scripts/check-spec-refs.mjs --fix)", () => {
  const problems = checkSpecRefs(trackedFiles(), fileReader());
  assert.equal(problems.length, 0, `${problems.length} problem(s):\n${problems.map(formatProblem).join("\n")}`);
});
