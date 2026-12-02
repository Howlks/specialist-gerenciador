# Explore and filters

> Status: ready · Area: site

## What it does
Lists the catalog items with search, 15 filter groups, ranges, sort order and counts.
The rule is the one in the core package, the same as the manager's. The filter goes to the URL and stays saved in the browser.

## Rules
R1. Groups: `tipo`, `alvo`, `uso`, `cat`, `env`, `so`, `gpu`, `licenca`, `seg`, `midia`, `linguagem`, `tamanho`, `rede`, `acesso`, `estado`. Values in the same group add up; different groups intersect.
R2. Outside the groups: "cabe no meu PC", minimum and maximum stars, contributors, days since the last push, accepts support and "projetos novos".
R3. Sort orders: `relevancia`, `estrelas`, `atualizado`, `tamanho`, `nome`, `contrib`, `novos`.
R4. An item with fewer stars than `limiteEstrelas` (500) is hidden. The screen shows how many and a button to show them.
R5. Search: accent-insensitive, in both languages. It matches the exact word, the start of the word and, with 3 letters or more, a fragment of it. Typos only in terms with 4 letters or more (1 typo; 2 typos with 8 letters or more), on the whole word or its start.
R6. URL parameters: `q`, `ordem`, `emin`, `emax`, `contrib`, `dias`, `cabe`, `novos`, `apoio`, and per group `tipo`, `ia`, `uso`, `cat`, `onde`, `so`, `placa`, `lic`, `seg`, `midia`, `ling`, `tam`, `rede`, `conta`, `estado`.
R7. Limits on reading: `q` up to 120 characters; 40 values per group; each value in the format `^[\w.+#?-]{1,40}$`. An unknown value of a fixed group is dropped; `?` (not informed) is accepted.
R8. On open: the URL wins when it has any filter key, even with all values invalid; then the saved filter is ignored. With no filter key in the URL, the saved filter applies, and it is also written to the URL.
R9. Each change replaces the URL with `replaceState`, with no history step. The other page parameters (such as `lang` and `item`) stay.
R10. Saved in `f = { v: 2, p }`, where `p` is the query without the search. It only writes when `p` changes: typing the search does not write again. The old format is converted.
R11. "Limpar" ("Clear") resets the search and the filters and keeps the sort order. It and "Copiar link" ("Copy link") only appear with a filter on or a search. The empty list shows another "Limpar" ("Clear").
R12. "Copiar link" ("Copy link") copies `location.href` and confirms with a toast.
R13. "Cabe no meu PC" removes an item with verdict `no` or that needs more disk than the free space informed.
R14. Long groups (`cat`, `licenca`, `linguagem`) only show values with results or checked values.
R15. The filter panel comes open in the HTML. In the browser, it closes on screens up to 880 px and reopens if the screen grows past that.
R16. Status `instalado`: an item marked "Já tenho" ("I have it") or installed on some computer of the account.
R17. Tie-break: `relevancia`, `atualizado`, `tamanho`, `contrib` and `novos` break ties by stars. Unknown size goes to the end. `nome` compares in the page language.
R18. Search score: each term is worth the best score among the fields, with weight 3 on the name, 2 on the tags and 1 on the text. A term that matches no field removes the item.
R19. URL numbers: rounded; zero, negative or invalid becomes 0. Ceiling: `emin` and `emax` 10,000,000, `contrib` 100,000, `dias` 3650. A value outside the panel steps is valid (`dias=45`).
R20. Count of each value: the entries that pass everything or only fail in their own group. The star ranges respect the chosen maximum.
R21. Groups open from the start: `tipo`, `alvo`, `uso` and `so`. The others open when they gain a checked value, also when it comes from the link or the saved filter after the first render.
R22. A fixed group shows `?` when some item does not inform the data.
R23. With the PC unknown, the panel shows the link to set it up.
R24. Packs use the same panel without saving in the browser, without hiding new projects and without the "projetos novos" check (see [packs.md](packs.md)).
R25. The site never reports `atualizar` (it does not know installed versions): the `estado` group shows only `instalado` and `nao`, and `atualizar` from the link or the saved filter is dropped on open, with the URL rewritten without it. Only the manager reports updates.

## Files
- `packages/core/src/filters.ts:437` — `failedRules`, the rule of each filter
- `packages/core/src/filters.ts:290` and `:308` — `matchScore` and `createScorer`, the search
- `packages/core/src/filters.ts:490` — `filterEntries`, counts and sort order
- `packages/core/src/filters.ts:571` and `:598` — `fromParams` and `hasFilterInUrl`, URL reading
- `apps/web/src/features/explore/useFilters.ts:33` — URL and saved filter
- `apps/web/src/features/explore/filters.ts:16` — conversion of the old filter; `:42` — `forSite`, the values the site never offers (R25)
- `apps/web/src/features/explore/Explore.tsx:37` — user context (PC, installed) and screen
- `apps/web/src/features/explore/FilterPanel.tsx` — panel

## Tests
- `packages/core/test/filters.test.ts` — groups, search, counts, sort orders, URL, fits, status and disk
- `apps/web/test/explore.test.tsx` — list, URL, counts, filter from the link, saved filter, a closed group that opens with a value from the link or the saved filter (R21), no `atualizar` (R25)
- `apps/web/test/logic.test.ts` — search, saved filter, count of hidden items
- `apps/web/test/components.test.tsx` — count of hidden items with an empty search
- R15 no test: the setup returns `matches` false (`apps/web/test/setup.ts:15`).

## Known failures
- A group closed by default does not open when the filter comes from the link or from the saved filter. The open state is computed before the filter loads. `apps/web/src/features/explore/FilterPanel.tsx:24`
- The `atualizar` value of the `estado` group never matches: the site only reports `instalado` or nothing. `apps/web/src/features/explore/Explore.tsx:52`
- On a small screen, the panel shows open and only closes after hydration. `apps/web/src/features/explore/Explore.tsx:79`
