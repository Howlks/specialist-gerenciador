# Controller: cost measurement

> Status: partial · Area: core

## What it does

Estimates how many tokens each skill, agent, command, plugin, MCP connector and instructions file costs in every conversation. `specialist-agent contexto` shows the table per AI and recommends where to save. It is an estimate for comparison, not an exact measure.

## Rules

R1. The formula is `ceil(caracteres / 4)`. There is no tokenizer.
R2. Skill: the line `- nome: descrição`, with the description (plus `when_to_use`) cut at 1,536 characters. Without `description`, the first line of the body counts.
R3. A skill with `disable-model-invocation: true` costs 0.
R4. Claude Code: `skillOverrides` `off` and `user-invocable-only` count as disabled; `name-only` costs only the name.
R5. Codex: the skill line adds the path of `SKILL.md`. `[[skills.config]]` with `enabled = false` disables by name or by path.
R6. Agent and command: the listing line; with `disable-model-invocation: true` they cost 0. Instructions count the whole text of each file: in Claude Code, the `CLAUDE.md` of the AI's folder and, in the project, `CLAUDE.md`, `.claude/CLAUDE.md` and `CLAUDE.local.md`; in Cursor, the project's `AGENTS.md`.
R7. Cursor rule: `alwaysApply` costs body plus description; with a description and without `globs` it costs the line; the rest costs 0.
R8. Plugin: sum of the parts (skills, agents, commands) plus the plugin's MCP connectors. A part with `disable-model-invocation: true` is left out; in the parts, `when_to_use` and `skillOverrides` are not counted.
R9. Measured connector: the JSON of name, description and schema of each tool.
R10. Unmeasured connector: an estimate of 10 tools of 150 tokens (full) or of 8 tokens (names only), marked with `~`.
R11. Claude Code with tool search on counts only the names: `mcp__<servidor>__<ferramenta>` plus 1 token per tool. On means `ENABLE_TOOL_SEARCH` missing, empty, `true` or `1`, read from the environment and then from the `settings.json` of the AI's folder (the project's is not read). `auto` and any other value count full. `alwaysLoad: true` counts full.
R12. `contexto --medir` takes the user's connectors, enabled or disabled, and measures all of them at the same time: starts the process, does `initialize` and `tools/list` (up to 10 pages, 20 s for each) and kills the process. A remote connector shows in the list as an error.
R13. The measurements live in `~/.specialist-agent/mcp-medidas.json`, keyed by the fingerprint of command, arguments and address. Connectors that only differ in `env` share the same measurement. The configuration and the environment variables are never written.
R14. A remote connector (`url`) is not measured. Specialist Agent's own connector is not measured.
R15. The table hides items with cost 0 (except the library ones) and shows 12 lines per AI; `--todos` shows everything. States: `ligado`, `desligado`, `biblioteca`, `projeto`, `sempre`, `fixo`, `outra IA` (enabled, disabled, library, project, always, pinned, other AI).
R16. Recommendations: a manageable enabled connector with 300 tokens or more and outside the active profile; the Specialist Agent connector without `--compacto`; `ENABLE_TOOL_SEARCH` turned off. Ordered by savings; the screen shows at most 8.
R17. Codex: in each folder (`CODEX_HOME` and project), a non-empty `AGENTS.override.md` takes the place of `AGENTS.md`. Each file counts only its first 32,768 characters.
R18. Cursor: lists the skills of `~/.claude/skills` and `~/.codex/skills` as `outra IA` (other AI). `~/.agents/skills` is only manageable by Cursor when Codex is not installed.

## Files

- `packages/core/src/controlador/tokens.ts:6` — `estimarTokens` and costs
- `packages/core/src/node/controlador/adaptador.ts:91` — `skillsEm`; `:171` — `instrucoesEm`; `:205` — `itemMcp`
- `packages/core/src/node/controlador/claude.ts:58` — tool search; `:64` — plugin parts
- `packages/core/src/node/controlador/codex.ts:12` — `LIMITE_AGENTS`; `:29` — `AGENTS.override.md`
- `packages/core/src/node/controlador/cursor.ts:35` — Cursor inventory
- `packages/core/src/node/controlador/medir.ts:11` — `medirServidor`; `:64` — `medirTodos`
- `packages/core/src/node/controlador/controlador.ts:155` — `contexto`; `:173` — `recomendacoes`
- `packages/cli/src/commands/contexto.ts:48` — command

## Tests

- `packages/core/test/controlador-puro.test.ts` — "custo de contexto"
- `packages/core/test/controlador-biblioteca.test.ts` — "contexto e recomendações"
- `packages/core/test/controlador-adaptadores.test.ts` — R3, R4, R5, R7, R8, R10, R11 and the `AGENTS.override.md` of R17; the 32,768-character cut has no test
- `packages/cli/test/controlador.test.ts:118` — table, total and recommendations in the terminal

## Known failures

- `--medir` only measures the user's connectors. Plugin and project connectors stay estimated (`packages/core/src/node/controlador/controlador.ts:426`).
- `--medir` also starts connectors that the user disabled (`enabled = false` in Codex, `disabledMcpServers` in Claude Code) and tries the remote ones only to get an error (`codex.ts:69`, `packages/core/src/node/controlador/claude.ts:174`, `medir.ts:12`).
- The Codex cut counts characters, but the comment says 32 KiB: text with accents goes over the real limit in bytes (`codex.ts:11`, `adaptador.ts:178`). Suspected: the Codex limit applies to the sum of the files, and the code cuts each one separately.
- The `ENABLE_TOOL_SEARCH` recommendation reads only the environment; the calculation also reads `settings.json` (`packages/core/src/node/controlador/controlador.ts:194`, `packages/core/src/node/controlador/claude.ts:59`).
- The "sem --compacto" warning does not cover the connector that comes through the plugin (`packages/core/src/node/controlador/controlador.ts:188`).
- A plugin with a not-yet-measured connector does not get the `~` in the table (`packages/cli/src/commands/contexto.ts:38` only looks at `estimado`, which the plugin does not have in `packages/core/src/node/controlador/claude.ts:106`).
- Not counted: hooks, `.claude/rules`, `@` imports of `CLAUDE.md`, MCP server instructions and the system prompt.
- Suspected: `stdin.write` without error handling can cause `EPIPE` when the connector dies early (`medir.ts:18`).
