#!/usr/bin/env node
// The project's public numbers, one line a week, in data/numbers.json
// (docs/specs/operations/numbers-dashboard.md R1 to R7). The Action "Numbers dashboard" runs it every Monday.
// It uses only Node, so the Action installs nothing. Nothing here comes from anyone's computer.
//
// Usage:
//   node scripts/numbers.mjs   reads npm and GitHub, then adds or replaces the line of this week
import { readFileSync, writeFileSync } from "node:fs";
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
/** A longer wait is not waited: the job has 10 minutes, and one slow source must not cost the other numbers. */
const MAX_WAIT = 60_000;
/** How long one request waits for its answer. */
const TIMEOUT = 30_000;
/** 5,000 Releases: past that the sum would be cut short, so the number is not given. */
const MAX_PAGES = 50;
const DAY = 86_400_000;
const WEEK = /^\d{4}-W\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The numbers of a line. Each one is a whole number of 0 or more, or null. */
const NUMBERS = ["npm", "releases", "releasesThisWeek", "stars", "forks", "openIssues", "packsSubmitted", "packsApproved", "items", "packs"];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const whole = (value) => Number.isInteger(value) && value >= 0;

/** The ISO week of a date in UTC, as `2026-W50`. A week belongs to the year of its Thursday. */
export function isoWeek(date) {
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const week = Math.ceil(((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** The date of a `YYYY-MM-DD` day in UTC, or null when the text is not a real day. */
function dayOf(at) {
  if (typeof at !== "string" || !DATE.test(at)) return null;
  const date = new Date(`${at}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== at ? null : date;
}

/**
 * A function that reads an address as JSON. An answer 403, 429 or 5xx is tried again, 4 times in all, after
 * `retry-after` or 2 s times the attempt; a wait over 60 s is not waited (R7). The token goes to GitHub only (R6).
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
      const answer = await fetchFn(url, { headers, signal: AbortSignal.timeout(TIMEOUT) });
      if (answer.ok) {
        try {
          return await answer.json();
        } catch {
          throw new Error(`${host} answered something that is not JSON`);
        }
      }
      const again = answer.status === 403 || answer.status === 429 || answer.status >= 500;
      if (!again || attempt === TRIES) throw new Error(`${host} answered ${answer.status}`);
      const asked = Number(answer.headers.get("retry-after")) * 1000;
      const ms = asked > 0 ? asked : 2000 * attempt;
      if (ms > MAX_WAIT) throw new Error(`${host} answered ${answer.status} and asked for a wait of ${Math.round(ms / 1000)} s`);
      await sleep(ms);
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

/** The count of a search. GitHub marks a search it cut short: that count is too low, so it is not given. */
function found(search) {
  if (search?.incomplete_results === true) throw new Error("GitHub cut the search short");
  return search?.total_count;
}

/**
 * The numbers that come from the network (R2, R3), and the ones that did not arrive, each with its reason. A number is
 * null when its source failed or answered out of format (R4).
 */
export async function gather(get, repo) {
  const read = (task) => task().then((value) => ({ value }), (e) => ({ why: e.message }));
  const search = (query) => read(() => get(`${GITHUB}/search/issues?q=${encodeURIComponent(`repo:${repo} ${query}`)}&per_page=1`));
  const [npm, repository, releases, open, packs] = await Promise.all([
    read(() => get(NPM)),
    read(() => get(`${GITHUB}/repos/${repo}`)),
    read(() => releaseDownloads(get, repo)),
    // The repository's own count of open issues adds the pull requests: the search does not.
    search("is:issue is:open"),
    search("is:issue label:pack"),
  ]);
  const failed = [];
  const number = (name, answer, pick) => {
    let why = answer.why ?? "answer out of format";
    if (answer.why === undefined) {
      try {
        const value = pick(answer.value);
        if (whole(value)) return value;
      } catch (e) {
        why = e.message;
      }
    }
    failed.push({ name, why });
    return null;
  };
  const numbers = {
    npm: number("npm", npm, (a) => a?.downloads),
    releases: number("releases", releases, (a) => a),
    stars: number("stars", repository, (a) => a?.stargazers_count),
    forks: number("forks", repository, (a) => a?.forks_count),
    openIssues: number("open issues", open, found),
    packsSubmitted: number("packs submitted", packs, found),
  };
  return { numbers, failed };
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

/** The stored file, checked line by line. Throws with what is wrong (R5). */
export function parseFile(text) {
  const data = JSON.parse(text);
  if (data?.version !== 1) throw new Error("version is not 1");
  if (!Array.isArray(data.weeks)) throw new Error("no list in `weeks`");
  const seen = new Set();
  for (const line of data.weeks) {
    const week = line?.week;
    if (typeof week !== "string" || !WEEK.test(week)) throw new Error("a line with no ISO week");
    const day = dayOf(line.at);
    if (!day || isoWeek(day) !== week) throw new Error(`the day of ${week} is not a day of that week`);
    if (seen.has(week)) throw new Error(`${week} has two lines`);
    seen.add(week);
    for (const key of NUMBERS) if (line[key] !== null && !whole(line[key])) throw new Error(`\`${key}\` of ${week} is neither a whole number nor null`);
  }
  return data;
}

/**
 * The file with the line of a week added, or put in place of the line that week had. A number this run did not get
 * keeps the one the same week already had; the number of another week is never repeated (R4, R5). Oldest first, 104
 * weeks at most (R5). `releasesThisWeek` is the total minus the one of the week right before; null without that week,
 * without a number on either side, and when the total went down (R2).
 */
export function addWeek(data, line) {
  const had = data.weeks.find((w) => w.week === line.week);
  const kept = (key) => line[key] ?? had?.[key] ?? null;
  const releases = kept("releases");
  const before = isoWeek(new Date(Date.parse(`${line.at}T00:00:00Z`) - 7 * DAY));
  const previous = data.weeks.find((w) => w.week === before)?.releases;
  const gained = Number.isInteger(releases) && Number.isInteger(previous) && releases >= previous ? releases - previous : null;
  const written = {
    week: line.week,
    at: line.at,
    npm: kept("npm"),
    releases,
    releasesThisWeek: gained,
    stars: kept("stars"),
    forks: kept("forks"),
    openIssues: kept("openIssues"),
    packsSubmitted: kept("packsSubmitted"),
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
  // Read without asking first whether it is there: the first run has no file, and that is the only error let through.
  let text = null;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    if (e.code !== "ENOENT") {
      out(`numbers: ${FILE} cannot be read (${e.message}). Nothing written.`);
      return 1;
    }
  }
  if (text !== null) {
    try {
      data = parseFile(text);
    } catch (e) {
      out(`numbers: ${FILE} is not in the format (${e.message}). Nothing written: fix or delete the file.`);
      return 1;
    }
  }
  const get = reader({ token: env.GITHUB_TOKEN || env.GH_TOKEN || "", fetchFn, sleep });
  const { numbers, failed } = await gather(get, env.GITHUB_REPOSITORY || DEFAULT_REPO);
  for (const { name, why } of failed) out(`numbers: no number for ${name} (${why}).`);
  if (Object.values(numbers).every((value) => value === null)) {
    out("numbers: no source answered (npm and GitHub). Nothing written. Run it again later.");
    return 1;
  }
  const week = isoWeek(now);
  const next = addWeek(data, { week, at: now.toISOString().slice(0, 10), ...numbers, ...local });
  const written = next.weeks.find((w) => w.week === week);
  if (!written) {
    out(`numbers: ${week} is older than the ${MAX_WEEKS} weeks the file keeps. Nothing written.`);
    return 1;
  }
  writeFileSync(path, serialize(next));
  const show = (value) => value ?? "no answer";
  out(
    `numbers: ${week} written to ${FILE} (npm ${show(written.npm)}, releases ${show(written.releases)}, stars ${show(written.stars)}, forks ${show(written.forks)}, ` +
      `open issues ${show(written.openIssues)}, packs submitted ${show(written.packsSubmitted)}).`,
  );
  return 0;
}

if (isMain(import.meta.url)) process.exitCode = await main();
