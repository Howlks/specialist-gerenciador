# Hosted connector

> Status: planned · Area: core and operations

## What it does

An MCP connector over HTTP lets the AI search the catalog and read skills without installing anything. It only reads the public catalog and the published skill content; it never changes the user's machine.
It stays off until someone publishes it: the repository has the code and the tests, and no workflow publishes it.
It came out of the split of the old planned "Install from the web" spec; the skill `.zip` step of `site/install-with-ai.md` R15 produces the content read here.

## Rules

**Protocol and tools**

R1. `apps/conector/` is an MCP server over HTTP (Streamable HTTP, `POST /mcp`), with the protocols, methods, errors and answer format of `core/mcp-connector.md` R2 to R5. It answers in `application/json`, without a session (`Mcp-Session-Id`); a notification gives 202 with no body, and `GET /mcp` gives 405. `search_catalog`, `get_item` and `list_packs` return the same JSON as the local connector for the same catalog and language, except `runsOnThisPC`, and `guide.onThisComputer` (`core/item-guide.md` R16), which depend on the user's computer and do not exist in the hosted one, and `tip`, which only cites the hosted tools. The language comes from the address's `lang` parameter: `pt` gives Portuguese; any other value or none, English.
R2. `find_skills` and `load_skill` read only the content that the step of `site/install-with-ai.md` R15 produces (the same folders, at the same commit, with the same license and security filter), copied to `apps/conector/dist/conteudo.json` by `npm run connector:build`. No tool makes a network request, not even to the site itself. `find_skills({ tarefa, limite })` (`limite` from 1 to 10, default 5) indexes the `name` and the `description` of each `SKILL.md` header and the item's `cats`, sorts with `criarIndice` and `buscar` ([specialist-context ranking.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/ranking.ts)) and returns `itens[]` (`id` in the format `<item>/<pasta>`, `nome`, `resumo` up to 160 characters, `item`, `seguranca` with the effective level, `licenca`) and `dica`. `load_skill({ id, arquivo })` returns `instrucoes` (the `SKILL.md` without the header, cut at 60000 characters with `\n[...]`), `commit`, `licenca` and `arquivos` (up to 40 paths); with `arquivo`, it returns that file's text, with the same cut. An unknown `id` or an `arquivo` outside the skill's folder gives `isError: true`.
R3. The names `find_skills` and `load_skill` are the same as in the local connector, with their own description in the hosted one: they say they read the public catalog at the analyzed commit, without citing the library or "user's stored skills".
R4. `tools/list` returns exactly `search_catalog`, `get_item`, `list_packs`, `find_skills` and `load_skill`; `check_pc`, `install_plan`, `open_in_app` and `activate_profile` give `-32602` `Unknown tool: <nome>`.

**No record of who uses it**

R5. No account and no record: the server does not read `Authorization` or cookies and does not store IP, header or call argument, not even in the log; the only data kept are numeric counters: the day's and, when the count of `planned/install-ranking.md` comes in, one per item. Limit: `SA_CONNECTOR_LIMIT` `tools/call` calls per day (UTC); empty or `0` means no limit. Above it, `tools/call` does not run the tool and returns `isError: true` with the site address (`config.brand.url`).

**Where it runs and how to turn it on**

R6. The code uses only Worker runtime APIs (`fetch(request, env)`), no `node:*` and no `core/node/*`. The counter is an interface (`somar(chave)`; the day key is `dia:AAAA-MM-DD` and the one of `planned/install-ranking.md`, `item:<id>`): the Worker uses the `CONTADOR` binding; without the binding, or running locally, it stays in memory. `apps/conector/src/node.ts` serves the same code on `127.0.0.1`, port `SA_CONNECTOR_PORT` (default 8787), for tests and local use.
R7. Off by default: no file in `.github/workflows` publishes `apps/conector/`. To turn it on, whoever has the account on the chosen platform: creates the Worker, connects the `CONTADOR` binding, sets `SA_CONNECTOR_LIMIT`, turns off the platform's access log when it allows, publishes `apps/conector/dist/worker.js` and only then changes `site/legal-pages.md` and the site text to say the connector keeps only the day's call count.

## Files

- new: `apps/conector/src/worker.ts`, `apps/conector/src/node.ts` — MCP server over HTTP and local entry
- new: `apps/conector/scripts/montar.mjs` — produces `dist/conteudo.json` and `dist/worker.js`
- new: `packages/core/src/mcp-catalog.ts` — catalog tools, taken from `packages/cli/src/mcp/tools.ts:211`, no `node:*`
- `packages/cli/src/mcp/tools.ts:211` — starts using `packages/core/src/mcp-catalog.ts`

## Tests

- `apps/conector/test/conector.test.ts` (new) — R1 to R6: only the five tools, `search_catalog`, `get_item` and `list_packs` equal to the local connector's except `runsOnThisPC` and `tip`, 202 and 405, `fetch` swapped for one that throws without breaking anything, the format of `find_skills` and `load_skill`, `arquivo` with `..` refused, limit with an injected counter, a request with `Authorization` and a cookie equal to one without, `console` without the request, no `node:` in the worker.
- `packages/core/test/mcp-catalog.test.ts` (new) — R1: the three tools in memory, no `node:*`.

## Known failures

- `packages/cli/src/mcp/tools.ts:4-22` imports `node:fs`, `node:os`, the hardware, the agent and the controller at the top; `get_item` uses the hardware of whoever runs it (`packages/cli/src/mcp/tools.ts:248`); `find_skills` and `load_skill` read the local library ([specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts), [specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)) and the description talks about "user's stored skills" (`packages/cli/src/mcp/context-tools.ts:12`). `core/mcp-connector.md` R1 (stdio only) and R11 (`LANG`) change with R1.
- Outside this spec: publishing the connector through a workflow (with the `SA_AUTOMACAO` gate), which only applies after someone creates the account on the platform. The install count of `planned/install-ranking.md` uses the same Worker, without storing IP.
- Outside this spec: the site showing the connector address, which needs `app.conector` in `data/config.json`.
- To confirm before building: which MCP clients load the skills extension (`skills/list`, `skills/get`), which comes back as a rule when it exists. A Claude Code cloud session does not install a plugin from the repository: there the path is this connector or the skill in the account.
