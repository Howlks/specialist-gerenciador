# Scan what is installed

> Status: ready · Area: manager

## What it does

The agent reads the computer and builds the list of installed things. Each thing is linked to a catalog item when there is no doubt. The list feeds every screen.

## Rules

R1. Sources, in this order: plugins, standalone skills, MCP connectors, folders in the base folder, apps and items marked as "já tenho" (I have it). Only Claude Code is read, through the `specialist-context` library (`operations/supply-chain.md` R9a): its `claudePaths` gives the folders and files, with `CLAUDE_CONFIG_DIR` respected, and its `createClaudeAdapter` (no open project) reads what is installed, the same read as the context controller (`core/controller-adapters.md` R8). Cursor, Codex and `CODEX_HOME` come with `planned/manager-across-ais.md`.
R2. Plugins: `claude plugin list --json` (45 s limit). If the output is not a list (no `claude`, command with an error or invalid JSON), the list is the adapter's plugin items: user records of `installed_plugins.json` with an `installPath`, enabled unless `false` in `enabledPlugins` of `settings.json`; a project record is left out, because no project is open, and so is a record without an `installPath`, which Claude Code has no folder to load: neither shows in Installed until the `claude` command is back (then the list is the command's again). The version and the dates come from the same record of `installed_plugins.json`. `claudeCli` is `true` whenever the command exists, even when it failed.
R3. Skills: folders with `SKILL.md` in `~/.claude/skills` (enabled, the adapter's user skills) and in `~/.specialist-agent/disabled/skills` (disabled, the library's `skillsIn`). A folder that is a plugin (`.claude-plugin/plugin.json`) stays out. The name, the description and the cost are the library's: the name is the front matter's `name` or the folder, the description is the front matter's `description` (or the first line of the body) followed by `when_to_use`.
R4. Connectors: `mcpServers` from `~/.claude.json` (enabled, the adapter's `servers()`) and `~/.specialist-agent/disabled/mcp.json` (disabled). User scope only: project connectors (`.mcp.json`) are not read, and a plugin's connectors show only in its inventory (R13). A disabled one with the same name as an enabled one is ignored.
R5. Folders: each subfolder of the base folder (`~/SpecialistAgent` by default), with the commit and the remote read from the git files and `venv` = a `.venv` exists inside it. Only a folder linked to a catalog item can be removed or updated. In skills and folders, the list ignores names that start with `.` and follows symbolic links to folders.
R6. Apps: command in the PATH (`detect.cmd`), path from the system's `detect.paths` (accepts `~`, `%VAR%` and `$VAR`), and packages from `npm ls -g --depth=0 --json` (30 s limit). `npm ls` only runs if the catalog has an item installed by `npm -g` and `npm` exists. Invalid npm output becomes no app.
R7. "Já tenho" (I have it): items from `~/.specialist-agent/registry.json` that no other source found. An item that does not exist in the current catalog does not show.
R8. Key of each thing: `plugin:<id>`, `skill:<pasta>`, `mcp:<nome>`, `folder:<pasta>`, `program:<itemId>`, `manual:<itemId>`.
R9. The link to the catalog only counts with a single answer. A plugin with another marketplace is accepted by name, if the name is unique. A skill links by the skill name and, without it, by the git repository. A folder links by the directory name (case-insensitive) and, without it, by the git repository. When in doubt, the thing stays without `itemId`. These links come from the manager's own index (`buildMatchIndex`), not from the library's `createCatalogLinker` (see "Known failures").
R10. The same item does not become an app if it already showed up from another source.
R11. Permissions per thing (`can`): plugin enables, updates and removes (`builtin` does not update or remove; `skills-dir` does not update); skill enables, removes and updates if it has a remote; MCP enables and removes; a folder linked to a catalog item removes and updates if it has a remote or is `pip` (the others neither remove nor update); app updates if it is `one` or npm and always removes (see `install-update-toggle-remove.md`, R14); manual only removes. `can.open`: plugin with `installPath`, skill and folder always, app with `path`; MCP and manual never.
R12. A standalone skill carries a token estimate, the library's count and the same number `specialist-agent context` shows: the skill's cost in the adapter's inventory, which is `listingCost` of the line `- name: description` (description cut at 1,536 characters, about 4 characters per token); a skill with `name-only` in `skillOverrides` counts only its name, and one with `disable-model-invocation` counts 0. A skill with `off` or `user-invocable-only` in `skillOverrides` stays enabled for the manager (its folder is in `~/.claude/skills`) but counts 0, because Claude Code leaves it out of its listing (the item's `tokens`). A disabled skill counts `listingCost` of its name and description, or 0 with `disable-model-invocation`. One scan reads the adapter's inventory once, shared by plugins and skills; the next scan reads again.
R13. A plugin carries the inventory: skills, commands, agents and connectors inside it. The commit (`gitCommitSha`) comes from `installed_plugins.json`, matched by scope. The remote comes from `known_marketplaces.json`.
R14. A connector with `@latest` in the command or with a URL is "sempre atual" (always current). With `@latest`, `version` is `'latest'`. `transport` is the configuration's `type`, or `http` with a URL, or `stdio`.
R15. Scans on start, on request (`scan`), after each job, after `mark` and when a new catalog arrives. Each read sends the `state` event. Changing the base folder in settings also rescans, at once.
R16. `mark` writes or removes the item in `registry.json` (`via: mark`) and refuses an id outside the catalog. An install with result `ok` writes with `via: app`. Removing anything also removes the item from `registry.json` (`forget` step).
R17. A plugin from the `skills-dir` marketplace becomes `kind: 'skill'`. Two plugins linked to the same item get the name `Item · nome`.

## Files

- `apps/manager/src/agent/scanner.ts:181` — the six sources and the final list; `:96` — the skill's `tokens` (R12)
- `apps/manager/src/agent/env.ts:45` — Claude Code's folders from the library's `claudePaths` (R1)
- `apps/manager/src/agent/claude.ts:106` — the library's Claude Code adapter (R1); `:123` — plugins without the `claude` command (R2); `:131` — plugins; `:202` — skills (R3, R12); `:220` — enabled connectors (R4)
- `apps/manager/src/agent/catalog.ts:143` — catalog link indexes (R9)
- `apps/manager/src/agent/files.ts` — reading git and frontmatter without running a command
- `apps/manager/src/agent/store.ts:63` — "já tenho" (I have it) registry
- `apps/manager/src/agent/ops.ts:154` — `forget` step on remove
- `apps/manager/src/agent/rpc.ts:248` and `:271` — `settings` and `mark`
- `apps/manager/src/agent/controller.ts:113` — `rescan`

## Tests

- `apps/manager/tests/agent/core.test.ts` — recognition by catalog; scanner with plugins, skills, connectors, folders and marked items.
- `apps/manager/tests/agent/base-folder-and-removal.test.ts` — changing the base folder rescans (R15); a base folder entry outside the catalog, even a repository with a remote, cannot be removed or updated (R5, R11).
- `apps/manager/tests/agent/scan-on-library.test.ts` — parity with the library on a fake home: the folders with and without `CLAUDE_CONFIG_DIR` (R1); plugins without `claude` equal to the adapter's plugin items, a project record and a record without `installPath` left out, version, date and commit from the record (R2); skills with the adapter's path, description and tokens, `when_to_use`, `name-only`, `off` in `skillOverrides`, `disable-model-invocation`, a plugin folder left out, a disabled skill and a disabled manual one (R3, R12); a 0-token skill out of the unused list (`usage.md` R11); the inventory shared only inside one scan (R12); enabled connectors equal to `servers()` (R4); the scan writes nothing; the plugin and the connector link to the same item as the library's linker, and a skill installed with `--skill` links only through the manager's index (R9).

## Known failures

- The catalog link is still the manager's own index (`apps/manager/src/agent/catalog.ts:143`), a second one besides the library's `createCatalogLinker` ([specialist-context catalog-link.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/catalog-link.ts)), against the "only once" rule of `AGENTS.md`. The library's linker, at `2.0.0`, cannot replace it without changing R9: it has one name space for ids, skills, plugins and connectors (a skill folder named like a catalog id links to that item, whatever its kind), no exact `name@marketplace`, and it reads neither `--skill` of `skills add`, nor `plugin enable`, nor the `all` commands, nor the repository, folder, command and npm keys. Library task: a linker per kind with those keys; then the manager uses it. Covered by `apps/manager/tests/agent/scan-on-library.test.ts`.
- The library's plugin item has no version, dates or commit: without the `claude` command, they still come from the manager's read of `installed_plugins.json` (`apps/manager/src/agent/claude.ts:123`). Library task: carry them in the item.
- A plugin's inventory (skills, commands, agents and connectors by folder name, `apps/manager/src/agent/claude.ts:171`) is still the manager's read; the library's `parts` name them by front matter and leave out `disable-model-invocation`, which would change how usage is linked to the plugin (`usage.md` R9).
- Only the skill count is the library's. A plugin's tokens still come from `claude plugin details` (`drawer-and-media.md` R7, `usage.md` R13), and a connector has no number, while the adapter's plugin and connector items already carry a `cost` (`apps/manager/src/agent/claude.ts:123` reads the plugin items and drops it). Manager task: decide whether the library's plugin and connector cost replaces `claude plugin details` in the drawer and the unused list, and show it. With the `claude` command present, the inventory still reads every plugin's parts and throws them away.
