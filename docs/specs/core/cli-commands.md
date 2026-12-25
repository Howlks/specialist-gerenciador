# CLI: commands and flags

> Status: ready · Area: core

## What it does

The npm package `specialist-agent` has a single executable. Commands, subcommands and flags are in English (R21). Each command accepts only its own flags. The details of `open`, `agent`, `install`, `list`, `update` and `remove` (`cli-update-and-list.md`), `link`, `rollback`, `pro`, `mcp`, `context`, `library`, `profile`, `project` (`more-ais-and-manifest.md`), `report` (`security-report.md`), `geo` (`cli-geo-ask.md`), `skill` (`create-skill.md`), `private` (`private-catalog.md`), `policy` (`team-policy.md`), `rules` (`rules-and-instructions.md`), `overlap` (`cross-project-overlap.md`) and `backup` (`git-backup.md`) are in the specs of those commands, in this folder.

## Rules

R1. Commands, aliases and flags (`-y` is `--yes`):

| Command (aliases) | Flags | Does |
|---|---|---|
| `open [items]` (`app`, `manager`) | `--no-window` | installs and starts the agent, opens the manager |
| `agent [status\|start\|stop\|setup\|uninstall]` | `--background`, `--all-data`, `--no-autostart`, `--no-desktop`, `--no-protocol` | manages the local agent |
| `catalog [search\|id]` | `--all`, `--update`, `--type`, `--category`, `--where`, `--os` | lists or shows details |
| `combos [id]` (`combo`, `packs`) | `--update` | lists packs or shows details |
| `install <targets>` | `--yes`, `--dry-run`, `--update`, `--gpu`, `--vram`, `--ram`, `--os`, `--advanced`, `--ai`, `--sandbox`, `--network`, `--folder`, `--env` | plan and execution; `--sandbox` limits the connectors (`sandboxed-connector.md`) |
| `list` | `--ai`, `--check`, `--json` | what each AI has installed, its version and what has an update (`cli-update-and-list.md`) |
| `update [items]` | `--all`, `--ai`, `--yes`, `--dry-run`, `--explain` | what a newer version changes, and the update (`cli-update-and-list.md`) |
| `remove <targets>` | `--ai`, `--yes`, `--dry-run`, `--undo` | removes skills and connectors of any AI and plugins, mods and agents of Claude Code; `--undo` brings them back |
| `link <url>` | none | receives the link from the site |
| `rollback <id>` | `--yes`, `--dry-run` | goes back to the version before the last update |
| `pc` (`doctor`) | `--gpu`, `--vram`, `--ram` | hardware and verdicts |
| `pro [install] [name]` | `--yes` | Pro (closed by default) |
| `mcp` | `--compact` | MCP server over stdio |
| `context` | `--ai`, `--measure`, `--tools`, `--all` | always-on cost per AI |
| `library [store\|return\|router\|list]` | `--ai`, `--all`, `--dry-run`, `--project` | stashes and restores items |
| `profile [name\|pin X\|unpin X\|export ID\|import CODE]` | `--ai`, `--dry-run`, `--explain` (only with a profile name, `core/item-guide.md` R19), `--restore`, `--format` (only `export`), `--update` (only `import`) | profiles per task, asking before it changes anything (`core/profile-requests.md` R3); shares them as `SAP-` codes (`core/shared-profiles.md`) |
| `project` | `--yes`, `--dry-run`, `--advanced`, `--update`, `--check`, `--write`, `--json` (only `--check`) | the project's `specialist.json` against Claude Code (`more-ais-and-manifest.md`) |
| `report` | `--ai`, `--file`, `--overwrite`, `--json`, `--no-fail`, `--update` | security report of what the AIs have installed (`security-report.md`) |
| `geo ask <file>` | none; reads its own arguments before the parser and never echoes them | asks other AIs with the user's own keys, typed in a hidden prompt (`cli-geo-ask.md`) |
| `skill [create] [folder]`, `skill validate <path>`, `skill publish <path>` | `--yes`, `--dry-run`, `--ai`, `--project`, `--from` | asks a few questions (or reads them from `--from`) and writes a new `SKILL.md` in a folder or in each AI's skills folder, after the format and security checks; `validate` runs those checks on an existing one; `publish` runs them and prints the steps to the catalog and the "Suggest a project" address, sending nothing (`create-skill.md`) |
| `analyze <folder\|agent file\|address>` | `--yes`, `--offline` | the catalog's security checks on a folder, one agent file or a public GitHub repository, after saying what leaves the computer (`core/analyze-outside-item.md`) |
| `sandbox -- <command>` | `--network`, `--folder`, `--env` | starts a program with only those limits, on Linux (`sandboxed-connector.md`) |
| `private [add <url>\|update\|remove]` | `--yes` (`add`, `remove`), `--connector` (`add`) | the user's own catalog next to the public one (`private-catalog.md`) |
| `policy` | `--json`, `--update` | this computer against the team policy (`team-policy.md`) |
| `rules [list\|install\|remove\|unify]` | `--ai` (all but `unify`), `--project` (`install`, `remove`), `--yes`, `--dry-run` (all but `list`), `--update`, `--advanced` (`install <id>`) | the instruction files and rules each AI reads, with their cost; installs a rule of the user's or of the catalog (`rules-in-catalog.md`) and removes it; makes `CLAUDE.md` read `AGENTS.md` (`rules-and-instructions.md`) |
| `overlap` | `--ai`, `--folder` | repeated and similar items across projects (`cross-project-overlap.md`) |
| `backup <push\|pull\|history> [url]` | `--yes`, `--dry-run`, `--different` (`pull`), `--all` (`history`) | library and profiles in the user's own Git repository (`git-backup.md`) |
| `help [command]`, `version` | none | |

R2. Unknown flag, flag of another command, missing value or `=valor` on a flag without a value: usage message and exit 1. Exceptions: R5 and R11.
R3. Flags with a value: `--type`, `--category`, `--where`, `--gpu`, `--vram`, `--ram`, `--os`, `--ai`, `--format`, `--file`, `--from`, `--folder`, `--network`, `--env`, `--lang` (R22). They accept `--x valor` and `--x=valor`. A value that starts with `--` is rejected; a value with a single hyphen (`--type -h`) is accepted.
R4. `--ai` accepts the ids of the library's `AIS` (today `claude`, or `claude-code`, `cursor` and `codex`) and `all`, case-insensitive. Any other value, a chat AI (`chatgpt`, `claude-web`) or an id without an adapter included, gives `IA desconhecida: <nome>` with the accepted values taken from `AIS` (`more-ais-and-manifest.md` R3, R17). `install` refuses `all` (one AI at a time).
R5. No command: shows the help and exits with 0; in an interactive terminal, asks whether to open the manager. With `--version` and without `--help`, shows only the version. Without a command, a flag of another command is not checked.
R6. An unknown command exits with 1. If it is an item id, it suggests `catalog <id>` and `install <id>`; if it is a pack id, it suggests `combos <id>`.
R7. Without `--all`, `catalog` hides a project with fewer than `starThreshold` stars (except the `mod` ones).
R8. `pc`, `context`, `project`, `policy`, `report` and `overlap` do not accept a positional argument.
R9. `UsageError`, `CatalogError` and errors marked with `userInput` exit with 1. The others go up to `main.ts`, which shows "Algo deu errado" and exits with 1.
R10. `update`, `rollback` and `remove` change installed items straight from the terminal, after the question or `--yes` (`cli-update-and-list.md`); `link` only opens the confirmation in the manager. `library store`/`return` and `profile` take installed items out of the AI context and put them back, straight from the terminal; `profile` asks first (`profile-requests.md` R3).
R11. `--help`/`-h` on any command shows that command's help and exits with 0, before checking the flags. `help` with an unknown command shows the general help.
R12. `--version`/`-v` together with any command shows only the version and exits with 0, before checking the flags and arguments: the command does not run. `--help` wins (R11).
R13. `--` ends the flags: the rest becomes arguments. A short flag is only `-` plus one letter (`-h`, `-v`, `-y`); `-abc` becomes an argument.
R14. Short forms: `-y` is `--yes`, `-h` is `--help` and `-v` is `--version`. No other flag has a second name. Messages show the long name, also when the short one was typed.
R15. `catalog` with a single term and without `--type`, `--category` or `--where`: an item id shows the details; a pack id (or `combo:<id>`) shows the combo. Otherwise, it lists. `--os` only changes the details.
R16. `agent` without an action runs `status`; `remove` is an alias of `uninstall`. The name shown is `uninstall` because 3.2.0 already accepts it, so the same command also works on an agent that has not updated yet. `library` without an action lists; `add` is an alias of `store`. Unknown action: usage and exit 1.
R17. `--update` on `catalog`, `combos`, `install`, `project` and `report` downloads the new catalog before running.
R18. With Node older than 20, exits with 1 before reading the arguments.
R19. `--project` only works on `library router`. On `store`, `return`, `list` or without an action, it is a usage error (`--project só serve para … library router`) and exits with 1, before reading or changing anything.
R20. `catalog <id> --os <outro>` shows the steps as if Homebrew were installed and every other program were missing (`packages/cli/src/commands/catalog.ts:131`).
R21. Commands, subcommands and flags are in English, and so are the fixed values of `--ai` (R4). The Portuguese names of earlier versions (`abrir`, `agente iniciar --fundo`, `instalar`, `--sim`, `--ia todas`...) are gone, with no alias (`planned/english-names.md` R27): typed, they are an unknown command (R6), action or flag (R2), and a 3.2.0 shortcut, autostart or Apps entry that runs one fails. A new command, subcommand or flag gets only an English name.
R22. Language: every text the terminal shows exists in Portuguese and English, written side by side in the code (`say(pt, en)` in `packages/cli/src/lang.ts`) and picked when it is shown. `langOf` decides, in this order: `SA_LANG`; the first set of `LC_ALL`, `LC_MESSAGES` and `LANG`; the system's locale; a Brazilian time zone. A value that starts with `pt` is Portuguese and any other is English. `--lang pt|en` works on every command, `geo` included, and wins over all of them; another value is a usage error. The catalog texts, the plan, the verdicts and the library's messages follow the same language; `SPECIALIST_LANG`, when the person set it, still rules the library's messages without `--lang`.
R23. A question shows `[s/N]` in Portuguese and `[y/N]` in English, and both languages accept `s`, `sim`, `y` and `yes`. Commands, flags, exit codes, file names and the keys of `--json` do not change with the language.
R24. A line of the terminal (`say`, `fail`, a question, the error of `main.ts`) shows every control, direction or invisible character as `<U+XXXX>`, except the tab, the line break and the colors of the program (`forTerminal` in `packages/cli/src/ui.ts`): the name of an item, a file or a server that other people wrote never erases a line, moves the cursor or writes the clipboard. `--json` escapes them as JSON does.

## Files

- `packages/cli/src/main.ts:5` — Node version and unexpected error
- `packages/cli/src/args.ts:14` — `COMMANDS`, every command name and alias; `:61` — `FLAGS`, the flag names; `:114` — `ALLOWED`, flags per command
- `packages/cli/src/run.ts:93` — dispatch, help, version and error handling
- `packages/cli/src/help.ts:220` — help texts
- `packages/cli/src/lang.ts` — `langOf`, `say` and `takeLang` (R22), the same rule as the MCP connector and the agent's loader
- `packages/cli/src/commands/library.ts:108` — `--project` only on the router
- `packages/cli/src/commands/` — one file per command, except `mcp` (`packages/cli/src/mcp/server.ts`), `help` and `version` (in `run.ts`); `item-lines.ts` is a helper

## Tests

- `packages/cli/test/cli.test.ts:192` — `parseArgs`: short flag, unknown flag, missing value
- `packages/cli/test/cli.test.ts:165` — real commands: no command, `help install`, `--version`, `version`, catalog, `pc`, `pro xpto`, unknown command
- `packages/cli/test/controller.test.ts:62` — `checkFlags`; the test after it — the values of `--ai`; the `describe` of `more-ais-and-manifest.md` — `--ai` values outside `AIS` (R4)
- `packages/cli/test/project.test.ts` — `project` and its flags
- `packages/cli/test/report.test.ts` — `report` and its flags; an argument after `report` exits with 1 (R1, R8)
- `packages/cli/test/flags-and-errors.test.ts` — `-v` together with a command, `-h` wins over `-v` (R12); `instalar` and `--sim` unknown (R21); `--project` outside the router (R19)
- `packages/cli/test/geo-ask.test.ts` — `geo` reads its own arguments and never echoes them, also through `main.ts` (R1, `cli-geo-ask.md`)
- `packages/cli/test/skill.test.ts` — `skill` and its flags; an unknown action, two folders, a folder with `--ai`, `--project` without `--ai` and a flag of another command exit with 1 (R1, `create-skill.md`)
- `packages/cli/test/analyze.test.ts` — `analyze`: targets, question, `--offline` and output
- `packages/cli/test/remove.test.ts` and `packages/cli/test/install-ai.test.ts` — `remove` and `install --ai` (R1, R4, R10)
- `packages/cli/test/terminal-text.test.ts` — colors kept, escape, C1, direction and zero-width characters shown as codes (R24)
- `packages/cli/test/lang.test.ts` — the order of the language rule, `--lang` and the accepted answers (R22, R23)
- `packages/cli/test/english.test.ts` — with `SA_LANG=en`: the help of every command, the main errors, every item, pack and plan, the library, the profiles, `remove`, `project`, `report`, `rules`, `overlap`, `backup`, `private`, `policy` and the connector show no Portuguese; no accented text in `src/` outside a pair (R22)
- The other tests of the package run in Portuguese (`packages/cli/vitest.config.ts` sets `SA_LANG`).
- No test: exit 1 for a flag of another command, `--`.

## Known failures

None.
