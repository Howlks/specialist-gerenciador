// The journeys with the packed command line (docs/specs/operations/real-journeys.md). Nothing here installs or starts anything: the workflow does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JOURNEY_NAMES, differences, environmentFor, filesOf, portOf, quote, summary } from "../scripts/check-journeys.mjs";

test("the journeys refuse to run outside CI (R1)", () => {
  const script = fileURLToPath(new URL("../scripts/check-journeys.mjs", import.meta.url));
  const p = spawnSync(process.execPath, [script], { encoding: "utf8", env: { ...process.env, CI: "" } });
  assert.equal(p.status, 1);
  assert.match(p.stderr, /only run in CI/);
});

test("every home gets its own environment: no key, token or folder of anyone (R2)", () => {
  const env = environmentFor("/tmp/home", "/tmp/bin", { Path: "/bin", HOME: "/real", USERPROFILE: "/real", APPDATA: "/real", GH_TOKEN: "x", OPENAI_API_KEY: "x", CODEX_HOME: "/real/.codex", SA_HOME: "/real", SA_NO_NET: "1" });
  assert.equal(env.Path, `/tmp/bin${delimiter}/bin`);
  assert.equal(env.PATH, undefined);
  assert.deepEqual(Object.entries(env).filter(([k, v]) => v === "x" || k === "SA_NO_NET" || String(v).startsWith("/real")), []);
});

test("a word of a shell line is quoted, and one the shell would read is refused (R2)", () => {
  assert.equal(quote("install", false), "install");
  assert.equal(quote("/tmp/José da Conceição", false), "'/tmp/José da Conceição'");
  assert.equal(quote("C:\\Users\\José da Conceição", true), '"C:\\Users\\José da Conceição"');
  assert.equal(quote("it's", false), `'it'\\''s'`);
  for (const bad of ['a"b', "a`b", "$HOME", "%PATH%", "a\nb"]) assert.throws(() => quote(bad, true));
});

test("the port of agent.json goes into an address only when it is a port", () => {
  assert.equal(portOf({ port: 47821 }), 47821);
  for (const port of [undefined, 0, 70000, 1.5, "1@evil.example"]) assert.throws(() => portOf({ port }));
});

test("a file that came, left or changed is a difference; the manager's own copy is not (R4)", () => {
  const folder = mkdtempSync(join(tmpdir(), "sa-journeys-test-"));
  try {
    const put = (name, text) => writeFileSync(join(folder, name), text);
    mkdirSync(join(folder, "ai", "empty"), { recursive: true });
    put("ai/same", "1");
    put("ai/changed", "1");
    put("ai/gone", "1");
    const before = filesOf(folder, ["ai", "missing"]);
    assert.deepEqual(Object.keys(before).sort(), ["ai/changed", "ai/gone", "ai/same"]);
    put("ai/changed", "2");
    put("ai/new", "1");
    put("ai/changed.sa-bak", "1");
    rmSync(join(folder, "ai", "gone"));
    assert.deepEqual(differences(before, filesOf(folder, ["ai", "missing"])), ["~ ai/changed", "- ai/gone", "+ ai/new"]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the run fails with one failed check, and with a journey that checked nothing (R5)", () => {
  const ok = { what: "a", ok: true };
  assert.equal(summary([{ name: "x", checks: [ok] }], "linux").failed, false);
  assert.equal(summary([{ name: "x", checks: [ok] }, { name: "y", checks: [] }], "linux").failed, true);
  const r = summary([{ name: "x", checks: [ok, { what: "b|c", ok: false }] }], "linux");
  assert.equal(r.failed, true);
  assert.match(r.text, /\| x \| 1 of 2 \| b\\\|c \|/);
});

test("the journeys of the spec (R3)", () => {
  assert.deepEqual(JOURNEY_NAMES, ["agent", "install-claude", "install-cursor", "install-codex", "terminal", "real-updates", "rules", "profile", "backup", "private-catalog", "policy", "reading", "window"]);
});
