#!/usr/bin/env node
// The newsletter draft of the week (docs/specs/operations/weekly-newsletter.md R1 to R7): what changed between the
// public catalog of the last commit made at least 7 days ago and today's, as fixed-template text. No AI and no network.
// A person reviews the file, completes it and sets `published: true`; nothing here publishes.
//
// Usage:
//   node scripts/newsletter.mjs   writes data/newsletter/<week>.md, or rewrites its three generated sections
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compareCatalogs } from "./changes.mjs";
import { isMain } from "./is-main.mjs";
import { isoWeek } from "./numbers.mjs";
import { buildPublicCatalog, effectiveLevel } from "./public-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FOLDER = "data/newsletter";
const DAY = 86_400_000;
/** How many repositories "Em alta" lists. */
const RISING = 8;
/** The generated sections, in their order. Any other `## ` heading after them is the person's. */
const HEADINGS = ["## Segurança", "## O que mudou", "## Em alta"];
/** The findings that are news: the ones a visitor is warned about. */
const NEWS = new Set(["atencao", "risco"]);
const SEAL = { ok: "ok", atencao: "atenção", risco: "risco" };
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * What changed between two sides, each `{ catalog, stats }`: a public catalog with its seals and the stats of its
 * repositories. Seals, items in and out and the archived come from the comparison the changes feed uses (R3, R4).
 */
export function compare(before, now) {
  const diff = { seals: [], findings: [], itemsIn: [], itemsOut: [], packsIn: [], packsOut: [], archived: [], rising: [] };
  // The days the two counts of stars are from: a week only when "Update catalog" ran in both weeks.
  diff.starsFrom = before.stats.atualizadoEm ?? null;
  diff.starsTo = now.stats.atualizadoEm ?? null;
  const was = new Map((before.catalog.itens ?? []).map((item) => [item.id, item]));
  const is = new Map((now.catalog.itens ?? []).map((item) => [item.id, item]));
  for (const entry of compareCatalogs(before.catalog, now.catalog, "")) {
    const { id, name } = entry;
    if (entry.kind === "added") diff.itemsIn.push({ id, name, seal: effectiveLevel(is.get(id).seg) });
    else if (entry.kind === "removed") diff.itemsOut.push({ id, name });
    else if (entry.kind === "updated" && entry.changes.seal) diff.seals.push({ id, name, from: entry.changes.seal.from, to: entry.changes.seal.to });
    else if (entry.kind === "stalled" && entry.reason === "archived") diff.archived.push({ id, name });
  }
  // A finding is news once per item, whatever the number of files it was found in. Only for an item of both sides.
  for (const item of [...is.values()].sort(byId)) {
    if (!was.has(item.id)) continue;
    const had = new Set((was.get(item.id).seg?.achados ?? []).map((a) => a.id));
    const fresh = new Map();
    for (const a of item.seg?.achados ?? []) if (NEWS.has(a.nivel) && !had.has(a.id) && !fresh.has(a.id)) fresh.set(a.id, a.nivel);
    for (const [finding, level] of [...fresh].sort(([a], [b]) => (a < b ? -1 : 1))) diff.findings.push({ id: item.id, name: item.name, finding, level });
  }
  const packsWere = new Map((before.catalog.pacotes ?? []).map((p) => [p.id, p]));
  const packsAre = new Map((now.catalog.pacotes ?? []).map((p) => [p.id, p]));
  diff.packsIn = [...packsAre.values()].filter((p) => !packsWere.has(p.id)).map(({ id, name }) => ({ id, name })).sort(byId);
  diff.packsOut = [...packsWere.values()].filter((p) => !packsAre.has(p.id)).map(({ id, name }) => ({ id, name })).sort(byId);
  // One line per repository of today's catalog, and only with a count of stars on both sides.
  for (const repo of new Set([...is.values()].map((item) => item.repo))) {
    const old = before.stats.repos?.[repo]?.estrelas;
    const total = now.stats.repos?.[repo]?.estrelas;
    if (Number.isInteger(old) && Number.isInteger(total) && total > old) diff.rising.push({ repo, gain: total - old, total });
  }
  diff.rising.sort((a, b) => b.gain - a.gain || (a.repo < b.repo ? -1 : 1));
  diff.rising = diff.rising.slice(0, RISING);
  return diff;
}

const dotted = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
const link = (name, address) => `[${String(name).replace(/[[\]\\]/g, "\\$&")}](${address})`;
const seal = (level) => SEAL[level] ?? level;
/** `2026-12-09` as `09/12/2026`; anything else as it came. */
const day = (date) => String(date).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");

/** The three sections as text (R2 to R5). `site` is the address of the site, with no slash at the end. */
export function sections(diff, site) {
  const itemLink = ({ id, name }) => link(name, `${site}/items/${id}`);
  const security = [];
  if (diff.seals.length) security.push("Selos que mudaram:", "", ...diff.seals.map((s) => `- ${itemLink(s)}: de ${seal(s.from)} para ${seal(s.to)}`));
  if (diff.findings.length) security.push(...(security.length ? [""] : []), "Pontos novos de atenção ou risco:", "", ...diff.findings.map((f) => `- ${itemLink(f)}: \`${f.finding}\` (${seal(f.level)})`));
  if (!security.length) security.push("Nenhum selo mudou e nenhum ponto novo de atenção ou risco apareceu nesta semana.");
  const changed = [
    ...diff.itemsIn.map((i) => `- Entrou: ${itemLink(i)}, selo ${seal(i.seal)}`),
    ...diff.itemsOut.map((i) => `- Saiu: ${i.name}`),
    ...diff.packsIn.map((p) => `- Pack novo: ${link(p.name, `${site}/packs/${p.id}`)}`),
    ...diff.packsOut.map((p) => `- Pack que saiu: ${p.name}`),
    ...diff.archived.map((i) => `- Arquivado: ${itemLink(i)}`),
  ];
  if (!changed.length) changed.push("Nenhum item ou pack entrou ou saiu e nenhum projeto foi arquivado nesta semana.");
  const rising = diff.rising.map((r, i) => `${i + 1}. ${link(r.repo, `https://github.com/${r.repo}`)}: +${dotted(r.gain)} ${r.gain === 1 ? "estrela" : "estrelas"}, ${dotted(r.total)} no total`);
  if (!rising.length) rising.push("Nenhum projeto do catálogo ganhou estrelas nesta semana.");
  else if (diff.starsFrom && diff.starsTo) rising.unshift(`Estrelas ganhas de ${day(diff.starsFrom)} a ${day(diff.starsTo)}:`, "");
  return `${[HEADINGS[0], "", ...security, "", HEADINGS[1], "", ...changed, "", HEADINGS[2], "", ...rising].join("\n")}\n`;
}

/**
 * The file of a week. Without one: the header and the sections. With one: only the sections are replaced, from
 * "## Segurança" to the first other `## ` heading after it; the header and the rest stay (R7). Null when the file is
 * published: it is not rewritten.
 */
export function draft(existing, week, generated) {
  if (existing == null) return `---\nweek: ${week}\ntitle:\ntitleEn:\npublished: false\n---\n\n${generated}`;
  const text = existing.replace(/\r\n/g, "\n");
  const header = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (header && /^published:[ \t]*true[ \t]*$/m.test(header[1])) return null;
  const lines = text.split("\n");
  const start = lines.indexOf(HEADINGS[0]);
  if (start === -1) return `${text.trimEnd()}\n\n${generated}`;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].startsWith("## ") && !HEADINGS.includes(lines[i])) {
      end = i;
      break;
    }
  }
  const after = lines.slice(end).join("\n");
  return `${lines.slice(0, start).join("\n")}${start ? "\n" : ""}${generated}${after ? `\n${after}` : ""}`;
}

const REQUIRED = ["catalogo.json", "estatisticas.json", "config.json"];

/**
 * One side: the public catalog built from the five data files, and its stats. `read(name)` gives the text of a file of
 * `data/`, or null when it is not there. The catalog, the stats and the config must be there; the security files may
 * be missing, and then there is no security record (R6).
 */
function load(read, where) {
  const data = {};
  for (const name of [...REQUIRED, "seguranca.json", "seguranca-revisao.json"]) {
    try {
      const text = read(name);
      if (text === null && REQUIRED.includes(name)) throw new Error("not there");
      data[name] = text === null ? null : JSON.parse(text);
    } catch {
      throw new Error(`data/${name} of ${where} cannot be read`);
    }
  }
  const estatisticas = data["estatisticas.json"];
  const catalog = buildPublicCatalog({
    catalogo: data["catalogo.json"],
    estatisticas,
    config: data["config.json"],
    seguranca: data["seguranca.json"] ?? { conteudo: {} },
    revisao: data["seguranca-revisao.json"] ?? {},
  });
  return { catalog, stats: estatisticas, config: data["config.json"] };
}

/** The text of a file, or null when it does not exist. Any other error is thrown. */
function textOf(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

const gitIn = (root) => (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

/** Exit code: 0 the draft is written, or it is published and was left alone; 1 nothing was written, with the reason. */
export function main({ root = ROOT, now = new Date(), out = console.log, git = gitIn(root) } = {}) {
  const week = isoWeek(now);
  const name = `${FOLDER}/${week}.md`;
  let diff;
  let generated;
  try {
    const today = load((file) => textOf(join(root, "data", file)), "today");
    const site = String(today.config?.marca?.url ?? "").replace(/\/+$/, "");
    if (!site.startsWith("https://")) throw new Error("data/config.json has no https address in `marca.url`");
    let commit;
    try {
      commit = git(["rev-list", "-1", `--before=${new Date(now.getTime() - 7 * DAY).toISOString().slice(0, 19)}Z`, "HEAD"]).trim();
    } catch {
      throw new Error("git could not read the history");
    }
    if (!commit) throw new Error("no commit made at least 7 days ago");
    const old = (file) => {
      try {
        return git(["show", `${commit}:data/${file}`]);
      } catch {
        return null;
      }
    };
    diff = compare(load(old, `the commit ${commit.slice(0, 9)}`), today);
    generated = sections(diff, site);
  } catch (e) {
    out(`newsletter: ${e.message}. Nothing written.`);
    return 1;
  }
  const path = join(root, name);
  const text = draft(textOf(path), week, generated);
  if (text === null) {
    out(`newsletter: ${name} is published. Nothing written.`);
    return 0;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  const changes = diff.itemsIn.length + diff.itemsOut.length + diff.packsIn.length + diff.packsOut.length + diff.archived.length;
  out(`newsletter: ${week} written to ${name} (security ${diff.seals.length + diff.findings.length}, changes ${changes}, rising ${diff.rising.length}).`);
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = main();
