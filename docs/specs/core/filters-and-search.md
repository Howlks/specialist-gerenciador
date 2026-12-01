# Catalog filters and search

> Status: ready · Area: core

## What it does

Computes the attributes of each item and pack, filters, counts, sorts and reads the filter from the address. The site's Explore and Packs pages and the manager's Discover use the whole module. The terminal search and the MCP connector search use only the scorer.

## Rules

R1. There are 15 filter groups (`FACETS`): `tipo`, `alvo`, `uso`, `cat`, `env`, `so`, `gpu`, `licenca`, `seg`, `midia`, `linguagem`, `tamanho`, `rede`, `acesso`, `estado`.
R2. Fixed values: `alvo` (`claude-code`, `claude-app`, `cursor`, `codex`, `chatgpt`, `outra`), `uso` (10 values), `seg` (`ok`, `atencao`, `risco`), `acesso` (`livre`, `claude`, `conta`, `chave`, `pago`), `estado` (`instalado`, `nao`, `atualizar`).
R3. Outside the groups: minimum and maximum stars, contributors, days since the last change, "cabe no meu PC" ("Runs on my PC"), "mostrar novos" ("Show new projects") and "aceita apoio" ("Accepts donations").
R4. There are 7 sort orders: `relevancia`, `estrelas`, `atualizado`, `tamanho`, `nome`, `contrib`, `novos`.
R5. An item's attributes come from `env`, `kind`, `cats`, `os`, `req`, `gh`, `seg`, `models`, `videos`, `previa`, from the install commands (`i.c`) and from the packs of the `reversa` theme. `usos` and `alvos` add only valid values. `acesso` replaces the deduction only with a value of `ACCESS_TYPES`. `offline` (1, `true`, 0, `false`) replaces the network. `disco` in GB, times 1024, replaces the size.
R6. An MCP connector counts as `cursor` and `codex`. It gets `chatgpt` only when the commands match `/--transport (http|sse) \S+ https:\/\//`: a single word between the transport and the https address.
R6a. Pack: kinds, uses and licenses add up; system and GPU are what every item accepts; security and access take the worst item.
R7. The search ignores accents and case. A term with fewer than 4 letters does not accept typos. From 4 to 7 letters it accepts edit distance 1; with 8 letters or more, 2. The typo applies to the whole word or to its start.
R8. `filterEntries` returns the results and the counts. The count of a value is how many entries show when only that value is checked in the group, with the other filters kept.
R9. `toParams` and `fromParams` take the filter to the address and back. `hasFilterInUrl` says whether the address has a filter. Renamed keys: `alvo` becomes `ia`, `env` `onde`, `gpu` `placa`, `licenca` `lic`, `linguagem` `ling`, `tamanho` `tam`, `acesso` `conta`.
R10. The terminal and the MCP connector use only the scorer (`createScorer`), as a second attempt after the exact search.
R11. Deduction: the use comes from `cats` through the `CATEGORY_USES` table; `local` when the item has `models`; `seguranca` when the item only appears in packs of the `reversa` theme. The GPU inherits that of the `req.from` item. The repository size only counts when the item has no `models` and the install downloads the repository itself. The reviewed `seg` level applies before the automatic level.
R12. Pack: the network is `online` if any item is. Stars and contributors add up; last push and creation take the highest value. The size only adds up when every size is known. Support applies if any item accepts it. The pack's own videos and preview go into `midia`.
R13. Every search word must match in some field. Weights: name 3, tags 2, text 1. Word score: equal 1; prefix 0.9 (0.5 with a 1-letter term); contains, with 3 letters or more, 0.7; typo 0.6; typo at the start 0.5. The fields include the catalog's English texts.
R14. Status: without the `estado` function in the context, any status filter empties the list. An item with an update counts as `atualizar` and `instalado`. A pack is only `instalado` if every item is.
R15. Without "mostrar novos" ("Show new projects"), an item with fewer stars than `limiteEstrelas` stays hidden; a pack never does. "Cabe no meu PC" ("Runs on my PC") does not filter when the context does not bring `naoCabe`. The days filter removes an entry without a push date.
R16. Order: unknown size goes to the end; ties are broken by stars; the order by name follows the language (`pt-BR` or `en`).
R17. `fromParams` cuts `q` at 120 characters, each value at 40 characters and each group at 40 values. In a fixed group, it accepts only the values of the list and `?`. Limits: stars 10,000,000, contributors 100,000, days 3650.
R18. `facetValues` gives the fixed values in list order, with `?` at the end if some entry has it; license and language go from most to least common. `activeFilterCount` does not count search or order. `notEnoughDisk` is only true with known size and free space.
R19. `scripts/validate.mjs` rejects in the catalog `usos`, `alvos` and `acesso` outside `USES`, `TARGETS` and `ACCESS_TYPES`.

## Files

- `packages/core/src/filters.ts:34` — `FACETS` and fixed values
- `packages/core/src/filters.ts:147` — `itemAttributes`; `:217` — `packAttributes`
- `packages/core/src/filters.ts:290` — `matchScore` and `createScorer` (`:308`)
- `packages/core/src/filters.ts:427` and `:437` — `statusOf` and `failedRules`; `:490` — `filterEntries`
- `packages/core/src/filters.ts:554` — `toParams`; `:571` — `fromParams`
- `packages/core/src/filters.ts:530` — `facetValues`
- `packages/core/src/catalog.ts:225` — `matchesSearch`, the terminal and MCP search
- `packages/core/src/filter-texts.ts` — filter names in pt and en
- `scripts/validate.mjs:141` — validation of the filter fields

## Tests

- `packages/core/test/filters.test.ts` — attributes (`:22`), search (`:77`), counts and status (`:97`), order (`:144`), address (`:160`), values (`:183`), names (`:205`). No test proves the 4- and 8-letter boundary of R7.
- `packages/core/test/core.test.ts:68` — terminal search with a typo (R10)

## Known failures

- The value `estado: atualizar` never matches on the site: its context only returns `instalado` or nothing (`apps/web/src/features/explorar/Explorar.tsx:52`). The manager reports the update (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:122`).
- suspected: a remote connector with another flag between the transport and the address (`--transport http --scope user nome https://...`) does not get `chatgpt` (`packages/core/src/filters.ts:159`).
