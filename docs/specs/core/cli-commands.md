# CLI: commands and flags

> Status: ready · Area: core

## What it does

The npm package `specialist-agent` (version 3.2.0) has a single executable. Commands and flags are in Portuguese, with English aliases. Each command accepts only its own flags. The details of `abrir`, `agente`, `instalar`, `link`, `voltar`, `pro`, `mcp`, `contexto`, `biblioteca` and `perfil` are in the specs of those commands, in this folder.

## Rules

R1. Commands, aliases and flags (`-y` is `--sim`):

| Command (aliases) | Flags | Does |
|---|---|---|
| `abrir [itens]` (`app`, `gerenciador`, `manager`, `open`) | `--sem-janela` | installs and starts the agent, opens the manager |
| `agente [status\|iniciar\|parar\|configurar\|remover]` (`agent`) | `--fundo`, `--tudo`, `--sem-inicio`, `--sem-atalho`, `--sem-protocolo` | manages the local agent |
| `catalogo [busca\|id]` (`catálogo`, `catalog`) | `--todos`, `--atualizar`, `--tipo`, `--categoria`, `--onde`, `--sistema` | lists or shows details |
| `combos [id]` (`combo`, `packs`, `pacotes`) | `--atualizar` | lists packs or shows details |
| `instalar <alvos>` (`install`) | `--sim`, `--simular`, `--atualizar`, `--gpu`, `--vram`, `--ram`, `--sistema`, `--avancado` | plan and execution |
| `link <url>` | none | receives the link from the site |
| `voltar <id>` (`rollback`) | none | opens the roll-back confirmation |
| `pc` (`doctor`) | `--gpu`, `--vram`, `--ram` | hardware and verdicts |
| `pro [instalar] [nome]` | `--sim` | Pro (closed by default) |
| `mcp` (`conector`) | `--compacto` | MCP server over stdio |
| `contexto` (`context`) | `--ia`, `--medir`, `--todos` | always-on cost per AI |
| `biblioteca [guardar\|devolver\|roteador\|listar]` (`library`) | `--ia`, `--todos`, `--simular`, `--projeto` | stashes and restores items |
| `perfil [nome\|fixar X\|soltar X]` (`perfis`, `profile`) | `--ia`, `--simular`, `--restaurar` | profiles per task |
| `ajuda [comando]` (`help`), `versao` (`versão`, `version`) | none | |

R2. Unknown flag, flag of another command, missing value or `=valor` on a flag without a value: usage message and exit 1. Exceptions: R5 and R11.
R3. Flags with a value: `--tipo`, `--categoria`, `--onde`, `--gpu`, `--vram`, `--ram`, `--sistema`, `--ia`. They accept `--x valor` and `--x=valor`. A value that starts with `--` is rejected; a value with a single hyphen (`--tipo -h`) is accepted.
R4. `--ia` accepts `claude` (or `claude-code`), `cursor`, `codex`, `todas` (or `all`), case-insensitive.
R5. No command: shows the help and exits with 0; in an interactive terminal, asks whether to open the manager. With `--versao` and without `--ajuda`, shows only the version. Without a command, a flag of another command is not checked.
R6. An unknown command exits with 1. If it is an item id, it suggests `catalogo <id>` and `instalar <id>`; if it is a pack id, it suggests `combos <id>`.
R7. Without `--todos`, `catalogo` hides a project with fewer than `limiteEstrelas` stars (except the `mod` ones).
R8. `pc` and `contexto` do not accept a positional argument.
R9. `UsageError`, `CatalogError` and errors marked with `userInput` exit with 1. The others go up to `main.ts`, which shows "Algo deu errado" and exits with 1.
R10. There is no terminal command to update or remove a catalog item: `voltar` and `link` only open the confirmation in the manager. `biblioteca guardar`/`devolver` and `perfil` take installed items out of the AI context and put them back, straight from the terminal.
R11. `--ajuda`/`-h` on any command shows that command's help and exits with 0, before checking the flags. `ajuda` with an unknown command shows the general help.
R12. `--versao`/`-v` together with any command shows only the version and exits with 0, before checking the flags and arguments: the command does not run. `--ajuda` wins (R11).
R13. `--` ends the flags: the rest becomes arguments. A short flag is only `-` plus one letter (`-h`, `-v`, `-y`); `-abc` becomes an argument.
R14. English names: `--all`, `--update`, `--yes`, `--dry-run`, `--help`, `--version`, `--background`, `--all-data`, `--no-autostart`, `--no-window`, `--no-desktop`, `--no-protocol`, `--type`, `--category`, `--where`, `--os`, `--advanced`, `--ai`, `--measure`, `--restore`, `--compact`, `--project`. `--gpu` accepts `--placa`.
R15. `catalogo` with a single term and without `--tipo`, `--categoria` or `--onde`: an item id shows the details; a pack id (or `combo:<id>`) shows the combo. Otherwise, it lists. `--sistema` only changes the details.
R16. `agente` without an action runs `status`; aliases: `start`/`ligar`, `stop`/`desligar`, `estado`, `setup`, `desinstalar`/`uninstall`. `biblioteca` without an action lists; aliases: `adicionar`/`add`/`store`, `return`, `router`, `list`. Unknown action: usage and exit 1.
R17. `--atualizar` on `catalogo`, `combos` and `instalar` downloads the new catalog before running.
R18. With Node older than 20, exits with 1 before reading the arguments.
R19. `--projeto` only works on `biblioteca roteador`. On `guardar`, `devolver`, `listar` or without an action, it is a usage error (`--projeto só serve para … biblioteca roteador`) and exits with 1, before reading or changing anything.
R20. `catalogo <id> --sistema <outro>` shows the steps as if Homebrew were installed and every other program were missing (`packages/cli/src/commands/catalog.ts:131`).

## Files

- `packages/cli/src/main.ts:5` — Node version and unexpected error
- `packages/cli/src/args.ts:11` — commands and aliases; `:35` flag names; `:68` flags per command
- `packages/cli/src/run.ts:92` — dispatch, help, version and error handling
- `packages/cli/src/help.ts:219` — help texts
- `packages/cli/src/commands/biblioteca.ts:62` — `--projeto` only on the router
- `packages/cli/src/commands/` — one file per command, except `mcp` (`packages/cli/src/mcp/server.ts`), `ajuda` and `versao` (in `run.ts`); `item-lines.ts` is a helper

## Tests

- `packages/cli/test/cli.test.ts:120` — `parseArgs`: aliases, unknown flag, missing value
- `packages/cli/test/cli.test.ts:126` — real commands: no command, `ajuda instalar`, `--version`, `versão`, catalog, `pc`, `pro xpto`, unknown command
- `packages/cli/test/controller.test.ts:33-37` — `checkFlags` and `--ia`
- `packages/cli/test/flags-and-errors.test.ts` — `-v` together with a command, `-h` wins over `-v` (R12); `--projeto` outside the router (R19)
- No test: exit 1 for a flag of another command, `--`.

## Known failures

None.
