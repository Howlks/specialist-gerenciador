#!/usr/bin/env node
// The check before a commit: the types and the tests of the module that changed, then the checks every change needs
// (docs/specs/operations/delivery-commands.md R2). The full gate (npm test, npm run typecheck and the install test) runs in
// CI, on every pull request.
//
// Usage:
//   node scripts/check.mjs <module>...   manager | web | core | cli | sync | brand | root
//   `root` is what lives outside the workspaces: scripts/, tests/, .github/, data/ and docs/.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Each module and its folder. `root` has no workspace: its tests are the `test:root` script. */
export const MODULES = {
  manager: "apps/manager",
  web: "apps/web",
  core: "packages/core",
  cli: "packages/cli",
  sync: "packages/sync",
  brand: "packages/brand",
  root: "",
};
/** The files scripts/data.mjs generates for the site and git ignores. */
const GENERATED = ["app.json", "courses.json", "npm.json", "repo.json", "community.json", "newsletter.json", "tips.json", "numbers.json"].map((file) => `catalog/${file}`);
/** The tests every module runs, once they exist (R1 to R13). */
const SHARED_TESTS = ["tests/test-boundaries.mjs", "tests/test-context-budget.mjs"];
const names = Object.keys(MODULES).join(", ");

/** The modules asked for, each once. Throws when there is none or one is unknown. */
export function parseArgs(argv) {
  if (!argv.length) throw new Error(`which module? One or more of: ${names}`);
  for (const name of argv) if (!Object.hasOwn(MODULES, name)) throw new Error(`unknown module: ${name}. One or more of: ${names}`);
  return [...new Set(argv)];
}

/** Whether the running Node is at least the one a `>=A.B.C` range asks for. A range of another shape is not judged. */
export function nodeOk(running, range) {
  const m = /^>=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(String(range).trim());
  if (!m) return true;
  const want = [m[1], m[2] ?? 0, m[3] ?? 0].map(Number);
  const have = running.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (have[i] !== want[i]) return have[i] > want[i];
  return true;
}

/** The steps, in order: per module, then what every change needs. */
export function plan(modules, { exists = existsSync } = {}) {
  const steps = [];
  for (const name of modules) {
    if (name === "root") {
      steps.push({ label: "catalog validation", cmd: "node", args: ["scripts/validate.mjs"] });
      steps.push({ label: "tests of root", cmd: "npm", args: ["run", "test:root"] });
      continue;
    }
    // The site imports files that scripts/data.mjs generates and git ignores: a fresh clone has none of them, and a
    // clone from before the newest one lacks it.
    if (name === "web" && GENERATED.some((file) => !exists(join(ROOT, file)))) steps.push({ label: "site data", cmd: "node", args: ["scripts/data.mjs"] });
    steps.push({ label: `types of ${name}`, cmd: "npm", args: ["run", "typecheck", "-w", MODULES[name], "--if-present"] });
    steps.push({ label: `tests of ${name}`, cmd: "npm", args: ["run", "test", "-w", MODULES[name], "--if-present"] });
  }
  steps.push({ label: "spec references", cmd: "node", args: ["scripts/check-spec-refs.mjs"] });
  steps.push({ label: "spec index", cmd: "node", args: ["scripts/spec-index.mjs"] });
  for (const file of SHARED_TESTS) if (exists(join(ROOT, file))) steps.push({ label: file, cmd: "node", args: ["--test", file] });
  return steps;
}

/** Runs `npm` or `node` from the root, with the output on the terminal. Returns the exit code. */
function exec(cmd, args) {
  const options = { cwd: ROOT, stdio: "inherit" };
  // Under `npm run`, npm says where its own script is: no shell and no npm.cmd on Windows.
  const own = process.env.npm_execpath;
  let done;
  if (cmd !== "npm") done = spawnSync(process.execPath, args, options);
  else if (own && /\.[cm]?js$/.test(own)) done = spawnSync(process.execPath, [own, ...args], options);
  // Outside npm, Windows only starts npm.cmd through a shell. The arguments are fixed words, with no space in them.
  else if (process.platform === "win32") done = spawnSync(["npm.cmd", ...args].join(" "), { ...options, shell: true });
  else done = spawnSync("npm", args, options);
  if (done.error) console.error(`check: could not start ${cmd}: ${done.error.message}`);
  return done.status ?? 1;
}

/** Runs the plan and returns the exit code: 0 all passed, 1 a step failed or could not start, 2 no valid module. */
export async function main(argv, { run = exec, out = console.log, node = process.versions.node, range, exists = existsSync } = {}) {
  let modules;
  try {
    modules = parseArgs(argv);
  } catch (e) {
    out(`check: ${e.message}`);
    out("Usage: npm run check -- <module>...");
    return 2;
  }
  const wanted = range ?? JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).engines?.node ?? "*";
  if (!nodeOk(node, wanted)) {
    out(`check: Node ${node} is older than this repository needs (${wanted}, in package.json). Install that version and run again.`);
    return 1;
  }
  if (!exists(join(ROOT, "node_modules"))) {
    out("check: the dependencies are not installed. Run: npm ci");
    return 1;
  }
  const times = [];
  for (const step of plan(modules, { exists })) {
    out(`check: ${step.label} (${[step.cmd, ...step.args].join(" ")})`);
    const start = Date.now();
    if (run(step.cmd, step.args) !== 0) {
      out(`check: failed at "${step.label}". Fix it and run again: npm run check -- ${modules.join(" ")}`);
      return 1;
    }
    times.push(`${step.label} ${Math.round((Date.now() - start) / 1000)} s`);
  }
  out(`check: ok (${modules.join(", ")}): ${times.join(", ")}`);
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
