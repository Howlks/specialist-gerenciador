# Explore and filters

> Status: ready · Area: site

## What it does
Lists the catalog items with search, 15 filter groups, ranges, sort order and counts.
The rule is the one in the core package, the same as the manager's. The filter goes to the URL and stays saved in the browser.

## Rules
R1. Groups: `kind`, `target`, `use`, `cat`, `env`, `os`, `gpu`, `license`, `security`, `media`, `language`, `size`, `network`, `access`, `status`. Values in the same group add up; different groups intersect.
R2. Outside the groups: "cabe no meu PC", minimum and maximum stars, contributors, days since the last push, accepts support and "projetos novos".
R3. Sort orders: `relevance`, `stars`, `updated`, `size`, `name`, `contrib`, `newest`.
R4. An item with fewer stars than `limiteEstrelas` (500) is hidden. The screen shows how many and a button to show them.
R5. Search: accent-insensitive, in both languages. It matches the exact word, the start of the word and, with 3 letters or more, a fragment of it. Typos only in terms with 4 letters or more (1 typo; 2 typos with 8 letters or more), on the whole word or its start.
R6. URL parameters: `q`, `order`, `min-stars`, `max-stars`, `contrib`, `days`, `fits`, `new`, `funding`, and per group `kind`, `ai`, `use`, `cat`, `env`, `os`, `gpu`, `license`, `security`, `media`, `language`, `size`, `network`, `access`, `status`. The project had no users when they became English (`planned/english-names.md` R13), so the Portuguese names they replaced (`ordem`, `tipo`, `ia`…) are not read.
R7. Limits on reading: `q` up to 120 characters; 40 values per group; each value in the format `^[\w.+#?-]{1,40}$`. An unknown value of a fixed group is dropped; `?` (not informed) is accepted.
R8. On open: the URL wins when it has any filter key, even with all values invalid; then the saved filter is ignored. With no filter key in the URL, the saved filter applies, and it is also written to the URL.
R9. Each change replaces the URL with `replaceState`, with no history step. The other page parameters (such as `lang` and `item`) stay.
R10. Saved in `f = { v: 2, p }`, where `p` is the query without the search. It only writes when `p` changes: typing the search does not write again. The old format is converted.
R11. "Limpar" ("Clear") resets the search and the filters and keeps the sort order. It and "Copiar link" ("Copy link") only appear with a filter on or a search. The empty list shows another "Limpar" ("Clear").
R12. "Copiar link" ("Copy link") copies `location.href` and confirms with a toast.
R13. "Cabe no meu PC" removes an item with verdict `no` or that needs more disk than the free space informed.
R14. Long groups (`cat`, `license`, `language`) only show values with results or checked values.
R15. The filter panel comes open in the HTML. With JavaScript on a screen up to 880 px, its body stays hidden until the page is ready (`html.js`, set by the script before the first paint, and `data-pronto` on the box), and then the panel starts closed. It reopens if the screen grows past 880 px and closes if it shrinks back.
R16. Status `instalado`: an item marked "Já tenho" ("I have it") or installed on some computer of the account.
R17. Tie-break: `relevance`, `updated`, `size`, `contrib` and `newest` break ties by stars. Unknown size goes to the end. `name` compares in the page language.
R18. Search score: each term is worth the best score among the fields, with weight 3 on the name, 2 on the tags and 1 on the text. A term that matches no field removes the item.
R19. URL numbers: rounded; zero, negative or invalid becomes 0. Ceiling: `min-stars` and `max-stars` 10,000,000, `contrib` 100,000, `days` 3650. A value outside the panel steps is valid (`days=45`).
R20. Count of each value: the entries that pass everything or only fail in their own group. The star ranges respect the chosen maximum.
R21. Groups open from the start: `kind`, `target`, `use` and `os`. The others open when they gain a checked value, also when it comes from the link or the saved filter after the first render.
R22. A fixed group shows `?` when some item does not inform the data.
R23. With the PC unknown, the panel shows the link to set it up.
R24. Packs use the same panel without saving in the browser, without hiding new projects and without the "projetos novos" check (see [packs.md](packs.md)).
R25. The site never reports `atualizar` (it does not know installed versions): the `status` group shows only `instalado` and `nao`, and `atualizar` from the link or the saved filter is dropped on open, with the URL rewritten without it. Only the manager reports updates.

## Files
- `packages/core/src/filters.ts:437` — `failedRules`, the rule of each filter
- `packages/core/src/filters.ts:290` and `:308` — `matchScore` and `createScorer`, the search
- `packages/core/src/filters.ts:490` — `filterEntries`, counts and sort order
- `packages/core/src/filters.ts:571` and `:598` — `fromParams` and `hasFilterInUrl`, URL reading
- `apps/web/src/features/explore/useFilters.ts:33` — URL and saved filter
- `apps/web/src/features/explore/filters.ts:16` — conversion of the old filter; `:42` — `forSite`, the values the site never offers (R25)
- `apps/web/src/features/explore/Explore.tsx:42` — user context (PC, installed) and screen
- `apps/web/src/features/explore/FilterPanel.tsx` — panel
- `apps/web/src/features/explore/Explore.tsx:25` — `useFilterBox`, the panel box open or closed by screen size (R15)
- `apps/web/src/features/explore/Explore.module.css:6` — panel body hidden on a small screen until the page is ready

## Tests
- `packages/core/test/filters.test.ts` — groups, search, counts, sort orders, URL, fits, status and disk
- `apps/web/test/explore.test.tsx` — list, URL, counts, filter from the link, saved filter, a closed group that opens with a value from the link or the saved filter (R21), no `atualizar` (R25), panel open in the HTML and closed once ready on a small screen, `html.js` from the script (R15)
- `apps/web/test/logic.test.ts` — search, saved filter, count of hidden items
- `apps/web/test/components.test.tsx` — count of hidden items with an empty search

## Known failures

