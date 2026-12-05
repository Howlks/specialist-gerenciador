# Usage

> Status: ready · Area: manager

## What it does

Counts how many times each skill, command, agent and connector was used, by reading the history that Claude Code keeps on the computer (Cursor, Codex and other AIs: `planned/manage-cursor-and-codex.md`). Shows the most used ones and what is enabled but unused, with the token cost of leaving it enabled. Nothing leaves the computer.

## Rules

R1. Source: `.jsonl` files in `<pasta do Claude>/projects`, up to 4 folder levels. The Claude folder is `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`.
R2. Incremental read: only the new bytes of each file, in 4 MB blocks. A file that shrank is read from scratch. Lines are split on bytes: a multi-byte character on the boundary of two blocks arrives whole, and the saved offset is the start of the last unfinished line.
R3. Events counted: `skill:<nome>` (`Skill` tool), `agent:<tipo>` (`Task` and `Agent` tools), `mcp:<servidor>` (`mcp__…` tools), `plugin:<plugin>_<servidor>` (plugin connector, `mcp__plugin_<plugin>_<servidor>__…`: everything after `plugin_`, with `_` in the names) and `cmd:<nome>` (`<command-name>` in a user message).
R4. The day of each event is the local day.
R5. The index lives in `~/.specialist-agent/usage.json`, by file and by day, with the folder where each file ran (R23). Days older than 400 days are deleted. The record of a deleted transcript stays while it has usage days, so usage does not vanish when Claude Code deletes old histories; with no day left, it leaves the index and stops counting as a file. An index older than version 2 (which cut a plugin connector key at the first `_`) is read again from the start: each transcript that still exists starts over, and a deleted one keeps its days without its plugin connector keys.
R6. The read runs in a separate thread and sends the progress (`feito/total`) at most every 250 ms, plus the last one.
R7. The result carries three windows: 7, 30 and 90 days. Each one has a count per key, a total per day and the number of files in the index. The last usage day of each key looks at the whole index, not only the window.
R8. Reads on agent start, when opening the Usage screen with no data loaded and when the user clicks "Atualizar" (Update). A read request in the middle of another one waits for the same thread: two never run at the same time. A read with no answer (the thread threw, or the call failed or came back empty) keeps the data the screen already had and releases the button; with no data, the screen shows "Não deu para ler o histórico do Claude Code" (Could not read Claude Code's history) in place of "lendo" (reading). The agent signals the end of a read without a result in a last progress with `error`, so a read the window did not ask for (the one at start) also releases the button, even after the thread has sent progress.
R9. Usage of a plugin: the sum of the skills, commands and agents of its inventory, plus keys with the prefix `<nome>:` and `plugin:<nome>_<servidor>` of each inventory connector (anything outside letter, digit, `_` and `-` becomes `_`). With no connector in the inventory, every key that starts with `plugin:<nome>_` counts, so a plugin in use does not go into the unused list, except a key of another installed plugin whose name starts with `<nome>_` (`plugin:meu_x_srv` counts for plugin `meu_x`, never for `meu`). A `mod` plugin or one without an inventory has no usage.
R10. Usage of a standalone skill: `skill:<pasta>` plus `cmd:<pasta>`. Connector: `mcp:<nome>`. Folder, app and marked item have no usage.
R11. "Sem uso" (unused) only lists what weighs on the context: plugin with skills, agents or connectors, standalone skill and connector, enabled and with an enable/disable switch. A standalone skill with 0 tokens (`disable-model-invocation`, or `off` or `user-invocable-only` in `skillOverrides`: `scan-installed.md` R12) weighs nothing and stays out.
R12. The screen shows: totals (skills and commands, connectors, agents, unused), chart by day, the 12 most used, the unused list and the 8 most used agents, each with where it comes from (R19 to R22).
R13. The unused list shows the tokens of each item and the sum. The numbers are estimates: `claude plugin details` for a plugin, the `specialist-context` library's listing cost for a standalone skill (`scan-installed.md` R12, the same number as `specialist-agent context`); a connector has no number. When the list opens, the tokens of plugins that do not have a number yet are fetched one at a time, without waiting for the drawer. An item without a number says "sem estimativa" (no estimate) and stays out of the sum, and the note says how many stayed out.
R14. "Desativar todos" (disable all) shows with 2 or more unused items and disables them one by one, without a modal, the unused ones of the period chosen on the screen. Like an item's enable/disable, it skips what has an active job or is pending and marks the others as pending before asking: a second click does not ask again. A request without a job (or that failed) releases the item.
R15. On the Installed screen, the uses column follows the period chosen here. In the drawer, the number is always 30 days.
R16. With 3 or more items unused in 30 days, Installed shows a tip that leads to this screen.
R17. The connectors of a plugin's inventory come from the `.mcp.json` in its folder, with or without the `mcpServers` key (without the key, the top-level ones with `command`, `url` or `type` count), plus the `mcpServers` of `plugin.json` and the one of the plugin's entry in the local marketplace (the plugin with `strict: false`). That `mcpServers` can be an object, a path to a file in the `.mcp.json` format or a list of both. The path is relative to the plugin folder (accepts `${CLAUDE_PLUGIN_ROOT}`); an absolute one or one that leaves it is not read.
R18. The tool name does not separate the plugin from the server: two installed plugins whose `<plugin>_<servidor>` give the same text (plugin `a` with server `b_c`, plugin `a_b` with server `c`) share that usage.
R19. Where each agent of "Agentes mais chamados" (Most called agents) comes from is decided in the agent process, by the `agentSources` call (no window key). The answer carries only the name, the kind, the installed plugin's key and, for a file, the file's path and the project folder: never the content of a file. A name with `:` is `<plugin>:<agente>`: the installed plugin whose name (the id before `@`) is the part before the first `:` is the source, even when its inventory does not list the agent (the inventory has file names; Claude Code uses the `name` inside the file). No such plugin: not installed. For a bare name, a file in `.claude/agents` of a folder where the usage log saw this agent called (R23), or of one of its parent folders below the home folder, is the project's; then a file in `<pasta do Claude>/agents` is the user's; then an installed plugin whose inventory lists the agent; then one of the agents that come with Claude Code (`general-purpose`, `Explore`, `Plan`, `statusline-setup`, `output-style-setup`, `claude-code-guide`); otherwise, not installed. An agent file is a `.md` in that folder or in a subfolder down to 3 levels, skipping folders whose name starts with `.` (the app's own `.sa-lixeira` among them). Its name is the `name` of its frontmatter, or the file name without `.md`.
R20. Plugin: the row shows the agent's name without the `<plugin>:` prefix, says "do plugin `<nome>`" (from plugin `<name>`), and offers "Ver plugin" (See plugin), which opens the plugin's drawer, and "GitHub", which opens its repository when the catalog knows it.
R21. File: the row says "arquivo seu" (your file) or "do projeto `<pasta>`" (from project `<folder>`), with "Mostrar arquivo" (Show file), which shows it in the file manager (`open` with `reveal`, window key), and "Remover" (Remove), which opens a confirmation with the file's path first. Confirmed, `removeAgent` (window key) resolves the name again and moves only the file it found itself to the trash, like a skill's folder: the system trash, or the app's own folder when the system trash does not take it, and the warning says where (`files-on-disk.md` R15). The window never sends a path. Then the window asks for the sources again.
R22. Claude Code's own agent: the "do Claude Code" (built into Claude Code) tag, no action. Not installed: "não está mais instalado" (no longer installed), no action. Until the answer arrives, the row says "agente" (agent). The window asks again when the names shown, the scan or the usage read change.
R23. The index keeps, per transcript, the folder where it ran: the `cwd` of the first event line that has one. A transcript already read before this field gets it once from its first 256 KB. These folders only serve R19.

## Files

- `apps/manager/src/agent/usage.ts:32` — which events count
- `apps/manager/src/agent/usage.ts:118` — reading a file in blocks; `:174` — incremental read; `:154` — `upgrade`, the index older than version 2 (R5)
- `apps/manager/src/agent/usage.ts:214` — totals per window
- `apps/manager/src/agent/workers/usage-worker.ts:5` — thread and windows
- `apps/manager/src/agent/controller.ts:220` — `refreshUsage`, one read at a time
- `apps/manager/src/interface/src/state/events.ts:36` — progress with `error` (R8)
- `apps/manager/src/agent/env.ts:45` — Claude folder (the library's `claudePaths`) and `projectsDir`
- `apps/manager/src/interface/src/state/derived.ts:57` — usage per thing (the only copy of the rule) and the "sem uso" (unused) rule
- `apps/manager/src/agent/claude.ts:250` — `pluginServers` of the `specialist-context` library, a plugin's connectors (R17), the same read as the plugin cost in the controller; `:172` — plugin inventory, with the marketplace entry
- `apps/manager/src/interface/src/features/usage/UsageScreen.tsx:44` — the screen
- `apps/manager/src/interface/src/features/usage/IdleList.tsx:17` — unused list
- `apps/manager/src/interface/src/state/actions.ts:197` — "Desativar todos" (disable all) (R14); `:341` — `loadTokens` (R13)
- `apps/manager/src/agent/agent-sources.ts:68` — `resolveAgents`, the order of R19; `:22` — `agentFiles`; `:44` — `projectFolders`; `:10` — `BUILTIN_AGENTS`
- `apps/manager/src/agent/usage.ts:73` — `headCwd` and `:234` — `agentFolders`, the folder of each transcript (R23)
- `apps/manager/src/agent/controller.ts:317` — `agentSources`, with the folders of the last usage read
- `apps/manager/src/agent/rpc.ts:305` — the `agentSources` and `removeAgent` calls (R19, R21)
- `apps/manager/src/interface/src/features/usage/AgentList.tsx:19` — the agent rows (R20 to R22)
- `apps/manager/src/interface/src/features/modals/ConfirmModals.tsx:32` — `RemoveAgentModal`, the confirmation with the path (R21)
- `apps/manager/src/interface/src/state/actions.ts:111` — `loadAgentSources`; `:360` — `removeAgent`

## Tests

- `apps/manager/tests/agent/core.test.ts:185` — events read from the history (R3, R4).
- `apps/manager/tests/agent/core.test.ts:197` — incremental index and 30- and 90-day windows (R1, R2, R7).
- `apps/manager/tests/agent/my-pc.test.ts` and `apps/manager/tests/interface/my-pc.test.tsx` — a thread that throws and a call with no answer show the error; a thread that crashes after sending progress does not keep the button stuck on "Lendo" (Reading) (R8).
- `apps/manager/tests/agent/usage-and-transcripts.test.ts` — multi-byte character on a block boundary and offset of the unfinished line (R2); a deleted transcript leaves the index when it has no more days, and an index older than version 2 is read again without the old plugin connector keys (R5); reads requested at the same time use a single thread (R8); usage per thing by the window's rule, the only one, and a plugin connector with `_` in the name (R3, R9, R10); plugin connectors in `.mcp.json` without `mcpServers`, by path in `plugin.json` and in the marketplace entry, and the fallback with no connector in the inventory, which leaves out the keys of an installed plugin with a longer name, also in the unused list (R9, R17).
- The library's `test/core/controller-adapters.test.ts` — the same formats in the plugin cost, and a path that leaves the folder kept out of the count (R17).
- `apps/manager/tests/interface/usage-and-transcripts.test.tsx` — plugin tokens without opening the drawer and the sum without the items lacking a number (R13); "Desativar todos" (disable all) in the screen's period, with no busy item and no repeated request (R14).
- `apps/manager/tests/agent/agent-sources.test.ts` — each kind in the order of R19 (plugin by prefix and by inventory, project found from a subfolder and winning over the user's file, user's file by frontmatter name, by file name and in a subfolder, Claude Code's own, not installed, the `.sa-lixeira` skipped); the answer has no file content; the folders of each transcript and the old record read from the start of the file (R23); the folders stay in the agent; `removeAgent` only with the window key, only on the file the agent found, never on a path sent by the window, and the warning when the app kept the file (R21).
- `apps/manager/tests/agent/scan-on-library.test.ts` — a 0-token skill out of the unused list, a skill with a cost in it (R11, R13).
- `apps/manager/tests/interface/usage-agents.test.tsx` — the row of each kind with its actions (drawer, GitHub, show file), the confirmation with the path before removing and only the name sent, the warnings, "agente" before the answer, and the texts in Portuguese and English (R20 to R22).
- `apps/manager/tests/agent/confirmation.test.ts` — `removeAgent` without the key answers 403.
- The rest of the screen has no test.

## Known failures

- When the system trash does not take an agent file and the project is on another disk than `~/.specialist-agent`, the file goes to `.sa-lixeira` next to it, inside the project's `.claude/agents`. R19 skips that folder, but Settings does not count it in the app's trash (it counts the base folder's).
- Only a standalone skill's number is the `specialist-context` library's; a plugin's is `claude plugin details` and a connector has none (R13), while the library's adapter has a cost for both. Manager task in `scan-installed.md` "Known failures".
- A project agent is found only in a folder where the usage log saw it called. Two projects with an agent of the same name: the row shows the first one found.
