#!/usr/bin/env node
// Skill .zip files for the Claude chat (docs/specs/site/install-with-ai.md R15, R16). "Publish site" runs it after the
// build and before publishing: for each `skills` folder of an offerable item with a license from the list, it fetches
// the analyzed commit (never the default branch), reads every file with the same scan as the seal and writes
// apps/web/out/skills/<id>/<folder>-<12 hex>.zip, then apps/web/out/skills/index.json.
// An item that does not qualify gets no .zip. A repository that does not download (network, a commit gone) is skipped
// with a warning and the site publishes without its .zip. The step only fails on its own failure: the catalog it cannot
// read, the files it cannot write, a bug.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zipFiles } from "../apps/manager/src/agent/zip.ts";
import { lastSegment, skillsProblem } from "../packages/core/src/catalog.ts";
import { isOfferable, skillZipFile, ZIP_LICENSES } from "../packages/core/src/web-install.ts";
import { citedFiles, scanFile, scanReads } from "./security-rules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Above this a file is not read by the scan (scripts/security.mjs `MAX_BLOB`): it would go into the .zip unread. */
export const MAX_FILE_BYTES = 307_200;
/** The sum of a skill's files, the limit of the manager's .zip (manager/on-the-web.md R4). */
export const MAX_SKILL_BYTES = 31_457_280;
/** What the manager's .zip leaves out (manager/on-the-web.md R3); links and submodules are left out too. */
const SKIP = new Set([".git", "node_modules", "__pycache__", ".DS_Store", ".venv", "venv"]);
const LICENSE_FILE = /^(LICEN[CS]E|COPYING)/i;
/** The two files the step adds inside the folder, next to SKILL.md. */
export const LICENSE_COPY = "LICENSE-source";
export const AUTHORS_FILE = "AUTHORS-source.txt";
/** A fixed date inside every .zip: the same commit gives the same bytes. */
const ZIP_DATE = new Date(2000, 0, 1);
const GIT_TIMEOUT = 180_000;

/** A git command that did not work: the repository did not download. Skips the item, never the step. */
class GitError extends Error {}

/** A path inside the .zip: relative, `/` only, no empty, `.` or `..` segment, no drive or control character. */
export function safeEntry(name) {
  if (typeof name !== "string" || !name || name.startsWith("/") || name.includes("\\") || name.includes(":")) return false;
  if ([...name].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return false;
  return name.split("/").every((s) => s !== "" && s !== "." && s !== "..");
}

function gitIn(dir) {
  // GIT_NO_LAZY_FETCH: a blob that is not here is an error, never one more download per file.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1" };
  return (args, input) => {
    const r = spawnSync("git", ["-c", "core.quotePath=false", ...args], { cwd: dir, env, input, timeout: GIT_TIMEOUT, maxBuffer: 1 << 30 });
    if (r.status !== 0) throw new GitError(`git ${args[0]}: ${String(r.stderr || r.error || "").trim().split("\n").pop()}`);
    return r.stdout;
  };
}

/** `git ls-tree -z` output: mode, type, oid and path of each entry. */
function treeEntries(out) {
  const entries = [];
  for (const line of out.toString("utf8").split("\0")) {
    const m = /^(\d+) (\w+) ([0-9a-f]+)\t(.+)$/s.exec(line);
    if (m) entries.push({ mode: m[1], type: m[2], oid: m[3], path: m[4] });
  }
  return entries;
}

/** `git cat-file --batch` output: the bytes of each blob by oid; a missing one is not in the map. */
function batchBlobs(out) {
  const blobs = new Map();
  let at = 0;
  while (at < out.length) {
    const end = out.indexOf(0x0a, at);
    if (end < 0) break;
    const head = out.subarray(at, end).toString("utf8").split(" ");
    at = end + 1;
    if (head[1] !== "blob") continue;
    const size = Number(head[2]);
    blobs.set(head[0], out.subarray(at, at + size));
    at += size + 1;
  }
  return blobs;
}

const isRegular = (e) => e.type === "blob" && (e.mode === "100644" || e.mode === "100755");

/**
 * Fetches the item's analyzed commit into `dir`: the trees first, then only the blobs of its skill folders and of the
 * root license file. Returns what the folders need, or throws GitError when the repository does not download.
 */
function fetchCommit(item, dir, remote) {
  const git = gitIn(dir);
  const commit = item.security.commit;
  git(["init", "-q"]);
  git(["remote", "add", "origin", remote(item.repo)]);
  git(["fetch", "-q", "--depth", "1", "--filter=blob:none", "--no-tags", "origin", commit]);
  const root = treeEntries(git(["ls-tree", "-z", commit]));
  const license = root.filter((e) => isRegular(e) && LICENSE_FILE.test(e.path)).sort((a, b) => (a.path < b.path ? -1 : 1))[0] || null;
  const folders = item.skills.map((folder) => ({ folder, entries: treeEntries(git(["ls-tree", "-r", "-z", commit, "--", folder])).filter((e) => e.path.startsWith(folder + "/")) }));
  const wanted = [...new Set([...(license ? [license.oid] : []), ...folders.flatMap((f) => f.entries.filter(isRegular).map((e) => e.oid))])];
  if (wanted.length) {
    git(["-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none", "--stdin"], wanted.join("\n") + "\n");
  }
  const blobs = wanted.length ? batchBlobs(git(["cat-file", "--batch"], wanted.join("\n") + "\n")) : new Map();
  if (wanted.some((oid) => !blobs.has(oid))) throw new GitError("a file of the commit did not download");
  return { license: license && { path: license.path, data: blobs.get(license.oid) }, folders, blobs };
}

/** The text of AUTHORS-source.txt: where the folder comes from, the commit and the license. */
export const authorsText = (item, folder, licensePath) =>
  [
    `Source: https://github.com/${item.repo}`,
    `Commit: ${item.security.commit}`,
    `Folder: ${folder}`,
    `License: ${item.gh.license} (the repository's ${licensePath}, copied as ${LICENSE_COPY})`,
    "",
    "The authors of that repository wrote these files. Specialist Agent packed them unchanged from the analyzed commit,",
    "after reading every one with the security scan of its seal.",
    "",
  ].join("\n");

/**
 * One folder's .zip, or the reason it has none. `entries` are the folder's tree entries, `blobs` their bytes by oid;
 * every file that goes in must be read by the scan (scanReads), stay under the size limits and have no finding above
 * `info`.
 */
export function folderZip(item, folder, entries, blobs, license) {
  const skill = lastSegment(folder);
  const kept = [];
  for (const e of entries) {
    const rel = e.path.slice(folder.length + 1);
    if (rel.split("/").some((s) => SKIP.has(s)) || !isRegular(e)) continue;
    kept.push({ path: e.path, rel, data: blobs.get(e.oid) });
  }
  if (!kept.some((f) => f.rel === "SKILL.md")) return { reason: "no SKILL.md" };
  if (kept.some((f) => f.rel === LICENSE_COPY || f.rel === AUTHORS_FILE)) return { reason: `the folder already has ${LICENSE_COPY} or ${AUTHORS_FILE}` };
  const big = kept.find((f) => f.data.length > MAX_FILE_BYTES);
  if (big) return { reason: `${big.path} is above ${MAX_FILE_BYTES} bytes` };
  if (kept.reduce((n, f) => n + f.data.length, 0) > MAX_SKILL_BYTES) return { reason: `the folder is above ${MAX_SKILL_BYTES} bytes` };
  const cited = new Set(kept.flatMap((f) => citedFiles(f.path, f.data.toString("utf8"))));
  for (const f of kept) {
    const opts = { cited: cited.has(f.path) };
    if (!scanReads(f.path, opts)) return { reason: `${f.path} is a file the scan does not read` };
    const finding = scanFile(f.path, f.data.toString("utf8"), item.repo, opts).find((a) => a.level !== "info");
    if (finding) return { reason: `${f.path}: finding "${finding.id}" (${finding.level})` };
  }
  const files = [
    ...kept.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0)).map((f) => ({ name: `${skill}/${f.rel}`, data: Buffer.from(f.data) })),
    { name: `${skill}/${LICENSE_COPY}`, data: Buffer.from(license.data) },
    { name: `${skill}/${AUTHORS_FILE}`, data: Buffer.from(authorsText(item, folder, license.path), "utf8") },
  ];
  const unsafe = files.find((f) => !safeEntry(f.name));
  if (unsafe) return { reason: `unsafe path ${JSON.stringify(unsafe.name)}` };
  return { skill, files, zip: zipFiles(files, ZIP_DATE) };
}

/** Why an item has no .zip before anything is fetched, or '' when it may have one. */
export function itemReason(item, packs) {
  if (item.skills === undefined) return "no skills";
  if (skillsProblem(item.kind, item.skills)) return "invalid skills";
  if (!isOfferable(item, packs)) return "not offerable";
  if (!ZIP_LICENSES.includes(item.gh?.license)) return `license ${item.gh?.license ?? "unknown"} is not in the list`;
  return "";
}

/**
 * Writes `<out>/skills/<id>/*.zip` and `<out>/skills/index.json` from the public catalog. `remote` gives the address
 * git fetches a repository from (GitHub; the tests give a local folder). `onSkill` gets the files of each .zip, for the
 * hosted connector (scripts/connector.mjs). Returns the index.
 */
export function zipSkills({ catalog, out, remote = (repo) => `https://github.com/${repo}.git`, log = console.log, onSkill = () => {} }) {
  const dest = join(out, "skills");
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  const index = { version: 1, skills: [] };
  for (const item of catalog.items) {
    if (item.skills === undefined) continue;
    const reason = itemReason(item, catalog.packs);
    if (reason) {
      log(`${item.id}: no .zip (${reason})`);
      continue;
    }
    const dir = mkdtempSync(join(tmpdir(), "sa-zip-"));
    try {
      let fetched;
      try {
        fetched = fetchCommit(item, dir, remote);
      } catch (e) {
        if (!(e instanceof GitError)) throw e;
        log(`::warning::${item.id}: no .zip, ${item.repo} did not download (${e.message})`);
        continue;
      }
      if (!fetched.license || fetched.license.data.length > MAX_FILE_BYTES) {
        log(`${item.id}: no .zip (no license file at the repository root)`);
        continue;
      }
      for (const { folder, entries } of fetched.folders) {
        const r = folderZip(item, folder, entries, fetched.blobs, fetched.license);
        if (!r.zip) {
          log(`${item.id} ${folder}: no .zip (${r.reason})`);
          continue;
        }
        const file = skillZipFile(item.id, r.skill, item.security.commit);
        mkdirSync(dirname(join(out, file)), { recursive: true });
        writeFileSync(join(out, file), r.zip);
        onSkill({ item, skill: r.skill, files: r.files });
        index.skills.push({ id: item.id, skill: r.skill, file, bytes: r.zip.length, license: item.gh.license });
        log(`${item.id} ${folder}: ${file} (${r.zip.length} bytes)`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  writeFileSync(join(dest, "index.json"), JSON.stringify(index, null, 2) + "\n");
  return index;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const catalog = JSON.parse(readFileSync(join(ROOT, "catalog", "catalog.json"), "utf8"));
  const index = zipSkills({ catalog, out: join(ROOT, "apps", "web", "out") });
  console.log(`skills/index.json: ${index.skills.length} .zip`);
}
