# Discover screen

> Status: ready · Area: manager

## What it does

Shows the whole catalog inside the manager, with the same filter as the website. The difference is that here the filter knows what is installed and what fits on this computer. The filter rule lives in `packages/core/src/filters.ts`.

## Rules

R1. Uses the same functions as the website: `filterEntries`, `itemEntries`, `facetValues`, `toParams` and `fromParams`.
R2. Bar: search, order (the core's `sortOrders`, `trending` "Em alta na semana" (Trending this week) included, and "Maior nota" (Highest score) with its filter only when some skill was measured, `core/eval-score.md` R11), "Roda no meu PC" (Runs on my PC) chip with a count and "Filtros (n)" (Filters (n)) button, which says whether the panel is open (`aria-expanded`) and points to it (`aria-controls`). The "Limpar tudo" (Clear all) button only shows with an active filter or search, and keeps the order.
R3. The panel opens on its own if a filter is already set on entry; otherwise, the list comes first.
R4. Groups, in this order: status, type, target, use, system, GPU, environment, security, media, size, network, access, category, license, language. A group with no value is hidden from the panel.
R5. Each value shows the count. A value with zero is disabled, unless it is checked: a checked value whose count drops to 0 can still be unchecked.
R6. In category, license and language, only values with results or already checked show.
R7. Ranges: stars from and to, minimum contributors, days since the last change, and "aceita apoio" (accepts sponsorship). "Estrelas de" (stars from) and "dias" (days) show the count on each option; "estrelas até" (stars to) and contributors do not.
R8. The filter lives in the window's `#`: `#discover?<parameters>`, or plain `#discover` with no filter. The change uses `history.replaceState` and does not create a history entry. Reloading or saving the link opens the screen with it.
R9. Opening the window already with `#discover…` starts on this screen. The filter survives only in a window that already has the session: entering through `/enter` drops the `#` of the destination (`session-and-window-key.md` R7).
R10. "Estado" (status) has `installed`, `not-installed` and `update`, from the scan and the last check. An item with an update also matches `installed`.
R11. "Não cabe" (does not fit): the PC verdict is "não roda" (Won't run), or the item needs more disk than is free. With no free disk read, disk is ignored. With no PC read, the verdict is "configure seu PC" (Set up your PC) and the item only drops out by disk. The verdict is the core's (`my-pc.md`, R14): a Mac without RAM entered gives `none`, as in the core, and does not drop out.
R12. The reference date for the time filters is the catalog's `updatedAt`.
R13. Card: name, marks (official, new, advanced use), type, stars, security seal (`site/security-and-seals.md` R3), summary, PC verdict and "Instalar" (Install) or "Instalado" (Installed). The card is named by its title for the screen reader, and the button carries the item: "Instalar: `<nome>`" (Install: `<name>`).
R14. "Novo" (New) is an item with fewer stars than the catalog's `starThreshold` (500 by default). Here new items always show; there is no "escondidos · mostrar" (hidden · show) as on the website. A link with `new=1` turns on the filter, which counts in "Filtros (n)" (Filters (n)) and shows in the bar as the checked "Mostrar projetos novos" (Show new projects) chip; clicking it turns the filter off and the chip is hidden.
R15. "Instalar" (Install) opens the plan. Clicking the card opens the item drawer. An item with the `risk` seal is advanced use (`operations/catalog-security.md` R14): the plan asks for the warnings to be accepted.
R16. The result count is announced (`aria-live`).
R17. Leaving the screen clears the `#`, but the filter stays stored. On return, the `#` is rewritten and the panel opens if there is a filter.
R18. With no result, the empty state takes the whole width of the grid. With a filter or a search on, it says "Nada com esses filtros." (Nothing matches these filters.) and has the "Limpar tudo" (Clear all) button, which keeps the order, as in R2. With nothing filtered (an empty catalog), it says "Nada no catálogo agora." (Nothing in the catalog right now.), with no button. Both "Limpar tudo" (Clear all) buttons hide themselves when clicked, so the focus goes to the search field.
R19. With no filter and no search active, "Da comunidade" (From the community) and "Em alta esta semana" (Trending this week) show above the list ([community.md](community.md) R5 to R9).
R20. An item curation blocked (`core/install-plan.md` R27): the card's button reads "Bloqueado pela curadoria" ("Blocked by curation") and is disabled; its name and tip carry curation's note. The same on the "Em alta esta semana" (Trending this week) cards; a community pack leaves it out of "Instalar o que falta" (Install what is missing) and names it in a line ("Bloqueado pela curadoria, fica fora da instalação: …").

## Files

- `apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx:97` — the screen
- `apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx:89` — filter in the `#`
- `apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx:32` — the card
- `apps/manager/src/interface/src/features/discover/Community.tsx` — the community and trending sections (R19)
- `apps/manager/src/interface/src/state/store.ts:126` — reading `#discover`
- `apps/manager/src/interface/src/hooks/useVerdict.ts` — PC verdict
- `apps/manager/src/interface/src/lib/verdict.ts:36` — the core's verdict with the window's text
- `packages/core/src/filters.ts` — the filter
- `packages/core/src/filter-texts.ts:85` — filter texts ("Limpar tudo", "Filtros")
- `apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx:34` — `DiscoverCard`, the blocked button; `apps/manager/src/interface/src/features/discover/Community.tsx:33` — `PackCard`, the blocked line, and `:125` — the trending button (R20)

## Tests

- `apps/manager/tests/interface/discover.test.tsx` — groups with counts, values that add up, status on the computer, "Limpar tudo" (Clear all); a checked value with 0 stays enabled and unchecks (R5); the `#discover` link opens with the filter.
- `apps/manager/tests/interface/app.test.tsx` — installing from Discover through to the Fila (Activity) screen.
- `apps/manager/tests/interface/installed-and-discover-screens.test.tsx` — the new-projects chip shows with the filter on and turns it off (R14).
- `apps/manager/tests/interface/ux-audit.test.tsx` — the "Filtros" (Filters) button points to the panel (R2); the card and button names (R13); the empty state with "Limpar tudo" (Clear all), which keeps the order and gives the focus to the search, and the empty catalog text with no button, in both languages (R18).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — the empty state takes the whole grid (R18).
- `apps/manager/tests/interface/community.test.tsx` — the community and trending sections above the list, hidden with a filter (R19).
- `apps/manager/tests/interface/verdict.test.ts` — the window's verdict equals the core's for every catalog item, and a Mac without RAM gives `none` (R11).
- `apps/manager/tests/interface/blocked-item.test.tsx` — R20: the card button reads "Bloqueado pela curadoria" and is disabled, in both languages; the trending buttons disabled and the community pack line with no install button

## Known failures

None.
