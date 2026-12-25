#!/usr/bin/env node
// Asks the real programs what Specialist Agent installs in them (docs/specs/operations/real-apps-check.md).
// For each AI: reads its lists, installs one skill, one connector with an address and one with a command, reads the lists
// again, removes the three and reads them once more. "proven" needs absent, present and absent, in the program's own answer.
// No login and no key: what a program only shows after signing in stays "not proven".
// Usage: node scripts/check-real-apps.mjs [--install] [--only=<ai>]
//   --install   first installs the programs, in their newest versions, and also checks the older OpenCode ones (only in CI)
//   --only=<ai> one AI only
// Everything runs in a temporary home folder. Exit code 1 when something is disproven or, with --install, when a program
// did not start.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AI_LABEL } from "../packages/core/src/ais.ts";

const MAIN = fileURLToPath(new URL("../packages/cli/src/main.ts", import.meta.url));

/** The program of each AI and how it lists what it has. `skills: null`: it only lists them after a login. */
export const appsFor = (win) => ({
  "gemini-cli": { bin: "gemini", file: ".gemini/settings.json", mcp: "mcp list", skills: "skills list" },
  opencode: { bin: "opencode", file: ".config/opencode/opencode.json", mcp: "mcp list", skills: "debug skill" },
  vscode: { bin: "copilot", file: ".copilot/mcp-config.json", mcp: "mcp list", skills: "skill list" },
  // On Windows Devin reads the account's folder and not USERPROFILE: only a CI machine may run it.
  windsurf: { bin: "devin", file: `${win ? "AppData/Roaming" : ".config"}/devin/mcp_config.json`, mcp: "mcp list", skills: "skills list", ownHome: win },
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
  if (!existsSync(file)) writeFileSync(file, "{}\n");
  const env = environmentFor(home, own);
  const ask = (args) => run(`${app.bin} ${args}`, { cwd, env });
  const lists = () => ({ mcp: ask(app.mcp).text, skills: app.skills && ask(app.skills).text });
  const cli = (...args) => {
    const p = spawnSync(process.execPath, [MAIN, ...args, "--ai", ai, "--yes"], { cwd, env, encoding: "utf8", timeout: 240_000 });
    if (p.status) show(`${p.stdout}${p.stderr}`);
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
    return { version, rows: PARTS.map(({ part, list, word }) => [part, verdict(word, before[list], installed[list], removed[list])]), started: true };
  } finally {
    // A program may still hold a file on Windows: the temporary folder stays then.
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    } catch {}
  }
}

function main(args) {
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

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
