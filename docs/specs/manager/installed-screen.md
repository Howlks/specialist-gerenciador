# Installed screen

> Status: ready · Area: manager

## What it does

It is the start screen. It lists everything the scan found, with version, status and usage, in two tabs: what can be switched on and off, and the programs and folders. From here the user enables, disables, updates, opens the folder and reaches the details. While the agent reads the computer or runs the first check, a loading panel says what is going on.

## Rules

R1. The top shows the total, how many have an update and how many are disabled.
R2. "Verificar" (Check for updates) asks for the full check and shows the progress. The button's `title` carries the time of the last check. If the check fails, the button goes back to normal and the `err.check` warning shows.
R3. Warnings at the top: no `claude` command (with the button to install `claude-code`, if the catalog has it); installed items with the `risco` seal, with all their names and the button that opens the first one.
R4. Before the first read (no `scannedAt`), the body shows the warnings and, under them, the loading panel: the cube, "Lendo o que está instalado neste computador" (Reading what is installed on this computer), the line with what is read (Claude Code plugins and skills, connectors, mods and programs) and a bar with no known end. With nothing installed, it shows the warnings, "Escolhidos no site" (Chosen on the website), the empty state with the button to Packs and the suggestions.
R5. "Escolhidos no site" (Chosen on the website) shows with an account signed in and My setup items that are missing here (see `google-account.md`). Each item has "Instalar" (Install) and "Dispensar" (Dismiss), and the row opens the drawer of the catalog item. "Instalar todos" (install all) only shows with more than 1 item.
R6. Search by translated name, name, id and description, case-insensitive.
R7. Status filter: all, with update, disabled, discontinued, stale. Each chip shows the count in the open tab (R27). Only those with at least 1 show.
R8. Type filter: all, plugin, mod, skill, MCP, app. Everything that is not plugin, mod, skill or MCP counts as app. Each chip shows the count in the open tab. Only types with at least 1 show.
R9. This screen's filters and the open tab live only in memory; they do not go to the URL.
R10. Order: worst status first (discontinued, update, stale, up to date, unknown); then, name.
R11. Columns: enable switch, name with source, type, version, status, uses and actions. The "Programas e pastas" (Programs and folders) tab has no switch and no uses column (R28).
R12. The version shows `v<versão>`, `latest`, the first 7 characters of the commit or `—`.
R13. Uses follow the period chosen on the Usage screen and show the number or `0`. They show `—` when usage has not loaded yet, when the item is a mod or a plugin without an inventory, when the source is not plugin, skill or MCP, and for a Cursor or Codex entry (`manager-across-ais.md` R10).
R14. Row actions: update (if there is an update and `can.update`), open the folder (if there is a folder) and details. The whole row opens the drawer.
R15. A busy item (job in the queue or recent click) shows the indicator and does not accept another enable/disable. The click leaves the busy state when a job event with that item arrives, or at once, if the call comes back without a job (403 `confirm` or `null`).
R16. An item with the `risco` seal carries the mark on the row. A disabled item carries "desativado" (disabled). A long name is cut with an ellipsis, in either language, but the marks and the busy indicator stay visible after it, and the full name goes in the name's `title`.
R17. A catalog item with several plugins shows `<nome> · <plugin>`.
R18. Tip in the footer with 3 or more items unused in 30 days.
R19. "Combina com o que você tem" (goes well with what you have): up to 2 almost complete packs (fewer missing items first), each one through its first missing item; then items from the same categories, not archived and that run on the PC, up to a total of 4. With fewer than 3 suggestions, it fills up to 4 with a fixed list of popular items, also only those not archived and that run on the PC, under the label "Escolhas da curadoria" (Curated picks): it is a hand-made list, not an install count (that one is `planned/install-ranking.md`).
R20. There is no bulk selection in the table.
R21. "Atualizar tudo (n)" (Update all (n)) shows with 1 or more items in the `atualizar` status that have `can.update`, and `n` counts only those; with none, the button does not show, like the row's "Atualizar" (Update). The click sends those to the queue, without a modal, and opens the Fila (Activity) screen when the job is created. A single item's "Atualizar" (Update) only shows "Na fila" (Queued) when the job is created. With no job (403 `confirm` or no step), the screen stays where it was.
R22. If nothing is left after search and filters, the table shows the `f.none` row (with a search that only finds items in the other tab, see R29).
R23. If the call to the agent fails (agent down or error) in update, update all, enable/disable, remove, mark as done, confirm the install, cancel, answer or clear the queue, the window shows the `err.action` warning, without a loose rejection: the screen stays where it was, the remove modal stays open and the item does not stay busy.
R24. First check (a check is running and no entry has a status yet): the body shows the warnings and the panel "Procurando atualizações" (Looking for updates), with the cube, a bar that fills with `progress.check` and "12 de 40" (12 of 40); before the first count, the bar has no known end and there is no count. "Ver a lista agora" (Show the list now) hides the panel until this check ends; that choice lives only in memory, and the next check with no status shows the panel again.
R25. A check with the list on screen (statuses already known, or the panel hidden by R24) shows a thin strip above the tabs with the same text, count and bar; the list stays usable. The panels and the strip are a `status` region; each bar is a `progressbar` with its value when the total is known.
R26. With reduced motion (`prefers-reduced-motion: reduce`) nothing moves, but the loading signs (spinners, the cube and the bar with no known end) switch to a slow opacity pulse, so the user still sees work going on. Only the elements marked `data-pulse` are exempt from the global rule that stops animations.
R27. Tabs: "Plugins, skills e conectores" (Plugins, skills and connectors) holds the entries with `can.toggle` and the Cursor and Codex skills and connectors, which have no switch (`manager-across-ais.md` R9); "Programas e pastas" (Programs and folders) holds the rest (programs, folders and items marked by hand). A third tab, "Hooks e permissões" (Hooks and permissions), holds the Claude Code hooks and permission rules (`hooks-and-permissions.md` R11). Each tab shows its count. The tab bar only shows when more than one tab has items; the open tab starts as the first one with items. The top counts (R1) and "Atualizar tudo" (Update all, R21) cover both tabs.
R28. "Programas e pastas" (Programs and folders) shows, under the tab bar, the note that these items are not switched on and off here and that, to take one out, the user opens it and uses "Remover" (Remove). Its table has no switch column and no uses column (there they are always `—`, R13).
R29. Search and the type, status and AI chips apply to the open tab. Changing tab keeps the search and sets type, status and AI back to all. With a search, if the open tab has no match and the other one has, the empty row says how many are in the other tab and has a button that opens it.
R30. The tabs follow the WAI-ARIA tabs pattern: `tablist`, `tab` with `aria-selected` and `aria-controls`, and `tabpanel`; the left and right arrows open the previous and next tab shown, Home and End the first and the last; only the open tab is in the Tab order.
R31. The top bar has "Relatório de segurança" (Security report), always: it opens the report view, without the window key; saving it asks for the key (`core/security-report.md` R9).
R32. AI filter, under the type chips: with entries of more than one AI in the open tab, chips "Todas as IAs" (All AIs), "Claude Code", "Cursor" and "Codex", each with its count, only the AIs with at least 1 entry; an entry without an AI (program, folder, marked item) only shows in "Todas as IAs" (`manager-across-ais.md` R9).
R33. Screen reader and keyboard: the status chips are a group named "Filtrar por situação" (Filter by status), the type chips a group named "Filtrar por tipo" (Filter by type) and the AI chips a group named "Filtrar por IA" (Filter by AI). The column headers of the switch and of the actions have a name only for the screen reader: "Ativado" (Enabled) and "Ações" (Actions). The suggestion cards are named by their title, and their "Instalar" (Install) and "Completar" (Complete) buttons carry the name: "Instalar: `<nome>`" (Install: `<name>`). A pack card opens its first missing item (R19), so it is named by that item and the pack: "`<item>`, do pack `<pack>`" (`<item>`, from the `<pack>` pack). A focused row shows its outline inside the table, so the table's rounded border does not cut it.
R34. Text contrast, for the whole window, in light and dark: the text colors reach 4.5:1 on the backgrounds they sit on. The window overrides the brand's `--faint` (`apps/manager/src/interface/src/styles/app-tokens.css`) with a darker tone in light and a lighter one in dark, and the text of the soft pills and tags ("Atualização" (Update), "Atualizado" (Up to date), "Parado há 1 ano" (Stale for a year)) and of the open tab's count use `--up-text`, `--ok-text` and `--slow-text`, which are darker than `--copper`, `--ok` and `--slow` in light and the same in dark. Copper text (links, the suggestion eyebrow, "Prévia e vídeos" (Preview and videos), the check strip label, the selected tab's count in the drawer tabs and the copper hovers) uses `--copper-text`, because `--copper` is under 4.5:1 on `--bg`, `--panel` and `--copper-soft` in light; icons keep `--copper` (3:1 is enough for them). No text is faded with `opacity`: only disabled or busy controls and the entrance and pulse animations use it. A disabled item's name turns `--muted` and its source line keeps `--faint`, and a chip's count keeps the chip's color.
R35. A blocked item (`core/install-plan.md` R27) is not suggested in R19, nor counted as missing in a pack suggestion. In "Escolhidos no site" (Chosen on the website) its button reads "Bloqueado pela curadoria" ("Blocked by curation") and is disabled, its name and tip carry curation's note, and "Instalar os N" (Install the N) leaves it out.

## Files

- `apps/manager/src/interface/src/features/installed/InstalledScreen.tsx:14` — top, warnings and body; `:153` and `:163` — `ReadPanel` and `CheckPanel` (R4, R24)
- `apps/manager/src/interface/src/features/installed/EntryTable.tsx:42` — tabs, search, filters and order (R27 to R30); `:28` — `CheckStrip` (R25)
- `apps/manager/src/interface/src/features/installed/EntryRow.tsx:22` — the row (without the switch and uses cells in the lean table)
- `apps/manager/src/interface/src/components/Blocks.tsx:107` — `ProgressBar`; `:123` — `LoadingPanel`; `:135` — `LoadingStrip`
- `apps/manager/src/interface/src/components/Table.tsx:9` — `Table` (the lean table of R28)
- `apps/manager/src/interface/src/styles/app-tokens.css:4` — the window's text tones (R34)
- `apps/manager/src/interface/src/components/Chip.tsx:6` — `Chips` with a group name (R33)
- `apps/manager/src/interface/src/styles/global.css:18` — reduced motion with the `data-pulse` exception (R26); the marked elements in `apps/manager/src/interface/src/components/Badges.tsx:81` — `Spinner` and `apps/manager/src/interface/src/components/Logo.tsx:47` — `ScanCube`
- `apps/manager/src/interface/src/features/installed/suggestion-rules.ts:14` — suggestions, with no blocked item (R35)
- `apps/manager/src/interface/src/features/installed/ChosenOnSite.tsx:9` — chosen on the website; `:17` — the blocked reason (R35)
- `apps/manager/src/interface/src/state/derived.ts:10` — status, counts, name, version and usage; `:191` — `tabOf`; `:194` — `isFirstCheck`
- `apps/manager/src/interface/src/state/store.ts:82` — `installed` (filters and open tab); `:112` — `checkPanelHidden`
- `apps/manager/src/interface/src/state/actions.ts:164` — check; `:173` — update; `:178` — update all; `:185` — enable/disable; `:389` — `hideCheckPanel`
- `apps/manager/src/interface/src/state/events.ts:13` — job event that clears the item's busy state
- `apps/manager/src/interface/src/api/demo/index.ts:58` — `phase` (the `first-run` demo scenario: the first read and the first check)
- `apps/manager/src/agent/rpc.ts:187` — `update`; `:201` — `toggle` in the agent

## Tests

- `apps/manager/tests/interface/app.test.tsx` — list with status and "Atualizar tudo" (Update all); enable and disable with the item busy; the first read panel; the row opens the drawer.
- `apps/manager/tests/interface/installed-loading-and-tabs.test.tsx` — the first read panel under the warnings, with the bar with no known end (R4); the first check panel with its count, "Ver a lista agora" (Show the list now), the strip and the panel back on the next check (R24, R25); a check with statuses known shows only the strip (R25); the reduced motion rule and the marked spinner (R26); tabs with their counts, columns and note (R27, R28); chips that follow the tab and the search kept on a tab change (R29); the search that points to the other tab (R29); arrows, Home and End (R30); one group with no tab bar (R27); the new texts in English.
- `apps/manager/tests/interface/window.test.tsx:126` — call without a job: no "Na fila" (Queued), the screen stays and the item does not stay busy (R15, R21).
- `apps/manager/tests/interface/installed-and-discover-screens.test.tsx` — an agent failure in the actions becomes a warning, with no busy item (R23); "Atualizar tudo" (Update all) without the items lacking `can.update` and hidden with none (R21); the label of the fixed list (R19); popular items that are archived or do not run on the PC stay out of the suggestions (R19).
- `apps/manager/tests/interface/ux-audit.test.tsx` — a long name keeps the marks visible and carries the full name in `title` (R16); the named chip groups, the hidden column names, the suggestion card names and button names, and a pack card named by its item and pack that opens that item (R33).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — every text color against its backgrounds, in light and dark, the pairs as they show on screen (chip count, disabled row, "desativado" mark, copper text), no text faded with `opacity` and no text in plain `--copper`, the dark tones equal from the system and from the setting, and the pills on the text tones (R34); the row outline inside the table and the name cut without the marks (R33, R16).
- `apps/manager/tests/interface/security-report.test.tsx` — the "Relatório de segurança" button opens the view (R31).
- `apps/manager/tests/interface/app.test.tsx` — the AI chips with their counts and the filter, in a group named "Filtrar por IA" (Filter by AI) in both languages; `—` in the uses of a Cursor entry (R13, R32, R33).
- `apps/manager/tests/interface/blocked-item.test.tsx` — R35: no suggestion names a blocked item; the blocked row's button disabled with the reason and "Instalar os 2" without it.
- The rest of the suggestions, the status and type filters themselves and the rest of "Escolhidos no site" (Chosen on the website) on this screen have no test.

## Known failures

- The UX audit of this screen (R16, R33, R34) was made by reading the code and computing the colors, not by looking at the window: the demo (`demo-and-preview.md`) was not run in pt and en, light and dark, narrow and wide. The name and marks line, the `--faint` and `--copper-text` tones and the empty states are covered by tests but were not seen on screen.
