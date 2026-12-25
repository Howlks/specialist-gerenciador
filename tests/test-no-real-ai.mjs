// No test of core, cli or manager can start a real AI program of the computer it runs on
// (docs/specs/operations/no-real-ai-in-tests.md R4, R5). The tests' text is read; nothing here runs them.
//   node --test tests/test-no-real-ai.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FOLDERS = { "packages/core": "test", "packages/cli": "test", "apps/manager": "tests" };
/** The helper itself: it names node's folder and writes the PATH everything else inherits. */
const HELPER = ["packages/core/test/ai-stand-ins.ts", "packages/core/test/no-real-ai.ts", "packages/core/test/no-real-ai.test.ts"];

const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** Everything in a test that would let it find a real AI program: one line for each. */
export function openings(text) {
  const found = [];
  const look = (pattern, why, fine = () => false) => {
    for (const m of text.matchAll(pattern)) if (!fine(m[0])) found.push(`line ${lineOf(text, m.index)}: ${why}`);
  };
  const helped = (piece) => piece.includes("standIns()");
  look(/\b(?:dirname|join|resolve)\(\s*(?:process\.)?execPath\b/g, "node's folder also has the real claude; use nodeFolder()");
  look(/\bPATH['"]?\s*:\s*\[[^\]]*\]/g, "a PATH of its own starts with standIns()", helped);
  look(/\bprocess\.env\.PATH\s*=(?!=)[^\n]*/g, "a PATH of its own starts with standIns()", helped);
  look(/\bstubEnv\(\s*['"]PATH['"][^\n]*/g, "a PATH of its own starts with standIns()", helped);
  look(/\[[^\]\n]*['"]PATH['"][^\]\n]*\][^\n]*stubEnv[^\n]*/g, "a PATH of its own starts with standIns(): stub it apart from the others");
  look(/\bcreateExec\(\{[^\n]*\benv:\s*\{\s*\}[^\n]*/g, "with an empty env the app still looks in the system's folders; pass env: process.env or path", (piece) => /\bpath:/.test(piece));
  return found;
}

test("no test file builds a PATH where a real AI program can be", () => {
  let read = 0;
  const problems = Object.entries(FOLDERS).flatMap(([module, folder]) =>
    readdirSync(join(ROOT, module, folder), { recursive: true })
      .map((name) => `${module}/${folder}/${String(name).replaceAll("\\", "/")}`)
      .filter((file) => /\.tsx?$/.test(file) && !HELPER.includes(file))
      .flatMap((file) => (read++, openings(readFileSync(join(ROOT, file), "utf8")).map((problem) => `${file}, ${problem}`))),
  );
  assert.deepEqual(problems, []);
  assert.ok(read > 100, `only ${read} files read`);
});

test("core, cli and manager put the stand-ins in the PATH before their tests start", () => {
  for (const module of Object.keys(FOLDERS)) assert.match(readFileSync(join(ROOT, module, "vitest.config.ts"), "utf8"), /globalSetup: \['[./a-z]*test\/no-real-ai\.ts'\]/, module);
});

test("the old patterns are refused, and the ones with the helper pass", () => {
  for (const bad of [
    "PATH: [bin, dirname(process.execPath), GIT].join(delimiter)",
    "PATH: [\n  bin,\n  GIT,\n].join(delimiter)",
    "const node = join(process.execPath, '..')",
    "vi.stubEnv('PATH', home)",
    "process.env.PATH = bin",
    "for (const name of ['PATH', 'HOME']) vi.stubEnv(name, home)",
    "createExec({ os, env: {}, home })",
  ])
    assert.ok(openings(bad).length > 0, bad);
  for (const good of [
    "PATH: [bin, standIns(), nodeFolder(), GIT].join(delimiter)",
    "vi.stubEnv('PATH', standIns())",
    "process.env.PATH = [standIns(), bin].join(delimiter)",
    "if (process.env.PATH === before) return",
    "for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, home)",
    "createExec({ os, env: process.env, home })",
    "createExec({ os, env: {}, home, path: folder })",
    "spawnSync(process.execPath, [MAIN])",
  ])
    assert.deepEqual(openings(good), [], good);
});
