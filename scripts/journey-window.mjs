// The `window` journey (docs/specs/operations/real-journeys.md): the real window, in the Chrome of the machine with no screen,
// against the packed program's own agent. Rules inside a pack, a profile request in two windows, and the limits of a connector:
// on Linux the connector they were chosen for is started as Claude Code does and looked at from outside; on Windows, the refusal.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";

const BROWSER = "playwright-core@1.63.0";
const LINUX = process.platform === "linux";
const CONNECTOR = "comfyui-mcp";
/** A variable of the person's that no limit names. */
const PRIVATE = "SA_JOURNEY_PRIVATE";

/** Answers npm for `specialist-agent` with the packed file, which is not published yet; the rest goes to the real registry. */
async function packedRegistry({ tgz }, pkg) {
  let served = 0;
  const server = createServer((req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (req.url === "/packed.tgz") {
      served++;
      return void res.end(readFileSync(tgz));
    }
    if (/^\/specialist-agent(\?|$)/.test(req.url)) return void res.setHeader("content-type", "application/json").end(JSON.stringify({ name: pkg.name, "dist-tags": { latest: pkg.version }, versions: { [pkg.version]: { ...pkg, dist: { tarball: `${base}/packed.tgz` } } } }));
    res.writeHead(302, { location: `https://registry.npmjs.org/${req.url.replace(/^\/+/, "")}` }).end();
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/`, served: () => served, close: () => server.close() };
}

/** A server on this computer that counts who reaches it. */
async function counter(port = 0) {
  let hits = 0;
  const server = createServer((_req, res) => (hits++, res.setHeader("content-type", "application/json").end("{}")));
  await new Promise((done, failed) => server.once("error", failed).listen(port, "127.0.0.1", done));
  return { port: server.address().port, hits: () => hits, close: () => server.close() };
}

/** Runs in the place of the connector, with the same limits, and says what it could do. */
const PROBE = `
const fs = require('fs'), http = require('http'), o = JSON.parse(process.argv[1]), out = {}
const can = (name, f) => { try { f(); out[name] = true } catch (e) { out[name] = false } }
can('readsHome', () => fs.readFileSync(o.home))
can('writesFolder', () => fs.writeFileSync(o.folder + '/from-the-probe.txt', 'x'))
can('writesHome', () => fs.writeFileSync(o.home + '.probe', 'x'))
out.seesVariable = process.env[o.variable] !== undefined
const get = (name, port) => new Promise((done) => http.get({ host: 'localhost', port, path: '/', timeout: 8000 }, (r) => { out[name] = r.statusCode === 200; r.resume(); done() }).on('error', () => { out[name] = false; done() }))
get('reachesListed', o.listed).then(() => get('reachesOther', o.other)).then(() => console.log(JSON.stringify(out)))
`;

const start = (command, args, p) => spawn(command, args, { cwd: p.project, env: p.env, stdio: ["pipe", "pipe", "pipe"] });
const output = (command, args, p) =>
  new Promise((done) => {
    const c = start(command, args, p);
    let out = "";
    let err = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (err += d));
    c.on("close", (code) => done({ code, out: out.trim(), err: err.trim() }));
    c.stdin.end();
  });

/** The connector, spoken to as an AI does: one JSON a line. */
function speak(child) {
  const waiting = new Map();
  let rest = "";
  let n = 0;
  child.stdout.on("data", (d) => {
    const lines = (rest + d).split("\n");
    rest = lines.pop();
    for (const line of lines) {
      try {
        const m = JSON.parse(line);
        waiting.get(m.id)?.(m);
      } catch {
        // A line of the program that is not an answer.
      }
    }
  });
  const send = (m) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`);
  const ask = (method, params = {}) =>
    new Promise((done, failed) => {
      const id = ++n;
      const timer = setTimeout(() => failed(new Error(`no answer to ${method}`)), 120_000);
      waiting.set(id, (m) => (clearTimeout(timer), done(m)));
      send({ id, method, params });
    });
  return { ask, tell: (method) => send({ method }) };
}

/** The processes that started from `pid`, with their command. */
function family(pid) {
  const all = readdirSync("/proc").filter((d) => /^\d+$/.test(d)).flatMap((d) => {
    try {
      const stat = readFileSync(`/proc/${d}/stat`, "utf8");
      return [{ pid: Number(d), parent: Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]), command: readFileSync(`/proc/${d}/cmdline`, "utf8").split("\0").join(" ").trim() }];
    } catch {
      return [];
    }
  });
  const out = [];
  for (let next = [pid]; next.length; next = all.filter((x) => next.includes(x.parent)).map((x) => x.pid)) out.push(...all.filter((x) => next.includes(x.pid)));
  return out;
}

async function limited(p, check, { must, quote, readJson }, listed, other) {
  const { command, args } = readJson(p.path(".claude.json")).mcpServers.comfyui;
  console.log(`   registered: ${command} ${args.join(" ")}`);
  const child = start(command, args, p);
  let said = "";
  child.stderr.on("data", (d) => (said += d));
  try {
    const { ask, tell } = speak(child);
    const hello = await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "journey", version: "1" } });
    tell("notifications/initialized");
    const tools = (await ask("tools/list")).result?.tools ?? [];
    check("the limited connector starts and answers with its tools", !!hello.result && tools.length > 0, JSON.stringify(hello).slice(0, 300));
    console.log(`   ${tools.length} tools`);
    const inside = family(child.pid).find((x) => /^\S*node \S.*\/node_modules\/\.bin\/comfyui-mcp$/.test(x.command));
    check("the program of the connector is running", !!inside, family(child.pid).map((x) => `${x.pid} ${x.command.slice(-160)}`).join(" | "));
    if (inside) {
      // The system's own view of that process: its files and its variables. `sudo`, because it belongs to another user space.
      const at = `/proc/${inside.pid}`;
      check("it is in a network of its own", (await must(`sudo readlink ${at}/ns/net`)) !== readlinkSync("/proc/self/ns/net"));
      const env = await must(`sudo cat ${at}/environ | tr '\\0' '\\n' | cut -d= -f1 | sort | tr '\\n' ' '`);
      console.log(`   variables: ${env}`);
      check("it does not have the person's variable", !env.split(" ").includes(PRIVATE));
      const home = (await must(`sudo ls -A ${quote(`${at}/root${p.home}`)}`)).split("\n");
      check("of the home folder it sees only the chosen folder and its own package", home.every((n) => ["my project", ".specialist-agent"].includes(n)) && home.includes("my project"), home.join(", "));
      const routes = await must(`sudo cat ${at}/net/dev | tail -n +3 | cut -d: -f1 | tr -d ' ' | tr '\\n' ' '`);
      check("its only network is the loopback of the sandbox", routes.trim() === "lo", routes);
    }
  } finally {
    child.kill();
    if (said) console.log(`   said: ${said.trim().slice(0, 600)}`);
  }
  const asked = JSON.stringify({ home: p.path(".claude", "CLAUDE.md"), folder: p.project, variable: PRIVATE, listed: listed.port, other: other.port });
  const probe = ["node", "-e", PROBE, "--", asked];
  const free = await output(probe[0], probe.slice(1), p);
  check("without limits, a program here can do all of it", Object.values(JSON.parse(free.out)).every(Boolean), free.out);
  const before = [listed.hits(), other.hits()];
  const held = await output(command, [...args.slice(0, args.lastIndexOf("--") + 1), ...probe], p);
  console.log(`   with the limits: ${held.out} ${held.err}`);
  const got = held.out ? JSON.parse(held.out) : {};
  check("with the registered limits: the chosen folder and address, and nothing else", JSON.stringify(got) === JSON.stringify({ readsHome: false, writesFolder: true, writesHome: false, seesVariable: false, reachesListed: true, reachesOther: false }), held.out || held.err);
  check("the server that is not on the list got no request", listed.hits() === before[0] + 1 && other.hits() === before[1], `${listed.hits()} ${other.hits()}`);
}

export async function windowJourney(m, check, tools) {
  const { entryOf, openWindow, must, read, readJson, write } = tools;
  const folder = join(m.root, "browser");
  mkdirSync(folder);
  writeFileSync(join(folder, "package.json"), "{}\n");
  await must(`npm install ${BROWSER}`, { cwd: folder, timeout: 600_000 });
  const { chromium } = createRequire(join(folder, "package.json"))("playwright-core");
  const p = m.home("Lia", { ais: ["claude"] });
  p.env[PRIVATE] = "a value of the person's";
  const pkg = readJson(join(m.prefix, ...(LINUX ? ["lib"] : []), "node_modules", "specialist-agent", "package.json"));
  const registry = await packedRegistry(m, pkg);
  write(p.path(".npmrc"), `registry=${registry.url}\n`);
  const listed = await counter(8188);
  const other = await counter();
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  /** A window of its own, with its own key. */
  const enter = async (to) => {
    const page = await (await browser.newContext({ locale: "en-US" })).newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(await entryOf(p.path, to));
    await page.locator("nav").first().waitFor();
    return page;
  };
  const dialog = (page) => page.getByRole("dialog").last();
  const install = (page) => dialog(page).getByRole("button", { name: /^Install \d/ });
  try {
    check("the agent starts", (await p.sa("agent", "start", "--background")).code === 0);
    const w = await openWindow(p.path);
    const ended = async (count) => {
      for (let i = 0; i < 240; i++) {
        const { jobs } = await w.call("boot");
        if (jobs.length >= count && !jobs.some((j) => ["queued", "running"].includes(j.state))) return jobs[0];
        await new Promise((done) => setTimeout(done, 1000));
      }
      throw new Error("the queue did not end");
    };

    // Rules with another item, by the address the site opens.
    const one = await enter("/?install=rule-focused-changes,rule-secure-code");
    await install(one).waitFor({ timeout: 60_000 });
    // GitHub sometimes drops a download: the plan offers another try.
    const retry = dialog(one).getByRole("button", { name: "Try again" });
    for (let i = 0; i < 3 && (await retry.count()); i++) {
      await retry.click();
      await one.waitForTimeout(3000);
    }
    const texts = await dialog(one).locator("article pre").allTextContents();
    check("the plan shows the whole text of the two rules", texts.length === 2 && texts.every((x) => x.length > 60), `${texts.map((x) => x.length)} ${await dialog(one).textContent()}`.slice(0, 900));
    const rules = ["rule-focused-changes", "rule-secure-code"].map((id) => p.path(".claude", "rules", `${id}.md`));
    check("before the click there is no file", !rules.some(existsSync));
    await install(one).click();
    const rulesJob = await ended(1);
    check("the click writes the rules as they were shown", rulesJob.state === "done" && rules.every((f, i) => read(f).replaceAll("\r\n", "\n").includes(texts[i].trim())), rulesJob.log.join(" | "));

    // A rule of the plan leaves by the window and comes back from the terminal.
    const kept = rules.map((f) => read(f));
    const request = { do: "remove", name: "rule-secure-code", ais: ["claude"], project: null };
    const removal = await w.call("rulePlan", request);
    const removed = await w.call("ruleApply", request, removal.plan.mark, false);
    check("the window removes a rule of the plan", removed.ok && !removed.unrecorded && !existsSync(rules[1]) && existsSync(rules[0]), JSON.stringify(removed));
    const undone = await p.sa("remove", "--undo", "--yes");
    check("the terminal brings it back as it was", undone.code === 0 && rules.every((f, i) => existsSync(f) && read(f) === kept[i]), undone.text);

    // The terminal asks for a profile, and two windows show it.
    const two = await enter("/");
    const ask = async () => {
      const r = await p.sa("profile", "web");
      await Promise.all([one, two].map((page) => dialog(page).waitFor({ timeout: 30_000 })));
      return r;
    };
    const gone = (page) => dialog(page).waitFor({ state: "detached", timeout: 15_000 }).then(() => true, () => false);
    check("the terminal hands the request to the window", (await ask()).code === 0);
    await dialog(one).getByRole("button", { name: "Cancel" }).click();
    check("a no in one window takes it from the other", await gone(two));
    await ask();
    await dialog(two).getByRole("button", { name: /^Apply/ }).click();
    check("a yes in one window takes it from the other", await gone(one));
    check("the profile is applied", (await ended(2)).state === "done");

    // The connector, with limits where the system has them.
    await one.goto(await entryOf(p.path, `/?install=${CONNECTOR}`));
    await install(one).waitFor({ timeout: 60_000 });
    const choice = dialog(one).getByRole("checkbox", { name: "Install with limits" });
    if (LINUX) {
      await choice.check();
      await dialog(one).getByRole("textbox", { name: "Network addresses" }).fill("localhost:8188");
      await dialog(one).getByRole("textbox", { name: "Folders" }).fill(p.project);
      await dialog(one).getByText("with limits", { exact: false }).first().waitFor();
      await one.waitForFunction(() => [...document.querySelectorAll("[role=dialog] pre")].some((x) => /sandbox --network localhost:8188 --folder/.test(x.textContent)), null, { timeout: 60_000 });
      await install(one).click();
      const job = await ended(3);
      // The queue may end as `manual`: ComfyUI itself, which comes along, is a page to open.
      check("the window installs the connector with the limits", job.results[CONNECTOR] === "ok", `${job.state} ${JSON.stringify(job.results)}`);
      await limited(p, check, tools, listed, other);
      check("the launcher that ran is the packed one", registry.served() > 0);
    } else {
      const text = await dialog(one).textContent();
      check("the plan says that this system has no limits, and why", /cannot be limited here: Windows has no tool that applies these limits to a program/.test(text), text.slice(0, 600));
      check("there is nothing to turn on", (await choice.count()) === 0);
      await dialog(one).getByRole("button", { name: "Cancel" }).click();
      check("nothing was registered", !readJson(p.path(".claude.json"))?.mcpServers?.comfyui);
      const refused = await p.sa("sandbox", "--", "npx", "-y", "comfyui-mcp@0.52.206");
      check("the launcher refuses to start a program here", refused.code === 1 && /the program was not started: Windows has no tool/.test(refused.text));
    }
    check("the window had no error", !errors.length, errors.join(" | "));
  } finally {
    await browser.close();
    await p.sa("agent", "stop");
    for (const s of [registry, listed, other]) s.close();
  }
}
