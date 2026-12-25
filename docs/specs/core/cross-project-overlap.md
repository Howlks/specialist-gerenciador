# Cross-project overlap

> Status: ready · Area: core

## What it does

`specialist-agent overlap` reads each AI's global folder and the computer's projects and shows three things: the same skill, agent, command or connector copied into several places, different versions of the same item, and items with different names that seem to do the same thing. Each group shows the tokens left over per conversation, the uses of the last 30 days and a suggestion of how to keep just one. It only reads and suggests: it changes no folder.

## Rules

**The command**
R1. `overlap` accepts `--ai` (an id from `AIS`, or `all`; without it, the present AIs) and `--folder <path>`. It takes no positional argument and no other flag. It writes nothing, makes no network request, does not ask and exits with 0 even with findings. A `--folder` that is not a folder exits with 1.
R2. With no AI present it says so and exits with 0.

**Where it looks**
R3. Projects, in order and without repeating: the current folder and the `projects` keys of `.claude.json` (it respects `CLAUDE_CONFIG_DIR`) that are folders. With `--folder`, only that folder and its direct subfolders, except the ones starting with `.` and `node_modules`. The home folder is never a project. At most 200: the rest is left out and the terminal says how many. A project with no folder starting with `.` (other than `.git` and the like), no `.mcp.json`, no `opencode.json` and no local server in `.claude.json` is counted and not opened.
R4. Each project goes through each AI's inventory and only its project items are included; the global ones come from a read without a project. Kinds: skill, agent, command and connector, on or off. Left out: what is in the library, plugins, rules, instructions and the manager's own router and connector.
R5. The analysis is per AI: items of different AIs never form a group. Two items with the same real path (a link, a project that is the global folder itself) count once.

**Comparing**
R6. The content becomes a SHA-256. Skill: the folder's files by relative path, except names starting with `.` and `node_modules`. Agent and command: the file. Connector: the command, its arguments and the address; `env` and `headers` are never read. A text file counts without BOM and with CRLF equal to LF. A skill with more than 200 files, more than 5 MiB, a link inside or a file that cannot be read is not comparable.
R7. `copy`: same kind and name (case-insensitive) in 2 places or more, all comparable and equal.
R8. `versions`: same kind and name, with different content or some not comparable. The newest is the one whose newest file is the most recent (tie: the first by path; none for a connector). Each other place lists the files missing on one side or different from the newest.
R9. `similar`: different names, each description with 8 terms or more, and 60% or more of the terms in common (Jaccard). For a connector: the same command or address. The group is the set linked by these pairs, with every item of those names; its similarity is the lowest between two of them.

**Cost and usage**
R10. The global conversation loads the global items that are on; a project's conversation, those plus the project's. A group's leftover is the largest, among these conversations, of the sum of its items minus the most expensive one.
R11. The uses add up the last 30 local days of `~/.specialist-agent/usage.json` (`manager/usage.md` R5), by name. Only Claude Code has usage; without a readable index there is none. The command does not reindex.

**Suggesting**
R12. `copy` in the global folder and in projects: use the global one and delete the project copies, listing the folders. Only in projects: move one to the global folder. Only global: keep one, with the `library store` command when another one stays on. `versions`: pick one. `similar`: check whether they do the same, naming the most used when it is the only one with the most uses. No suggestion has a command that changes a project folder.
R13. The report never carries `env`, `headers`, or a secret in a connector's description: it goes through the library's mask.
R14. Groups by larger leftover, then `copy`, `versions`, `similar`, then name. The end of the output says nothing was changed.

**Team policy**
R15. An item the team policy requires (`team-policy.md`) is never suggested to delete or store: its group says the policy requires it, and only a name the policy does not require may leave. The machine's file counts everywhere; a project's file, for its own items and the global ones; the open project's also with `--folder`. An item required and refused at once may leave. An invalid policy does not stop the command: it names the file, warns before anything is taken out and gives no `library store` command.

## Files

- `packages/core/src/overlap.ts` — pure, runs in the browser: the comparison, the leftover and the suggestions (R7 to R10, R12, R14, R15)
- `packages/core/src/node/overlap.ts` — `analyzeOverlap`: projects, items, hashes and usage (R3 to R6, R11, R13, R15); the manager's window shows it (`manager/rules-and-overlap.md`)
- `packages/cli/src/commands/overlap.ts` — the command and its texts; `packages/cli/src/help-tools.ts` — its help

## Tests

- `packages/core/test/overlap.test.ts` — the three groups and their limits, the leftover, what each suggestion says; a fake computer with copies (one with CRLF), versions, connectors with a token in the address, a link, the limits of projects and of files, and the usage; what the machine and another project require, and an invalid policy (R15); no write, no network and no secret in the report
- `packages/cli/test/overlap.test.ts` — the real program: the text, both languages, the order, the exit codes and the policy

## Known failures

- Usage is by name, without place: two copies with the same name cannot be told apart by usage.
- suspected: the leftover counts both copies with the same name as loaded; if the AI uses only one, it is a ceiling.
- suspected: the date of a file changes when the folder is copied, so "newest" is a hint, not proof of version.
- Each worktree folder of the same repository counts as a project.
- Projects that only Cursor, Codex or another AI opened get in only through the current folder or `--folder`.
- Outside this spec: applying the suggestion for the user (the window only stores one item in the library), a tool in the MCP connector, copies across different AIs (each AI needs its own) and a plugin's skill against a standalone one.
