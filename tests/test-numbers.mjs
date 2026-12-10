// The project's public numbers, one line a week: docs/specs/operations/numbers-dashboard.md R1 to R7.
// The network is made up: every answer comes from the table in `network`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addWeek, isoWeek, main, MAX_WEEKS, reader } from "../scripts/numbers.mjs";

const REPO = "o/r";
const NPM = "https://api.npmjs.org/downloads/point/last-week/specialist-agent";
const REPOSITORY = `https://api.github.com/repos/${REPO}`;
const OPEN = `https://api.github.com/search/issues q=repo:${REPO} is:issue is:open`;
const PACKS = `https://api.github.com/search/issues q=repo:${REPO} is:issue label:pack`;
const RELEASES = `https://api.github.com/repos/${REPO}/releases`;
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });

/** A made-up network. An answer is found by its address (with the search or the page, when there is one). */
function network(changed = {}) {
  const calls = [];
  const answers = {
    [NPM]: () => json({ downloads: 321, package: "specialist-agent" }),
    [REPOSITORY]: () => json({ stargazers_count: 12, forks_count: 3, open_issues_count: 99 }),
    [OPEN]: () => json({ total_count: 4 }),
    [PACKS]: () => json({ total_count: 7 }),
    [`${RELEASES} page=1`]: () => json([{ assets: [{ download_count: 100 }, { download_count: 20 }] }, { assets: [] }, { assets: [{ download_count: 5 }] }]),
    ...changed,
  };
  const fetchFn = async (url, options = {}) => {
    const u = new URL(url);
    const place = `${u.origin}${u.pathname}`;
    const key = u.searchParams.has("q") ? `${place} q=${u.searchParams.get("q")}` : u.searchParams.has("page") ? `${place} page=${u.searchParams.get("page")}` : place;
    calls.push({ key, host: u.host, authorization: options.headers?.authorization ?? null, timed: options.signal instanceof AbortSignal });
    return answers[key] ? answers[key](calls.filter((c) => c.key === key).length) : json({ message: "Not Found" }, 404);
  };
  return { fetchFn, calls };
}

/** A made-up repository folder with the two local files, and what `files` adds or takes away (null). */
function folder(t, files = {}) {
  const root = mkdtempSync(join(tmpdir(), "numbers-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "data"));
  const all = {
    "data/catalogo.json": JSON.stringify({ itens: [{}, {}, {}], pacotes: [{}, {}] }),
    "data/comunidade.json": JSON.stringify({ versao: 1, packs: [{}] }),
    ...files,
  };
  for (const [path, text] of Object.entries(all)) if (text !== null) writeFileSync(join(root, path), text);
  return root;
}

async function run(root, net, { env = {}, now = "2026-12-10T12:00:00Z" } = {}) {
  const lines = [];
  const code = await main({ env: { GITHUB_REPOSITORY: REPO, ...env }, root, fetchFn: net.fetchFn, now: new Date(now), sleep: async () => {}, out: (line) => lines.push(line) });
  return { code, lines };
}

const stored = (root) => readFileSync(join(root, "data/numbers.json"), "utf8");
const FIRST = '{"week":"2026-W50","at":"2026-12-10","npm":321,"releases":125,"releasesThisWeek":null,"stars":12,"forks":3,"openIssues":4,"packsSubmitted":7,"packsApproved":1,"items":3,"packs":2}';
const file = (...weeks) => `{\n "version": 1,\n "weeks": [\n${weeks.map((w) => `  ${w}`).join(",\n")}\n ]\n}\n`;

test("the ISO week, in UTC, at the turn of the year too (R1)", () => {
  const week = (day) => isoWeek(new Date(`${day}T12:00:00Z`));
  assert.equal(week("2026-12-10"), "2026-W50");
  assert.equal(week("2026-01-01"), "2026-W01");
  assert.equal(week("2026-12-31"), "2026-W53");
  assert.equal(week("2027-01-03"), "2026-W53");
  assert.equal(week("2027-01-04"), "2027-W01");
  assert.equal(week("2024-12-30"), "2025-W01");
  assert.equal(week("2023-01-01"), "2022-W52");
  // The day is the one in UTC, whatever the clock of the machine says.
  assert.equal(isoWeek(new Date("2026-12-13T23:59:59Z")), "2026-W50");
  assert.equal(isoWeek(new Date("2026-12-14T00:00:00Z")), "2026-W51");
});

test("a first run writes the whole file, one week on one line (R1 to R3)", async (t) => {
  const root = folder(t);
  const net = network();
  const { code, lines } = await run(root, net);
  assert.equal(code, 0);
  assert.equal(stored(root), file(FIRST));
  assert.deepEqual(lines, ["numbers: 2026-W50 written to data/numbers.json (npm 321, releases 125, stars 12, forks 3, open issues 4, packs submitted 7)."]);
  // One request for each number, and the open issues do not come from the repository's own count, which adds pull requests.
  assert.deepEqual(net.calls.map((c) => c.key).sort(), [NPM, REPOSITORY, `${RELEASES} page=1`, OPEN, PACKS].sort());
  // No request waits for ever.
  assert.ok(net.calls.every((c) => c.timed));
});

test("the week and the day are the ones in UTC, whatever the clock of the machine says (R1)", async (t) => {
  const zone = process.env.TZ;
  t.after(() => (zone === undefined ? delete process.env.TZ : (process.env.TZ = zone)));
  process.env.TZ = "America/Sao_Paulo";
  // 01:30 on Monday in UTC is still Sunday night there: another day and another week.
  const now = "2026-12-14T01:30:00Z";
  assert.equal(new Date(now).getDate(), 13, "the clock of the test is west of UTC");
  const root = folder(t);
  await run(root, network(), { now });
  const [line] = JSON.parse(stored(root)).weeks;
  assert.deepEqual([line.week, line.at], ["2026-W51", "2026-12-14"]);
});

test("without GITHUB_REPOSITORY the product repository is read (R3)", async (t) => {
  const net = network();
  await run(folder(t), net, { env: { GITHUB_REPOSITORY: "" } });
  const product = "https://api.github.com/repos/Howlks/specialist-gerenciador";
  assert.ok(net.calls.some((c) => c.key === product));
  assert.ok(net.calls.some((c) => c.key === `${product}/releases page=1`));
  assert.ok(net.calls.some((c) => c.key === "https://api.github.com/search/issues q=repo:Howlks/specialist-gerenciador is:issue is:open"));
});

test("the token goes to GitHub only, and the script runs without one (R6)", async (t) => {
  const withToken = network();
  assert.equal((await run(folder(t), withToken, { env: { GH_TOKEN: "second", GITHUB_TOKEN: "first" } })).code, 0);
  for (const call of withToken.calls) assert.equal(call.authorization, call.host === "api.github.com" ? "Bearer first" : null, call.key);
  const other = network();
  await run(folder(t), other, { env: { GH_TOKEN: "second" } });
  assert.deepEqual([...new Set(other.calls.map((c) => c.authorization))].sort(), ["Bearer second", null].sort());
  const none = network();
  const root = folder(t);
  assert.equal((await run(root, none)).code, 0);
  assert.ok(none.calls.every((c) => c.authorization === null));
  assert.equal(stored(root), file(FIRST));
});

test("a number that did not arrive is null, and the others stay (R4)", async (t) => {
  const root = folder(t);
  const net = network({
    [NPM]: () => json({ error: "down" }, 500),
    [OPEN]: () => json({ total_count: "many" }),
    [PACKS]: () => new Response("<html>", { status: 200 }),
    [REPOSITORY]: () => json({ stargazers_count: 12 }),
  });
  assert.equal((await run(root, net)).code, 0);
  assert.equal(
    stored(root),
    file('{"week":"2026-W50","at":"2026-12-10","npm":null,"releases":125,"releasesThisWeek":null,"stars":12,"forks":null,"openIssues":null,"packsSubmitted":null,"packsApproved":1,"items":3,"packs":2}'),
  );
});

test("a search that GitHub cut short gives no number (R4)", async (t) => {
  const root = folder(t);
  const net = network({ [OPEN]: () => json({ total_count: 2, incomplete_results: true }), [PACKS]: () => json({ total_count: 7, incomplete_results: false }) });
  const { code, lines } = await run(root, net);
  assert.equal(code, 0);
  assert.equal(stored(root), file(FIRST.replace('"openIssues":4', '"openIssues":null')));
  assert.deepEqual(lines, [
    "numbers: no number for open issues (GitHub cut the search short).",
    "numbers: 2026-W50 written to data/numbers.json (npm 321, releases 125, stars 12, forks 3, open issues no answer, packs submitted 7).",
  ]);
});

test("a number below zero or with a fraction is out of format, and the log names each number and why (R4)", async (t) => {
  const root = folder(t);
  const net = network({
    [NPM]: () => json({ downloads: 1.5 }),
    [REPOSITORY]: () => json({ stargazers_count: -1, forks_count: 3 }),
    [OPEN]: () => new Response("<html>", { status: 200 }),
    [PACKS]: () => json({ message: "Validation Failed" }, 422),
  });
  const { code, lines } = await run(root, net);
  assert.equal(code, 0);
  assert.equal(stored(root), file(FIRST.replace('"npm":321', '"npm":null').replace('"stars":12', '"stars":null').replace('"openIssues":4,"packsSubmitted":7', '"openIssues":null,"packsSubmitted":null')));
  assert.deepEqual(lines, [
    "numbers: no number for npm (answer out of format).",
    "numbers: no number for stars (answer out of format).",
    "numbers: no number for open issues (api.github.com answered something that is not JSON).",
    "numbers: no number for packs submitted (api.github.com answered 422).",
    "numbers: 2026-W50 written to data/numbers.json (npm no answer, releases 125, stars no answer, forks 3, open issues no answer, packs submitted no answer).",
  ]);
});

test("a number that did not arrive keeps the one of the same week, never the one of another week (R4, R5)", async (t) => {
  const root = folder(t);
  await run(root, network());
  // Three days later, still week 50: npm is down and there is one more star. The week keeps the number it already had.
  const down = network({ [NPM]: () => json({}, 500), [REPOSITORY]: () => json({ stargazers_count: 13, forks_count: 3 }) });
  const again = await run(root, down, { now: "2026-12-13T09:00:00Z" });
  const SAME = FIRST.replace('"at":"2026-12-10"', '"at":"2026-12-13"').replace('"stars":12', '"stars":13');
  assert.equal(stored(root), file(SAME));
  assert.deepEqual(again.lines, [
    "numbers: no number for npm (api.npmjs.org answered 500).",
    "numbers: 2026-W50 written to data/numbers.json (npm 321, releases 125, stars 13, forks 3, open issues 4, packs submitted 7).",
  ]);
  // The Monday after is another week: the number of week 50 is not repeated.
  await run(root, down, { now: "2026-12-14T09:00:00Z" });
  assert.equal(
    stored(root),
    file(SAME, '{"week":"2026-W51","at":"2026-12-14","npm":null,"releases":125,"releasesThisWeek":0,"stars":13,"forks":3,"openIssues":4,"packsSubmitted":7,"packsApproved":1,"items":3,"packs":2}'),
  );
});

test("no network source answers: exit 1 and nothing written (R4)", async (t) => {
  const down = () => json({ message: "down" }, 503);
  const net = network({ [NPM]: down, [REPOSITORY]: down, [OPEN]: down, [PACKS]: down, [`${RELEASES} page=1`]: down });
  const empty = folder(t);
  const first = await run(empty, net);
  assert.equal(first.code, 1);
  assert.deepEqual(first.lines, [
    "numbers: no number for npm (api.npmjs.org answered 503).",
    ...["releases", "stars", "forks", "open issues", "packs submitted"].map((name) => `numbers: no number for ${name} (api.github.com answered 503).`),
    "numbers: no source answered (npm and GitHub). Nothing written. Run it again later.",
  ]);
  assert.equal(existsSync(join(empty, "data/numbers.json")), false);
  const kept = folder(t, { "data/numbers.json": file(FIRST) });
  assert.equal((await run(kept, net, { now: "2026-12-17T12:00:00Z" })).code, 1);
  assert.equal(stored(kept), file(FIRST));
});

test("a local file that cannot be read stops the script (R4)", async (t) => {
  const missing = folder(t, { "data/catalogo.json": null });
  const first = await run(missing, network());
  assert.equal(first.code, 1);
  assert.match(first.lines[0], /^numbers: data\/catalogo\.json cannot be read \(.+\)\. Nothing written\.$/);
  assert.equal(existsSync(join(missing, "data/numbers.json")), false);
  const broken = folder(t, { "data/comunidade.json": '{"packs": 3}' });
  const second = await run(broken, network());
  assert.equal(second.code, 1);
  assert.equal(second.lines[0], "numbers: data/comunidade.json cannot be read (no list in `packs`). Nothing written.");
  // The stored file too: only a file that is not there yet is taken as a first run.
  const blocked = folder(t);
  mkdirSync(join(blocked, "data/numbers.json"));
  const third = await run(blocked, network());
  assert.equal(third.code, 1);
  assert.equal(third.lines.length, 1);
  assert.match(third.lines[0], /^numbers: data\/numbers\.json cannot be read \(.+\)\. Nothing written\.$/);
});

test("the same week replaces its line, and a new week goes after it (R5)", async (t) => {
  const root = folder(t);
  await run(root, network());
  // Three days later, still week 50: more downloads, one more star.
  const later = network({ [NPM]: () => json({ downloads: 400 }), [REPOSITORY]: () => json({ stargazers_count: 13, forks_count: 3 }) });
  await run(root, later, { now: "2026-12-13T09:00:00Z" });
  const SAME = FIRST.replace('"at":"2026-12-10","npm":321', '"at":"2026-12-13","npm":400').replace('"stars":12', '"stars":13');
  assert.equal(stored(root), file(SAME));
  // The Monday after: a second line, with the Release downloads of the week.
  const next = network({ [`${RELEASES} page=1`]: () => json([{ assets: [{ download_count: 160 }] }]) });
  await run(root, next, { now: "2026-12-14T09:00:00Z" });
  assert.equal(
    stored(root),
    file(SAME, '{"week":"2026-W51","at":"2026-12-14","npm":321,"releases":160,"releasesThisWeek":35,"stars":12,"forks":3,"openIssues":4,"packsSubmitted":7,"packsApproved":1,"items":3,"packs":2}'),
  );
});

const line = (week, at, releases) => ({ week, at, npm: 1, releases, stars: 1, forks: 0, openIssues: 0, packsSubmitted: 0, packsApproved: 0, items: 3, packs: 2 });

test("the Release downloads of the week: the first line, a gap, a total that went down, a week with no number (R2)", () => {
  let data = addWeek({ version: 1, weeks: [] }, line("2026-W50", "2026-12-10", 125));
  data = addWeek(data, line("2026-W51", "2026-12-14", 160));
  data = addWeek(data, line("2026-W53", "2026-12-28", 300)); // week 52 has no line
  data = addWeek(data, line("2027-W01", "2027-01-04", 290)); // a Release was deleted
  data = addWeek(data, line("2027-W02", "2027-01-11", null)); // GitHub did not answer
  data = addWeek(data, line("2027-W03", "2027-01-18", 400));
  data = addWeek(data, line("2027-W04", "2027-01-25", 400));
  assert.deepEqual(data.weeks.map((w) => [w.week, w.releasesThisWeek]), [
    ["2026-W50", null],
    ["2026-W51", 35],
    ["2026-W53", null],
    ["2027-W01", null],
    ["2027-W02", null],
    ["2027-W03", null],
    ["2027-W04", 0],
  ]);
  // The week right before the first week of a year is the last one of the year before, 52 or 53.
  const turn = addWeek(addWeek({ version: 1, weeks: [] }, line("2026-W53", "2026-12-28", 100)), line("2027-W01", "2027-01-04", 130));
  assert.equal(turn.weeks[1].releasesThisWeek, 30);
  const short = addWeek(addWeek({ version: 1, weeks: [] }, line("2027-W52", "2027-12-27", 100)), line("2028-W01", "2028-01-03", 107));
  assert.equal(short.weeks[1].releasesThisWeek, 7);
  // The keys of a line keep one order, so a new week is one new line in a diff.
  assert.deepEqual(Object.keys(data.weeks[1]), ["week", "at", "npm", "releases", "releasesThisWeek", "stars", "forks", "openIssues", "packsSubmitted", "packsApproved", "items", "packs"]);
  // A week written again is compared with the week before it, not with itself.
  const again = addWeek(data, line("2026-W51", "2026-12-17", 170));
  assert.deepEqual(again.weeks.map((w) => w.week), data.weeks.map((w) => w.week));
  assert.equal(again.weeks[1].releasesThisWeek, 45);
  assert.equal(again.weeks[1].at, "2026-12-17");
});

test("105 weeks become 104, oldest first (R5)", () => {
  assert.equal(MAX_WEEKS, 104);
  let data = { version: 1, weeks: [] };
  const monday = Date.UTC(2025, 0, 6);
  const day = (i) => new Date(monday + i * 7 * 86_400_000);
  // Added newest first: the file is put in order, whatever the order of the runs.
  for (let i = 103; i >= 0; i--) data = addWeek(data, line(isoWeek(day(i)), day(i).toISOString().slice(0, 10), i));
  assert.equal(data.weeks.length, 104);
  assert.equal(data.weeks[0].week, "2025-W02");
  data = addWeek(data, line(isoWeek(day(104)), day(104).toISOString().slice(0, 10), 104));
  assert.equal(data.weeks.length, 104);
  assert.equal(data.weeks[0].week, "2025-W03");
  assert.equal(data.weeks.at(-1).week, isoWeek(day(104)));
  assert.deepEqual(data.weeks.map((w) => w.week), data.weeks.map((w) => w.week).sort());
});

test("a stored file that is not in the format stops the script (R5)", async (t) => {
  for (const [text, why] of [
    ["not json", /^numbers: data\/numbers\.json is not in the format \(.+\)\. Nothing written: fix or delete the file\.$/],
    ['{"version":2,"weeks":[]}', /\(version is not 1\)/],
    ['{"version":1,"weeks":{}}', /\(no list in `weeks`\)/],
    ['{"version":1,"weeks":[{"week":"50","at":"2026-12-10"}]}', /\(a line with no ISO week\)/],
    ['{"version":1,"weeks":[null]}', /\(a line with no ISO week\)/],
    [file(FIRST.replace('"week":"2026-W50"', '"week":["2026-W50"]')), /\(a line with no ISO week\)/],
    [file(FIRST.replace('"at":"2026-12-10"', '"at":"2026-12-20"')), /\(the day of 2026-W50 is not a day of that week\)/],
    [file(FIRST.replace('"at":"2026-12-10"', '"at":"2026-02-31"')), /\(the day of 2026-W50 is not a day of that week\)/],
    [file(FIRST.replace("2026-W50", "2026-W99")), /\(the day of 2026-W99 is not a day of that week\)/],
    [file(FIRST, FIRST), /\(2026-W50 has two lines\)/],
    [file(FIRST.replace('"releases":125', '"releases":-5')), /\(`releases` of 2026-W50 is neither a whole number nor null\)/],
    [file(FIRST.replace('"stars":12', '"stars":"12"')), /\(`stars` of 2026-W50 is neither a whole number nor null\)/],
    [file('{"week":"2026-W50","at":"2026-12-10"}'), /\(`npm` of 2026-W50 is neither a whole number nor null\)/],
  ]) {
    const root = folder(t, { "data/numbers.json": text });
    const { code, lines } = await run(root, network());
    assert.equal(code, 1, text);
    assert.match(lines[0], why);
    assert.equal(stored(root), text);
  }
});

test("a week older than the 104 the file keeps is not written (R5)", async (t) => {
  const monday = Date.UTC(2027, 0, 4);
  const weeks = Array.from({ length: 104 }, (_, i) => {
    const day = new Date(monday + i * 7 * 86_400_000);
    return JSON.stringify({ ...JSON.parse(FIRST), week: isoWeek(day), at: day.toISOString().slice(0, 10) });
  });
  const root = folder(t, { "data/numbers.json": file(...weeks) });
  const { code, lines } = await run(root, network());
  assert.equal(code, 1);
  assert.deepEqual(lines, ["numbers: 2026-W50 is older than the 104 weeks the file keeps. Nothing written."]);
  assert.equal(stored(root), file(...weeks));
});

test("403, 429 and 5xx are tried 4 times, with the wait the answer asks for (R7)", async () => {
  const waits = [];
  const sleep = async (ms) => waits.push(ms);
  // The wait comes from `retry-after`, in seconds.
  const limited = network({ [NPM]: (n) => (n === 1 ? json({}, 429, { "retry-after": "7" }) : json({ downloads: 5 })) });
  assert.deepEqual(await reader({ fetchFn: limited.fetchFn, sleep })(NPM), { downloads: 5 });
  assert.deepEqual(waits.splice(0), [7000]);
  // Without it: 2 s times the attempt. The fourth answer is the last.
  const down = network({ [NPM]: () => json({}, 503) });
  await assert.rejects(reader({ fetchFn: down.fetchFn, sleep })(NPM), /^Error: api\.npmjs\.org answered 503$/);
  assert.equal(down.calls.length, 4);
  assert.deepEqual(waits.splice(0), [2000, 4000, 6000]);
  // A `retry-after` that is not a number of seconds above zero counts as none. One minute is waited; more is not.
  const odd = network({ [NPM]: (n) => (n === 1 ? json({}, 429, { "retry-after": "-5" }) : n === 2 ? json({}, 429, { "retry-after": "60" }) : json({ downloads: 2 })) });
  assert.deepEqual(await reader({ fetchFn: odd.fetchFn, sleep })(NPM), { downloads: 2 });
  assert.deepEqual(waits.splice(0), [2000, 60000]);
  const long = network({ [NPM]: () => json({}, 429, { "retry-after": "900" }) });
  await assert.rejects(reader({ fetchFn: long.fetchFn, sleep })(NPM), /^Error: api\.npmjs\.org answered 429 and asked for a wait of 900 s$/);
  assert.equal(long.calls.length, 1);
  assert.deepEqual(waits, []);
  const refused = network({ [NPM]: (n) => (n < 3 ? json({}, 403) : json({ downloads: 9 })) });
  assert.deepEqual(await reader({ fetchFn: refused.fetchFn, sleep })(NPM), { downloads: 9 });
  assert.deepEqual(waits.splice(0), [2000, 4000]);
  // Another refusal is final, and so is a network that does not connect.
  const gone = network({ [NPM]: () => json({}, 404) });
  await assert.rejects(reader({ fetchFn: gone.fetchFn, sleep })(NPM), /answered 404/);
  assert.equal(gone.calls.length, 1);
  await assert.rejects(reader({ fetchFn: async () => Promise.reject(new TypeError("fetch failed")), sleep })(NPM), /fetch failed/);
  assert.deepEqual(waits, []);
});

test("the Releases are read page by page (R2)", async (t) => {
  const full = Array.from({ length: 100 }, () => ({ assets: [{ download_count: 2 }] }));
  const root = folder(t);
  const net = network({ [`${RELEASES} page=1`]: () => json(full), [`${RELEASES} page=2`]: () => json([{ assets: [{ download_count: 1 }] }]) });
  await run(root, net);
  assert.equal(JSON.parse(stored(root)).weeks[0].releases, 201);
  assert.deepEqual(net.calls.filter((c) => c.key.startsWith(RELEASES)).map((c) => c.key), [`${RELEASES} page=1`, `${RELEASES} page=2`]);
  // A page that fails, or a file with no count, leaves no half sum.
  const half = folder(t);
  await run(half, network({ [`${RELEASES} page=1`]: () => json(full), [`${RELEASES} page=2`]: () => json({}, 500) }));
  assert.equal(JSON.parse(stored(half)).weeks[0].releases, null);
  const odd = folder(t);
  await run(odd, network({ [`${RELEASES} page=1`]: () => json([{ assets: [{ download_count: 1 }, { download_count: "x" }] }]) }));
  assert.equal(JSON.parse(stored(odd)).weeks[0].releases, null);
});
