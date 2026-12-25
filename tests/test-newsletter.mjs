// The newsletter draft of the week: docs/specs/operations/weekly-newsletter.md R1 to R7 and R14.
// Every catalog is made up. The last tests build a repository in a temp folder and read it with `git show`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newsletterIssues, newsletterWithCommit as withCommit, readNewsletter } from "../packages/core/src/newsletter.ts";
import { SECURITY_LEVELS } from "../packages/core/src/filters.ts";
import { sealWords, security } from "../apps/web/src/lib/i18n/texts/security.ts";
import { sealOf } from "../scripts/changes.mjs";
import { compare, draft, main, marked, sections } from "../scripts/newsletter.mjs";

const SITE = "https://site.example";
const item = (id, { name = id, repo = `o/${id}`, level = "ok", reviewed, findings = [], archived = false, read = true } = {}) => ({
  id,
  name,
  repo,
  gh: { archived },
  security: { level, findings, reading: { coverage: read ? "full" : "none" }, ...(reviewed ? { reviewed: { level: reviewed } } : {}) },
});
const pack = (id, name) => ({ id, name });
/** One side of the comparison: a public catalog and the stars of its repositories. */
const side = (items, packs = [], stars = {}, updatedAt = "2026-12-09") => ({
  catalog: { items, packs },
  stats: { updatedAt, repos: Object.fromEntries(Object.entries(stars).map(([repo, count]) => [repo, { stars: count }])) },
});
const text = (...lines) => `${lines.join("\n")}\n`;

const BEFORE = side(
  [item("alpha"), item("beta", { findings: [{ id: "sem-licenca", level: "warning" }] }), item("delta")],
  [pack("um", "Pack Um"), pack("dois", "Pack Dois")],
  { "o/alpha": 100, "o/beta": 50, "o/delta": 10 },
  "2026-11-09",
);
const NOW = side(
  [
    item("alpha", { level: "warning", findings: [{ id: "parado", level: "warning", trecho: "SECRET", linha: 3 }, { id: "binario", level: "info", file: "a.so" }] }),
    item("beta", { level: "risk", archived: true, findings: [{ id: "sem-licenca", level: "warning" }, { id: "arquivado", level: "risk" }] }),
    item("gamma", { name: "Gamma [beta]", level: "warning" }),
  ],
  [pack("um", "Pack Um"), pack("tres", "Pack Três")],
  { "o/alpha": 1300, "o/beta": 50, "o/gamma": 999 },
);
const WEEK = text(
  "## Segurança",
  "",
  "Selos que mudaram:",
  "",
  '- [alpha](https://site.example/items/alpha): de "Analisado" para "Revise antes"',
  '- [beta](https://site.example/items/beta): de "Analisado" para "Risco"',
  "",
  "Pontos novos de atenção ou risco:",
  "",
  "- [alpha](https://site.example/items/alpha): `parado` (atenção)",
  "- [beta](https://site.example/items/beta): `arquivado` (risco)",
  "",
  "## O que mudou",
  "",
  '- Entrou: [Gamma \\[beta\\]](https://site.example/items/gamma), selo "Revise antes"',
  "- Saiu: delta",
  "- Pack novo: [Pack Três](https://site.example/packs/tres)",
  "- Pack que saiu: Pack Dois",
  "- Arquivado: [beta](https://site.example/items/beta)",
  "",
  "## Em alta",
  "",
  // The two days the counts are from: a month here, because the stats of the older side were not from that week.
  "Estrelas ganhas de 09/11/2026 a 09/12/2026:",
  "",
  "1. [o/alpha](https://github.com/o/alpha): +1.200 estrelas, 1.300 no total",
);
const QUIET = text(
  "## Segurança",
  "",
  "Nenhum selo mudou e nenhum ponto novo de atenção ou risco apareceu nesta semana.",
  "",
  "## O que mudou",
  "",
  "Nenhum item ou pack entrou ou saiu e nenhum projeto foi arquivado nesta semana.",
  "",
  "## Em alta",
  "",
  "Nenhum projeto do catálogo ganhou estrelas nesta semana.",
);

test("the three sections of a week: seals, new findings, in and out, archived, rising (R2 to R5)", () => {
  const out = sections(compare(BEFORE, NOW), SITE);
  assert.equal(out, WEEK);
  // What the scan quoted from the code never goes out, and a finding of level info is not news.
  assert.ok(!/SECRET|trecho|linha|binario/.test(out));
});

test("a week with no change says so in each section (R3 to R5)", () => {
  assert.equal(sections(compare(BEFORE, BEFORE), SITE), QUIET);
  assert.equal(sections(compare(side([]), side([])), SITE), QUIET);
});

test("the seal is the effective one, and a finding is news once per item, by its id (R3, R4)", () => {
  const before = side([
    item("a", { level: "warning", reviewed: "ok" }),
    item("b", { level: "warning", findings: [{ id: "rede", level: "warning", file: "x.js" }, { id: "baixa", level: "info" }, { id: "oculto", level: "warning" }, { id: "pacote", level: "risk", package: "npm:one" }] }),
  ]);
  const now = side([
    // The curation review went away: the seal the visitor sees changed, with no new finding.
    item("a", { level: "warning" }),
    item("b", {
      level: "risk",
      findings: [
        // The same finding in one more file is not a new one.
        { id: "rede", level: "warning", file: "x.js" },
        { id: "rede", level: "warning", file: "y.js" },
        // A second kind of finding is news, once.
        { id: "shell", level: "risk", file: "a.sh" },
        { id: "shell", level: "risk", file: "b.sh" },
        // It was only information before; it was `warning` and is `risk` now: both are news.
        { id: "baixa", level: "warning" },
        { id: "oculto", level: "risk" },
        // The same finding in another package is not.
        { id: "pacote", level: "risk", package: "npm:one" },
        { id: "pacote", level: "risk", package: "npm:two" },
      ],
    }),
  ]);
  const diff = compare(before, now);
  assert.deepEqual(diff.seals, [{ id: "a", name: "a", from: "ok", to: "warning" }, { id: "b", name: "b", from: "warning", to: "risk" }]);
  assert.deepEqual(diff.findings, [
    { id: "b", name: "b", finding: "baixa", level: "warning" },
    { id: "b", name: "b", finding: "oculto", level: "risk" },
    { id: "b", name: "b", finding: "shell", level: "risk" },
  ]);
  // An item that entered has no "before": its findings are not listed; its seal is, and it is the effective one.
  const entered = compare(side([]), side([item("n", { level: "risk", reviewed: "warning", findings: [{ id: "shell", level: "risk" }] })]));
  assert.deepEqual(entered.findings, []);
  assert.deepEqual(entered.itemsIn, [{ id: "n", name: "n", seal: "warning" }]);
});

test("the seal is the one the site shows, with the code not read, for each level (R3, R4)", () => {
  const words = { ok: "Analisado", warning: "Revise antes", risk: "Risco" };
  for (const [level, word] of Object.entries(words)) {
    const line = (read) => sections(compare(side([]), side([item("n", { level, read })])), SITE).split("\n").find((l) => l.startsWith("- Entrou"));
    assert.equal(line(true), `- Entrou: [n](https://site.example/items/n), selo "${word}"`);
    assert.equal(line(false), `- Entrou: [n](https://site.example/items/n), selo ${level === "ok" ? "" : `"${word}" e `}"Código não lido"`);
  }
  // Curation's good level does not hide that nobody read the code, and an item that was read and no longer is changed seal.
  const diff = compare(side([item("a"), item("b", { level: "warning" })]), side([item("a", { level: "risk", reviewed: "ok", read: false }), item("b", { level: "warning", read: false })]));
  assert.ok(sections(diff, SITE).includes(text(
    '- [a](https://site.example/items/a): de "Analisado" para "Código não lido"',
    '- [b](https://site.example/items/b): de "Revise antes" para "Revise antes" e "Código não lido"',
  )));
});

test("the robot, the feed and the cards have the same words for every mark a seal can show (R3)", () => {
  // The words come from the texts of the site: a mark the core adds without a text here fails.
  for (const level of SECURITY_LEVELS) for (const read of [true, false]) {
    const marks = sealOf(item("n", { level, read }));
    for (const lang of [0, 1]) assert.equal(sealWords(marks, lang).length, marks.split("+").length, marks);
  }
  assert.deepEqual(sealWords("not-analyzed", 0), [security["security.label.not-analyzed"][0]]);
  assert.deepEqual(sealWords("risk+not-analyzed", 1), ["Risk", "Code not read"]);
  for (const none of ["", null, undefined, "pinned", "toString"]) assert.deepEqual(sealWords(none, 0), []);
});

test("a name from the data stays one line of plain text (R3, R4)", () => {
  // A line break in a name would start a heading, and the next run reads the sections by their headings (R7).
  const odd = "Tool\n## Notas  *x* <b>`c`</b> ![i](https://x.example/i.png)";
  const out = sections(compare(side([item("gone", { name: odd })], [pack("p", odd)]), side([item("in", { name: odd, findings: [] })])), SITE);
  const shown = "Tool ## Notas \\*x\\* \\<b\\>\\`c\\`\\</b\\> !\\[i\\](https://x.example/i.png)";
  assert.deepEqual(out.split("\n").filter((line) => line.startsWith("- ")), [`- Entrou: [${shown}](https://site.example/items/in), selo "Analisado"`, `- Saiu: ${shown}`, `- Pack que saiu: ${shown}`]);
  assert.deepEqual(out.split("\n").filter((line) => line.startsWith("## ")), ["## Segurança", "## O que mudou", "## Em alta"]);
  // An id goes into the address encoded, and a finding id cannot close its code span.
  const diff = compare(side([item("a b)", { findings: [] })]), side([item("a b)", { level: "risk", findings: [{ id: "x`y z", level: "risk" }] })]));
  assert.ok(sections(diff, SITE).includes("- [a b)](https://site.example/items/a%20b%29): `xyz` (risco)\n"));
});

test("the 8 biggest gains, one line per repository, only with stars on both sides (R5)", () => {
  const gains = { a: 5, b: 300, c: 1, d: 300, e: 0, f: -4, g: 20, h: 30, i: 40, j: 50, k: 2 };
  const ids = Object.keys(gains);
  const before = side(
    ids.map((id) => item(id)),
    [],
    Object.fromEntries(ids.map((id) => [`o/${id}`, 1000])),
  );
  const now = side(
    // Two items of one repository, and an item whose repository had no stars before.
    [...ids.map((id) => item(id)), item("b2", { repo: "o/b" }), item("new", { repo: "o/new" })],
    [],
    { ...Object.fromEntries(ids.map((id) => [`o/${id}`, 1000 + gains[id]])), "o/new": 77777 },
  );
  const { rising } = compare(before, now);
  // Nine repositories gained: the eight biggest stay. The same gain goes in the order of the name.
  assert.deepEqual(rising.map((r) => [r.repo, r.gain]), [["o/b", 300], ["o/d", 300], ["o/j", 50], ["o/i", 40], ["o/h", 30], ["o/g", 20], ["o/a", 5], ["o/k", 2]]);
  const lines = sections(compare(before, now), SITE).split("\n");
  assert.equal(lines[lines.indexOf("## Em alta") + 2], "Estrelas ganhas de 09/12/2026 a 09/12/2026:");
  assert.equal(lines[lines.indexOf("## Em alta") + 4], "1. [o/b](https://github.com/o/b): +300 estrelas, 1.300 no total");
  assert.equal(lines.at(-2), "8. [o/k](https://github.com/o/k): +2 estrelas, 1.002 no total");
  // One star is "estrela"; a loss and a count that is not a whole number give no line; with a day missing, no days.
  const few = compare(side([item("a"), item("b"), item("c")], [], { "o/a": 9, "o/b": 50, "o/c": "many" }, null), side([item("a"), item("b"), item("c")], [], { "o/a": 10, "o/b": 46, "o/c": 5000 }));
  assert.deepEqual(few.rising, [{ repo: "o/a", gain: 1, total: 10 }]);
  assert.ok(sections(few, SITE).endsWith("## Em alta\n\n1. [o/a](https://github.com/o/a): +1 estrela, 10 no total\n"));
});

const HEADER = text("---", "week: 2026-W50", "title:", "titleEn:", "published: false", "---", "");

test("a first run writes the header and the three sections (R2)", () => {
  assert.equal(draft(null, "2026-W50", WEEK), HEADER + WEEK);
  // A file that is there with nothing in it is a first run too.
  assert.equal(draft("", "2026-W50", WEEK), HEADER + WEEK);
  assert.equal(draft(" \r\n\n", "2026-W50", WEEK), HEADER + WEEK);
});

test("only what the script wrote is written again: any change of a person keeps the file (R7)", () => {
  const written = marked(HEADER + QUIET);
  assert.equal(written, HEADER.replace("published: false\n", `published: false\nrobot: ${readNewsletter(written).robot}\n`) + QUIET);
  assert.match(readNewsletter(written).robot, /^[0-9a-f]{16}$/);
  assert.equal(marked(written), written);
  // Untouched, also when git gave it the line ends of Windows or it was saved with a byte order mark: a new draft.
  for (const same of [written, written.replaceAll("\n", "\r\n"), "\uFEFF" + written]) assert.equal(draft(same, "2026-W50", WEEK), HEADER + WEEK);
  // A title, a text of their own, a word or a line of a generated section, or no mark: a person's, still a draft.
  for (const mine of [
    written.replace("title:", "title: Selos novos"),
    written + "\n## Notas da curadoria\n\nTexto meu.\n",
    written.replace("---\n\n", "---\n\nOlá. Esta semana teve novidade.\n\n"),
    written.replace("Nenhum selo mudou", "Nenhum selo caiu"),
    written.replace(/## Em alta[^]*/, ""),
    written.replace(/robot: .*\n/, ""),
    HEADER + QUIET,
  ]) assert.equal(draft(mine, "2026-W50", WEEK), null, mine);
});

test("a published file and a header that cannot be read are not touched (R7)", () => {
  // Published, in the ways a person writes it: left alone.
  for (const flag of ["published: true", "published:true", "Published: True", 'published: "true"', "published: yes", "published : true", "published: true # sent on Friday"]) {
    assert.equal(draft(HEADER.replace("published: false", flag) + QUIET, "2026-W50", WEEK), null, flag);
  }
  assert.equal(draft("\uFEFF\n--- \n" + HEADER.slice(4).replace("published: false", "published: true") + QUIET, "2026-W50", WEEK), null);
  // No header, no `published`, or a value that is neither: the script cannot tell, and does not touch the file.
  // The same goes for a header with a line that is not one of the four keys, or with a key twice (R11).
  const odd = [HEADER.replace("published: false", "author: me\npublished: false"), HEADER.replace("published: false", "published: true\npublished: false")];
  for (const broken of ["Só um texto, sem cabeçalho.\n" + QUIET, HEADER.replace("published: false\n", "") + QUIET, HEADER.replace("published: false", "published: talvez") + QUIET, HEADER.replace("---\n\n", "") + QUIET, ...odd.map((header) => header + QUIET)]) {    assert.throws(() => draft(broken, "2026-W50", WEEK), /^Error: has no header with `published: false`$/, broken.slice(0, 60));
  }
});

test("the draft script and the data build read `published` the same way, and the data build takes a new draft (R7, R11)", () => {
  const flags = ["published: true", "published:true", "Published: True", 'published: "true"', "published: yes", "published : true", "published: true # sent on Friday", "published: false", "published: talvez", "published: no", "published:"];
  for (const flag of flags) {
    const file = marked(HEADER.replace("published: false", flag) + QUIET);
    const read = readNewsletter(file).published;
    // Neither true nor false: the script does not touch the file, and the data build stops on it.
    if (read === null) assert.throws(() => draft(file, "2026-W50", WEEK), /has no header/, flag);
    else assert.equal(draft(file, "2026-W50", WEEK) === null, read, flag);
  }
  assert.equal(readNewsletter("Só um texto, sem cabeçalho.\n" + QUIET).published, null);
  // What a first run writes is a draft the data build takes: no problem, and nothing published.
  const first = draft(null, "2026-W50", WEEK);
  assert.deepEqual(newsletterIssues([{ name: "2026-W50.md", text: first }]), { issues: [], problems: [] });
  // The same file with a title and the flag turned is an issue, with the three sections as blocks.
  const { issues, problems } = newsletterIssues([{ name: "2026-W50.md", text: first.replace("title:", "title: Selos da semana").replace("published: false", "published: true") }]);
  assert.deepEqual(problems, []);
  assert.equal(issues[0].title, "Selos da semana");
  assert.deepEqual(issues[0].blocks.filter((b) => b.type === "heading").map((b) => b.content[0].text), ["Segurança", "O que mudou", "Em alta"]);
});

// --- A repository made for the test, with made-up data that the real catalog builder reads. ---

const CONFIG = { brand: { name: "Made Up", url: "https://site.example/" } };
/** The security record of a repository whose code was read, with nothing found unless said. */
const readRecord = (more = {}) => ({ checkedAt: "2026-11-30", regras: 4, files: 2, filesSha256: "f".repeat(64), reading: { large: 0, overLimit: 0, binaries: 0, otherSource: 0 }, findings: [], ...more });
const allRead = (ids) => ({ version: 1, repos: Object.fromEntries(ids.map((id) => [`o/${id}`, readRecord()])) });
/** The five data files of one side. An item with 500 stars or more, an open license, a recent push and its code read is "Analisado". */
const dataOf = ({ ids, day, stars, security = allRead(ids), review = {}, config = CONFIG }) => ({
  "catalog.json": { levels: { easy: "Fácil" }, items: ids.map((id) => ({ id, name: id.toUpperCase(), repo: `o/${id}`, kind: "skill" })), packs: [] },
  "stats.json": { updatedAt: day, repos: Object.fromEntries(Object.entries(stars).map(([id, count]) => [`o/${id}`, { stars: count, license: "MIT", push: day }])) },
  "config.json": config,
  "security.json": security,
  "security-review.json": review,
});
const OLD = dataOf({ ids: ["a", "b", "c"], day: "2026-11-30", stars: { a: 1500, b: 2000, c: 3000 } });
const TODAY = dataOf({
  ids: ["a", "b", "d"],
  day: "2026-12-09",
  stars: { a: 2500, b: 2000, d: 10 },
  // The scan found obfuscated code in "a", and the curation marked "b" as a risk: one change from each security file.
  security: { version: 1, repos: { ...allRead(["b", "d"]).repos, "o/a": readRecord({ findings: [{ id: "ofuscado", level: "risk", file: "x.js", trecho: "SECRET", linha: 2 }] }) } },
  review: { b: { level: "risk", note: "nota", noteEn: "note" } },
});
/** A file the script wrote, without the mark in its header. */
const saved = (path) => {
  const text = readFileSync(path, "utf8");
  assert.equal(marked(text), text, "the mark is the one of the text");
  return text.replace(/^robot: .*\n/m, "");
};
const NOW_AT = "2026-12-11T12:00:00Z";
const DRAFT = "data/newsletter/2026-W50.md";

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), "newsletter-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (args, date) =>
    execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });
  git(["init", "-q", "-b", "main"]);
  /** Writes the files in `data/` (null removes one) without a commit: what "today" is. */
  const write = (files) => {
    mkdirSync(join(root, "data"), { recursive: true });
    for (const [name, value] of Object.entries(files)) {
      if (value === null) rmSync(join(root, "data", name), { force: true });
      else writeFileSync(join(root, "data", name), typeof value === "string" ? value : JSON.stringify(value));
    }
  };
  const commit = (date, files) => {
    write(files);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", `data of ${date}`], date);
  };
  return { root, git, write, commit };
}

function run(root, now = NOW_AT) {
  const lines = [];
  const code = main({ root, now: new Date(now), out: (line) => lines.push(line) });
  return { code, lines };
}

test("the draft of a week, against the last commit of at least 7 days ago in the branch's own line (R1 to R6)", (t) => {
  const { root, git, write, commit } = repository(t);
  // Three weeks ago: other stars. It is not the last commit of at least 7 days ago.
  commit("2026-11-20T10:00:00Z", dataOf({ ids: ["a", "b", "c"], day: "2026-11-17", stars: { a: 1000, b: 2000, c: 3000 } }));
  // A branch whose commit is 7 days and 1 hour old, merged 4 days ago: its tree still has the data of three weeks ago.
  git(["checkout", "-q", "-b", "side"]);
  commit("2026-12-04T11:00:00Z", { "side.json": { side: true } });
  git(["checkout", "-q", "main"]);
  // 8 days ago, in the branch's own line: this is the "before".
  commit("2026-12-03T10:00:00Z", OLD);
  git(["merge", "-q", "--no-ff", "-m", "merge the side branch", "side"], "2026-12-07T10:00:00Z");
  // 3 days ago: too new.
  commit("2026-12-08T10:00:00Z", { "note.json": { later: true } });
  // Today is what is in the folder, committed or not: "c" left, "d" entered, "a" gained 1,000 stars.
  write(TODAY);
  const { code, lines } = run(root);
  assert.equal(code, 0, lines.join("\n"));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^newsletter: 2026-W50 written to data\/newsletter\/2026-W50\.md \(security 3, changes 2, rising 1\), against the commit [0-9a-f]{9} of 2026-12-03\.$/);
  assert.equal(
    saved(join(root, DRAFT)),
    HEADER +
      text(
        "## Segurança",
        "",
        "Selos que mudaram:",
        "",
        '- [A](https://site.example/items/a): de "Analisado" para "Risco"',
        '- [B](https://site.example/items/b): de "Analisado" para "Risco"',
        "",
        "Pontos novos de atenção ou risco:",
        "",
        "- [A](https://site.example/items/a): `ofuscado` (risco)",
        "",
        "## O que mudou",
        "",
        '- Entrou: [D](https://site.example/items/d), selo "Revise antes"',
        "- Saiu: C",
        "",
        "## Em alta",
        "",
        "Estrelas ganhas de 30/11/2026 a 09/12/2026:",
        "",
        "1. [o/a](https://github.com/o/a): +1.000 estrelas, 2.500 no total",
      ),
  );
  // A second run in the week leaves a file a person worked on as it is, published or not, and says so.
  const file = join(root, DRAFT);
  const mine = readFileSync(file, "utf8").replace("title:", "title: Minha semana") + "\n## Notas\n\nTexto meu.\n";
  for (const [text, why] of [[mine, "has the work of a person"], [mine.replace("published: false", "published: true"), "is published"]]) {
    writeFileSync(file, text);
    assert.deepEqual(run(root, "2026-12-12T09:00:00Z"), { code: 0, lines: [`newsletter: ${DRAFT} ${why}. Nothing written.`] });
    assert.equal(readFileSync(file, "utf8"), text);
  }
  // A header the script cannot read: not touched.
  writeFileSync(file, "Sem cabeçalho.\n");
  assert.deepEqual(run(root, "2026-12-13T09:00:00Z"), { code: 1, lines: [`newsletter: ${DRAFT} has no header with \`published: false\`. Nothing written.`] });
  assert.equal(readFileSync(file, "utf8"), "Sem cabeçalho.\n");
  // The file is named after the week of the run, in UTC: half past midnight on Monday is week 51.
  assert.equal(run(root, "2026-12-14T00:30:00Z").code, 0);
  assert.ok(existsSync(join(root, "data/newsletter/2026-W51.md")));
});

test("exactly 7 days is old enough; one second less is not (R1, R6)", (t) => {
  const { root, commit, write } = repository(t);
  commit("2026-12-04T12:00:00Z", OLD);
  write(TODAY);
  assert.equal(run(root, "2026-12-11T12:00:00Z").code, 0);
  assert.deepEqual(run(root, "2026-12-11T11:59:59Z"), { code: 1, lines: ["newsletter: no commit made at least 7 days ago. Nothing written."] });
});

test("a data file renamed since the older commit is read under its name of then (english-names R17)", (t) => {
  const { root, git, write, commit } = repository(t);
  commit("2026-12-03T10:00:00Z", Object.fromEntries(Object.entries(OLD).map(([name, value]) => [`old-${name}`, value])));
  for (const name of Object.keys(OLD)) git(["mv", `data/old-${name}`, `data/${name}`]);
  git(["commit", "-q", "-m", "rename the data files"], "2026-12-06T10:00:00Z");
  // After the rename the files change so much that a diff from the older commit no longer pairs them; a rename back
  // and forth, the security file twice, is followed too.
  commit("2026-12-07T10:00:00Z", TODAY);
  git(["mv", "data/security.json", "data/scan.json"]);
  git(["commit", "-q", "-m", "rename again"], "2026-12-08T10:00:00Z");
  git(["mv", "data/scan.json", "data/security.json"]);
  git(["commit", "-q", "-m", "and back"], "2026-12-09T10:00:00Z");
  write(TODAY);
  const { code, lines } = run(root);
  assert.equal(code, 0, lines.join("\n"));
  assert.match(lines[0], /\(security 3, changes 2, rising 1\), against the commit [0-9a-f]{9} of 2026-12-03\.$/);
});

test("a catalog from before the English envelope is skipped for the first commit that has it (R6, english-names R18)", (t) => {
  const { root, commit, write } = repository(t);
  const { items, packs } = OLD["catalog.json"];
  commit("2026-12-01T10:00:00Z", { ...OLD, "catalog.json": { itens: items, pacotes: packs } });
  commit("2026-12-05T10:00:00Z", OLD);
  commit("2026-12-06T10:00:00Z", { "note.json": { later: true } });
  write(TODAY);
  const { code, lines } = run(root);
  assert.equal(code, 0, lines.join("\n"));
  // Compared from the rename, not from the old envelope: "a" and "b" do not read as new, only "d" does.
  assert.match(lines[0], /\(security 3, changes 2, rising 1\), against the commit [0-9a-f]{9} of 2026-12-05\.$/);
});

test("stats from before the English keys are skipped for the first commit that has them (R6, english-names R21)", (t) => {
  const { root, commit, write } = repository(t);
  const repos = Object.fromEntries(Object.entries(OLD["stats.json"].repos).map(([repo, s]) => [repo, { estrelas: s.stars, licenca: s.license, push: s.push }]));
  commit("2026-12-01T10:00:00Z", { ...OLD, "stats.json": { ...OLD["stats.json"], repos } });
  commit("2026-12-05T10:00:00Z", OLD);
  commit("2026-12-06T10:00:00Z", { "note.json": { later: true } });
  write(TODAY);
  const { code, lines } = run(root);
  assert.equal(code, 0, lines.join("\n"));
  // Compared from the rename: no seal reads as changed for a license or stars the old keys hid, and the gain is there.
  assert.match(lines[0], /\(security 3, changes 2, rising 1\), against the commit [0-9a-f]{9} of 2026-12-05\.$/);
});

test("a security record from before the English seal is skipped for the first commit that has it (R6, english-names R22)", (t) => {
  // The same finding of "a" on both sides: read from the old keys it would be a new risk, a changed seal and a new finding.
  const english = TODAY["security.json"];
  const old = { version: 1, repos: { "o/a": { verificadoEm: "2026-12-01", commit: "a".repeat(40), achados: [{ id: "ofuscado", nivel: "risco", arquivo: "x.js" }] } } };
  const run7 = (withOld) => {
    const { root, commit, write } = repository(t);
    commit("2026-12-01T10:00:00Z", { ...OLD, "security.json": withOld ? old : english });
    if (withOld) commit("2026-12-05T10:00:00Z", { ...OLD, "security.json": english });
    commit("2026-12-06T10:00:00Z", { "note.json": { later: true } });
    write(TODAY);
    return run(root);
  };
  const { code, lines } = run7(true);
  assert.equal(code, 0, lines.join("\n"));
  assert.match(lines[0], /against the commit [0-9a-f]{9} of 2026-12-05\.$/);
  // The same draft as when that older commit had the English keys already.
  const counts = (line) => line.replace(/, against the commit .*$/, "");
  assert.equal(counts(lines[0]), counts(run7(false).lines[0]));
});

test("a catalog from before the English values is skipped for the first commit that has them (R6, english-names R23)", (t) => {
  // The same finding of "a" on both sides: read with the old level it would be a new risk, a changed seal and a new finding.
  const english = TODAY["security.json"];
  const record = english.repos["o/a"];
  const old = { ...english, repos: { "o/a": { ...record, findings: record.findings.map((f) => ({ ...f, level: "risco" })) } } };
  const { levels: _, ...oldCatalog } = OLD["catalog.json"];
  const run8 = (withOld) => {
    const { root, commit, write } = repository(t);
    commit("2026-12-01T10:00:00Z", withOld ? { ...OLD, "catalog.json": oldCatalog, "security.json": old } : { ...OLD, "security.json": english });
    if (withOld) commit("2026-12-05T10:00:00Z", { ...OLD, "security.json": english });
    commit("2026-12-06T10:00:00Z", { "note.json": { later: true } });
    write(TODAY);
    return run(root);
  };
  const { code, lines } = run8(true);
  assert.equal(code, 0, lines.join("\n"));
  assert.match(lines[0], /against the commit [0-9a-f]{9} of 2026-12-05\.$/);
  const counts = (line) => line.replace(/, against the commit .*$/, "");
  assert.equal(counts(lines[0]), counts(run8(false).lines[0]));
});

test("stats or a security file from before the English file keys are skipped for the first commit that has them (R6, english-names R25a)", (t) => {
  // Read from `atualizadoEm` and `conteudo`, the stats would have no day and the scan of "a" no record: a new finding.
  const english = TODAY["security.json"];
  const { updatedAt, ...stats } = OLD["stats.json"];
  const olds = [{ "stats.json": { atualizadoEm: updatedAt, ...stats } }, { "security.json": { versao: 1, conteudo: english.repos } }];
  const runOld = (old) => {
    const { root, commit, write } = repository(t);
    commit("2026-12-01T10:00:00Z", { ...OLD, "security.json": english, ...old });
    if (old) commit("2026-12-05T10:00:00Z", { ...OLD, "security.json": english });
    commit("2026-12-06T10:00:00Z", { "note.json": { later: true } });
    write(TODAY);
    return run(root);
  };
  const counts = (line) => line.replace(/, against the commit .*$/, "");
  const fresh = counts(runOld(null).lines[0]);
  for (const old of olds) {
    const { code, lines } = runOld(old);
    assert.equal(code, 0, lines.join("\n"));
    assert.match(lines[0], /against the commit [0-9a-f]{9} of 2026-12-05\.$/, Object.keys(old)[0]);
    assert.equal(counts(lines[0]), fresh, Object.keys(old)[0]);
  }
});

test("a config from before the English keys is skipped for the first commit that has them (R6, english-names R24)", (t) => {
  // An older config has `marca`, not `brand`: read as it is, it builds no catalog and the run would stop.
  const oldConfig = { marca: { nome: CONFIG.brand.name, url: CONFIG.brand.url } };
  const run9 = (withOld) => {
    const { root, commit, write } = repository(t);
    commit("2026-12-01T10:00:00Z", withOld ? { ...OLD, "config.json": oldConfig } : OLD);
    if (withOld) commit("2026-12-05T10:00:00Z", OLD);
    commit("2026-12-06T10:00:00Z", { "note.json": { later: true } });
    write(TODAY);
    return run(root);
  };
  const { code, lines } = run9(true);
  assert.equal(code, 0, lines.join("\n"));
  assert.match(lines[0], /against the commit [0-9a-f]{9} of 2026-12-05\.$/);
  const counts = (line) => line.replace(/, against the commit .*$/, "");
  assert.equal(counts(lines[0]), counts(run9(false).lines[0]));
});

test("nothing to compare with, or a data file that cannot be read: exit 1 and nothing written (R6)", (t) => {
  const nothing = (repo, expected, now) => {
    const result = run(repo.root, now);
    assert.equal(result.code, 1);
    assert.equal(result.lines.length, 1);
    if (expected instanceof RegExp) assert.match(result.lines[0], expected);
    else assert.equal(result.lines[0], expected);
    assert.equal(existsSync(join(repo.root, "data/newsletter")), false);
  };
  // The only commit is 3 days old.
  const young = repository(t);
  young.commit("2026-12-08T10:00:00Z", OLD);
  nothing(young, "newsletter: no commit made at least 7 days ago. Nothing written.");
  // A folder that is not a repository.
  const loose = mkdtempSync(join(tmpdir(), "newsletter-loose-"));
  t.after(() => rmSync(loose, { recursive: true, force: true }));
  mkdirSync(join(loose, "data"));
  for (const [name, value] of Object.entries(TODAY)) writeFileSync(join(loose, "data", name), JSON.stringify(value));
  const fails = () => {
    throw new Error("not a git repository");
  };
  const lines = [];
  assert.equal(main({ root: loose, now: new Date(NOW_AT), out: (line) => lines.push(line), git: fails }), 1);
  assert.deepEqual(lines, ["newsletter: git could not read the history. Nothing written."]);
  // Each of the five files, missing in the commit of 7 days ago or today. A security file counts like the others:
  // without it every seal would show as changed.
  for (const name of ["stats.json", "security.json", "security-review.json"]) {
    const old = repository(t);
    old.commit("2026-12-03T10:00:00Z", { ...OLD, [name]: null });
    old.write(TODAY);
    nothing(old, new RegExp(`^newsletter: data/${name.replace(".", "\\.")} of the commit [0-9a-f]{9} cannot be read\\. Nothing written\\.$`));
    const today = repository(t);
    today.commit("2026-12-03T10:00:00Z", OLD);
    today.write({ ...TODAY, [name]: null });
    nothing(today, `newsletter: data/${name} of today cannot be read. Nothing written.`);
  }
  // A file that is not JSON, data of another shape, and a site address that is not https.
  const broken = repository(t);
  broken.commit("2026-12-03T10:00:00Z", OLD);
  broken.write({ ...TODAY, "catalog.json": "{" });
  nothing(broken, "newsletter: data/catalog.json of today cannot be read. Nothing written.");
  broken.write({ ...TODAY, "catalog.json": { packs: [] } });
  nothing(broken, /^newsletter: the data of today does not build a catalog \(.+\)\. Nothing written\.$/);
  for (const config of [{}, { brand: { name: "Made Up" } }, { brand: { name: "Made Up", url: "http://site.example" } }]) {
    broken.write({ ...TODAY, "config.json": config });
    nothing(broken, /^newsletter: (data\/config\.json of today has no https address in `brand\.url`|the data of today does not build a catalog \(.+\))\. Nothing written\.$/);
  }
  const shape = repository(t);
  shape.commit("2026-12-03T10:00:00Z", { ...OLD, "catalog.json": { packs: [] } });
  shape.write(TODAY);
  nothing(shape, /^newsletter: the data of the commit [0-9a-f]{9} does not build a catalog \(.+\)\. Nothing written\.$/);
});

// --- The commit a draft names, and the next draft compared from it (R14). ---

const SHA = "0123456789abcdef0123456789abcdef01234567";
/** A header with one more line, the last one. */
const withLine = (header, line) => header.replace("published: false\n", `published: false\n${line}\n`);

test("the header names the commit of today's side in its last line (R14)", () => {
  const named = withLine(HEADER, `commit: ${SHA}`);
  assert.equal(withCommit(HEADER + WEEK, SHA), named + WEEK);
  // The same commit again changes nothing. Another one is replaced, wherever its line is and however it is typed.
  assert.equal(withCommit(named + WEEK, SHA), named + WEEK);
  assert.equal(withCommit(HEADER.replace("title:\n", `Commit : ${"f".repeat(40)}\ntitle:\n`) + WEEK, SHA), named + WEEK);
  // No commit: the line goes away, and a header without one stays as it is.
  assert.equal(withCommit(named + WEEK, ""), HEADER + WEEK);
  assert.equal(withCommit(HEADER + WEEK, ""), HEADER + WEEK);
  // Only the header: the same words in the body stay, and so do the person's title and a blank line before the header.
  const mine = "\n" + HEADER.replace("title:", "title: Minha semana");
  const body = `commit: ${"f".repeat(40)}\n\n${WEEK}`;
  assert.equal(withCommit(mine + body, SHA), withLine(mine, `commit: ${SHA}`) + body);
  // A closing line with a blank after it is the closing line, and an indented `commit` line is the line.
  const blank = (header) => header.replace("---\n\n", "--- \n\n");
  assert.equal(withCommit(blank(HEADER) + WEEK, SHA), blank(named) + WEEK);
  assert.equal(withCommit(HEADER.replace("title:\n", `\t commit: ${"f".repeat(40)}\ntitle:\n`) + WEEK, SHA), named + WEEK);
  assert.equal(withCommit(HEADER.replace("title:\n", `\t commit: ${"f".repeat(40)}\ntitle:\n`) + WEEK, ""), HEADER + WEEK);
  // A text with no header, or with one that never closes, comes back as it is.
  for (const loose of ["Sem cabeçalho.\n", `commit: ${SHA}\n`, "---\nweek: 2026-W50\npublished: false\n\nTexto.\n", ""]) assert.equal(withCommit(loose, SHA), loose);
  // The script and the data build read what it writes, an issue may keep the line.
  assert.equal(readNewsletter(named + WEEK).commit, SHA);
  assert.deepEqual(newsletterIssues([{ name: "2026-W50.md", text: named + WEEK }]), { issues: [], problems: [] });
  const { issues, problems } = newsletterIssues([{ name: "2026-W50.md", text: named.replace("title:", "title: Selos da semana").replace("published: false", "published: true") + WEEK }]);
  assert.deepEqual([issues.length, problems], [1, []]);
});

const head = (git) => git(["rev-parse", "HEAD"]).trim();
/** What the Action does after a run: one commit with the draft. */
const save = (git, date) => {
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "the draft of the week"], date);
};

test("a draft names the newest commit of the branch's own line that changed a data file (R14)", (t) => {
  const { root, git, write, commit } = repository(t);
  const file = join(root, DRAFT);
  const start = (id) => (id ? withLine(HEADER, `commit: ${id}`) : HEADER) + "## Segurança\n";
  commit("2026-12-03T10:00:00Z", OLD);
  // The data of the week come in a branch, merged with a merge commit: in the branch's own line, the merge changed them.
  git(["checkout", "-q", "-b", "side"]);
  commit("2026-12-09T10:00:00Z", TODAY);
  git(["checkout", "-q", "main"]);
  git(["merge", "-q", "--no-ff", "-m", "merge the data of the week", "side"], "2026-12-10T10:00:00Z");
  const merged = head(git);
  // A commit that changes none of the five files is not the one, and neither is a change in another file of the folder.
  commit("2026-12-10T11:00:00Z", { "note.json": { later: true } });
  write({ "note.json": { later: "and changed" } });
  assert.equal(run(root).code, 0);
  const first = saved(file);
  assert.ok(first.startsWith(start(merged)), first);
  // The Action saves the draft. The second run has no new data, its own commit is not a data commit: no byte changes.
  // The file of the week itself is not "the draft before": the run says nothing about a file that names a commit.
  save(git, "2026-12-11T12:05:00Z");
  const again = run(root, "2026-12-12T09:00:00Z");
  assert.equal(again.code, 0);
  assert.match(again.lines[0], /, rising 1\), against the commit [0-9a-f]{9} of 2026-12-03\.$/);
  assert.equal(saved(file), first);
  // A data file changed in the folder and not committed: today's side is no commit, and the line goes away.
  write({ "stats.json": { ...TODAY["stats.json"], updatedAt: "2026-12-12" } });
  assert.equal(run(root, "2026-12-12T10:00:00Z").code, 0);
  assert.ok(saved(file).startsWith(start("")));
  // Committed: the line is back, with that commit.
  save(git, "2026-12-12T10:30:00Z");
  assert.equal(run(root, "2026-12-12T11:00:00Z").code, 0);
  assert.ok(saved(file).startsWith(start(head(git))));
  // Each of the five files counts: the same data typed another way is a change of the file. Left in the folder, the
  // line goes away; committed, that commit is the one named.
  const line = () => {
    assert.equal(run(root, "2026-12-13T09:00:00Z").code, 0);
    return saved(file);
  };
  Object.keys(TODAY).forEach((name, i) => {
    const before = head(git);
    write({ [name]: JSON.stringify(JSON.parse(readFileSync(join(root, "data", name), "utf8")), null, 1) });
    assert.ok(line().startsWith(start("")), name);
    save(git, `2026-12-12T12:0${i}:00Z`);
    assert.notEqual(head(git), before);
    assert.ok(line().startsWith(start(head(git))), `${name}, committed`);
  });
  // A change that is staged and not committed is a change of the folder too.
  write({ "config.json": JSON.stringify(CONFIG, null, 3) });
  git(["add", "-A"]);
  assert.ok(line().startsWith(start("")));
  save(git, "2026-12-12T12:30:00Z");
  assert.ok(line().startsWith(start(head(git))));
  // A data file git no longer tracks is still in the folder: today's side is no commit, whatever the person's git is
  // set to list.
  git(["config", "status.showUntrackedFiles", "no"]);
  git(["rm", "-q", "--cached", "data/config.json"]);
  git(["commit", "-q", "-m", "a data file out of git"], "2026-12-12T13:00:00Z");
  assert.ok(line().startsWith(start("")));
});

test("the next draft compares from the commit the draft before names (R14)", (t) => {
  const { root, git, commit } = repository(t);
  const security = { security: { version: 1, repos: { ...TODAY["security.json"].repos, "o/e": readRecord() } }, review: TODAY["security-review.json"] };
  commit("2026-12-03T10:00:00Z", OLD);
  commit("2026-12-10T10:00:00Z", TODAY);
  const first = head(git);
  // Friday at 12:00: the draft of week 50, saved by the Action.
  assert.equal(run(root, "2026-12-11T12:00:00Z").code, 0);
  save(git, "2026-12-11T12:05:00Z");
  // One hour later "e" enters the catalog. The next Friday at 12:00, "b" has 600 stars more.
  commit("2026-12-11T13:00:00Z", dataOf({ ids: ["a", "b", "d", "e"], day: "2026-12-09", stars: { a: 2500, b: 2000, d: 10, e: 700 }, ...security }));
  commit("2026-12-18T12:00:00Z", dataOf({ ids: ["a", "b", "d", "e"], day: "2026-12-16", stars: { a: 2500, b: 2600, d: 10, e: 700 }, ...security }));
  const second = head(git);
  // That Friday the run starts at 14:00. Seven days back is after "e" entered: by the 7 days, "e" would be in no draft.
  const week51 = "data/newsletter/2026-W51.md";
  assert.deepEqual(run(root, "2026-12-18T14:00:00Z"), {
    code: 0,
    lines: [`newsletter: 2026-W51 written to ${week51} (security 0, changes 1, rising 1), against the commit ${first.slice(0, 9)} of 2026-12-10, the one ${DRAFT} names.`],
  });
  const next = saved(join(root, week51));
  assert.ok(next.startsWith(withLine(HEADER.replace("W50", "W51"), `commit: ${second}`)), next);
  assert.match(next, /\n- Entrou: \[E\]\(https:\/\/site\.example\/items\/e\), selo "Analisado"\n/);
  assert.match(next, /\n1\. \[o\/b\]\(https:\/\/github\.com\/o\/b\): \+600 estrelas, 2\.600 no total\n/);
  // What the draft of week 50 had is not news again.
  assert.doesNotMatch(next, /Selos que mudaram|Saiu|\[D\]/);
  save(git, "2026-12-18T14:05:00Z");
  // A second run in the week, a day later and with no new data: from the named commit, no byte changes.
  assert.equal(run(root, "2026-12-19T15:00:00Z").code, 0);
  assert.equal(saved(join(root, week51)), next);
  // The Friday after, the run starts at 09:00 and no data changed. Seven days back is before "b" gained its stars: by
  // the 7 days, they would be news twice.
  const week52 = "data/newsletter/2026-W52.md";
  assert.deepEqual(run(root, "2026-12-25T09:00:00Z"), {
    code: 0,
    lines: [`newsletter: 2026-W52 written to ${week52} (security 0, changes 0, rising 0), against the commit ${second.slice(0, 9)} of 2026-12-18, the one ${week51} names.`],
  });
  assert.equal(saved(join(root, week52)), withLine(HEADER.replace("W50", "W52"), `commit: ${second}`) + QUIET);
});

test("a draft before that names no commit of the branch's own line: the 7 days, and the run says so (R14)", (t) => {
  const { root, git, write, commit } = repository(t);
  commit("2026-11-20T10:00:00Z", dataOf({ ids: ["a", "b", "c"], day: "2026-11-17", stars: { a: 1000, b: 2000, c: 3000 } }));
  const older = head(git);
  // A branch merged later: its commit is in the history, and not in the branch's own line.
  git(["checkout", "-q", "-b", "side"]);
  commit("2026-11-27T10:00:00Z", { "side.json": { side: true } });
  const aside = head(git);
  git(["checkout", "-q", "main"]);
  commit("2026-12-03T10:00:00Z", OLD);
  const sevenDays = head(git);
  git(["merge", "-q", "--no-ff", "-m", "merge the side branch", "side"], "2026-12-07T10:00:00Z");
  write(TODAY);
  const folder = join(root, "data/newsletter");
  mkdirSync(folder);
  /** A file of the folder with a header the build reads, published, with the lines given at the end of that header. */
  const entry = (name, ...lines) => writeFileSync(join(folder, name), text("---", `week: ${name.slice(0, 8)}`, "title: Uma semana", "titleEn:", "published: true", ...lines, "---", "", "Texto."));
  /** The file of another week. */
  const before = (week, ...lines) => entry(`${week}.md`, ...lines);
  const written = (id, day, tail) => ({ code: 0, lines: [`newsletter: 2026-W50 written to ${DRAFT} (security 3, changes 2, rising 1), against the commit ${id.slice(0, 9)} of ${day}${tail}`] });
  const sevenDaysRule = written(sevenDays, "2026-12-03", ". data/newsletter/2026-W49.md names no commit of this branch's own line: this is the last one made at least 7 days ago.");
  // No line, an empty one, a short id, the commit of the merged branch, an id no commit has, and a word git would read
  // as an option.
  for (const lines of [[], ["commit:"], [`commit: ${older.slice(0, 9)}`], [`commit: ${aside}`], [`commit: ${"f".repeat(40)}`], ["commit: --all"]]) {
    before("2026-W49", ...lines);
    assert.deepEqual(run(root), sevenDaysRule, lines[0]);
  }
  // A header that cannot be read names no commit, whatever its `commit` line says: no `published`, one that says
  // neither, another line, a key twice. Nor does an entry that is not a file.
  const week49 = join(folder, "2026-W49.md");
  for (const lines of [[], ["published: talvez"], ["published: true", "autor: eu"], ["published: true", "title: Outra"]]) {
    writeFileSync(week49, text("---", "week: 2026-W49", "title: Uma semana", ...lines, `commit: ${older}`, "---", "", "Texto."));
    assert.deepEqual(run(root), sevenDaysRule, lines.join());
  }
  rmSync(week49);
  mkdirSync(week49);
  assert.deepEqual(run(root), sevenDaysRule);
  rmSync(week49, { recursive: true });
  // The full id of a commit of the branch's own line, in a published file: the draft starts there, three weeks back.
  before("2026-W49", `commit: ${older}`);
  assert.deepEqual(run(root), written(older, "2026-11-20", ", the one data/newsletter/2026-W49.md names."));
  assert.match(readFileSync(join(root, DRAFT), "utf8"), /\+1\.500 estrelas, 2\.500 no total/);
  // The file that counts is the one of the newest earlier week: not an older week, not a later one, and not a file
  // whose name is not a week and `.md`, also when the name sorts after that week's.
  before("2026-W48", `commit: ${older}`);
  before("2026-W51", `commit: ${older}`);
  before("2025-W53", `commit: ${older}`);
  for (const name of ["notes.md", "2026-W49.txt", "2026-W49x.md", "2026-W49.zz", "2026-W4a.md"]) entry(name, `commit: ${older}`);
  before("2026-W49");
  assert.deepEqual(run(root), sevenDaysRule);
  before("2026-W49", `commit: ${sevenDays}`);
  assert.deepEqual(run(root), written(sevenDays, "2026-12-03", ", the one data/newsletter/2026-W49.md names."));
});
