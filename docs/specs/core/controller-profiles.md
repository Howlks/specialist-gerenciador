# Controller: profiles

> Status: ready · Area: core

## What it does

A profile enables only what a task uses (video, web, data, games...) and stashes the rest in the library. `specialist-agent perfil <nome>` applies it; `perfil --restaurar` goes back to the state before the first profile. The MCP tool `ativar_perfil` only shows what the profile would change.

## Rules

R1. Default profiles, fixed in the code: `video` (theme `midia`), `web` (`design`), `dados` (no theme), `jogos`, `dev`, `terminal`, `local`, `reversa`. The theme also goes into `categorias`; `dados` has the category `docs`.
R2. Each profile has `nome`, `descricao`, `palavras[]`, `categorias[]`, `itensCatalogo[]`, `incluir[]`, `excluir[]`.
R3. The `itensCatalogo` of a default profile are the items of the packs of its theme in the catalog.
R4. The user changes or creates profiles in `~/.specialist-agent/perfis.json`: `{ versao: 1, fixos: [], perfis: { <id>: {...} } }`. The user's version wins, field by field. Id: `^[a-z0-9][a-z0-9-]{0,31}$`.
R5. An item enters the profile, in this order: it is not in `excluir`; it is in `incluir`; it is a catalog item in `itensCatalogo`; it has a tag in `categorias`; it scores 2 points or more with the words.
R6. Points: 2 per word in the name or the tags; 1 in the description. Words are compared by their stem (up to 6 letters).
R7. A plugin also enters when some part of it (skill, agent, command) matches.
R8. The tags come from the catalog: the installed item is linked to the catalog item by a unique name (id, skill folder, `plugin install X@`, `mcp add NOME`). A name that points to two items does not link.
R9. Always stay enabled: the `fixos` and the plugins with hooks.
R10. Applying: restores what matches and is in the library; stashes what does not match, is manageable, is enabled and costs more than 0.
R11. Before the first profile, `antes` records what was already stashed. `perfil --restaurar` goes back to that state and clears the active profile.
R12. Stashing or restoring by hand with an active profile updates `antes`.
R13. `--ia` not given: Claude Code, or the first AI present. `--ia todas` applies to all of them.
R14. `--simular` shows the plan without touching anything. One profile at a time.
R15. `perfil fixar <x>` and `perfil soltar <x>` change the `fixos` list. `perfil` without a name lists the profiles and the active one.
R16. The result gives the savings in tokens and warns that MCP connectors, plugins and agents change in a new session.
R17. The profile name is case-insensitive. An unknown name is the error `Perfil desconhecido: <nome>. Perfis: <ids>` and exits with code 1. An item that fails to enable or stash also makes `perfil` exit with 1.
R18. `fixar` and `soltar` are reserved words (case-insensitive): a user profile with that id cannot be applied from the terminal. Without a target, it is a usage error.
R19. `perfil fixar|soltar` rewrites `perfis.json` with the other keys as they were, `versao: 1` and the new `fixos` list.
R20. `perfil --restaurar <nome>` is a usage error. Without an active profile, it warns and suggests `biblioteca devolver --todos`; exits with 0.
R21. The line "Ficam (fixos ou com hooks)" lists only the pinned items that were enabled or in the library.
R22. `biblioteca guardar --todos` also skips the pinned items, the plugins with hooks and what costs 0.
R23. Items with the same id in the same AI get the suffix `#2`, `#3`... `restaurar` and `biblioteca devolver` remove the suffix before comparing with `antes`; `biblioteca guardar` writes to `antes` with the suffix.
R24. After applying or restoring: if something is left in the library, the router and the connector entry are created; with an empty library and no active profile, what was created is removed (see `controller-library.md`, R12).
R25. `ativar_perfil` (MCP) never changes the disk. It simulates the profile only in the AI of the MCP client (Claude Code, Cursor or Codex) and returns `ligados`, `guardados`, `economia` and the `comando` `specialist-agent perfil <nome>`, which the user runs in the terminal. An unknown client gets `error` (see `mcp-connector.md`, R12). There is no restore through MCP: only `perfil --restaurar` in the terminal.
R26. The active profile also matters outside this command: `achar_skills` suggests a profile for the task (`controller-router-and-suggestion.md`, R10) and the recommendations skip connectors that match the active profile (`controller-cost-measurement.md`, R16).

## Files

- `packages/core/src/controlador/perfis.ts:16` — default profiles; `:100` — `mesclarPerfis`; `:137` — `combina`
- `packages/core/src/controlador/catalogo.ts:28` — link with the catalog
- `packages/core/src/node/controlador/controlador.ts:139` — `universo` and the `#n` suffix; `:205` — `planoPerfil`; `:236` — `executar`; `:284` — `aplicarPerfil`; `:300` — `restaurar`; `:468` — `mudarFixos`
- `packages/cli/src/commands/perfil.ts:36` — command
- `packages/cli/src/commands/biblioteca.ts:16` — `mostrarMudanca`, the output of the result
- `packages/cli/src/mcp/controlador.ts:56` — tool `ativar_perfil`

## Tests

- `packages/core/test/controller-pure.test.ts` — "profiles", "link with the catalog"
- `packages/core/test/controller-library.test.ts` — "profiles: enable, disable and restore"
- `packages/cli/test/controller.test.ts` — "MCP connector: find, load and activate a profile" (`:85`: `ativar_perfil` returns the `comando` and the fake home stays the same, R25); "terminal: context, library and profile"

## Known failures

- `fixos` are raw texts compared with the exact id or name. `perfil fixar caveman` does not match the plugin `caveman@marketplace`, and the command does not warn (`packages/core/src/node/controlador/controlador.ts:202`, `:468`).
- Suspected: generic words (`code`, `test`, `web`, `data`, `model`, `image`, `git`, `token`) with a threshold of 2 include too many items (`perfis.ts:137`).
- `biblioteca guardar` writes the id with `#n` to `antes` (`packages/core/src/node/controlador/controlador.ts:352`), but `restaurar` looks for the id without the suffix (`packages/core/src/node/controlador/controlador.ts:311`). A duplicated item stashed by hand with an active profile is enabled again on `--restaurar`.
- `mudarFixos` reads `perfis.json` with the read that returns empty when the JSON cannot be read, and rewrites the file (`packages/core/src/node/controlador/controlador.ts:468-475`). With an unreadable file, `perfil fixar` or `soltar` leaves only `versao` and `fixos`: the user's profiles disappear, against R19.
- Library and profiles do not sync between computers.
