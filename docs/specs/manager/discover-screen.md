# Discover screen

> Status: ready · Area: manager

## What it does

Shows the whole catalog inside the manager, with the same filter as the website. The difference is that here the filter knows what is installed and what fits on this computer. The filter rule lives in `packages/core/src/filters.ts`.

## Rules

R1. Uses the same functions as the website: `filterEntries`, `itemEntries`, `facetValues`, `toParams` and `fromParams`.
R2. Bar: search, order (the core's `SORT_ORDERS`), "Roda no meu PC" (Runs on my PC) chip with a count and "Filtros (n)" (Filters (n)) button. The "Limpar tudo" (Clear all) button only shows with an active filter or search, and keeps the order.
R3. The panel opens on its own if a filter is already set on entry; otherwise, the list comes first.
R4. Groups, in this order: status, type, target, use, system, GPU, environment, security, media, size, network, access, category, license, language. A group with no value is hidden from the panel.
R5. Each value shows the count. A value with zero is disabled.
R6. In category, license and language, only values with results or already checked show.
R7. Ranges: stars from and to, minimum contributors, days since the last change, and "aceita apoio" (accepts sponsorship). "Estrelas de" (stars from) and "dias" (days) show the count on each option; "estrelas até" (stars to) and contributors do not.
R8. The filter lives in the window's `#`: `#descobrir?<parameters>`, or plain `#descobrir` with no filter. The change uses `history.replaceState` and does not create a history entry. Reloading or saving the link opens the screen with it.
R9. Opening the window already with `#descobrir…` starts on this screen.
R10. "Estado" (status) has `instalado`, `nao` and `atualizar`, from the scan and the last check. An item with an update also matches `instalado`.
R11. "Não cabe" (does not fit): the PC verdict is "não roda" (Won't run), or the item needs more disk than is free. With no free disk read, disk is ignored. With no PC read, the verdict is "configure seu PC" (Set up your PC) and the item only drops out by disk.
R12. The reference date for the time filters is the catalog's `atualizadoEm`.
R13. Card: name, marks (official, new, advanced use), type, stars, security seal, summary, PC verdict and "Instalar" (Install) or "Instalado" (Installed).
R14. "Novo" (New) is an item with fewer stars than the catalog's `limiteEstrelas` (500 by default). Here new items always show; there is no "escondidos · mostrar" (hidden · show) as on the website. A link with `novos=1` turns on the filter, which counts in "Filtros (n)" (Filters (n)) and shows in the bar as the checked "Mostrar projetos novos" (Show new projects) chip; clicking it turns the filter off and the chip is hidden.
R15. "Instalar" (Install) opens the plan. Clicking the card opens the item drawer.
R16. The result count is announced (`aria-live`).
R17. Leaving the screen clears the `#`, but the filter stays stored. On return, the `#` is rewritten and the panel opens if there is a filter.

## Files

- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:97` — the screen
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:89` — filter in the `#`
- `apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:32` — the card
- `apps/gerenciador/src/interface/src/state/store.ts:124` — reading `#descobrir`
- `apps/gerenciador/src/interface/src/hooks/useVerdict.ts` — PC verdict
- `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — verdict rule in the window
- `packages/core/src/filters.ts` — the filter
- `packages/core/src/filter-texts.ts:85` — filter texts ("Limpar tudo", "Filtros")

## Tests

- `apps/gerenciador/tests/interface/descobrir.test.tsx` — groups with counts, values that add up, status on the computer, "Limpar tudo" (Clear all); the `#descobrir` link opens with the filter.
- `apps/gerenciador/tests/interface/app.test.tsx` — installing from Discover through to the Fila (Activity) screen.
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — the new-projects chip shows with the filter on and turns it off (R14).

## Known failures

- The verdict rule is copied in the window and drifts from the core. Mac with no RAM entered: the core returns `none` ("Informe a memória do Mac" (Enter your Mac's memory), `packages/core/src/hardware.ts:282`); the window computes memory 0 and returns `no` or the CPU verdict (`apps/gerenciador/src/interface/src/lib/verdict.ts:22`). So "Roda no meu PC" (Runs on my PC) drops items that the core would not drop.
- The security seal only informs. An item with `risco` installs through the same button: the plan only asks for confirmation for advanced use (`apps/gerenciador/src/interface/src/features/plan/PlanModal.tsx:41`).
- `#descobrir` is lost when entering through `/entrar`: the server cuts the `#` from the destination (`apps/gerenciador/src/agente/servidor.ts:347`; see `session-and-window-key.md`).
- A checked value whose count drops to 0 is enabled and disabled at the same time: it cannot be unchecked, only through "Limpar tudo" (Clear all) (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:138`).
- There is no recommendation by task: search is by text and facets.
