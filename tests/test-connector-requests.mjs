// What the home page advertises, through the real MCP tool (docs/specs/core/mcp-connector.md R22): a natural request in
// Portuguese or in English finds the right pack or project, and a request the catalog cannot answer says so.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { handleMessage } from "../packages/cli/src/mcp/server.ts";
import { createTools } from "../packages/cli/src/mcp/tools.ts";
import { recommend } from "../packages/core/src/node/recommend.ts";
import { itemSteps } from "../packages/core/src/plan.ts";
import { searchRequest } from "../packages/core/src/request-search.ts";
import { home as HOME_TEXTS } from "../apps/web/src/lib/i18n/texts/home.ts";

const catalog = JSON.parse(readFileSync(new URL("../catalog/catalog.json", import.meta.url), "utf8"));
const examples = readFileSync(new URL("../apps/web/src/features/examples/examples.ts", import.meta.url), "utf8");

async function search(query, lang, more = {}, compact = false) {
  const tools = createTools({ catalog, os: "win", lang, detect: () => ({ os: "win", brand: "", vram: null, ram: null }) });
  const reply = await handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_catalog", arguments: { query, ...more } } }, tools, "v1", { compact });
  assert.equal(reply.result.isError, false);
  return JSON.parse(reply.result.content[0].text);
}

test("the four scenarios of the home find the pack the demo shows, first, in both languages", async () => {
  const scenarios = [...examples.matchAll(/slug: '([\w-]+)',\s+pack: '([\w-]+)'/g)].map((m) => [m[1], m[2]]);
  assert.equal(scenarios.length, 4);
  for (const [slug, pack] of scenarios) {
    for (const [i, lang] of ["pt", "en"].entries()) {
      const request = HOME_TEXTS[`demo.r.${slug}`][i];
      const r = await search(request, lang);
      assert.equal(r.packs[0]?.id, pack, request);
      assert.equal(r.packs[0].target, `pack:${pack}`);
      const short = HOME_TEXTS[`demo.s.${slug}`][i];
      const s = await search(short, lang);
      assert.ok(s.packs.some((p) => p.id === pack), `${short}: ${s.packs.map((p) => p.id)}`);
    }
  }
});

/** [Portuguese, English, the pack expected among the packs (or null), the project expected among the items (or null)]. */
const REQUESTS = [
  ["quero clonar minha voz", "clone my voice", "dublagem", "voicestudio"],
  ["quero legendar meus vídeos", "add subtitles to my videos", "legendas", "buzz"],
  ["dublar um vídeo para o inglês", "dub a video into English", "dublagem", "videolingo"],
  ["um chat de IA no meu PC, sem internet", "run AI offline on my computer", "ia-local", "ollama"],
  ["automatizar tarefas sem código", "automate tasks without code", "automacao", "n8n"],
  ["abrir um APK e ver como o app funciona", "reverse engineer an APK", "reversa-android", "android-re"],
  ["tirar o fundo das fotos dos meus produtos", "remove the background from my photos", "imagem", "rembg"],
  ["quero gastar menos tokens", "spend fewer tokens", "economia", "caveman"],
  ["fazer orçamento para um cliente", "write a quote for a client", "itemized-quotes", "quote-builder"],
  ["responder clientes no WhatsApp", "reply to customers on WhatsApp", "customer-service-replies", "customer-replies"],
  ["anúncio de produto para o Mercado Livre", "product listing for Shopee", "marketplace-product-listing", "marketplace-listing"],
  ["clipe com a minha música", "make a music video for my song", "clipe", "ace-step"],
  ["testar meu site no navegador", "test my website in a real browser", "app-banco", "playwright-mcp"],
  ["analisar o firmware de um roteador", "look inside a router's firmware", "reversa-firmware", "binwalk"],
  ["jogo de celular na Unity", "a mobile game in Unity", "jogos-unity", "unity"],
  ["jogo de Roblox para os meus filhos", "a Roblox game for my kids", "jogos-roblox", "roblox-studio"],
  ["documentação atualizada das bibliotecas", "up to date docs for libraries", null, "context7"],
  ["minha marca nas respostas das IAs", "make my brand show up in ChatGPT answers", "geo-brand-visibility", "brand-in-ai-answers"],
  ["cortar um vídeo longo em shorts", "cut a long video into shorts", "local-video-cuts", "video-cuts"],
  ["que o Claude lembre das sessões anteriores", "remember my previous sessions", "metodo", "claude-mem"],
  ["documentos do Word e planilhas do Excel", "Word documents and Excel spreadsheets", null, "anthropic-skills"],
  ["imagens em alta resolução", "upscale my images", "imagem", "upscayl"],
  ["controlar o Claude Code pelo celular", "control Claude Code from my phone", "central", "cloudcli"],
  ["fazer um vídeo com narração para o YouTube", "narrated YouTube video from a script", "canal", "kokoro"],
  ["criar uma loja virtual", "an online store for my cakes", "agencia", null],
  ["app com banco", "app with a databse", "app-banco", "supabase-mcp"],
];

test("26 realistic requests find their pack and project in both languages, and few results", async () => {
  const wrong = [];
  for (const [pt, en, pack, item] of REQUESTS) {
    for (const [request, lang] of [[pt, "pt"], [en, "en"]]) {
      const r = await search(request, lang);
      if (pack && !r.packs.some((p) => p.id === pack)) wrong.push(`${request}: no pack ${pack} in ${r.packs.map((p) => p.id)}`);
      if (item && !r.items.some((m) => m.id === item)) wrong.push(`${request}: no item ${item} in ${r.items.map((m) => m.id)}`);
      if (r.packs.length > 3 || r.items.length > 6) wrong.push(`${request}: too many results`);
    }
  }
  assert.deepEqual(wrong, []);
});

test("relevance comes before the stars: a voice project first for `voice`", async () => {
  const voice = await search("voice", "en");
  assert.ok(catalog.items.find((m) => m.id === voice.items[0].id).cats.includes("voice"));
  assert.ok(voice.items.every((m) => !["you-should-know", "spec-kit"].includes(m.id)));
});

test("an unknown request says so, in the normal and in the compact answer", async () => {
  for (const request of ["book a flight to Lisbon", "reservar um voo para Lisboa", "receita de bolo de cenoura", "weather forecast for tomorrow", "xyzzy qwerty", "o que eu instalo?", ""]) {
    for (const compact of [false, true]) {
      const r = await search(request, "en", {}, compact);
      assert.equal(r.total, 0, request);
      assert.match(r.message, /Nothing in the catalog fits/);
    }
  }
});

test("a partial answer names the words no project mentions, and a kind returns only that kind and no pack", async () => {
  const r = await search("an app with a database about zorblax", "en");
  assert.equal(r.packs[0].id, "app-banco");
  assert.deepEqual(r.notInCatalog, ["zorblax"]);
  const mcp = await search("test my website in a browser", "en", { kind: "mcp" });
  assert.ok(mcp.items.length > 0 && mcp.items.every((m) => m.kind === "mcp"));
  assert.deepEqual(mcp.packs, []);
});

test("`recommend` installs only what `search_catalog` answers, in the same order, in every AI: the two never contradict each other", () => {
  const nothing = { items: () => [], profiles: () => [], find: () => ({ items: [], profile: null }) };
  const requests = [
    ...REQUESTS.flatMap(([pt, en]) => [pt, en]),
    ...["voz", "video", "3d-landing", "app"].flatMap((slug) => HOME_TEXTS[`demo.r.${slug}`] ?? []),
    ...["book a flight to Lisbon", "receita de bolo de cenoura", "xyzzy qwerty", ""],
  ];
  const wrong = [];
  for (const task of requests) {
    const found = searchRequest(task, catalog).items.map((m) => m.id);
    for (const ai of ["claude", "cursor", "codex"]) {
      const install = recommend(nothing, task, { ai, os: "win", catalog }).install.map((i) => i.id);
      const places = install.map((id) => found.indexOf(id));
      if (places.includes(-1)) wrong.push(`${ai}, ${task}: ${install.filter((id) => !found.includes(id))} is not in the search`);
      if (places.some((p, i) => i > 0 && p < places[i - 1])) wrong.push(`${ai}, ${task}: another order`);
      // Something the search answers and this AI can install is never "nothing".
      const could = found.some((id) => {
        const m = catalog.items.find((x) => x.id === id);
        return !m.advanced && !m.security?.reviewed?.blocked && ["app", "cli", "lib"].includes(m.kind) && itemSteps(m, { os: "win", base: "", home: "", torch: "cpu", seen: new Set() }).status !== "skip" && !catalog.packs.some((p) => p.advanced && p.mods.includes(id));
      });
      if (could && !install.length) wrong.push(`${ai}, ${task}: nothing, and the search has ${found}`);
    }
  }
  assert.deepEqual(wrong, []);
});