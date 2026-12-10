#!/usr/bin/env node
// The project's public numbers, one line a week, in data/numbers.json
// (docs/specs/operations/numbers-dashboard.md R1 to R7). The Action "Numbers dashboard" runs it every Monday.
// It uses only Node, so the Action installs nothing. Nothing here comes from anyone's computer.
//
// Usage:
//   node scripts/numbers.mjs   reads npm and GitHub, then adds or replaces the line of this week
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_REPO } from "./github.mjs";
import { isMain } from "./is-main.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FILE = "data/numbers.json";
/** Two years of weeks. */
export const MAX_WEEKS = 104;
const NPM = "https://api.npmjs.org/downloads/point/last-week/specialist-agent";
const GITHUB = "https://api.github.com";
const TRIES = 4;
/** 5,000 Releases: past that the sum would be cut short, so the number is not given. */
const MAX_PAGES = 50;
const DAY = 86_400_000;
const WEEK = /^\d{4}-W\d{2}$/;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The ISO week of a date in UTC, as `2026-W50`. A week belongs to the year of its Thursday. */
export function isoWeek(date) {
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const week = Math.ceil(((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * A function that reads an address as JSON. An answer 403, 429 or 5xx is tried again, 4 times in all, after
 * `retry-after` or 2 s times the attempt (R7). The token goes to GitHub only (R6).
 */
export function reader({ token = "", fetchFn = globalThis.fetch, sleep = wait } = {}) {
  return async function get(url) {
    const host = new URL(url).host;
    const headers = { accept: "application/json", "user-agent": "specialist-agent-numbers" };
    if (host === "api.github.com") {
      headers.accept = "application/vnd.github+json";
      headers["x-github-api-version"] = "2022-11-28";
      if (token) headers.authorization = `Bearer ${token}`;
    }
    for (let attempt = 1; ; attempt++) {
      const answer = await fetchFn(url, { headers });
      if (answer.ok) return answer.json();
      const again = answer.status === 403 || answer.status === 429 || answer.status >= 500;
      if (!again || attempt === TRIES) throw new Error(`${host} answered ${answer.status}`);
      await sleep(Number(answer.headers.get("retry-after")) * 1000 || 2000 * attempt);
    }
  };
}

/** Every download of every file of every Release, read page by page. Throws instead of giving half a sum. */
async function releaseDownloads(get, repo) {
  let total = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const releases = await get(`${GITHUB}/repos/${repo}/releases?per_page=100&page=${page}`);
    if (!Array.isArray(releases)) throw new Error("the Releases are not a list");
    for (const release of releases) {
      if (!Array.isArray(release?.assets)) throw new Error("a Release has no list of files");
      for (const file of release.assets) {
        if (!Number.isInteger(file?.download_count)) throw new Error("a Release file has no count");
        total += file.download_count;
      }
    }
    if (releases.length < 100) return total;
  }
  throw new Error("more Releases than this script reads");
}

const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null);
/** The count of a search. GitHub marks a search it cut short: that count is too low, so it is not given. */
const total = (search) => (search?.incomplete_results === true ? null : count(search?.total_count));
const orNothing = (task) => task().catch(() => undefined);

/**
 * The numbers that come from the network (R2, R3). Each one is null when its source failed or answered out of format;
 * an old value is never repeated (R4).
 */
export async function gather(get, repo) {
  const found = (query) => get(`${GITHUB}/search/issues?q=${encodeURIComponent(`repo:${repo} ${query}`)}&per_page=1`);
  const [npm, repository, releases, open, packs] = await Promise.all([
    orNothing(() => get(NPM)),
    orNothing(() => get(`${GITHUB}/repos/${repo}`)),
    orNothing(() => releaseDownloads(get, repo)),
    // The repository's own count of open issues adds the pull requests: the search does not.
    orNothing(() => found("is:issue is:open")),
    orNothing(() => found("is:issue label:pack")),
  ]);
  return {
    npm: count(npm?.downloads),
    releases: count(releases),
    stars: count(repository?.stargazers_count),
    forks: count(repository?.forks_count),
    openIssues: total(open),
    packsSubmitted: total(packs),
  };
}

/** The counts that come from the repository's own files (R3). Throws naming the file it cannot read. */
function localCounts(root) {
  const size = (path, key) => {
    let data;
    try {
      data = JSON.parse(readFileSync(join(root, path), "utf8"));
    } catch (e) {
      throw new Error(`${path} cannot be read (${e.message})`);
    }
    if (!Array.isArray(data?.[key])) throw new Error(`${path} cannot be read (no list in \`${key}\`)`);
    return data[key].length;
  };
  return { packsApproved: size("data/comunidade.json", "packs"), items: size("data/catalogo.json", "itens"), packs: size("data/catalogo.json", "pacotes") };
}

/** The stored file, checked. Throws with what is wrong (R5). */
export function parseFile(text) {
  const data = JSON.parse(text);
  if (data?.version !== 1) throw new Error("version is not 1");
  if (!Array.isArray(data.weeks)) throw new Error("no list in `weeks`");
  for (const line of data.weeks) if (!WEEK.test(line?.week ?? "")) throw new Error("a line with no ISO week");
  return data;
}

/**
 * The file with the line of a week added, or put in place of the line that week had. Oldest first, 104 weeks at most (R5).
 * `releasesThisWeek` is the total minus the one of the week right before; null without that week, without a number on
 * either side, and when the total went down (R2).
 */
export function addWeek(data, line) {
  const before = isoWeek(new Date(Date.parse(`${line.at}T00:00:00Z`) - 7 * DAY));
  const previous = data.weeks.find((w) => w.week === before)?.releases;
  const gained = Number.isInteger(line.releases) && Number.isInteger(previous) && line.releases >= previous ? line.releases - previous : null;
  const written = {
    week: line.week,
    at: line.at,
    npm: line.npm,
    releases: line.releases,
    releasesThisWeek: gained,
    stars: line.stars,
    forks: line.forks,
    openIssues: line.openIssues,
    packsSubmitted: line.packsSubmitted,
    packsApproved: line.packsApproved,
    items: line.items,
    packs: line.packs,
  };
  const weeks = [...data.weeks.filter((w) => w.week !== line.week), written].sort((a, b) => (a.week < b.week ? -1 : 1));
  return { version: 1, weeks: weeks.slice(-MAX_WEEKS) };
}

/** The file as text: each week on one line, so a new week is one new line in a diff (R1). */
export const serialize = (data) => `{\n "version": 1,\n "weeks": [\n${data.weeks.map((week) => `  ${JSON.stringify(week)}`).join(",\n")}\n ]\n}\n`;

/** Exit code: 0 the week is written; 1 nothing was written, with the reason on one line. */
export async function main({ env = process.env, root = ROOT, fetchFn = globalThis.fetch, now = new Date(), sleep = wait, out = console.log } = {}) {
  const path = join(root, FILE);
  let local;
  let data = { version: 1, weeks: [] };
  try {
    local = localCounts(root);
  } catch (e) {
    out(`numbers: ${e.message}. Nothing written.`);
    return 1;
  }
  if (existsSync(path)) {
    try {
      data = parseFile(readFileSync(path, "utf8"));
    } catch (e) {
      out(`numbers: ${FILE} is not in the format (${e.message}). Nothing written: fix or delete the file.`);
      return 1;
    }
  }
  const get = reader({ token: env.GITHUB_TOKEN || env.GH_TOKEN || "", fetchFn, sleep });
  const net = await gather(get, env.GITHUB_REPOSITORY || DEFAULT_REPO);
  if (Object.values(net).every((value) => value === null)) {
    out("numbers: no source answered (npm and GitHub). Nothing written. Run it again later.");
    return 1;
  }
  const week = isoWeek(now);
  writeFileSync(path, serialize(addWeek(data, { week, at: now.toISOString().slice(0, 10), ...net, ...local })));
  const show = (value) => value ?? "no answer";
  out(
    `numbers: ${week} written to ${FILE} (npm ${show(net.npm)}, releases ${show(net.releases)}, stars ${show(net.stars)}, forks ${show(net.forks)}, ` +
      `open issues ${show(net.openIssues)}, packs submitted ${show(net.packsSubmitted)}).`,
  );
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = await main();
