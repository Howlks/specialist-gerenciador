#!/usr/bin/env node
// The weekly health report (docs/specs/operations/health-report.md): what was left behind, in one issue. The robots
// failing, the branches older than 14 days with no open pull request, the pull requests open for more than 7 days and
// the specs with the partial status. It reads GitHub and the checkout, writes only that issue and its label, and uses
// only Node.
//
// Usage: node scripts/health.mjs [--print]      --print: the body on the screen, nothing written
// The "Repository health" workflow runs it with GITHUB_TOKEN and GITHUB_REPOSITORY.
// Exit: 0 done, 1 GitHub refused or docs/specs is missing.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureLabel, github, openWithLabel } from "./github.mjs";
import { isMain } from "./is-main.mjs";
import { ROBOT_LABEL } from "./robot-watch.mjs";

export const HEALTH_LABEL = "health";
export const HEALTH_TITLE = "Repository health · Saúde do repositório";
/** A branch with no open pull request is forgotten after 14 days; a pull request has waited too long after 7. */
export const BRANCH_DAYS = 14;
export const PULL_DAYS = 7;
/** Items shown in a section: the rest is counted, so the body stays far from GitHub's 65,536 characters. */
export const MAX_ITEMS = 50;
const MAX_TITLE = 200;
const DAY = 86_400_000;
const SPECS = "docs/specs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The published site: a robot writes it, nobody works on it. */
const NOT_WORK = new Set(["gh-pages"]);

/** A title or a name from GitHub on one line, cut, inside a code span: a mention or a link in it does nothing. */
const code = (text) => `\`${String(text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TITLE).replaceAll("`", "'")}\``;
const oneLine = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);
/** Whole days, rounded down. */
const daysSince = (now, iso) => Math.floor((now - Date.parse(iso)) / DAY);
/** More than that many days; a date GitHub did not give is never old. */
const olderThan = (now, iso, days) => now - Date.parse(iso) > days * DAY;
const urlPath = (path) => String(path).split("/").map(encodeURIComponent).join("/");

/** The specs whose first status line says partial, by path, with their first heading (R5). */
export function partialSpecs(root = ROOT) {
  const dir = join(root, SPECS);
  let entries;
  try {
    entries = readdirSync(dir, { recursive: true, withFileTypes: true });
  } catch {
    throw new Error(`${SPECS} is missing in ${root}: run it from the root of the repository.`);
  }
  const specs = [];
  const names = entries.filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => relative(dir, join(e.parentPath, e.name)).replaceAll("\\", "/"));
  for (const name of names.sort()) {
    const lines = readFileSync(join(dir, name), "utf8").split(/\r?\n/);
    const status = lines.find((l) => l.startsWith("> Status:"));
    if (!status || !/^> Status: partial(\s|$)/.test(status)) continue;
    const path = `${SPECS}/${name}`;
    const heading = lines.find((l) => l.startsWith("# "));
    specs.push({ path, title: heading ? heading.slice(2).trim() : path });
  }
  return specs;
}

/** The four lists (R2 to R5, R7). The specs are read first: a wrong folder fails before any request. */
export async function gather(gh, { now = Date.now(), root = ROOT } = {}) {
  const partial = partialSpecs(root);
  const repo = (await gh.repository()) ?? {};
  const site = String(repo.html_url ?? "");
  const main = String(repo.default_branch ?? "");
  const robots = (await openWithLabel(gh, ROBOT_LABEL)).sort((a, b) => a.number - b.number).map((i) => ({ number: i.number, title: i.title, url: i.html_url }));
  const open = await gh.openPulls();
  // A pull request from a fork may have a head with the same name as a branch here: only this repository's count.
  const heads = new Set(open.filter((p) => p.head?.repo?.full_name && p.head.repo.full_name === repo.full_name).map((p) => p.head.ref));
  const branches = [];
  for (const b of await gh.branches()) {
    if (b.name === main || NOT_WORK.has(b.name) || heads.has(b.name)) continue;
    const date = (await gh.commit(b.commit?.sha))?.commit?.committer?.date;
    if (!date || !olderThan(now, date, BRANCH_DAYS)) continue;
    branches.push({ name: b.name, days: daysSince(now, date), url: `${site}/tree/${urlPath(b.name)}`, at: Date.parse(date) });
  }
  const pulls = open
    .filter((p) => olderThan(now, p.created_at, PULL_DAYS))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.number - b.number)
    .map((p) => ({ number: p.number, title: p.title, days: daysSince(now, p.created_at), draft: Boolean(p.draft), url: p.html_url }));
  return {
    date: new Date(now).toISOString().slice(0, 10),
    robots,
    branches: branches.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name)).map(({ at, ...b }) => b),
    pulls,
    specs: partial.map((s) => ({ ...s, url: `${site}/blob/${urlPath(main)}/${urlPath(s.path)}` })),
  };
}

const SECTIONS = [
  ["robots", "Robots failing · Robôs falhando", (i) => `[issue ${i.number}](${i.url}): ${code(i.title)}`],
  [
    "branches",
    `Branches older than ${BRANCH_DAYS} days with no open pull request · Branches com mais de ${BRANCH_DAYS} dias sem pull request aberto`,
    (b) => `[${code(b.name)}](${b.url}): ${b.days} days · dias`,
  ],
  [
    "pulls",
    `Pull requests open for more than ${PULL_DAYS} days · Pull requests abertos há mais de ${PULL_DAYS} dias`,
    (p) => `[pull ${p.number}](${p.url}): ${code(p.title)} · ${p.days} days · dias${p.draft ? " · draft · rascunho" : ""}`,
  ],
  // The specs come from the checkout, reviewed like any code: their titles are written as they are.
  ["specs", "Specs with the partial status · Specs com o status partial", (s) => `[${code(s.path)}](${s.url}): ${oneLine(s.title)}`],
];

/** The body of the issue, English first (R1, R6). */
export function reportBody(lists) {
  const out = [
    `Week of ${lists.date} · Semana de ${lists.date}`,
    "",
    'What was left behind, rewritten every Monday by the "Repository health" robot. It closes by itself when the four lists are empty.',
    "",
    'O que ficou para trás, reescrito toda segunda pelo robô "Saúde do repositório". Fecha sozinha quando as quatro listas ficam vazias.',
  ];
  for (const [key, heading, line] of SECTIONS) {
    const items = lists[key] ?? [];
    out.push("", `## ${heading} (${items.length})`, "");
    if (!items.length) out.push("None · Nenhum.");
    for (const item of items.slice(0, MAX_ITEMS)) out.push(`- ${line(item)}`);
    if (items.length > MAX_ITEMS) out.push(`- and ${items.length - MAX_ITEMS} more · e mais ${items.length - MAX_ITEMS}`);
  }
  return out.join("\n");
}

export const isEmpty = (lists) => SECTIONS.every(([key]) => !(lists[key] ?? []).length);

const ALL_CLEAR = "The four lists are empty. · As quatro listas estão vazias.";
const replacedBy = (n) => `Replaced by #${n}, the one this robot keeps. · Substituída pela #${n}, a que este robô mantém.`;

/** Opens, rewrites or closes the one issue (R8). Returns { action: "opened" | "updated" | "closed" | "none", issue }. */
export async function keep(gh, { body, empty }) {
  if (!empty) await ensureLabel(gh, HEALTH_LABEL);
  const mine = (await openWithLabel(gh, HEALTH_LABEL)).filter((i) => i.title === HEALTH_TITLE).sort((a, b) => a.number - b.number);
  if (empty) {
    for (const i of mine) {
      await gh.comment(i.number, ALL_CLEAR);
      await gh.updateIssue(i.number, { state: "closed", state_reason: "completed" });
    }
    return mine.length ? { action: "closed", issue: mine[0].number } : { action: "none", issue: null };
  }
  if (!mine.length) return { action: "opened", issue: (await gh.createIssue({ title: HEALTH_TITLE, body, labels: [HEALTH_LABEL] })).number };
  const [kept, ...others] = mine;
  await gh.updateIssue(kept.number, { body });
  for (const i of others) {
    await gh.comment(i.number, replacedBy(kept.number));
    await gh.updateIssue(i.number, { state: "closed", state_reason: "not_planned" });
  }
  return { action: "updated", issue: kept.number };
}

const SAID = { opened: "Opened issue", updated: "Rewrote issue", closed: "Closed issue", none: "Nothing to report and no issue open" };

/** The command (R9): 0 done, 1 GitHub refused or the specs folder is missing. */
export async function main(argv = process.argv.slice(2), env = process.env, io = {}) {
  const log = io.log ?? console.log;
  const gh = github({ token: env.GITHUB_TOKEN || env.GH_TOKEN || "", ...(env.GITHUB_REPOSITORY ? { repo: env.GITHUB_REPOSITORY } : {}), ...(io.fetchFn ? { fetchFn: io.fetchFn } : {}) });
  try {
    const lists = await gather(gh, { now: io.now ?? Date.now(), root: io.root ?? ROOT });
    const body = reportBody(lists);
    if (argv.includes("--print")) {
      log(body);
      return 0;
    }
    const { action, issue } = await keep(gh, { body, empty: isEmpty(lists) });
    const counts = `${lists.robots.length} robots failing, ${lists.branches.length} branches, ${lists.pulls.length} pull requests, ${lists.specs.length} specs`;
    log(`${SAID[action]}${issue ? ` #${issue}` : ""}: ${counts}.`);
    return 0;
  } catch (error) {
    log(error.message);
    return 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main();