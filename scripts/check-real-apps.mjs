#!/usr/bin/env node
// Asks the real programs what Specialist Agent installs in them (docs/specs/operations/real-apps-check.md).
// For each AI: reads its lists, installs one skill, one connector with an address and one with a command, reads the lists
// again, removes the three and reads them once more. "proven" needs absent, present and absent, in the program's own answer.
// Then a rule and a profile that keeps on two tools of the connector: Devin lists its rules, and OpenCode and Copilot CLI are
// asked "hi" with their own setting for a local model, which here is a small server that keeps what they send to it.
// No login and no key: what a program only shows after signing in stays "not proven".
// Usage: node scripts/check-real-apps.mjs [--install] [--only=<ai>]
//   --install   first installs the programs, in their newest versions, and also checks the older OpenCode ones (only in CI)
//   --only=<ai> one AI only
// Everything runs in a temporary home folder. Exit code 1 when something is disproven or, with --install, when a program
// did not start.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AI_LABEL } from "../packages/core/src/ais.ts";

const MAIN = fileURLToPath(new URL("../packages/cli/src/main.ts", import.meta.url));

/**
 * The program of each AI and how it lists what it has. `skills: null`: it only lists them after a login. `rules`: its list of
 * rules. `model`: how it talks to a model on this computer, which shows the rules and tools it sends.
 */
export const appsFor = (win) => ({
  "gemini-cli": { bin: "gemini", file: ".gemini/settings.json", mcp: "mcp list", skills: "skills list" },
  opencode: { bin: "opencode", file: ".config/opencode/opencode.json", mcp: "mcp list", skills: "debug skill", model: {
    file: ".config/opencode/opencode.json",
    settings: (baseURL) => ({ model: "local/m", provider: { local: { npm: "@ai-sdk/openai-compatible", options: { baseURL }, models: { m: { name: "m", tool_call: true } } } } }),
    ask: "run hi",
  } },
  vscode: { bin: "copilot", file: ".copilot/mcp-config.json", mcp: "mcp list", skills: "skill list", model: {
    file: ".copilot/providers.json",
    settings: (baseUrl) => ({ providers: [{ name: "local", type: "openai", baseUrl }], models: [{ id: "m", provider: "local" }] }),
    ask: "--model local/m -p hi --allow-all-tools",
    env: { COPILOT_OFFLINE: "true" },
  } },
  // On Windows Devin reads the account's folder and not USERPROFILE: only a CI machine may run it.
  windsurf: { bin: "devin", file: `${win ? "AppData/Roaming" : ".config"}/devin/mcp_config.json`, mcp: "mcp list", skills: "skills list", rules: "rules list", ownHome: win },
  antigravity: { bin: "agy", file: ".gemini/config/mcp_config.json", mcp: "mcp list", skills: null },
});

/** OpenCode refused to start with a connector in `mcp.servers` up to 1.18.0: one version of each older line stays checked. */
export const OLD_OPENCODE = ["1.4.17", "1.17.20", "1.18.0"];

const NPM = ["@google/gemini-cli", "@github/copilot", "opencode-ai"];
const INSTALLERS = {
  agy: { sh: "https://antigravity.google/cli/install.sh", ps1: "https://antigravity.google/cli/install.ps1" },
  devin: { sh: "https://cli.devin.ai/install.sh", ps1: "https://static.devin.ai/cli/setup.ps1" },
};

/** What the check installs, and the words that name each part in the programs' lists. */
const ITEMS = ["emil", "supabase-mcp", "playwright-mcp"];
export const PARTS = [
  { part: "connector with an address", list: "mcp", word: "supabase" },
  { part: "connector with a command", list: "mcp", word: "playwright" },
  { part: "skill", list: "skills", word: "emil-design-eng" },
];

/** The verdict of one part from the three answers of the program; null: the program does not answer without a login. */
export function verdict(word, before, installed, removed) {
  if (before === null) return "not proven";
  const seen = [before, installed, removed].map((text) => text.includes(word));
  return !seen[0] && seen[1] && !seen[2] ? "proven" : `disproven (listed before: ${seen[0]}, installed: ${seen[1]}, removed: ${seen[2]})`;
}

/** The rule and the tools of the second part. The profile keeps `KEPT` and turns `GONE` off. */
const RULE = "sa-check-rule";
const MARK = "SA-CHECK-RULE-TEXT";
const KEPT = "browser_click";
const GONE = "browser_close";

/** What one question sent to the model: the tools and whether the rule was in it. null: nothing reached the model. */
export function sentIn(log) {
  const requests = log.split("\n").filter(Boolean).map((line) => JSON.parse(line));
  if (!requests.length) return null;
  return { rule: requests.some((r) => r.text.includes(MARK)), tools: [...new Set(requests.flatMap((r) => r.tools))] };
}

/** The verdicts of the rule and of the filter from the questions: before all, with both on, with the profile, after taking both out. */
export function sentVerdicts([before, installed, profile, after]) {
  if (![before, installed, profile, after].every(Boolean)) return { rule: "not proven (nothing reached the local model)", filter: "not proven (nothing reached the local model)" };
  const has = (x, tool) => x.tools.some((name) => name.endsWith(tool));
  const rule = [before.rule, installed.rule, after.rule];
  const filter = [has(installed, GONE), has(profile, GONE), has(profile, KEPT), has(after, GONE)];
  return {
    rule: rule.join() === "false,true,false" ? "proven" : `disproven (sent before: ${rule[0]}, installed: ${rule[1]}, removed: ${rule[2]})`,
    filter: filter.join() === "true,false,true,true" ? "proven" : `disproven (the tool that leaves was sent before: ${filter[0]}, with the profile: ${filter[1]}, after: ${filter[3]}; the one that stays, with the profile: ${filter[2]})`,
  };
}

/** The local model: answers "ok" to everything and writes in `log` the tools and the text of each request. */
function serveModel(log) {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      if (req.method === "GET") return res.writeHead(200, { "content-type": "application/json" }).end('{"object":"list","data":[{"id":"m","object":"model"}]}');
      try {
        const { tools = [], ...rest } = JSON.parse(body);
        appendFileSync(log, `${JSON.stringify({ tools: tools.map((t) => t.function?.name ?? t.name), text: JSON.stringify(rest) })}\n`);
      } catch {}
      const chunk = (delta, finish_reason = null) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
      res.writeHead(200, { "content-type": "text/event-stream" }).end(`${chunk({ role: "assistant", content: "ok" })}${chunk({}, "stop")}data: [DONE]\n\n`);
    });
  });
  server.listen(0, "127.0.0.1", () => writeFileSync(`${log}.port`, String(server.address().port)));
}

/** Starts the local model in its own process: the questions block this one. */
function startModel(folder) {
  const log = join(folder, "model.log");
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), `--serve-model=${log}`], { stdio: "ignore" });
  const wait = new Int32Array(new SharedArrayBuffer(4));
  for (let i = 0; i < 100 && !existsSync(`${log}.port`); i++) Atomics.wait(wait, 0, 0, 100);
  if (!existsSync(`${log}.port`)) {
    child.kill();
    throw new Error("The local model did not start.");
  }
  return { url: `http://127.0.0.1:${readFileSync(`${log}.port`, "utf8")}/v1`, log, stop: () => child.kill() };
}

const FOLDERS = ["CLAUDE_CONFIG_DIR", "CODEX_HOME", "COPILOT_HOME", "GEMINI_CLI_HOME", "OPENCODE_CONFIG_DIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME"];

/** The environment of the programs: the temporary home, no folder of the person's and no key or token. */
export function environmentFor(home, own, base = process.env) {
  const env = { ...base, NO_COLOR: "1", SA_LANG: "en", HOME: home };
  if (!own) Object.assign(env, { USERPROFILE: home, APPDATA: join(home, "AppData", "Roaming"), LOCALAPPDATA: join(home, "AppData", "Local") });
  for (const name of Object.keys(env)) if (FOLDERS.includes(name.toUpperCase()) || /TOKEN|SECRET|PASSWORD|API_?KEY/i.test(name)) delete env[name];
  return env;
}

const run = (command, options = {}) => {
  const p = spawnSync(command, { shell: true, encoding: "utf8", timeout: 240_000, stdio: ["ignore", "pipe", "pipe"], ...options });
  return { code: p.status, text: `${p.stdout || ""}${p.stderr || ""}` };
};
const show = (text) => console.log(text.trimEnd().split("\n").map((line) => `   | ${line.slice(0, 180)}`).join("\n"));

/** Where a program is, up to 5 folders deep; the installers do not always change the PATH of this process. */
function findProgram(name, folder, depth = 5) {
  let entries = [];
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch {
    return null;
  }
  if (entries.some((e) => e.isFile() && e.name.toLowerCase() === name)) return folder;
  if (!depth) return null;
  for (const e of entries) {
    const found = e.isDirectory() && findProgram(name, join(folder, e.name), depth - 1);
    if (found) return found;
  }
  return null;
}

function installPrograms(win) {
  const npm = run(`npm install --global ${NPM.join(" ")}`);
  if (npm.code) show(npm.text);
  const temp = mkdtempSync(join(tmpdir(), "sa-installers-"));
  for (const [bin, url] of Object.entries(INSTALLERS)) {
    const file = join(temp, `${bin}.${win ? "ps1" : "sh"}`);
    const r = win
      ? run(`pwsh -NoProfile -Command "Invoke-RestMethod ${url.ps1} -OutFile '${file}'; & '${file}'"`)
      : run(`curl -fsSL ${url.sh} -o "${file}" && bash "${file}"`);
    if (r.code) show(r.text);
    const roots = win ? [process.env.LOCALAPPDATA, join(process.env.USERPROFILE, ".local"), process.env.APPDATA] : [join(process.env.HOME, ".local")];
    const at = roots.map((root) => findProgram(win ? `${bin}.exe` : bin, root)).find(Boolean);
    if (at) process.env.PATH = `${at}${delimiter}${process.env.PATH}`;
  }
}

function checkApp(ai, app, ci) {
  const own = !!app.ownHome;
  if (own && !ci) return { version: "", rows: PARTS.map(({ part }) => [part, "not proven (it reads the real home folder)"]), started: true };
  const root = realpathSync(mkdtempSync(join(tmpdir(), "sa-real-app-")));
  const home = own ? process.env.USERPROFILE : join(root, "home");
  const cwd = join(root, "project");
  const file = join(home, app.file);
  for (const folder of [cwd, join(home, "AppData", "Local"), dirname(file)]) mkdirSync(folder, { recursive: true });
  // The AI's settings file is what says that it is on the computer.
  try {
    writeFileSync(file, "{}\n", { flag: "wx" });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  const env = environmentFor(home, own);
  const ask = (args) => run(`${app.bin} ${args}`, { cwd, env });
  const lists = () => ({ mcp: ask(app.mcp).text, skills: app.skills && ask(app.skills).text });
  const manager = (args, always = false, main = [MAIN]) => {
    const p = spawnSync(process.execPath, [...main, ...args, "--ai", ai], { cwd, env, encoding: "utf8", timeout: 240_000 });
    if (p.status || always) show(`${p.stdout}${p.stderr}`);
  };
  const cli = (...args) => manager([...args, "--yes"]);
  // A change of profile asks a person first, and there is no terminal here: see `changeProfile`.
  const profile = (...args) => manager(args, true, [fileURLToPath(import.meta.url), "--change-profile"]);
  /** The rule and the filter (R7): their rows. */
  const rulesAndFilter = () => {
    const login = "not proven (it only shows it after a login)";
    writeFileSync(join(cwd, `${RULE}.md`), `${MARK}: write short answers.\n`);
    const installRule = () => cli("rules", "install", `${RULE}.md`);
    const removeRule = () => cli("rules", "remove", RULE);
    if (app.rules) {
      const list = () => ask(app.rules).text;
      const before = list();
      installRule();
      const installed = list();
      show(installed);
      removeRule();
      return [["rule", verdict(RULE, before, installed, list())]];
    }
    if (!app.model) return [["rule", login], ["tool filter of a profile", login]];
    const model = startModel(root);
    try {
      const settings = join(home, app.model.file);
      mkdirSync(dirname(settings), { recursive: true });
      // The three items are out by now: nothing of theirs is lost.
      writeFileSync(settings, JSON.stringify(app.model.settings(model.url)));
      const question = () => {
        writeFileSync(model.log, "");
        const r = run(`${app.bin} ${app.model.ask}`, { cwd, env: { ...env, ...app.model.env } });
        const sent = sentIn(readFileSync(model.log, "utf8"));
        if (!sent) show(r.text);
        return sent;
      };
      const before = question();
      installRule();
      cli("install", "playwright-mcp");
      manager(["context", "--measure"]);
      mkdirSync(join(home, ".specialist-agent"), { recursive: true });
      writeFileSync(join(home, ".specialist-agent", "profiles.json"), JSON.stringify({ version: 1, profiles: { check: { name: "Check", keywords: ["check"], tools: { playwright: ["browser_navigate", KEPT] } } } }));
      const installed = question();
      profile("check");
      const filtered = question();
      profile("--restore");
      removeRule();
      const v = sentVerdicts([before, installed, filtered, question()]);
      return [["rule", v.rule], ["tool filter of a profile", v.filter]];
    } finally {
      model.stop();
    }
  };
  try {
    const v = ask("--version");
    const version = v.text.trim().split("\n")[0].trim();
    console.log(`\n===== ${AI_LABEL[ai]}: ${app.bin} ${version}`);
    if (v.code) return { version: "", rows: PARTS.map(({ part }) => [part, "not proven (the program did not start)"]), started: false };
    const before = lists();
    cli("install", ...ITEMS);
    const installed = lists();
    show(installed.mcp);
    if (installed.skills) show(installed.skills);
    cli("remove", ...PARTS.map((p) => p.word));
    const removed = lists();
    const rows = PARTS.map(({ part, list, word }) => [part, verdict(word, before[list], installed[list], removed[list])]);
    return { version, rows: [...rows, ...rulesAndFilter()], started: true };
  } finally {
    // A program may still hold a file on Windows: the temporary folder stays then.
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    } catch {}
  }
}

/**
 * `profile <args>` of the command line with "yes" as the answer to its question, which only an interactive terminal can give.
 * Everything else is the command itself: what it shows, the second look at the computer and what it writes.
 */
async function changeProfile(args) {
  const [{ parseArgs }, { openController }, { profile }] = await Promise.all(["args", "context-controller", "commands/profile"].map((name) => import(`../packages/cli/src/${name}.ts`)));
  const { positional, flags } = parseArgs(args);
  return profile(openController(), positional, flags, { asking: { confirm: async () => true, inWindow: async () => false } });
}

function main(args) {
  const log = args.find((a) => a.startsWith("--serve-model="))?.slice(14);
  if (log) return serveModel(log);
  if (args[0] === "--change-profile") return changeProfile(args.slice(1));
  const win = process.platform === "win32";
  const ci = process.env.CI === "true";
  const install = args.includes("--install");
  const only = args.find((a) => a.startsWith("--only="))?.slice(7);
  const apps = appsFor(win);
  if (only && !apps[only]) {
    console.error(`Unknown AI: ${only}. Use one of: ${Object.keys(apps).join(", ")}.`);
    return 1;
  }
  if (install && !ci) {
    console.error("--install only runs in CI: it installs programs on the whole computer.");
    return 1;
  }
  if (install) installPrograms(win);
  const table = [];
  let failed = false;
  const check = (ai) => {
    const r = checkApp(ai, apps[ai], ci);
    for (const [part, result] of r.rows) table.push([AI_LABEL[ai], r.version, part, result]);
    if ((install && !r.started) || r.rows.some(([, result]) => result.startsWith("disproven"))) failed = true;
  };
  for (const ai of Object.keys(apps)) if (!only || only === ai) check(ai);
  if (install && !win && (!only || only === "opencode"))
    for (const version of OLD_OPENCODE) {
      const r = run(`npm install --global opencode-ai@${version}`);
      if (r.code) show(r.text);
      check("opencode");
    }
  const lines = [`| AI | Version | Part | Result on ${process.platform} |`, "|---|---|---|---|", ...table.map((row) => `| ${row.join(" | ")} |`)];
  console.log(`\n${lines.join("\n")}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
  return failed ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = await main(process.argv.slice(2));
