# Catalog and feed inside the agent

> Status: ready · Area: manager

## What it does

The agent loads the catalog and the feed from the website to show in the window. It uses the ones that came in the package and swaps them for the website's when there is a newer one. From the feed, the window uses the cloud affiliate and the courses mark. The support link and the website link come from the catalog.

## Rules

R1. Catalog on start: the package one (`dist/catalog.json`) or the cached one (`~/.specialist-agent/catalog.json`), whichever has the greater `atualizadoEm`. On a tie, the package one stays. A broken cache is ignored.
R2. Website catalog: `<catalog site>/catalog.json`, timeout of 15 s. It is only accepted if it is valid and has an `atualizadoEm` greater than the current one; then it is written to the cache and the window receives the `catalog` event.
R3. Feed on start: the cached one (`~/.specialist-agent/app-feed.json`) or the package one, whichever has the greater `geradoEm`. On a tie, the cached one stays.
R4. Website feed: `<catalog site>/app.json`, timeout of 15 s. It is accepted with `versao: 1`, without looking at the date; then it overwrites the cache and the window receives the `feed` event.
R5. Both are fetched on start and once a day, catalog first. The feed comes from the `site` of the catalog that was just accepted, in the same round. `SA_NO_NET` turns this off.
R6. When a new catalog arrives, the agent runs the scan again, because the link to the catalog may change.
R7. Language: in English, the item texts come from the `en` block, when they exist (name, summary, what it does, how to use, note and install messages).
R8. Cloud affiliate: shows in My PC only when there is an item that does not run, and in the drawer of an item that does not run. Without `afiliados.nuvem.url` in the feed, it is hidden. The notice is `afiliados.avisoEn` (in English) or `afiliados.aviso`, and without them the default text `ad.affiliate`; text with only spaces counts as missing, and the notice is never empty. The cloud name comes from `afiliados.nuvem.nome`, default `GPU`.
R9. Support: the "Apoiar" (Support) link leads to `<site>/apoie`. Courses: the `<site>/#cursos` link only shows with `cursos` in the feed. `<site>` is the catalog's `site`, or `https://specialistagent.com.br` when it is missing.
R10. The manager shows no ads or sponsorship. From the feed, the window only reads `afiliados` and `cursos`; `apoio` and `app` are not used. Nothing from the feed changes the order, the stars or the suggestions.
R11. The agent self-update reads another address, a fixed one (see `agent-self-update.md`).
R12. Without `site` in the loaded catalog, neither the catalog nor the feed is fetched.
R13. The affiliate, support and courses links open in the system browser only if they are `http` or `https`.

## Files

- `apps/gerenciador/src/agente/catalog.ts:25` — package or cached catalog
- `apps/gerenciador/src/agente/catalog.ts:41` — website catalog
- `apps/gerenciador/src/agente/catalog.ts:58` — item translation
- `apps/gerenciador/src/agente/catalog.ts:141` — cached, package and website feed
- `apps/gerenciador/src/agente/controller.ts:248` — fetch round and daily read
- `apps/gerenciador/src/agente/inicio.ts:169` — fetch on start
- `apps/gerenciador/src/agente/sistema.ts:75` — addresses that can open
- `apps/gerenciador/src/interface/src/features/shell/SideFoot.tsx:9` — support, courses and website
- `apps/gerenciador/src/interface/src/features/pc/CloudOffer.tsx:8` — cloud affiliate (used in `PcScreen.tsx:83` and `CatalogDetails.tsx:68`)
- `apps/gerenciador/src/interface/src/lib/catalog.ts:57` — window default site

## Tests

- `apps/gerenciador/tests/agente/core.test.ts` — the app catalog, the cache only when it is newer and the broken cache ignored; item translation.
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — a blank affiliate notice in the feed falls back to the next one or to the default, in both languages (R8).
- The website catalog and the feed have no test.

## Known failures

- The downloaded catalog has no hash or signature, only format validation. Whoever controls the website swaps the install commands of every item. `apps/gerenciador/src/agente/catalog.ts:48`
- The website catalog does not require https: `refreshCatalog` does not use the core's `downloadCatalog` (`packages/core/src/catalog.ts:161`), and `validateCatalog` does not check `site`. `apps/gerenciador/src/agente/catalog.ts:45`
- The `site` comes from inside the catalog itself. An accepted catalog with another `site`, even `http://`, changes where the next catalogs and the feed come from. `apps/gerenciador/src/agente/catalog.ts:42`
- The feed is accepted without checking the fields, beyond `versao: 1`. The affiliate URL goes straight into a link, filtered only by `http`/`https`. `apps/gerenciador/src/agente/catalog.ts:153`
- The website feed does not check `geradoEm`: an older feed overwrites the cache. `apps/gerenciador/src/agente/catalog.ts:154`
- The package catalog is read outside the `try`. If it is invalid, or if the file is missing (the default `{"itens":[],"combos":[]}` does not pass validation), `loadCatalog` throws even with a valid cache. `apps/gerenciador/src/agente/catalog.ts:26`
- The `SPECIALIST_CATALOG_URL` variable, which the core respects (`packages/core/src/catalog.ts:162`), is ignored by the manager. `apps/gerenciador/src/agente/catalog.ts:42`
- With the website down, the agent keeps the catalog it has, with no warning that it is old. `apps/gerenciador/src/agente/catalog.ts:52`
