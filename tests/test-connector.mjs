// The hosted connector (docs/specs/core/hosted-connector.md), without Cloudflare and without the network: the same code
// the Worker runs, called with a Request, and once through the local server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeCatalog } from "../packages/core/src/catalog.ts";
import { createTools, TOOLS } from "../packages/cli/src/mcp/tools.ts";
import { buildConnector, skillHeader } from "../scripts/connector.mjs";
import { createConnector, MAX_BODY, PROTOCOLS } from "../workers/connector/src/worker.ts";
import { MAX_TEXT, TOOL_LIST } from "../workers/connector/src/tools.ts";
import { localOrigin, serve } from "../workers/shared/serve.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://specialistagent.com.br";
const catalog = normalizeCatalog(JSON.parse(readFileSync(join(ROOT, "catalog", "catalog.json"), "utf8")));
const SKILL = "---\nname: design\ndescription: Interfaces bonitas para sites\n---\n\n# Design\n\nUse grids.\n";
const skills = [
  { id: "emil/design", item: "emil", name: "design", summary: "Interfaces bonitas para sites", license: "MIT", commit: "a".repeat(40), files: ["SKILL.md", "notes/long.md"] },
  { id: "phaser/tweens", item: "phaser", name: "tweens", summary: "Animate objects of a game", license: "MIT", commit: "b".repeat(40), files: ["SKILL.md"] },
];
const contents = { "emil/design": { "SKILL.md": SKILL, "notes/long.md": "x".repeat(MAX_TEXT + 5) } };
// The catalog with one item that no scan has read yet.
const unread = { ...catalog.items.find((m) => m.kind === "mcp" && m.os.win && m.os.linux), id: "fresh-item", security: undefined };
const withUnread = { ...catalog, items: [...catalog.items, unread] };
const connector = createConnector({ catalog, skills, site: SITE, version: "9.9.9", readSkill: async (id) => contents[id] ?? null });

const post = (body, { headers = {}, query = "", env, to = connector } = {}) =>
  to.fetch(new Request(`https://connector.example/mcp${query}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }), env);
const rpc = async (method, params, options) => (await post({ jsonrpc: "2.0", id: 1, method, params }, options)).json();
const call = async (name, args, options) => (await rpc("tools/call", { name, arguments: args }, options)).result;

test("R1: initialize, ping, notification, GET, unknown path and unknown method", async () => {
  for (const version of PROTOCOLS) assert.equal((await rpc("initialize", { protocolVersion: version })).result.protocolVersion, version);
  const { result } = await rpc("initialize", { protocolVersion: "2099-01-01" });
  assert.equal(result.protocolVersion, PROTOCOLS[0]);
  assert.deepEqual(result.capabilities, { tools: {} });
  assert.equal(result.serverInfo.version, "9.9.9");
  assert.deepEqual((await rpc("ping")).result, {});
  const note = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  assert.equal(await note.text(), "");
  assert.equal(note.headers.get("mcp-session-id"), null);
  const get = await connector.fetch(new Request("https://connector.example/mcp"));
  assert.equal(get.status, 405);
  assert.equal((await connector.fetch(new Request("https://connector.example/other"))).status, 404);
  assert.equal((await connector.fetch(new Request("https://connector.example/"))).headers.get("location"), SITE);
  assert.equal((await rpc("resources/list")).error.code, -32601);
});

test("R2: bad JSON, a list, a body too large, a later protocol version and an origin that is not https", async () => {
  assert.equal((await (await post("{")).json()).error.code, -32700);
  assert.equal((await (await post("[]")).json()).error.code, -32600);
  assert.equal((await post(JSON.stringify({ id: 1, method: "ping", x: "y".repeat(MAX_BODY) }))).status, 413);
  // A client of 2026-07-28 or later goes back to `initialize` on a 400 that is not one of its own error codes.
  const later = await post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { headers: { "mcp-protocol-version": "2026-07-28" } });
  assert.equal(later.status, 400);
  assert.ok(![-32020, -32022].includes((await later.json()).error.code));
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { headers: { origin: "null" } })).status, 403);
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { headers: { origin: "https://chatgpt.com" } })).status, 200);
  const preflight = await connector.fetch(new Request("https://connector.example/mcp", { method: "OPTIONS", headers: { origin: "https://claude.ai" } }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "*");
});

test("R3: only reading tools, each one marked so; the local connector's other tools are unknown", async () => {
  const { tools } = (await rpc("tools/list")).result;
  assert.deepEqual(tools.map((t) => t.name), ["search", "fetch", "search_catalog", "get_item", "list_packs", "find_skills", "load_skill"]);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true, t.name);
    assert.equal(t.annotations.destructiveHint, false, t.name);
    assert.ok(t.title && t.description && t.inputSchema.type === "object", t.name);
    assert.doesNotMatch(t.description, /this PC|stored skills/, t.name);
  }
  assert.equal(tools.length, TOOL_LIST.length);
  const own = TOOLS.map((t) => t.name).filter((name) => !["search_catalog", "get_item", "list_packs", "find_skills", "load_skill"].includes(name));
  for (const name of ["check_pc", "install_plan", "open_in_app", "recommend", "activate_profile", "restore_profile"]) assert.ok(own.includes(name), name);
  for (const name of [...own, "constructor"]) assert.equal((await rpc("tools/call", { name })).error.code, -32602, name);
});

test("R3: the catalog tools answer as the local connector, except what needs the person's computer", async () => {
  const agent = catalog.items.find((m) => m.kind === "agent");
  // The local connector names the folders of this computer; the hosted one starts them at "~".
  const noHome = (v) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "string" ? x.replaceAll(homedir(), "~").replaceAll("\\", "/") : x)));
  for (const lang of ["pt", "en"]) {
    const to = createConnector({ catalog: withUnread, skills, site: SITE, version: "1" });
    const local = createTools({ catalog: withUnread, lang, os: "linux", detect: () => ({ os: "linux", brand: "", name: "", vram: null, ram: null }) });
    const options = { to, query: lang === "pt" ? "?lang=pt" : "?lang=xx" };
    for (const [name, args] of [["search_catalog", { query: "video", limit: 3 }], ["search_catalog", { query: "agents", kind: "agent" }], ["get_item", { id: "ollama" }], ["get_item", { id: agent.id }], ["get_item", { id: unread.id }], ["list_packs", { theme: "design" }], ["get_item", { id: "nope" }]]) {
      const { tip: _a, runsOnThisPC: _b, ...own } = local[name](args);
      const r = await call(name, name === "get_item" ? { ...args, system: "linux" } : args, options);
      const { tip, ...hosted } = structuredClone(r.structuredContent);
      if (hosted.guide) {
        assert.equal(hosted.guide.system, "linux");
        delete hosted.guide.system;
        assert.equal(typeof hosted.guide.analysis.analyzed, "boolean");
      }
      assert.deepEqual(noHome(hosted), noHome(own), `${name} ${args.id} ${lang}`);
      assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent);
      assert.equal(r.isError, args.id === "nope");
      if (tip) assert.doesNotMatch(tip, /install_plan|open_in_app/);
    }
  }
});

test("R3: the guide of get_item is about the system asked for, and nothing in it is of the computer that answers", async () => {
  const to = createConnector({ catalog: withUnread, skills, site: SITE, version: "1" });
  const guide = async (args) => (await call("get_item", args, { to })).structuredContent.guide;
  const byCommand = catalog.items.find((m) => m.kind === "mcp" && m.os.win && m.os.linux);
  for (const system of ["win", "mac", "linux"]) assert.equal((await guide({ id: byCommand.id, system })).system, system);
  // Not said, or not a system: the first one that has the item.
  for (const system of [undefined, "amiga"]) assert.equal((await guide({ id: byCommand.id, system })).system, "win");
  for (const m of withUnread.items) {
    const g = await guide({ id: m.id });
    assert.ok(m.os[g.system] || !Object.values(m.os).some(Boolean), m.id);
    assert.ok(!JSON.stringify(g).includes(JSON.stringify(homedir()).slice(1, -1)), m.id);
    assert.equal(g.analysis.analyzed, !!m.security, m.id);
    if (!m.security) assert.match(g.analysis.summary, /has not gone through/, m.id);
  }
});

test("R3: both connectors say how much of the code was read, in both languages", async () => {
  const reading = { read: 12, large: 3, overLimit: 0, binaries: 0, otherSource: 0, coverage: "partial", source: "repo" };
  const partly = { ...unread, id: "partly-read", security: { ...catalog.items.find((m) => m.security?.checks?.length).security, reading } };
  const withPartly = { ...withUnread, items: [...withUnread.items, partly] };
  const to = createConnector({ catalog: withPartly, skills, site: SITE, version: "1" });
  for (const [lang, said] of [["pt", /Leitura parcial: 12 arquivos/], ["en", /Partial reading: 12 files/]]) {
    const local = createTools({ catalog: withPartly, lang, os: "linux", detect: () => ({ os: "linux", brand: "", name: "", vram: null, ram: null }) });
    const hosted = async (id) => (await call("get_item", { id, system: "linux" }, { to, query: `?lang=${lang}` })).structuredContent.guide.analysis.coverage;
    assert.match(local.get_item({ id: partly.id }).guide.analysis.coverage, said);
    assert.match(await hosted(partly.id), said);
    // Never analyzed: nothing to say about the coverage, and the summary says so.
    assert.equal(local.get_item({ id: unread.id }).guide.analysis.coverage, null);
    assert.equal(await hosted(unread.id), null);
  }
});

test("R3, R4: a whole request finds its pack, and the results come from the one search of the local connector", async () => {
  const query = "I want an app with a database for my orders";
  const own = createTools({ catalog, lang: "en", os: "linux" }).search_catalog({ query });
  const hosted = (await call("search_catalog", { query })).structuredContent;
  assert.deepEqual([hosted.packs, hosted.items, hosted.notInCatalog], [own.packs, own.items, own.notInCatalog]);
  const { results } = (await call("search", { query })).structuredContent;
  assert.equal(results[0].id, own.packs[0].target);
  assert.ok(own.items.every((m) => results.some((r) => r.id === m.id)));
  const none = (await call("search_catalog", { query: "book a flight to Lisbon" })).structuredContent;
  assert.equal(none.total, 0);
  assert.match(none.message, /Nothing in the catalog fits/);
});

test("R3: names, themes and guides come in the language of the address", async () => {
  const themes = async (query) => (await call("list_packs", {}, { query })).structuredContent.themes;
  assert.deepEqual([(await themes("?lang=pt")).games, (await themes("")).games], [catalog.themes.games, catalog.en.themes.games]);
  const what = async (query) => (await call("get_item", { id: "ollama", system: "win" }, { query })).structuredContent.guide.onThisComputer.summary;
  assert.match(await what("?lang=pt"), /Nada muda|Você faz/);
  assert.match(await what(""), /Nothing changes|You do/);
});

test("R3: the connector holds only the public catalog of the repository", () => {
  const source = readFileSync(join(ROOT, "scripts", "connector.mjs"), "utf8");
  assert.match(source, /read\("catalog\/catalog\.json"\)/);
  assert.doesNotMatch(source, /homedir|\.specialist-agent|private/i);
});

test("R4: search and fetch have the shape ChatGPT asks for, with an address the person can open", async () => {
  const { results } = (await call("search", { query: "video" })).structuredContent;
  assert.ok(results.some((r) => r.id.startsWith("pack:")) && results.some((r) => !r.id.startsWith("pack:")));
  for (const r of results) {
    assert.deepEqual(Object.keys(r), ["id", "title", "url"]);
    assert.match(r.url, /^https:\/\/specialistagent\.com\.br\/(items|packs)\/[^/?]+\?lang=en$/);
    const doc = (await call("fetch", { id: r.id })).structuredContent;
    assert.equal(doc.id, r.id);
    assert.equal(doc.url, r.url);
    assert.ok(doc.title && doc.text.length > 40, r.id);
  }
  assert.equal((await call("fetch", { id: "ollama" }, { query: "?lang=pt" })).structuredContent.url, `${SITE}/pt/items/ollama`);
  assert.match((await call("fetch", { id: "ollama" })).structuredContent.text, /Security analysis: /);
  assert.deepEqual((await call("search", { query: "" })).structuredContent, { results: [] });
  for (const id of ["nope", "pack:nope", "constructor", "__proto__"]) assert.equal((await call("fetch", { id })).isError, true, id);
});

test("R5: find_skills and load_skill read the published skills and nothing outside their list", async () => {
  const found = (await call("find_skills", { task: "site bonito com interfaces" })).structuredContent;
  assert.deepEqual(found.items.map((s) => s.id), ["emil/design"]);
  assert.deepEqual(Object.keys(found.items[0]), ["id", "name", "summary", "item", "securityLabel", "license"]);
  assert.deepEqual((await call("find_skills", { task: "zzzz" })).structuredContent.items, []);
  const one = (await call("load_skill", { id: "emil/design" })).structuredContent;
  assert.equal(one.instructions, "# Design\n\nUse grids.\n");
  assert.equal(one.commit, "a".repeat(40));
  assert.deepEqual(one.files, ["SKILL.md", "notes/long.md"]);
  const file = (await call("load_skill", { id: "emil/design", file: "notes/long.md" })).structuredContent;
  assert.ok(file.text.endsWith("\n[...]") && file.text.length === MAX_TEXT + 6);
  for (const args of [{ id: "nope" }, { id: "emil/design", file: "../../data.json" }, { id: "emil/design", file: "/etc/passwd" }, { id: "phaser/tweens" }]) {
    assert.equal((await call("load_skill", args)).isError, true, JSON.stringify(args));
  }
  // Without an injected reader the files come from the ASSETS binding.
  const asked = [];
  const env = { ASSETS: { fetch: async (r) => (asked.push(new URL(r.url).pathname), Response.json(contents["emil/design"])) } };
  const plain = createConnector({ catalog, skills, site: SITE, version: "1" });
  assert.equal((await call("load_skill", { id: "emil/design" }, { to: plain, env })).structuredContent.name, "design");
  assert.deepEqual(asked, ["/skills/emil/design.json"]);
});

test("R6: no request goes out, nothing is logged, and who asks changes nothing", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("a request went out"));
  const said = ["log", "info", "warn", "error", "debug"].map((k) => t.mock.method(console, k, () => {}));
  const plain = await (await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search", arguments: { query: "voice" } } })).text();
  const headers = { authorization: "Bearer made-up", cookie: "a=b", "cf-connecting-ip": "192.0.2.1", "user-agent": "someone" };
  assert.equal(await (await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search", arguments: { query: "voice" } } }, { headers })).text(), plain);
  assert.equal(said.reduce((n, m) => n + m.mock.callCount(), 0), 0);
  const config = readFileSync(join(ROOT, "workers", "connector", "wrangler.jsonc"), "utf8");
  assert.match(config, /"observability": \{ "enabled": false \}/);
  const dir = join(ROOT, "workers", "connector", "src");
  const core = (f) => join(ROOT, "packages", "core", "src", f);
  for (const f of [join(dir, "worker.ts"), join(dir, "tools.ts"), core("mcp-catalog.ts"), core("mcp-guide.ts"), core("guide.ts"), core("guide-texts.ts")]) {
    const source = readFileSync(f, "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
    assert.doesNotMatch(source, /node:|console\.|core\/src\/node/, f);
  }
  // Not one workflow publishes it.
  for (const f of readdirSync(join(ROOT, ".github", "workflows"))) assert.doesNotMatch(readFileSync(join(ROOT, ".github", "workflows", f), "utf8"), /wrangler|connector:deploy/, f);
});

test("R6: over the limit of an address, 429 and no tool runs", async () => {
  const keys = [];
  const env = { LIMITER: { limit: async ({ key }) => (keys.push(key), { success: keys.length < 2 }) } };
  const headers = { "cf-connecting-ip": "192.0.2.9" };
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { env, headers })).status, 200);
  const r = await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { env, headers });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "60");
  assert.deepEqual(keys, ["192.0.2.9", "192.0.2.9"]);
});

test("R7: the build writes the catalog, the list and one asset for each skill", async () => {
  const dist = mkdtempSync(join(tmpdir(), "sa-connector-test-"));
  try {
    const item = { id: "emil", gh: { license: "MIT" }, security: { commit: "c".repeat(40) } };
    const files = [{ name: "design/SKILL.md", data: Buffer.from(SKILL) }, { name: "design/LICENSE-source", data: Buffer.from("MIT") }];
    const made = buildConnector({ catalog, site: SITE, version: "1.2.3", dist, collect: (add) => add({ item, skill: "design", files }), log: () => {} });
    assert.deepEqual(made, [{ id: "emil/design", item: "emil", name: "design", summary: "Interfaces bonitas para sites", license: "MIT", commit: "c".repeat(40), files: ["SKILL.md", "LICENSE-source"] }]);
    const data = JSON.parse(readFileSync(join(dist, "data.json"), "utf8"));
    assert.equal(data.catalog.items.length, catalog.items.length);
    assert.equal(JSON.parse(readFileSync(join(dist, "assets", "skills", "emil", "design.json"), "utf8"))["SKILL.md"], SKILL);
    assert.ok(existsSync(join(dist, "entry.mjs")));
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
  assert.deepEqual(skillHeader('---\nname: "a \\"b\\""\ndescription: >-\n  one\n  two\nother: x\n---\n'), { name: 'a "b"', summary: "one two" });
  assert.deepEqual(skillHeader("no header"), { name: "", summary: "" });
});

test("R8: the local server answers only this computer", async () => {
  const local = createConnector({ catalog, skills, site: SITE, version: "1", readSkill: async () => null, origin: localOrigin });
  const server = await serve(local, 0);
  try {
    assert.equal(server.address().address, "127.0.0.1");
    const url = `http://127.0.0.1:${server.address().port}/mcp`;
    const ask = (headers = {}) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' });
    assert.deepEqual(await (await ask()).json(), { jsonrpc: "2.0", id: 1, result: {} });
    assert.equal((await ask({ origin: "https://evil.example" })).status, 403);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
