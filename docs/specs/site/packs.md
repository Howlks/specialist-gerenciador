# Packs

> Status: ready · Area: site

## What it does
Shows the official packs by theme, with the same search and the same filters as Explore.
The page also receives a setup code ([setup-code-and-sharing.md](setup-code-and-sharing.md)) and shows the community showcase ([community.md](community.md)).

## Rules
R1. With no filter, search, sort order or theme: packs grouped by theme, with the groups in the order of `THEMES` and no empty group. Within a theme, by summed stars, because without a search the `relevancia` order ties. A pack with no known theme goes into an untitled grid at the end.
R2. With a filter, search, sort order or theme: a single grid, in the requested order.
R3. The packs filter stays only in the URL. It is not saved in the browser.
R4. Pack attributes come from the items. Type, AI, use, category, environment, license, media and language join the values. System and GPU keep what every item accepts. Security and access keep the worst item. Stars, contributors and size add up. Updated and created keep the largest. The pack's own videos and preview count in media. A pack has no star threshold.
R5. The packs screen does not offer the `novos` sort order or the "projetos novos" box.
R6. The chosen theme stays in `tema` in the local state. The home page uses the same theme.
R7. The theme chips show the count of packs that pass the filters.
R8. Pack card: theme, name, tagline, goal, items, PC verdict, warnings, preview, videos and actions.
R9. Pack verdict: the worst among the items. A Claude add-on counts as ok.
R10. An item marked "Já tenho" ("I have it") shows as installed. With some installed, the progress bar shows.
R11. Main button: puts in the setup only the missing items. With nothing installed it says "Plugar pack" ("Plug in pack"); with some installed, "Plugar os N que faltam" ("Plug in the N missing"); with all installed, it becomes "Tudo instalado" ("All installed").
R12. With the agent published, the one-click links show (see [one-click.md](one-click.md)). The link carries `combo:<id>` only when no item is installed. With some installed, the Remove link also shows, with only the installed ones.
R13. A pack with an item with the `risco` seal shows a warning with the name of each one.
R14. A pack or item for advanced use shows the tag and the risk warning.
R15. `?pack=<id>` of a pack that exists scrolls to the `#pack-<id>` card, 300 ms after opening, on any page.
R16. Pack videos: the pack's own or, with none, the first of each item. At most 4.
R17. The search finds by pack name and id (weight 3), by theme and by item names and tags (weight 2), and by goal and tagline (weight 1).
R18. "Limpar" ("Clear") clears the search and the filters and keeps the sort order. It shows with a filter or a search. "Copiar filtro" shows with a filter, search or sort order.
R19. The pack count is read live. An empty list shows "nenhum" with "Limpar" ("Clear").
R20. The filter panel starts collapsed on a small screen and expanded on the others.
R21. A known theme gets the theme tag. A pack with `house` gets the "Pack da casa" ("In-house pack") tag. An item already in the setup gets another color and the hidden text "No seu setup" ("In your setup").
R22. At build time, an item with level `risco` (the curation review overrides it) and without `avancado` becomes advanced, with a risk warning in pt and en.
R23. At build time, a pack without `avancado` loses its at-risk items. A pack whose items are all at risk keeps them and becomes advanced use, with the default risk warning in pt and en. An advanced pack stays the same.

## Files
- `apps/web/src/features/packs/Packs.tsx:50` — list, filters and theme
- `apps/web/src/features/packs/PackCard.tsx:42` — card
- `apps/web/src/features/packs/ThemeChips.tsx:17` — theme in the local state
- `apps/web/src/features/explore/useFilters.ts:25` — filter in the URL and "Limpar"
- `packages/core/src/filters.ts:217` — pack attributes; `:476` sort order
- `apps/web/src/features/advanced/AdvancedNotice.tsx` — advanced use warning
- `apps/web/src/features/layout/UrlEffects.tsx:51` — `?pack=`
- `packages/core/src/media.ts:66` — pack videos
- `scripts/public-catalog.mjs:32` — risk becomes advanced (`gateRisk`); `:61` — leaves the regular packs or makes the pack advanced (`noRisk`)

## Tests
- `apps/web/test/explore.test.tsx` — pack search and filters in the URL
- `packages/core/test/filters.test.ts:65` — pack attributes
- `tests/test-security.mjs:144` — an at-risk item becomes advanced and leaves the regular pack; `:166` — a pack with all items at risk becomes advanced (R23)
- `apps/web/test/components.test.tsx` — advanced use warnings
- `apps/web/test/regressions.test.tsx` — heading levels of the cards
- `apps/web/test/media.test.tsx` — preview and videos on the card

## Known failures
- The theme does not go to the URL: the copied link opens without the theme. `apps/web/src/features/packs/ThemeChips.tsx:17` only writes to the state, and `packages/core/src/filters.ts:554` has no `tema` key.
- `?ordem=novos` comes in through the URL (`packages/core/src/filters.ts:592`) and sorts by creation date, but the select has no such option (`apps/web/src/features/packs/Packs.tsx:77`).
- `?novos=1` comes in through the URL (`packages/core/src/filters.ts:590`) and counts as an active filter (`:526`): it undoes the grouping without changing the list. The box is hidden (`apps/web/src/features/explore/FilterPanel.tsx:168`); only "Limpar" turns it off.
