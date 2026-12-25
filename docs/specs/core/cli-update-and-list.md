# CLI: list, update, remove and bring back

> Status: ready · Area: core

## What it does

`list` shows what each AI has installed, with its version and whether it has an update. `update` shows what a newer version changes and applies it. `remove` takes an item out of any AI, Claude Code included, and `remove --undo` brings it back. With `rollback` (`cli-rollback.md`), the terminal does what the window does, by the same code.

## Rules

R1. The terminal starts the agent's own controller and calls inside its process (`manager-engine.ts`): the list, the checks, the steps, `registry.json` and the kept versions are the window's, with no second implementation. When the agent is running and a job of it runs or waits, a command that changes something stops with exit 1; at the end the terminal asks the agent to read everything again. `list` and `--dry-run` do not ask the agent.
R2. An item is named by its id (`cursor:skill:x`; Claude Code's with or without `claude:`), its name, its folder, its catalog id or, for a plugin, the part before the `@`. The words for a version and for the last check are in `installed.ts`.
R3. `list [--ai <ai>] [--check] [--json]` groups the entries by AI, then the programs and folders. Without `--check` it uses the last check, says when it was, and downloads nothing. `--json` prints `{ "version": 1, "checkedAt", "items" }`, each item with `id`, `name`, `kind`, `ai`, `alsoIn`, `catalog`, `version`, `commit`, `state` (`on`, `off`, `stored` or null), `status` (`current`, `update`, `discontinued`, `stale`, `unknown` or `unchecked`), `latest`, `ignored` and `checkedAt`: never a path, a command or an address, which may carry a secret.
R4. `update` without items and without `--all` checks and lists what has a newer version. With items or `--all` it shows the plan and asks `[y/N]`; `--yes` does not ask, `--dry-run` only shows, and without a terminal and without `--yes` it exits with 1 and changes nothing. `--ai` limits it to one AI. Items and `--all` together are a usage error.
R5. The plan has, for each item, the version in use and the new one, whether we reviewed the new one, the summary the window shows before updating (`../manager/rollback-skip-whats-new.md` R25 to R31, the same sentences) and the commands. `--explain` also prints the instruction text before and after, without control characters.
R6. An item blocked by our review or refused by the team policy does not update. An item with a released commit goes only to that commit, never to a newer one nobody reviewed. A version the person skipped comes back only when the item is named. An item asked for by name that cannot update makes the whole command exit with 1 and change nothing; with `--all` it is listed and the others go on.
R7. The version before is kept, and the result shows the `rollback` command of each item. An item that fails, or that needs a step by hand, is said; any failure exits with 1.
R8. The terminal and a running agent write the same files: `registry.json`, `previous-versions.json` and `status.json` are read again when their size or date changed, before a write and at each scan. A file that cannot be read leaves what is in memory.
R9. `remove <items> [--ai <ai>] [--yes] [--dry-run]` takes out skills and connectors of any AI, and plugins, mods and agents of Claude Code. The other AIs follow `../manager/manage-cursor-and-codex.md` R8 and R9. A name that is in Claude Code and in another AI is ambiguous and needs the id or `--ai`. A program, an app folder, a stored item, the manager's own router and connector and an item the policy requires are refused. Any refusal means nothing is removed. One replaced on the disk while the question was open stays, and the command says so and exits with 1.
R10. A copy stays: a skill, an agent and an agent item's folder go to `~/.specialist-agent/trash`, whole, with what the person wrote inside; the configuration of a Claude Code connector goes to `~/.specialist-agent/removed/claude/mcp/<name>-<yyyymmdd-hhmmss>.json` (mode 600 outside Windows) before it leaves. The window does the same, by the same code (`../manager/install-update-toggle-remove.md` R16). A removal that failed leaves no copy. Nothing else of the AI's files changes.
R11. An install step that adds a plugin marketplace that was not there records its name and source in `~/.specialist-agent/marketplaces.json`. When the last plugin of a recorded marketplace leaves, from the window or the terminal, the marketplace leaves with it (`claude plugin marketplace remove`). It stays when it has no record (the person added it, or it came before this rule), when its source is another one now, or when any plugin of it is installed or named in `settings.json`.
R12. `remove --undo [items]` brings back the last removal, made by the window or by the terminal, or the last one of each name. Both write the same record, `~/.specialist-agent/removals.json` (mode 600), which keeps the last 20, with where each thing was; what one command takes out is one removal, and each click in the window is one. Files go back to their folder, a connector's configuration to its file in the shape it had, one that was turned off among the ones turned off, beside any other of its name, an npm program is installed again in the version that left, the "I have it" mark comes back, and a plugin is downloaded and installed again, with its marketplace, and turned off if it was off. A rule of the person or of the catalog, one that came with a pack too (`rules-and-instructions.md` R17) goes back to its file, the project's included: byte for byte when the file is as the removal left it, and at the end of it otherwise; one removed from several AIs comes back in all of them. A plugin comes back in the version its marketplace has now, so the command says before the question the version that left and that one, read from Claude Code's copy of the marketplace or, when it left too, from a temporary copy of its repository; when it cannot tell, it says so. Of a connector it shows what the kept copy runs, naming each field whose secret is left out, and of a plugin the catalog items its connectors are. It asks as `remove` does. A removal whose copies all left with the app's trash gives the turn to the one before. A copy that is gone, a place that is taken, an item now blocked or refused by the policy: exit 1 and nothing changes. A kept copy that changed while the question was open does not come back either. A connector is judged also by what its kept copy runs (`team-policy.md` R21), and a plugin by what would come in now (`team-policy.md` R23). When it finds nothing, or not a name, it says that the window of an older version left no record, and where to look. `--ai` is refused.

## Files

- `packages/cli/src/manager-engine.ts` — `openEngine`, `printPolicyRefused` (R1)
- `packages/cli/src/installed.ts` — names and words (R2)
- `packages/cli/src/commands/list.ts`, `update.ts`, `remove.ts` — the commands
- `packages/cli/src/release-lines.ts` — the summary of a new version (R5)
- `packages/core/src/node/removals.ts` — the record; `apps/manager/src/agent/removed.ts` — what it says of an entry; `packages/cli/src/removals.ts` — the way back (R12)
- `packages/core/src/node/marketplaces.ts` — the marketplaces our installs added (R11)
- `apps/manager/src/agent/claude.ts` — `removeMcp`, `uninstallPlugin` (R10, R11); `store.ts`, `versions.ts`, `controller.ts` — `refresh` (R8)

## Tests

- `packages/cli/test/update-question.test.ts` — the folder and the policy change after the yes, before and in the queue (R1, R6)
- `packages/cli/test/installed-in-terminal.test.ts` — the real terminal, a fake home, a local Git repository, a fake `claude` and a fake `npm`: the list and its JSON (R3), update and rollback in Claude Code and Cursor to the reviewed commit (R4, R6, R7), blocked and forbidden items (R6), removal and `--undo` in each of the eight AIs with everything else compared (R9, R10, R12), the marketplace (R11), what the window's code removed brought back by the terminal, rules and both versions of a plugin, an npm program in the version that left, and the message about an older window (R12)
- `packages/cli/test/connector-shown.test.ts` — what a connector runs in the plan, in both languages and without a secret (R12)
- `packages/cli/test/release-lines.test.ts` — the sentences against the window's, in both languages (R5)
- `packages/core/test/marketplaces.test.ts` — which marketplace may leave (R11); `removals.test.ts` — the record: order, names, the last 20, copies that are gone, a broken file (R12)
- `apps/manager/tests/agent/terminal-beside.test.ts` — two processes over the same files (R8), the copy of a connector (R10), the marketplace (R11)
- `scripts/check-journeys.mjs`, journeys `terminal` and `real-updates` — the same with the real `claude` and `npm` (`../operations/real-journeys.md`)

## Known failures

- What the window of a version before the shared record removed is in the system's trash or in `~/.specialist-agent` (`trash`, `removed`), and is put back by hand.
- A plugin comes back in the version its marketplace has now, not in the one that left; the command says both first (R12).
- A marketplace an install added before R11 has no record and stays.
