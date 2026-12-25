#!/usr/bin/env node
// Decides what "Publish site" publishes, by the commits and never by a guess
// (docs/specs/operations/site-publishing-and-maintenance.md R4a, R4c). Every publish writes its commit in the message it leaves
// on gh-pages, so what is online can be compared with the branch.
// Usage: node scripts/site-changed.mjs                 prints publish=yes or publish=no, for $GITHUB_OUTPUT
//        node scripts/site-changed.mjs newest <branch>  a release's checkout takes the data saved after its tag
import { execFileSync } from "node:child_process";
import { isMain } from "./is-main.mjs";

/** What the site is built from: the same paths whose push publishes it (a test compares them). */
export const SITE_PATHS = ["apps/web", "packages", "data", "catalog", "scripts"];
/** What the robots save: a branch that differs from a release's tag only here has newer data and the same program. */
const DATA = /^(data|catalog)\//;
/** The message of a publish: "Publish the site <commit>". */
const MESSAGE = /^Publish the site ([0-9a-f]{40})$/;

const gitIn = (cwd) => (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const lines = (text) => text.split("\n").filter(Boolean);

/** Whether the checked out commit has something that is not online. With no sure answer it is yes: a missed publish is worse than an extra one. */
export function siteChanged(cwd = process.cwd()) {
  const git = gitIn(cwd);
  try {
    git("fetch", "--no-tags", "--depth=1", "origin", "gh-pages");
    const online = MESSAGE.exec(git("log", "-1", "--format=%s", "FETCH_HEAD"))?.[1];
    if (!online) return { publish: true, why: "the site online does not say its commit" };
    git("fetch", "--no-tags", "--depth=1", "origin", online);
    const changed = lines(git("diff", "--name-only", "--no-renames", online, "HEAD", "--", ...SITE_PATHS));
    return changed.length ? { publish: true, why: `${changed.length} file(s) not online yet, such as ${changed[0]}` } : { publish: false, why: `the site online already has everything (${online.slice(0, 7)})` };
  } catch (error) {
    return { publish: true, why: `could not compare with the site online (${String(error.message).split("\n")[0]})` };
  }
}

/** Moves a release's checkout to the branch when only data changed after the tag. Returns whether it moved; a failure keeps the tag. */
export function takeNewestData(branch, cwd = process.cwd()) {
  const git = gitIn(cwd);
  try {
    git("fetch", "--no-tags", "--depth=1", "origin", `refs/heads/${branch}`);
    const changed = lines(git("diff", "--name-only", "--no-renames", "HEAD", "FETCH_HEAD", "--", ...SITE_PATHS));
    if (!changed.length || !changed.every((p) => DATA.test(p))) return false;
    git("checkout", "--detach", "FETCH_HEAD");
    return true;
  } catch (error) {
    console.error(`The tag's own data stays (${String(error.message).split("\n")[0]}).`);
    return false;
  }
}

if (isMain(import.meta.url)) {
  const [what, branch] = process.argv.slice(2);
  if (what === "newest" && branch) {
    console.log(takeNewestData(branch) ? "The data saved after the tag goes in." : "The site goes out from the tag.");
  } else {
    const { publish, why } = siteChanged();
    console.error(`${publish ? "Publish" : "Nothing to publish"}: ${why}.`);
    console.log(`publish=${publish ? "yes" : "no"}`);
  }
}