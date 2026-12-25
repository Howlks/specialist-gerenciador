#!/usr/bin/env node
// The newsletter draft of the week (docs/specs/operations/weekly-newsletter.md R1 to R7 and R14): what changed between
// the public catalog of an older commit and today's, as fixed-template text. No AI and no network. The older commit is
// the one the draft before names or, without one, the last commit made at least 7 days ago.
// A person reviews the file, completes it and sets `published: true`; nothing here publishes, and a file a person
// changed or published is never written again.
// The Action "Weekly newsletter" runs it every Friday (R8).
//
// Usage:
//   node scripts/newsletter.mjs   writes data/newsletter/<week>.md, unless a person worked on it
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NEWSLETTER_WEEK_RE, newsletterWithCommit, newsletterWithRobot, readNewsletter } from "../packages/core/src/newsletter.ts";
import { sealWords } from "../apps/web/src/lib/i18n/texts/security.ts";
import { compareCatalogs, sealOf } from "./changes.mjs";
import { isMain } from "./is-main.mjs";
import { isoWeek } from "./numbers.mjs";
import { buildPublicCatalog } from "./public-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FOLDER = "data/newsletter";
/** The five data files each side is built from. */
const FILES = ["catalog.json", "stats.json", "config.json", "security.json", "security-review.json"];
/** The same five, as git names them from the root. */
const PATHS = FILES.map((file) => `data/${file}`);
const DAY = 86_400_000;
/** How many repositories "Em alta" lists. */
const RISING = 8;
/** The generated sections, in their order. */
const HEADINGS = ["## Segurança", "## O que mudou", "## Em alta"];
/** The findings that are news, the ones a visitor is warned about, and which one is worse. */
const RANK = { warning: 1, risk: 2 };
const LEVEL = { warning: "atenção", risk: "risco" };
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The worst news level of each finding id of an item: 1 `warning`, 2 `risk`. A finding of level info is not there. */
function worst(findings) {
  const levels = new Map();
  for (const a of findings ?? []) if ((RANK[a.level] ?? 0) > (levels.get(a.id) ?? 0)) levels.set(a.id, RANK[a.level]);
  return levels;
}

/**
 * What changed between two sides, each `{ catalog, stats }`: a public catalog with its seals and the stats of its
 * repositories. Seals, items in and out and the archived come from the comparison the changes feed uses (R3, R4).
 */
export function compare(before, now) {
  const diff = { seals: [], findings: [], itemsIn: [], itemsOut: [], packsIn: [], packsOut: [], archived: [], rising: [] };
  // The days the two counts of stars are from: a week apart only when "Update catalog" ran in both weeks.
  diff.starsFrom = before.stats.updatedAt ?? null;
  diff.starsTo = now.stats.updatedAt ?? null;
  const was = new Map((before.catalog.items ?? []).map((item) => [item.id, item]));
  const is = new Map((now.catalog.items ?? []).map((item) => [item.id, item]));
  for (const entry of compareCatalogs(before.catalog, now.catalog, "")) {
    const { id, name } = entry;
    if (entry.kind === "added") diff.itemsIn.push({ id, name, seal: sealOf(is.get(id)) });
    else if (entry.kind === "removed") diff.itemsOut.push({ id, name });
    else if (entry.kind === "updated" && entry.changes.seal) diff.seals.push({ id, name, from: entry.changes.seal.from, to: entry.changes.seal.to });
    else if (entry.kind === "stalled" && entry.reason === "archived") diff.archived.push({ id, name });
  }
  // A finding is news once per item, by its id: when the item did not have it as `warning` or `risk`, or had it as
  // `warning` and now has it as `risk`. Only for an item of both sides.
  for (const item of [...is.values()].sort(byId)) {
    if (!was.has(item.id)) continue;
    const had = worst(was.get(item.id).security?.findings);
    for (const [finding, rank] of [...worst(item.security?.findings)].sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (rank > (had.get(finding) ?? 0)) diff.findings.push({ id: item.id, name: item.name, finding, level: rank === RANK.risk ? "risk" : "warning" });
    }
  }
  const packsWere = new Map((before.catalog.packs ?? []).map((p) => [p.id, p]));
  const packsAre = new Map((now.catalog.packs ?? []).map((p) => [p.id, p]));
  diff.packsIn = [...packsAre.values()].filter((p) => !packsWere.has(p.id)).map(({ id, name }) => ({ id, name })).sort(byId);
  diff.packsOut = [...packsWere.values()].filter((p) => !packsAre.has(p.id)).map(({ id, name }) => ({ id, name })).sort(byId);
  // One line per repository of today's catalog, and only with a count of stars in the stats of both sides.
  for (const repo of new Set([...is.values()].map((item) => item.repo))) {
    const old = before.stats.repos?.[repo]?.stars;
    const total = now.stats.repos?.[repo]?.stars;
    if (Number.isInteger(old) && Number.isInteger(total) && total > old) diff.rising.push({ repo, gain: total - old, total });
  }
  diff.rising.sort((a, b) => b.gain - a.gain || (a.repo < b.repo ? -1 : 1));
  diff.rising = diff.rising.slice(0, RISING);
  return diff;
}

const dotted = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
/** A name from the data as one line of plain text: no line break (it could start a heading) and no live Markdown. */
const plain = (name) => String(name).replace(/\s+/g, " ").trim().replace(/[[\]\\`*_<>]/g, "\\$&");
const link = (name, address) => `[${plain(name)}](${address})`;
/** A value from the data as one part of an address: a `)` would close the link. */
const part = (value) => encodeURIComponent(value).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** A seal in the words the site shows, each in quotes: "Revise antes" e "Código não lido". */
const seal = (marks) => (sealWords(marks, 0).length ? sealWords(marks, 0) : [marks]).map((word) => `"${word}"`).join(" e ");
/** `2026-12-09` as `09/12/2026`; anything else as it came. */
const day = (date) => String(date).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");

/** The three sections as text (R2 to R5). `site` is the address of the site, with no slash at the end. */
export function sections(diff, site) {
  const itemLink = ({ id, name }) => link(name, `${site}/items/${part(id)}`);
  const security = [];
  if (diff.seals.length) security.push("Selos que mudaram:", "", ...diff.seals.map((s) => `- ${itemLink(s)}: de ${seal(s.from)} para ${seal(s.to)}`));
  if (diff.findings.length) {
    security.push(...(security.length ? [""] : []), "Pontos novos de atenção ou risco:", "");
    security.push(...diff.findings.map((f) => `- ${itemLink(f)}: \`${String(f.finding).replace(/[`\s]/g, "")}\` (${LEVEL[f.level]})`));
  }
  if (!security.length) security.push("Nenhum selo mudou e nenhum ponto novo de atenção ou risco apareceu nesta semana.");
  const changed = [
    ...diff.itemsIn.map((i) => `- Entrou: ${itemLink(i)}, selo ${seal(i.seal)}`),
    ...diff.itemsOut.map((i) => `- Saiu: ${plain(i.name)}`),
    ...diff.packsIn.map((p) => `- Pack novo: ${link(p.name, `${site}/packs/${part(p.id)}`)}`),
    ...diff.packsOut.map((p) => `- Pack que saiu: ${plain(p.name)}`),
    ...diff.archived.map((i) => `- Arquivado: ${itemLink(i)}`),
  ];
  if (!changed.length) changed.push("Nenhum item ou pack entrou ou saiu e nenhum projeto foi arquivado nesta semana.");
  const rising = diff.rising.map((r, i) => `${i + 1}. ${link(r.repo, `https://github.com/${String(r.repo).split("/").map(part).join("/")}`)}: +${dotted(r.gain)} ${r.gain === 1 ? "estrela" : "estrelas"}, ${dotted(r.total)} no total`);
  if (!rising.length) rising.push("Nenhum projeto do catálogo ganhou estrelas nesta semana.");
  else if (diff.starsFrom && diff.starsTo) rising.unshift(`Estrelas ganhas de ${day(diff.starsFrom)} a ${day(diff.starsTo)}:`, "");
  return `${[HEADINGS[0], "", ...security, "", HEADINGS[1], "", ...changed, "", HEADINGS[2], "", ...rising].join("\n")}\n`;
}

/** The text as the script compares it: no byte order mark, `\n` line ends. */
const clean = (text) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replace(/\r\n/g, "\n");
/** The mark of a text: the start of the SHA-256 of all of it but the mark's own line. */
const markOf = (text) => createHash("sha256").update(newsletterWithRobot(clean(text), "")).digest("hex").slice(0, 16);
/** The text with its mark in the header, as the last line. */
export const marked = (text) => newsletterWithRobot(clean(text), markOf(text));

/**
 * The file of a week: the header and the sections. Null when the file is there and is not the script's to write (R7):
 * it is published, or it is not, byte for byte but for line ends, what the script wrote (no mark, or a mark that is not
 * the one of the text), so a person worked on it. Throws when the header does not say if it is published: such a file
 * is not touched either.
 */
export function draft(existing, week, generated) {
  if (existing != null && existing.trim()) {
    // The same reading of `published` as the data build of the site, so both agree on what is published (R11).
    const { published, robot } = readNewsletter(existing);
    if (published === null) throw new Error("has no header with `published: false`");
    if (published || robot !== markOf(existing)) return null;
  }
  return `---\nweek: ${week}\ntitle:\ntitleEn:\npublished: false\n---\n\n${generated}`;
}

/**
 * One side: the public catalog built from the five data files, and its stats. `read(name)` gives the text of a file of
 * `data/` and throws when it cannot. Every file must be there: a side without its security record would show every
 * seal as changed (R6).
 */
function load(read, where) {
  const data = {};
  for (const name of FILES) {
    try {
      data[name] = JSON.parse(read(name));
    } catch {
      throw new Error(`data/${name} of ${where} cannot be read`);
    }
  }
  try {
    const catalog = buildPublicCatalog({ catalog: data[FILES[0]], stats: data[FILES[1]], config: data[FILES[2]], security: data[FILES[3]], review: data[FILES[4]] });
    return { catalog, stats: data[FILES[1]], config: data[FILES[2]] };
  } catch (e) {
    throw new Error(`the data of ${where} does not build a catalog (${e.message})`);
  }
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

/**
 * The file of the newest week before this one, published or not, and what its header names as its commit, as typed:
 * "" when it names nothing, or cannot be read (the entry, or its header). Null without such a file (R14).
 */
function before(root, week) {
  let names;
  try {
    names = readdirSync(join(root, FOLDER));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
  const weeks = names.filter((name) => name.endsWith(".md") && NEWSLETTER_WEEK_RE.test(name.slice(0, -3)) && name.slice(0, -3) < week);
  if (!weeks.length) return null;
  // The newest one, whatever the order the folder is listed in.
  const name = `${FOLDER}/${weeks.reduce((a, b) => (a > b ? a : b))}`;
  let read = { commit: "", problem: "not read" };
  try {
    read = readNewsletter(readFileSync(join(root, name), "utf8"));
  } catch {
    // An entry that is not a file a run can read names no commit.
  }
  return { name, commit: read.problem ? "" : read.commit };
}

/**
 * The commit today's side is: the newest one of the branch's own line that changed one of the five data files, which
 * are the same in every commit after it. "" when the folder has a change of its own in one of them, staged or not, or
 * one of them git does not track (listed whatever the person's git is set to list): then today's side is no commit
 * (R14).
 */
function dataCommit(git) {
  if (git(["--no-optional-locks", "status", "--porcelain", "--untracked-files=normal", "--", ...PATHS]).trim()) return "";
  return git(["rev-list", "-1", "--first-parent", "HEAD", "--", ...PATHS]).trim();
}

/**
 * The path each data file had at `commit`, for the files renamed since then: the renames of each commit after it, as
 * git's rename detection finds them commit by commit, chained oldest first. A `git mv` commit is an exact rename, so a
 * data file moved that way keeps its history however much it changed later (english-names R17). Maps the path of today
 * to the path of then.
 */
/**
 * `commit` itself when its catalog has the English envelope (`items`) and English values (the `levels` map of
 * english-names R23), its stats the English keys (`updatedAt`, and a repository with `stars` or none), its security
 * record the English keys (`repos`, and a record with `findings` or `checkedAt` or none) and its config the English
 * keys (`brand`, R24);
 * otherwise the first commit after it, on this branch's
 * own line, that has all of them (weekly-newsletter R6). Without one, `commit`.
 */
function sinceEnglishKeys(git, commit) {
  const english = (c) => {
    try {
      const names = namesAt(git, c);
      const read = (file) => JSON.parse(git(["show", `${c}:./${names.get(file) ?? file}`]));
      const stats = read("data/stats.json");
      const security = read("data/security.json");
      const repos = Object.values(stats.repos ?? {});
      const records = Object.values(security.repos ?? {});
      const catalog = read("data/catalog.json");
      const config = read("data/config.json");
      return (
        Array.isArray(catalog.items) &&
        !!config.brand &&
        typeof config.brand === "object" &&
        !!catalog.levels &&
        typeof catalog.levels === "object" &&
        typeof stats.updatedAt === "string" &&
        !!security.repos &&
        typeof security.repos === "object" &&
        (!repos.length || repos.some((r) => Number.isInteger(r?.stars))) &&
        (!records.length || records.some((r) => Array.isArray(r?.findings) || typeof r?.checkedAt === "string"))
      );
    } catch {
      return false;
    }
  };
  if (english(commit)) return commit;
  const later = git(["rev-list", "--reverse", "--first-parent", `${commit}..HEAD`]).split("\n").filter(Boolean);
  return later.find(english) ?? commit;
}

function namesAt(git, commit) {
  const names = new Map();
  for (const line of git(["log", "--reverse", "--format=", "--name-status", "-M", "--diff-filter=R", `${commit}..HEAD`, "--", "data/"]).split("\n")) {
    const [status, from, to] = line.trim().split("\t");
    if (!status?.startsWith("R") || !from || !to) continue;
    const then = names.get(from) ?? from;
    names.delete(from);
    names.set(to, then);
  }
  return names;
}

/** Exit code: 0 the draft is written, or it is a person's and was left alone; 1 nothing was written, with the reason. */
export function main({ root = ROOT, now = new Date(), out = console.log, git = gitIn(root) } = {}) {
  const week = isoWeek(now);
  const name = `${FOLDER}/${week}.md`;
  try {
    const today = load((file) => readFileSync(join(root, "data", file), "utf8"), "today");
    const site = String(today.config?.brand?.url ?? "").replace(/\/+$/, "");
    if (!site.startsWith("https://")) throw new Error("data/config.json of today has no https address in `brand.url`");
    // The branch's own line only: a commit of a branch merged later is older than its merge, and is not what the
    // branch had that day. What the draft before names counts when it is one of the ids of that line, written in full:
    // nothing else read from a file reaches git as a commit. Without it, 7 days back.
    const last = before(root, week);
    let commit;
    let named = false;
    let mine;
    let at = new Map();
    try {
      named = Boolean(last?.commit) && git(["rev-list", "--first-parent", "HEAD"]).split("\n").includes(last.commit);
      commit = named ? last.commit : git(["rev-list", "-1", "--first-parent", `--before=${new Date(now.getTime() - 7 * DAY).toISOString().slice(0, 19)}Z`, "HEAD"]).trim();
      mine = dataCommit(git);
      if (commit) at = namesAt(git, commit);
    } catch {
      throw new Error("git could not read the history");
    }
    if (!commit) throw new Error("no commit made at least 7 days ago");
    // A catalog from before the English envelope (english-names R18) has no `items`, stats from before R21 no `stars`,
    // a security record from before R22 no `findings`, a catalog from before R23 no `levels` (its seal levels are
    // the Portuguese ones), and a config from before R24 no `brand` (it builds no catalog): compare from the first commit of this line that has all of them, so a renamed key or value
    // never makes every item and pack read as new, nor every seal or finding as changed.
    commit = sinceEnglishKeys(git, commit);
    at = namesAt(git, commit);
    const short = commit.slice(0, 9);
    const diff = compare(load((file) => git(["show", `${commit}:./${at.get(`data/${file}`) ?? `data/${file}`}`]), `the commit ${short}`), today);
    const path = join(root, name);
    const existing = textOf(path);
    let text;
    try {
      text = draft(existing, week, sections(diff, site));
    } catch (e) {
      throw new Error(`${name} ${e.message}`);
    }
    if (text === null) {
      out(`newsletter: ${name} ${readNewsletter(existing).published ? "is published" : "has the work of a person"}. Nothing written.`);
      return 0;
    }
    const made = git(["show", "-s", "--format=%cs", commit]).trim();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, marked(newsletterWithCommit(text, mine)));
    const changes = diff.itemsIn.length + diff.itemsOut.length + diff.packsIn.length + diff.packsOut.length + diff.archived.length;
    const from = !last ? "" : named ? `, the one ${last.name} names` : `. ${last.name} names no commit of this branch's own line: this is the last one made at least 7 days ago`;
    out(`newsletter: ${week} written to ${name} (security ${diff.seals.length + diff.findings.length}, changes ${changes}, rising ${diff.rising.length}), against the commit ${short} of ${made}${from}.`);
    return 0;
  } catch (e) {
    out(`newsletter: ${e.message}. Nothing written.`);
    return 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = main();
