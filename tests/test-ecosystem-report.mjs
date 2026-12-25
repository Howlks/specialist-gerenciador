// The ecosystem report (docs/specs/operations/ecosystem-report.md R1 to R6), with made-up items.
//   node --test tests/test-ecosystem-report.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { countReport, publishedReports } from "../packages/core/src/ecosystem-report.ts";
import { main, readWithRules, withQuarter } from "../scripts/ecosystem-report.mjs";
import { RULES_VERSION } from "../scripts/security-rules.mjs";

const item = (id, kind, level, { findings = [], coverage = "full", reviewed, i = {} } = {}) => ({
  id, kind, i, security: { level, checkedAt: "2026-12-20", findings, reading: { coverage, read: 1 }, ...(reviewed ? { reviewed: { level: reviewed } } : {}) },
});
const ITEMS = [
  item("a", "skill", "ok"),
  item("b", "skill", "warning", { findings: [{ id: "injecao", level: "warning", file: "x.md" }, { id: "injecao", level: "warning", file: "y.md" }, { id: "hooks", level: "info" }] }),
  item("c", "app", "risk", { coverage: "partial", findings: [{ id: "ofuscado", level: "risk" }], reviewed: "warning" }),
  item("d", "mcp", "risk", { coverage: "none", findings: [{ id: "pacote-malicioso", level: "risk", package: "npm:x" }], i: { t: "cmd", cmd: "npx -y x" } }),
];

test("counts items per kind, coverage, level and finding, with the review over the robot (R2)", () => {
  const r = countReport(ITEMS, { quarter: "2026-Q4", rulesVersion: 4 });
  assert.equal(r.items, 4);
  assert.equal(r.dataDate, "2026-12-20");
  assert.deepEqual(r.kinds, [{ kind: "skill", items: 2, read: 2 }, { kind: "app", items: 1, read: 1 }, { kind: "mcp", items: 1, read: 0 }]);
  assert.deepEqual(r.coverage, { full: 2, partial: 1, none: 1 });
  assert.deepEqual(r.levels, { ok: 1, warning: 2, risk: 1 });
  assert.equal(r.reviewed, 1);
  assert.equal(r.loweredFromRisk, 1, "the item the robot had put at risk and the review lowered");
  assert.equal(countReport([item("x", "app", "warning", { reviewed: "ok" })], { quarter: "2026-Q4", rulesVersion: 4 }).loweredFromRisk, 0);
  assert.deepEqual(r.findings, [{ id: "ofuscado", level: "risk", items: 1 }, { id: "pacote-malicioso", level: "risk", items: 1 }, { id: "injecao", level: "warning", items: 1 }, { id: "hooks", level: "info", items: 1 }], "two files of one item count once");
  assert.deepEqual(r.packages, { items: 1, flagged: 1 });
  assert.equal(r.changes, null);
  assert.deepEqual([r.published, r.summary, r.summaryEn], [false, "", ""]);
  assert.throws(() => countReport(ITEMS, { quarter: "2026-T4", rulesVersion: 4 }), /not a quarter/);
});

test("the rules version is the one the repositories were read with, and an item never read counts as not read (R2)", () => {
  const catalog = { items: [{ repo: "a/a" }, { repo: "b/b" }, { repo: "c/never" }] };
  assert.equal(readWithRules(catalog, { repos: { "a/a": { regras: RULES_VERSION }, "b/b": { regras: 4 } } }), 4);
  assert.equal(readWithRules(catalog, { repos: { "a/a": { regras: RULES_VERSION } } }), RULES_VERSION);
  const never = countReport([{ id: "n", kind: "agent" }], { quarter: "2026-Q4", rulesVersion: 5 });
  assert.deepEqual([never.items, never.coverage, never.kinds[0].read], [1, { full: 0, partial: 0, none: 1 }, 0]);
});

test("the next quarter says how many items moved, and the same quarter keeps what a person wrote (R3, R6)", () => {
  const first = withQuarter({ version: 1, reports: [] }, ITEMS, "2026-Q4", 4);
  const later = [item("a", "skill", "warning"), item("b", "skill", "ok"), item("c", "app", "warning"), item("new", "cli", "ok")];
  const second = withQuarter(first, later, "2027-Q1", 5);
  assert.deepEqual(second.reports.map((r) => r.quarter), ["2027-Q1", "2026-Q4"]);
  assert.deepEqual(second.reports[0].changes, { since: "2026-Q4", items: 3, better: 1, worse: 1, sameRules: false });
  Object.assign(second.reports[0], { published: true, summary: "Texto.", summaryEn: "Text." });
  const again = withQuarter(second, later.slice(0, 1), "2027-Q1", 5);
  assert.equal(again.reports.length, 2);
  assert.deepEqual([again.reports[0].items, again.reports[0].published, again.reports[0].summary, again.reports[0].summaryEn], [1, true, "Texto.", "Text."]);
});

test("only the published ones go to the site, with no item named, and a published one needs both summaries (R4, R5)", () => {
  const data = withQuarter(withQuarter({ version: 1, reports: [] }, ITEMS, "2026-Q3", 4), ITEMS, "2026-Q4", 4);
  assert.deepEqual(publishedReports(data), []);
  data.reports[1].published = true;
  assert.throws(() => publishedReports(data), /2026-Q3 is published without/);
  Object.assign(data.reports[1], { summary: "Texto.", summaryEn: "Text." });
  const shown = publishedReports(data);
  assert.deepEqual(shown.map((r) => r.quarter), ["2026-Q3"]);
  assert.ok(!("seals" in shown[0]));
  assert.throws(() => publishedReports({ reports: [data.reports[0], data.reports[0]] }), /repeated quarter/);
  assert.throws(() => publishedReports({}), /needs a "reports" list/);
});

test("the file of the repository is valid, and a wrong argument writes nothing", () => {
  const file = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "ecosystem-reports.json");
  const before = readFileSync(file, "utf8");
  publishedReports(JSON.parse(before));
  for (const argv of [[], ["--quarter"], ["--quarter", "2026-T4"], ["2026-Q4"]]) assert.equal(main(argv, { out: () => {} }), 2);
  assert.equal(readFileSync(file, "utf8"), before);
});
