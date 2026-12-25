#!/usr/bin/env node
// Counts the quarter's ecosystem report from the data the project already keeps (docs/specs/operations/ecosystem-report.md)
// and writes its summary from the numbers. A quarter that ended is counted from the last commit made before its end, so
// a late run gives the same numbers; the current one, from data/ as it is in the folder. No AI and no network.
// The report is a draft until a person changes `published` to true: nothing here publishes.
// The Action "Ecosystem report" runs `--ended` on the first day of each quarter (R10).
//
// Usage:
//   node scripts/ecosystem-report.mjs --quarter 2026-Q4   counts that quarter and keeps its `published`
//   node scripts/ecosystem-report.mjs --ended             counts the quarter that ended last, unless it is published
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { countReport, endedQuarter, publishedReports, QUARTER_RE, quarterSpan } from "../packages/core/src/ecosystem-report.ts";
import { isMain } from "./is-main.mjs";
import { buildPublicCatalog } from "./public-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REPORTS = "data/ecosystem-reports.json";
const USAGE = "Usage: node scripts/ecosystem-report.mjs --quarter 2026-Q4 | --ended";

/** The versions of the rules the items' repositories were read with, oldest first, and how many items each (R2). */
export function rulesRead(catalog, security) {
  const count = new Map();
  for (const { repo } of catalog.items) {
    const version = security.repos?.[repo]?.regras;
    if (Number.isInteger(version)) count.set(version, (count.get(version) ?? 0) + 1);
  }
  return [...count].map(([version, items]) => ({ version, items })).sort((a, b) => a.version - b.version);
}

/** The file's reports with `quarter` counted again: newest first, each compared with the one before it. */
export function withQuarter(data, items, quarter, { rules, closed = false }) {
  const others = data.reports.filter((r) => r.quarter !== quarter);
  const before = others.filter((r) => r.quarter < quarter).sort((a, b) => (a.quarter < b.quarter ? 1 : -1))[0] ?? null;
  const kept = data.reports.find((r) => r.quarter === quarter) ?? null;
  const reports = [...others, countReport(items, { quarter, rules, closed, before, kept })].sort((a, b) => (a.quarter < b.quarter ? 1 : -1));
  return { ...data, reports };
}

const gitIn = (root) => (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

/** Exit code: 0 the report is written, or published and left alone; 1 nothing was written, with the reason; 2 usage. */
export function main(argv, { root = ROOT, now = new Date(), out = console.log, git = gitIn(root) } = {}) {
  const ended = argv.length === 1 && argv[0] === "--ended";
  const quarter = ended ? endedQuarter(now) : argv.length === 2 && argv[0] === "--quarter" ? argv[1] : "";
  if (!QUARTER_RE.test(quarter)) {
    out(USAGE);
    return 2;
  }
  try {
    const file = join(root, REPORTS);
    const stored = JSON.parse(readFileSync(file, "utf8"));
    if (ended && stored.reports.some((r) => r.quarter === quarter && r.published === true)) {
      out(`ecosystem report: ${quarter} is published. Nothing written.`);
      return 0;
    }
    const { from, end } = quarterSpan(quarter);
    if (now < from) throw new Error(`${quarter} has not started`);
    const closed = now >= end;
    let read = (name) => readFileSync(join(root, "data", name), "utf8");
    let where = "the folder";
    if (closed) {
      // The branch's own line only, as the newsletter does: a commit of a branch merged later is older than its merge.
      const commit = git(["rev-list", "-1", "--first-parent", `--before=${new Date(end.getTime() - 1000).toISOString().slice(0, 19)}Z`, "HEAD"]).trim();
      if (!commit) throw new Error(`no commit from before the end of ${quarter}`);
      read = (name) => git(["show", `${commit}:./data/${name}`]);
      where = `the commit ${commit.slice(0, 9)}`;
    }
    const [catalog, security, stats, config, review] = ["catalog.json", "security.json", "stats.json", "config.json", "security-review.json"].map((name) => JSON.parse(read(name)));
    const rules = rulesRead(catalog, security);
    const { items } = buildPublicCatalog({ catalog, security, stats, config, review });
    const data = withQuarter(stored, items, quarter, { rules, closed });
    const r = data.reports.find((x) => x.quarter === quarter);
    if (r.dataDate < from.toISOString().slice(0, 10)) throw new Error(`the last reading in ${where} is of ${r.dataDate || "no day"}, before ${quarter}`);
    // Every report of the file is checked before it is written: a summary has to say its numbers (R5).
    publishedReports(data);
    writeFileSync(file, JSON.stringify(data, null, 1) + "\n");
    if (rules.length > 1) out(`warning: the readings are of more than one version of the rules (${rules.map((v) => `${v.items} items with ${v.version}`).join(", ")}). The page says so.`);
    out(`ecosystem report: ${quarter} counted from ${where} (${r.items} items, last reading of ${r.dataDate}), ${closed ? "" : "before the quarter ended, "}${r.published ? "published" : "a draft: a person publishes it"}.`);
    return 0;
  } catch (e) {
    out(`ecosystem report: ${e.message.split("\n")[0]}. Nothing written.`);
    return 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
