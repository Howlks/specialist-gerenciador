// The newsletter draft of the week: docs/specs/operations/weekly-newsletter.md R1 to R7.
// The catalogs are made up, except in the last tests, which read a repository made for the test with `git show`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compare, draft, main, sections } from "../scripts/newsletter.mjs";

const SITE = "https://site.example";
const item = (id, { name = id, repo = `o/${id}`, nivel = "ok", revisado, achados = [], arquivado = false } = {}) => ({
  id,
  name,
  repo,
  gh: { arquivado },
  seg: { nivel, achados, ...(revisado ? { revisado: { nivel: revisado } } : {}) },
});
const pack = (id, name) => ({ id, name });
/** One side of the comparison: a public catalog and the stars of its repositories. */
const side = (itens, pacotes = [], stars = {}, atualizadoEm = "2026-12-09") => ({
  catalog: { itens, pacotes },
  stats: { atualizadoEm, repos: Object.fromEntries(Object.entries(stars).map(([repo, estrelas]) => [repo, { estrelas }])) },
});
const text = (...lines) => `${lines.join("\n")}\n`;

const BEFORE = side(
  [item("alpha"), item("beta", { achados: [{ id: "sem-licenca", nivel: "atencao" }] }), item("delta")],
  [pack("um", "Pack Um"), pack("dois", "Pack Dois")],
  { "o/alpha": 100, "o/beta": 50, "o/delta": 10 },
  "2026-11-09",
);
const NOW = side(
  [
    item("alpha", { nivel: "atencao", achados: [{ id: "parado", nivel: "atencao", trecho: "SECRET", linha: 3 }, { id: "binario", nivel: "info", arquivo: "a.so" }] }),
    item("beta", { nivel: "risco", arquivado: true, achados: [{ id: "sem-licenca", nivel: "atencao" }, { id: "arquivado", nivel: "risco" }] }),
    item("gamma", { name: "Gamma [beta]", nivel: "atencao" }),
  ],
  [pack("um", "Pack Um"), pack("tres", "Pack Três")],
  { "o/alpha": 1300, "o/beta": 50, "o/gamma": 999 },
);
const WEEK = text(
  "## Segurança",
  "",
  "Selos que mudaram:",
  "",
  "- [alpha](https://site.example/items/alpha): de ok para atenção",
  "- [beta](https://site.example/items/beta): de ok para risco",
  "",
  "Pontos novos de atenção ou risco:",
  "",
  "- [alpha](https://site.example/items/alpha): `parado` (atenção)",
  "- [beta](https://site.example/items/beta): `arquivado` (risco)",
  "",
  "## O que mudou",
  "",
  "- Entrou: [Gamma \\[beta\\]](https://site.example/items/gamma), selo atenção",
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

test("the seal is the effective one, and a finding is news once per item (R3)", () => {
  const before = side([item("a", { nivel: "atencao", revisado: "ok" }), item("b", { nivel: "atencao", achados: [{ id: "rede", nivel: "atencao", arquivo: "x.js" }] })]);
  const now = side([
    // The curation review went away: the seal the visitor sees changed, with no new finding.
    item("a", { nivel: "atencao" }),
    // The same finding in two more files is not a new one; a second kind of finding is, once.
    item("b", { nivel: "atencao", achados: [{ id: "rede", nivel: "atencao", arquivo: "x.js" }, { id: "rede", nivel: "atencao", arquivo: "y.js" }, { id: "shell", nivel: "risco", arquivo: "a.sh" }, { id: "shell", nivel: "risco", arquivo: "b.sh" }] }),
  ]);
  const diff = compare(before, now);
  assert.deepEqual(diff.seals, [{ id: "a", name: "a", from: "ok", to: "atencao" }]);
  assert.deepEqual(diff.findings, [{ id: "b", name: "b", finding: "shell", level: "risco" }]);
  // An item that entered has no "before": its findings are not listed, its seal is (R4).
  const entered = compare(side([]), side([item("n", { nivel: "risco", achados: [{ id: "shell", nivel: "risco" }] })]));
  assert.deepEqual(entered.findings, []);
  assert.deepEqual(entered.itemsIn, [{ id: "n", name: "n", seal: "risco" }]);
});

test("the 8 biggest gains, one line per repository, only with stars on both sides (R5)", () => {
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
  const before = side(
    ids.map((id) => item(id)),
    [],
    Object.fromEntries(ids.map((id) => [`o/${id}`, 1000])),
  );
  const gains = { a: 5, b: 300, c: 1, d: 300, e: 0, f: -4, g: 20, h: 30, i: 40, j: 50 };
  const now = side(
    // Two items of one repository, and an item whose repository had no stars before.
    [...ids.map((id) => item(id)), item("b2", { repo: "o/b" }), item("new", { repo: "o/new" })],
    [],
    { ...Object.fromEntries(ids.map((id) => [`o/${id}`, 1000 + gains[id]])), "o/new": 77777 },
  );
  const { rising } = compare(before, now);
  // The biggest first; the same gain in the order of the name. Nothing at 0 or below.
  assert.deepEqual(rising.map((r) => [r.repo, r.gain]), [["o/b", 300], ["o/d", 300], ["o/j", 50], ["o/i", 40], ["o/h", 30], ["o/g", 20], ["o/a", 5], ["o/c", 1]]);
  const lines = sections(compare(before, now), SITE).split("\n");
  assert.equal(lines[lines.indexOf("## Em alta") + 2], "Estrelas ganhas de 09/12/2026 a 09/12/2026:");
  assert.equal(lines[lines.indexOf("## Em alta") + 4], "1. [o/b](https://github.com/o/b): +300 estrelas, 1.300 no total");
  assert.equal(lines.at(-2), "8. [o/c](https://github.com/o/c): +1 estrela, 1.001 no total");
  // A count that is not a whole number on one side gives no line.
  const odd = compare(side([item("a")], [], { "o/a": "many" }), side([item("a")], [], { "o/a": 5000 }));
  assert.deepEqual(odd.rising, []);
});

const HEADER = text("---", "week: 2026-W50", "title:", "titleEn:", "published: false", "---", "");

test("a first run writes the header and the three sections (R2)", () => {
  assert.equal(draft(null, "2026-W50", WEEK), HEADER + WEEK);
});

test("a second run rewrites only the generated sections (R7)", () => {
  const mine = text("---", "week: 2026-W50", "title: Selos novos e um pack", "titleEn: New seals and a pack", "published: false", "---", "", "Olá. Esta semana teve novidade.", "");
  const notes = text("## Notas da curadoria", "", "Texto meu.", "", "## Outra", "", "- item");
  const written = draft(mine + QUIET + "\n" + notes, "2026-W50", WEEK);
  assert.equal(written, mine + WEEK + "\n" + notes);
  // The same input twice gives the same file.
  assert.equal(draft(written, "2026-W50", WEEK), written);
  // A file saved with the line ends of Windows is read the same way.
  assert.equal(draft((mine + QUIET).replaceAll("\n", "\r\n"), "2026-W50", WEEK), mine + WEEK);
  // Without the first heading there is nothing to replace: the sections go to the end.
  assert.equal(draft(mine, "2026-W50", WEEK), mine + WEEK);
  assert.equal(draft("Só um texto, sem cabeçalho.\n", "2026-W50", WEEK), "Só um texto, sem cabeçalho.\n\n" + WEEK);
});

test("a published newsletter is not rewritten (R7)", () => {
  const published = HEADER.replace("published: false", "published: true") + QUIET;
  assert.equal(draft(published, "2026-W50", WEEK), null);
  // The word in the body is not the header.
  assert.equal(draft(HEADER + "published: true\n\n" + QUIET, "2026-W50", WEEK), HEADER + "published: true\n\n" + WEEK);
});

// --- A repository made for the test: three items of the real catalog, with their stars, in two commits. ---

const REAL = new URL("../data/", import.meta.url);
const real = (name) => JSON.parse(readFileSync(new URL(name, REAL), "utf8"));

function madeUpData() {
  const catalogo = real("catalogo.json");
  const estatisticas = real("estatisticas.json");
  const itens = [];
  for (const candidate of catalogo.itens) {
    if (itens.some((i) => i.repo === candidate.repo) || !Number.isInteger(estatisticas.repos[candidate.repo]?.estrelas)) continue;
    itens.push(candidate);
    if (itens.length === 3) break;
  }
  const stats = { atualizadoEm: estatisticas.atualizadoEm, repos: Object.fromEntries(itens.map((i) => [i.repo, estatisticas.repos[i.repo]])) };
  return { catalogo: { ...catalogo, itens, pacotes: [] }, estatisticas: stats, config: real("config.json") };
}

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), "newsletter-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (args, env = {}) => execFileSync("git", args, { cwd: root, encoding: "utf8", env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  git(["init", "-q"]);
  const commit = (date, files) => {
    mkdirSync(join(root, "data"), { recursive: true });
    for (const [name, value] of Object.entries(files)) writeFileSync(join(root, "data", name), JSON.stringify(value));
    git(["add", "-A"]);
    git(["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "-m", `data of ${date}`], { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  };
  return { root, commit };
}

async function run(root, now) {
  const lines = [];
  const code = await main({ root, now: new Date(now), out: (line) => lines.push(line) });
  return { code, lines };
}

test("the commit of at least 7 days ago is read with git show, and the draft is written (R1, R6)", async (t) => {
  const { root, commit } = repository(t);
  const data = madeUpData();
  const [first, , third] = data.catalogo.itens;
  commit("2026-12-01T10:00:00Z", { "catalogo.json": data.catalogo, "estatisticas.json": data.estatisticas, "config.json": data.config });
  // A commit of 3 days ago is too new to be the "before": the one of the 1st is.
  commit("2026-12-08T10:00:00Z", { "note.json": { later: true } });
  // Today: the third item left and the first one gained 1,000 stars. Not committed: today is what is in the folder.
  const stars = data.estatisticas.repos[first.repo].estrelas + 1000;
  const today = {
    catalogo: { ...data.catalogo, itens: data.catalogo.itens.slice(0, 2) },
    estatisticas: { ...data.estatisticas, repos: { ...data.estatisticas.repos, [first.repo]: { ...data.estatisticas.repos[first.repo], estrelas: stars } } },
  };
  writeFileSync(join(root, "data/catalogo.json"), JSON.stringify(today.catalogo));
  writeFileSync(join(root, "data/estatisticas.json"), JSON.stringify(today.estatisticas));
  const { code, lines } = await run(root, "2026-12-11T12:00:00Z");
  assert.deepEqual([code, lines.length], [0, 1], lines.join("\n"));
  assert.match(lines[0], /^newsletter: 2026-W50 written to data\/newsletter\/2026-W50\.md \(.+\)\.$/);
  const written = readFileSync(join(root, "data/newsletter/2026-W50.md"), "utf8").split("\n");
  assert.deepEqual(written.slice(0, 6), ["---", "week: 2026-W50", "title:", "titleEn:", "published: false", "---"]);
  assert.ok(written.includes(`- Saiu: ${third.name}`));
  const dotted = String(stars).replace(/\B(?=(\d{3})+$)/g, ".");
  assert.equal(written[written.indexOf("## Em alta") + 4], `1. [${first.repo}](https://github.com/${first.repo}): +1.000 estrelas, ${dotted} no total`);
  // The address of an item comes from the brand address in data/config.json.
  const address = String(data.config.marca.url).replace(/\/+$/, "");
  assert.ok(written.every((line) => !line.includes("/items/") || line.includes(`(${address}/items/`)));
  // A second run in the week keeps what the person wrote.
  const file = join(root, "data/newsletter/2026-W50.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("title:", "title: Minha semana") + "\n## Notas\n\nTexto meu.\n");
  assert.equal((await run(root, "2026-12-12T09:00:00Z")).code, 0);
  const again = readFileSync(file, "utf8");
  assert.ok(again.includes("title: Minha semana\n") && again.endsWith("\n## Notas\n\nTexto meu.\n"));
  // Published: left alone, and the run says so.
  writeFileSync(file, again.replace("published: false", "published: true"));
  const published = await run(root, "2026-12-13T09:00:00Z");
  assert.deepEqual(published, { code: 0, lines: ["newsletter: data/newsletter/2026-W50.md is published. Nothing written."] });
  assert.equal(readFileSync(file, "utf8"), again.replace("published: false", "published: true"));
});

test("no commit of at least 7 days ago, or a data file that cannot be read: exit 1 and nothing written (R6)", async (t) => {
  const young = repository(t);
  const data = madeUpData();
  const files = { "catalogo.json": data.catalogo, "estatisticas.json": data.estatisticas, "config.json": data.config };
  young.commit("2026-12-08T10:00:00Z", files);
  assert.deepEqual(await run(young.root, "2026-12-11T12:00:00Z"), { code: 1, lines: ["newsletter: no commit made at least 7 days ago. Nothing written."] });
  assert.equal(existsSync(join(young.root, "data/newsletter")), false);
  // The commit of 7 days ago has no stats.
  const half = repository(t);
  half.commit("2026-12-01T10:00:00Z", { "catalogo.json": data.catalogo, "config.json": data.config });
  writeFileSync(join(half.root, "data/estatisticas.json"), JSON.stringify(data.estatisticas));
  const second = await run(half.root, "2026-12-11T12:00:00Z");
  assert.equal(second.code, 1);
  assert.match(second.lines[0], /^newsletter: data\/estatisticas\.json of the commit [0-9a-f]{9} cannot be read\. Nothing written\.$/);
  // Today's catalog is broken.
  const broken = repository(t);
  broken.commit("2026-12-01T10:00:00Z", files);
  writeFileSync(join(broken.root, "data/catalogo.json"), "{");
  const third = await run(broken.root, "2026-12-11T12:00:00Z");
  assert.deepEqual(third, { code: 1, lines: ["newsletter: data/catalogo.json of today cannot be read. Nothing written."] });
  assert.equal(existsSync(join(broken.root, "data/newsletter")), false);
});
