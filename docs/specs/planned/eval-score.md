# Quality score by evaluation

> Status: planned · Area: core

## What it does

Each catalog skill gets a measured score: the same task runs without and with the skill, and the score shows the success rate and the tokens spent in both. It shows in the item drawer, on the site and in the manager, and serves as a filter and a sort order. It builds on the "without and with" preview (`site/preview-and-videos.md`), which exists in the code and which no item fills. This spec covers the format, the check, the screen, the filter and the order. The evaluations file is written by curation, on its own machine, and comes in by PR; the script that runs the evaluations is left out (see "Known failures").

## Rules

**Data**
R1. New, optional input: `data/avaliacoes.json`, `{ "versao": 1, "itens": { "<item id>": <evaluation> } }`. Without the file, `{ versao: 1, itens: {} }` applies. Changes `operations/data-pipeline.md` R1 and R14.
R2. Each item has a single evaluation, with a single model (a new measurement with another model replaces the whole object). The evaluation has only these fields; an unknown field is an error. `tarefa` and `tarefaEn`: 20 to 500 characters (as in `site/preview-and-videos.md` R3). `modelo`: 1 to 80 characters. `avaliadoEm`: AAAA-MM-DD. `commit`: 40 lowercase hex characters, like `security.commit` (`planned/security-phase-2.md` R1 and R16). `rodadas`: integer from 5 to 100. `sem` and `com`: each with `acerto` (integer from 0 to 100: % of criteria met, average of the runs) and `tokens` (integer greater than 0: average of input plus output per run).
R3. The key must be the `id` of a catalog item with `kind` `skill`. A key of another id or another type is an error. The errors go into the `Dados parados` list and nothing is written (`operations/data-pipeline.md` R3).
R4. A `data/catalog.json` with `nota` in an item or a pack is an error: the score only comes from `data/avaliacoes.json`. Changes `operations/catalog-validation.md`.
R5. The build puts the `nota` field on each evaluated item: the evaluation fields plus `ganho` = `com.acerto` minus `sem.acerto` (integer from -100 to 100, never written by hand). An item without an evaluation comes out without `nota`; a pack never has one. Changes `core/catalog-format.md` R5 and `operations/data-pipeline.md` R4.
R6. `notaDoItem(item)` (core) returns the `nota` only when `ganho` is an integer from -100 to 100 and `sem` and `com` have numeric `acerto` and `tokens`. Otherwise it returns `null`, with no error: a downloaded catalog only goes through the core validation.

**Filter and order**
R7. An item's attributes gain `nota` (`number | null`): the `ganho` from `notaDoItem`, or `null`. A pack's is always `null`. Changes `core/filters-and-search.md` R5.
R8. `Filter` gains `notaMin`, outside the groups, default 0 (off). With `notaMin` greater than 0, only an item with `nota` greater than or equal to it passes; an item without a score and a pack are out. It counts in `activeFilterCount`. Changes `core/filters-and-search.md` R3.
R9. In the URL it is the `nota` parameter. `fromParams` rounds; zero, negative or invalid becomes 0; the cap is 100. `toParams` only writes a value greater than 0, and `hasFilterInUrl` counts it. Changes `core/filters-and-search.md` R9 and R17 and `site/explore-and-filters.md` R6.
R10. New order `nota`, after the orders that already exist when this spec is built: highest `nota` first, items without a score at the end, tie broken by stars. Name: "Maior nota" and "Highest score". Changes `core/filters-and-search.md` R4 and R16.
R11. The Packs page does not offer the `nota` order or the score filter (`site/packs.md`). Explore and Discover offer both; the filter has the steps 0 (any), 10, 25 and 50, and a URL value outside the steps is accepted.

**Screens**
R12. Site drawer: with `nota`, the "Nota medida" section comes after the preview, at the same heading level (changes `site/item-drawer.md` R9). It shows the `tarefa` (the `tarefaEn` in English); the lines "Sem a skill" and "Com a skill", each with success rate (`n%`) and tokens; the `ganho` with sign ("+35 pontos"); the token change, (`com` minus `sem`) ÷ `sem` as a whole % with sign; and "N rodadas, modelo, data". The texts come out in Portuguese and in English.
R13. A `skill` item without `nota`: the section says "Ainda sem nota medida." An item of another type without `nota`: no section.
R14. With `nota.commit` different from `security.commit`, the section carries the warning "A skill mudou depois desta medida". The score still applies to the filter and the order. Without `security.commit`, there is no warning.
R15. Manager: the catalog part of the drawer shows the same section after the preview, with R12 to R14 (changes `manager/drawer-and-media.md` R10).
R16. Showing, filtering and sorting by score makes no network request and writes nothing on the machine: the numbers come from the loaded catalog.
R17. `preview` and `nota` do not depend on each other: with one, without the other or with both, each section shows on its own, even with different tasks (`site/preview-and-videos.md` R1 to R8 stay as they are).

**Source and scope**
R18. The build only reads `data/avaliacoes.json`: it does not call a model or make a network request because of the evaluations, and nothing is collected from the user.
R19. Two evaluations with the same `tarefa` are allowed: one common task per use (web, video, games) is a curation habit, not a build rule.
R20. A pack never gets `nota`, nor the average of its items, and an item's score does not depend on `preview`.

## Files

- `data/avaliacoes.json` (new) — the evaluations; `scripts/avaliacoes.mjs` (new) — `validarAvaliacoes` (R2, R3) and `montarNota` (R5)
- `scripts/data.mjs:67` — adds the evaluations check; `:95` — reads the optional file; `:69` — passes to the public catalog
- `scripts/public-catalog.mjs:38` — puts `nota` on each item; `scripts/validate.mjs:216` — refuses `nota` in the edited catalog (R4)
- `packages/core/src/nota.ts` (new) — type `Nota`, `notaDoItem` (R6) and the token change (R12)
- `packages/core/src/filters.ts:93` — `SORT_ORDERS`; `:149` — attributes; `:523` — `Filter`; `:569` — `failedRules`; `:604` — `comparator`; `:659` — `activeFilterCount`; `:561` and `:578` — URL
- `packages/core/src/filter-texts.ts:73` — order name; `:88` — filter text
- `apps/web/src/features/media/Score.tsx` (new) — section; `apps/web/src/features/drawer/ItemDrawer.tsx:160` — where it goes, after `Preview`
- `apps/web/src/features/explore/FilterPanel.tsx:120` — filter; `apps/web/src/features/packs/Packs.tsx:21` — removes the `nota` order
- `apps/manager/src/interface/src/features/media/Media.tsx:16` — section; `.../drawer/CatalogDetails.tsx:39` — where it goes; `.../discover/DiscoverScreen.tsx:182` — filter
- `apps/web/src/lib/catalog/types.ts:118` and `apps/manager/src/shared/catalog.ts:52` — the item's `nota?` field

## Tests

- **Data (R1 to R6, R18 to R20):** `apps/web/test/data.test.ts` — a valid evaluation becomes `nota` with `ganho`; without the file nothing changes; two evaluations with the same `tarefa` pass; no network request during generation; pack without `nota`; an extra field, `rodadas` 4, `acerto` 101, a key of an item that is not `skill` and a hand-written `nota` in the catalog bring down `generateData`. `packages/core/test/nota.test.ts` (new) — `notaDoItem` with a malformed `nota` returns `null`.
- **Filter and order (R7 to R11):** `packages/core/test/nota.test.ts` (new) — `notaMin`, URL round trip with cap 100, order with items without a score at the end, pack without a score; `packages/core/test/filters.test.ts:204` already covers the order name in both languages. `apps/web/test/explore.test.tsx` — Packs without the order.
- **Screens (R12 to R17):** `apps/web/test/media.test.tsx` — section, empty state for `skill`, commit warning, no network request; `apps/manager/tests/interface/media.test.tsx` — the same section.

## Known failures

- No item or pack has `preview` and the `apps/web/public/previas/` folder does not exist: the "without and with" shows nothing on the site (`apps/web/src/features/media/Preview.tsx:19`) and only the empty state in the manager.
- `validateCatalog` does not refuse an unknown field in an item: a hand-written `nota` would pass today (`scripts/validate.mjs:216-242`).
- Discover lists all `SORT_ORDERS` (`apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx:151`) and Packs only removes `novos` (`apps/web/src/features/packs/Packs.tsx:21`): without R11, the new order would show in Packs, where all tie.
- `ctx` (0 to 4) is a hand-written guess, not a measurement, and the site adds it up as "Peso no Claude" ("Load on Claude") (`apps/web/src/features/setup/resolve.ts:31`). It is not the score's `tokens`.
- `security.commit` is the scanned commit, not the one the user installs (`scripts/security-rules.mjs:145`; `core/catalog-format.md`, known failures): the R14 warning may be wrong, except for the `repo` and `skilldir` items, which `planned/security-phase-2.md` R2 installs at that commit.
- Of the 12 `skill` items, 5 are not "one skill" that is enabled and disabled: `threejs-game`, `phaser` and `ctf-skills` install `--skill '*'` (`data/catalog.json:1842`, `:6206`, `:7513`), `addy-skills` installs a marketplace (`:5464`) and `reverse-api` is a CLI installed by `uv tool` (`:7273`). Curation decides which of them get an evaluation; without one the item shows "Ainda sem nota medida." (R13).
- Outside this spec: the script that runs the evaluations (`scripts/avaliar.mjs`), with the model account of whoever runs it, the choice of the common task per use, the grading of the success rate (a check script per task where possible; a judge model different from the evaluated one in the other cases) and the run record (output and criteria) with a link in the section (no owner spec yet: "Rodar avaliações"). It stays off by default behind a setting, with the step to turn it on described there.
- Outside this spec: the use of the score by the advisor and by `find_skills` (`planned/advisor.md`).
- Outside this spec: score per model, measurement on the user's machine and a seal on the list card (no owner spec yet).
