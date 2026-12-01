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
    refs.map((r) => [r.line, r.path, r.start, r.end, r.symbols, r.continuation]),
    [
      [2, "src/a.ts", 3, null, ["alpha"], false],
      [2, "src/a.ts", 7, 8, ["beta"], true],
      [2, "src/a.ts", 9, null, [], true],
      [3, "src/b.ts", 4, null, ["gamma"], true],
      [8, null, 5, null, [], true],
    ],
  );
  assert.equal(refs[0].raw, "`src/a.ts:3`");
  assert.equal(refs[0].column, 2);
});

test("parser: a comma list of lines is one ref with every range", () => {
  const [ref] = parseRefs("`log.ts:6,25` and `a/b.yml:41,142-150`");
  assert.deepEqual(ref.ranges, [{ start: 6, end: null }, { start: 25, end: null }]);
  assert.deepEqual(parseRefs("`a/b.yml:41,142-150`")[0].ranges, [{ start: 41, end: null }, { start: 142, end: 150 }]);
});

test("parser: any backticked name after the dash is a symbol", () => {
  const [a, b, c, d] = parseRefs("`a/b.ts:1` — `--flag`; `:2` — `Store.load()`; `:3` — `AGENTS.override.md`; `:4` — `cmd /c npx`");
  assert.deepEqual(a.symbols, ["--flag"]);
  assert.deepEqual(b.symbols, ["Store.load()"]);
  assert.deepEqual(c.symbols, ["AGENTS.override.md"]);
  assert.deepEqual(d.symbols, ["cmd /c npx"]);
  assert.equal(symbolName("Store.load()"), "load");
  assert.equal(symbolName("AGENTS.override.md"), "AGENTS.override.md");
  assert.equal(symbolName("sem-login"), "sem-login");
  assert.equal(symbolName("--todos"), "todos");
  assert.equal(symbolName("?setup="), "setup");
  assert.equal(symbolName("cmd /c npx"), "cmd");
});

test("parser: a list of references pairs with a list of names, in order", () => {
  const pairs = (line) => parseRefs(line).map((r) => [r.start, r.symbols]);
  assert.deepEqual(pairs("`a/b.ts:3` e `:9` — `x` e `y`"), [[3, ["x"]], [9, ["y"]]]);
  assert.deepEqual(pairs("`a/b.ts:3`, `:9` and `:12` — `x`, `y` and `z`"), [[3, ["x"]], [9, ["y"]], [12, ["z"]]]);
  assert.deepEqual(pairs("`a/b.ts:3` e `:9` — `x`, `y` e `z`"), [[3, []], [9, []]]);
  const shared = parseRefs("`a/b.ts:3`, `:9` e `c/d.ts:12` — `x`");
  assert.deepEqual(shared.map((r) => r.sharedSymbol), [undefined, undefined, "x"]);
  assert.deepEqual(shared[2].group, [
    { path: "a/b.ts", ranges: [{ start: 3, end: null }] },
    { path: "a/b.ts", ranges: [{ start: 9, end: null }] },
    { path: "c/d.ts", ranges: [{ start: 12, end: null }] },
  ]);
  // A single reference keeps every name after it; a name with its own reference goes to that one.
  assert.deepEqual(pairs("`a/b.ts:3` — `x`, `y`; `:9` — `z`"), [[3, ["x", "y"]], [9, ["z"]]]);
  assert.deepEqual(pairs("`a/b.ts:3` — `x` e `y` (`:9`)"), [[3, ["x"]], [9, ["y"]]]);
  // The names stop at the next reference.
  assert.deepEqual(pairs("`a/b.ts:3` — `x` e `:9` — `y`"), [[3, ["x"]], [9, ["y"]]]);
});

test("parser: containers after the names", () => {
  const [a] = parseRefs("`a/b.ts:3` — `x` e `y` em `Perfil`");
  assert.deepEqual([a.symbols, a.containers], [["x", "y"], ["Perfil"]]);
  const [b] = parseRefs("`a/b.ts:3` — `x` (novo), ao lado de `y`");
  assert.deepEqual([b.symbols, b.containers], [["x"], ["y"]]);
});

test("parser: a bare file name is not a base for later continuations", () => {
  const line = "`apps/x/test/a.test.ts` — `index.html` por pasta, quando falta (`:12`)";
  const isFile = (span) => span === "apps/x/test/a.test.ts" || span === "index.html";
  // The default only takes spans with a "/".
  assert.equal(parseRefs(line)[0].path, "apps/x/test/a.test.ts");
  const { files, read } = repo({
    "apps/x/test/a.test.ts": "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\nskip index.html\n",
    "apps/y/index.html": "<html>\n",
    "docs/specs/x.md": `${line}\n`,
  });
  assert.deepEqual(checkSpecRefs(files, read), []);
  assert.equal(parseRefs(line, isFile)[0].path, "index.html");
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
    "docs/specs/x.md": "- `src/a.ts:3` — `alpha`; `:9-11` — `beta`; `a.ts:12`; `:9` — `Store.load`; `:7` — `Store.load`\n",
  });
  // `Store.load` on line 7: neither `load` nor its container `Store` is there.
  const problems = checkSpecRefs(files, read);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].ref, "`:7` — Store.load");
  assert.equal(problems[0].suggestion, "`load` is declared on line 9; check that it belongs to `Store.load`");
});

test("checker: unknown, ambiguous and out-of-range paths", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "lib/a.ts": SOURCE,
    "src/b.ts": "one\ntwo\n",
    "docs/x.md": "`a.ts:1`, `src/c.ts:1`, `src/b.ts:3`, `src/b.ts:0`, `src/b.ts:2-1`, `src/b.ts:1-2`, `src/b.ts:1,3`\n`:4`\n",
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
      [1, "`src/b.ts:1,3`", "line 3 is outside the file (2 lines)"],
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
      ["`src/a.ts:1` — gone", "`gone` is not in src/a.ts"],
      ["`:2` — a", "`a` is on lines 3, 4"],
    ],
  );
  const fixed = applyFixes(read("docs/specs/x.md"), problems.filter((p) => p.fix).map((p) => p.fix));
  assert.equal(fixed, "- `src/a.ts:3` — `alpha`; `:7-8` — `beta`\n- `src/a.ts:1` — `gone`; `:2` — `a`\n");
});

test("checker: a name written as a call that the file also calls gets a hint, not a fix", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:1` — `beta()`; `:2` — `load()`\n",
  });
  const problems = checkSpecRefs(files, read);
  // `beta()` may have cited the call on line 10, not the declaration on line 7.
  assert.deepEqual(
    problems.map((p) => [p.ref, p.suggestion, p.fix?.to ?? null]),
    [
      ["`src/a.ts:1` — beta()", "`beta` is declared on line 7 and called on line 10; check which one is meant", null],
      ["`:2` — load()", ":9", "`:9`"],
    ],
  );
});

test("checker: a name that is not an identifier is checked as text, with a hint and no fix", () => {
  const { files, read } = repo({
    "src/conta.ts": "function lost() {\n  return 'sem-login'\n}\ncmd /c npx\nif (acao === 'configurar') {\n",
    "docs/specs/x.md": [
      "- `src/conta.ts:2` — `sem-login`; `:1` — `sem-login`",
      "- `src/conta.ts:4` — `cmd /c npx`; `:1` — `cmd /c npx`",
      "- `src/conta.ts:5` — `agente configurar`; `:2` — `--todos`",
    ].join("\n") + "\n",
  });
  const problems = checkSpecRefs(files, read);
  assert.deepEqual(
    problems.map((p) => [p.line, p.ref, p.reason, p.suggestion, p.fix]),
    [
      [1, "`:1` — sem-login", "`sem-login` is not on line 1", "`sem-login` is on line 2", null],
      [2, "`:1` — cmd /c npx", "`cmd` is not on line 1", "`cmd` is on line 4", null],
      [3, "`:2` — --todos", "`todos` is not on line 2", "`todos` is not in src/conta.ts", null],
    ],
  );
});

test("checker: every name after a single ref must be on its lines", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:3` — `alpha` e `beta`\n- `src/a.ts:3-7` — `alpha` e `beta`\n- `src/a.ts:3` — `alpha` e `beta` (`:7`)\n",
  });
  const problems = checkSpecRefs(files, read);
  assert.deepEqual(
    problems.map((p) => [p.line, p.reason, p.suggestion, p.fix]),
    [[1, "`beta` is not on line 3", "`beta` is declared on line 7", null]],
  );
});

test("checker: a comma list checks every line and gets no fix", () => {
  const { files, read } = repo({
    "src/a.ts": SOURCE,
    "docs/specs/x.md": "- `src/a.ts:3,7` — `beta`\n- `src/a.ts:3,5` — `beta`\n",
  });
  const problems = checkSpecRefs(files, read);
  assert.deepEqual(problems.map((p) => [p.line, p.reason, p.fix]), [[2, "`beta` is not on line 3,5", null]]);
});

test("checker: a planned name may be cited at its container", () => {
  const { files, read } = repo({
    "src/t.ts": "export interface Perfil {\n  id: string\n}\nexport const AJUSTE = {\n  tema: 1,\n}\nconst motivo = 1\n",
    "docs/specs/planejado/x.md": [
      "- `src/t.ts:1` — `Perfil.ferramentas`; `:4` — `dicas` em `AJUSTE`; `:1` — `nova` (novo), ao lado de `Perfil`",
      "- `src/t.ts:2` — `ferramentasLigadas`; `:1` — `motivo` em `Perfil`",
      "- `src/t.ts:3` — `Perfil.id`; `:4` — `motivo`",
    ].join("\n") + "\n",
    "docs/specs/y.md": "- `src/t.ts:2` — `ferramentasLigadas`\n",
  });
  const problems = checkSpecRefs(files, read);
  // A name that is nowhere in the file only counts as planned in docs/specs/planejado/.
  assert.deepEqual(
    problems.map((p) => [p.spec, p.line, p.reason]),
    [
      ["docs/specs/planejado/x.md", 3, "`id` is not on line 3"],
      ["docs/specs/planejado/x.md", 3, "`motivo` is not on line 4"],
      ["docs/specs/y.md", 1, "`ferramentasLigadas` is not on line 2"],
    ],
  );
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
