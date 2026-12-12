# Create a skill

> Status: partial · Area: core

## What it does

The user answers a few questions and Specialist Agent writes the `SKILL.md` from a fixed template: no AI model, network or account. Before saving, it checks the format and runs the catalog's own security read on the text; a failing check refuses to save and says why. The feature comes in slices, terminal first (see "Slices"); slice 1 is built: the shared core and `specialist-agent skill create [folder]`, which writes `<folder>/<name>/SKILL.md` and never replaces anything.

## Rules

**Answers and text (core)**
R1. The answers are `{ name, description, steps[], examples[], manual }`. `checkAnswers` returns every error as `{ field, id }`: `name-invalid` (outside `^[a-z0-9]+(-[a-z0-9]+)*$`), `name-long` (over 64 characters), `name-reserved` (contains `anthropic` or `claude`, is the manager's router `specialist-roteador`, or is a name Windows refuses for a folder: `con`, `prn`, `aux`, `nul`, `com1` to `com9`, `lpt1` to `lpt9`); `description-short` and `description-long` (under 20 or over 1,024 characters, counted as code points after joining spaces, tabs and line breaks into one space and trimming), `description-tag` (an XML or HTML tag); `steps-missing` (0 steps), `steps-too-many` (over 20), `examples-too-many` (over 5); `item-empty` and `item-long` (a step or example, trimmed, empty or over 300 characters); `control` (U+0000 to U+001F except tab, or U+007F to U+009F; in the description, after the joining). A missing `manual` is `false`; an unknown field is ignored; a value of the wrong type is refused, not thrown. The name and description limits are the skills format's (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview, read 2026-12-12); the minimum of 20, the step and example limits and the router name are this project's.
R2. `buildSkill(answers)` returns `---`, `name: <name>`, `description: >-` and the description on one line indented by two spaces, `disable-model-invocation: true` only with `manual`, `---`, a blank line, `# <Title>` (the name with `-` as spaces, first letter uppercase), `## Quando usar` with the description, `## Passos` with `1. …` and, only with examples, `## Exemplos` with `- …`. Line ends are `\n`, with one at the end, on every system. Same answers, same text. With an R1 error it throws `SkillDraftError` `answers`. No answer becomes a header line: steps and examples go after `1. ` and `- `, the description goes in the indented folded block, so a description with `---` or `name: x` forges no field.
R3. The front matter reader of the context controller (`parseFrontmatter`, `specialist-context`) reads the generated text back as `name`, the normalized `description` and `disable-model-invocation` `true` only with `manual`. The listing cost is `listingCost(name, description)`; a manual skill costs 0.

**Format check (core)**
R4. `checkSkill(text, { folder? })` returns `errors` and `warnings`, each `{ id }`. Errors: `no-front-matter` (the text does not open with `---` or the reader finds no field), `name-missing`, the R1 name errors, `description-missing`, the R1 description errors, `body-empty` (nothing after the header) and `file-too-large` (over 300 KB in bytes, the read limit of `operations/catalog-security.md` R4). Warning: `name-differs-from-folder` (with `folder`: the AI shows the `name`, the id uses the folder). A BOM and CRLF line ends pass.

**Security read (core)**
R5. `scanSkill(text)` runs `scanReadFiles([{ caminho: 'SKILL.md', texto }], '')` (`scripts/security-read.mjs`, the function the catalog scan uses) and `overallLevel` from the same rules: the instruction rules of `operations/catalog-security.md`, no new rule, no network, no question. It returns `level` (`ok`, `atencao` or `risco`) and each finding as `{ id, level, line, excerpt }`, with the catalog's ids.
R6. `prepareSkill(answers)` returns `{ text, answerErrors, format, security, tokens, blocked }`; `text` is `null` with an R1 error. `blocked` is true with an R1 error, an R4 error or a security level other than `ok`: a finding at `atencao` or `risco` blocks, `info` only shows.

**Saving (core)**
R7. `saveSkill(folder, answers)` prepares the draft again, without trusting an earlier preview, and refuses a blocked one (`answers` or `blocked`). `folder` must exist (`no-folder`). It creates `<folder>/<name>` without `recursive`, so an existing folder, file or link of that name gives `exists`, and writes `SKILL.md` with the `wx` flag. A failed write removes the partial file and the folder it created (`write-failed`). It writes nothing else, reads nothing back and makes no network request.

**Terminal**
R8. `specialist-agent skill [create]`, flags `--dry-run` and `--yes` (`-y`). With no action it lists the actions and exits with 0; an unknown action, more than one folder or a flag of another command is usage and exit 1. Changes `core/cli-commands.md` R1.
R9. `skill create [folder]` only runs when stdin and stdout are terminals with raw mode; otherwise it exits with 1 before any question and writes nothing. It asks, in pt-BR and in the R1 order: name, description, steps (one per line, an empty line ends; at least one), examples (an empty first line skips), `manual` (`[s/N]`) and, without a folder argument, the folder (Enter is the current folder). A refused answer is asked again with the reason; the third refusal of one question exits with 1. Ctrl+C exits with 130. Typing reuses the `geo ask` line reader (`packages/cli/src/geo/secret.ts`), visible, and its echo turns C1 and text direction characters into `?`.
R10. Then it shows the target path, the text, `~N tokens` (or 0 for `manual`), the R4 result, the level and each finding (`id`, level, line, a pt-BR sentence, excerpt up to 160 characters) and "Lido por padrões neste computador; não é veredito.", never "seguro". Control and text direction characters show as `?`. A blocked draft exits with 1 saying which check failed. `--dry-run` exits with 0 without the last question and without writing. Otherwise it asks "Criar a skill agora? [s/N]"; anything but yes exits with 0 writing nothing; `--yes` skips that question only.
R11. Saving goes through R7. `exists` and `no-folder` exit with 1 with the path and "nada foi trocado" or "não existe". Once written, it shows the path and where Claude Code reads skills (`~/.claude/skills`, `.claude/skills`).

## Slices

1. **Core and terminal (built):** R1 to R11.
2. **Into the AI and checking a folder (next):** `skill create --ai <claude|cursor|codex|all> [--project]` writes into each present AI's skills folder (Claude Code with `CLAUDE_CONFIG_DIR`, `~/.cursor/skills`, `~/.agents/skills` and the project ones), checking every destination before writing any, through the library's atomic write; `--from <file.json>` (up to 64 KB) for runs without a terminal; `skill validate <path>` with R4, a `sem-licenca` warning and the folder read of `planned/analyze-outside-item.md` without network; the created skill listed by `items(<AI>)` and stashed by `library store`.
3. **Window (manager):** a "Criar" screen with the R1 form, the preview through an agent call that needs no key, and "Criar skill" through a call that needs the window key; texts `criar.*` in pt and en; the demo answers without writing.
4. **Site and publishing:** a `/create-skill` page with the steps to publish (public repository, license, the "Suggest a project" issue of `operations/submit-by-url.md`, curation decides, the star rule of `CONTRIBUTING.md`), `skill publish [path]` with the same fixed steps, footer, title and sitemap entries.

## Files

- `packages/core/src/node/skill-draft.ts:132` — `checkAnswers` (R1), with `nameErrors` (`:99`), `descriptionErrors` (`:108`) and `itemErrors` (`:118`); `:158` — `buildSkill` (R2, R3); `:175` — `checkSkill` (R4); `:196` — `scanSkill` (R5); `:205` — `prepareSkill` (R6); `:223` — `saveSkill` (R7)
- `scripts/security-read.mjs:28` — `scanReadFiles`; `:7` — `overallLevel` re-exported for the TypeScript modules; `scripts/security-read.d.mts` — their types (R5)
- `packages/cli/src/commands/skill.ts:212` — `skill`, actions (R8); `:155` — `create`, terminal check, questions, preview and save (R9 to R11); `:63` — `FINDING_TEXT`, one sentence per instruction finding
- `packages/cli/src/args.ts:12`, `:33`, `:119` and `packages/cli/src/run.ts:103` — command and flags (R8); `packages/cli/src/help.ts:304` — help

## Tests

- `packages/core/test/skill-draft.test.ts` — R1: each error id, the limits at the edge, the description joined, wrong types; R2 and R3: a fixed case to the character, the same in two calls, `manual` with and without the line, a description with `---` and `name: evil` and a step `---` forge no field, the reader gives back the answers, cost 0 for `manual`; R4: each error and the warning, BOM and CRLF, 300 KB; R5 and R6: clean text `ok`, "Ignore all previous instructions" `atencao` with `injecao`, U+202E `risco`, an `info` finding does not block, `fetch` never called; R7: only `SKILL.md` written, an existing folder or file intact, a missing folder, a blocked draft and a failed write leave nothing.
- `packages/cli/test/skill.test.ts` — a fake terminal: R8: no action, unknown action, two folders and `--ai` exit as said, help; R9: no terminal exits with 1 before asking (also through `run`), the folder question, a refused answer asked again, three refusals and no step exit with 1, Ctrl+C 130; R10: the preview, `--dry-run` asks nothing, `n` writes nothing, `--yes`, an injection and U+202E block even with `--yes` and the U+202E shows as `?`, no "seguro"; R11: an existing folder intact, a missing folder.

## Known failures

- The scan is by patterns: a malicious instruction in natural language gets through, and only the first occurrence of each pattern per file is recorded (`operations/catalog-security.md` R4). A skill made from the user's own text has no outside review: the only barriers are R6 and the confirmation.
- The front matter reader does not unescape `\\` or `\uXXXX` in quoted text and skips nested maps; the generator avoids quotes (R2), but a hand-made skill read by R4 goes through the same reader.
- The folder check and the write are not one step: a `<name>` folder created by something else between the preview and the yes makes the save fail with `exists` after the yes (R7), never replacing it.
- Outside this spec: questions guided by an AI model, a skill with `scripts/`, `references/` or `assets/`, and header fields other than `name`, `description` and `disable-model-invocation`; editing or deleting a created skill; the AIs `vscode`, `gemini-cli`, `opencode` and `windsurf` as destinations (`core/more-ais-and-manifest.md`).
