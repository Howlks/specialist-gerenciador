# Packs screen

> Status: ready · Area: manager

## What it does

Shows the catalog packs by theme, with each one's progress on this computer and the button to install what is missing.

## Rules

R1. The top shows the total number of packs.
R2. Filter by theme: "todos" (All) and one chip per theme in `catalog.temas` that has at least 1 pack, with the count. A pack with a theme outside `catalog.temas` gets no chip and only shows in "todos" (All). The chosen theme lives in the in-memory store: it stays the same when switching screens and goes back to "todos" (All) on reload.
R3. Card: theme, "Uso avançado" (Advanced use) mark, name, tagline (`pitch`), goal, items (with what is already installed marked), progress bar and "`<instalados>` de `<total>` instalados" (`<installed>` of `<total>` installed).
R4. Pack items that do not exist in the catalog are ignored in the count, the list, the plan and the videos.
R5. With missing items: "Instalar o pack" (Install the pack) (none installed) or "Instalar o que falta (n)" (Install what's missing (n)) (some installed). The button opens the plan with only the missing items.
R6. With everything installed, it shows "Pack completo" (Pack complete) in place of the button.
R7. A pack with some item with the `risco` seal shows the security warning.
R8. The "Uso avançado" (Advanced use) mark and the warning show when the pack has `avancado` or some item has its own `avancado`. The warning shows the pack's risk (if it is marked) and the names of the marked items. An item that only counts as advanced for being only in advanced packs (`isAdvancedItem`) does not go into this count.
R9. "Prévia e vídeos" (Preview and videos) stays closed. When open, it shows the pack's preview; with no preview, it shows "Ainda sem prévia" (No preview yet) and the summary: how many items, the names and the goal.
R10. Clicking a pack item opens its drawer.
R11. There is no "Pro" pack and no paid pack on this screen.
R12. Videos, up to 4: if the pack has `videos`, only its valid ones; otherwise, the first valid video of each item, without repeating an address. Those in the window's language come first (see `drawer-and-media.md`).
R13. A pack with all items outside the catalog shows "0 de 0 instalados" (0 of 0 installed), bar at 0% and "Pack completo" (Pack complete).

## Files

- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:24` — the card, the progress and the button
- `apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:66` — the screen and the theme chips
- `apps/gerenciador/src/interface/src/features/advanced/AdvancedNotice.tsx:38` — advanced-use warning on the pack
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — preview or summary
- `packages/core/src/midia.ts:59` — order and choice of the pack's videos
- `apps/gerenciador/src/interface/src/state/store.ts:152` — theme filter in memory
- `apps/gerenciador/src/interface/src/i18n/pt/base.ts:151` — button and progress texts

## Tests

- `apps/gerenciador/tests/interface/midia.test.tsx` — preview and item videos inside "Prévia e vídeos" (Preview and videos).
- `apps/gerenciador/tests/interface/app.test.tsx` — the screen opens with the title.
- The filter, the progress, the buttons and the advanced-use warning have no test of their own.

## Known failures

- Community packs (`data/comunidade.json`) do not show here; only the catalog ones.
- There is no link between a pack and a context controller profile: installing a pack does not turn on the theme's profile.
- The chosen theme does not go to the URL.
- suspected: a pack with no item in the catalog shows as "Pack completo" (Pack complete) with "0 de 0" (0 of 0) (`apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:28`, `:54`).
- suspected: a pack whose own `videos` are all invalid shows 0 videos and does not use the items' videos (`packages/core/src/midia.ts:67`).
- suspected: a pack with a theme missing from `catalog.temas` gets no chip and disappears when filtering (`apps/gerenciador/src/interface/src/features/packs/PacksScreen.tsx:75`).
