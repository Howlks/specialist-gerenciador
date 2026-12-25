# Rules in the catalog

> Status: ready · Area: core, operations and site

## What it does

The catalog has rules as an item type: a short text the AI reads in every conversation, such as "change only what was asked". `specialist-agent rules install <id>` downloads the exact text curation read, shows where it comes from and all of it, asks, and puts it in the AI's rules with the same code that installs a local file (`rules-and-instructions.md` R14 to R21). The first items are five rules of two repositories with an open license.

## Rules

R1. `kinds` has the key `rule` ("Regra", "Rule"). Its install is `i: { t: 'rulefile', file, commit, sha256 }` and nothing else: `file` is a `.md` or `.mdc` path of `repo` with no empty, `.` or `..` part, `commit` has 40 lowercase hex and `sha256` is the hash of the file's bytes at that commit. The kind and the install go together, and two items never share a file. A new text is a new `commit` and `sha256`, which only curation writes, after reading it.
R2. The plan is `manual`, with one message that gives `npx specialist-agent rules install <id>`, with `--ai` for another AI and `--project` for Cursor. No step touches the disk: `install <id>` or a pack in the terminal, the scripts of the site and `install_plan` only show the command. That is the core's plan. The manager plans each rule itself and writes it with the rest: one alone in its own window (`manager/rules-and-overlap.md` R12), several items in the install plan (`manager/install-plan-and-advanced-use.md` R25). `open_in_app` with only rules sends nothing and answers with it. `recommend` leaves rules out, and the private catalog refuses them.
R3. `rules install <id>`: a word that ends in `.md` or `.mdc`, or that has a slash, is a file; any other is an id. An unknown id exits with 1 and suggests one, and `--update`; an item of another kind exits with 1 and points to `install`. The name of the rule is the id. The policy judges the item with its owner (`team-policy.md` R18).
R4. It installs only when curation did not block the item and `security.commit` is `i.commit` with the code read (`ruleStop`); both are checked before any request, and so is the policy. The download is one `GET` of `https://raw.githubusercontent.com/<repo>/<commit>/<file>`, with no redirect, in up to 20 s, asked again only for a hiccup of the server ([download-retry.md](download-retry.md)). An answer other than 200, more than 64 KB, bytes that do not give `sha256`, or text that is not UTF-8 exits with 1. Nothing is written, not even with `--dry-run`, before the confirmation. Then the text passes the checks of a local file.
R5. The plan shows the name, the id, the address of the file at its commit, the license and the seal in the words of the site (`site/security-and-seals.md` R3), before what `rules-and-instructions.md` R19 shows. A character that moves the cursor, reverses the line or is invisible shows as `<U+XXXX>`. Advanced use and the `risk` seal need `--advanced` next to `--yes`, with the warning before the question. After installing for the user's Claude Code it gives `library store <id>`.
R6. The daily security read reads each rule on its own, as an instruction, at `i.commit` and wherever it is, and records `rules: { <file>: { commit, sha256, findings } }` in the repository's record. The seal answers only for that text, not for the rest of the repository: with another commit or hash in the record, the code counts as not read. Another list of rules, or another commit, means another reading at the same HEAD.
R7. `tok` is the estimate of the rule's text without its front matter, from the same reading (`tokens.rules`).
R8. A front matter pattern that is every file (`*`, `**`, `**/*`), or `alwaysApply: true`, is a rule that always applies: a local file with it is taken too.

## Files

- `packages/core/src/catalog.ts` — `ruleFileProblem`, `ruleKindProblem`, also used by `scripts/validate.mjs` (R1); `packages/core/src/pinning.ts` — `pinnedCommit`
- `packages/core/src/plan.ts` — `ruleCommand` and the `rulefile` case; `packages/core/src/web-install.ts` — the row of the site (R2)
- `packages/core/src/node/rule-source.ts` — `ruleStop`, `downloadRule` (R4); `packages/core/src/node/rules-install.ts` — `parseRule`, `scopedBy` (R8)
- `packages/cli/src/commands/rules-install.ts` — `catalogRule`, `showSource` (R3 to R5); `packages/cli/src/mcp/tools.ts` — `howToInstall` (R2)
- `scripts/security.mjs`, `scripts/security-rules.mjs` — the reading, `ruleContent`; `scripts/public-catalog.mjs` — the seal (R6, R7)
- `data/catalog.json` — `rule-focused-changes`, `rule-comments-why`, `rule-clean-output`, `rule-test-practices`, `rule-secure-code`

## Tests

- `packages/core/test/rules-in-catalog.test.ts` — each refusal of the format, the plan, the paths of the site, the patterns, and the download with a replaced `fetch` (R1, R2, R4, R7, R8)
- `packages/cli/test/rules.test.ts` — the plan, the file equal to a local one, each refusal with the home as it was, advanced use, the policy before the download (R3 to R5); `packages/cli/test/english.test.ts` — the texts
- `tests/test-security.mjs` — a local repository whose newest text is another one (R6, R7)

## Known failures

- A rule does not update by itself: with a new commit in the catalog, `rules install <id>` again replaces the text.
- `rules list` does not say which catalog item a rule came from, and a rule written into a shared file (Codex, VS Code, Gemini CLI, OpenCode) is not an item of the inventory.