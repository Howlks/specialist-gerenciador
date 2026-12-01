# Controller: adapters (Claude Code, Cursor, Codex)

> Status: partial · Area: core

## What it does

Each adapter lists what an AI loads, says how to disable each item and where the router lives. Today there are three: Claude Code, Cursor and Codex. ChatGPT, Gemini and other AIs have no adapter.

## Rules

R1. An AI is present when its folder exists: `~/.claude` or `~/.claude.json`; `~/.cursor`; `~/.codex` (or `CODEX_HOME`).
R2. Item id: `<ia>:<tipo>:<nome>`; project item: `<ia>:projeto:<tipo>:<nome>`. A repeated id in the inventory gets a suffix `#2`, `#3`.

**Claude Code** (`CLAUDE_CONFIG_DIR` changes the folder)
R3. Reads: `skills/`, `agents/`, `commands/`, `plugins/installed_plugins.json`, `settings.json` (`enabledPlugins`, `skillOverrides`, `env`), `~/.claude.json` (user and per-project `mcpServers`, `disabledMcpServers`), `CLAUDE.md`.
R4. Reads from the project: `.claude/skills|agents|commands`, `.claude/settings.json`, `.claude/settings.local.json`, `.mcp.json`, `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`.
R5. Writes: moves skills, agents and commands; edits `~/.claude.json` and `settings.json`.
R6. A user plugin can be managed through the `flag`. A project plugin cannot. A plugin with hooks is never stashed by a profile.
R7. Router: `~/.claude/skills/specialist-roteador/SKILL.md`. Connector: `mcpServers.specialist-agent`. On Windows (`os: 'win'`), the Specialist Agent connector has `command` `cmd` and `args` `["/c", "npx", ...]` in the three AIs: Claude Code, Cursor (R11) and Codex (R15). Outside Windows, `npx` (see `controller-router-and-suggestion.md`, R3).

**Cursor**
R8. Reads: `~/.cursor/skills`, `~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.cursor/mcp.json`. The Claude Code and Codex folders are fixed: it ignores `CLAUDE_CONFIG_DIR` and `CODEX_HOME`.
R9. `~/.claude/skills` and `~/.codex/skills` are read-only. `~/.agents/skills` is read-only when Codex exists.
R10. Reads from the project: skills in `.cursor`, `.agents`, `.claude`, `.codex`; `.cursor/rules/*.mdc`; `.cursor/mcp.json`; `AGENTS.md`.
R11. Writes: moves skills from `~/.cursor/skills` and, when Codex does not exist, from `~/.agents/skills`; edits `~/.cursor/mcp.json`. Router as a skill in `~/.cursor/skills` or, with `--projeto` and an open project, as `.cursor/rules/specialist-roteador.mdc`. The connector always goes to `~/.cursor/mcp.json`.
R12. Cursor's user rules live outside files: they are not read.

**Codex**
R13. Reads: `~/.agents/skills`, `~/.codex/skills`, `config.toml` (`[mcp_servers.<nome>]`, `[[skills.config]]`), `AGENTS.override.md` or `AGENTS.md`.
R14. Reads from the project: `.agents/skills`, `.codex/config.toml` (only the connectors), the `AGENTS.override.md` or `AGENTS.md` of the open folder.
R15. Writes: moves skills, edits the `enabled` line of the table and appends `[mcp_servers.specialist-agent]`.

**Cost and state**
R16. A skill, agent or command with `disable-model-invocation: true` costs 0.
R17. The router `specialist-roteador` and the connector `specialist-agent` (also as a plugin) are never manageable.
R18. Claude Code: `skillOverrides` (the project's wins over the user's): `off` and `user-invocable-only` disable the skill; `name-only` costs only the name.
R19. Claude Code: `ENABLE_TOOL_SEARCH` (from the environment or from the `env` of `settings.json`) missing, empty, `true` or `1`: an MCP connector costs only the tool names, unless `alwaysLoad: true`. Any other value: it costs the whole tools.
R20. Claude Code: `disabledMcpServers` of the open project disables the connector with that name, whether it is the user's or the project's.
R21. Claude Code: a user plugin stays enabled unless `false` in the user's or the project's `enabledPlugins`. A project plugin is only enabled with `true` in one of the two.
R22. Codex: `[[skills.config]]` with `enabled = false` in the user's `config.toml` disables the skill by `name` or by `path`, the project's ones too.
R23. Codex: each `AGENTS.md` counts at most 32 KiB.

## Files

- `packages/core/src/node/controlador/adaptador.ts:57` — interface `Adaptador` and common reads; `:55` — connector command per system; `:73` — `protegido`; `:205` — `itemMcp`
- `packages/core/src/controlador/descricao-mcp.ts:47` — connector description, without arguments or the full address (`controller-library.md`, R18)
- `packages/core/src/node/controlador/claude.ts:48` — `criarClaude`
- `packages/core/src/node/controlador/cursor.ts:30` — `criarCursor`
- `packages/core/src/node/controlador/codex.ts:33` — `criarCodex`
- `packages/core/src/node/controlador/controlador.ts:139` — `universo`, suffix of repeated ids
- `packages/core/src/node/controlador/biblioteca.ts:268` — `criar`, writes router and connector
- `packages/core/src/controlador/toml.ts` — TOML reading and editing
- `packages/core/src/controlador/tipos.ts:6` — `IAS`

## Tests

- `packages/core/test/controlador-adaptadores.test.ts` — reading of the three and router, over `packages/core/test/casa-falsa.ts`; `controlador-adaptadores.test.ts:219` — connector with `cmd /c npx` on Windows in the three AIs (R7)
- `packages/core/test/controlador-biblioteca.test.ts` — writing: stash and restore by file, json, flag and toml; profiles; router; `:525` — connector description without a secret
- `packages/core/test/controlador-puro.test.ts` — Codex TOML, YAML header

## Known failures

- Suspected: nobody checked on a real Windows whether the `cmd /c npx` connector starts in Cursor and Codex. The tests only check what is written (`cursor.ts:64`, `codex.ts:72`).
- Suspected: Cursor does not create a router when it sees Claude Code's; if the Claude library empties, the router disappears and Cursor is left without one (`cursor.ts:71`).
- Cursor: `--projeto` without an open project creates the user skill without warning (`cursor.ts:67`).
- Suspected: a user plugin missing from `enabledPlugins` is treated as enabled (`packages/core/src/node/controlador/claude.ts:96`).
- Suspected: connectors from the project's `.mcp.json` count as enabled without checking `enabledMcpjsonServers` or `enableAllProjectMcpServers` (`packages/core/src/node/controlador/claude.ts:159`).
- Codex with `mcp_servers` as an inline table or a dotted key: the connectors are not listed (`codex.ts:24`), the router does not find `specialist-agent` (`codex.ts:71`) and the writing appends `[mcp_servers.specialist-agent]` (`packages/core/src/node/controlador/biblioteca.ts:287`, `packages/core/src/node/controlador/biblioteca.ts:289`). This defines the same key twice and leaves `config.toml` invalid.
- Suspected: the `[[skills.config]]` of the project's `.codex/config.toml` is ignored (`codex.ts:38`).
- Suspected: Codex joins the `AGENTS.md` files from the repository root down to the open folder; the adapter reads only the one in the open folder (`codex.ts:57`).
- Not read: Cursor's commands and `.cursorrules`, Codex prompts.
