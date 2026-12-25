#!/usr/bin/env node
// Says whether the site has something new to publish, by the commits and never by a guess
// (docs/specs/operations/site-publishing-and-maintenance.md R4a). Every publish writes its commit in the message it leaves
// on gh-pages, so what is online can be compared with the branch.
// Usage: node scripts/site-changed.mjs   prints publish=yes or publish=no, for $GITHUB_OUTPUT
import { execFileSync } from "node:child_process";
import { isMain } from "./is-main.mjs";

/** What the site is built from: the same paths whose push publishes it (a test compares them). */
export const SITE_PATHS = ["apps/web", "packages", "data", "catalog", "scripts"];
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

if (isMain(import.meta.url)) {
  const { publish, why } = siteChanged();
  console.error(`${publish ? "Publish" : "Nothing to publish"}: ${why}.`);
  console.log(`publish=${publish ? "yes" : "no"}`);
}
