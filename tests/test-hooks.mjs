#!/usr/bin/env node
// Tests of the guard of v3 (docs/specs/operations/delivery-commands.md R1): the pre-push hook, run by a real git against
// repositories in a temporary folder, and the script that points a clone at the hooks folder.
//   node --test tests/test-hooks.mjs
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOOKS, installHooks } from "../scripts/install-hooks.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const slash = (path) => path.replaceAll("\\", "/");
const tmp = mkdtempSync(join(tmpdir(), "sa-hooks-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

/** A real git, with no identity or setting taken from the machine. The hook must not see the CI of this run. */
function git(cwd, args, env = {}) {
  const fixed = ["-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false"];
  return spawnSync("git", [...fixed, ...args], { cwd, encoding: "utf8", env: { ...process.env, GITHUB_ACTIONS: "", ...env } });
}

/** A bare repository whose address ends in `owner/name.git`, as on GitHub. */
function bare(owner, name) {
  const dir = join(tmp, owner, `${name}.git`);
  mkdirSync(dir, { recursive: true });
  assert.equal(git(dir, ["init", "--bare", "-q"]).status, 0);
  return slash(dir);
}

const product = bare("Howlks", "specialist-gerenciador");
const oldName = bare("HerbertJulio", "specialist-agent");
const fork = bare("someone", "specialist-gerenciador");
const lookalikes = [bare("myHowlks", "specialist-gerenciador"), bare("Howlks", "specialist-gerenciador-docs")];
const work = join(tmp, "work");
mkdirSync(work);
git(work, ["init", "-q"]);
writeFileSync(join(work, "file.txt"), "one\n");
git(work, ["add", "file.txt"]);
assert.equal(git(work, ["commit", "-q", "-m", "test: one"]).status, 0);
git(work, ["config", "core.hooksPath", slash(join(ROOT, HOOKS))]);

const push = (remote, branch, env) => git(work, ["push", "-q", remote, `HEAD:refs/heads/${branch}`], env);
const has = (remote, branch) => git(remote, ["rev-parse", "--verify", "-q", `refs/heads/${branch}`]).status === 0;

test("the hook file: a shell script with LF, executable in the repository", () => {
  const text = readFileSync(join(ROOT, HOOKS, "pre-push"), "utf8");
  assert.ok(text.startsWith("#!/bin/sh\n"));
  assert.ok(!text.includes("\r"), "the hook has CRLF: sh cannot run it");
  assert.match(readFileSync(join(ROOT, ".gitattributes"), "utf8"), /^\.githooks\/\* text eol=lf$/m);
  // Linux and macOS only run a hook that is executable; Windows keeps no such bit, so it lives in the index.
  assert.match(git(ROOT, ["ls-files", "-s", `${HOOKS}/pre-push`]).stdout, /^100755 /);
});

test("a push to another branch of the product repository goes through", () => {
  const done = push(product, "feature");
  assert.equal(done.status, 0, done.stderr);
  assert.ok(has(product, "feature"));
});

test("a push to v3 or main of the product repository is refused, with what to do", () => {
  for (const branch of ["v3", "main"]) {
    const done = push(product, branch);
    assert.notEqual(done.status, 0);
    assert.match(done.stderr, new RegExp(`a push to ${branch} is refused\\. Push your branch, open a pull request and merge it with: npm run ship -- <PR>`));
    assert.ok(!has(product, branch), `${branch} reached the remote`);
  }
  // The same repository under its old name, and its address written without ".git" or with a slash at the end.
  for (const remote of [oldName, `${product}/`, product.replace(/\.git$/, "")]) {
    const done = push(remote, "v3");
    assert.notEqual(done.status, 0, remote);
    assert.match(done.stderr, /a push to v3 is refused/, remote);
  }
});

test("a fork is free: the hook only guards the product repository", () => {
  for (const remote of [fork, ...lookalikes]) {
    const done = push(remote, "v3");
    assert.equal(done.status, 0, done.stderr);
    assert.ok(has(remote, "v3"), remote);
  }
});

test("inside GitHub Actions the hook does nothing: the robots push to v3", () => {
  const done = push(product, "v3", { GITHUB_ACTIONS: "true" });
  assert.equal(done.status, 0, done.stderr);
  assert.ok(has(product, "v3"));
});

test("npm install points the clone at the hooks folder, and never over another choice", () => {
  const world = (answers, env = {}) => {
    const calls = [];
    const run = (cmd, args) => {
      const line = [cmd, ...args].join(" ");
      calls.push(line);
      const answer = answers[line];
      if (answer instanceof Error) throw answer;
      return answer ?? "";
    };
    return { calls, done: installHooks({ run, env }) };
  };
  const unset = new Error("exit 1");

  const fresh = world({ "git config --get core.hooksPath": unset });
  assert.equal(fresh.done, "set");
  assert.equal(fresh.calls.at(-1), "git config core.hooksPath .githooks");

  const again = world({ "git config --get core.hooksPath": ".githooks" });
  assert.equal(again.done, "same");
  const other = world({ "git config --get core.hooksPath": ".husky" });
  assert.equal(other.done, "kept");
  for (const w of [again, other]) assert.ok(!w.calls.includes("git config core.hooksPath .githooks"));

  assert.equal(world({ "git rev-parse --show-cdup": new Error("not a repository") }).done, "no-git");
  // A copy of this folder inside another repository: that repository is left alone.
  const nested = world({ "git rev-parse --show-cdup": "../", "git config --get core.hooksPath": unset });
  assert.equal(nested.done, "no-git");
  assert.deepEqual(nested.calls, ["git rev-parse --show-cdup"]);
  for (const env of [{ CI: "true" }, { GITHUB_ACTIONS: "true" }]) {
    const ci = world({}, env);
    assert.equal(ci.done, "ci");
    assert.equal(ci.calls.length, 0);
  }
  assert.equal(world({ "git config --get core.hooksPath": unset }, { CI: "false", GITHUB_ACTIONS: "" }).done, "set");
});

test("npm install runs it, and it never fails an install", () => {
  assert.equal(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts.prepare, "node scripts/install-hooks.mjs");
  // In CI it changes nothing, so the real script can run here: it exits with 0 and says nothing.
  const done = spawnSync(process.execPath, [join(ROOT, "scripts", "install-hooks.mjs")], { encoding: "utf8", env: { ...process.env, CI: "true" } });
  assert.equal(done.status, 0);
  assert.equal(done.stdout + done.stderr, "");
});
