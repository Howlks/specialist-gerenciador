// In-house skills and the GEO pack: docs/specs/operations/house-skills.md (R1 to R9).
//   node --test tests/test-house-skills.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = join(ROOT, "skills");
const HOUSE_REPO = "Howlks/specialist-gerenciador";
const read = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const catalog = JSON.parse(read(join(ROOT, "data", "catalogo.json")));

export const DISCLAIMER = {
  en: "Results vary by model, day and account. This is a snapshot, not a ranking, and nothing here guarantees the brand will appear in AI answers.",
  pt: "Os resultados mudam conforme o modelo, o dia e a conta. Isto é um retrato do momento, não um ranking, e nada aqui garante que a marca vai aparecer nas respostas das IAs.",
};

/** The `name` and `description` of a SKILL.md front matter, or null without one. */
export function frontMatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) return null;
  const name = /^name:\s*(\S+)\s*$/m.exec(m[1])?.[1] ?? null;
  const folded = /^description:\s*>\s*\n((?:[ \t]+.*\n?)+)/m.exec(m[1] + "\n");
  const inline = /^description:\s*(?!>)(.+)$/m.exec(m[1]);
  const description = folded ? folded[1].replace(/\s+/g, " ").trim() : inline ? inline[1].trim() : null;
  return { name, description, raw: m[1] };
}

const PROMISE = /guarant|garant|promis|promet/i;
// "no" alone is also the Portuguese "in the", so only "no promise" and "no guarantee" count as a negation.
const NEGATION = /(?<![\p{L}])(nothing|never|not|without|no (?:promise|guarantee)|nada|nunca|sem|não|nem)(?![\p{L}])/iu;
/** The sentences that speak of a guarantee or a promise without a negation in the same sentence (R6). */
export function unnegatedPromises(text) {
  return String(text)
    .split(/(?<=[.!?:])\s+|\n+/)
    .filter((s) => PROMISE.test(s) && !NEGATION.test(s));
}

const skillFolders = () => (existsSync(SKILLS) ? readdirSync(SKILLS, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);
const houseItems = () => catalog.itens.filter((i) => i.repo === HOUSE_REPO);
const INSTALL = /^npx -y skills@(\d+\.\d+\.\d+) add Howlks\/specialist-gerenciador --skill ([a-z0-9-]+) -a claude-code -g -y$/;

test("every folder in skills/ is one skill whose front matter names the folder and describes it (R1)", () => {
  const folders = skillFolders();
  assert.ok(folders.includes("brand-in-ai-answers"));
  for (const folder of folders) {
    const file = join(SKILLS, folder, "SKILL.md");
    assert.ok(existsSync(file), `${folder}: no SKILL.md`);
    const fm = frontMatter(read(file));
    assert.ok(fm, `${folder}: no front matter`);
    assert.equal(fm.name, folder, `${folder}: the name in the front matter is not the folder`);
    assert.ok(fm.description && fm.description.length >= 40 && fm.description.length <= 1024, `${folder}: description of 40 to 1024 characters`);
    // Without allowed-tools the host asks before each tool (R1).
    assert.doesNotMatch(fm.raw, /^allowed-tools:/m, `${folder}: an in-house skill pre-approves no tool`);
  }
});

test("each catalog item from this repository is an in-house skill installed by name from skills/ with a pinned CLI (R2)", () => {
  const items = houseItems();
  assert.ok(items.length >= 1);
  const folders = new Set(skillFolders());
  for (const item of items) {
    assert.equal(item.kind, "skill", item.id);
    assert.ok(item.house === 1 || item.house === true, `${item.id}: house`);
    assert.equal(item.i.t, "cmd", item.id);
    assert.equal(item.i.c.length, 1, item.id);
    const m = INSTALL.exec(item.i.c[0]);
    assert.ok(m, `${item.id}: install line "${item.i.c[0]}"`);
    assert.equal(m[2], item.id, `${item.id}: the skill name is the item id`);
    assert.ok(folders.has(m[2]), `${item.id}: skills/${m[2]} does not exist`);
    assert.deepEqual(item.need, ["node"], item.id);
  }
});

test("the install line refuses another repository, an unpinned CLI or a different skill (R2)", () => {
  assert.ok(INSTALL.test("npx -y skills@1.9.1 add Howlks/specialist-gerenciador --skill brand-in-ai-answers -a claude-code -g -y"));
  for (const bad of [
    "npx -y skills add Howlks/specialist-gerenciador --skill brand-in-ai-answers -a claude-code -g -y",
    "npx -y skills@latest add Howlks/specialist-gerenciador --skill brand-in-ai-answers -a claude-code -g -y",
    "npx -y skills@1.9.1 add someone/fork --skill brand-in-ai-answers -a claude-code -g -y",
    "npx -y skills@1.9.1 add Howlks/specialist-gerenciador --skill '*' -a claude-code -g -y",
  ]) assert.doesNotMatch(bad, INSTALL, bad);
});

test("brand-in-ai-answers carries the fixed disclaimer in both languages and the rules of the method (R3, R4)", () => {
  const text = read(join(SKILLS, "brand-in-ai-answers", "SKILL.md"));
  assert.ok(text.includes(DISCLAIMER.en));
  assert.ok(text.includes(DISCLAIMER.pt));
  for (const step of ["10 questions", "At least 7 are **unbranded**", "with no tools", "Never invent a URL", "Pass B not run", "brand-in-ai-answers-<brand-slug>-<YYYY-MM-DD>.md", "No paid API, no key"]) {
    assert.ok(text.includes(step), `missing: ${step}`);
  }
});

test("each example report is dated, in English, and opens and closes with the disclaimer (R5)", () => {
  const dir = join(SKILLS, "brand-in-ai-answers", "examples");
  const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
  assert.ok(files.includes("specialist-agent-2026-12-12.md"));
  for (const f of files) {
    assert.match(f, /^[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.md$/, f);
    const lines = read(join(dir, f)).trim().split("\n").filter(Boolean);
    assert.ok(lines.slice(0, 4).some((l) => l.includes(DISCLAIMER.en)), `${f}: disclaimer at the top`);
    assert.ok(lines.at(-1).includes(DISCLAIMER.en), `${f}: disclaimer at the end`);
    for (const section of ["## Setup", "## Headline", "## Questions", "## Answers", "## Facts check", "## What may help"]) assert.ok(lines.includes(section), `${f}: ${section}`);
  }
});

test("a promise is caught only without a negation in its sentence (R6)", () => {
  assert.deepEqual(unnegatedPromises(DISCLAIMER.en), []);
  assert.deepEqual(unnegatedPromises(DISCLAIMER.pt), []);
  assert.deepEqual(unnegatedPromises("Um retrato do momento, sem promessa de resultado."), []);
  assert.equal(unnegatedPromises("We guarantee your brand will rank first.").length, 1);
  assert.equal(unnegatedPromises("Garantimos que a marca vai aparecer no ChatGPT.").length, 1);
  assert.equal(unnegatedPromises("Fast. This pack promises more traffic!").length, 1);
});

test("the GEO pack, its items and the in-house skill promise no result (R6, R7)", () => {
  const pack = catalog.pacotes.find((p) => p.id === "geo-brand-visibility");
  assert.ok(pack, "the GEO pack exists");
  assert.ok(pack.house === 1 || pack.house === true);
  assert.deepEqual(pack.mods, ["brand-in-ai-answers", "geo-seo-claude"]);
  const texts = [pack.name, pack.goal, pack.pitch, pack.en?.name, pack.en?.goal, pack.en?.pitch];
  for (const id of pack.mods) {
    const item = catalog.itens.find((i) => i.id === id);
    assert.ok(item, id);
    texts.push(item.sub, item.what, item.run, item.note, ...(item.poderes || []));
    texts.push(item.en?.sub, item.en?.what, item.en?.run, item.en?.note, ...(item.en?.poderes || []));
  }
  texts.push(read(join(SKILLS, "brand-in-ai-answers", "SKILL.md")));
  for (const t of texts) assert.deepEqual(unnegatedPromises(t ?? ""), [], String(t).slice(0, 80));
});

test("the house item says no paid API or key and the pack keeps geo-seo-claude's warnings (R7, R8)", () => {
  const item = catalog.itens.find((i) => i.id === "brand-in-ai-answers");
  assert.match(item.what, /Não usa API paga nem chave/);
  assert.match(item.en.what, /No paid API, no key/);
  const geo = catalog.itens.find((i) => i.id === "geo-seo-claude");
  assert.equal(geo.i.t, "repo");
  assert.equal(new URL(geo.i.url).hostname, "github.com");
  for (const text of [geo.note, geo.en.note]) {
    assert.match(text, /\/geo update/);
    assert.match(text, /~\/\.geo-prospects/);
  }
  assert.match(geo.i.msgWin, /install-win\.sh/);
  assert.match(geo.i.msgMac, /install\.sh/);
  for (const text of [geo.i.msgWin, geo.i.msgMac, geo.en.msgWin, geo.en.msgMac]) assert.doesNotMatch(text, /curl[^|]*\|\s*(ba)?sh/);
});

test("the in-house skill keeps its curation review, at caution like any new project (R9)", () => {
  const review = JSON.parse(read(join(ROOT, "data", "seguranca-revisao.json")))["brand-in-ai-answers"];
  assert.ok(review);
  assert.equal(review.nivel, "atencao");
  assert.match(review.nota, /scripts\/security-rules\.mjs/);
  assert.match(review.notaEn, /scripts\/security-rules\.mjs/);
});
