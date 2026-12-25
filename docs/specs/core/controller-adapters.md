# Controller: adapters

> Status: partial · Area: core

## What it does

The adapters come from the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `3.1.0`). Each one lists what an AI loads, says how to turn each item off and where the router goes. There are eight: Claude Code, Cursor and Codex have one each, and Antigravity, VS Code (Copilot), Gemini CLI, Windsurf and OpenCode share one, driven by a table with a row per AI. The manager uses them as they are and puts its own router and connector in each one.

## Rules

R1. What each adapter reads, writes and counts is the library's rule: [Controller, "AIs and what each adapter reads"](https://github.com/Howlks/specialist-agent/blob/v3.1.0/docs/areas/controller.md#ais-and-what-each-adapter-reads). That covers when an AI is present, item ids and their `#2` suffix, the files of each AI, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `skillOverrides`, `enabledPlugins`, the approval of `.mcp.json` servers, `[[skills.config]]` and the `AGENTS.md` limit.
R2. The manager builds the controller with `createContextController`: the library's `createClaudeAdapter`, `createCursorAdapter`, `createCodexAdapter` and `createTableAdapter(<ai>)`, each with the manager's `router` (`controller-router-and-suggestion.md` R1 to R5). For a table AI the router goes in the first skill folder of its row and the connector in the shape that AI reads (`serverLever`, `serverValue`). Nothing else in the adapters changes.
R3. The manager's connector `specialist-agent` is left out of each adapter's `servers()`: `context --measure` never starts it.
R4. The router `specialist-router`, the connector `specialist-agent` (also as a plugin) and the library's own router and connector are never manageable: the library protects both pairs of names ([the shared home folder](https://github.com/Howlks/specialist-agent/blob/v3.1.0/docs/areas/controller.md#the-shared-home-folder-contract-with-the-manager)).
R5. Id segments are the library's English words: `skill`, `agent`, `command`, `plugin`, `mcp`, `rule`, `instructions` and the `project` segment (`<ai>:project:<kind>:<name>`). The terminal and the MCP replies show the same words (`KIND_SEGMENT` and `PROJECT_SEGMENT` of the library). An id with a Portuguese segment of 3.2.0 finds nothing (`planned/english-names.md` R26).
R6. The library writes its messages (item reasons, file errors) in the language of `SPECIALIST_LANG`. When it is not set, the terminal sets it to its own language (`cli-commands.md` R22), and a variable the person set stays. The agent always sets it: to the system's language when it starts, then to the language in its settings, and on each call to the language of the window that made it (`inWindowLanguage`), so the library's messages match the screen.
R7. On Windows (`os: 'win'`), the manager's connector has `command` `cmd` and `args` `["/c", "npx", ...]` in every AI (OpenCode keeps both in one `command` list); elsewhere, `npx` (`controller-router-and-suggestion.md` R3).
R8. The manager's Installed scan reads Claude Code with the same library: `claudePaths` for the folders and `createClaudeAdapter` with no open project for the plugins without the `claude` command, the skills and their cost, and the user's connectors (`manager/scan-installed.md` R1 to R4 and R12). It uses the library's adapter as it is, without the manager's router, and only reads.
R9. The AI vocabulary, in ids, `--ai` values, the install's `ai` and the specs: `claude` is Claude Code, `claude-web` the chat, and `cursor`, `codex`, `antigravity`, `vscode`, `gemini-cli`, `windsurf`, `opencode`. All but `claude-web` have an adapter (the library's `AIS`) and an install recipe (`INSTALL_AIS`, `packages/core/src/ais.ts`); a test keeps the two lists equal.
R10. Claude Code hooks and permission rules are read by the library's `readHooksAndPermissions` (pinned at `3.1.0`, [controller doc, "Hooks and permissions"](https://github.com/Howlks/specialist-agent/blob/v3.1.0/docs/areas/controller.md#hooks-and-permissions-claude-code-for-the-manager)), with no open project: the managed policy, the user's settings, the plugins, skills and subagents, and the project folders the manager passes. Switching one off or on is the library's `stashSetting` and `restoreSetting`. The manager shows them in Installed (`manager/hooks-and-permissions.md`); the adapters themselves still do not list hooks as items.

R11. Where each table AI keeps what the manager writes (user scope; checked in the official documentation on 2026-12-24). The library's `table-adapter.ts` has the rest of each row: the other folders it reads, the project ones, rules and instructions.

| Id | New skill goes to | Connector file and key | `skills add -a` | Source |
| --- | --- | --- | --- | --- |
| `antigravity` | `~/.gemini/config/skills` | `~/.gemini/config/mcp_config.json`, `mcpServers` | `antigravity` | [skills](https://antigravity.google/docs/skills), [MCP](https://antigravity.google/docs/mcp) |
| `vscode` | `~/.copilot/skills` | `~/.copilot/mcp-config.json`, `mcpServers` | `github-copilot` | [skills](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference), [MCP](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) |
| `gemini-cli` | `~/.gemini/skills` | `~/.gemini/settings.json`, `mcpServers` | `gemini-cli` | [skills](https://geminicli.com/docs/cli/skills/), [settings](https://geminicli.com/docs/reference/configuration/) |
| `windsurf` | `~/.config/devin/skills`; Windows `%APPDATA%\devin\skills` | `mcp_config.json` in the same `devin` folder, `mcpServers` | `universal` | [skills](https://docs.devin.ai/cli/extensibility/skills/overview.md), [MCP](https://docs.devin.ai/cli/extensibility/mcp/configuration.md) |
| `opencode` | `~/.config/opencode/skills` | `~/.config/opencode/opencode.json` (or `.jsonc`), `mcp` (R12) | `opencode` | [skills](https://opencode.ai/docs/skills/), [MCP](https://opencode.ai/docs/mcp-servers/) |

All five also read `~/.agents/skills`, and the catalog install (`skills add -g`) writes there for every one but Antigravity: the skill then works in each AI on the computer that reads the folder, and one of them manages it (Codex, then Cursor, then the first of the table). Windsurf is called Devin Desktop since June 2026; the id stays `windsurf` and its old folder `~/.codeium/windsurf` is still read by the library. `skills add -a windsurf` is not used: in 1.9.1 it writes to `~/.codeium/windsurf/skills`, which the official docs no longer list.

R12. In OpenCode the manager writes a new connector as `mcp.<name>`, not as the library's `mcp.servers.<name>`: OpenCode 1.18.0 and older refuse to start with a `mcp.servers` ("Configuration is invalid"), and every 1.x tried (1.0.224, 1.4.17, 1.17.20, 1.18.0, 1.18.35, 1.19.6) reads `mcp.<name>`. A file that already has `mcp.servers` keeps that place. Both places are read.

## Files

- `packages/core/src/node/context-controller.ts:288` — `createContextController`: the adapters with the manager's router and the connector out of `servers()` (R2, R3)
- `packages/core/src/node/context-controller.ts:160` — `ROUTERS`, the library's adapter and the manager's router per AI; `:83` — `managerServerCommand` (R7)
- `packages/core/src/node/context-controller.ts:191` — `useManagerLanguage` (R6), called by `run` in `packages/cli/src/run.ts`, and `setLibraryLanguage`, called by `startAgent` in `apps/manager/src/agent/start.ts` and by `inWindowLanguage` in `apps/manager/src/agent/lang.ts`
- `packages/cli/src/context-controller.ts:25` — `openController`, with the manager's catalog, the home folder and the open folder
- `apps/manager/src/agent/claude.ts:106` and `apps/manager/src/agent/env.ts:45` — the Installed scan over the library's Claude Code adapter and `claudePaths` (R8)
- `packages/core/src/node/hooks-and-permissions.ts:96` — `readHooksView`, `:146` — `switchOff` and `:149` — `switchOn`, over the library's hooks and permissions read, stash and restore (R10)
- The adapters themselves: [claude.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/claude.ts), [cursor.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/cursor.ts), [codex.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/codex.ts) and [adapter.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/adapter.ts) in the library

## Tests

- `packages/core/test/more-ais.test.ts` — each table AI: the manager's router and connector, registering, removing and the skill folders (R2, R9, R11), and where OpenCode's connector goes (R12)
- `packages/cli/test/more-ais.test.ts` — `install`, `remove`, `context` and `library` with `--ai` of each table AI, in the real terminal on a fake home (R9, R11)
- `packages/cli/test/controller.test.ts:168` — the manager's router and connector in each AI over the library, the connector out of `servers()` and never stored (R2, R3, R4); `:459` — `cmd /c npx` on Windows (R7)
- `packages/cli/test/manager-store.test.ts:60` — a store written by 3.2.0 is not read (R5)
- `packages/core/test/hooks-and-permissions.test.ts` — a project item id with the `project` segment (R5)
- `packages/cli/test/controller.test.ts:264` — the terminal output in Portuguese (R6); `packages/cli/test/english.test.ts`, in English
- `apps/manager/tests/agent/scan-on-library.test.ts` — the Installed scan equal to the adapter's items on a fake home (R8)
- The adapters' own tests are in the library: `test/core/controller-adapters.test.ts` and, for the Codex `[[skills.config]]` of the project, `test/core/servers.test.ts`.
- `packages/core/test/ai-recipe.test.ts` — `INSTALL_AIS` in the plan (R9)
- `packages/core/test/hooks-and-permissions.test.ts` — the hooks and rules of every source read on a fake home, and the stash and restore byte for byte (R10)

## Known failures

- The tests check the files on fake homes. That the apps load them was checked once, outside the suite, on 2026-12-25, on GitHub's Ubuntu and Windows, with each AI's own terminal program (`gemini`, `opencode`, `copilot`, `devin`, `agy`) listing one skill and two connectors; Antigravity's list of skills needs a login, so its skill is not proven. The windows of VS Code, Windsurf and Antigravity were not run, nor the OpenCode 2 beta.
- The id Antigravity, Windsurf and Copilot send in `clientInfo.name` is not documented: the library matches on the product name (`more-ais-and-manifest.md` R16).
- Suspected: nobody checked on a real Windows whether the `cmd /c npx` connector starts in Cursor and Codex. The tests only check what is written (`packages/core/src/node/context-controller.ts:62`).
- Cursor: `--project` without an open project creates the user skill without warning (`packages/core/src/node/context-controller.ts:87`).
- What the library does not read (Cursor commands, Codex prompts, Cursor and Codex hooks; the manager adds `.cursorrules`, `.claude/rules` and the `@` imports of `CLAUDE.md`, `rules-and-instructions.md`; Claude Code hooks are read apart from the adapters, R10) is in its [controller doc](https://github.com/Howlks/specialist-agent/blob/v3.1.0/docs/areas/controller.md#ais-and-what-each-adapter-reads).
