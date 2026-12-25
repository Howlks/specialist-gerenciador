#!/usr/bin/env node
// Counts the quarter's ecosystem report from the data the project already keeps (docs/specs/operations/ecosystem-report.md).
// Usage: node scripts/ecosystem-report.mjs --quarter 2026-Q4
// Writes data/ecosystem-reports.json, with the report as a draft: a person writes `summary` and `summaryEn` and changes
// `published` to true. Running the same quarter again counts again and keeps those three fields. No network.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { countReport, publishedReports, QUARTER_RE } from "../packages/core/src/ecosystem-report.ts";
import { buildPublicCatalog } from "./public-catalog.mjs";
import { RULES_VERSION } from "./security-rules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data", "ecosystem-reports.json");
const read = (p) => JSON.parse(readFileSync(p, "utf8"));

/** The oldest rules version among the readings of the catalog's repositories: the numbers are only as new as it. */
export const readWithRules = (catalog, security) => Math.min(...catalog.items.map((m) => security.repos?.[m.repo]?.regras).filter(Number.isInteger), RULES_VERSION);

/** The file's reports with `quarter` counted again: newest first, each compared with the one before it. */
export function withQuarter(data, items, quarter, rulesVersion = RULES_VERSION) {
  const others = data.reports.filter((r) => r.quarter !== quarter);
  const before = others.filter((r) => r.quarter < quarter).sort((a, b) => (a.quarter < b.quarter ? 1 : -1))[0] ?? null;
  const kept = data.reports.find((r) => r.quarter === quarter) ?? null;
  const reports = [...others, countReport(items, { quarter, rulesVersion, before, kept })].sort((a, b) => (a.quarter < b.quarter ? 1 : -1));
  return { ...data, reports };
}

export function main(argv, { out = console.log } = {}) {
  const quarter = argv[0] === "--quarter" && argv.length === 2 ? argv[1] : "";
  if (!QUARTER_RE.test(quarter)) {
    out("Usage: node scripts/ecosystem-report.mjs --quarter 2026-Q4");
    return 2;
  }
  const catalog = read(join(ROOT, "data", "catalog.json"));
  const security = read(join(ROOT, "data", "security.json"));
  const rules = readWithRules(catalog, security);
  if (rules < RULES_VERSION) out(`warning: some repositories were last read with the rules ${rules}, and the current ones are ${RULES_VERSION}. Run node scripts/security.mjs first.`);
  const { items } = buildPublicCatalog({ catalog, security, stats: read(join(ROOT, "data", "stats.json")), config: read(join(ROOT, "data", "config.json")) });
  const data = withQuarter(read(FILE), items, quarter, rules);
  publishedReports(data);
  writeFileSync(FILE, JSON.stringify(data, null, 1) + "\n");
  const r = data.reports.find((x) => x.quarter === quarter);
  out(`ecosystem report: ${quarter} counted (${r.items} items, data of ${r.dataDate}), ${r.published ? "published" : "a draft: write summary and summaryEn, then set published to true"}.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2));
