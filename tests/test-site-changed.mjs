// What "Publish site" publishes (scripts/site-changed.mjs; docs/specs/operations/site-publishing-and-maintenance.md R4a, R4b, R12),
// on real git repositories in a temporary folder: a remote, a robot's clone that saves, and the clone of the run that looks.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { SITE_PATHS, siteChanged } from "../scripts/site-changed.mjs";

const YML = readFileSync(new URL("../.github/workflows/publicar-site.yml", import.meta.url), "utf8");
/** The `ref` the job that publishes gives to its checkout, read from the workflow: the queue below obeys it. */
const REF = /\n {2}publicar:\n[\s\S]*?uses: actions\/checkout@[^\n]*\n(?:\s+with:\n(?:\s+#[^\n]*\n)*\s+ref: ([^\n]*)\n)?/.exec(YML)[1] ?? "";

const root = mkdtempSync(join(tmpdir(), "sa-site-changed-"));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

let count = 0;
/** A remote with v3 and a published site, a clone that saves in it, and `run(ref)`: a new shallow checkout, as the Action makes. */
function world() {
  const base = join(root, `w${++count}`);
  mkdirSync(base);
  const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Robot", "-c", "user.email=robot@example.test", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const remote = join(base, "remote.git");
  git(base, "init", "-q", "--bare", "-b", "v3", remote);
  const url = pathToFileURL(remote).href;
  const work = join(base, "work");
  git(base, "init", "-q", "-b", "v3", work);
  git(work, "remote", "add", "origin", url);
  const save = (files, message = "chore: save") => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(work, path)), { recursive: true });
      writeFileSync(join(work, path), text);
    }
    git(work, "add", "-A");
    git(work, "commit", "-q", "--allow-empty", "-m", message);
    git(work, "push", "-q", "origin", "HEAD:v3");
    return git(work, "rev-parse", "HEAD");
  };
  let checkouts = 0;
  const run = (ref = "v3") => {
    const dir = join(base, `run${++checkouts}`);
    git(base, "clone", "-q", "--depth=1", "--branch", ref, url, dir);
    return dir;
  };
  const event = (sha) => ({ ref: "refs/heads/v3", sha });
  /** The checkout of a publish of `event` that starts now. As actions/checkout does: with a `ref`, what it names now; without one, the event's commit. */
  const start = ({ ref, sha }) => {
    assert.ok(["", "${{ github.ref }}"].includes(REF), `a ref this test cannot read: ${REF}`);
    if (REF) return run(ref.replace(/^refs\/(heads|tags)\//, ""));
    const dir = run();
    git(dir, "fetch", "-q", "--depth=1", "origin", sha);
    git(dir, "checkout", "-q", "--detach", sha);
    return dir;
  };
  // What the Action leaves on gh-pages: here the site is the community data of the commit it was built from.
  const publish = (dir, message) => {
    const sha = git(dir, "rev-parse", "HEAD");
    const out = join(base, `out${++checkouts}`);
    git(base, "init", "-q", "-b", "gh-pages", out);
    writeFileSync(join(out, "community.json"), readFileSync(join(dir, "data/community.json")));
    git(out, "add", "-A");
    git(out, "commit", "-q", "-m", message ?? `Publish the site ${sha}`);
    git(out, "push", "-q", "--force", url, "gh-pages");
    return sha;
  };
  const online = () => git(remote, "show", "gh-pages:community.json");
  const tag = (name) => (git(work, "tag", name), git(work, "push", "-q", "origin", name));
  save({ "data/community.json": "none", "docs/a.md": "a", "apps/web/page.tsx": "1" });
  const contains = (sha, older) => git(work, "merge-base", sha, older) === older;
  return { save, run, event, start, publish, online, tag, contains, head: (dir) => git(dir, "rev-parse", "HEAD") };
}

test("a submission that saves nothing publishes nothing, and neither does a commit the site does not read (R4a)", () => {
  const w = world();
  w.publish(w.run());
  assert.equal(siteChanged(w.run()).publish, false);
  w.save({ "docs/a.md": "b", ".github/x.yml": "x" });
  assert.equal(siteChanged(w.run()).publish, false);
});

test("an approval, a removal and an author claim that change the data publish (R4a)", () => {
  const w = world();
  for (const files of [{ "data/community.json": "pack" }, { "data/community.json": "none" }, { "data/catalog.json": "claim" }]) {
    w.publish(w.run());
    assert.equal(siteChanged(w.run()).publish, false);
    w.save(files);
    assert.equal(siteChanged(w.run()).publish, true, JSON.stringify(files));
  }
});

test("a publish that failed is made up for by the next event, even one that saves nothing (R4a)", () => {
  const w = world();
  w.publish(w.run());
  w.save({ "data/tips.json": "tip" });
  // The publish of that tip failed: nothing new reached gh-pages.
  w.save({ "docs/a.md": "c" });
  assert.equal(siteChanged(w.run()).publish, true);
});

test("with no sure answer it publishes (R4a)", () => {
  const none = world();
  assert.equal(siteChanged(none.run()).publish, true, "no gh-pages");
  const byHand = world();
  byHand.publish(byHand.run(), "Publish the site");
  assert.equal(siteChanged(byHand.run()).publish, true, "a message without the commit");
  byHand.publish(byHand.run(), `Publish the site ${"0".repeat(40)}`);
  assert.equal(siteChanged(byHand.run()).publish, true, "a commit that does not exist");
  assert.equal(siteChanged(root).publish, true, "not a repository");
});

test("two approvals close together: both publish, and whichever goes last puts both online (R4b)", () => {
  const w = world();
  w.publish(w.run());
  const first = w.event(w.save({ "data/community.json": "first" }));
  assert.equal(siteChanged(w.run()).publish, true, "the first look");
  const second = w.event(w.save({ "data/community.json": "first and second" }));
  // The first publish has not ended yet, so the second look still sees the old site.
  assert.equal(siteChanged(w.run()).publish, true, "the second look");
  for (const event of [second, first]) {
    w.publish(w.start(event));
    assert.equal(w.online(), "first and second");
  }
  assert.equal(siteChanged(w.run()).publish, false);
});

test("a push that waited does not take off an approval that went online before it (R4b)", () => {
  const w = world();
  w.publish(w.run());
  // R1, the publish of a robot, waits; the push P1 enters the queue after it; then a robot saves the approval D2.
  const r1 = w.event(w.save({ "data/community.json": "D1" }));
  const p1 = w.event(w.save({ "apps/web/page.tsx": "P1" }));
  w.save({ "data/community.json": "D1 and D2" });
  // R1 starts and puts D2 online, so the look of D2 has nothing to publish and enters no queue.
  w.publish(w.start(r1));
  assert.equal(w.online(), "D1 and D2");
  assert.equal(siteChanged(w.run()).publish, false, "the look of D2");
  // P1 goes last: nothing would bring D2 back.
  w.publish(w.start(p1));
  assert.equal(w.online(), "D1 and D2");
});

test("a release behind a newer merge takes neither the merge nor an approval off the site (R4b, R12)", () => {
  const w = world();
  w.publish(w.run());
  const merge = w.event(w.save({ "packages/core/a.ts": "1" }));
  // The release pushes its version commit; its own run is still the one of the merge that started it.
  const version = w.save({ "data/config.json": "1.1.0" }, "chore(release): v1.1.0");
  const later = w.event(w.save({ "apps/web/page.tsx": "newer merge", "data/community.json": "approval" }));
  w.publish(w.start(later));
  const online = w.publish(w.start(merge));
  assert.equal(online, later.sha);
  assert.equal(w.online(), "approval");
  assert.ok(w.contains(online, version), "the version the release saved is in it");
});

test("Run workflow on another branch or on a tag builds that one (R4b)", () => {
  const w = world();
  w.tag("v1.0.0");
  const old = w.head(w.run("v1.0.0"));
  w.save({ "data/community.json": "newer" });
  assert.equal(w.head(w.start({ ref: "refs/tags/v1.0.0", sha: old })), old);
});
test("the paths compared are the ones whose push publishes the site (R1, R4a)", () => {
  const paths = [.../\n {4}paths: \[(.*)\]/.exec(YML)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(paths, SITE_PATHS.map((p) => `${p}/**`));
});