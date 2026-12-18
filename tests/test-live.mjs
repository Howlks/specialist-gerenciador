// "Done means live": the version on the branch against npm and the site, and the site publishing of one commit.
// No network here: git, gh and fetch are made-up answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSite, checkVersions, main, parseArgs } from "../scripts/live.mjs";

const SHA = "e7f30e51d0a1b2c3d4e5f60718293a4b5c6d7e8f";

/** A fake `run(cmd, args)`: the three files of origin/v3, `git rev-parse` and `gh run list`. */
function fakeRun({ version = "3.10.1", runs = [{ status: "completed", conclusion: "success", url: "https://example.test/run/1" }], fail = "" } = {}) {
  const calls = [];
  const run = (cmd, args) => {
    const line = [cmd, ...args].join(" ");
    calls.push(line);
    if (fail && line.includes(fail)) throw new Error(`fatal: ${fail}`);
    if (cmd === "git" && args[0] === "fetch") return "";
    if (line === "git show origin/v3:package.json") return JSON.stringify({ version });
    if (line === "git show origin/v3:packages/cli/package.json") return JSON.stringify({ name: "specialist-agent", version });
    if (line === "git show origin/v3:data/config.json") return JSON.stringify({ brand: { url: "https://site.test/" } });
    if (cmd === "git" && args[0] === "rev-parse") return SHA;
    if (cmd === "gh" && args[0] === "run") return JSON.stringify(runs);
    throw new Error(`unexpected command: ${line}`);
  };
  return { run, calls };
}

/** A fake fetch: `answers` maps the start of a URL to a JSON body, a status number or an Error. */
function fakeFetch(answers) {
  const urls = [];
  const f = async (url) => {
    urls.push(String(url));
    const key = Object.keys(answers).find((k) => String(url).startsWith(k));
    const a = key ? answers[key] : 404;
    if (a instanceof Error) throw a;
    if (typeof a === "number") return { ok: false, status: a, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => a };
  };
  return { f, urls };
}

const NPM = "https://registry.npmjs.org/specialist-agent/latest";
const SITE = "https://site.test/app.json";

test("the arguments: nothing, or --site with a commit", () => {
  assert.deepEqual(parseArgs([]), { site: null });
  assert.deepEqual(parseArgs(["--site", "e7f30e5"]), { site: "e7f30e5" });
  assert.throws(() => parseArgs(["--site"]), /--site needs a commit/);
  assert.throws(() => parseArgs(["--sit", "x"]), /unknown argument: --sit/);
});

test("live: npm and the site carry the version of origin/v3", async () => {
  const { run, calls } = fakeRun();
  const { f, urls } = fakeFetch({ [NPM]: { version: "3.10.1" }, [SITE]: { app: { version: "3.10.1" } } });
  const r = await checkVersions({ run, f });
  assert.equal(r.ok, true);
  assert.deepEqual(r.lines, ["v3    3.10.1", "npm   3.10.1  ok", "site  3.10.1  ok", "Live: specialist-agent 3.10.1."]);
  // The branch is read from the remote, never from the checkout, which may be behind the release commit.
  assert.equal(calls[0], "git fetch --quiet origin v3");
  // The site address comes without a double slash and asks past the cache of the previous version.
  assert.deepEqual(urls, [NPM, "https://site.test/app.json?v=3.10.1"]);
});

test("not live: a target with another version, with no answer or with no version", async () => {
  const { run } = fakeRun();
  const behind = await checkVersions({ run, f: fakeFetch({ [NPM]: { version: "3.10.0" }, [SITE]: { app: { version: "3.10.1" } } }).f });
  assert.equal(behind.ok, false);
  assert.deepEqual(behind.lines, ["v3    3.10.1", "npm   3.10.0  differs", "site  3.10.1  ok", "Not live: npm."]);

  const down = await checkVersions({ run, f: fakeFetch({ [NPM]: { version: "3.10.1" }, [SITE]: new Error("getaddrinfo ENOTFOUND") }).f });
  assert.equal(down.ok, false);
  assert.equal(down.lines[2], "site  no answer (getaddrinfo ENOTFOUND)");
  assert.equal(down.lines[3], "Not live: site.");

  const both = await checkVersions({ run, f: fakeFetch({ [NPM]: 503, [SITE]: { app: {} } }).f });
  assert.deepEqual(both.lines.slice(1), ["npm   no answer (HTTP 503)", "site  no answer (no version in the answer)", "Not live: npm, site."]);
});

test("origin/v3 cannot be read: says so and is not live", async () => {
  const { run } = fakeRun({ fail: "fetch" });
  const r = await checkVersions({ run, f: fakeFetch({}).f });
  assert.equal(r.ok, false);
  assert.deepEqual(r.lines, ["v3    no answer (fatal: fetch)", "Not live: v3."]);
});

test("--site: the last \"Publish site\" run of that commit ended in success", () => {
  const ok = fakeRun();
  const r = checkSite("e7f30e5", { run: ok.run });
  assert.equal(r.ok, true);
  assert.deepEqual(r.lines, ["site  e7f30e51d  success  https://example.test/run/1", "Live: the site was published for e7f30e51d."]);
  assert.deepEqual(ok.calls, ["git rev-parse --verify e7f30e5^{commit}", `gh run list --workflow publicar-site.yml --commit ${SHA} --limit 1 --json status,conclusion,url`]);

  const failed = checkSite(SHA, { run: fakeRun({ runs: [{ status: "completed", conclusion: "failure", url: "u" }] }).run });
  assert.equal(failed.ok, false);
  assert.deepEqual(failed.lines, ["site  e7f30e51d  failure  u", "Not live: the site publishing for e7f30e51d did not end in success."]);

  const running = checkSite(SHA, { run: fakeRun({ runs: [{ status: "in_progress", conclusion: "", url: "u" }] }).run });
  assert.equal(running.lines[0], "site  e7f30e51d  in_progress  u");
  assert.equal(running.ok, false);

  const none = checkSite(SHA, { run: fakeRun({ runs: [] }).run });
  assert.deepEqual(none, { ok: false, lines: ["site  e7f30e51d  no \"Publish site\" run", "Not live: the site publishing for e7f30e51d did not end in success."] });

  const unknown = checkSite("nope", { run: fakeRun({ fail: "rev-parse" }).run });
  assert.deepEqual(unknown, { ok: false, lines: ["site  no answer (fatal: rev-parse)", "Not live: the commit nope could not be read."] });
});

test("the exit code: 0 live, 1 not live, 2 for a wrong argument", async () => {
  const printed = [];
  const out = (s) => printed.push(s);
  const live = fakeFetch({ [NPM]: { version: "3.10.1" }, [SITE]: { app: { version: "3.10.1" } } }).f;
  assert.equal(await main([], { run: fakeRun().run, f: live, out }), 0);
  assert.equal(printed.at(-1), "Live: specialist-agent 3.10.1.");
  assert.equal(await main([], { run: fakeRun({ version: "3.11.0" }).run, f: live, out }), 1);
  assert.equal(await main(["--site", SHA], { run: fakeRun().run, f: live, out }), 0);
  assert.equal(await main(["--nope"], { run: fakeRun().run, f: live, out }), 2);
  assert.match(printed.at(-1), /^Usage: /);
});
