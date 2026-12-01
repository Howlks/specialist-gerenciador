# Profile that enables only some of a connector's tools

> Status: planned · Area: core

## What it does

Today a profile enables the whole MCP connector or stashes the whole of it. With this spec, the profile says which tools of a connector stay enabled (`playwright`: only `browser_navigate` and `browser_click`), and the rest of the connector leaves the AI's context. It works in Claude Code and in Codex; in Cursor the connector stays whole and the result warns. `contexto` shows the cost of each tool and the gain from the filter. In Claude Code with tool search on, each tool weighs only its name (`packages/core/src/controlador/tokens.ts:31`): the token gain is small there and large in Codex and with search off.

## Rules

**Profile**
R1. `perfis.json` and `Perfil` get `ferramentas`: connector name to the list of tools that stay enabled, with the name the connector announces, without `mcp__`. The user writes the list by hand, seeing the names in `contexto --ferramentas` (R15). A value that is not a list of strings, or an empty list, is ignored, as if missing. The default profiles do not have `ferramentas`; `perfil fixar` and `soltar` keep the key (`core/controller-profiles.md` R19). Changes `core/controller-profiles.md` R2 and R4.
R2. A connector with a key in `ferramentas` counts as the profile's `incluir`: the id or the name, case-insensitive, and after `excluir`, which wins. A connector outside `ferramentas` follows `core/controller-profiles.md` R5: whole or stashed. Changes R5 there.

**Apply**
R3. Only a manageable connector (`core/controller-library.md` R1) that is not pinned (`core/controller-profiles.md` R9) and was measured (`core/controller-cost-measurement.md` R12) is filtered. The others stay whole and go into `semFiltro` with the reason: `fixo`, `não gerenciável` or `não medido` (with `contexto --medir`).
R4. With a filter, the profile enables the tools in the list that the measurement has and disables the others. A name in the list that the measurement does not have goes to `desconhecidas` and is ignored. If no name in the list is in the measurement, it does not filter and the connector goes into `semFiltro` (`nenhuma ferramenta da lista existe`).
R5. Claude Code: each disabled tool becomes the entry `mcp__<conector>__<ferramenta>` in `permissions.deny` of the `settings.json` in the AI's folder, the user one (it applies in every project, like the profile; never the project's `settings.local.json`), without repeating an entry that already exists. On restore, only the entries Specialist added are removed; the user's stay.
R6. Codex: the `[mcp_servers.<conector>]` table gets `enabled_tools = [...]` with the enabled tools, in the measurement's order; only the key's line changes. If the key already exists, the profile's replaces it and the restore puts back the previous value (with no previous value, it removes the line). A key value over several lines is not touched: the connector goes into `semFiltro` (`valor em várias linhas`).
R7. Cursor has no filter: the connector the profile wants stays whole (enabled or restored) and goes into `semFiltro` (`esta IA não filtra ferramenta`). The result carries the tokens of the whole connector (`tokensCheio`, with `~` if estimated), so the user sees how much is left; the connector is never stashed because of the filter.
R8. A connector the profile wants filtered that is in the library is restored (`core/controller-profiles.md` R10) and filtered right after.
R9. The manifest's `perfis.<ia>` gets `filtros[]`: connector, file and what was added (Claude Code: the entries; Codex: the previous value or `null`). The note is written before touching the file and removed if the change fails (`core/controller-library.md` R4). The write follows `core/controller-library.md` R16 and R17. Changes `core/controller-library.md` R3.
R10. A profile over an active profile removes the filters the new one does not repeat and writes its own. `perfil --restaurar` removes all the AI's filters and leaves the config files as they were before the first profile. Manual `biblioteca guardar` and `devolver` do not touch the filters.
R11. `--simular` computes the filter and writes neither files nor `filtros`. `ativar_perfil` never writes (`core/mcp-connector.md` R9): the result carries the filter as a simulation.
R12. `perfil` does not measure or run a connector. Claude Code's block list comes from the last measurement: a tool the connector gains later gets in until a new measurement and a new `perfil`. In Codex the list is an allowlist: a new tool stays disabled. `perfil` never starts the connector to measure it.

**Cost**
R13. The inventory reads the filters, also the ones written by hand. Claude Code: `permissions.deny` of the AI's `settings.json`, of the project's `.claude/settings.json` and `.claude/settings.local.json`, only with the exact `mcp__<conector>__<ferramenta>`. Codex: `enabled_tools` (only the listed ones) and `disabled_tools` (all but the listed ones). Measured connector: `tokens` and `custo` add up only the enabled tools, by the count of `core/controller-cost-measurement.md` R9 (full) or R11 (names only); `tokensCheio` stays the whole connector's. An unmeasured connector does not change (R10 there). Changes R9 and R11 there and `core/controller-adapters.md` R3 and R13.
R14. The MCP item gets `ferramentasLigadas` (names) and `custoPorFerramenta` (name to tokens), one entry per measured tool, by the same count.
R15. `contexto --ferramentas <conector>` shows, in each present AI where it exists, one line per tool with tokens and `ligada` or `desligada`, and `ligadas n de m`, the enabled total and what the filter saves. Not measured: it warns with `contexto --medir`, with no table. A name it does not find, or an ambiguous one: error `Não achei "<nome>"` and exit 1. The general table shows `n/m` next to the filtered connector. The flag requires a value.
R16. The profile result (`perfil`, `--simular`, `ativar_perfil`) lists, per connector, each disabled tool with its tokens, plus `desconhecidas` and `semFiltro`, and marks `reiniciar` (the filter applies in a new session). `economia` is the tokens of the stashed ones, plus those of the disabled tools of an already-enabled connector, minus the already-filtered cost of the restored ones. Changes `core/controller-profiles.md` R16.
R17. `ativar_perfil` also returns `filtradas` (`conector`, `ligadas`, `total`) and `semFiltro` (`conector`, `motivo`, and `tokens` when the connector was measured); compact mode drops them when empty. Changes the table in `core/mcp-connector.md` and R14 of `core/controller-router-and-suggestion.md`.

## Files

- `packages/core/src/controlador/tipos.ts:122` — `Perfil.ferramentas`; `:106` — `EstadoPerfil.filtros`; `:34` — `ferramentasLigadas` and `custoPorFerramenta` (R1, R9, R14)
- `packages/core/src/controlador/perfis.ts:100` — `mesclarPerfis`; `:137` — `combina` (R1, R2)
- `packages/core/src/node/controlador/controlador.ts:205` — `planoPerfil` computes the filter (R3, R4, R7); `:236` — `executar` and `:278` — `economia` (R8, R16); `:284` — `aplicarPerfil` and `:300` — `restaurar` (R10)
- `packages/core/src/node/controlador/biblioteca.ts:386` — new `filtrar` and `desfiltrar`, next to `definirPerfil` (R5, R6, R9)
- `packages/core/src/node/controlador/adaptador.ts:205` — `itemMcp` adds up only the enabled ones (R13, R14); `packages/core/src/node/controlador/claude.ts:101` and `:129` — reads `permissions.deny`; `packages/core/src/node/controlador/codex.ts:44` — reads `enabled_tools` and `disabled_tools`
- `packages/core/src/controlador/toml.ts:161` — `definirChave` with a list (R6); `packages/core/src/controlador/tokens.ts:26` — `custoFerramenta`, which the per-tool count reuses (R13)
- `packages/cli/src/commands/contexto.ts:30` and `packages/cli/src/args.ts:62` — `--ferramentas` (R15); `packages/cli/src/commands/biblioteca.ts:16` — `mostrarMudanca` (R16); `packages/cli/src/mcp/controlador.ts:56` — `ativar_perfil` (R17)

## Tests

- **Profile:** `packages/core/test/controlador-puro.test.ts` — `mesclarPerfis` and `combina` with valid, invalid and empty `ferramentas`; `excluir` wins (R1, R2).
- **Apply:** `packages/core/test/controlador-biblioteca.test.ts` — fake home with measured `playwright` (3 tools) and `blender` in Codex: Claude Code gets the `deny`, Codex gets the `enabled_tools`, Cursor, pinned and unmeasured give `semFiltro`; unknown name; connector that comes from the library; profile over profile; `--restaurar` and `--simular` leave the home unchanged (`fotografar`); the user's `deny` stays; `enabled_tools` over several lines is not touched (R3 to R12).
- **Cost:** `packages/core/test/controlador-adaptadores.test.ts` — `deny` and `enabled_tools` written by hand change `tokens`, `custo` and `custoPorFerramenta` and keep `tokensCheio`; with `ENABLE_TOOL_SEARCH=false` the count is full; an unmeasured connector does not change (R13, R14).
- **Terminal and MCP:** `packages/cli/test/controlador.test.ts` — `contexto --ferramentas playwright` (table, not measured, ambiguous name exits with 1); `perfil --simular` with tokens per tool; `ativar_perfil` returns `filtradas` and `semFiltro` (R15 to R17).

## Known failures

- Suspected: it is not yet checked in the AIs' docs that Claude Code's `permissions.deny` and Codex's `enabled_tools` remove the tool schema from the context (and do not only block the call), nor that Cursor has no file that filters. Whoever builds it checks each one, in the docs and by hand, and puts the result in the PR. An AI where the mechanism does not remove it from the context leaves R5 or R6 and moves to R7.
- Nothing filters tools today: `Alavanca` has only four modes (`packages/core/src/controlador/tipos.ts:19-23`) and the profile enables or stashes the whole connector (`packages/core/src/node/controlador/controlador.ts:212-216`).
- `definirChave` replaces only the key's line (`packages/core/src/controlador/toml.ts:168-170`): an `enabled_tools` over several lines would be left with loose lines and an invalid `config.toml`.
- `executar` counts the full cost of what comes back (`packages/core/src/node/controlador/controlador.ts:278`), with no filter.
- `--medir` only measures user connectors (`packages/core/src/node/controlador/controlador.ts:426`): plugin and project ones are left out (R3).
- Suspected: Claude Code replaces with `_` the characters of the connector name that are not a letter, a digit or `-`; the count and the `deny` would use the raw name (`packages/core/src/node/controlador/adaptador.ts:203`, `packages/core/src/controlador/tokens.ts:32`).
- Outside this spec: plugin and project connectors are not filtered, because the measurement only takes user connectors (R3; `core/controller-cost-measurement.md`).
- Outside this spec: a `perfil ferramentas` command, which builds the list by command, in the next PR of this same area; the window that edits the list is in `planned/profiles-screen.md`; the AI that suggests the list from the task is in `planned/advisor.md`.
- Outside this spec: writing the filter per project instead of the user's `settings.json` is in `planned/more-ais-and-manifest.md` ("profile in the manifest").
- Outside this spec: `perfil exportar` carrying `ferramentas`: the `SA-` code carries only catalog ids (`core/setup-codes.md` R1 and R5) and the `SAP-` from `planned/shared-profiles.md` R1 does not have the field. No owning spec yet; adding it needs `versao` 2 of `SAP-`.
