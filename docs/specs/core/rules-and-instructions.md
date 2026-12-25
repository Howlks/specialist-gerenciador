# Rules and instruction files

> Status: ready · Area: core

## What it does

The user sees, measures and controls what the AIs read as instructions: `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, the `.claude/rules` and `.cursor/rules` rules, and the `GEMINI.md`, `copilot-instructions.md` and `.windsurfrules` of the AIs that read them, and the files no AI present reads. `specialist-agent rules` lists them with the token cost; a user rule goes to the library and is turned on by profile; `rules unify` creates a `CLAUDE.md` that reads `AGENTS.md`; `rules install` puts a Markdown file of the user's as a rule of each AI, and `rules remove` takes it out. In a file that already exists only the part between our marks is written or removed, and a file that could not be read is never moved or replaced. Installing a rule from the catalog is `rules-in-catalog.md`.

## Rules

**See**
R1. `specialist-agent rules` (no action, or `list`) shows, per present AI (or the one from `--ai`), the `instructions` and `rule` items, the stored ones too, from the most tokens to the least and, on a tie, by id. Columns: tokens, kind, item and state: `ligado` (on), `biblioteca` (library), `projeto` (project), `sempre` (always), `sob demanda` (on demand, cost 0), `desligado` (off) and `ilegível` (unreadable, R8). A stored item shows its cost in parentheses. It only reads, makes no network request and exits with 0, even with an unreadable item, no AI present or an invalid team policy, which it does not read.
R2. Under each AI: the sum of the tokens of what always loads; one indented line per import (R5), with its tokens, `faltando` (missing) or `ilegível`; and, for a Codex or Antigravity file over the limit of R6, the warning that the AI reads only the beginning. A last list has the instruction files found that none of the AIs shown reads: `AGENTS.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.windsurfrules` and `.clinerules` of the project and `~/.gemini/GEMINI.md`. An AI added to `AIS` that reads one of them takes it out of that list by itself.
R3. Actions: `list`, `install <file.md>` or `install <id>` (`rules-in-catalog.md`), `remove <name>` and `unify`; any other, a missing or extra word, or a flag the action does not take is a usage error with exit 1. Flags: `--ai` in `list`; `--yes` and `--dry-run` in `unify`; `--ai`, `--project`, `--yes` and `--dry-run` in `install` and `remove`; `--update` and `--advanced` in `install` of a catalog rule.

**Measure**
R4. Claude Code reads `.md` rules, also in subfolders, from `~/.claude/rules` and from the project's `.claude/rules`. Item `rule`, id `claude:rule:<path without .md, with ":" for the subfolders>`, description from the front matter or the first line. Cost: the text without the front matter; 0 with `paths` in it, because it loads only when a matching file is opened.
R5. `@path` in a Claude Code instruction file, after a space or at the start of a line, outside code and outside a block HTML comment, is an import: relative to the file that has it, `~/` is the home folder, `\ ` is a space; a quoted path or one with another backslash is not one. Four hops at most, each file once per item, a cycle ends. The item's tokens add each import's text; a missing or unreadable one adds 0. A name such as `@types/node` that is not a file is not reported as missing. Comments that Claude Code strips do not count.
R6. The limits are the library's, per file: 32,768 UTF-8 bytes in Codex and 24,000 in Antigravity; `rules` says when the file is over it.
R7. Cursor: `.cursorrules` of the project root is an `instructions` item of the project, never managed, with a reason that says it is the old format.
R8. An instruction file, rule or import that exists and cannot be read (no permission, a folder in its place, not UTF-8) is an item with 0 tokens, not manageable, with the reason. A missing or blank one has no item. For the five AIs of the library's table, the files looked at are in `INSTRUCTION_FILES`.
R9. Claude Code's project instructions are read as version 2.1.277 or newer does: `CLAUDE.md`, `.claude/CLAUDE.md` and `CLAUDE.local.md` of the project and of the folders above it, except the root of the disk; `AGENTS.md` and `.claude/AGENTS.md` of the same folders only when none of those exists. The "Project instructions" setting in the user's `settings.json` is followed: both, only `CLAUDE.md`, or none. A file above the project is named by its relative path.

**Store and turn on by profile**
R10. The user rules in files are manageable: Claude Code's, Antigravity's (`~/.gemini/config/rules`) and Windsurf's (`~/.devin/rules`). Instructions, `.cursorrules`, a project rule and an unreadable item never go to the library: `library store` gives an error with the reason. Cursor and Codex have no user rule in a file.
R11. The user rule uses `library store|return <id>` and `profile`. A profile stores the rule it does not want and that costs more than 0; a rule that costs 0 stays. A stored rule is still found by `find_skills` and read by `load_skill`. The result of a change with a rule asks for a new session.

**Unify**
R12. `rules unify` looks at the current folder. With an `AGENTS.md` with text and no `CLAUDE.md` or `.claude/CLAUDE.md`, it creates `CLAUDE.md` with `@AGENTS.md`. If one exists, nothing changes and it exits with 0: it says that file already reads `AGENTS.md`, or gives the line to add by hand. Without a readable `AGENTS.md` it exits with 1. It says that a recent Claude Code already reads `AGENTS.md` by itself, and when the file is still useful.
R13. It shows the path and the content, then asks `[s/N]`; `--yes` skips the question, `--dry-run` only shows, and with no terminal and no `--yes` it exits with 1. The write fails if anything showed up at the target in the meantime, and what is there stays.

**Install and remove**
R14. The rule is a local UTF-8 file of up to 64 KB, with text. Its name is the file name without `.md` or `.mdc` and follows the id format of the catalog; a name of the program's is refused. Its front matter is left out, because each AI has its own. Refused, with nothing written: a field that limits the rule to some files or moments, not to every file (`paths`, `globs`, `applyTo`, `alwaysApply: false`, a `trigger` other than `always_on`), a known secret, and text with our marks.
R15. Where it goes, from each AI's official documentation (addresses in the code, read on 2026-12-25):

| AI | User | Project (`--project`, the current folder) |
|---|---|---|
| Claude Code | `rules/<name>.md` in its folder | `.claude/rules/<name>.md` |
| Cursor | none: they are in its settings | `.cursor/rules/<name>.mdc`, always applied |
| Codex | `AGENTS.override.md` in its folder when it has text, else `AGENTS.md` | the same choice in the project |
| Antigravity | `~/.gemini/config/rules/<name>.md`, always on | `.agents/rules/<name>.md` |
| Windsurf | `~/.devin/rules/<name>.md`, always on | `.devin/rules/<name>.md` |
| VS Code | `~/.copilot/copilot-instructions.md` | `.github/copilot-instructions.md` |
| Gemini CLI | `~/.gemini/GEMINI.md`, or the name in its settings | `GEMINI.md` |
| OpenCode | `AGENTS.md` in its config folder | `AGENTS.md` |

An AI can be chosen once the library has it (`AIS`); the other rows wait for it. A test fails when the library has an AI without a row.
R16. The rule is written between two marks, HTML comments with its name; the first has a fingerprint of the text, the line breaks added before it and whether the file was created for it. A new file has only the front matter the AI needs and that block. In a shared file (Codex, VS Code, Gemini CLI, OpenCode) the block goes at the end, with the file's own line breaks. Installing again with another text replaces only the block; with the same text, it says so and exits with 0.
R17. `remove` takes out the block and the line breaks that came with it: the user's text comes back byte for byte. A file created for the rule is deleted when nothing else is in it. `remove --undo` brings it back (`cli-update-and-list.md` R12), from the copy of R20.
R18. It stops, exits with 1 and writes in no AI, when in any of them the file exists and did not come from this command, the block was changed by hand, its marks are incomplete or repeated, the file is a link or unreadable, or a folder of the project leads out of it. The same for an AI that is not on the computer, for Cursor without `--project` and for a Claude Code rule stored in the library (it gives the `library return`). With `--ai all`, an AI with no such file, or without the rule to remove, only stays out.
R19. Before the change, the plan: tokens per conversation, each AI, its file, what happens to it, the whole text, and warnings when the file ends up over what the AI reads (Codex 32,768 bytes, Antigravity 24,000), when a new file hides another (OpenCode stops reading `CLAUDE.md`) and when other AIs read the same `AGENTS.md`. Confirmation as in R13. Without `--ai`, the AI is Claude Code, as in `install`.
R20. A file that exists is copied first to `~/.specialist-agent/removed/<ai>/rules/`, never over another copy; without the copy nothing is written. The file is read again before the write: if it changed after the plan, it stays as it is and the command exits with 1.
R21. The team policy applies (`team-policy.md` R21).

## Files

- `packages/core/src/node/instructions.ts` — reading, imports, `withInstructions` (what the library's inventory gains), `readInstructions` (the view) and `planUnify`/`writeUnify`; the manager's window shows them (`manager/rules-and-overlap.md`)
- `packages/core/src/node/context-controller.ts` — the inventory of each AI goes through `withInstructions`; a changed rule asks for a new session (R11)
- `packages/cli/src/commands/rules.ts` — the command; `packages/cli/src/help-tools.ts` — its help
- `packages/core/src/node/rules-install.ts` — the file, the table of the AIs, the plans, the write (R14 to R20) and `installedRules`, what this program put in each AI, which the manager's window lists (`manager/rules-and-overlap.md` R12); `packages/cli/src/commands/rules-install.ts` — `install` and `remove` in the terminal (R18 to R21)

## Tests

- `packages/core/test/instructions.test.ts` — imports, hops, cycle and comments; rules with and without `paths`; the choice between `CLAUDE.md` and `AGENTS.md`; unreadable files; `.cursorrules`, the Codex warning and the other tools' files; a rule stored and returned byte for byte, found and loaded meanwhile, and left alone by a profile when it costs 0; `unify` with a file that shows up in the middle
- `packages/cli/test/rules.test.ts` — the real program: the list in both languages, the same list with an invalid policy, exit codes, flags, and `unify` with yes, no, `--dry-run` and an existing file; `install` and `remove` in every AI, a stored rule and the policy (R18 to R21)
- `packages/core/test/rules-install.test.ts` — each refusal of the file, the place in each AI, the user's text back byte for byte, an update between two texts, each stop, a file that changes after the plan, the copies, a link out of the project and the way back (R14 to R20)

## Known failures

- `rules install` was tested on fake home folders, not in a session of each AI. An AI that reads the rules of another gets the rule twice with `--ai all --project` (Cursor also reads `AGENTS.md`): the plan warns.
- VS Code: the editor reads the user's file in sessions of the Copilot harness, by its documentation; the deprecated "Local" ones do not, and the plan says so. Checked in the Copilot CLI (`operations/real-apps-check.md`), not in the editor.
- `GEMINI_CLI_HOME`, `COPILOT_HOME`, `OPENCODE_CONFIG_DIR` and `XDG_CONFIG_HOME` are followed; other ways to move those folders are not.
- Claude Code's `claudeMdExcludes`, managed instruction files and the approval it asks for before following an import outside the project are not read: those files count as loaded.
- Gemini CLI: the `@` imports of `GEMINI.md` are not in its cost, and a file that cannot be read under another `context.fileName` is not listed.
- Codex: the library cuts each file, not the sum; the `AGENTS.md` files between the repository root and the folder opened are not read.
- Cursor's user rules live in its settings database and are not read. A nested `AGENTS.md` (Cursor) or `CLAUDE.md` (Claude Code) in a subfolder loads on demand and is not listed.
- suspected: Cursor's current documentation no longer mentions `.cursorrules`; the file still counts as loaded.
- The rules were checked against the official documentation on 2026-12-24 (`https://code.claude.com/docs/en/memory`), not on an installed Claude Code.
