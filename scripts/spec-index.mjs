#!/usr/bin/env node
// Writes the index at the end of docs/specs/README.md from the specs themselves (docs/specs/operations/spec-index.md).
// One line per spec, by area: its title, its status when it is not the usual one for the folder and, for a planned
// spec, the first sentence of what it does. Only the lines between the two markers change.
//
// Usage:
//   node scripts/spec-index.mjs          checks the index; exits with 1 when it is out of date or a spec has a problem
//   node scripts/spec-index.mjs --fix    writes the index, unless a spec has a problem
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The folders of the specs, in the order of the index (R1, R3). */
export const AREAS = ["site", "manager", "core", "operations", "planned"];
const STATUSES = ["ready", "partial", "planned"];
const README = "docs/specs/README.md";
const START = "<!-- index:start";
const END = "<!-- index:end";
const STATUS = "> Status: ";
/** A spec's file name (R1). */
const NAME = /^[a-z0-9-]+\.md$/;
const HEADING = /^#{1,6}(\s|$)/;
const FENCE = /^\s*(```|~~~)/;
const english = new Intl.Collator("en");

/** The first sentence of a paragraph, its runs of white space read as one space: up to the first `.`, `!` or `?` followed by a space or the end, or all of it (R6). */
export function firstSentence(paragraph) {
  const text = paragraph.replace(/\s+/g, " ").trim();
  return /^.*?[.!?](?= |$)/.exec(text)?.[0] ?? text;
}

/** The lines of a spec with each code block, its fences included, as blank lines: nothing in one is read (R5, R6). */
function outsideCode(lines) {
  let fence = null;
  return lines.map((line) => {
    const mark = FENCE.exec(line)?.[1];
    if (mark && (fence === null || mark === fence)) {
      fence = fence === null ? mark : null;
      return "";
    }
    return fence === null ? line : "";
  });
}

/** The first paragraph under the line `## What it does`, or null. It may start right under the heading, and ends at a blank line or a heading. */
function whatItDoes(lines) {
  const at = lines.findIndex((line) => line.trim() === "## What it does");
  if (at < 0) return null;
  let i = at + 1;
  while (i < lines.length && lines[i].trim() === "") i++;
  const paragraph = [];
  for (; i < lines.length && lines[i].trim() !== "" && !HEADING.test(lines[i]); i++) paragraph.push(lines[i]);
  return paragraph.length ? paragraph.join("\n") : null;
}

/** Every `.md` file under docs/specs, the extension in any case, except the index, as paths with "/", sorted. */
function specFiles(root) {
  const dir = join(root, "docs/specs");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.md$/i.test(d.name))
    .map((d) => relative(root, join(d.parentPath, d.name)).replaceAll("\\", "/"))
    .filter((path) => path !== README)
    .sort();
}

/** The specs, and the problems that keep one out of the index, one line each with what to do (R1, R4, R5, R7). */
export function readSpecs(root) {
  const specs = [];
  const problems = [];
  for (const path of specFiles(root)) {
    const [, , area, file, ...deeper] = path.split("/");
    if (!AREAS.includes(area) || !file || deeper.length) {
      problems.push(`${path}: a spec goes directly in docs/specs/site, manager, core, operations or planned. Move it there.`);
      continue;
    }
    if (!NAME.test(file)) {
      problems.push(`${path}: a spec's file name has only lowercase letters, digits and dashes, and ends in .md. Rename it.`);
      continue;
    }
    let text = readFileSync(join(root, path), "utf8");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const lines = outsideCode(text.replace(/\r\n/g, "\n").split("\n"));
    const found = problems.length;
    const title = lines[0].startsWith("# ") ? lines[0].slice(2).trim() : "";
    if (!title) problems.push(`${path}: the first line is not "# " and the title. Write the title there.`);
    const status = lines.find((line) => line.startsWith(STATUS))?.slice(STATUS.length).split(/\s/)[0];
    if (status === undefined) problems.push(`${path}: no line that starts with "${STATUS}". Write one under the title, with ready, partial or planned.`);
    else if (!STATUSES.includes(status)) problems.push(`${path}: the status is "${status}". Write ready, partial or planned.`);
    const what = area === "planned" ? whatItDoes(lines) : null;
    if (area === "planned" && what === null) problems.push(`${path}: no paragraph under "## What it does". The index takes its first sentence: write what the spec does there.`);
    if (problems.length === found) specs.push({ area, file, title, status, what });
  }
  return { specs, problems };
}

/** The lines between the markers: a blank line, then each area with its count and one line per spec (R3 to R6). */
export function render(specs) {
  const lines = [""];
  for (const area of AREAS) {
    const own = specs.filter((s) => s.area === area).sort((a, b) => english.compare(a.title, b.title) || english.compare(a.file, b.file));
    lines.push(`### ${area} (${own.length})`, "");
    const usual = area === "planned" ? "planned" : "ready";
    for (const s of own) {
      const title = s.title.replace(/[\\[\]]/g, (c) => `\\${c}`);
      const status = s.status === usual ? "" : ` — ${s.status}`;
      lines.push(`- [${title}](${area}/${s.file})${status}${area === "planned" ? `: ${firstSentence(s.what)}` : ""}`);
    }
    if (own.length) lines.push("");
  }
  return lines;
}

/** The file with `body` between the markers, each line ending as the start marker's line does; null unless there is one start marker and, after it, one end. The lines outside stay as they are, line ends included (R2). */
function withIndex(raw, body) {
  const lines = raw.split("\n");
  const at = (marker) => lines.flatMap((line, i) => (line.startsWith(marker) ? [i] : []));
  const [starts, ends] = [at(START), at(END)];
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) return null;
  const cr = lines[starts[0]].endsWith("\r") ? "\r" : "";
  return [...lines.slice(0, starts[0] + 1), ...body.map((line) => line + cr), ...lines.slice(ends[0])].join("\n");
}

/** The number of the first line where two texts differ, counted from 1. */
function firstDifference(a, b) {
  const [x, y] = [a.split("\n"), b.split("\n")];
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return i + 1;
}

/** Checks the index, or writes it with --fix. Returns the exit code: 0 current or written, 1 a problem or out of date, 2 a wrong argument (R8). */
export function main(argv, { root = ROOT, out = console.log } = {}) {
  const wrong = argv.find((arg) => arg !== "--fix");
  if (wrong !== undefined) {
    out(`spec-index: unknown argument "${wrong}". Run it with no argument to check the index, or with --fix to write it.`);
    return 2;
  }
  const { specs, problems } = readSpecs(root);
  const path = join(root, README);
  // Read without checking first: a check and then a read or a write could see two different files.
  let raw = null;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const next = raw === null ? null : withIndex(raw, render(specs));
  if (raw === null) problems.push(`${README} is missing: bring it back from v3 (git checkout origin/v3 -- ${README}).`);
  else if (next === null) problems.push(`${README}: the index needs one line that starts with "${START}" and, after it, one that starts with "${END}". Write the two lines back around the index; git show origin/v3:${README} has them.`);
  if (problems.length) {
    for (const line of problems) out(line);
    return 1;
  }
  if (next === raw) {
    out(`${README}: the index is current, ${specs.length} specs.`);
    return 0;
  }
  if (!argv.includes("--fix")) {
    out(`${README}: the index is out of date from line ${firstDifference(raw, next)}. Run node scripts/spec-index.mjs --fix.`);
    return 1;
  }
  writeFileSync(path, next);
  out(`${README}: the index is written, ${specs.length} specs.`);
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
