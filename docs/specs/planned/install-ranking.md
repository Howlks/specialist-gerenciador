# Ranking by real installs

> Status: planned · Area: core

## What it does

Whoever wants to turns on, in the manager, an anonymous count: for each catalog item installed, the agent sends the item id and nothing else. The totals come back in the public catalog and feed the "Mais instalados" ("Most installed") order on the site and in the manager and the number in the item's details. No account, no machine id and no project name. The advisor (`planned/advisor.md`) collects nothing. The server is built here and stays off until someone publishes it (R23).

## Rules

**Turning it on**
R1. New setting `contar`, default `false`, in `~/.specialist-agent/app-settings.json`. Only the boolean `true` turns it on; any other value read from the file counts as off. Changes `manager/settings.md` R1 and R3.
R2. The `settings` call with `contar: true` requires the window key, like the ones of `manager/window-confirmation.md` R1: without it, it refuses with `PrecisaConfirmar` and nothing changes. A request from the site, the terminal or the MCP connector does not turn it on. `contar: false` does not require it.
R3. Only the "Ajustes" ("Settings") screen shows the option, off at first, with what is sent (R7) and what is not. Installing, updating or opening a screen does not turn it on, and no question shows outside it.
R4. With `DO_NOT_TRACK=1` or `SA_NO_NET` in the agent's environment, nothing is sent, even with `contar` on.

**Collecting**
R5. With `contar` on, at the end of an `install` job (`onJobDone`), the agent sends one count per item with result `ok` (the `registry.mark` criterion) whose id is in the loaded catalog. A dependency installed by the job counts. `manual`, `error`, update, enable, disable, remove, roll back, "Já tenho" ("I have it") and what the scan finds do not count.
R6. An item that was already in `registry.items` before the job does not count. Removing and installing again counts again.
R7. One `POST` per item, in JSON, with the body `{ "v": 1, "item": "<id>" }` and only that. No cookie, no `authorization` and no agent version, system, AI, project, path, date, language or generated id.
R8. The address is the constant `CONTAGEM_URL` in `contagem.ts`, `https://` and empty until someone publishes the server (R23). Empty, nothing is sent, even with `contar` on. It does not come from the catalog, the feed or an environment variable.
R9. A failure, an error answer or more than 5 s: it goes away silently, with no retry and no queue. The send does not wait: it does not delay the `rescan` or change the job result.
R10. The count only writes the `contar` setting to disk. It does not read `usage.json` or the Claude Code history.

**Publishing**
R11. `scripts/instalacoes.mjs` (new) reads the total per item from `contagem.leitura` in `data/config.json` (`https://`, empty at first; empty, the script does nothing) and writes `data/instalacoes.json` (`{ atualizadoEm, itens: { <id>: n } }`), only with catalog ids and integers greater than 0. A read failure keeps the file and does not bring down the Action. It runs before the build in "Atualizar catálogo", and the `git add` includes the file.
R12. `montarCatalogoPublico` puts `inst` on the item only with a total of at least 10 (constant `INST_MINIMO`). Below that, or without the file, the item has no `inst` and the catalog comes out the same as today (`operations/data-pipeline.md` R14). Changes `core/catalog-format.md` R5 and `operations/data-pipeline.md` R1 and R4.
R13. `inst` is an item field, outside `gh`. `normalizeCatalog` does not fill it in: missing means "no data", never 0 on the screen. The total is cumulative, with no time window.

**Showing**
R14. New order `instalacoes` ("Mais instalados" / "Most installed"): highest `inst` first, missing counts as 0, tie broken by stars. It comes in through the URL (`ordem=instalacoes`). Changes `core/filters-and-search.md` R4, `site/explore-and-filters.md` R3 and `manager/discover-screen.md` R2.
R15. For a pack, the value is the sum of the items' `inst`, like stars (`core/filters-and-search.md` R12).
R16. The selectors of Explore, Packs and Discover only offer the order when some item of the loaded catalog has `inst`. A link with `ordem=instalacoes` works even without data.
R17. The details show "instalações contadas" with the number, only with `inst`: in the trust part of the site drawer (changes `site/item-drawer.md` R12) and in the numbers of the manager drawer (changes `manager/drawer-and-media.md` R10). The text says it counts only those who turned the option on; it never calls the number a total.

**Saying what is collected**
R18. The privacy policy and the texts that today state "sem telemetria" (no telemetry) start mentioning the optional count, off at first, what it sends (R7) and that it only works after the project publishes the server. About the server, they say only what its code does (R20). Changes `site/legal-pages.md` R7.

**Server (off until published)**
R19. `apps/conector` (the same Worker as `planned/hosted-connector.md`, which creates it; this spec adds the routes) serves `POST /contar`: only `Content-Type: application/json`, a body of up to 200 bytes and exactly the keys `v` (value 1) and `item` (text matching `^[a-z0-9][a-z0-9._-]{0,63}$`). A body outside that: 400. Another method: 405. Correct: 204, no body.
R20. The request only adds 1 to a counter per id (key `item:<id>` of the `CONTADOR` of `planned/hosted-connector.md` R6). No line per request; the code does not read or keep IP, header, cookie or date, and does not write the request to `console`.
R21. Limit per minute, without using IP: 30 requests per id and 300 in total. Above that, 429 and the request does not count. Clock and counter are injectable in the test.
R22. `GET /instalacoes` returns `{ "itens": { "<id>": n } }` only with n greater than 0, with `Cache-Control: public, max-age=3600` and no cookie.
R23. Nothing turns on by itself: `CONTAGEM_URL` and `contagem.leitura` stay empty and the repository does not publish the Worker. To turn it on: publish `apps/conector` (`wrangler deploy`), put the address in both and release a new agent version.

## Files

- `apps/gerenciador/src/agente/controller.ts:236` — `onJobDone`: send after `registry.mark` (R5, R6, R9)
- `apps/gerenciador/src/agente/contagem.ts` (new) — builds and sends the request (R4, R7 to R9)
- `apps/gerenciador/src/agente/store.ts:10` — `AJUSTE_VALIDO` gains `contar`; `apps/gerenciador/src/agente/rpc.ts:219` — `settings` requires the key (R1, R2)
- `apps/gerenciador/src/agente/store.ts:7` and `apps/gerenciador/src/shared/types.ts:10` — default and type (R1)
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:79` — the option (R3)
- `scripts/instalacoes.mjs` (new), `data/config.json` and `.github/workflows/atualizar-catalogo.yml:29` — weekly read (R11)
- `scripts/catalogo-publico.mjs` and `scripts/dados.mjs` — `inst` in the public catalog (R12)
- `packages/core/src/types.ts:59`, `packages/core/src/catalog.ts:112`, `packages/core/src/filtros.ts:25`, `:247`, `:477` and `filtros-textos.ts:73` — `inst` field and order (R13 to R15)
- `apps/web/src/features/explorar/Explorar.tsx:100`, `apps/web/src/features/packs/Packs.tsx:77`, `apps/web/src/features/gaveta/Confianca.tsx:18`, `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:151` and `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:53` — selectors and number (R16, R17)
- `apps/web/src/features/legal/app.ts:10`, `transparencia.ts:54`, `apps/web/src/features/legal/seguranca.ts:108`, `privacidade.ts` and `apps/web/src/lib/i18n/textos/apoio.ts:38`, `apps/web/src/lib/i18n/textos/inicio.ts:76` — texts (R18)
- `apps/conector/src/contagem.ts` (new) — routes, limit and counter per id, behind a `Contador` interface with an in-memory version (R19 to R23)

## Tests

- **Turning on:** `apps/gerenciador/tests/agente/agente.test.ts` — default off; `"sim"` does not turn it on; `contar: true` without the key is refused and with it passes; `DO_NOT_TRACK` and `SA_NO_NET` silence it (R1 to R4).
- **Collecting:** `apps/gerenciador/tests/agente/contagem.test.ts` (new) — fake `fetch`: an `install` with one `ok`, one `manual` and one already in `registry.items` sends a single request, with exact body and headers; without `contar` or with an empty `CONTAGEM_URL`, none; a `fetch` that fails or hangs does not change the job or the disk (R5 to R10).
- **Server:** `apps/conector/test/contagem.test.ts` (new) — 204, 400 and 405; no IP, header or `console` recorded; the 31st request for an id and the 301st in total give 429; `GET /instalacoes` without zeros and with cache (R19 to R22).
- **Publishing:** `tests/test-instalacoes.mjs` (new) and `apps/web/test/dados.test.ts` — an id outside the catalog and an invalid total discarded; empty `contagem.leitura` does not read; `inst` only with the minimum; without the file, `catalog/catalog.json` the same as today (R11 to R13).
- **Showing:** `packages/core/test/filtros.test.ts`, `apps/web/test/explorar.test.tsx`, `apps/gerenciador/tests/interface/descobrir.test.tsx` and `apps/web/test/componentes.test.tsx` — order, tie-break, pack, option only with data, details with and without `inst` (R14 to R17).
- **Saying:** `apps/web/test/legal.test.ts` — no text states "sem telemetria" without mentioning the count (R18).

## Known failures

- The "Os mais instalados" ("Most installed") suggestion is a fixed list of 6 ids, and the label promises something else. `apps/gerenciador/src/interface/src/features/installed/suggestion-rules.ts:11`, `apps/gerenciador/src/interface/src/i18n/pt/base.ts:202`
- The site is static, with no project server to keep the count (`operations/site-publishing-and-maintenance.md`).
- The `settings` call already requires the window key for every setting (`manager/window-confirmation.md` R1): `contar: true` is already covered. R2 here leaves `contar: false` without the key, and today's code requires the key in that case too. `apps/gerenciador/src/agente/rpc.ts:221`
- The Action's `git add` lists the files one by one: `data/instalacoes.json` would be left out of the commit. `.github/workflows/atualizar-catalogo.yml:45`
- Five texts say there is no telemetry. `apps/web/src/features/legal/app.ts:10`, `apps/web/src/features/legal/transparencia.ts:54`, `apps/web/src/features/legal/seguranca.ts:108`, `apps/web/src/lib/i18n/textos/apoio.ts:38`, `apps/web/src/lib/i18n/textos/inicio.ts:76`
- Without `CONTAGEM_URL`, the Settings option turns on and nothing happens, and the screen does not warn (R8).
- The R21 limit does not see who sends: a slow script can still inflate an id; R12 only hides small numbers. suspected: the Worker hosting records IP in its own log, outside the code (R20).
- Outside this spec: replacing the fixed "Os mais instalados" list with `inst` changes `manager/installed-screen.md` R19; its own spec, once there is data.
- Outside this spec: counting from the terminal (`core/cli-install.md`), with the same `contar` option; it is the next one to write and has no owner yet. Script and .zip from the site and install from the web: `planned/install-from-web.md`. Controller in Cursor and Codex: `planned/manage-cursor-and-codex.md`.
- Outside this spec: the advisor uses the per-item total as a tie-break for `instalar`, before stars (R5 of `planned/advisor.md` gains `inst`); it collects nothing.
