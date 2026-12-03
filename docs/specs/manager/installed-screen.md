# Installed screen

> Status: ready · Area: manager

## What it does

It is the start screen. It lists everything the scan found, with version, status and usage. From here the user enables, disables, updates, opens the folder and reaches the details.

## Rules

R1. The top shows the total, how many have an update and how many are disabled.
R2. "Verificar" (Check for updates) asks for the full check and shows the progress. The button's `title` carries the time of the last check. If the check fails, the button goes back to normal and the `err.check` warning shows.
R3. Warnings at the top: no `claude` command (with the button to install `claude-code`, if the catalog has it); installed items with the `risco` seal, with all their names and the button that opens the first one.
R4. Before the first read, it shows the warnings and "procurando" (Checking) with the animation. With nothing installed, it shows the warnings, "Escolhidos no site" (Chosen on the website), the empty state with the button to Packs and the suggestions.
R5. "Escolhidos no site" (Chosen on the website) shows with an account signed in and My setup items that are missing here (see `google-account.md`). Each item has "Instalar" (Install) and "Dispensar" (Dismiss), and the row opens the drawer of the catalog item. "Instalar todos" (install all) only shows with more than 1 item.
R6. Search by translated name, name, id and description, case-insensitive.
R7. Status filter: all, with update, disabled, discontinued, stale. Each chip shows the count. Only those with at least 1 show.
R8. Type filter: all, plugin, mod, skill, MCP, app. Everything that is not plugin, mod, skill or MCP counts as app. Each chip shows the count. Only types with at least 1 show.
R9. This screen's filters live only in memory; they do not go to the URL.
R10. Order: worst status first (discontinued, update, stale, up to date, unknown); then, name.
R11. Columns: enable switch (only for those that accept it), name with source, type, version, status, uses and actions.
R12. The version shows `v<versão>`, `latest`, the first 7 characters of the commit or `—`.
R13. Uses follow the period chosen on the Usage screen and show the number or `0`. They show `—` when usage has not loaded yet, when the item is a mod or a plugin without an inventory, and when the source is not plugin, skill or MCP.
R14. Row actions: update (if there is an update and `can.update`), open the folder (if there is a folder) and details. The whole row opens the drawer.
R15. A busy item (job in the queue or recent click) shows the indicator and does not accept another enable/disable. The click leaves the busy state when a job event with that item arrives, or at once, if the call comes back without a job (403 `confirmar` or `null`).
R16. An item with the `risco` seal carries the mark on the row. A disabled item carries "desligado" (Off).
R17. A catalog item with several plugins shows `<nome> · <plugin>`.
R18. Tip in the footer with 3 or more items unused in 30 days.
R19. "Combina com o que você tem" (goes well with what you have): up to 2 almost complete packs (fewer missing items first), each one through its first missing item; then items from the same categories, not archived and that run on the PC, up to a total of 4. With fewer than 3 suggestions, it fills up to 4 with a fixed list of popular items, also only those not archived and that run on the PC, under the label "Escolhas da curadoria" (Curated picks): it is a hand-made list, not an install count (that one is `planned/install-ranking.md`).
R20. There is no bulk selection in the table.
R21. "Atualizar tudo (n)" (Update all (n)) shows with 1 or more items in the `atualizar` status that have `can.update`, and `n` counts only those; with none, the button does not show, like the row's "Atualizar" (Update). The click sends those to the queue, without a modal, and opens the Fila (Activity) screen when the job is created. A single item's "Atualizar" (Update) only shows "Na fila" (Queued) when the job is created. With no job (403 `confirmar` or no step), the screen stays where it was.
R22. If nothing is left after search and filters, the table shows the `f.none` row.
R23. If the call to the agent fails (agent down or error) in update, update all, enable/disable, remove, mark as done, confirm the install, cancel, answer or clear the queue, the window shows the `err.action` warning, without a loose rejection: the screen stays where it was, the remove modal stays open and the item does not stay busy.

## Files

- `apps/manager/src/interface/src/features/installed/InstalledScreen.tsx:14` — top, warnings and body
- `apps/manager/src/interface/src/features/installed/EntryTable.tsx:18` — search, filters and order
- `apps/manager/src/interface/src/features/installed/EntryRow.tsx:20` — the row
- `apps/manager/src/interface/src/features/installed/suggestion-rules.ts:13` — suggestions
- `apps/manager/src/interface/src/features/installed/ChosenOnSite.tsx:8` — chosen on the website
- `apps/manager/src/interface/src/state/derived.ts:10` — status, counts, name, version and usage
- `apps/manager/src/interface/src/state/actions.ts:157` — check; `:166` — update; `:171` — update all; `:178` — enable/disable
- `apps/manager/src/interface/src/state/events.ts:13` — job event that clears the item's busy state
- `apps/manager/src/agent/rpc.ts:143` — `update`; `:157` — `toggle` in the agent

## Tests

- `apps/manager/tests/interface/app.test.tsx` — list with status and "Atualizar tudo" (Update all); enable and disable with the item busy; checking state; the row opens the drawer.
- `apps/manager/tests/interface/window.test.tsx:97` — call without a job: no "Na fila" (Queued), the screen stays and the item does not stay busy (R15, R21).
- `apps/manager/tests/interface/installed-and-discover-screens.test.tsx` — an agent failure in the actions becomes a warning, with no busy item (R23); "Atualizar tudo" (Update all) without the items lacking `can.update` and hidden with none (R21); the label of the fixed list (R19); popular items that are archived or do not run on the PC stay out of the suggestions (R19).
- The rest of the suggestions, the table filters and "Escolhidos no site" (Chosen on the website) on this screen have no test.

## Known failures

- Suggestions only look at category and stars. They do not use real usage, task profile or context cost. `apps/manager/src/interface/src/features/installed/suggestion-rules.ts:23`
