#!/usr/bin/env node
// Points git at .githooks in this clone, so the pre-push hook guards v3 (docs/specs/operations/delivery-commands.md R1).
// npm runs it after `npm install` and `npm ci` (the `prepare` script). It never fails an install, and it changes
// nothing in CI, outside the top of a git clone, or in a clone that already uses another hooks folder.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The hooks folder, relative to the root of the clone (and of each of its worktrees). */
export const HOOKS = ".githooks";

const exec = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

/** Sets `core.hooksPath` and says what happened: "ci", "no-git", "kept" (another folder is set), "same" or "set". */
export function installHooks({ run = exec, env = process.env } = {}) {
  const on = (value) => Boolean(value) && value !== "false" && value !== "0";
  if (on(env.CI) || on(env.GITHUB_ACTIONS)) return "ci";
  try {
    // Empty only at the top of a work tree: a copy of this folder inside another repository leaves that one alone.
    if (run("git", ["rev-parse", "--show-cdup"]) !== "") return "no-git";
  } catch {
    return "no-git";
  }
  let current = "";
  try {
    current = run("git", ["config", "--get", "core.hooksPath"]);
  } catch {
    // git exits with 1 when the setting does not exist.
  }
  if (current === HOOKS) return "same";
  if (current) return "kept";
  try {
    run("git", ["config", "core.hooksPath", HOOKS]);
  } catch {
    return "no-git";
  }
  return "set";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const done = installHooks();
    if (done === "set") console.log(`git hooks: this clone now uses ${HOOKS}. A push to v3 or main is refused; merge with: npm run ship -- <PR>`);
    if (done === "kept") console.log(`git hooks: this clone uses another hooks folder, left as it is. To guard v3 here: git config core.hooksPath ${HOOKS}`);
  } catch {
    // An install never fails because of the hooks.
  }
}
