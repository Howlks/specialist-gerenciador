# Controller: router and suggestion by task

> Status: partial · Area: core

## What it does

The router is a small skill that stays in the context and tells the AI to ask the connector only for what the task needs. `achar_skills` ranks the stashed items, `carregar_skill` delivers the instructions on demand and `ativar_perfil` shows what the profile of an area would enable.

## Rules

R1. The router is called `specialist-roteador`. Its description, in English, is the only part always in the context.
R2. The body says: `achar_skills` with the task; `carregar_skill` with the id; `ativar_perfil` when the task needs several items of one area, with the warning that it changes nothing and returns the command for the user to run in the terminal.
R3. The `specialist-agent` connector is registered as `npx -y specialist-agent mcp --compacto`: in `~/.claude.json`, in Cursor's `mcp.json` and in Codex's `mcp_servers.specialist-agent` table. On Windows (`os: 'win'`), the three AIs get `command` `cmd` and `args` `["/c", "npx", "-y", "specialist-agent", "mcp", "--compacto"]`. It is not registered if the entry already exists; in Claude Code, also not if the `specialist-agent` plugin is installed and not disabled in `enabledPlugins`. On Windows, an existing `npx` entry is only rewritten to `cmd /c npx` if it is equal to what Specialist Agent created (`criados` of the manifest), and the manifest follows; any other one stays as it is.
R4. After each change, the router and the connector are created if something of that AI is still stashed. They are removed when that AI's library empties and there is no active profile, only if the content is still equal to what was created. The router's folder is only removed if it ends up empty.
R5. `achar_skills` searches only in what the AI is not loading: disabled items or items in the library, and plugin parts in that state. The router, the connector, the `specialist-agent` plugin and the `instrucoes` type are left out. The core's `todos` option includes the enabled ones; MCP does not expose it.
R6. The ranking is local BM25, without network and without a model. Name weighs 3, tags 2, description 1. A tie is broken by the name. A repeated id in the universe gets the suffix `#2`, `#3`...
R7. Synonyms in Portuguese and English count half (26 groups: video, voice, subtitle, data, site, game...).
R8. Words are reduced to a stem of up to 6 letters, without accents, without stop words.
R9. `limite` goes from 1 to 10. Through MCP, a missing, invalid or 0 limit becomes 5. Each item's summary has up to 160 characters (157 and `...`).
R10. `achar_skills` also returns the profile that best matches the task, through the same ranking. Through MCP, each item brings only `id`, `nome`, `tipo` and `resumo`, the profile comes only as an id and there is a `dica`.
R11. `carregar_skill` returns the body of the file without the header. Above 60000 characters, it cuts and appends `\n[...]`; below, it returns it with the ends trimmed. For a skill, it returns the folder and up to 40 of its files: 14 text and code extensions, up to 4 levels, no hidden files and not the `SKILL.md` itself.
R12. For an MCP connector or plugin, `carregar_skill` returns `ligado` (enabled and outside the library), `partes` (only if there are any) and `comoLigar`. `comoLigar` only exists if the item is in the library; outside it, it is `null`.
R13. For an agent, `carregar_skill` warns that these are subagent instructions.
R14. `ativar_perfil` simulates the profile in the AI that called it and never changes the disk. It returns `perfil`, `ligados`, how many it would stash, `economia`, `reiniciar`, `comando` (`specialist-agent perfil <nome>`) and `aviso`. An invalid name returns the error `Perfil desconhecido`.
R15. The router is not created if another one is already visible: in Claude Code, in `~/.claude/skills`; in Codex, in its skill folders; in Cursor, in its own and in those of Claude Code and Codex. In Cursor, with `--projeto`, it becomes the project rule `.cursor/rules/specialist-roteador.mdc`.
R16. `carregar_skill` accepts the id or, failing that, the name, case-insensitive. It loads any item of the AI, including enabled ones and `instrucoes`. Plugin parts have priority. An unknown id returns `Não achei "<id>". Use achar_skills primeiro.`
R17. The calling AI comes only from the `clientInfo.name` of `initialize`: with `claude-code` it is Claude Code, with `cursor` it is Cursor, with `codex` it is Codex. Without `initialize`, or with another name, the client is unknown: `achar_skills` returns `itens: []` and `aviso`, and `carregar_skill` and `ativar_perfil` return `error`, all three with the list of supported clients (see `mcp-connector.md`, R12).
R18. With `--compacto`, the tools have a short description, the schema comes without descriptions and the response comes without indentation, without nulls, without empty fields and without `dica`.

## Files

- `packages/core/src/controlador/roteador.ts:4` — name, description, body of the router and connector arguments
- `packages/core/src/node/controlador/claude.ts:175`, `codex.ts:70`, `cursor.ts:62` — where each AI puts the router and the connector; `adaptador.ts:55` — the connector command per system
- `packages/core/src/node/controlador/controlador.ts:222` — `garantirRoteador`; `:266` — creates or removes
- `packages/core/src/node/controlador/biblioteca.ts:303` — `atualizarConector`, which replaces `npx` with `cmd /c npx`; `:339` — `removerCriados`
- `packages/core/src/controlador/ranking.ts:119` — `buscar` (BM25)
- `packages/core/src/controlador/perfis.ts:151` — `sugerirPerfil`
- `packages/core/src/node/controlador/controlador.ts:401` — `achar`; `:429` — `carregar`
- `packages/cli/src/mcp/controlador.ts:35` — MCP tools; `packages/cli/src/mcp/server.ts:35` — client AI and compact mode

## Tests

- `packages/core/test/controlador-puro.test.ts` — "ranking local (BM25)"
- `packages/core/test/controlador-adaptadores.test.ts` — router and connector per AI, enabled plugin, router already visible; `:219` — `cmd /c npx` on Windows in the three AIs (R3)
- `packages/core/test/controlador-biblioteca.test.ts` — router and connector come and go; "roteador sob demanda: achar e carregar"; `:460` and `:487` — the created `npx` entry becomes `cmd /c npx`, and the user's one stays (R3)
- `packages/cli/test/controlador.test.ts` — client AI and unknown client; "conector MCP: achar, carregar e ativar perfil"; compact mode

## Known failures

- In Codex, the removal compares only the table's `command` (`packages/core/src/node/controlador/biblioteca.ts:373`). If the user changed `args` or `env`, the table is removed anyway, against R4. No test covers changed content.
- A connector or plugin disabled outside the library shows in `achar_skills`, but `carregar_skill` returns `comoLigar: null` (`packages/core/src/node/controlador/controlador.ts:442`), which compact mode also drops. The AI does not learn how to enable it. `ligado` and `partes` have no test.
- For an item in the library, `comoLigar` still offers `ativar_perfil` as a way to enable it (`packages/core/src/node/controlador/controlador.ts:442`), but the tool only simulates (R14).
- `sugerirPerfil` has no minimum score: any word in common already suggests the best profile (`packages/core/src/controlador/perfis.ts:151`).
- The suggestion only exists through the MCP connector. There is no suggestion command in the terminal.
- The ranking only looks at what is already installed or stashed. It does not suggest catalog items to install: `search_catalog` is a word search ordered by stars.
- `carregar_skill` hands third-party instructions straight to the AI, without a content check.
