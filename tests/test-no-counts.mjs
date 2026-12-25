// The project promises no telemetry: the app and the site send no count of installs or of use. If one is ever added, the
// legal texts, the README and the app's help have to change first, and this test with them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const text = (path) => readFileSync(join(ROOT, path), "utf8");
const under = (dir, wanted) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && wanted.test(e.name) && !/node_modules|[\\/](dist|out|\.next)([\\/]|$)/.test(e.parentPath))
    .map((e) => join(e.parentPath, e.name).slice(ROOT.length + 1).replaceAll("\\", "/"));

const PROMISE = /\b(sem|não t[eê]m|has no|have no|no) telemetr/i;
const promises = () =>
  ["README.md", "docs/APP.md", "docs/APP.pt-BR.md", ...under("apps/web/src/features/legal", /\.ts$/), ...under("apps/web/src/lib/i18n/texts", /\.ts$/)].filter((f) => PROMISE.test(text(f)));

// What a count would need: a request that leaves with no answer wanted, a route or an address of counts, or a known service.
const COUNTS = [
  /\bsendBeacon\s*\(/,
  /["'`/](count|counts|contar|telemetry|analytics|metrics)["'`]\s*,\s*\{[^}]*\bmethod:/i,
  /\/(count|contar|telemetry|collect)\b["'`]/i,
  /\b(count(Installs?|Usage)|send(Installs?|Counts?|Usage|Telemetry)|install-count)\b/i,
  /SA_COUNTS|counts\.url|specialist-agent-counts/i,
  /google-analytics|googletagmanager|plausible\.io|posthog|mixpanel|segment\.(io|com)|amplitude\.com|umami\.is|cloudflareinsights|sentry\.io/i,
];
// The visit statistics of the site, off while the config has no token (gates-and-secrets.md R21); checked below.
const OFF_BY_CONFIG = "apps/web/src/features/analytics/Analytics.tsx";
const code = () => ["apps/web/src", "apps/web/scripts", "apps/manager/src", "packages/cli/src", "packages/core/src", "workers"].flatMap((d) => under(d, /\.(ts|tsx|mjs|js|jsonc)$/));
const found = (source) => COUNTS.filter((re) => re.test(source));

test("the texts promise no telemetry", () => {
  for (const s of ["não tem telemetria", "não têm telemetria", "sem telemetria", "has no telemetry", "no telemetry"]) assert.match(s, PROMISE);
  assert.notDeepEqual(promises(), []);
});

test("while they do, neither the app, the site nor a server of ours sends or takes a count", () => {
  // The patterns see a count when there is one.
  for (const s of ['navigator.sendBeacon("/x")', 'fetch(url + "/count", { method: "POST" })', "countInstalls(ids)", "__SA_COUNTS_URL__", '"https://plausible.io/js"']) assert.notDeepEqual(found(s), [], s);
  const files = code();
  assert.ok(files.includes(OFF_BY_CONFIG));
  assert.ok(files.length > 300, `${files.length} files`);
  assert.deepEqual(files.filter((f) => f !== OFF_BY_CONFIG).flatMap((f) => found(text(f)).map((re) => `${f}: ${re}`)), [], `these texts promise no telemetry: ${promises().join(", ")}`);
  const config = JSON.parse(text("data/config.json"));
  assert.equal("counts" in config, false);
  assert.deepEqual([config.analytics, config.analyticsToken], ["", ""], "the visit statistics are a count too: change the texts first");
  assert.equal(existsSync(join(ROOT, "workers", "counts")), false);
});
