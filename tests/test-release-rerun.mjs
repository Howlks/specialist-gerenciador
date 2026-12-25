// The release step that saves the version, run for real against a throwaway repository: the first run, a rerun after the
// push and a rerun with another package. docs/specs/operations/versioning-and-release.md (R9a).
// `node` and `npm` are stand-ins: what is tested is what the step does with git.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const yml = readFileSync(new URL("../.github/workflows/lancar-versao.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const step = yml.slice(yml.indexOf("- name: Save the version, link the site"));
const script = /\n {8}run: \|\n((?: {10}.*\n|\n)+)/.exec(step)[1].replace(/^ {10}/gm, "");

const STAND_INS = `
npm() { :; }
node() {
  case "$1" in
    scripts/version.mjs) echo "{\\"version\\":\\"$3\\"}" | tee package.json packages/cli/package.json > apps/manager/package.json ;;
    scripts/link-agent-release.mjs) echo "{\\"sha256\\": \\"$(sha256sum "$3" | cut -d ' ' -f 1)\\"}" > data/config.json ;;
  esac
}
`;

test("a rerun of the release job finishes a version that was already pushed (versioning-and-release R9a)", { skip: process.platform !== "linux" && "the job runs on Linux" }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sa-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const origin = join(dir, "origin.git");
  const seed = join(dir, "seed");
  git(dir, "init", "-q", "--bare", "-b", "main", origin);
  git(dir, "init", "-q", "-b", "main", seed);
  for (const d of ["packages/cli", "apps/manager", "data", "plugins/specialist-agent/bin"]) mkdirSync(join(seed, d), { recursive: true });
  for (const f of ["package.json", "package-lock.json", "packages/cli/package.json", "apps/manager/package.json", "data/config.json"]) writeFileSync(join(seed, f), "{}\n");
  writeFileSync(join(seed, "plugins/specialist-agent/bin/conector.mjs"), "\n");
  git(seed, "add", "-A");
  git(seed, "commit", "-qm", "feat: start");
  git(seed, "push", "-q", origin, "main");
  const tested = git(seed, "rev-parse", "HEAD");

  /** A new attempt: the job checks out the commit that triggered the run, with the package the earlier jobs kept. */
  const attempt = (name, bytes, { signed = true } = {}) => {
    const cwd = join(dir, name);
    git(dir, "clone", "-q", origin, cwd);
    git(cwd, "reset", "-q", "--hard", tested);
    mkdirSync(join(cwd, "release"));
    writeFileSync(join(cwd, "release/specialist-agent-1.2.0.tgz"), bytes);
    if (signed) writeFileSync(join(cwd, "release/specialist-agent-1.2.0.tgz.sigstore.json"), "{}\n");
    writeFileSync(join(cwd, "release/SHA256SUMS.txt"), `${createHash("sha256").update(bytes).digest("hex")}  specialist-agent-1.2.0.tgz\n`);
    return spawnSync("bash", ["-e", "-c", STAND_INS + script], { cwd, encoding: "utf8", env: { ...process.env, TESTADO: tested, VERSAO: "1.2.0", TAG: "v1.2.0", GITHUB_REF_NAME: "main" } });
  };
  const refs = () => git(origin, "for-each-ref", "--format=%(refname) %(objectname)");

  const before = refs();
  assert.notEqual(attempt("unsigned", "package", { signed: false }).status, 0, "no attestation, nothing is pushed");
  assert.equal(refs(), before);

  const first = attempt("first", "package");
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const pushed = refs();
  assert.match(pushed, /refs\/tags\/v1\.2\.0/);
  assert.equal(git(origin, "log", "-1", "--format=%s", "main"), "chore(release): v1.2.0");

  const again = attempt("again", "package");
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /already saved with this package/);
  assert.equal(refs(), pushed, "the rerun pushes nothing");

  const other = attempt("other", "another package");
  assert.equal(other.status, 1);
  assert.match(other.stdout, /already exists with another package/);
  assert.equal(refs(), pushed);
});
