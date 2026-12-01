# Scan what is installed

> Status: ready · Area: manager

## What it does

The agent reads the computer and builds the list of installed things. Each thing is linked to a catalog item when there is no doubt. The list feeds every screen.

## Rules

R1. Sources, in this order: plugins, standalone skills, MCP connectors, folders in the base folder, apps and items marked as "já tenho" (I have it).
R2. Plugins: `claude plugin list --json` (45 s limit). If the output is not a list (no `claude`, command with an error or invalid JSON), it reads `~/.claude/plugins/installed_plugins.json` and `enabledPlugins` from `settings.json`. `claudeCli` is `true` whenever the command exists, even when it failed.
R3. Skills: folders with `SKILL.md` in `~/.claude/skills` (enabled) and in `~/.specialist-agent/disabled/skills` (disabled). A folder that is a plugin (`.claude-plugin/plugin.json`) stays out.
R4. Connectors: `mcpServers` from `~/.claude.json` (enabled) and `~/.specialist-agent/disabled/mcp.json` (disabled). User scope only. A disabled one with the same name as an enabled one is ignored.
R5. Folders: each subfolder of the base folder (`~/SpecialistAgent` by default), with the commit and the remote read from the git files and `venv` = a `.venv` exists inside it. Only a folder linked to a catalog item can be removed or updated. In skills and folders, the list ignores names that start with `.` and follows symbolic links to folders.
R6. Apps: command in the PATH (`detect.cmd`), path from the system's `detect.paths` (accepts `~`, `%VAR%` and `$VAR`), and packages from `npm ls -g --depth=0 --json` (30 s limit). `npm ls` only runs if the catalog has an item installed by `npm -g` and `npm` exists. Invalid npm output becomes no app.
R7. "Já tenho" (I have it): items from `~/.specialist-agent/registry.json` that no other source found. An item that does not exist in the current catalog does not show.
R8. Key of each thing: `plugin:<id>`, `skill:<pasta>`, `mcp:<nome>`, `folder:<pasta>`, `program:<itemId>`, `manual:<itemId>`.
R9. The link to the catalog only counts with a single answer. A plugin with another marketplace is accepted by name, if the name is unique. A skill links by the skill name and, without it, by the git repository. A folder links by the directory name (case-insensitive) and, without it, by the git repository. When in doubt, the thing stays without `itemId`.
R10. The same item does not become an app if it already showed up from another source.
R11. Permissions per thing (`can`): plugin enables, updates and removes (`builtin` does not update or remove; `skills-dir` does not update); skill enables, removes and updates if it has a remote; MCP enables and removes; a folder linked to a catalog item removes and updates if it has a remote or is `pip` (the others neither remove nor update); app updates if it is `one` or npm and always removes (see `install-update-toggle-remove.md`, R14); manual only removes. `can.open`: plugin with `installPath`, skill and folder always, app with `path`; MCP and manual never.
R12. A standalone skill carries a token estimate: description length divided by 4, plus 20.
R13. A plugin carries the inventory: skills, commands, agents and connectors inside it. The commit (`gitCommitSha`) comes from `installed_plugins.json`, matched by scope. The remote comes from `known_marketplaces.json`.
R14. A connector with `@latest` in the command or with a URL is "sempre atual" (always current). With `@latest`, `version` is `'latest'`. `transport` is the configuration's `type`, or `http` with a URL, or `stdio`.
R15. Scans on start, on request (`scan`), after each job, after `mark` and when a new catalog arrives. Each read sends the `state` event. Changing the base folder in settings also rescans, at once.
R16. `mark` writes or removes the item in `registry.json` (`via: mark`) and refuses an id outside the catalog. An install with result `ok` writes with `via: app`. Removing anything also removes the item from `registry.json` (`forget` step).
R17. A plugin from the `skills-dir` marketplace becomes `kind: 'skill'`. Two plugins linked to the same item get the name `Item · nome`.

## Files

- `apps/gerenciador/src/agente/scanner.ts:180` — the six sources and the final list
- `apps/gerenciador/src/agente/claude.ts:114` — plugins, skills and connectors in Claude Code
- `apps/gerenciador/src/agente/catalog.ts:119` — catalog link indexes
- `apps/gerenciador/src/agente/files.ts` — reading git and frontmatter without running a command
- `apps/gerenciador/src/agente/store.ts:61` — "já tenho" (I have it) registry
- `apps/gerenciador/src/agente/ops.ts:149` — `forget` step on remove
- `apps/gerenciador/src/agente/rpc.ts:219` and `:238` — `settings` and `mark`
- `apps/gerenciador/src/agente/controller.ts:102` — `rescan`

## Tests

- `apps/gerenciador/tests/agente/core.test.ts` — recognition by catalog; scanner with plugins, skills, connectors, folders and marked items.
- `apps/gerenciador/tests/agente/pasta-base-e-remocao.test.ts` — changing the base folder rescans (R15); a base folder entry outside the catalog, even a repository with a remote, cannot be removed or updated (R5, R11).

## Known failures

- It only sees Claude Code. Cursor, Codex and other AIs stay out (the core's context controller already reads them).
- Project connectors (`.mcp.json`) and plugin connectors do not show as entries of their own.
- `CLAUDE_CONFIG_DIR` is respected, but `CODEX_HOME` and the like do not apply here.
