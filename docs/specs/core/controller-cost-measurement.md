# Controller: cost measurement

> Status: partial · Area: core

## What it does

Estimates how many tokens each skill, agent, command, plugin, MCP connector and instructions file costs in every conversation. The count is done by the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `3.2.2`); `specialist-agent context` shows the table per AI and recommends where to save. It is an estimate for comparison, not an exact measure.

## Rules

R1. How each item is counted is the library's rule: [Controller, "Token cost"](https://github.com/Howlks/specialist-agent/blob/v3.2.2/docs/areas/controller.md#token-cost). That covers the `ceil(characters / 4)` formula, skills, agents, commands, Cursor rules, plugins, instructions, `skillOverrides`, `ENABLE_TOOL_SEARCH`, `alwaysLoad`, the estimate of a server not measured yet and the Codex `AGENTS.md` limit in UTF-8 bytes. The manager adds Claude Code's rules folders, the files above the project, `AGENTS.md` and the `@` imports, and Cursor's `.cursorrules` (`rules-and-instructions.md`).
R2. `context --measure` runs the library's measuring: it starts each local server the AIs load (the user's; the open project's: the project entry of `~/.claude.json`, the approved `.mcp.json` servers and the `.codex/config.toml` of a project Codex trusts; and the servers of Claude Code plugins that are on, with `${CLAUDE_PLUGIN_ROOT}` replaced), asks for `initialize` and `tools/list` and keeps the tools and the server's instructions in `~/.specialist-agent/mcp-measurements.json`, by the fingerprint of command, arguments and address, without the configuration or the environment variables. A server the person turned off, a remote one, Cursor's `.cursor/mcp.json` of the project and an untrusted project's are not started, and the same server in two places starts once. Each entry is `{ tools, at, instructions? }`; the file 3.2.0 wrote under its Portuguese name is not read (`planned/english-names.md` R26). The manager's own connector `specialist-agent` is never started (`controller-adapters.md` R3).
R3. The table, in the terminal's language (the Portuguese words here), has one block per AI: the folder, the active profile, then `tokens`, `tipo`, `item` and `estado`. States: `ligado`, `desligado`, `biblioteca` (with the cost it would have, in parentheses), `projeto`, `sempre`, `fixo` and `outra IA` (an item of a folder another AI also reads). An item not measured yet has `~` before its tokens.
R4. The table hides items that cost 0 (except the library ones) and shows 12 rows per AI, then says how many are left; `--all` shows everything. A connector with tools turned off shows how many are on, `n/m`, and weighs only those; `--tools <connector>` lists them (`per-tool-profile.md` R13, R15). Below each block: the total always loaded and what is in the library.
R5. Recommendations: the library's (a manageable enabled server with 300 tokens or more outside the active profile, with the `library store` command; `ENABLE_TOOL_SEARCH` turned off) plus the manager's own: the `specialist-agent` connector enabled and running without `--compact` (the Portuguese `--compacto` counts as none, `planned/english-names.md` R27). Ordered by savings; the screen shows at most 8.
R6. `--ai` takes one AI or `all` (`controller-library.md` R4). Without it, every present AI. With none present, the command says where it looked and exits with 0.

## Files

- `packages/cli/src/commands/context.ts:71` — `context`; `:36` — `showSummary`, the table (R3, R4); `:13` — `state`
- `packages/core/src/node/context-controller.ts:329` — `notCompact`; `:384` — `recommendations` (R5)
- In the library: [tokens.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/controller/tokens.ts), [adapter.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/adapter.ts), [measure.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/measure.ts) and `context` and `recommendations` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/controller.ts)

## Tests

- `packages/cli/test/controller.test.ts:264` — table, total and recommendations in the terminal (R3, R4, R5)
- `packages/cli/test/controller.test.ts:252` — the `--compact` recommendation, none with `--compact` and one with `--compacto` (R5)
- `packages/cli/test/manager-store.test.ts:60` — a server measured by 3.2.0 is estimated again (R2)
- The library's own tests: "context cost" in `test/core/controller-pure.test.ts`, the counts per AI in `test/core/controller-adapters.test.ts` and what `--measure` starts and skips, the instructions and the `mcp-measurements.json` format in `test/core/servers.test.ts` (R2).

## Known failures

- Not counted: hooks and the system prompt.
- In the library: Cursor keeps the servers the person turned off in its settings database, which it does not read, so `--measure` may start one of them. It is not confirmed whether Cursor and Codex load the server instructions that the count adds. A `${VAR}` in a configuration is not expanded while measuring.
