# Agents in the catalog

> Status: ready · Area: core, operations, manager and site

## What it does

The catalog has agents as an item type: agent files that the AI calls for a task, such as reviewing, testing or designing. They install, enable, disable, update and remove like the other types and go through the same security read. The first items are three small groups of the Agency Agents repository.

## Rules

R1. `kinds` has the key `agent` ("Agente" in Portuguese, "Agent" in English). Its install method is `agentfile`: an https `url`, a `dir` (the folder of the clone, as in `repo`) and `agents[]`, from 1 to 20 entries `{ file, name, tools?, model? }`. `file` is a path of the repository (`^[A-Za-z0-9._/-]+\.md$`, with no empty, `.` or `..` part), and no two have the same file name. `tools` and `model` repeat the file's header; without `tools` the agent gets every tool of the conversation.
R2. The plan clones the repository into the base folder, at the analyzed commit as a `repo` item does (`install-plan.md` R25), then copies each file to Claude Code's agents folder, with its own name: `$CLAUDE_CONFIG_DIR/agents` when the variable is set, otherwise `~/.claude/agents`. The library's `claudePaths` finds that folder and `agentFolders` is the only place that uses it, so the copy, the list, the switch and the removal always read the same one; the plan names it. Everything is checked before the first copy: a file with the same name that did not come from this item, or that the user edited, stops the step, which names it. A file of the user with the same text is left alone and stays the user's.
R3. The plan shows, before the question, the name of each agent with its tools and model, and says "todas as ferramentas, inclusive o terminal" ("every tool, the terminal included") when the header has no `tools`. Nothing is copied when the header of the cloned file has another name, other tools or another model than the plan showed, or a field the catalog does not record: Claude Code acts on `hooks`, `mcpServers`, `permissionMode` and others, so only `description`, `color`, `emoji`, `vibe`, `author` and `services` may come besides those three. The header is YAML and Claude Code reads all of it; `readAgentHeader` accepts only the forms it reads with certainty (a value, a list in brackets or one per line, continued lines, comments, quotes) and refuses the rest: a repeated or quoted field, an alias, a tag, a block text or an escape in a compared field, and a quote or bracket left open in any field, which would take the `tools` line below into its text.
R4. `~/.specialist-agent/agents.json` keeps, for each file, the item and the SHA-256 of what was written. Disabling moves the item's files to `~/.specialist-agent/disabled/agents/` and enabling moves them back; neither replaces a file. Removing deletes the files whose text is still the one written, enabled or disabled; one the user edited stays and the log names it. An `agents.json` that cannot be read stops the action. All with the usual confirmation.
R5. In the manager, the item is the entry of its clone folder (`folder:<dir>`), with the kind "Agente" and the switch while its agents exist. The entry is Claude Code's (`ai: 'claude'`) and carries the agents' names, what they weigh together (R13) and the install date of `registry.json`. An update brings the code and copies the agents again, under R2 and R3, and a disabled item stays disabled. Removing takes the agents out first and then moves the clone to the trash.
R6. The daily security read covers the type like any other: the instruction rules read the files of the item's `agents` list, wherever they are in the repository, and the `.md` files of `agents/` folders. The seal is of the whole repository (`operations/catalog-security.md`). The record keeps the list read (`agentFiles`): another list means another reading, even at the same commit.
R7. Only Claude Code. In a plan for another AI the item is skipped, with the reason.
R8. A pack can mix agents and other types. The "Tipo" ("Type") filter of the site and of the manager has "Agente", and the search finds the item by name. A shared profile (`core/shared-profiles.md`) does not list an agent item (`AI_KINDS`); a profile of this computer does take its agents (R14).
R9. Nothing in a file is ever run: the install copies text, and only a regular file inside the clone, never one reached through a link that leaves it.
R10. The scripts of the site clone and copy too, to the same folder (`$CLAUDE_CONFIG_DIR/agents` when the variable is set where the script runs, otherwise `~/.claude/agents`; a skill folder goes to `skills` beside it), and skip a file with the same name and another text, with a warning. Before each copy they check the header under R3 (`agent-check.ts`): a script does not read YAML, so it takes only one field per line, with `name`, `tools` and `model` written exactly as the catalog has them. Any other header, or a link, is not copied: the item counts as failed and the script gives `npx specialist-agent install <id>`, which checks it in full. Agents of the item that pass are still copied. They do not write `agents.json`.
R11. Curation follows `docs/CURATION.md`: the same star threshold and the same checks as the other types.
R12. An agent file of the user in Claude Code's agents folder (R2), or one whose item has no clone folder any more, is an entry of its own in the manager: key `agent:<path without .md>` (`:` for a subfolder), the name and description of its header, no catalog item. The switch takes the file to the context controller's library and back (`library store` and `return`), without the router. Removing moves only that file to the trash. It has no update. The agents of a project and of a plugin are not entries.
R13. An agent weighs what the library says it costs, the number of `specialist-agent context`: the line with its name and description. Both kinds of entry go into the context share, the uses (`agent:<name>` in the history, the name in the header), the unused list and the system tips, where the action is `disable`. Turning one off or on does not cost the open sessions their cache (`manager/cache-cost-warning.md` R6).
R14. "Perfis" shows each agent file as an item. The controller links the agents of a catalog item to it by name, so a profile takes them by the item's categories. When a profile stashes them, the item's entry stays, turned off. Its switch, an install and the removal bring them back from the library first; an update changes them and stashes them again.

## Files

- `packages/core/src/types.ts` — `AgentFile`, `InstallSpec.agents` and the `agents` step (R1, R2)
- `packages/core/src/catalog.ts` — `agentFilesProblem`, used by the core and by `scripts/validate.mjs` (R1)
- `packages/core/src/plan.ts` — the `agentfile` case and `TXT.agents` (R2, R3, R7)
- `packages/core/src/node/agent-files.ts` — `agentFolders`, `readAgentHeader`, `installAgents`, `agentsEnabled`, `setAgents`, `removeAgents` (R2 to R4, R9)
- `packages/cli/src/install/execute.ts` — the step in the terminal; `packages/cli/src/context.ts` — `claudeDir` (R2)
- `packages/core/src/node/context-controller.ts` — `withAgentNames` (R14)
- `apps/manager/src/agent/agent-entries.ts` — `itemAgents`, `looseAgentEntries`, `bringBack`, `putAway` (R5, R12 to R14)
- `apps/manager/src/interface/src/state/derived.ts` — `isInClaude`, `usageOf`, `idleEligible`, `weighsOnContext`, `cacheKind` (R13)
- `apps/manager/src/agent/ops.ts` — `agentStep` and the install, update, toggle and remove steps; `apps/manager/src/agent/scanner.ts` — the switch of the folder entry (R5)
- `apps/web/src/features/installer/agent-check.ts` — `macAgentCheck`, `winAgentCheck`; `mac.ts` and `windows.ts` beside it — the scripts (R10)
- `data/catalog.json` — `kinds.agent` and the items `agency-code-agents`, `agency-design-agents` and `agency-product-agents`

## Tests

- `packages/core/test/agent-files.test.ts` — paths refused, the plan and its text, other AIs, the header forms, and in fake homes: install, disable, enable, update and remove; a third-party file, an edited one, the same text, other tools or model, a missing file and an unreadable `agents.json`; the files with `CLAUDE_CONFIG_DIR` set and unset (R1 to R4, R7, R8)
- `packages/cli/test/install-agents.test.ts` — the copy from the terminal and the folder the plan names, with `CLAUDE_CONFIG_DIR` set and unset (R2, R3)
- `apps/manager/tests/agent/agent-items.test.ts` — the entry and the steps of the manager from install to removal (R5); the weight and the uses, the user's own file off, on and removed, and the agents a profile stashed (R12 to R14); copy, list, switch, stash and removal with `CLAUDE_CONFIG_DIR` set and unset (R2)
- `tests/test-security.mjs` — the listed agent files read as instructions, on a local repository, and another list read again (R6)
- `apps/web/test/installer.test.ts` — the lines of the two scripts; `apps/web/test/agent-check.test.ts` — the lines run in bash and PowerShell against good and bad headers (R10)

## Known failures

- An agent file of the user has no install date: the tips do not protect a new one (`manager/system-tips.md`, Known failures).
- Setting `CLAUDE_CONFIG_DIR` after an install leaves the copies in the previous folder: they are not moved, listed or removed.
- An agent turned off by the item's switch is in `~/.specialist-agent/disabled/agents`, outside the library: "Perfis" does not list it while it is off, as with a skill.
- Outside this spec: agents in Cursor and Codex; per-project agents (`.claude/agents`); editing an agent in the window.
