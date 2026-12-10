# Packs

> Status: ready · Area: site

## What it does
Shows the official packs by theme, with the same search and the same filters as Explore.
The page also receives a setup code ([setup-code-and-sharing.md](setup-code-and-sharing.md)) and shows the community showcase ([community.md](community.md)).

## Rules
R1. With no filter, search, sort order or theme: packs grouped by theme, with the groups in the order of `THEMES` and no empty group. Within a theme, by summed stars, because without a search the `relevance` order ties. A pack with no known theme goes into an untitled grid at the end.
R2. With a filter, search, sort order or theme: a single grid, in the requested order.
R3. The packs filter stays only in the URL. It is not saved in the browser.
R4. Pack attributes come from the items. Type, AI, use, category, environment, license, media and language join the values. System and GPU keep what every item accepts. Security and access keep the worst item. Stars, contributors and size add up. Updated and created keep the largest. The pack's own videos and preview count in media. A pack has no star threshold.
R5. The packs screen does not offer the `newest` sort order or the "projetos novos" box; `order=newest` and `new=1` from the URL are dropped on open, and the URL is rewritten without them.
R6. The chosen theme stays in `theme` in the local state. The home page uses the same theme.
R7. The theme chips show the count of packs that pass the filters.
R8. Pack card: cover ([pack-cover.md](pack-cover.md) R5), theme, name, tagline, goal, items, PC verdict, warnings, preview, videos and actions, and the "Ver o pack" ("See the pack") link to the pack's own page ([pack-page.md](pack-page.md) R10).
R9. Pack verdict: the worst among the items. A Claude add-on counts as ok.
R10. An item marked "Já tenho" ("I have it") shows as installed. With some installed, the progress bar shows.
R11. Main button: puts in the setup only the missing items. With nothing installed it says "Plugar pack" ("Plug in pack"); with some installed, "Plugar os N que faltam" ("Plug in the N missing"); with all installed, it becomes "Tudo instalado" ("All installed").
R12. With the agent published, the one-click links show (see [one-click.md](one-click.md)). The link carries `combo:<id>` only when no item is installed. With some installed, the Remove link also shows, with only the installed ones.
R13. A pack with an item with the `risco` seal shows a warning with the name of each one.
R14. A pack or item for advanced use shows the tag and the risk warning.
R15. `?pack=<id>` of a pack that exists scrolls to the `#pack-<id>` card, 300 ms after opening, on any page.
R16. Pack videos: the pack's own or, with none, the first of each item. At most 4.
R17. The search finds by pack name and id (weight 3), by theme and by item names and tags (weight 2), and by goal and tagline (weight 1).
R18. The active filters are removable chips with "Limpar tudo" ("Clear all"), as in Explore R11 and R28. "Copiar link do filtro" ("Copy filter link") shows with a filter, search, sort order or theme.
R19. The count "N packs" stays in the stuck bar. The screen reader hears "N packs encontrados" ("N packs found") once the change stops (Explore R29). It counts the packs of the chosen theme. An empty list shows "nenhum" with "Limpar" ("Clear").
R20. The bar, the column and the sheet are Explore's (Explore R15, R26, R27, R30 to R32). The bar sticks only while the official packs are on the screen; the setup code and the community showcase come after it.
R21. A known theme gets the theme tag. A pack with `house` gets the "Pack da casa" ("In-house pack") tag. An item already in the setup gets another color and the hidden text "No seu setup" ("In your setup").
R22. At build time, an item with level `risco` (the curation review overrides it) and without `avancado` becomes advanced, with a risk warning in pt and en.
R23. At build time, a pack without `avancado` loses its at-risk items. A pack whose items are all at risk keeps them and becomes advanced use, with the default risk warning in pt and en. An advanced pack stays the same.
R24. On the packs page the chosen theme also goes to the URL as `theme=<id>`, with `replaceState` and keeping the other parameters, so the copied link opens with it. A valid `?theme=` on open wins over the saved theme and becomes the chosen one. The home page keeps the theme only in the local state.
R25. A pack with a real example ([example-pages.md](example-pages.md) R1) shows it at the end of its card: the poster, "Exemplo feito com este pack" (Example made with this pack), or "Exemplo relacionado" (Related example) when none of the pack's items made it, the example's title and its honest caption ([example-pages.md](example-pages.md) R5). The title is the link to the example page in the page language, and it covers the whole card, so the card is one click and the link's name is the title on screen; the focus ring goes around the card.

## Files
- `apps/web/src/features/packs/Packs.tsx:51` — `Official`, list, filters and theme, in `FilterShell`; `:23` — `PACK_ORDERS`, without `newest` (R5)
- `apps/web/src/features/explore/FilterShell.tsx:91` — `FilterShell`, bar, chips, column and sheet (R18 to R20)
- `apps/web/src/features/packs/PackCard.tsx` — card; its pieces (`usePackState`, `PackTags`, `PackRisk`, `PackPreview`, `PackActions`) also make the pack page ([pack-page.md](pack-page.md) R2)
- `apps/web/src/features/examples/PackExample.tsx:9` — `PackExample`, the example on the card (R25)
- `apps/web/src/features/packs/ThemeChips.tsx:28` — theme in the URL (`useThemeInUrl`, R24); `:47` — theme in the local state
- `apps/web/src/features/explore/useFilters.ts:48` — `useFilters`, filter in the URL and "Limpar"
- `apps/web/src/features/explore/filters.ts:61` — `forPacks`, what the packs screen drops (R5)
- `packages/core/src/filters.ts:217` — pack attributes; `:476` sort order
- `apps/web/src/features/advanced/AdvancedNotice.tsx` — advanced use warning
- `apps/web/src/features/layout/UrlEffects.tsx:56` — `?pack=`
- `packages/core/src/media.ts:69` — pack videos
- `scripts/public-catalog.mjs:33` — risk becomes advanced (`gateRisk`); `:65` — leaves the regular packs or makes the pack advanced (`noRisk`)

## Tests
- `apps/web/test/explore.test.tsx` — pack search and filters in the URL; `order=newest` and `new=1` dropped (R5); theme in the URL (R24); the bar's count and chips and the sheet on a small screen (R18, R20)
- `packages/core/test/filters.test.ts:65` — pack attributes
- `tests/test-security.mjs:150` — an at-risk item becomes advanced and leaves the regular pack; `:172` — a pack with all items at risk becomes advanced (R23)
- `apps/web/test/components.test.tsx` — advanced use warnings; the example on the card, made with the pack or only related (R25)
- `apps/web/test/regressions.test.tsx` — heading levels of the cards
- `apps/web/test/media.test.tsx` — preview and videos on the card

## Known failures
None.
