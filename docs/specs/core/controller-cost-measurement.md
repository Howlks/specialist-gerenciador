# Controller: cost measurement

> Status: partial · Area: core

## What it does

Estimates how many tokens each skill, agent, command, plugin, MCP connector and instructions file costs in every conversation. The count is done by the `specialist-context` library ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `2.0.0`); `specialist-agent context` shows the table per AI and recommends where to save. It is an estimate for comparison, not an exact measure.

## Rules

R1. How each item is counted is the library's rule: [Controller, "Token cost"](https://github.com/Howlks/specialist-agent/blob/v2.0.0/docs/areas/controller.md#token-cost). That covers the `ceil(characters / 4)` formula, skills, agents, commands, Cursor rules, plugins, instructions, `skillOverrides`, `ENABLE_TOOL_SEARCH`, `alwaysLoad`, the estimate of a server not measured yet and the Codex `AGENTS.md` limit in UTF-8 bytes.
R2. `context --measure` runs the library's measuring: it starts each user server, asks for `initialize` and `tools/list` and keeps the result in `~/.specialist-agent/mcp-medidas.json`, by the fingerprint of command, arguments and address, without the configuration or the environment variables. The file is the one 3.2.0 wrote. The manager's own connector `specialist-agent` is never started (`controller-adapters.md` R3).
R3. The table, in Portuguese, has one block per AI: the folder, the active profile, then `tokens`, `tipo`, `item` and `estado`. States: `ligado`, `desligado`, `biblioteca` (with the cost it would have, in parentheses), `projeto`, `sempre`, `fixo` and `outra IA` (an item of a folder another AI also reads). An item not measured yet has `~` before its tokens.
R4. The table hides items that cost 0 (except the library ones) and shows 12 rows per AI, then says how many are left; `--all` shows everything. Below each block: the total always loaded and what is in the library.
R5. Recommendations: the library's (a manageable enabled server with 300 tokens or more outside the active profile, with the `library store` command; `ENABLE_TOOL_SEARCH` turned off) plus the manager's own: the `specialist-agent` connector enabled and running without `--compact` (or the Portuguese `--compacto` of a connector written before the English names). Ordered by savings; the screen shows at most 8.
R6. `--ai` takes one AI or `all` (`controller-library.md` R4). Without it, every present AI. With none present, the command says where it looked and exits with 0.

## Files

- `packages/cli/src/commands/context.ts:55` — `context`; `:36` — `showSummary`, the table (R3, R4); `:18` — `state`
- `packages/core/src/node/context-controller.ts:151` — `notCompact`; `:162` — `recommendations` (R5)
- In the library: [tokens.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/tokens.ts), [adapter.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/adapter.ts), [measure.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/measure.ts) and `context` and `recommendations` in [controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L175)

## Tests

- `packages/cli/test/controller.test.ts:264` — table, total and recommendations in the terminal (R3, R4, R5)
- `packages/cli/test/controller.test.ts:252` — the `--compact` recommendation, and none with `--compacto` (R5)
- `packages/cli/test/manager-store.test.ts:112` — a server measured by 3.2.0 keeps its measurement (R2)
- The library's own tests: "context cost" in `test/core/controller-pure.test.ts` and the counts per AI in `test/core/controller-adapters.test.ts`.

## Known failures

- In the library: `--measure` only measures the user's servers. Plugin and project servers stay estimated.
- In the library: `--measure` also starts servers that the user turned off (`disabledMcpServers` in Claude Code, `enabled = false` in Codex), and tries the remote ones only to list an error ([controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L679)).
- Not counted: hooks, `.claude/rules`, `@` imports of `CLAUDE.md`, MCP server instructions and the system prompt.
