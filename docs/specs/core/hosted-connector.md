# Hosted connector

> Status: ready (published by nobody yet) · Area: core and operations

## What it does

An MCP connector over HTTP lets the AI search the catalog and read the published skills without installing anything. ChatGPT, Claude and any other client that takes a connector by address can use it. It only reads: it never changes the user's machine.
The repository has the code, the tests and a deploy guide (`docs/HOSTED-SERVERS.md`). No workflow publishes it: it stays off until the owner does.

## Rules

R1. **Protocol.** `workers/connector` answers MCP over Streamable HTTP at `POST /mcp`, in `application/json`, without a session and without sign-in. Protocols: `2025-11-25`, `2025-06-18` and `2025-03-26`; `initialize` with another one gets the first. Methods: `initialize`, `ping`, `tools/list` and `tools/call`; any other gives `-32601`. A notification gives 202 with no body, `GET /mcp` gives 405, `/` redirects to the site and any other path gives 404. The language comes from `lang` in the address: `pt` gives Portuguese; anything else, English.
R2. **Errors and origin.** Not JSON: 400 with `-32700`. A list or not an object: 400 with `-32600`. An `mcp-protocol-version` outside R1: 400, and the client falls back to `initialize`. A body above 64 KB: 413. An `Origin` that is not `https`: 403. An unknown tool: `-32602`. A tool that throws answers `isError: true` with a fixed text, never the message.
R3. **Tools.** `tools/list` returns exactly `search`, `fetch`, `search_catalog`, `get_item`, `list_packs`, `find_skills` and `load_skill`, all marked `readOnlyHint`. The three catalog tools are the same code as the local connector's (`packages/core/src/mcp-catalog.ts`) and return the same JSON, except `runsOnThisPC`, which needs the person's computer, and `tip`, which names only what the hosted one has. `get_item` brings the same guide (`core/item-guide.md` R16) with one more field, `system`: the connector sees no computer, so the guide is about the `system` asked for (`win`, `mac` or `linux`) or the first of them that has the item, and its paths start at `~`. What needs the person's computer or profiles does not exist here: `check_pc`, `install_plan`, `open_in_app`, `recommend`, `activate_profile` and the other tools of the library. The data is only the public catalog of the repository.
R4. **`search` and `fetch`** have the shape ChatGPT asks for: `results` with `id`, `title` and `url`; and `id`, `title`, `text`, `url` and `metadata`. `search` returns up to 5 packs (id `pack:<id>`) and 15 items, from the same `searchRequest` as `search_catalog` (`core/mcp-connector.md` R22), most relevant first. Both read the first 400 characters of the request. The text of `fetch` carries the advanced use risk and the security label with its note, which never says safe. The addresses are pages of the site, under `/pt` in Portuguese.
R5. **Skills.** `find_skills({ task, limit })` (1 to 10, default 5) and `load_skill({ id, file })` read only the skills that pass the filter of the site's `.zip` files (`site/install-with-ai.md` R15), at the analyzed commit. `load_skill` returns the `SKILL.md` without its header, cut at 60,000 characters, plus the license, the commit and up to 40 file paths; `file` returns one of them. An unknown id or a file outside the list returns an error. The tool's description says that the skill's authors wrote the text.
R6. **No record.** No account, no cookie and no log: the code never writes to `console`, reads no `Authorization` and makes no request outside its own files. Workers logs are off in `wrangler.jsonc`. The caller's address is only the key of Cloudflare's rate limiter (300 requests a minute, counted in memory); above it, 429 with `retry-after`. Without the binding there is no limit.
R7. **Build.** `npm run connector:build` writes `workers/connector/dist` (git-ignored): the public catalog, the list of skills and one asset per skill. The assets are not served to the outside (`run_worker_first`). The content only changes with a new deploy.
R8. **On this computer.** `npm run connector:local` serves the same code on `127.0.0.1`, port `SA_CONNECTOR_PORT` (default 8787). It refuses a `Host` or an `Origin` of another place.

## Files

- `workers/connector/src/worker.ts` — `createConnector` (R1, R2, R6); `workers/connector/src/tools.ts` — `TOOL_LIST` and `hostedTools` (R3 to R5)
- `workers/connector/src/node.ts` and `workers/shared/serve.ts` — the local server (R8)
- `workers/connector/wrangler.jsonc` — limiter, assets and logs off (R6, R7)
- `packages/core/src/mcp-catalog.ts` — `catalogTools`, and `packages/core/src/mcp-guide.ts` — `guideOfItem`, both shared with the local connector (R3)
- `scripts/connector.mjs` — `buildConnector`; `scripts/zip-skills.mjs` — `zipSkills`, which hands over each skill (R5, R7)
- `docs/HOSTED-SERVERS.md` — how to publish it

## Tests

- `tests/test-connector.mjs` — R1 to R8, with the local connector as the reference for R3

## Known failures

- Nobody has used it from ChatGPT or Claude on the web yet: that needs a public address. It ran in Cloudflare's local runtime (`wrangler dev`).
- The limit counts by address and by Cloudflare location, and ChatGPT and Claude call from shared addresses, so it is a brake and not an exact quota. Above the free plan's 100,000 requests a day, Cloudflare answers with an error and charges nothing.
- The catalog in the connector is as old as its last deploy.
- Outside this spec: the site showing the connector's address, once it exists.
