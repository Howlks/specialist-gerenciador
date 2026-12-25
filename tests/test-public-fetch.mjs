// The requests of the data build to GitHub and npm (docs/specs/operations/data-pipeline.md R23a): the token, the tries, the
// warnings, and the publish that stops instead of going out without a part. No test uses the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { main } from "../scripts/data.mjs";
import { missingParts, publicFetch } from "../scripts/public-fetch.mjs";

const TOKEN = "made-up-token-for-the-tests";
const RELEASES = "https://api.github.com/repos/o/r/releases?per_page=30";
const reply = (status, body, headers = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
const timeOut = () => { throw new DOMException("The operation was aborted due to timeout", "TimeoutError"); };

/** A fetch that gives the answers in order, the last one again, and what was asked, said and waited. */
function net(answers, options = {}) {
  const asked = [];
  const said = [];
  const waited = [];
  const fetch = async (url, init) => {
    asked.push({ url, token: init.headers?.authorization, redirect: init.redirect, method: init.method });
    return (answers.length > 1 ? answers.shift() : answers[0])(url);
  };
  return { ...publicFetch({ fetch, warn: (text) => said.push(text), wait: async (ms) => void waited.push(ms), ...options }), asked, said, waited };
}

test("the token goes to https://api.github.com only", async () => {
  const n = net([() => reply(200, [])], { token: `${TOKEN}\n` });
  for (const url of [RELEASES, "https://registry.npmjs.org/specialist-agent/latest", "http://api.github.com/x", "https://api.github.com.example.org/x", "https://api.github.com:8443/x"]) await n.fetch(url);
  assert.deepEqual(n.asked.map((a) => a.token), [`Bearer ${TOKEN}`, undefined, undefined, undefined, undefined]);
  const none = net([() => reply(200, [])]);
  await none.fetch(RELEASES);
  assert.equal(none.asked[0].token, undefined);
});

test("a redirect of the API is followed inside it and never to another host", async () => {
  const inside = net([() => reply(301, "", { location: "https://api.github.com/repositories/1/releases" }), () => reply(200, [1])], { token: TOKEN });
  assert.deepEqual(await (await inside.fetch(RELEASES)).json(), [1]);
  assert.deepEqual(inside.asked.map((a) => [a.url, a.redirect]), [[RELEASES, "manual"], ["https://api.github.com/repositories/1/releases", "manual"]]);
  const outside = net([() => reply(302, "", { location: "https://other.example/releases" })], { token: TOKEN });
  assert.equal((await outside.fetch(RELEASES)).ok, false);
  assert.deepEqual(outside.asked.map((a) => a.url), [RELEASES]);
  assert.equal(outside.failed.get(RELEASES), "HTTP 302");
  const loop = net([() => reply(301, "", { location: RELEASES })]);
  assert.equal((await loop.fetch(RELEASES)).ok, false);
  assert.equal(loop.asked.length, 4);
});

test("403, a time out, no internet and a malformed answer are asked again after a wait, then told with the reason", async () => {
  const cases = [
    [() => reply(403, { message: "API rate limit exceeded" }), "HTTP 403"],
    [() => reply(503, "<html>"), "HTTP 503"],
    [timeOut, "no answer in time"],
    [() => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }); }, "ENOTFOUND"],
    [() => reply(200, "<html>not json"), "an answer that is not JSON"],
  ];
  for (const [answer, reason] of cases) {
    const n = net([answer], { token: TOKEN, waits: [1, 2, 3] });
    assert.equal((await n.fetch(RELEASES)).ok, false, reason);
    assert.equal(n.asked.length, 4, reason);
    assert.deepEqual(n.waited, [1, 2, 3], reason);
    assert.deepEqual(n.said, [`${RELEASES}: ${reason}.`]);
    assert.deepEqual([...n.failed], [[RELEASES, reason]]);
    // The next answer is good: nothing is told.
    const back = net([answer, () => reply(200, ["ok"])], { waits: [1] });
    assert.deepEqual(await (await back.fetch(RELEASES)).json(), ["ok"], reason);
    assert.deepEqual([back.said, back.failed.size], [[], 0]);
  }
  // Without waits (a local build), one try only. A 404 is not asked again.
  const once = net([() => reply(403, {})]);
  await once.fetch(RELEASES);
  assert.equal(once.asked.length, 1);
  const gone = net([() => reply(404, {})], { waits: [1, 2] });
  await gone.fetch(RELEASES);
  assert.deepEqual([gone.asked.length, gone.waited], [1, []]);
});

test("a token that is no longer good is left out, and an error never quotes it", async () => {
  const n = net([() => reply(401, { message: "Bad credentials" }), () => reply(200, ["ok"])], { token: TOKEN });
  assert.deepEqual(await (await n.fetch(RELEASES)).json(), ["ok"]);
  assert.deepEqual(n.asked.map((a) => a.token), [`Bearer ${TOKEN}`, undefined]);
  // The real fetch refuses a header with a line break and quotes its value in the message; it never reaches the network.
  const said = [];
  const real = publicFetch({ token: `${TOKEN}\nsecond`, warn: (text) => said.push(text) });
  assert.equal((await real.fetch(RELEASES)).ok, false);
  assert.equal(said.length, 1);
  assert.doesNotMatch(said[0], /made-up|second/);
});

test("what the site would lose: releases, contributors and the npm version, each with its reason", () => {
  const failed = new Map([[RELEASES, "HTTP 403"], ["https://registry.npmjs.org/specialist-agent/latest", "HTTP 500"]]);
  assert.deepEqual(missingParts({ releases: [], contributors: null, version: "" }, failed).map(([, why]) => why), ["HTTP 403", "an answer with nothing to show", "HTTP 500"]);
  assert.deepEqual(missingParts({ releases: [{}], contributors: [], version: "3.0.0" }, new Map()), []);
  // A good answer with an old version is not a failure: the site says the command is not there yet.
  assert.deepEqual(missingParts({ releases: [{}], contributors: [], version: "" }, new Map()), []);
});

const release = { tag_name: "v3.67.0", published_at: "2026-12-25T15:19:30Z", html_url: "https://github.com/o/r/releases/tag/v3.67.0" };
const GOOD = {
  releases: () => reply(200, [release]),
  contributors: () => reply(200, []),
  repo: () => reply(200, { stargazers_count: 1, forks_count: 0 }),
  graphql: () => reply(200, { data: { repository: { discussionCategories: { nodes: [{ id: "C1", name: "Ideas", slug: "ideas" }] } } } }),
  npm: () => reply(200, { version: "3.67.0" }),
};

/** Runs the real data step with made-up answers, in a folder of its own. */
async function build(t, answers, env) {
  const out = mkdtempSync(join(tmpdir(), "public-fetch-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const all = { ...GOOD, ...answers };
  const asked = [];
  const said = [];
  const codes = [];
  const fetch = async (url, init) => {
    asked.push({ host: new URL(url).host, token: init.headers?.authorization });
    const kind = url.includes("npmjs") ? "npm" : (/(releases|contributors|graphql)/.exec(url)?.[1] ?? "repo");
    return all[kind]();
  };
  const real = { log: console.log, warn: console.warn, error: console.error };
  for (const name of Object.keys(real)) console[name] = (...a) => said.push(a.join(" "));
  try {
    await main({ env, fetch, out, wait: async () => {}, exit: (code) => void codes.push(code) });
  } finally {
    Object.assign(console, real);
  }
  const files = existsSync(out) ? readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), "utf8")) : [];
  return { asked, said: said.join("\n"), codes, files, repo: () => JSON.parse(readFileSync(join(out, "catalog", "repo.json"), "utf8")) };
}

test("the publish stops, with nothing written, when a part cannot be read", async (t) => {
  const cases = [
    [{ releases: () => reply(403, {}) }, /releases of the news page \(HTTP 403\)/],
    [{ releases: timeOut }, /releases of the news page \(no answer in time\)/],
    [{ releases: () => reply(200, []) }, /releases of the news page \(an answer with nothing to show\)/],
    [{ releases: () => reply(200, { message: "no list" }) }, /releases of the news page \(an answer with nothing to show\)/],
    [{ releases: () => reply(200, "<html>") }, /releases of the news page \(an answer that is not JSON\)/],
    [{ contributors: () => reply(403, {}) }, /contributors of the community page \(HTTP 403\)/],
    [{ npm: () => reply(500, {}) }, /npm version of the terminal commands \(HTTP 500\)/],
  ];
  for (const [answers, why] of cases) {
    const r = await build(t, answers, { SA_PUBLISH: "1", GITHUB_TOKEN: TOKEN });
    assert.deepEqual(r.codes, [1], String(why));
    assert.match(r.said, why);
    assert.match(r.said, /^::error::/m);
    assert.deepEqual(r.files, [], String(why));
    assert.ok(!r.said.includes(TOKEN));
  }
});

test("a publish with every answer goes on, and the token is in no file, no log and no other host", async (t) => {
  const r = await build(t, { repo: () => reply(403, {}), graphql: () => reply(502, "x") }, { SA_PUBLISH: "1", GITHUB_TOKEN: TOKEN });
  assert.deepEqual(r.codes, []);
  assert.deepEqual(r.repo().releases, [{ version: "3.67.0", date: "2026-12-25", url: release.html_url }]);
  // Stars and Discussions only warn: the page has another way for both.
  assert.match(r.said, /^::warning::public data: https:\/\/api\.github\.com\/repos\/[^ ]+: HTTP 403\.$/m);
  assert.ok(r.files.length >= 9);
  for (const text of [...r.files, r.said]) assert.ok(!text.includes(TOKEN));
  assert.ok(r.asked.some((a) => a.host === "api.github.com" && a.token === `Bearer ${TOKEN}`));
  assert.ok(r.asked.every((a) => a.host === "api.github.com" || !a.token));
});

test("a build that is not the publish goes on without internet, as before", async (t) => {
  const down = () => { throw new TypeError("fetch failed"); };
  const r = await build(t, { releases: down, contributors: down, repo: down, npm: down, graphql: down }, {});
  assert.deepEqual(r.codes, []);
  const { stars, releases, contributors, discussions } = r.repo();
  assert.deepEqual({ stars, releases, contributors, discussions }, { stars: null, releases: [], contributors: null, discussions: null });
  // One try each, no token and no Discussions without one.
  assert.equal(r.asked.length, 4);
  assert.doesNotMatch(r.said, /::(warning|error)::/);
});
