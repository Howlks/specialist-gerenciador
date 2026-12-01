# Usage

> Status: partial · Area: manager

## What it does

Counts how many times each skill, command, agent and connector was used, by reading the history that Claude Code keeps on the computer. Shows the most used ones and what is enabled but unused, with the token cost of leaving it enabled. Nothing leaves the computer.

## Rules

R1. Source: `.jsonl` files in `<pasta do Claude>/projects`, up to 4 folder levels. The Claude folder is `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`.
R2. Incremental read: only the new bytes of each file, in 4 MB blocks. A file that shrank is read from scratch. Lines are split on bytes: a multi-byte character on the boundary of two blocks arrives whole, and the saved offset is the start of the last unfinished line.
R3. Events counted: `skill:<nome>` (`Skill` tool), `agent:<tipo>` (`Task` and `Agent` tools), `mcp:<servidor>` (`mcp__…` tools), `plugin:<plugin>_<servidor>` (plugin connector, `mcp__plugin_<plugin>_<servidor>__…`: everything after `plugin_`, with `_` in the names) and `cmd:<nome>` (`<command-name>` in a user message).
R4. The day of each event is the local day.
R5. The index lives in `~/.specialist-agent/usage.json`, by file and by day. Days older than 400 days are deleted. The record of a deleted transcript stays while it has usage days, so usage does not vanish when Claude Code deletes old histories; with no day left, it leaves the index and stops counting as a file.
R6. The read runs in a separate thread and sends the progress (`feito/total`) at most every 250 ms, plus the last one.
R7. The result carries three windows: 7, 30 and 90 days. Each one has a count per key, a total per day and the number of files in the index. The last usage day of each key looks at the whole index, not only the window.
R8. Reads on agent start, when opening the Usage screen with no data loaded and when the user clicks "Atualizar" (Update). A read request in the middle of another one waits for the same thread: two never run at the same time. A read with no answer (the thread threw, or the call failed or came back empty) keeps the data the screen already had and releases the button; with no data, the screen shows "Não deu para ler o histórico do Claude Code" (Could not read Claude Code's history) in place of "lendo" (reading). The agent signals the end of a read without a result in a last progress with `erro`, so a read the window did not ask for (the one at start) also releases the button, even after the thread has sent progress.
R9. Usage of a plugin: the sum of the skills, commands and agents of its inventory, plus keys with the prefix `<nome>:`, `plugin:<nome>_<servidor>` of each inventory connector (anything outside letter, digit, `_` and `-` becomes `_`) and `plugin:<nome>` (the old index key). With no connector in the inventory, every key that starts with `plugin:<nome>_` counts, so a plugin in use does not go into the unused list. A `mod` plugin or one without an inventory has no usage.
R10. Usage of a standalone skill: `skill:<pasta>` plus `cmd:<pasta>`. Connector: `mcp:<nome>`. Folder, app and marked item have no usage.
R11. "Sem uso" (unused) only lists what weighs on the context: plugin with skills, agents or connectors, standalone skill and connector, enabled and with an enable/disable switch.
R12. The screen shows: totals (skills and commands, connectors, agents, unused), chart by day, the 12 most used, the unused list and the 8 most used agents.
R13. The unused list shows the tokens of each item (from `claude plugin details` for a plugin, from the estimate for a standalone skill) and the sum. When the list opens, the tokens of plugins that do not have a number yet are fetched one at a time, without waiting for the drawer. An item without a number says "sem estimativa" (no estimate) and stays out of the sum, and the note says how many stayed out.
R14. "Desativar todos" (disable all) shows with 2 or more unused items and disables them one by one, without a modal, the unused ones of the period chosen on the screen. Like an item's enable/disable, it skips what has an active job or is pending and marks the others as pending before asking: a second click does not ask again. A request without a job (or that failed) releases the item.
R15. On the Installed screen, the uses column follows the period chosen here. In the drawer, the number is always 30 days.
R16. With 3 or more items unused in 30 days, Installed shows a tip that leads to this screen.
R17. The connectors of a plugin's inventory come from the `.mcp.json` in its folder, with or without the `mcpServers` key (without the key, the top-level ones with `command`, `url` or `type` count), plus the `mcpServers` of `plugin.json` and the one of the plugin's entry in the local marketplace (the plugin with `strict: false`). That `mcpServers` can be an object, a path to a file in the `.mcp.json` format or a list of both. The path is relative to the plugin folder (accepts `${CLAUDE_PLUGIN_ROOT}`); an absolute one or one that leaves it is not read.

## Files

- `apps/gerenciador/src/agente/usage.ts:31` — which events count
- `apps/gerenciador/src/agente/usage.ts:95` — reading a file in blocks; `:126` — incremental read
- `apps/gerenciador/src/agente/usage.ts:164` — totals per window
- `apps/gerenciador/src/agente/workers/usage-worker.ts:5` — thread and windows
- `apps/gerenciador/src/agente/controller.ts:207` — `refreshUsage`, one read at a time
- `apps/gerenciador/src/interface/src/state/events.ts:36` — progress with `erro` (R8)
- `apps/gerenciador/src/agente/env.ts:41` — Claude folder and `projectsDir`
- `apps/gerenciador/src/interface/src/state/derived.ts:55` — usage per thing (the only copy of the rule) and the "sem uso" (unused) rule
- `packages/core/src/node/controlador/conectores-de-plugin.ts:28` — a plugin's connectors (R17), the same read as the plugin cost in the core; `apps/gerenciador/src/agente/claude.ts:154` — plugin inventory, with the marketplace entry
- `apps/gerenciador/src/interface/src/features/usage/UsageScreen.tsx:43` — the screen
- `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:17` — unused list
- `apps/gerenciador/src/interface/src/state/actions.ts:190` — "Desativar todos" (disable all) (R14); `:279` — `loadTokens` (R13)

## Tests

- `apps/gerenciador/tests/agente/core.test.ts:144` — events read from the history (R3, R4).
- `apps/gerenciador/tests/agente/core.test.ts:156` — incremental index and 30- and 90-day windows (R1, R2, R7).
- `apps/gerenciador/tests/agente/meu-pc.test.ts` and `apps/gerenciador/tests/interface/meu-pc.test.tsx` — a thread that throws and a call with no answer show the error; a thread that crashes after sending progress does not keep the button stuck on "Lendo" (Reading) (R8).
- `apps/gerenciador/tests/agente/uso-e-transcripts.test.ts` — multi-byte character on a block boundary and offset of the unfinished line (R2); a deleted transcript leaves the index when it has no more days (R5); reads requested at the same time use a single thread (R8); usage per thing by the window's rule, the only one, and a plugin connector with `_` in the name (R3, R9, R10); plugin connectors in `.mcp.json` without `mcpServers`, by path in `plugin.json` and in the marketplace entry, and the fallback with no connector in the inventory (R9, R17).
- `packages/core/test/controlador-adaptadores.test.ts` — the same formats in the plugin cost, and a path that leaves the folder kept out of the count (R17).
- `apps/gerenciador/tests/interface/uso-e-transcripts.test.tsx` — plugin tokens without opening the drawer and the sum without the items lacking a number (R13); "Desativar todos" (disable all) in the screen's period, with no busy item and no repeated request (R14).
- The rest of the screen has no test.

## Known failures

- The index saved before this version keeps a plugin connector as `plugin:<nome cortado no primeiro _>` (name cut at the first `_`): that old usage of a plugin with `_` in its name counts for the plugin with the cut name, if there is one. `apps/gerenciador/src/interface/src/state/derived.ts:64`
- Two plugins whose `<plugin>_<servidor>` give the same text add up the same usage, because the tool name does not separate the plugin from the server: plugin `a` with server `b_c` and plugin `a_b` with server `c` both give `plugin:a_b_c`. `apps/gerenciador/src/interface/src/state/derived.ts:68`
- The R9 fallback applies to a plugin with no connector read: plugin `meu`, with no connector, adds up the usage of plugin `meu_x`'s connector. `apps/gerenciador/src/interface/src/state/derived.ts:63`
- It only reads Claude Code's history. Cursor, Codex and other AIs do not count.
- Tokens are an estimate: `claude plugin details` for a plugin and description/4 + 20 for a skill. A connector has no number.
- Hooks, rules and instructions (`CLAUDE.md`) do not go into the count of what weighs.
