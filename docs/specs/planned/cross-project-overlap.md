# Cross-project overlap

> Status: planned · Area: core

## What it does

`specialist-agent overlap` reads each AI's global folder and the computer's projects and shows three things: the same skill, agent, command or connector copied into several places, different versions of the same item, and items with different names that do the same thing. Each group shows how many tokens are left over per conversation, the usage of the last 30 days and a suggestion of how to keep just one. It only reads and only suggests: it does not change any folder, not even a project one.

## Rules

**The command**
R1. `overlap` accepts `--ai` (an id from `AIS`, today `claude`, `cursor` and `codex`, or `all`; without it, the present AIs) and `--folder <path>`. It takes no positional argument (like `context`, `core/cli-commands.md` R8) and no other flag. It only reads: it does not write, makes no network request, does not ask and exits with 0 even with findings. A `--folder` that is not a folder gives an error and exit 1; an invalid `--ai` follows `readAi`.
R2. With no AI present, it shows the `context` warning and exits with 0.

**Where it looks**
R3. Projects read, in order and without repeating: the current folder and the `projects` keys of `.claude.json` (`pastasClaude`, which respects `CLAUDE_CONFIG_DIR`) that are folders. With `--folder`, only that folder and each of its direct subfolders, except the ones starting with `.` and `node_modules`. The home folder is never a project. At most 200: the rest is left out and the terminal says how many.
R4. Each project goes through each AI's `inventory`, with `environment.project` equal to the folder, and only items of `escopo` `projeto` are included. The machine-wide ones come from a read with `projeto: null`, only those of `escopo` `usuario`. The types `skill`, `agent`, `command` and `mcp` are included, enabled or disabled. Left out: what is in the library (`naBiblioteca`), plugins, rules, instructions and what `isProtected` marks.
R5. The analysis is per AI: items from different AIs never form a group. Two items with the same real path (symbolic link, a project that is the global folder itself) count as one.

**Comparing**
R6. The content becomes a SHA-256. Skill: the folder's files, except names starting with `.` and `node_modules`, by relative path in order and by bytes. Agent and command: the file. Connector: the `descricao` (command, arguments or address); `env`, `headers` and tokens are never read. A `.md .txt .py .js .mjs .ts .sh .ps1 .json .yaml .yml .html .css .csv` file counts without BOM and with CRLF equal to LF. A skill with more than 200 files or 5 MiB is `comparavel: false`.
R7. `copia`: same type and same `nome` (case-insensitive) in 2 or more places, all `comparavel` and with equal content.
R8. `versoes`: same type and name in 2 or more places, with different content or some not `comparavel`. Each item carries `mtime` (the largest of its files; `null` for a connector). `maisNovo` is the one with the largest `mtime` (tie: the first by path). `diferem`, per item, lists the files (relative path) that are missing on one side or differ from the `maisNovo`; for a connector, the two `descricao`.
R9. `parecidos`: types `skill`, `agent` and `command`, different names, each `descricao` with 8 or more `termos` ([specialist-context ranking.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/ranking.ts), no repeats) and a Jaccard of 0.6 or more. Connector: different names and the same `descricao`. The group is the set linked by these pairs and carries all items of those names; `similaridade` is the smallest Jaccard between two names of the group (1 for a connector). It also applies to items in the same place.

**Cost and usage**
R10. The item's `custo` is the inventory's `custo` (or `tokens`, without it). The global conversation loads the machine's enabled items; a project's conversation, those plus the project's enabled ones. The group's `sobra` is the largest, among these conversations, of (sum of the `custo` of the group items it loads) minus (the largest of them); it is 0 when it loads only one. A disabled item weighs nothing.
R11. `usos30`, per name, adds up the last 30 days (today included, local day) of `usage.json` (`manager/usage.md` R5): `skill:<nome>` and `cmd:<nome>` for a skill, `agent:<nome>` for an agent, `cmd:<nome>` for a command, `mcp:<nome>` for a connector. Only Claude Code has usage: Cursor and Codex, and a missing or unreadable index, give `null`. The command does not reindex or write. Copies with the same name show the same number.

**Suggesting**
R12. Each group carries `sugestao`. `copia` with a global and a project item: `usar-a-global` (remove the copy from each project, listing the folders). `copia` only in projects: `subir-para-global`. `copia` only global: `manter-uma`, with `command` `specialist-agent library store <id> --ai <ia>` of the first enabled and manageable global item, if another enabled global one remains; otherwise without `command`. `versoes`: `escolher-versao`. `parecidos`: `ver-se-fazem-o-mesmo`, with `maisUsado` equal to the name with the highest `usos30`, only if it is greater than 0 and unique; otherwise `null`. No suggestion has a command that changes a project folder.
R13. The output never carries `env`, `headers` or a token. In each word of a connector's `descricao`, `https://usuario:senha@host/p?k=v#f` becomes `https://host/p` and the value after `=` becomes `…` (`--token=abc` becomes `--token=…`).
R14. Groups ordered by larger `sobra`, then `copia`, `versoes`, `parecidos`, then name. The terminal shows, per AI, the number of projects read and, per group, type, name, `~sobra` tokens per conversation, one line per place (`global` or `projeto <pasta>`, `~tokens`, `desligado`), the usage and the suggestion. With no group: `Nenhuma sobreposição`. It ends by saying that nothing was changed.

## Files

- `specialist-context: src/core/controller/sobreposicao.ts` (new) — pure, runs in the browser: types, `copia`, `versoes`, `parecidos`, `sobra` and `sugestao` (R7 to R10, R12, R14)
- `specialist-context: src/core/node/controller/sobreposicao.ts` (new) — `analisarSobreposicao({ home, env, os, ias, pasta, agora })`: finds projects, calls `createController` per project, computes the SHA-256 and the `mtime` (R3 to R6, R8, R13)
- `specialist-context: src/core/node/controller/uso.ts` (new) — reads `usage.json` by key and day (R11); it is the file that `planned/advisor.md` R11 creates (it comes first); this spec extends it
- [specialist-context controller.ts:159](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L159) — `items`, base of the read (R4)
- `packages/cli/src/commands/overlap.ts` (new) — the command and the text (R1, R2, R14); `packages/cli/src/args.ts:15` — the command; `:93` — `folder` flag (exists for `sandbox`); `:96` — `folder` value; `:103` — command flags; `packages/cli/src/run.ts:55` — dispatch; `packages/cli/src/help.ts:30` — help
- Specs that change together: `core/cli-commands.md` R1, R3, R8 and R14; `manager/usage.md` gains this read in Files. `manager/scan-installed.md` and `core/controller-library.md` do not change.

## Tests

- **Find and compare:** `packages/core/test/sobreposicao.test.ts` (new), in the home of `packages/core/test/fake-home.ts` with extra projects: the same skill on the machine and in 2 projects, with CRLF in one copy, gives a `copia` with `usar-a-global`; without the global one, `subir-para-global`; one changed file gives `versoes` with `maisNovo` (through `utimesSync`) and `diferem`; 201 files give `comparavel: false` (R3 to R9, R12).
- **Similar items and connectors:** the same file — two descriptions with 9 terms and Jaccard 0.6 give `parecidos`; with 7 terms or Jaccard 0.5, they do not; a connector with the same name and `@latest` against a pinned version gives `versoes`; different names and the same command give `parecidos`; an address with `?token=` and `--token=abc` come out clean (R9, R13).
- **Where and per AI:** the same file — a project that does not exist, the home folder, a symbolic link, 201 projects (200 read and `foraDoLimite: 1`), `--folder` instead of the list; `~/.cursor/skills/x` and `~/.claude/skills/x` give a group only in Cursor; an item stashed in the library and the router are not included (R3 to R5).
- **Cost and usage:** the same file — `sobra` with 2 projects and a global one; a disabled item weighs 0; `usos30` with a fake `usage.json`, `null` in Cursor and without the file, and `maisUsado` only with a unique highest; `snapshot` of the home equal before and after, with `fetch` swapped for one that fails (R1, R10, R11).
- **Terminal:** `packages/cli/test/overlap.test.ts` (new), through `main.ts` with a fake `HOME` like `packages/cli/test/controller.test.ts`: exit 0 with findings, `Nenhuma sobreposição`, group order, a missing `--folder` and a positional argument exit with 1, `--all` is refused (R1, R2, R14).

## Known failures

- Nothing compares items today: two items with the same id only get the suffix `#2` ([specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)), and a project item gets the same id in any project ([specialist-context adapter.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/adapter.ts)), which is why the group keeps the project folder separately.
- The manager only sees the global folder: project skills and connectors do not show up (`apps/manager/src/agent/scanner.ts:76`, `manager/scan-installed.md`, Known failures).
- Usage is by name, without place (`apps/manager/src/agent/usage.ts:35`): two copies with the same name cannot be told apart by usage.
- suspected: `sobra` counts both copies with the same name as loaded; if the AI uses only one, it is a ceiling, not the actual spend.
- suspected: `mtime` changes when the folder is copied, so `maisNovo` is a hint, not proof of version.
- suspected: a connector's `descricao` joins command and arguments ([specialist-context adapter.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/adapter.ts)); a secret in a separate argument (`--token abc`) is not seen by R13.
- An agent or command in a subfolder beyond the 4th level is not seen ([specialist-context files.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/files.ts)). Each worktree folder of the same repository counts as a project.
- Outside this spec: applying the consolidation (removing or moving a project folder, with confirmation in the window), a screen in the manager and a tool in the MCP connector. Owner: its own spec.
- Outside this spec: copies across different AIs (each AI needs its own), a plugin skill against a standalone skill, and Cursor and Codex projects that Claude Code never opened (they only get in through the current folder or `--folder`).
