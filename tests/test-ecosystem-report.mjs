// The ecosystem report (docs/specs/operations/ecosystem-report.md R1 to R6), with made-up items.
//   node --test tests/test-ecosystem-report.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { countReport, endedQuarter, publishedReports, quarterSpan } from "../packages/core/src/ecosystem-report.ts";
import { reportSummary } from "../packages/core/src/ecosystem-summary.ts";
import { main, rulesRead, withQuarter } from "../scripts/ecosystem-report.mjs";

const item = (id, kind, level, { findings = [], coverage = "full", reviewed, i = {} } = {}) => ({
  id, kind, i, security: { level, checkedAt: "2026-12-20", findings, reading: { coverage, read: 1 }, ...(reviewed ? { reviewed: { level: reviewed } } : {}) },
});
const RULES = [{ version: 4, items: 4 }];
const ITEMS = [
  item("a", "skill", "ok"),
  item("b", "skill", "warning", { findings: [{ id: "injecao", level: "warning", file: "x.md" }, { id: "injecao", level: "warning", file: "y.md" }, { id: "hooks", level: "info" }] }),
  item("c", "app", "risk", { coverage: "partial", findings: [{ id: "ofuscado", level: "risk" }], reviewed: "warning" }),
  item("d", "mcp", "risk", { coverage: "none", findings: [{ id: "pacote-malicioso", level: "risk", package: "npm:x" }], i: { t: "cmd", cmd: "npx -y x" } }),
];

test("counts items per kind, coverage, level and finding, with the review over the robot (R2)", () => {
  const r = countReport(ITEMS, { quarter: "2026-Q4", rules: RULES });
  assert.equal(r.items, 4);
  assert.equal(r.dataDate, "2026-12-20");
  assert.deepEqual(r.kinds, [{ kind: "skill", items: 2, read: 2 }, { kind: "app", items: 1, read: 1 }, { kind: "mcp", items: 1, read: 0 }]);
  assert.deepEqual(r.coverage, { full: 2, partial: 1, none: 1 });
  assert.deepEqual(r.levels, { ok: 1, warning: 2, risk: 1 });
  assert.equal(r.reviewed, 1);
  assert.equal(r.loweredFromRisk, 1, "the item the robot had put at risk and the review lowered");
  assert.equal(countReport([item("x", "app", "warning", { reviewed: "ok" })], { quarter: "2026-Q4", rules: RULES }).loweredFromRisk, 0);
  assert.deepEqual(r.findings, [{ id: "ofuscado", level: "risk", items: 1 }, { id: "pacote-malicioso", level: "risk", items: 1 }, { id: "injecao", level: "warning", items: 1 }, { id: "hooks", level: "info", items: 1 }], "two files of one item count once");
  assert.deepEqual(r.packages, { items: 1, flagged: 1 });
  assert.equal(r.changes, null);
  assert.deepEqual([r.published, r.closed, r.okUnread, r.loweredOwn], [false, false, 0, 0]);
  assert.deepEqual(r.unread, { size: 0, clone: 0, files: 1, never: 0 });
  assert.throws(() => countReport(ITEMS, { quarter: "2026-T4", rules: RULES }), /not a quarter/);
});

test("the versions of the rules the items were read with, and an item never read counts as not read (R2)", () => {
  const catalog = { items: [{ repo: "a/a" }, { repo: "a/a" }, { repo: "b/b" }, { repo: "c/never" }] };
  assert.deepEqual(rulesRead(catalog, { repos: { "a/a": { regras: 6 }, "b/b": { regras: 4 } } }), [{ version: 4, items: 1 }, { version: 6, items: 2 }]);
  assert.deepEqual(rulesRead(catalog, {}), []);
  const never = countReport([{ id: "n", kind: "agent" }], { quarter: "2026-Q4", rules: RULES });
  assert.deepEqual([never.items, never.coverage, never.kinds[0].read], [1, { full: 0, partial: 0, none: 1 }, 0]);
  assert.equal(never.unread.never, 1);
});

test("the next quarter says how many items moved, and the same quarter keeps only its `published` (R3, R6)", () => {
  const first = withQuarter({ version: 1, reports: [] }, ITEMS, "2026-Q4", { rules: RULES });
  const later = [item("a", "skill", "warning"), item("b", "skill", "ok"), item("c", "app", "warning"), item("new", "cli", "ok")];
  const second = withQuarter(first, later, "2027-Q1", { rules: [{ version: 5, items: 4 }] });
  assert.deepEqual(second.reports.map((r) => r.quarter), ["2027-Q1", "2026-Q4"]);
  assert.deepEqual(second.reports[0].changes, { since: "2026-Q4", items: 3, better: 1, worse: 1, sameRules: false });
  second.reports[0].published = true;
  const again = withQuarter(second, later.slice(0, 1), "2027-Q1", { rules: [{ version: 5, items: 4 }] });
  assert.equal(again.reports.length, 2);
  assert.deepEqual([again.reports[0].items, again.reports[0].published], [1, true]);
  assert.match(again.reports[0].summary, /O catálogo tem 1 projeto,/, "the summary follows the numbers");
  // The same rules on both sides, and only one version on each, is "the same rules".
  const same = (rules) => withQuarter(first, later, "2027-Q1", { rules }).reports[0].changes.sameRules;
  assert.deepEqual([same(RULES), same([...RULES, { version: 5, items: 1 }]), same([])], [true, false, false]);
});

test("only the published ones go to the site, with no item named, and a wrong summary or an open quarter stops the build (R4, R5)", () => {
  const data = withQuarter(withQuarter({ version: 1, reports: [] }, ITEMS, "2026-Q3", { rules: RULES }), ITEMS, "2026-Q4", { rules: RULES });
  assert.deepEqual(publishedReports(data), []);
  // A number typed by hand, or a number of the data changed under the text: refused in a draft too, in each language.
  for (const change of [(r) => (r.summary = r.summary.replace("4 projetos", "5 projetos")), (r) => (r.summaryEn = ""), (r) => (r.levels.ok = 2)]) {
    const wrong = structuredClone(data);
    change(wrong.reports[0]);
    assert.throws(() => publishedReports(wrong), /of 2026-Q4 does not say the numbers/);
  }
  data.reports[1].published = true;
  assert.throws(() => publishedReports(data), /2026-Q3 is published with numbers from before the quarter ended/);
  data.reports[1].closed = true;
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
  for (const argv of [[], ["--quarter"], ["--ended", "2026-Q4"], ["--quarter", "2026-T4"], ["2026-Q4"]]) assert.equal(main(argv, { out: () => {} }), 2);
  assert.equal(readFileSync(file, "utf8"), before);
});

test("the summary says every number of the report, and leaves out what is zero (R5)", () => {
  const own = (id, file) => ({ ...item(id, "skill", "risk", { reviewed: "warning", findings: [{ id: "ofuscado", level: "risk", file }] }), repo: "Howlks/specialist-gerenciador" });
  const size = item("big", "app", "ok", { coverage: "none" });
  size.security.reading.reason = "size";
  const many = countReport(
    [own("x", "scripts/a.mjs"), own("y", "skills/y/run.sh"), size, item("none", "mcp", "ok", { coverage: "none" }), item("n", "cli", "warning", { findings: [{ id: "novo", level: "warning" }, { id: "binario", level: "info" }] })],
    { quarter: "2026-Q4", rules: RULES },
  );
  assert.deepEqual([many.loweredFromRisk, many.loweredOwn, many.okUnread], [2, 1, 2], "an alert inside skills/ is copied by the install");
  assert.equal(
    many.summary,
    [
      "Este é o primeiro relatório. O catálogo tem 5 projetos, e a leitura automática leu o código de 3: 3 por inteiro e 0 em parte. 2 contam como não lidos: 1 por passar do tamanho que a análise baixa e 1 por não ter nenhum arquivo que a análise leia.",
      "A leitura marcou com risco 2 projetos que a revisão da curadoria passou para um nível menor. 1 deles é skill deste mesmo projeto: o alerta vem de outros arquivos do repositório, que a instalação não copia. O motivo de cada revisão está na página do projeto.",
      "Com a revisão, 2 projetos ficaram sem alerta, 3 com pontos de atenção e nenhum no nível de risco. Sem alerta não quer dizer que o código foi lido: 2 deles estão entre os não lidos.",
      "A leitura também achou 1 projeto com programas já compilados (que ela não consegue ler) e 1 projeto novo com poucas estrelas. Isso não quer dizer que sejam perigosos: é o que vale olhar antes de instalar.",
    ].join("\n\n"),
  );
  const quiet = countReport([item("a", "skill", "ok")], { quarter: "2026-Q4", rules: RULES });
  assert.equal(quiet.summaryEn, "This is the first report. The catalog has 1 project, and the automatic reading read the code of 1: 1 in full and 0 in part.\n\nWith the review, 1 project had no alert, 0 had points to check and none stayed at the risk level.");
  // The two languages say the same numbers.
  const numbers = (text) => text.match(/\d+/g).map(Number).sort((a, b) => a - b);
  for (const r of [many, quiet]) assert.deepEqual(numbers(r.summary), numbers(r.summaryEn));
  assert.equal(reportSummary(many, "pt"), many.summary);
});

test("a quarter ends at midnight UTC, and the one that ended last is the one before today's (R1)", () => {
  assert.deepEqual(quarterSpan("2026-Q4"), { from: new Date("2026-10-01T00:00:00Z"), end: new Date("2027-01-01T00:00:00Z") });
  assert.deepEqual(["2026-12-31T23:59:59Z", "2027-01-01T00:00:00Z", "2027-03-31T12:00:00Z", "2027-04-01T00:17:00Z"].map((d) => endedQuarter(new Date(d))), ["2026-Q3", "2026-Q4", "2026-Q4", "2027-Q1"]);
});

test("a quarter that ended is counted from its last commit, whenever it runs, and a published one is left alone (R1, R6, R10)", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ecosystem-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (args, date) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) }, stdio: ["ignore", "pipe", "pipe"] });
  const file = join(root, "data", "ecosystem-reports.json");
  const put = (name, value) => writeFileSync(join(root, "data", name), JSON.stringify(value));
  /** The data of a day: `ids`, one repository each, read with the version of the rules given. */
  const commit = (at, rules) => {
    const day = at.slice(0, 10);
    put("catalog.json", { levels: {}, items: Object.keys(rules).map((id) => ({ id, name: id, repo: `o/${id}`, kind: "skill" })), packs: [] });
    put("stats.json", { updatedAt: day, repos: Object.fromEntries(Object.keys(rules).map((id) => [`o/${id}`, { stars: 900, license: "MIT", push: day }])) });
    put("security.json", { version: 1, repos: Object.fromEntries(Object.entries(rules).map(([id, regras]) => [`o/${id}`, { checkedAt: day, regras, files: 3, commit: "a".repeat(40), reading: { large: 0 }, findings: [] }])) });
    put("security-review.json", {});
    put("config.json", { brand: { name: "Made Up", url: "https://site.example" } });
    git(["add", "-A"]);
    git(["commit", "-q", "-m", `data of ${at}`], at);
  };
  const run = (argv, now) => {
    const lines = [];
    return { code: main(argv, { root, now: new Date(now), out: (l) => lines.push(l) }), lines };
  };
  const report = () => JSON.parse(readFileSync(file, "utf8")).reports[0];
  mkdirSync(join(root, "data"));
  put("ecosystem-reports.json", { version: 1, reports: [] });
  git(["init", "-q", "-b", "main"]);
  commit("2026-12-30T08:00:00Z", { a: 4 });
  commit("2026-12-31T23:59:59Z", { a: 4, b: 6 });
  commit("2027-01-01T00:00:00Z", { a: 6, b: 6, c: 6 });
  // Before the end, the folder counts, and the report says it is open.
  assert.equal(run(["--quarter", "2026-Q4"], "2026-12-31T23:00:00Z").code, 0);
  assert.deepEqual([report().items, report().closed], [3, false]);
  // On time, or weeks later: the last commit of the quarter, with the two versions of the rules.
  const onTime = run(["--ended"], "2027-01-01T00:17:00Z");
  assert.equal(onTime.code, 0, onTime.lines.join());
  assert.match(onTime.lines[0], /more than one version of the rules \(1 items with 4, 1 items with 6\)/);
  assert.deepEqual([report().quarter, report().items, report().closed, report().published, report().dataDate], ["2026-Q4", 2, true, false, "2026-12-31"]);
  assert.deepEqual(report().rules, [{ version: 4, items: 1 }, { version: 6, items: 1 }]);
  const frozen = readFileSync(file, "utf8");
  assert.equal(run(["--ended"], "2027-02-10T00:00:00Z").code, 0);
  assert.equal(readFileSync(file, "utf8"), frozen);
  // Published: the robot leaves it alone, even with other numbers in it.
  put("ecosystem-reports.json", { version: 1, reports: [{ ...report(), published: true, items: 99 }] });
  const published = readFileSync(file, "utf8");
  assert.deepEqual(run(["--ended"], "2027-01-02T00:00:00Z"), { code: 0, lines: ["ecosystem report: 2026-Q4 is published. Nothing written."] });
  // Not started, before the first commit, or with no reading in the quarter: nothing written, with the reason.
  for (const [quarter, now, why] of [["2027-Q2", "2027-03-01T00:00:00Z", /2027-Q2 has not started/], ["2026-Q3", "2027-01-02T00:00:00Z", /no commit from before the end of 2026-Q3/], ["2027-Q2", "2027-08-01T00:00:00Z", /the last reading in the commit [0-9a-f]{9} is of 2027-01-01, before 2027-Q2/]]) {
    const r = run(["--quarter", quarter], now);
    assert.equal(r.code, 1, quarter);
    assert.match(r.lines[0], why);
  }
  assert.equal(readFileSync(file, "utf8"), published);
});
