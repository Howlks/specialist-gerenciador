# Catalog filters and search

> Status: ready · Area: core

## What it does

Computes the attributes of each item and pack, filters, counts, sorts and reads the filter from the address. The site's Explore and Packs pages and the manager's Discover use the whole module. The terminal search and the MCP connector search use only the scorer. The search also understands what a word means through the category and theme synonyms (R21), and picks the packs a search finds (R22).

## Rules

R1. There are 15 filter groups (`FACETS`): `kind`, `target`, `use`, `cat`, `env`, `os`, `gpu`, `license`, `security`, `media`, `language`, `size`, `network`, `access`, `status`.
R2. Fixed values: `target` (`claude-code`, `claude-app`, every AI of `OTHER_AIS`, `chatgpt`, `other`, R23), `use` (10 values), `security` (`ok`, `warning`, `risk`), `access` (`free`, `claude`, `account`, `key`, `paid`), `size` (`upto10`, `upto100`, `upto1g`, `over1g`), `status` (`installed`, `not-installed`, `update`).
R3. Outside the groups: minimum and maximum stars, contributors, days since the last change, "cabe no meu PC" ("Runs on my PC"), "mostrar novos" ("Show new projects"), "aceita apoio" ("Accepts donations") and the least gain of a measured skill (`minScore`, [eval-score.md](eval-score.md) R8).
R4. There are 9 sort orders: `relevance`, `stars`, `trending`, `updated`, `size`, `name`, `contrib`, `newest`, `score` ([eval-score.md](eval-score.md) R10). `trending` ("Em alta na semana", Trending this week) sorts by the stars gained in the last weekly stats run, the item's `trending` ([catalog-format.md](catalog-format.md) R22). Because the list lives here, the site's Explore and Packs and the window's Discover offer it with no change of their own; `score` only shows with a measured skill (`sortOrders`).
R5. An item's attributes come from `env`, `kind`, `cats`, `os`, `req`, `gh`, `security`, `models`, `videos`, `preview`, from the install commands (`i.c`) and from the packs of the `reverse` theme. `uses` and `targets` add only valid values. `access` replaces the deduction only with a value of `ACCESS_TYPES`. `offline` (1, `true`, 0, `false`) replaces the network. `disk` in GB, times 1024, replaces the size.
R6. An MCP connector counts as every AI of `OTHER_AIS`, or, on the old SSE transport, as each one with an install recipe; a skill, as each one with an install recipe (`recipeAis`, [cli-install.md](cli-install.md)); a plugin, mod or agent, as none. A connector gets `chatgpt` only when the commands match `/--transport (http|sse) \S+ https:\/\//`: a single word between the transport and the https address.
R6a. Pack: kinds, uses and licenses add up; system and GPU are what every item accepts; security and access take the worst item.
R7. The search ignores accents and case. A term with fewer than 4 letters does not accept typos. From 4 to 7 letters it accepts edit distance 1; with 8 letters or more, 2. The typo applies to the whole word or to its start. A term some entry of the list has exactly as typed takes no typo, because it is a word and not a mistake ("voice" is one letter from "voce"); it still finds itself without its last letter ("jogos" finds "jogo").
R8. `filterEntries` returns the results and the counts. The count of a value is how many entries show when only that value is checked in the group, with the other filters kept.
R9. `toParams` and `fromParams` take the filter to the address and back. `hasFilterInUrl` says whether the address has a filter. Each group goes under its own name, except `target`, which goes as `ai`; the other parameters are `q`, `order`, `min-stars`, `max-stars`, `contrib`, `score`, `days`, `fits`, `new` and `funding`.
R10. The terminal and the MCP connector use only the scorer (`createScorer`), as a second attempt after the exact search.
R11. Deduction: the use comes from `cats` through the `CATEGORY_USES` table; `local` when the item has `models`; `security` when the item only appears in packs of the `reverse` theme. The GPU inherits that of the `req.from` item. The repository size only counts when the item has no `models` and the install downloads the repository itself. The reviewed `security` level applies before the automatic level.
R12. Pack: the network is `online` if any item is. Stars and contributors add up; the weekly gain is the sum of the items' known gains, and unknown when no item has one; last push and creation take the highest value. The size only adds up when every size is known. Support applies if any item accepts it. The pack's own videos and preview go into `media`.
R13. Every search word must match in some field or through a synonym (R21). Weights: name 3, tags 2, text 1. A reference setup is also found by its author (name) and by its `summary` and `en.summary` (text) ([reference-setups.md](reference-setups.md) R7). Word score: equal 1; prefix 0.9 (0.5 with a 1-letter term); contains, with 3 letters or more, 0.7; typo 0.6; typo at the start 0.5. The fields include the catalog's English texts.
R14. Status: without the `status` function in the context, any status filter empties the list. An item with an update counts as `update` and `installed`. A pack is only `installed` if every item is.
R15. Without "mostrar novos" ("Show new projects"), an item with fewer stars than the context's `starThreshold` (the catalog's) stays hidden; a pack never does. "Cabe no meu PC" ("Runs on my PC") does not filter when the context does not bring `doesNotFit`. The days filter removes an entry without a push date.
R16. Order: unknown size and unknown weekly gain go to the end; ties are broken by stars (so, with no `trending` in the catalog, the `trending` order is the `stars` order); the order by name follows the language (`pt-BR` or `en`).
R17. `fromParams` cuts `q` at 120 characters, each value at 40 characters and each group at 40 values. In a fixed group, it accepts only the values of the list and `?`. Limits: stars 10,000,000, contributors 100,000, score 100, days 3650.
R18. `facetValues` gives the fixed values in list order, with `?` at the end if some entry has it; license and language go from most to least common. `activeFilterCount` does not count search or order. `notEnoughDisk` is only true with known size and free space.
R19. `scripts/validate.mjs` rejects in the catalog `uses`, `targets` and `access` outside `USES`, `TARGETS` and `ACCESS_TYPES`.
R20. The site does not offer the `status` value `update`, because it does not know the installed versions; it drops the value from the link and the saved filter (site [explore-and-filters.md](../site/explore-and-filters.md) R25). Only the manager reports updates.
R21. Synonyms (`searchSynonyms`, with the tables of [find-your-pack.md](../site/find-your-pack.md) R5): a word points to each category of `SYNONYMS` and each theme of `THEME_SYNONYMS` with a table word that starts it (a trailing space asks for the whole word). A `STOP_WORDS` word or a one-letter word points to nothing. Parts joined by `-` or `.` ("front-end", "next.js") are also read together, and each part gets what the whole points to. The front-end words (`react`, `vue`, `angular`, `svelte`, `next`, `nextjs`, `tailwind`, `css`, `html`, `front`, `frontend`, `front-end`, `web`, `ui`, `ux`, `landing`) point to `sites` or `design`. A word takes its synonym value when it beats its field value. An item in a category the word points to gets 0.4 (`SYNONYM_SCORE`), under the least real match (0.5), so real matches come first. A pack gets 2 (`PACK_SYNONYM_SCORE`, a tag's weight) times its level: the share of its items in such a category, plus 1 when the word points to its theme, halved; under 0.25 it gets nothing. The precomputing is per search, like the scorer's. The terminal and the connector pass no categories, so their search stays literal.
R22. `bestPacks` gives the packs a search finds, best first (points, then summed stars), 3 at most by default, none without a search: "react" puts `agencia` first. Explore shows them above the items ([explore-and-filters.md](../site/explore-and-filters.md) R34).
R23. `packages/core/src/ais.ts` is the one list of the AIs and their names (`INSTALL_AIS`, `AI_LABEL`, `OTHER_AIS`). The filter values and labels, the install box, the home page strip, the manager and every sentence of the site that names the AIs (`aiSentence`) come from it: a new AI is a line there. `AI_LIMITS` says what does not work in all of them. The files that cannot call it (READMEs, the npm description, the slogans) are kept equal by `packages/core/test/ai-texts.test.ts`. A test keeps it equal to the list of the `specialist-context` library.
R24. A search that names an AI (its id, its name, with or without the part in parentheses) finds what works with it: each of those words gets 2 (a tag's weight) in an entry with that `target`.
R25. With `chatgpt` chosen in the `target` group and the `relevance` order, a connector on an https address (`hosted`), which goes inside the chat, comes before the programs that only work next to it; search points still come first, and each part goes by stars.

## Files

- `packages/core/src/filters.ts:106` — `FACETS` and fixed values
- `packages/core/src/filters.ts:231` — `itemAttributes`; `:305` — `packAttributes`
- `packages/core/src/filters.ts:382` — `matchScore` and `createScorer` (`:426`)
- `packages/core/src/filters.ts:411` — `synonymScore`, a word's synonym value (R21); `:530` — `bestPacks` (R22)
- `packages/core/src/find-pack.ts:136` — `searchSynonyms`, what each search word points to (R21)
- `packages/core/src/filters.ts:581` and `:591` — `statusOf` and `failedRules`; `:652` — `filterEntries`
- `packages/core/src/filters.ts:723` — `toParams`; `:741` — `fromParams`
- `packages/core/src/filters.ts:699` — `facetValues`
- `packages/core/src/catalog.ts:614` — `matchesSearch`, the terminal and MCP search
- `packages/core/src/filter-texts.ts` — filter names in pt and en
- `scripts/validate.mjs:183` — validation of the filter fields
- `packages/core/src/ais.ts` — `aiSentence`, `aisNamedIn` (R23, R24)

## Tests

- `packages/core/test/filters.test.ts` — attributes (`:22`), search (`:77`), synonyms: "react" finds frontend-design, a real match ranks first, a stop word matches nothing, a pack's level (`:96`, R21), best packs (`:133`, R22), counts and status (`:153`), order (`:200`), the `trending` order with unknown gains last and a pack's sum (`:213`), address (`:231`), values (`:254`), names (`:276`). No test proves the 4- and 8-letter boundary of R7.
- `packages/core/test/find-pack.test.ts:78` — what a word points to: the front-end words, parts joined by `-` or `.`, stop words and one-letter words (R21)
- `packages/core/test/core.test.ts:72` — terminal search with a typo (R10)
- `packages/core/test/filters.test.ts` — every AI of the list as a value and a search by its name (R6, R24); `packages/core/test/web-install.test.ts` — the sentences and the names in a search (R23, R24)

## Known failures

None.
