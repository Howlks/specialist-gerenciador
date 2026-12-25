# Explore and filters

> Status: ready · Area: site

## What it does
Lists the catalog items with search, 15 filter groups, ranges, sort order and counts.
The rule is the one in the core package, the same as the manager's. The filter goes to the URL and stays saved in the browser.
The search, the count and the active filters stay stuck under the header; the filters live in a column on a wide screen and in a sheet on a small one.

## Rules
R1. Groups: `kind`, `target`, `use`, `cat`, `env`, `os`, `gpu`, `license`, `security`, `media`, `language`, `size`, `network`, `access`, `status`. Values in the same group add up; different groups intersect.
R2. Outside the groups: "cabe no meu PC", minimum and maximum stars, contributors, days since the last push, accepts support and "projetos novos".
R3. Sort orders: `relevance`, `stars`, `trending` ("Em alta na semana", the stars gained in the last weekly stats run, [core/filters-and-search.md](../core/filters-and-search.md) R4), `updated`, `size`, `name`, `contrib`, `newest`, and `score` ("Maior nota", Highest score) with its filter only when some skill was measured ([core/eval-score.md](../core/eval-score.md) R11).
R4. An item with fewer stars than `starThreshold` (500) is hidden. While one is hidden, one line says how many and why, "{n} projetos com menos de 500 estrelas estão escondidos" ("{n} projects with fewer than 500 stars are hidden"), with the button "Mostrar também" ("Show them too"): the count above it is lower than the number of projects the other pages say.
R5. Search: accent-insensitive, in both languages. It matches the exact word, the start of the word and, with 3 letters or more, a fragment of it. Typos only in terms with 4 letters or more (1 typo; 2 typos with 8 letters or more), on the whole word or its start, and never for a word the catalog has. A word also lets in the items of the categories it means, below every real match ([core/filters-and-search.md](../core/filters-and-search.md) R21): `react` finds Frontend Design.
R6. URL parameters: `q`, `order`, `min-stars`, `max-stars`, `contrib`, `score`, `days`, `fits`, `new`, `funding`, and per group `kind`, `ai`, `use`, `cat`, `env`, `os`, `gpu`, `license`, `security`, `media`, `language`, `size`, `network`, `access`, `status`. The project had no users when they became English (`planned/english-names.md` R13), so the Portuguese names they replaced (`ordem`, `tipo`, `ia`…) are not read.
R7. Limits on reading: `q` up to 120 characters; 40 values per group; each value in the format `^[\w.+#?-]{1,40}$`. An unknown value of a fixed group is dropped; `?` (not informed) is accepted.
R8. On open: the URL wins when it has any filter key, even with all values invalid; then the saved filter is ignored. With no filter key in the URL, the saved filter applies, and it is also written to the URL.
R9. Each change replaces the URL with `replaceState`, with no history step. The other page parameters (such as `lang` and `item`) stay.
R10. Saved in `f = { v: 2, p }`, where `p` is the query without the search. It only writes when `p` changes: typing the search does not write again. The old format is converted.
R11. "Limpar tudo" ("Clear all"), at the end of the active filters (R28), resets the search and the filters and keeps the sort order. It shows with two or more things on; each filter and the search count one. "Copiar link do filtro" ("Copy filter link") shows with a filter on or a search; on a small screen it is icon-only, with the same name. The empty list shows another "Limpar" ("Clear"). The sheet's "Limpar" ("Clear", R27) clears the filters and keeps the search and the sort order.
R12. "Copiar link" ("Copy link") copies `location.href` and confirms with a toast.
R13. "Cabe no meu PC" removes an item with verdict `no` or that needs more disk than the free space informed.
R14. Long groups (`cat`, `license`, `language`) only show values with results or checked values.
R15. Above 880 px the panel is a column beside the results ("Filtros" ("Filters") and the badge of R27 on top). It sticks under the bar (R26), scrolls on its own with `overscroll-behavior: contain`, and ends above the setup ruler (`--ruler-h`). The column is in the HTML, so the panel works without JavaScript on any screen. With JavaScript on a screen up to 880 px, `html.js` (set by the script before the first paint) hides it, and after hydration it is not rendered: the sheet takes its place.
R16. Status `installed`: an item marked "Já tenho" ("I have it") or installed on some computer of the account.
R17. Tie-break: `relevance`, `trending`, `updated`, `size`, `contrib` and `newest` break ties by stars. Unknown size and unknown weekly gain go to the end. `name` compares in the page language.
R18. Search score: each term is worth the best score among the fields, with weight 3 on the name, 2 on the tags and 1 on the text. A term that matches no field and no synonym (R5) removes the item.
R19. URL numbers: rounded; zero, negative or invalid becomes 0. Ceiling: `min-stars` and `max-stars` 10,000,000, `contrib` 100,000, `days` 3650. A value outside the panel steps is valid (`days=45`).
R20. Count of each value: the entries that pass everything or only fail in their own group. The star ranges respect the chosen maximum.
R21. Groups open from the start: `kind`, `target`, `use` and `os`. The others open when they gain a checked value, also when it comes from the link or the saved filter after the first render.
R22. A fixed group shows `?` when some item does not inform the data.
R23. With the PC unknown, the panel shows the link to set it up.
R24. The panel, the bar, the chips and the sheet (R26 to R32) are Explore's only: Packs has the search field and the theme chips ([packs.md](packs.md) R20).
R25. The site never reports `update` (it does not know installed versions): the `status` group shows only `installed` and `not-installed`, and `update` from the link or the saved filter is dropped on open, with the URL rewritten without it. Only the manager reports updates. A `cat` that is not a catalog category (an old one, before `planned/english-names.md` R23) is dropped the same way; the fixed groups already drop a value they do not know (`fromParams`).
R26. The bar (a `search` landmark) holds the search, the sort order (above 880 px) and "Filtros (n)" (up to 880 px). Under them, on one line: the count, the active filters (R28) and "Copiar link do filtro" (R11). It sticks under the header (`top: var(--header-h)` plus the top safe area). At rest it sits on the page; stuck, a full-width band fades in behind it: the header surface, a hairline and a soft shadow. It writes its height to `--bar-h`. The column (R15) and the focus and anchors in the results (`scroll-margin-top`) stop below it, so it never covers the first result. The line of chips never wraps: it scrolls sideways with faded edges, and the bar keeps its height.
R27. Up to 880 px, "Filtros (n)" ("Filters (n)") opens the filters in a modal sheet on the native `<dialog>`. It rises from the bottom on a phone and is a side panel from 600 px. n is the number of filters on; the badge is hidden at 0. Tab stays inside; Esc, the backdrop and the close button close it; the focus goes back to the button; the page behind does not scroll and does not shift sideways. Inside: the sort order and the panel. The footer has "Limpar" ("Clear", disabled with no filter) and "Ver N resultados" ("Show N results"; "Nenhum resultado" ("No results") at 0), which closes it. Growing past 880 px closes it. A browser without the modal `<dialog>` (no `showModal`) gets the `open` attribute instead, so the sheet still opens and closes.
R28. Each active filter is a chip, in the panel order, named "Remover filtro X" ("Remove filter X"). A click removes that filter. The focus moves to the next chip or, with none left, to the search. A value `?` shows with its group: "Sistema: Não informado" ("System: Not stated").
R29. The count is always visible in the bar. A polite live region says "N projetos encontrados" ("N projects found") 700 ms after the last change made on the screen. It never speaks on open or on each keystroke.
R30. After a change made on the screen, a list scrolled past its start goes back to it at once: the bar stuck, the first results right below it.
R31. "/" moves the focus to the search, except while typing in a field or with a window open. Esc in the search clears it, and so does its x button ("Limpar busca" ("Clear search")).
R32. Nothing jumps on open (CLS about 0). A filter from the link or the saved one applies after hydration. The script before the first paint marks `html.filter-wait` when one will apply (Explore and Packs only). The CSS then hides the list, the line of chips and "Filtros (n)" until the filtered list is on the screen, in the same frame, or 2 s at most. A later mount of the page starts with the filter already on: the router mounts it again right after opening, and a click can come from another page.
R33. The note about hidden new projects (R4) is the first line of the item results, under the packs row (R34).
R34. With a search, the packs it finds (`bestPacks`: 3 at most, best first, [core/filters-and-search.md](../core/filters-and-search.md) R22) show in a compact row above the items, under the heading "Packs para "{q}"" ("Packs for "{q}""). Each is a link to its page (`/packs/<id>`) with its cover, name and theme. The screen reader hears only the heading and the links: the cover has an empty `alt` and the theme is hidden from it. Three columns on a wide screen; one line that scrolls sideways up to 600 px. No search or no pack found: no row. The row is part of the list `html.filter-wait` hides (R32), so a search from the link does not make it jump.
R35. Above the title, `/explore` and `/packs` share two tabs, "Projetos" ("Projects") and "Packs", each with how many the catalog has (`ExploreTabs`). They are links to the two pages, in a `nav` named "Explorar"; the tab of the page has `aria-current="page"`. The header has no Packs section: the packs are reached from this tab, the home page and the footer.
R36. In the default view, "Em alta na semana" ("Trending this week") sits above the item grid ([trending-week.md](trending-week.md)).
R37. Each item card has a "Comparar" ("Compare") toggle: 2 or 3 marked items open side by side on `/compare` ([compare-items.md](compare-items.md)).
R38. The list shows 24 cards (`PAGE_SIZE`), then "Mostrando 24 de 135" ("Showing 24 of 135") and "Mostrar mais 24" ("Show 24 more"), which adds the next ones and moves the focus to the first new card. The generated HTML has every card of the list the page opens with, for search engines and for a browser without JavaScript: `html.js` hides the ones past the first 24 before the first paint. The number shown lives in the history entry with its filter, so going back or reloading finds the list as it was; another filter, search or order starts at 24.

## Files
- `packages/core/src/filters.ts:591` — `failedRules`, the rule of each filter
- `apps/web/src/features/explore/ExploreTabs.tsx:10` — `ExploreTabs`, the two tabs (R35)
- `packages/core/src/filters.ts:382` and `:426` — `matchScore` and `createScorer`, the search
- `packages/core/src/filters.ts:652` — `filterEntries`, counts and sort order
- `packages/core/src/filters.ts:741` and `:769` — `fromParams` and `hasFilterInUrl`, URL reading
- `apps/web/src/features/explore/useFilters.ts:48` — `useFilters`, URL and saved filter; `:46` — `hydrated`, a later mount starts with the filter (R32)
- `apps/web/src/features/explore/filters.ts:17` — `fromSaved`, conversion of the old filter; `:50` — `forSite`, the values the site never offers and unknown categories (R25)
- `apps/web/src/features/explore/Explore.tsx:29` — `useFilterContext`, user context (PC, installed); `:49` — `Explore`, the screen
- `apps/web/src/features/explore/FilterPanel.tsx` — panel
- `apps/web/src/features/explore/FilterShell.tsx:89` — `FilterShell`, bar, column and sheet (R15, R26, R27, R29 to R32); `:31` — `useNarrow`
- `apps/web/src/features/explore/FilterShell.module.css:6` — sticky bar and its band; `:68` — sticky column; `:76` — list hidden by `html.filter-wait`
- `apps/web/src/features/explore/ActiveFilters.tsx:28` — `activeFilters`, the chips in the panel order; `:76` — `ActiveFilters` (R11, R28)
- `apps/web/src/components/Sheet.tsx:26` — `Sheet`, the modal sheet (R27)
- `apps/web/src/features/explore/filter-script.ts:9` — `filterWaitScript`, run before the first paint (R32)
- `apps/web/src/features/explore/PackMatches.tsx:14` — `PackMatches`, the packs row (R34)

## Tests
- `packages/core/test/filters.test.ts` — groups, search, counts, sort orders, URL, fits, status and disk
- `apps/web/test/explore-html.test.tsx` — every card in the generated HTML, in English and under `/pt` (R38)
- `apps/web/test/explore.test.tsx` — list, URL, counts, filter from the link, saved filter, a closed group that opens with a value from the link or the saved filter (R21), no `update` (R25), the column in the HTML and the bar with the search, the count and the chips (R15, R26), the sheet with "Filtros (n)", Esc and the focus back (R27), chips and "Limpar tudo" (R11, R28), the polite count (R29), `html.js` and `html.filter-wait` from the scripts (R15, R32), the packs row for `q=react` with the agencia link first and none without a search (R34), the two tabs on both pages with their counts and the marked one (R35), every card in the HTML with 24 on the screen, the next ones with the focus, the same number after going back and 24 again on another filter (R38); `apps/web/test/community-hub.test.tsx` — no Packs section in the header and Explore marked on `/packs` and a pack page (R35)
- `apps/web/test/sheet.test.tsx` — the sheet without `showModal` opens and closes with the `open` attribute (R27)
- `apps/web/test/logic.test.ts` — search, saved filter, count of hidden items
- `apps/web/test/components.test.tsx` — count of hidden items with an empty search; the line with the reason and its button, which brings the count to the whole catalog (R4)

## Known failures
None.
