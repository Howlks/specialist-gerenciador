#!/usr/bin/env node
// Product version: a single one for the app and for the npm package.
// Picks the next one from the commits since the last tag (pattern "type(scope): message"):
//   feat -> new version (3.1.0); fix, perf, refactor, revert -> fix (3.0.1);
//   "!" after the type or "BREAKING CHANGE" in the text -> major version (4.0.0);
//   only docs, ci, chore, test, style or build -> releases nothing.
// Without the tag of the version in package.json (first time), releases that version.
//
// Usage:
//   node scripts/version.mjs [--bump auto|patch|minor|major]   writes release=, version= and tag= (for GITHUB_OUTPUT)
//   node scripts/version.mjs --apply 3.1.0                    writes the version to the product's package.json files
//   node scripts/version.mjs --notes                            release notes in Markdown, since the last tag
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Where the product version lives. The app and the npm package always come out with the same number. */
export const FILES = ["package.json", "packages/cli/package.json", "apps/manager/package.json"];
/** The plugin launcher starts the released CLI, so it carries the same version. */
export const CONNECTOR = "plugins/specialist-agent/bin/conector.mjs";
const PIN = /^export const CLI_VERSION = (['"])[^'"]*\1/m;

/** Writes `version` into the launcher text. Throws when the line is missing, so a release never ships an unpinned plugin. */
export function pinConnector(text, version) {
  if (!SEMVER.test(version)) throw new Error(`versão inválida: ${version}`);
  if (!PIN.test(text)) throw new Error(`${CONNECTOR} has no CLI_VERSION line`);
  return text.replace(PIN, `export const CLI_VERSION = '${version}'`);
}
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const ORDER = { patch: 1, minor: 2, major: 3 };

/** The weight of a commit: major, minor, patch or null (does not release). */
export function classify(message) {
  const [title = "", ...rest] = String(message).split("\n");
  const m = title.match(/^(\w+)(\([^)]*\))?(!)?:\s/);
  if (!m) return null;
  if (m[3] || /^BREAKING[ -]CHANGE:/m.test(rest.join("\n"))) return "major";
  if (m[1] === "feat") return "minor";
  if (["fix", "perf", "refactor", "revert"].includes(m[1])) return "patch";
  return null;
}

export function bump(version, type) {
  const m = String(version).match(SEMVER);
  if (!m) throw new Error(`versão inválida: ${version}`);
  const [maj, min, pat] = m.slice(1).map(Number);
  if (type === "major") return `${maj + 1}.0.0`;
  if (type === "minor") return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

/** Decides whether it releases and which number. `tags` are the versions already published (without the "v"). */
export function nextVersion({ current, tags, commits, weight: forced = "auto" }) {
  if (!tags.includes(current)) return { release: true, version: current };
  const weights = commits.map(classify).filter(Boolean);
  const weight = forced !== "auto" ? forced : weights.sort((a, b) => ORDER[b] - ORDER[a])[0];
  if (!weight) return { release: false, version: current };
  return { release: true, version: bump(current, weight) };
}

// English first, then the Portuguese translation (github-surfaces R1). Nothing parses these headings: the manager shows the
// Release notes as plain text (versioning-and-release R6).
const TITLES = { minor: "New features · Novidades", patch: "Fixes and improvements · Correções e melhorias", major: "Breaking changes · Mudanças grandes" };

/** Release notes grouped, with only the title of each commit (without the type). */
export function notes(commits) {
  const groups = { major: [], minor: [], patch: [] };
  for (const c of commits) {
    const weight = classify(c);
    if (!weight) continue;
    const title = c.split("\n")[0].replace(/^\w+(\([^)]*\))?!?:\s*/, "");
    groups[weight].push(title.charAt(0).toUpperCase() + title.slice(1));
  }
  return ["major", "minor", "patch"]
    .filter((k) => groups[k].length)
    .map((k) => `### ${TITLES[k]}\n\n${groups[k].map((t) => `- ${t}`).join("\n")}`)
    .join("\n\n");
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

function publishedTags() {
  return git("tag", "--list", "v*")
    .split("\n")
    .map((t) => t.trim().replace(/^v/, ""))
    .filter((t) => SEMVER.test(t));
}

function lastTag(tags) {
  const sorted = [...tags].sort((a, b) => {
    const pa = a.split(".").map(Number);
    const pb = b.split(".").map(Number);
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
  });
  return sorted.pop() || null;
}

function commitsSince(tag) {
  const band = tag ? [`v${tag}..HEAD`] : ["HEAD"];
  const output = git("log", ...band, "--format=%s%n%b%x1e");
  return output.split("\x1e").map((c) => c.trim()).filter(Boolean);
}

export function apply(version) {
  if (!SEMVER.test(version)) throw new Error(`versão inválida: ${version}`);
  for (const p of FILES) {
    const text = readFileSync(join(ROOT, p), "utf8");
    const indent = (text.match(/^\{\r?\n( +)/) || [])[1]?.length || 2;
    const json = JSON.parse(text);
    json.version = version;
    writeFileSync(join(ROOT, p), JSON.stringify(json, null, indent) + "\n");
  }
  const connector = join(ROOT, CONNECTOR);
  writeFileSync(connector, pinConnector(readFileSync(connector, "utf8"), version));
}

function main(argv) {
  const pos = (name) => argv.indexOf(name);
  if (pos("--apply") >= 0) {
    apply(argv[pos("--apply") + 1]);
    console.log(`Versão ${argv[pos("--apply") + 1]} gravada em ${[...FILES, CONNECTOR].join(", ")}.`);
    return;
  }
  const tags = publishedTags();
  const previous = lastTag(tags);
  if (pos("--notes") >= 0) {
    console.log(notes(commitsSince(previous)) || "Internal changes. · Ajustes internos.");
    return;
  }
  const weight = pos("--bump") >= 0 ? argv[pos("--bump") + 1] : "auto";
  if (!["auto", "patch", "minor", "major"].includes(weight)) throw new Error(`invalid --bump: ${weight}`);
  const current = readJson("package.json").version;
  const r = nextVersion({ current, tags, commits: commitsSince(previous), weight });
  console.log(`release=${r.release}`);
  console.log(`version=${r.version}`);
  console.log(`tag=v${r.version}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
