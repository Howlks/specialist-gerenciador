# Install a rule from the catalog

> Status: planned · Area: core

## What it does

`specialist-agent rules install` puts a catalog rule in place, showing the whole text before writing. It adds the action to `core/rules-and-instructions.md`, which already lists, measures, stores and unifies. The catalog has no rule item today, so there is nothing to install until the curation brings the first one.

## Rules

R0. New action `install <id>` of `rules`, with the flags `--ai`, `--yes`, `--dry-run`, `--update`, `--advanced` and `--project`. Changes `core/rules-and-instructions.md` R3 and `core/cli-commands.md` R1 and R14.
R1. The catalog gets the type `regra` ("Regra") in `kinds` and `i: { t: 'regra', arq }`: `arq` is a path inside `repo`, `^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}\.(md|mdc)$`, with no `..` or `//`. `kind` `regra` requires `i.t` `regra`, and the other way around. The core and `scripts/validate.mjs` reject what does not comply. The `regra` type gets its text in `KIND_GUIDE`, in the core (`core/item-guide.md` R1; its test rejects a kind without one). Changes `core/catalog-format.md` R2, R7 and R12.
R2. The plan of a `regra` item is `manual`, with one `msg` step that says `specialist-agent rules install <id>`; no step changes the disk. `install <id>`, the manager and `open_in_app` only show the command. `recommend` (`core/advisor.md` R6) does not carry `regra` in `instalar`. Changes `core/install-plan.md` R4.
R3. `rules install <id>`: with no id, or with more than one, it is a usage error; an id that is not a `regra` item of the loaded catalog exits with 1 (of another type, it points to `install`; unknown, it suggests `--update`). The AI comes from `arq`: `.md` is `claude`, `.mdc` is `cursor`; `--ai` of another AI is a usage error. Target: Claude Code `<pasta da IA>/rules/<id>.md`, or with `--project` `.claude/rules/<id>.md`; Cursor the project's `.cursor/rules/<id>.mdc`. The project is the current folder.
R4. It only installs with a `security.commit` of 40 lowercase hex and with the `conteudo` check of `security.checks` other than `null`; else it exits with 1 naming the missing one. It downloads with one `GET` of `https://raw.githubusercontent.com/<repo>/<security.commit>/<arq>`, without following redirects, within 20 s. Network error, status other than 200, more than 65536 bytes, a null byte or text that is not UTF-8: it exits with 1 and nothing is written. Nothing is read from another address.
R5. A `blocked` item (`planned/security-phase-2.md` R13) exits with 1 without downloading. Advanced use (`isAdvancedItem`, every `risk` included): the warning comes before the question and `--yes` without `--advanced` exits with 1, like `core/cli-install.md` R8. The `warning` seal is printed in the preview.
R6. The preview comes before the question: id, AI, target with `~`, seal, the tokens with `~` (count from `core/rules-and-instructions.md` R4 or `custoRegra`, over the downloaded text) and the whole text. Then `[s/N]`: any answer other than yes exits with 0 and nothing changes; `--yes` skips the question; `--dry-run` downloads, shows and exits with 0 without writing; with no terminal and no `--yes`, it exits with 1 and nothing changes. It does not talk to the agent or the window.
R7. It writes, creating the missing folder, and writes the file only if the target does not exist: temporary `<arquivo>.<pid>.sa-tmp` and `linkSync`, which fails if the target shows up in the middle; the temporary file is removed on any failure. A target that exists (file, folder or shortcut, readable or not): with text equal to the downloaded one, it says `já instalada` and exits with 0; different or unreadable, it exits with 1 and what exists stays the same, byte for byte.
R8. After writing, `items` finds the file with `catalogo` equal to the id (the file name is the id, [specialist-context controller.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts)). The output says it applies in a new session and, for the user's Claude Code, that `library store <id>` removes it from the context.
R9. The build writes `tok` on the `regra` item: the count from `core/rules-and-instructions.md` R4 (or `custoRegra`) over the `arq` at `security.commit`, read from the clone in `scripts/security.mjs:99`, in the step of `core/catalog-format.md` R21. The scan always reads the `arq`, even outside the `INSTRUCTIONS` pattern, and `shouldScan` includes `regra`. No clone, no `tok`.

## Files

- `packages/core/src/catalog.ts` — `INSTALL_TYPES` and the check of `regra`; `packages/core/src/types.ts` — `InstallType` and `arq`; `packages/core/src/plan.ts` — `isManual` and the `msg` step (R1, R2)
- `packages/core/src/node/instructions.ts` — download, target, preview and write; `packages/cli/src/commands/rules.ts` — the action (R3 to R8)
- `scripts/validate.mjs`, `scripts/security-rules.mjs`, `scripts/security.mjs` and `data/catalog.json` — the kind, the scan of the `arq` and its `tok` (R1, R9)

## Tests

- `packages/core/test/core.test.ts` — a valid `regra` and each rejection of `arq`; the `manual` plan (R1, R2)
- `packages/cli/test/rules.test.ts` — replaced `fetch`: no commit, `conteudo` `null`, `blocked`, `risk` without `--advanced`, 404, redirect, 65537 bytes, a null byte and invalid UTF-8 exit with 1 and the home stays the same; "no" and `--dry-run` do not write; an equal target gives 0; a different or unreadable one gives 1 (R3 to R8)
- `tests/test-security.mjs` — an `arq` outside the pattern is read and gives `tok` (R9)

## Known failures

- Depends on `core/catalog-format.md` R21 (`tok`) and on a first `regra` item in the catalog.
- Outside this spec: installing a rule from the window and from the connector (R2 only shows the command), and rules of the AIs that keep them elsewhere.
