#!/usr/bin/env node
// Does what a person does, with the packed command line, on a machine that is thrown away (docs/specs/operations/real-journeys.md).
// Packs the CLI, installs the packed file with npm and runs each journey in a clean home folder: the real downloads, the real
// `claude` and `codex`, a real Git server and a real terminal for the questions. Only the AI account is missing: nobody signs in.
// Usage: node scripts/check-journeys.mjs [--only=<journey>[,<journey>]]
// It only runs in CI: it installs programs, starts the agent and writes shortcuts and registry keys. Exit code 1 when a check fails.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:https";
import { createRequire } from "node:module";
import { networkInterfaces, tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { windowJourney } from "./journey-window.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const WIN = process.platform === "win32";
const NODE_PTY = "node-pty@1.1.0";
const PROGRAMS = ["@anthropic-ai/claude-code", "@openai/codex"];
const FOLDERS = ["CLAUDE_CONFIG_DIR", "CODEX_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME", "SA_HOME", "SA_NO_NET", "SA_NO_INSTALL"];

/** The environment of a journey: its own home, the packed command first in the PATH, and no key, token or folder of anyone. */
export function environmentFor(home, bin, base = process.env) {
  const env = {};
  for (const [name, value] of Object.entries(base)) if (!FOLDERS.includes(name.toUpperCase()) && !/TOKEN|SECRET|PASSWORD|API_?KEY/i.test(name)) env[name] = value;
  const path = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  env[path] = `${bin}${delimiter}${env[path] ?? ""}`;
  return Object.assign(env, { NO_COLOR: "1", SA_LANG: "en", HOME: home, USERPROFILE: home, APPDATA: join(home, "AppData", "Roaming"), LOCALAPPDATA: join(home, "AppData", "Local") });
}

/** One word of a shell line. The journeys only pass paths, names and addresses: anything a shell would read is refused. */
export function quote(word, win = WIN) {
  if (/["`$\r\n]|%\w+%/.test(word)) throw new Error(`not a plain word: ${word}`);
  return /^[\w@:./=,-]+$/.test(word) ? word : win ? `"${word}"` : `'${word.replaceAll("'", `'\\''`)}'`;
}

/** The files under `folder` that `names` point to, by their path, with the hash of each: what a person would see changed. */
export function filesOf(folder, names) {
  const out = {};
  const walk = (path, name) => {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      if (!existsSync(path)) return;
      try {
        out[name] = createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
      } catch {
        out[name] = "in use by another program";
      }
      return;
    }
    // Codex writes its own skills in `.system`; `.sa-bak` is the copy the manager keeps of a file before changing it.
    for (const e of entries) if (e.name !== ".system" && !e.name.endsWith(".sa-bak")) walk(join(path, e.name), `${name}/${e.name}`);
  };
  for (const name of names) walk(join(folder, name), name);
  return out;
}

/** What is different between two answers of `filesOf`: `+` new, `-` gone, `~` changed. Empty when they are the same. */
export function differences(before, after) {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return names.flatMap((n) => (before[n] === after[n] ? [] : [`${n in before ? (n in after ? "~" : "-") : "+"} ${n}`]));
}

/** The result table; a journey with no check at all did not run, so it failed. */
export function summary(results, platform) {
  const rows = results.map(({ name, checks }) => {
    const bad = checks.filter((c) => !c.ok);
    return `| ${name} | ${checks.length - bad.length} of ${checks.length} | ${bad.map((c) => c.what.replaceAll("|", "\\|")).join("; ") || (checks.length ? "" : "nothing was checked")} |`;
  });
  return { failed: results.some((r) => !r.checks.length || r.checks.some((c) => !c.ok)), text: [`| Journey on ${platform} | Passed | Failed |`, "|---|---|---|", ...rows].join("\n") };
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const show = (text) => console.log(text.trimEnd().split("\n").slice(-60).map((line) => `   | ${line.trimEnd().slice(0, 220)}`).join("\n"));

/** Runs a line in the system's shell, the way a terminal does. `code` is null when it took too long. */
function sh(line, { cwd = REPO, env = process.env, timeout = 300_000 } = {}) {
  return new Promise((done) => {
    const p = spawn(line, { shell: true, cwd, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.setEncoding("utf8").on("data", (d) => (out += d));
    p.stderr.setEncoding("utf8").on("data", (d) => (err += d));
    const timer = setTimeout(() => p.kill(), timeout);
    // `exit` and not `close`: the agent started in the background may keep the pipes.
    p.on("exit", (code) => {
      clearTimeout(timer);
      setTimeout(() => done({ code, out, err, text: out + err }), 200);
    });
    p.on("error", (e) => done({ code: 1, out, err: String(e), text: String(e) }));
  });
}

async function must(line, options) {
  const r = await sh(line, options);
  if (r.code !== 0) {
    show(r.text);
    throw new Error(`"${line.slice(0, 120)}" ended with ${r.code}`);
  }
  return r.out.trim();
}

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** A Git server with https of its own, on 127.0.0.1: Git's own `http-backend` behind Node. */
async function gitServer(folder, key, cert, onRequest) {
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
    const url = new URL(req.url, "https://localhost");
    onRequest(url.pathname);
    const p = spawn("git", ["http-backend"], {
      env: {
        ...process.env, GIT_PROJECT_ROOT: folder, GIT_HTTP_EXPORT_ALL: "1", REQUEST_METHOD: req.method, PATH_INFO: decodeURIComponent(url.pathname), QUERY_STRING: url.search.slice(1),
        CONTENT_TYPE: req.headers["content-type"] ?? "", HTTP_CONTENT_ENCODING: req.headers["content-encoding"] ?? "", GIT_PROTOCOL: req.headers["git-protocol"] ?? "", REMOTE_ADDR: "127.0.0.1",
      },
      stdio: ["pipe", "pipe", "inherit"],
    });
    req.pipe(p.stdin);
    p.stdin.on("error", () => {});
    let head = Buffer.alloc(0);
    let started = false;
    p.stdout.on("data", (chunk) => {
      if (started) return void res.write(chunk);
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf("\r\n\r\n");
      if (end < 0) return;
      started = true;
      for (const line of head.subarray(0, end).toString().split("\r\n")) {
        const [, name, value] = /^([^:]+):\s*(.*)$/.exec(line) ?? [];
        if (name?.toLowerCase() === "status") res.statusCode = Number.parseInt(value, 10);
        else if (name) res.setHeader(name, value);
      }
      res.write(head.subarray(end + 4));
    });
    p.on("close", () => res.end());
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return server;
}

/** What each AI keeps of the person's: compared before and after. */
const OWN = {
  claude: [".claude/CLAUDE.md", ".claude/settings.json", ".claude/skills", ".claude/agents", ".claude/rules", ".agents/skills"],
  cursor: [".cursor", ".agents/skills"],
  codex: [".codex/config.toml", ".codex/AGENTS.md", ".codex/skills", ".agents/skills"],
};
const CURSOR_MCP = { mcpServers: { mine: { command: "node", args: ["mine.js"] } } };
const CODEX_CONFIG = '# my own settings\nmodel = "gpt-5"\n\n[mcp_servers.mine]\ncommand = "node" # kept\nargs = ["mine.js"]\n';

/** Everything the journeys share: the folder, the packed command and the ways to use it. */
class Machine {
  results = [];
  constructor(root) {
    this.root = root;
    // The folder of the first home has a space and accents, as a person's name does.
    this.prefix = join(root, "José da Conceição", "npm");
    this.bin = WIN ? this.prefix : join(this.prefix, "bin");
  }

  async prepare() {
    const tarballs = join(this.root, "packed");
    mkdirSync(tarballs, { recursive: true });
    mkdirSync(this.prefix, { recursive: true });
    await must(`npm pack -w specialist-agent --pack-destination ${quote(tarballs)}`, { timeout: 600_000 });
    const [tgz] = readdirSync(tarballs);
    await must(`npm install --global --prefix ${quote(this.prefix)} ${quote(join(tarballs, tgz))} ${PROGRAMS.join(" ")}`, { cwd: this.root, timeout: 600_000 });
    const pty = join(this.root, "terminal");
    mkdirSync(pty);
    writeFileSync(join(pty, "package.json"), "{}\n");
    await must(`npm install ${NODE_PTY}`, { cwd: pty, timeout: 600_000 });
    this.pty = createRequire(join(pty, "package.json"))("node-pty");
    this.tgz = join(tarballs, tgz);
    const exec = await must("git --exec-path");
    // Git for Windows brings its openssl, out of the PATH.
    const openssl = [join(exec, "..", "..", "..", "usr", "bin", "openssl.exe"), join(exec, "..", "..", "bin", "openssl.exe")].find((f) => WIN && existsSync(f)) ?? "openssl";
    this.key = join(this.root, "key.pem");
    this.cert = join(this.root, "cert.pem");
    await must(`${quote(openssl)} req -x509 -newkey rsa:2048 -nodes -keyout ${quote(this.key)} -out ${quote(this.cert)} -days 2 -subj /CN=localhost -addext subjectAltName=DNS:localhost`);
  }

  /** A person's computer: a clean home with the settings the AIs already had there. */
  home(name, { ais = ["claude", "cursor", "codex"], ownServer = false } = {}) {
    const home = join(this.root, `${name} da Conceição`);
    for (const dir of [["AppData", "Local", "Temp"], ["AppData", "Roaming", "Microsoft", "Windows", "Start Menu", "Programs", "Startup"], ["Desktop"]]) mkdirSync(join(home, ...dir), { recursive: true });
    write(join(home, ".gitconfig"), `[user]\n\tname = Someone\n\temail = someone@example.com\n[init]\n\tdefaultBranch = main\n`);
    // Git then trusts only the certificate of our server: this home reaches no other address.
    if (ownServer) appendFileSync(join(home, ".gitconfig"), `[http]\n\tsslCAInfo = ${this.cert.replaceAll("\\", "/")}\n${WIN ? "\tsslBackend = openssl\n" : ""}`);
    if (ais.includes("claude")) {
      write(join(home, ".claude", "CLAUDE.md"), "Answer in short sentences.\n");
      write(join(home, ".claude", "settings.json"), '{\n    "cleanupPeriodDays": 30\n}\n');
      write(join(home, ".claude", "skills", "my-notes", "SKILL.md"), "---\nname: my-notes\ndescription: How I write my meeting notes.\n---\n\nShort lines.\n");
    }
    if (ais.includes("cursor")) write(join(home, ".cursor", "mcp.json"), `${JSON.stringify(CURSOR_MCP, null, 2)}\n`);
    if (ais.includes("codex")) {
      write(join(home, ".codex", "config.toml"), CODEX_CONFIG);
      write(join(home, ".codex", "AGENTS.md"), "Answer in short sentences.\n");
    }
    const env = environmentFor(home, this.bin);
    const project = join(home, "my project");
    mkdirSync(join(project, ".git"), { recursive: true });
    const run = (line, options = {}) => sh(line, { cwd: project, env, ...options });
    return {
      home, env, project, run,
      path: (...parts) => join(home, ...parts),
      files: (...ais) => filesOf(home, [...new Set(ais.flatMap((ai) => OWN[ai]))]),
      /** The packed command, by its name in the PATH. */
      sa: async (...args) => {
        const r = await run(["specialist-agent", ...args.map((a) => quote(a))].join(" "), { timeout: 420_000 });
        console.log(`   $ specialist-agent ${args.join(" ")}  (${r.code})`);
        show(r.text);
        return r;
      },
      /** The packed command in a real terminal: waits for the question and types the answer. */
      ask: (args, question, answer) => new Promise((done) => {
        const command = join(this.bin, WIN ? "specialist-agent.cmd" : "specialist-agent");
        const term = this.pty.spawn(WIN ? "cmd.exe" : command, WIN ? ["/d", "/c", "specialist-agent", ...args] : args, { cols: 200, rows: 50, cwd: project, env });
        let text = "";
        let answered = false;
        const timer = setTimeout(() => term.kill(), 120_000);
        term.onData((d) => {
          text += d;
          if (answered || !question.test(text)) return;
          answered = true;
          term.write(`${answer}\r`);
        });
        term.onExit(({ exitCode }) => {
          clearTimeout(timer);
          console.log(`   $ specialist-agent ${args.join(" ")}  (terminal, ${exitCode})`);
          show(text);
          done({ code: exitCode, text, answered });
        });
      }),
    };
  }

  async journey(name, only, run) {
    if (only && !only.includes(name)) return;
    console.log(`\n===== ${name}`);
    const checks = [];
    this.results.push({ name, checks });
    const check = (what, ok, detail = "") => {
      checks.push({ what, ok: !!ok });
      console.log(`${ok ? "✓" : "✗"} ${what}${ok || !detail ? "" : `: ${detail}`}`);
    };
    /** Nothing in these files changed. */
    const same = (what, before, after) => check(what, !differences(before, after).length, differences(before, after).join(", "));
    try {
      await run(check, same);
    } catch (e) {
      check(`it went to the end (${e instanceof Error ? e.message : e})`, false);
    }
  }
}

/** The port the agent wrote in its file, only when it is one: it goes into an address. */
export function portOf(state) {
  const port = Number(state?.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("agent.json has no valid port");
  return port;
}

/** The address of a new window, as `open` asks the agent for it: it works once. */
async function entryOf(path, to = "/") {
  const state = readJson(path(".specialist-agent", "agent.json"));
  const base = `http://127.0.0.1:${portOf(state)}`;
  const r = await fetch(`${base}/api/entry`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${state.token}` }, body: "{}", signal: AbortSignal.timeout(30_000) });
  const { code } = await r.json();
  return `${base}/enter?c=${code}&to=${encodeURIComponent(to)}`;
}

/** The window's side of the agent: the same requests, with the key a window opened by the terminal gets. */
async function openWindow(path) {
  const state = readJson(path(".specialist-agent", "agent.json"));
  const port = portOf(state);
  const base = `http://127.0.0.1:${port}`;
  const post = async (route, headers, body) => {
    const r = await fetch(base + route, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(240_000) });
    return r.json();
  };
  const entered = await fetch(await entryOf(path), { redirect: "manual" });
  const headers = { cookie: entered.headers.get("set-cookie").split(";")[0], origin: base, "accept-language": "en" };
  const claim = /#sa-window=(.+)$/.exec(entered.headers.get("location"))[1];
  const { key } = await post("/api/window", headers, { code: claim });
  const call = async (method, ...args) => {
    const r = await post(`/api/call/${method}`, { ...headers, "x-sa-window": key }, args);
    if (!r.ok) throw new Error(`${method}: ${JSON.stringify(r)}`);
    return r.value;
  };
  return {
    call, port,
    /** Clicks and waits for the queue: a job that ran, or null when the click made none. */
    job: async (method, ...args) => {
      const made = await call(method, ...args);
      if (!made) return null;
      for (let i = 0; i < 240; i++) {
        const now = (await call("boot")).jobs.find((j) => j.id === made.id);
        if (["done", "manual", "error", "canceled", "waiting"].includes(now?.state)) {
          console.log(`   job ${method} ${JSON.stringify(args)}: ${now.state}`);
          show(now.log.join("\n"));
          return now;
        }
        await sleep(1000);
      }
      throw new Error(`${method} did not end`);
    },
  };
}

/** The connectors of each AI, as its own file has them. */
const claudeServers = (p) => Object.keys(readJson(p.path(".claude.json"))?.mcpServers ?? {}).sort().join(",");
const cursorServers = (p) => Object.keys(readJson(p.path(".cursor", "mcp.json"))?.mcpServers ?? {}).sort().join(",");

/** The marketplaces an install of ours added and that are still in Claude Code. */
const ourMarketplaces = (p) => {
  const known = readJson(p.path(".claude", "plugins", "known_marketplaces.json")) ?? {};
  return Object.keys(readJson(p.path(".specialist-agent", "marketplaces.json"))?.marketplaces ?? {}).filter((name) => name in known);
};

async function installInClaude(m, check, same) {
  const p = m.home("Ana", { ais: ["claude"] });
  const before = p.files("claude");
  const servers = claudeServers(p);
  check("the command answers its version", (await p.sa("--version")).text.includes(readJson(join(REPO, "packages", "cli", "package.json")).version));
  check("the simulation installs nothing", (await p.sa("install", "emil", "--dry-run")).code === 0 && !differences(before, p.files("claude")).length);
  check("without a terminal and without --yes nothing is installed", (await p.sa("install", "emil")).code !== 0 && !differences(before, p.files("claude")).length);
  check("a skill, a connector and agents install", (await p.sa("install", "emil", "playwright-mcp", "agency-code-agents", "--yes")).code === 0);
  check("a pack installs", (await p.sa("install", "pack:addy-osmani-setup", "--yes")).code === 0);
  const list = await p.run("claude mcp list");
  show(list.text);
  check("claude lists the connector", /playwright/.test(list.text));
  const all = await p.sa("context", "--ai", "claude", "--all");
  check("the list has the skill, the connector and the three agents", ["emil-design-eng", "playwright", "code-reviewer", "minimal-change-engineer", "codebase-onboarding-engineer"].every((n) => all.text.toLowerCase().includes(n)));
  check("installing again is not an error", (await p.sa("install", "emil", "playwright-mcp", "agency-code-agents", "--yes")).code === 0);

  // The author published something new: the clone goes back one commit.
  const clone = p.path("SpecialistAgent", "agency-code-agents");
  check("the agents come from a clone", existsSync(join(clone, ".git")), clone);
  const newest = await must("git rev-parse HEAD", { cwd: clone, env: p.env });
  await must("git fetch --deepen 1", { cwd: clone, env: p.env });
  await must("git reset --hard HEAD~1", { cwd: clone, env: p.env });
  const older = await must("git rev-parse HEAD", { cwd: clone, env: p.env });

  check("the agent starts without being installed", (await p.sa("agent", "start", "--background")).code === 0);
  try {
    const w = await openWindow(p.path);
    let state = await w.call("scan");
    const names = () => state.entries.map((e) => `${e.key}${e.itemId ? `=${e.itemId}` : ""}`).join(" ");
    console.log(`   entries: ${names()}`);
    // The agent may be in the check it makes on its own when it starts.
    for (let i = 0; i < 120 && (state = await w.call("check")).checking; i++) await sleep(1000);
    const agents = state.entries.find((e) => e.itemId === "agency-code-agents" && e.can.update);
    check("the window says the agents have an update", state.statuses[agents?.key]?.status === "update", JSON.stringify(state.statuses[agents?.key]));
    if (agents) {
      check("the update runs", (await w.job("update", [agents.key]))?.state === "done");
      check("the clone is at the newest commit", (await must("git rev-parse HEAD", { cwd: clone, env: p.env })) === newest);
      check("the rollback runs", (await w.job("rollback", agents.key))?.state === "done");
      check("the clone is back at the commit before", (await must("git rev-parse HEAD", { cwd: clone, env: p.env })) === older);
    }
    // Everything that came in goes out by the window; the journey "terminal" does the same without it.
    for (let i = 0; i < 40; i++) {
      state = await w.call("scan");
      const next = state.entries.find((e) => e.can.remove && e.itemId && e.source !== "program");
      if (!next) break;
      const job = await w.job("remove", next.key);
      check(`removes ${next.key}`, job?.state === "done", job?.state);
      if (job?.state !== "done") break;
    }
    state = await w.call("scan");
    console.log(`   entries: ${names()}`);
  } finally {
    check("the agent stops", (await p.sa("agent", "stop")).code === 0);
  }
  check("the connectors are what they were", claudeServers(p) === servers, claudeServers(p));
  // `claude plugin` rewrites settings.json: the person's own settings are compared by what they say.
  const { extraKnownMarketplaces, enabledPlugins, ...own } = readJson(p.path(".claude", "settings.json")) ?? {};
  check("no marketplace of ours stays", !Object.keys(extraKnownMarketplaces ?? {}).length && !ourMarketplaces(p).length, JSON.stringify({ extraKnownMarketplaces, known: ourMarketplaces(p) }));
  check("the person's settings are what they were", JSON.stringify(own) === '{"cleanupPeriodDays":30}' && !Object.keys(enabledPlugins ?? {}).length, JSON.stringify({ own, enabledPlugins }));
  const after = p.files("claude");
  after[".claude/settings.json"] = before[".claude/settings.json"];
  same("the other files of Claude Code are what they were", before, after);
}

/** What the window does with what is installed, only with the terminal: list, update, roll back, remove and bring back. */
async function terminal(m, check, same) {
  const p = m.home("Ines", { ais: ["claude", "cursor"] });
  // The person has a plugin of their own, from a marketplace they added.
  const market = p.path("my marketplace");
  write(join(market, ".claude-plugin", "marketplace.json"), JSON.stringify({ name: "my-own", owner: { name: "Someone" }, plugins: [{ name: "my-tool", description: "Mine.", source: "./my-tool" }] }));
  write(join(market, "my-tool", ".claude-plugin", "plugin.json"), JSON.stringify({ name: "my-tool", version: "1.0.0", description: "Mine." }));
  write(join(market, "my-tool", "commands", "hello.md"), "Say hello.\n");
  for (const line of [`claude plugin marketplace add ${quote(market)}`, "claude plugin install my-tool@my-own --scope user"]) {
    const r = await p.run(line, { timeout: 300_000 });
    show(r.text);
    check(`the person runs: ${line.split(" ").slice(0, 4).join(" ")}`, r.code === 0);
  }
  const settings = () => {
    const { enabledPlugins = {}, extraKnownMarketplaces = {}, ...own } = readJson(p.path(".claude", "settings.json")) ?? {};
    return JSON.stringify([own, enabledPlugins, Object.keys(extraKnownMarketplaces)]);
  };
  const markets = () => Object.keys(readJson(p.path(".claude", "plugins", "known_marketplaces.json")) ?? {}).sort().join(",");
  const files = () => {
    const all = p.files("claude", "cursor");
    delete all[".claude/settings.json"];
    return all;
  };
  const [before, servers, settingsBefore, marketsBefore] = [files(), claudeServers(p), settings(), markets()];

  check("skills, a connector, agents and a pack with plugins install", (await p.sa("install", "emil", "playwright-mcp", "agency-code-agents", "pack:addy-osmani-setup", "--yes")).code === 0);
  check("a skill installs in Cursor", (await p.sa("install", "emil", "--ai", "cursor", "--yes")).code === 0);
  check("the install added a marketplace", markets() !== marketsBefore, markets());
  const list = async () => {
    const r = await p.run("specialist-agent list --json", { timeout: 420_000 });
    return JSON.parse(r.out).items;
  };
  const text = await p.sa("list");
  check("the list has each AI and the person's own plugin", text.code === 0 && ["Claude Code (", "Cursor (", "my-tool"].every((n) => text.text.includes(n)));
  let items = await list();
  const idOf = (catalog, ai = "claude") => items.find((i) => i.catalog === catalog && i.ai === ai)?.id;
  check("the JSON list has what was installed in each AI", idOf("emil") && idOf("emil", "cursor") && idOf("playwright-mcp") && idOf("agency-code-agents"), JSON.stringify(items.map((i) => i.id)));

  // The author published something new: the clone goes back one commit.
  const clone = p.path("SpecialistAgent", "agency-code-agents");
  const head = () => must("git rev-parse HEAD", { cwd: clone, env: p.env });
  const newest = await head();
  await must("git fetch --deepen 1", { cwd: clone, env: p.env });
  await must("git reset --hard HEAD~1", { cwd: clone, env: p.env });
  const older = await head();
  const offered = await p.sa("update");
  check("update lists the agents and changes nothing", offered.code === 0 && offered.text.includes(newest.slice(0, 7)) && (await head()) === older);
  check("the list says it has an update", (await list()).find((i) => i.catalog === "agency-code-agents")?.status === "update");
  const plan = await p.sa("update", "agency-code-agents", "--dry-run", "--explain");
  check("the plan names the item in English", plan.text.includes(readJson(join(REPO, "catalog", "catalog.json")).items.find((i) => i.id === "agency-code-agents").en.name), "");
  check("the plan shows the versions and changes nothing", plan.code === 0 && plan.text.includes(`${older.slice(0, 7)} → ${newest.slice(0, 7)}`) && (await head()) === older);
  const no = await p.ask(["update", "agency-code-agents"], /\[y\/N\]/, "n");
  check("the terminal asks, and no changes nothing", no.answered && no.code === 0 && (await head()) === older);
  const yes = await p.ask(["update", "agency-code-agents"], /\[y\/N\]/, "y");
  check("yes updates to the newest commit", yes.answered && yes.code === 0 && (await head()) === newest);
  check("the rollback goes back to the commit before", (await p.sa("rollback", "agency-code-agents", "--yes")).code === 0 && (await head()) === older);
  check("the update takes it to the newest commit again", (await p.sa("update", "agency-code-agents", "--yes")).code === 0 && (await head()) === newest);

  // With the agent running, the window sees what the terminal did.
  check("the agent starts", (await p.sa("agent", "start", "--background")).code === 0);
  try {
    const w = await openWindow(p.path);
    const has = async (id) => (await w.call("boot")).state.entries.some((e) => e.ai === "claude" && e.itemId === id);
    // The agent answers before its first read ends.
    await w.call("scan");
    check("the window has the connector", await has("playwright-mcp"));
    check("the connector leaves by the terminal", (await p.sa("remove", idOf("playwright-mcp"), "--yes")).code === 0);
    check("the window does not have it any more", !(await has("playwright-mcp")));
    check("it comes back", (await p.sa("remove", "--undo", "--yes")).code === 0 && /playwright/.test(claudeServers(p)));
    check("the window has it again", await has("playwright-mcp"));
  } finally {
    check("the agent stops", (await p.sa("agent", "stop")).code === 0);
  }

  const installed = files();
  const some = [idOf("emil"), idOf("agency-code-agents"), idOf("playwright-mcp")];
  check("the simulation of a removal removes nothing", (await p.sa("remove", ...some, "--dry-run")).code === 0 && !differences(installed, files()).length);
  check("a skill, agents and a connector leave", (await p.sa("remove", ...some, "--yes")).code === 0);
  check("they are out of Claude Code", claudeServers(p) === servers && !existsSync(p.path(".claude", "skills", "emil-design-eng")) && !existsSync(clone));
  check("they come back", (await p.sa("remove", "--undo", "--yes")).code === 0 && /playwright/.test(claudeServers(p)));
  same("the files are what they were before the removal", installed, files());
  const plugin = items.find((i) => i.ai === "claude" && i.catalog && i.id.startsWith("claude:plugin:"))?.id;
  check("a plugin leaves and comes back", !!plugin && (await p.sa("remove", plugin, "--yes")).code === 0 && !(await list()).some((i) => i.id === plugin) && (await p.sa("remove", "--undo", "--yes")).code === 0 && (await list()).some((i) => i.id === plugin), plugin);

  items = await list();
  const left = [];
  for (const { id, ai, catalog } of items) if (ai && catalog && (await p.sa("remove", id, "--yes")).code !== 0) left.push(id);
  check("everything that came in is removed", !left.length, left.join(", "));
  check("the marketplaces are only the ones the person had", markets() === marketsBefore, `${marketsBefore} -> ${markets()}`);
  check("the settings of Claude Code say what they said", settings() === settingsBefore, `${settingsBefore} -> ${settings()}`);
  check("the connectors are what they were", claudeServers(p) === servers, claudeServers(p));
  same("the other files are what they were", before, files());
}

/** A real plugin and two real npm programs, each one version behind: updated and rolled back by the terminal, removed by the window and brought back by the terminal. */
async function realUpdates(m, check) {
  const p = m.home("Livia", { ais: ["claude"] });
  // The npm programs of this person go to a folder of this home, and not to the machine's.
  const prefix = p.path("npm programs");
  mkdirSync(prefix);
  for (const name of Object.keys(p.env)) if (/^npm_config_prefix$/i.test(name)) delete p.env[name];
  p.env.npm_config_prefix = prefix;
  const path = Object.keys(p.env).find((k) => k.toUpperCase() === "PATH");
  p.env[path] = `${WIN ? prefix : join(prefix, "bin")}${delimiter}${p.env[path]}`;
  const globalVersion = (name) => readJson(join(prefix, ...(WIN ? [] : ["lib"]), "node_modules", name, "package.json"))?.version;
  const published = async (name) => JSON.parse(await must(`npm view ${quote(name)} versions --json`, { env: p.env })).filter((v) => /^\d+\.\d+\.\d+$/.test(v));

  // openspec: the catalog says which version. pixel-agents: the newest one.
  const line = readJson(join(REPO, "catalog", "catalog.json")).items.find((i) => i.id === "openspec").i.c[0];
  const [, spec, pinned] = /(\S+)@(\d+\.\d+\.\d+)$/.exec(line);
  const [specs, pixels] = [await published(spec), await published("pixel-agents")];
  const olderSpec = specs[specs.indexOf(pinned) - 1];
  const [olderPixel, newestPixel] = pixels.slice(-2);
  console.log(`   ${spec}: ${olderSpec}, the catalog's ${pinned}, the newest ${specs.at(-1)}. pixel-agents: ${olderPixel}, ${newestPixel}`);
  await must(`npm install -g ${quote(`${spec}@${olderSpec}`)} ${quote(`pixel-agents@${olderPixel}`)}`, { cwd: p.project, env: p.env });
  check("two npm programs are one version behind", globalVersion(spec) === olderSpec && globalVersion("pixel-agents") === olderPixel);

  // claude-hud: the marketplace goes back to before the last change of version, and the plugin is installed from there.
  const plugin = "claude-hud@claude-hud";
  const pluginVersion = () => readJson(p.path(".claude", "plugins", "installed_plugins.json"))?.plugins?.[plugin]?.[0]?.version;
  check("the plugin installs", (await p.sa("install", "claude-hud", "--yes")).code === 0);
  const newest = pluginVersion();
  const market = p.path(".claude", "plugins", "marketplaces", "claude-hud");
  const git = (args) => must(`git ${args}`, { cwd: market, env: p.env });
  // Claude Code may clone the marketplace again, with only the last commit, when it updates it.
  const wholeHistory = async () => {
    if ((await git("rev-parse --is-shallow-repository")) === "true") await git("fetch --unshallow");
  };
  await wholeHistory();
  let older, before;
  for (const commit of (await git("log --format=%H -- .claude-plugin/plugin.json")).split(/\s+/)) {
    older = JSON.parse(await git(`show ${commit}:.claude-plugin/plugin.json`)).version;
    if (older === newest) continue;
    before = commit;
    break;
  }
  // From nothing each time: on Windows Claude Code installs the newest version again when it still has it from before.
  const claudePlugin = (args) => must(`claude plugin ${args}`, { cwd: p.project, env: p.env });
  const goBack = async () => {
    await claudePlugin(`uninstall ${plugin}`);
    await claudePlugin("marketplace remove claude-hud");
    rmSync(p.path(".claude", "plugins", "cache", "claude-hud"), { recursive: true, force: true });
    await claudePlugin("marketplace add jarrodwatts/claude-hud");
    await wholeHistory();
    await git(`reset --hard ${before}`);
    await claudePlugin(`install ${plugin}`);
  };
  await goBack();
  check("the plugin is one version behind", older && older !== newest && pluginVersion() === older, `${older}, ${newest}, ${pluginVersion()}`);

  const offered = await p.sa("update");
  check("update offers the three, openspec only up to the catalog's version", offered.code === 0 && [`${olderSpec} → ${pinned}`, `${olderPixel} → ${newestPixel}`, `${older} → ${newest}`].every((t) => offered.text.includes(t)));
  check("the three update", (await p.sa("update", "openspec", "pixel-agents", "claude-hud", "--yes")).code === 0);
  check("the plugin is at the newest version", pluginVersion() === newest, pluginVersion());
  check("openspec is at the catalog's version and runs", globalVersion(spec) === pinned && (await p.run("openspec --version")).out.includes(pinned), globalVersion(spec));
  check("pixel-agents is at the newest version", globalVersion("pixel-agents") === newestPixel, globalVersion("pixel-agents"));
  check("nothing else has an update from here", (await p.sa("update", "openspec", "pixel-agents", "claude-hud", "--yes")).code === 0 && globalVersion(spec) === pinned);

  const page = await p.sa("rollback", "claude-hud", "--yes");
  check("the rollback of the plugin prints the page of its version and changes nothing", page.code === 0 && page.text.includes(`https://github.com/jarrodwatts/claude-hud/releases?q=${older}&expanded=true`) && pluginVersion() === newest);
  check("the rollback of the npm programs installs the versions before", (await p.sa("rollback", "openspec", "--yes")).code === 0 && (await p.sa("rollback", "pixel-agents", "--yes")).code === 0 && globalVersion(spec) === olderSpec && globalVersion("pixel-agents") === olderPixel);

  // The window removes, the terminal brings back. The plugin leaves in the version before: its marketplace has a newer one.
  await goBack();
  check("the plugin is one version behind again", pluginVersion() === older, pluginVersion());
  check("a skill and a connector install", (await p.sa("install", "emil", "playwright-mcp", "--yes")).code === 0);
  const skills = filesOf(p.home, [".claude/skills"]);
  check("the agent starts", (await p.sa("agent", "start", "--background")).code === 0);
  try {
    const w = await openWindow(p.path);
    const { entries } = await w.call("scan");
    check("the plugin is still one version behind", pluginVersion() === older, `${pluginVersion()}, the window says ${entries.find((e) => e.itemId === "claude-hud")?.version}`);
    for (const id of ["emil", "playwright-mcp", "openspec", "claude-hud"]) {
      const job = await w.job("remove", entries.find((e) => e.itemId === id)?.key);
      check(`the window removes ${id}`, job?.state === "done", job?.state);
    }
  } finally {
    check("the agent stops", (await p.sa("agent", "stop")).code === 0);
  }
  check("the four left", !pluginVersion() && !globalVersion(spec) && !claudeServers(p) && !existsSync(p.path(".claude", "skills", "emil-design-eng")));
  const plan = await p.sa("remove", "--undo", "--dry-run");
  check("the plan says the version the plugin left in and the one it comes back in", plan.code === 0 && plan.text.includes(older) && plan.text.includes(newest) && !pluginVersion());
  for (const id of ["claude-hud", "openspec", "playwright-mcp", "emil"]) check(`the terminal brings back ${id}`, (await p.sa("remove", "--undo", "--yes")).code === 0);
  check("the plugin is back in the version its marketplace has", pluginVersion() === newest, pluginVersion());
  check("openspec is back in the version that left", globalVersion(spec) === olderSpec, globalVersion(spec));
  check("the connector is back", claudeServers(p).includes("playwright"), claudeServers(p));
  const lost = differences(skills, filesOf(p.home, [".claude/skills"]));
  check("the skill is back as it was", !lost.length, lost.join(", "));
}

async function installInOther(m, ai, check, same) {
  const p = m.home(ai === "cursor" ? "Bruno" : "Carla", { ais: [ai] });
  const before = p.files(ai);
  check("a skill and a connector install", (await p.sa("install", "emil", "playwright-mcp", "supabase-mcp", "--ai", ai, "--yes")).code === 0);
  check("a pack installs", (await p.sa("install", "pack:codex-cursor-essentials", "--ai", ai, "--yes")).code === 0);
  const agents = await p.sa("install", "agency-code-agents", "--ai", ai, "--yes");
  check("agents, which are only for Claude Code, are left out and it says so", /Claude Code/.test(agents.text) && !existsSync(p.path(".claude", "agents")));
  const listed = await p.sa("context", "--ai", ai, "--all");
  check("the list has the skill and the connectors", ["emil-design-eng", "playwright", "supabase", "mine"].every((n) => listed.text.includes(n)));
  if (ai === "codex") {
    // On Windows Codex asks the system for the home folder, whatever USERPROFILE says: here it is told which one.
    const own = await p.run("codex mcp list", { env: { ...p.env, CODEX_HOME: p.path(".codex") } });
    show(own.text);
    check("codex lists the connectors", ["playwright", "supabase", "mine"].every((n) => own.text.includes(n)));
    check("the comments of config.toml stay", read(p.path(".codex", "config.toml")).startsWith(CODEX_CONFIG.trimEnd()));
  } else check("mcp.json has the connectors and the person's own", ["mine", "playwright", "supabase"].every((n) => cursorServers(p).split(",").includes(n)), cursorServers(p));
  const installed = p.files(ai);
  check("installing again is not an error", (await p.sa("install", "emil", "playwright-mcp", "--ai", ai, "--yes")).code === 0);
  same("installing again changes no file", installed, p.files(ai));

  // The names that came in, from the files themselves.
  const skills = [...new Set(differences(before, installed).flatMap((d) => /^\+ \.\w+\/skills\/([^/]+)\//.exec(d)?.[1] ?? []))];
  const connectors = ai === "cursor" ? cursorServers(p).split(",").filter((n) => n !== "mine") : [...read(p.path(".codex", "config.toml")).matchAll(/^\[mcp_servers\.([\w-]+)\]/gm)].map((x) => x[1]).filter((n) => n !== "mine");
  console.log(`   skills: ${skills.join(" ")}; connectors: ${connectors.join(" ")}`);
  check("the simulation of a removal removes nothing", (await p.sa("remove", "playwright", "--ai", ai, "--dry-run")).code === 0 && !differences(installed, p.files(ai)).length);
  const left = [];
  for (const name of [...connectors, ...skills]) if ((await p.sa("remove", name, "--ai", ai, "--yes")).code !== 0) left.push(name);
  check("everything that came in is removed", !left.length, left.join(", "));
  same("the files of the AI are what they were", before, p.files(ai));
}

async function rules(m, check, same) {
  const p = m.home("Davi");
  const RULE = "rule-focused-changes";
  const before = p.files("claude", "cursor", "codex");
  const project = () => filesOf(p.project, ["AGENTS.md", "CLAUDE.md", ".cursor", ".claude"]);
  write(join(p.project, "AGENTS.md"), "# My project\n\nUse tabs.\n");
  const start = project();
  for (const ai of ["claude", "codex"]) check(`the rule is downloaded and installed in ${ai}`, (await p.sa("rules", "install", RULE, "--ai", ai, "--yes")).code === 0);
  check("the person's text stays in the AGENTS.md of Codex", read(p.path(".codex", "AGENTS.md")).startsWith("Answer in short sentences.\n") && read(p.path(".codex", "AGENTS.md")).length > 100);
  check("Cursor asks for a project and changes nothing", (await p.sa("rules", "install", RULE, "--ai", "cursor", "--yes")).code === 1);
  check("the rule goes into the project for the three", (await p.sa("rules", "install", RULE, "--ai", "all", "--project", "--yes")).code === 0);
  check("the project changed", differences(start, project()).length >= 2, differences(start, project()).join(", "));
  const list = await p.sa("rules");
  check("the list shows the rule", list.text.includes(RULE));
  check("an unknown rule is refused", (await p.sa("rules", "install", "no-such-rule", "--yes")).code === 1);
  check("the rule leaves the project", (await p.sa("rules", "remove", RULE, "--ai", "all", "--project", "--yes")).code === 0);
  same("the project is what it was", start, project());
  for (const ai of ["claude", "codex"]) check(`the rule leaves ${ai}`, (await p.sa("rules", "remove", RULE, "--ai", ai, "--yes")).code === 0);
  same("the files of the AIs are what they were", before, p.files("claude", "cursor", "codex"));
  check("the rule comes back to Codex", (await p.sa("remove", "--undo", "--yes")).code === 0 && read(p.path(".codex", "AGENTS.md")).includes(RULE));
  check("the rule comes back to Claude Code by its name", (await p.sa("remove", "--undo", RULE, "--yes")).code === 0 && (await p.sa("rules", "remove", RULE, "--ai", "all", "--yes")).code === 0);
  same("the files of the AIs are what they were again", before, p.files("claude", "cursor", "codex"));
  check("unify creates the CLAUDE.md", (await p.sa("rules", "unify", "--yes")).code === 0);
  check("the CLAUDE.md reads AGENTS.md", read(join(p.project, "CLAUDE.md")).includes("@AGENTS.md"));
  const unified = project();
  check("unify again changes nothing", (await p.sa("rules", "unify", "--yes")).code === 0);
  same("the project did not change again", unified, project());
}

async function profile(m, check, same) {
  const p = m.home("Elisa", { ais: ["claude"] });
  check("the skills install", (await p.sa("install", "emil", "playwright-mcp", "--yes")).code === 0);
  const before = p.files("claude");
  const servers = claudeServers(p);
  check("without a terminal nothing changes", (await p.sa("profile", "video")).code === 1 && !differences(before, p.files("claude")).length);
  const no = await p.ask(["profile", "video"], /\[y\/N\]/, "n");
  check("the terminal asks, and no changes nothing", no.answered && no.code === 0 && !differences(before, p.files("claude")).length);
  const yes = await p.ask(["profile", "video"], /\[y\/N\]/, "y");
  check("yes applies the profile", yes.answered && yes.code === 0);
  check("the skill went to the library", !existsSync(p.path(".claude", "skills", "emil-design-eng", "SKILL.md")));
  check("the list says which one is active", /active.*video/.test((await p.sa("profile")).text));
  const back = await p.ask(["profile", "--restore"], /\[y\/N\]/, "y");
  check("the restore asks and goes back", back.answered && back.code === 0);
  // The router and its connector stay after the last item returns (core/controller-router-and-suggestion.md).
  const changed = differences(before, p.files("claude"));
  check("the files are what they were, and the router stays", changed.join() === "+ .claude/skills/specialist-router/SKILL.md", changed.join(", "));
  check("the connectors are what they were, and the router's stays", claudeServers(p) === `${servers},specialist-agent`, `${servers} -> ${claudeServers(p)}`);
}

async function backup(m, check, same) {
  const bare = join(m.root, "backup of José.git");
  await must(`git init --bare --initial-branch=main ${quote(bare)}`);
  const one = m.home("Fabio", { ais: ["claude"] });
  const two = m.home("Gabi", { ais: ["claude"] });
  const stored = async (p) => (await p.sa("library", "list")).text;
  check("the skills install", (await one.sa("install", "emil", "playwright-mcp", "agency-code-agents", "--yes")).code === 0);
  check("a skill goes to the library", (await one.sa("library", "store", "emil-design-eng", "--ai", "claude")).code === 0);
  check("the simulation sends nothing", (await one.sa("backup", "push", bare, "--dry-run")).code === 0 && !(await sh("git log --oneline main", { cwd: bare })).out);
  check("the first send", (await one.sa("backup", "push", bare, "--yes")).code === 0);
  check("the same again is up to date", /up to date/.test((await one.sa("backup", "push", "--yes")).text));
  check("the other computer brings it", (await two.sa("backup", "pull", bare, "--yes")).code === 0);
  check("the skill is in its library", (await stored(two)).includes("emil-design-eng"));
  check("the skill can be used there", (await two.sa("library", "return", "emil-design-eng", "--ai", "claude")).code === 0 && read(two.path(".claude", "skills", "emil-design-eng", "SKILL.md")).includes("name:"));
  check("a change: a connector and an agent go to the library", (await one.sa("library", "store", "playwright", "engineering-code-reviewer", "--ai", "claude")).code === 0);
  check("the second send", (await one.sa("backup", "push", "--yes")).code === 0);
  check("the other computer has to bring it before sending", (await two.sa("backup", "push", "--yes")).code === 1);
  check("it brings the change", (await two.sa("backup", "pull", "--yes")).code === 0);
  check("the change is there", /code-reviewer/.test(await stored(two)));
  check("then it can send", (await two.sa("backup", "push", "--yes")).code === 0);
  const history = await one.sa("backup", "history", "--all");
  check("the history has the two sends", history.code === 0 && (history.text.match(/^ {2}\d{4}-\d\d-\d\d /gm) ?? []).length >= 2);
  // Going back: what this computer has is not replaced, and what left comes in again.
  const kept = one.files("claude");
  check("the first computer brings its own backup and nothing is replaced", (await one.sa("backup", "pull", "--yes")).code === 0);
  same("its files did not change", kept, one.files("claude"));
}

async function privateCatalog(m, check, same) {
  const served = join(m.root, "served");
  const repo = async (name, files) => {
    const work = join(m.root, "work", name);
    for (const [file, text] of Object.entries(files)) write(join(work, file), text);
    const git = (line) => must(`git -c user.name=Team -c user.email=team@example.com ${line}`, { cwd: work });
    if (!existsSync(join(work, ".git"))) {
      await git("init --initial-branch=main");
      await must(`git init --bare --initial-branch=main ${quote(join(served, `${name}.git`))}`);
      await must("git config uploadpack.allowFilter true", { cwd: join(served, `${name}.git`) });
      await git(`remote add origin ${quote(join(served, `${name}.git`))}`);
    }
    await git("add -A");
    await git("commit -m change");
    await git("push origin main");
  };
  mkdirSync(served, { recursive: true });
  const asked = new Set();
  const server = await gitServer(served, m.key, m.cert, (path) => asked.add(path));
  try {
    const at = `https://localhost:${server.address().port}`;
    const item = (id, name) => ({ id, name, repo: `our-team/${id}`, kind: "skill", env: ["ccpc"], sub: "Our review rules", i: { t: "skilldir", url: `${at}/${id}.git`, dir: id } });
    const catalog = (...items) => ({ "catalog.json": `${JSON.stringify({ version: 1, items }, null, 2)}\n` });
    const skill = (name) => ({ "SKILL.md": `---\nname: ${name}\ndescription: How our team reviews a change.\n---\n\nRead the tests first.\n` });
    await repo("our-review", skill("our-review"));
    await repo("our-release", skill("our-release"));
    await repo("catalog", catalog(item("our-review", "Our review")));
    const p = m.home("Heitor", { ais: ["claude"], ownServer: true });
    const before = filesOf(p.home, [".specialist-agent/private-catalog"]);
    check("an address with a password is refused", (await p.sa("private", "add", "https://someone:word@localhost/catalog.git", "--yes")).code === 1);
    check("without --yes and a terminal nothing is saved", (await p.sa("private", "add", `${at}/catalog.git`)).code === 1);
    same("nothing was saved", before, filesOf(p.home, [".specialist-agent/private-catalog"]));
    check("the catalog is added", (await p.sa("private", "add", `${at}/catalog.git`, "--yes")).code === 0 && asked.size > 0);
    check("its item is in the list", (await p.sa("catalog", "our-review")).text.includes("our-review"));
    check("its item installs", (await p.sa("install", "our-review", "--yes")).code === 0 && read(p.path(".claude", "skills", "our-review", "SKILL.md")).includes("Read the tests first."));
    await repo("catalog", catalog(item("our-review", "Our review"), item("our-release", "Our release")));
    check("the new item is not there before the update", (await p.sa("install", "our-release", "--dry-run")).code === 1);
    check("the update brings it", (await p.sa("private", "update")).code === 0 && (await p.sa("install", "our-release", "--dry-run")).code === 0);
    await repo("catalog", { "catalog.json": "{ broken" });
    check("a broken catalog is refused and the copy stays", (await p.sa("private", "update")).code === 1 && (await p.sa("install", "our-release", "--dry-run")).code === 0);
    const bare = join(m.root, "private backup.git");
    await must(`git init --bare --initial-branch=main ${quote(bare)}`);
    await p.sa("library", "store", "our-review", "--ai", "claude");
    const sent = await p.sa("backup", "push", bare, "--yes");
    check("the backup leaves the private item out", /our-review: is from a private catalog/.test(sent.text) && !(await sh("git ls-tree -r --name-only main", { cwd: bare })).out.includes("our-review"));
    check("the catalog is removed", (await p.sa("private", "remove", "--yes")).code === 0);
    same("nothing of it is left", before, filesOf(p.home, [".specialist-agent/private-catalog"]));
    check("its item is unknown again", (await p.sa("install", "our-release", "--dry-run")).code === 1);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

async function policy(m, check, same) {
  const p = m.home("Iris");
  const before = p.files("claude", "cursor", "codex");
  check("without a policy it says so", /No policy/.test((await p.sa("policy")).text));
  write(join(p.project, "specialist-policy.json"), `${JSON.stringify({ version: 1, forbidden: { items: ["emil"], owners: ["supabase"] } }, null, 2)}\n`);
  for (const [id, ai] of [["emil", "claude"], ["emil", "cursor"], ["supabase-mcp", "codex"]]) check(`the policy of the project refuses ${id} in ${ai}`, (await p.sa("install", id, "--ai", ai, "--yes")).code === 1);
  same("nothing was installed", before, p.files("claude", "cursor", "codex"));
  write(p.path(".specialist-agent", "policy.json"), `${JSON.stringify({ version: 1, required: ["playwright-mcp"] }, null, 2)}\n`);
  const missing = await p.sa("policy", "--json");
  const audit = (() => {
    try {
      return JSON.parse(missing.out);
    } catch {
      return null;
    }
  })();
  check("the machine's policy asks for a connector that is missing", missing.code === 1 && audit?.missing?.includes("playwright-mcp"), JSON.stringify(audit));
  check("the required connector installs", (await p.sa("install", "playwright-mcp", "--yes")).code === 0);
  check("the computer follows the policy", (await p.sa("policy")).code === 0);
  check("the required connector cannot leave", (await p.sa("library", "store", "playwright", "--ai", "claude")).code === 1 && claudeServers(p).includes("playwright"));
  write(join(p.project, "specialist-policy.json"), "{ broken");
  check("a policy that cannot be read refuses everything", (await p.sa("install", "microsoft-learn", "--yes")).code !== 0 && !claudeServers(p).includes("microsoft"));
}

async function reading(m, check, same) {
  const p = m.home("Joana");
  check("the skill installs in two AIs", (await p.sa("install", "emil", "--yes")).code === 0 && (await p.sa("install", "emil", "playwright-mcp", "--ai", "codex", "--yes")).code === 0);
  const before = p.files("claude", "cursor", "codex");
  const analysis = await p.sa("analyze", "https://github.com/emilkowalski/skills", "--yes");
  check("a public repository is analyzed", analysis.code === 0 && /License/i.test(analysis.text));
  check("an address that is not of GitHub is refused", (await p.sa("analyze", "https://example.com/a/b", "--yes")).code !== 0);
  check("a repository that does not exist is an error", (await p.sa("analyze", "https://github.com/howlks/there-is-no-such-repository", "--yes")).code === 1);
  const skill = p.path(".claude", "skills", "my-notes", "SKILL.md");
  write(join(p.project, ".claude", "skills", "my-notes", "SKILL.md"), readFileSync(skill, "utf8"));
  const overlap = await p.sa("overlap", "--folder", p.home);
  check("overlap finds the skill that is in two places", overlap.code === 0 && overlap.text.includes("my-notes"));
  const report = await p.sa("report", "--json");
  const parsed = (() => {
    try {
      return JSON.parse(report.out);
    } catch {
      return null;
    }
  })();
  check("the security report is JSON", [0, 2].includes(report.code) && parsed);
  check("the report does not carry the home folder", !report.out.includes(JSON.stringify(p.home).slice(1, -1)));
  check("the report is saved to a file", (await p.sa("report", "--file", "report.md", "--no-fail")).code === 0 && read(join(p.project, "report.md")).length > 200);
  check("context shows the three AIs", ["Claude Code", "Cursor", "Codex"].every(((text) => (n) => text.includes(n))((await p.sa("context")).text)));
  const measured = await p.sa("context", "--ai", "codex", "--measure");
  check("the connector starts and its tools are measured", /playwright: \d+ tools/.test(measured.text));
  same("reading changed no file of the AIs", before, p.files("claude", "cursor", "codex"));
}

async function agent(m, check, same) {
  const p = m.home("Karina", { ais: ["claude"] });
  const before = filesOf(p.home, ["."]);
  const answers = (host, port) => fetch(`http://${host}:${port}/health`, { signal: AbortSignal.timeout(5000) }).then((r) => r.json(), () => null);
  check("before, the agent is stopped", /stopped/.test((await p.sa("agent", "status")).text));
  check("open installs and starts the agent", (await p.sa("open", "--no-window")).code === 0);
  const port = portOf(readJson(p.path(".specialist-agent", "agent.json")));
  check("it answers on 127.0.0.1", (await answers("127.0.0.1", port))?.app === "specialist-agent");
  const outside = Object.values(networkInterfaces()).flat().filter((i) => i.family === "IPv4" && !i.internal).map((i) => i.address);
  check("it does not answer on the network", (await Promise.all(outside.map((ip) => answers(ip, port)))).every((r) => !r));
  check("status says it is running", (await p.sa("agent", "status")).text.includes(`http://127.0.0.1:${port}`));
  const verify = async (...args) => {
    const r = await p.run(["node", quote(join(REPO, "scripts", "check-agent.mjs")), ...args].join(" "));
    show(r.text);
    return r.code === 0;
  };
  check("the shortcuts, the links and the window are there", await verify());
  check("opening again is the same agent", (await p.sa("open", "--no-window")).code === 0 && readJson(p.path(".specialist-agent", "agent.json")).port === port);
  check("stop", (await p.sa("agent", "stop")).code === 0 && !(await answers("127.0.0.1", port)));
  check("start", (await p.sa("agent", "start", "--background")).code === 0);
  check("uninstall", (await p.sa("agent", "uninstall", "--all-data")).code === 0);
  check("the folder, the shortcuts, the links and the port are gone", await verify("--removido"));
  // The check above opens a window in the browser (after which an empty mimeapps.list is there), and the agent asks `claude` and `npm` for their versions: those programs keep files of their own.
  const others = /google-chrome|Google\/Chrome|Microsoft\/(?!Windows\/Start Menu)|\.npm\/|npm-cache|\.claude\.json|\.claude\/backups|\.local\/share\/(?!applications)|\.cache\//;
  const mime = join(".local", "share", "applications", "mimeapps.list");
  const left = differences(before, filesOf(p.home, ["."])).filter((d) => !others.test(d) && !(d.endsWith("/applications/mimeapps.list") && !read(p.path(mime)).includes("specialist-agent")));
  check("nothing of ours is left in the home folder", !left.length, left.join(", "));
}

const JOURNEYS = {
  agent,
  "install-claude": installInClaude,
  "install-cursor": (m, ...rest) => installInOther(m, "cursor", ...rest),
  "install-codex": (m, ...rest) => installInOther(m, "codex", ...rest),
  terminal,
  "real-updates": realUpdates,
  rules, profile, backup,
  "private-catalog": privateCatalog,
  policy, reading,
  window: (m, check) => windowJourney(m, check, { entryOf, openWindow, must, quote, read, readJson, show, write }),
};
export const JOURNEY_NAMES = Object.keys(JOURNEYS);

async function main(args) {
  if (process.env.CI !== "true") {
    console.error("The journeys only run in CI: they install programs, start the agent and write shortcuts and registry keys.");
    return 1;
  }
  const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
  const unknown = only?.find((n) => !JOURNEYS[n]);
  if (unknown !== undefined) {
    console.error(`Unknown journey: ${unknown}. Use: ${JOURNEY_NAMES.join(", ")}.`);
    return 1;
  }
  const machine = new Machine(realpathSync.native(mkdtempSync(join(tmpdir(), "sa-journeys-"))));
  await machine.prepare();
  for (const [name, run] of Object.entries(JOURNEYS)) await machine.journey(name, only, (check, same) => run(machine, check, same));
  const { failed, text } = summary(machine.results, process.platform);
  console.log(`\n${text}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  return failed ? 1 : 0;
}

// The temporary folder stays: the machine is thrown away, and a program may still hold a file of it.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exit(await main(process.argv.slice(2)));
