// The check in the real programs (docs/specs/operations/real-apps-check.md). Nothing here starts a program: the workflow does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { measurementKey, measurementsToDisk } from "specialist-context";
import { OTHER_AIS } from "../packages/core/src/ais.ts";
import { appsFor, environmentFor, sentIn, sentVerdicts, verdict } from "../scripts/check-real-apps.mjs";

test("proven only when the program lists it after installing and at no other moment (R2)", () => {
  assert.equal(verdict("supabase", "", "supabase: connected", ""), "proven");
  assert.match(verdict("supabase", "", "", ""), /^disproven/);
  assert.match(verdict("supabase", "supabase", "supabase", ""), /^disproven/);
  assert.match(verdict("supabase", "", "supabase", "supabase"), /^disproven/);
  assert.equal(verdict("emil-design-eng", null, null, null), "not proven");
});

test("the rule and the filter: what each question sent to the local model says (R7)", () => {
  const sent = (text, ...tools) => sentIn(`${JSON.stringify({ tools: [], text: "title" })}\n${JSON.stringify({ tools, text })}\n`);
  const RULE = "x SA-CHECK-RULE-TEXT x";
  const all = ["playwright_browser_click", "playwright_browser_close"];
  const good = [sent("", "bash"), sent(RULE, ...all), sent(RULE, all[0]), sent("", ...all)];
  assert.deepEqual(sentVerdicts(good), { rule: "proven", filter: "proven" });
  assert.match(sentVerdicts(good.with(1, sent("", ...all))).rule, /^disproven/);
  assert.match(sentVerdicts(good.with(3, sent(RULE, ...all))).rule, /^disproven/);
  assert.match(sentVerdicts(good.with(2, sent(RULE, ...all))).filter, /^disproven/);
  assert.match(sentVerdicts(good.with(2, sent(RULE))).filter, /^disproven/);
  assert.match(sentVerdicts(good.with(1, sent(RULE))).filter, /^disproven/);
  assert.equal(sentIn(""), null);
  assert.match(sentVerdicts(good.with(0, null)).rule, /^not proven/);
});

test("every AI but Cursor and Codex has its program (R1)", () => {
  for (const win of [true, false]) assert.deepEqual(Object.keys(appsFor(win)).sort(), OTHER_AIS.filter((ai) => !["cursor", "codex"].includes(ai)).sort());
});

test("the programs get the temporary home, and no key, token or folder of the person (R3)", () => {
  const env = environmentFor("/tmp/home", false, { PATH: "/bin", HOME: "/real", USERPROFILE: "/real", GH_TOKEN: "x", GEMINI_API_KEY: "x", XDG_CONFIG_HOME: "/real/.config", CODEX_HOME: "/real/.codex" });
  assert.equal(env.PATH, "/bin");
  assert.deepEqual(Object.entries(env).filter(([, v]) => v === "x" || String(v).startsWith("/real")), []);
});

test("the profile changes with no terminal to ask in, and comes back (R7)", () => {
  const home = mkdtempSync(join(tmpdir(), "sa-real-app-test-"));
  try {
    const server = { command: "npx", args: ["@playwright/mcp@0.0.86"] };
    const file = join(home, ".gemini", "settings.json");
    const tools = ["browser_click", "browser_close"].map((name) => ({ name, description: name }));
    for (const folder of [".gemini", ".specialist-agent"]) mkdirSync(join(home, folder));
    const text = `${JSON.stringify({ mcpServers: { playwright: server } })}\n`;
    writeFileSync(file, text);
    writeFileSync(join(home, ".specialist-agent", "mcp-measurements.json"), JSON.stringify(measurementsToDisk({ [measurementKey(server)]: { at: "2026-12-25T00:00:00.000Z", tools } })));
    writeFileSync(join(home, ".specialist-agent", "profiles.json"), JSON.stringify({ version: 1, router: false, profiles: { check: { name: "Check", keywords: ["check"], tools: { playwright: ["browser_click"] } } } }));
    const script = fileURLToPath(new URL("../scripts/check-real-apps.mjs", import.meta.url));
    const change = (arg) => spawnSync(process.execPath, [script, "--change-profile", arg, "--ai", "gemini-cli"], { cwd: home, encoding: "utf8", env: environmentFor(home, false) });
    const on = change("check");
    assert.equal(on.status, 0, on.stdout + on.stderr);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).mcpServers.playwright.includeTools, ["browser_click"]);
    assert.equal(change("--restore").status, 0);
    assert.equal(readFileSync(file, "utf8"), text);
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("--install refuses to run outside CI (R4)", () => {
  const script = fileURLToPath(new URL("../scripts/check-real-apps.mjs", import.meta.url));
  const p = spawnSync(process.execPath, [script, "--install"], { encoding: "utf8", env: { ...process.env, CI: "" } });
  assert.equal(p.status, 1);
  assert.match(p.stderr, /only runs in CI/);
});
