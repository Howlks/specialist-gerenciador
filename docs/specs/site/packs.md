# Packs

> Status: ready · Area: site

## What it does
Shows the official packs by theme, with a search field and the theme chips. The filter column and the sort order are Explore's only.
The page also receives a setup code ([setup-code-and-sharing.md](setup-code-and-sharing.md)) and shows the community showcase ([community.md](community.md)).

## Rules
R1. With no search and no theme: packs grouped by theme, with the groups in the order of `THEMES` and no empty group. Within a theme, by summed stars, because without a search the `relevance` order ties. A pack with no known theme goes into an untitled grid at the end.
R2. With a search or a theme: a single grid, by relevance.
R3. From the URL the page keeps only the search (`q`) and the theme (R24). A filter group, a sort order or `new=1` from an Explore link is dropped on open, and the URL is rewritten without it. The search is not saved in the browser.
R4. Pack attributes come from the items. Type, AI, use, category, environment, license, media and language join the values. System and GPU keep what every item accepts. Security and access keep the worst item. Stars, contributors and size add up. Updated and created keep the largest. The pack's own videos and preview count in media. A pack has no star threshold.
R6. The chosen theme stays in `theme` in the local state.
R7. The theme chips show the count of packs that pass the search.
R8. Pack card: cover ([pack-cover.md](pack-cover.md) R5), theme, name, tagline, goal, items, PC verdict, warnings, the preview and videos box ([preview-and-videos.md](preview-and-videos.md) R8) and two actions. First the main button "Instalar" ("Install"), a link to the pack's own page ([pack-page.md](pack-page.md) R10); then the add button (R11). The card has no one-click links (R12). On the home page the four cards go without the example (R25) and the preview and videos box, so none is much taller than its neighbours; both are on the pack's page.
R9. Pack verdict: the worst among the items. A Claude add-on counts as ok.
R10. An item marked "Já tenho" ("I have it") shows as installed. With some installed, the progress bar shows.
R11. Add button: puts in the setup only the missing items. With nothing installed it says "Adicionar ao setup" ("Add to setup"); with some installed, "Adicionar os N que faltam" ("Add the N missing"); with all installed, it becomes "Tudo instalado" ("All installed"). It is the second button on the card and the main one on the pack page. An item curation blocked (`core/install-plan.md` R27) never goes in: the button adds the rest, counted as missing, a note names it ("Bloqueado pela curadoria, fica fora do setup: X." / "Blocked by curation, left out of the setup: X."), the one-click links leave it out, and with only blocked items missing the button is disabled.
R12. On the pack page, with the agent published and `gerenciador` chosen in "Instalar na sua IA" ([install-with-ai.md](install-with-ai.md) R3), the one-click links show (see [one-click.md](one-click.md)). The link carries `combo:<id>` only when no item is installed. With some installed, the Remove link also shows, with only the installed ones.
R13. A pack with an item with the `risk` seal shows a warning with the name of each one.
R14. A pack or item for advanced use shows the tag and the risk warning.
R15. `?pack=<id>` of a pack that exists scrolls to the `#pack-<id>` card, 300 ms after opening, on any page.
R16. Pack videos: the pack's own or, with none, the first of each item. At most 4.
R17. The search finds by pack name, id and a reference setup's author (weight 3), by theme and by item names and tags (weight 2), and by goal, tagline and a reference setup's summary (weight 1), and through the synonyms of its items' categories and its theme ([core/filters-and-search.md](../core/filters-and-search.md) R21).
R19. The screen reader hears "N packs encontrados" ("N packs found") once the typing stops. It counts the packs of the chosen theme. An empty list shows "Nada com esses filtros." with "Limpar tudo" ("Clear all"), which clears the search and the theme.
R20. No filter column, filter sheet, sort order or "Copiar link do filtro" ("Copy filter link"): only the search field and the theme chips, which do not stick. A search or theme from the link keeps the list hidden until it applies (`filter-wait`, 2 s at most), so the cards do not jump.
R21. A known theme gets the theme tag; on a reference setup it reads "Setup de referência" ("Reference setup"), and the card shows the source block of [core/reference-setups.md](../core/reference-setups.md) R9 and R10 after the goal. A pack with `house` gets the "Pack da casa" ("In-house pack") tag. An item already in the setup gets another color and the hidden text "No seu setup" ("In your setup").
R22. At build time, an item with level `risk` (the curation review overrides it) and without `advanced` becomes advanced, with a risk warning in pt and en.
R23. At build time, a pack without `advanced` loses its at-risk items. A pack whose items are all at risk keeps them and becomes advanced use, with the default risk warning in pt and en. An advanced pack stays the same.
R24. On the packs page the chosen theme also goes to the URL as `theme=<id>`, with `replaceState` and keeping the other parameters, so the copied link opens with it. A valid `?theme=` on open wins over the saved theme and becomes the chosen one.
R25. A pack with a real example ([example-pages.md](example-pages.md) R1) shows it at the end of its card: the poster, "Exemplo feito com este pack" (Example made with this pack), or "Exemplo relacionado" (Related example) when none of the pack's items made it, the example's title and its honest caption ([example-pages.md](example-pages.md) R5). The title is the link to the example page in the page language, and it covers the whole card, so the card is one click and the link's name is the title on screen; the focus ring goes around the card.

## Files
- `apps/web/src/features/packs/Packs.tsx:67` — `Official`, the search field, the theme chips, the list and the announcement (R1, R2, R19, R20); `:35` — `searchOnly`, what the page keeps from the URL (R3)
- `apps/web/src/features/packs/Packs.module.css:13` — the list hidden while a search or theme from the link applies (R20)
- `apps/web/src/features/packs/PackCard.tsx:164` — `PackCard`; `:127` — `PackActions`, "Instalar" and the add button on the card, the add button on the pack page (R8, R11); `:62` — `PackOneClick`, the one-click links on the pack page (R12); its pieces (`usePackState`, `PackTags`, `PackRisk`, `PackActions`) also make the pack page ([pack-page.md](pack-page.md) R2)
- `apps/web/src/features/examples/PackExample.tsx:9` — `PackExample`, the example on the card (R25)
- `apps/web/src/features/packs/ReferenceSource.tsx:20` — the reference setup block (R21)
- `apps/web/src/features/packs/ThemeChips.tsx:28` — theme in the URL (`useThemeInUrl`, R24); `:47` — theme in the local state
- `apps/web/src/features/explore/useFilters.ts:48` — `useFilters`, the search in the URL
- `packages/core/src/filters.ts:217` — pack attributes; `:476` sort order
- `apps/web/src/features/advanced/AdvancedNotice.tsx` — advanced use warning
- `apps/web/src/features/layout/UrlEffects.tsx:58` — `?pack=`
- `packages/core/src/media.ts:69` — pack videos
- `scripts/public-catalog.mjs:33` — risk becomes advanced (`gateRisk`); `:65` — leaves the regular packs or makes the pack advanced (`noRisk`)

## Tests
- `apps/web/test/explore.test.tsx` — "Packs": the search in the URL as `q`, one grid with it, and the announced count (R1, R2, R17, R19); no filter column, sort order, "Filtros" button or copy link (R20); a filter, `order` and `new=1` from the link dropped, `q` and `theme` kept (R3); "Limpar tudo" with no pack found (R19); theme in the URL (R24)
- `apps/web/test/pack-page.test.tsx` — the card's "Instalar" link and the add button, in this order, in pt and en; "Adicionar os N que faltam" and "Tudo instalado" (R8, R10, R11)
- `apps/web/test/blocked-item.test.tsx` — R11: the add skips a blocked item and names it, in pt and en; disabled with only a blocked item missing
- `apps/web/test/one-click.test.tsx` — no one-click link on the card, even with the agent (R12)
- `packages/core/test/filters.test.ts:65` — pack attributes
- `tests/test-security.mjs:150` — an at-risk item becomes advanced and leaves the regular pack; `:172` — a pack with all items at risk becomes advanced (R23)
- `apps/web/test/components.test.tsx` — advanced use warnings; the example on the card, made with the pack or only related (R25)
- `apps/web/test/regressions.test.tsx` — heading levels of the cards
- `apps/web/test/reference-setup.test.tsx` — the reference setup tag and block on the card, its theme chip (R17, R21)
- `apps/web/test/media.test.tsx` — the preview and videos box on the card

## Known failures
None.
