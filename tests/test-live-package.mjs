// The site is never published with an agent package that does not exist yet (scripts/live-package.mjs;
// docs/specs/operations/site-publishing-and-maintenance.md R3a). `fetch` is a stand-in: nothing leaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { answers, livePackage } from "../scripts/live-package.mjs";

const pack = (v, c) => ({ url: `https://github.com/HerbertJulio/specialist-agent/releases/download/v${v}/specialist-agent-${v}.tgz`, sha256: c.repeat(64) });
const NEW = { version: "3.61.0", agent: pack("3.61.0", "a"), port: 1 };
const PUBLISHED = { app: { version: "3.60.0", agent: pack("3.60.0", "b") } };
/** Answers with each status in turn (0: no network), and records the calls. */
const replies = (...list) => {
  const calls = [];
  const fetch = async (url, o) => {
    calls.push([o.method, url]);
    const status = list[Math.min(calls.length, list.length) - 1];
    if (!status) throw new Error("no network");
    return new Response(null, { status });
  };
  return { fetch, calls, wait: async () => {} };
};

test("a package that answers is used as it is, and only its header is asked for", async () => {
  const r = replies(200);
  assert.equal(await livePackage(NEW, PUBLISHED, r), NEW);
  assert.deepEqual(r.calls, [["HEAD", NEW.agent.url]]);
});

test("a package that is not there keeps the version, address and sha256 the site already has", async () => {
  assert.deepEqual(await livePackage(NEW, PUBLISHED, replies(404)), { version: "3.60.0", agent: PUBLISHED.app.agent, port: 1 });
});

test("with no usable package on the published site, the site names none", async () => {
  for (const published of [null, {}, { app: { version: "3.60.0", agent: { url: "https://example.com/x.tgz", sha256: "b".repeat(64) } } }])
    assert.deepEqual(await livePackage(NEW, published, replies(404)), { version: "", agent: { url: "", sha256: "" }, port: 1 });
});

test("a 404 is asked once; an error or no answer, up to three times", async () => {
  for (const [list, ok, n] of [[[404], false, 1], [[0, 503, 200], true, 3], [[0], false, 3], [[503], false, 3]]) {
    const r = replies(...list);
    assert.equal(await answers(NEW.agent.url, r), ok, String(list));
    assert.equal(r.calls.length, n, String(list));
  }
});

test("without a package in the config nothing is asked", async () => {
  const r = replies(200);
  const app = { version: "", agent: { url: "", sha256: "" } };
  assert.equal(await livePackage(app, PUBLISHED, r), app);
  assert.equal(r.calls.length, 0);
});

test("Publish site checks the package before the build", () => {
  const yml = readFileSync(new URL("../.github/workflows/publicar-site.yml", import.meta.url), "utf8");
  const at = ["run: npm ci", 'node scripts/live-package.mjs "$RUNNER_TEMP/app-before.json"', "run: npm run build"].map((x) => yml.indexOf(x));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], String(at));
});
