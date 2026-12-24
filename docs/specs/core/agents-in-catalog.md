# Agents in the catalog

> Status: ready · Area: core, operations, manager and site

## What it does

The catalog has agents as an item type: agent files that the AI calls for a task, such as reviewing, testing or designing. They install, enable, disable, update and remove like the other types and go through the same security read. The first items are three small groups of the Agency Agents repository.

## Rules

R1. `kinds` has the key `agent` ("Agente" in Portuguese, "Agent" in English). Its install method is `agentfile`: an https `url`, a `dir` (the folder of the clone, as in `repo`) and `agents[]`, from 1 to 20 entries `{ file, name, tools?, model? }`. `file` is a path of the repository (`^[A-Za-z0-9._/-]+\.md$`, with no empty, `.` or `..` part), and no two have the same file name. `tools` and `model` repeat the file's header; without `tools` the agent gets every tool of the conversation.
R2. The plan clones the repository into the base folder, at the analyzed commit as a `repo` item does (`install-plan.md` R25), then copies each file to `~/.claude/agents/`, with its own name. Everything is checked before the first copy: a file with the same name that did not come from this item, or that the user edited, stops the step, which names it. A file of the user with the same text is left alone and stays the user's.
R3. The plan shows, before the question, the name of each agent with its tools and model, and says "todas as ferramentas, inclusive o terminal" ("every tool, the terminal included") when the header has no `tools`. When the header of the cloned file cannot be read, or asks for other tools or another model than the plan showed, nothing is copied.
R4. `~/.specialist-agent/agents.json` keeps, for each file, the item and the SHA-256 of what was written. Disabling moves the item's files to `~/.specialist-agent/disabled/agents/` and enabling moves them back; neither replaces a file. Removing deletes the files whose text is still the one written, enabled or disabled; one the user edited stays and the log names it. An `agents.json` that cannot be read stops the action. All with the usual confirmation.
R5. In the manager, the item is the entry of its clone folder (`folder:<dir>`), with the kind "Agente" and the switch while its agents exist. An update brings the code and copies the agents again, under R2 and R3, and a disabled item stays disabled. Removing takes the agents out first and then moves the clone to the trash.
R6. The daily security read covers the type like any other: the instruction rules read the files of the item's `agents` list, wherever they are in the repository, and the `.md` files of `agents/` folders. The seal is of the whole repository (`operations/catalog-security.md`). The record keeps the list read (`agentFiles`): another list means another reading, even at the same commit.
R7. Only Claude Code. In a plan for another AI the item is skipped, with the reason.
R8. A pack can mix agents and other types. The "Tipo" ("Type") filter of the site and of the manager has "Agente", and the search finds the item by name. A profile does not take an agent item (`AI_KINDS`).
R9. Nothing in a file is ever run: the install copies text, and only a regular file inside the clone, never one reached through a link that leaves it.
R10. The scripts of the site clone and copy too, and skip a file with the same name and another text, with a warning. They do not write `agents.json`.
R11. Curation follows `docs/CURATION.md`: the same star threshold and the same checks as the other types.

## Files

- `packages/core/src/types.ts` — `AgentFile`, `InstallSpec.agents` and the `agents` step (R1, R2)
- `packages/core/src/catalog.ts` — `agentFilesProblem`, used by the core and by `scripts/validate.mjs` (R1)
- `packages/core/src/plan.ts` — the `agentfile` case and `TXT.agents` (R2, R3, R7)
- `packages/core/src/node/agent-files.ts` — `readAgentHeader`, `installAgents`, `agentsEnabled`, `setAgents`, `removeAgents` (R2 to R4, R9)
- `packages/cli/src/install/execute.ts` — the step in the terminal
- `apps/manager/src/agent/ops.ts` — `agentStep` and the install, update, toggle and remove steps; `apps/manager/src/agent/scanner.ts` — the switch of the folder entry (R5)
- `apps/web/src/features/installer/mac.ts`, `apps/web/src/features/installer/windows.ts` — the scripts (R10)
- `data/catalog.json` — `kinds.agent` and the items `agency-code-agents`, `agency-design-agents` and `agency-product-agents`

## Tests

- `packages/core/test/agent-files.test.ts` — paths refused, the plan and its text, other AIs, the header forms, and in fake homes: install, disable, enable, update and remove; a third-party file, an edited one, the same text, other tools or model, a missing file and an unreadable `agents.json` (R1 to R4, R7, R8)
- `apps/manager/tests/agent/agent-items.test.ts` — the entry and the steps of the manager from install to removal (R5)
- `tests/test-security.mjs` — the listed agent files read as instructions, on a local repository, and another list read again (R6)
- `apps/web/test/installer.test.ts` — the lines of the two scripts (R10)

## Known failures

- An agent the user put in `~/.claude/agents/` by hand, or that came from the site's script, does not show in the manager's list; `specialist-agent context` lists it.
- If the clone folder is deleted by hand, the entry leaves the manager and the agents stay in `~/.claude/agents/`; installing again brings the entry back.
- Outside this spec: agents in Cursor and Codex; per-project agents (`.claude/agents`); editing an agent in the window.
