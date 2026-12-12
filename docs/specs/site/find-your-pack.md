# Find your pack

> Status: ready · Area: site

## What it does

The user writes what they want to do and the site suggests a pack and some catalog items.
It is word matching in the browser. No AI, no cost and the text is not sent anywhere.
The rule lives in the core package (`packages/core/src/find-pack.ts`); the site passes its catalog, the item names in the chosen language, the verdict on this PC and the security seal.

## Rules

R1. Text with fewer than 3 characters, after trimming the spaces at the ends, shows a warning and does not search.
R2. The text is read without accents and in lowercase. It works in Portuguese and in English.
R3. Stems: the text is split on everything that is not `a-z` or `0-9` (a digit counts as a letter). A word with 4 characters or more goes in, except the `STOP_WORDS` list. 3-character exceptions: `apk`, `api`, `ctf`. This limit only applies to stems, not to synonyms (R5).
R4. Each stem is cut to its first 5 characters and counts when a word of the compared text starts with it (`narr` counts in "narrar", `arte` does not count in "parte").
R5. There is a synonym table per category (`SYNONYMS`) and another per pack theme (`THEME_SYNONYMS`). They match at the start of a word of the text, with no length limit: `dev`, `bug`, `app` and `3d` count. A term with a trailing space also asks for the end of the word, such as `' dub '` and `'mod '`; a leading space changes nothing. The front-end words (`FRONT_END`: `front`, `react`, `vue`, `angular`, `svelte`, `next`, `html`, `css`, `tailwind`) point to `sites`, `design` and the `design` theme; `web` to `sites` and that theme; the whole words `ui` and `ux` to `design` and that theme. The catalog search reads the same tables ([../core/filters-and-search.md](../core/filters-and-search.md) R21).
R6. Pack score: stems in the name, goal and tagline (PT and EN) are worth 2 per hit; in the theme name (PT and EN), 1.5; plus the theme points (R16); stems in the item names, 1; the average of the category points of the pack items, times 1.5.
R7. Only a pack with 1.5 points or more goes in. The highest score wins; on a tie, the one that comes first in the catalog.
R8. Extra items: outside the chosen pack, with 500 stars or more (`limiteEstrelas` of the catalog) or of type `mod`.
R9. An item that does not run on the PC loses 3 points. An item with the `risco` seal loses 5. An item with verdict `ok` or `addon` gains 0.5.
R10. Only an item with more than 2 points goes in, from highest to lowest; on a tie, the one with more stars. At most 4 items with a pack, 6 without a pack.
R11. With no pack and no item, the screen says it found nothing.
R12. The result opens in a window with the user's request, the pack card and the item list with verdict and seal. A pack of theme `design`, `midia` or `jogos` also gets the link "Ver perfis de <tarefa>" to `/profiles?task=web`, `video` or `games` ([../planned/profile-showcase.md](../planned/profile-showcase.md) R19).
R13. "Adicionar os {n} ao setup" ("Add all {n} to setup") puts the suggested items in the setup. It is the main button only when there is no pack. The pack is added from its own card.
R14. Four ready-made ideas fill the field and search right away.
R15. Each category synonym found adds the category weight: `pixel` 3; `dub` 2.5; `legenda`, `avatar`, `musica`, `jogos`, `local`, `auto` and `docs` 2; `voz`, `img`, `anim` and `mods` 1.5; the others 1. Several words of the same category add up.
R16. Each theme synonym found adds 0.75 to the theme, up to 3.
R17. Item score: stems in the name, translated name, `sub` and `what` (PT and EN) are worth 1.5 per hit; each category of the item adds 1.5 times its points (R15).
R18. The item name closes the window and opens its drawer. With the window closed, the `assist.again` link reopens the last result.
R19. A category label of the catalog (Portuguese and English) also counts as a synonym of its category, with the category weight, when no synonym of the table already covers it: a new category matches by its own name, and a label like "Dublagem", already covered by `dubl`, does not count twice. A theme matches by its own name through the stems (R6). A test requires a table entry for every catalog category and every theme with a pack, so a new one fails CI until it gets its synonyms.
R20. The field opens the packs section of the home page ([home-page.md](home-page.md) R14), with the label "O que você quer fazer com IA?" (What do you want to do with AI?). Under it, one line says how it works (`assist.how`): "Como funciona: busca por palavras aqui no seu navegador. Não usa IA e o texto não sai do seu computador." (How it works: word matching right here in your browser. No AI, and your text never leaves your computer.)

## Files

- `packages/core/src/find-pack.ts:11-53` — tables `FRONT_END`, `SYNONYMS`, `CATEGORY_WEIGHT`, `THEME_SYNONYMS`, `STOP_WORDS` and `SHORT_WORDS`
- `packages/core/src/find-pack.ts:107` — `wordStart`, a table word at the start of a word of the text
- `packages/core/src/find-pack.ts:163` — `categoryTests`, the table's synonyms plus the category labels not yet covered
- `packages/core/src/find-pack.ts:176` — `categoryPoints`, category and theme points
- `packages/core/src/find-pack.ts:184` — `findPack`, stems and scoring of packs and items
- `apps/web/src/features/find-pack/find.ts:11` — `findPack`, the site's catalog, names, verdict and seal passed to the core
- `apps/web/src/features/find-pack/FindBox.tsx:23` — result: pack, items and "Adicionar"
- `apps/web/src/features/find-pack/FindBox.tsx:69` — field, ideas, warning and window; `:110` — `goalHow`, the line that says how it works (R20)

## Tests

- `apps/web/test/logic.test.ts:239` — with the real catalog: right pack in both languages, extra items outside the pack and nothing when nothing matches
- `packages/core/test/find-pack.test.ts:29` — with a small catalog: the pack in both languages, items outside the pack, the star limit, the `risco` penalty and nothing found
- `apps/web/test/logic.test.ts:255` — every catalog category and theme has its synonyms in the tables (R19)
- `packages/core/test/find-pack.test.ts:48` — a category the tables do not know matches by its label in both languages; `:57` — a label already covered does not count twice (R19)
- `packages/core/test/find-pack.test.ts:64` — a word matches only at the start of a word: `arte` not in "parte", `tema` not in "sistema", `'mod '` not in "mods"
- `packages/core/test/find-pack.test.ts:81` — every front-end word points to `sites` or `design` and to the `design` theme (R5)
- `apps/web/test/home.test.tsx:67` — the line that says how it works, pointed to by the field (R20)
- No test of the weights, the tie-breaks or the result window.

## Known failures

None.
