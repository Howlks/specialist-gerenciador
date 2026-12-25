// What "Publish site" publishes (scripts/site-changed.mjs; docs/specs/operations/site-publishing-and-maintenance.md R4a to R4c),
// on real git repositories in a temporary folder: a remote, a robot's clone that saves, and the clone of the run that looks.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { SITE_PATHS, siteChanged, takeNewestData } from "../scripts/site-changed.mjs";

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
  return { save, run, publish, online, tag, head: (dir) => git(dir, "rev-parse", "HEAD") };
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
  w.save({ "data/community.json": "first" });
  assert.equal(siteChanged(w.run()).publish, true, "the first look");
  w.save({ "data/community.json": "first and second" });
  // The first publish has not ended yet, so the second look still sees the old site.
  assert.equal(siteChanged(w.run()).publish, true, "the second look");
  // Each publish checks out the branch when it starts, not the commit of its event: the order does not matter.
  for (let i = 0; i < 2; i++) {
    w.publish(w.run());
    assert.equal(w.online(), "first and second");
  }
  assert.equal(siteChanged(w.run()).publish, false);
});

test("a release takes the data saved after its tag, and only that (R4c)", () => {
  const w = world();
  w.tag("v1.0.0");
  const same = w.run("v1.0.0");
  assert.equal(takeNewestData("v3", same), false, "nothing after the tag");
  const approved = w.save({ "data/community.json": "pack" });
  w.publish(w.run());
  const release = w.run("v1.0.0");
  assert.equal(takeNewestData("v3", release), true);
  assert.equal(w.head(release), approved);
  assert.equal(w.publish(release), approved);
  assert.equal(w.online(), "pack", "the approval stays online after the release");
  // A change the site does not read has no publish of its own, so it must not hold the data back.
  w.save({ "docs/a.md": "d" });
  assert.equal(takeNewestData("v3", w.run("v1.0.0")), true);
  // A merge after the tag is another version: it is not published as this one, and its own push publishes it.
  w.save({ "apps/web/page.tsx": "2" });
  const later = w.run("v1.0.0");
  const tag = w.head(later);
  assert.equal(takeNewestData("v3", later), false);
  assert.equal(w.head(later), tag);
  assert.equal(takeNewestData("no-such-branch", later), false, "a failure keeps the tag");
});

test("the paths compared are the ones whose push publishes the site (R1, R4a)", () => {
  const yml = readFileSync(new URL("../.github/workflows/publicar-site.yml", import.meta.url), "utf8");
  const paths = [.../\n {4}paths: \[(.*)\]/.exec(yml)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(paths, SITE_PATHS.map((p) => `${p}/**`));
});