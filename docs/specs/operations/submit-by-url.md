# Community submission by repository URL

> Status: ready · Area: operations

## What it does

The user pastes the address of a GitHub repository in the "Suggest a project · Sugerir um projeto" form. An Action reads the repository without running anything, lists the skills, agents, commands, connectors and plugins it brings, runs the security scan and comments a draft card on the issue. Only curation decides whether the project goes into the catalog. Pack submission by `SA-` code does not change.

## Rules

**Address**
R1. The Action reads only the text under the `### Repository · Repositório` heading of the issue body (the field label in `.github/ISSUE_TEMPLATE/suggest-project.yml:9`), or under `### Repositório`, the heading of the issues opened before the form became English first (`operations/github-surfaces.md` R5), up to the next `###`. An issue without either heading, like "Weekly candidates" (`curation-and-discovery.md` R14), gets no comment. Changes `curation-and-discovery.md` R19.
R2. Accepted address: `https://github.com/<dono>/<repo>`, with optional `.git` and trailing `/`. `dono` matches `^[A-Za-z0-9-]{1,39}$`; `repo` matches `^[\w.-]{1,100}$` and is not `.` or `..`. Another host (also `github.com.outro.example`), `http`, user or port, `www`, a path after the repository (`/tree/main/x`), `?`, `#` and spaces are rejected. The comment states the accepted format and does not repeat what came in the issue.
R3. A repository already in `data/catalog.json` (`repo` case-insensitive, like `scripts/discover.mjs:103`) or in `data/ignored.json` is not cloned. The comment gives the item's `id`, or "já avaliado e fora do catálogo". The old address of a renamed or transferred repository is read once, and when GitHub's current name (R5) is in one of the two lists the comment is the same, with no card.

**Reading**
R4. The reading follows `catalog-security.md` R4 (shallow clone without checkout, files up to 300 KB, at most 1,500, 180 s), but the commit is the clone's own `HEAD` (`git rev-parse HEAD`, 40 hex). Nothing from the repository runs or is installed, and the temporary folder is deleted at the end. A clone that fails (does not exist, is private or took more than 180 s) gives the comment "não deu para ler", with no retry. With more than 1,500 files of interest, the comment says how many were read and how many there were.
R5. The GitHub facts come from a GraphQL query (`stars`, `license`, `push`, `archived`) and from the `contributors` count (like `scripts/update.mjs:113`). Without `GITHUB_TOKEN` or on error, the field comes out "não conferido" and the reading goes on.

**Components**
R6. Outside the `IGNORE` folders (`scripts/security-rules.mjs:154`), detection lists by path: skill (each `SKILL.md`, with the folder name; at the root, the repository name); agent (`agents/<nome>.md`); command (`commands/<nome>.md`); connector (each `mcpServers` key in `.mcp.json` or in `.claude-plugin/plugin.json`); plugin (each `.claude-plugin/plugin.json` and each `plugins` entry in the root `.claude-plugin/marketplace.json`, by `name`). A marketplace entry whose `source` is not a folder of the repository itself comes out as "fora deste repositório" and is not read.
R7. A name outside `^[A-Za-z0-9][\w.:-]{0,63}$` comes out as `(nome fora do padrão)`. A list with more than 50 names shows 50 and "e mais N".
R8. With no component, no scan result is used and no package is asked: the comment carries only the facts (R5), says "nenhum componente detectado" and leaves the type to curation.

**Security**
R9. With a component, it runs the build's scan over what was read, without writing: `scanFile` and `hookFindings` (`catalog-security.md` R7 to R9), the packages checked in the registry and in OSV (R10 to R12 there; `SA_NO_NET=1` skips) and `buildSecurity` with the draft (R11), the facts (R5) and `curation.starThreshold`. The result is the `security` of `catalog-format.md` R5: `nivel` and the 8 `checks`. No rule there changes.
R10. The comment shows the `level`, the `checks` (`ok`, `não` or `não conferido`) by their names in both languages (`CHECK_NAMES`) and up to 12 findings, each with its name in both languages (`FINDING_NAMES`), `id`, `level` and `file:linha` or `package`, never the `trecho`. It says "lido por padrões no commit <7 primeiros hex>; não é veredito" and does not use "seguro". With `risk`, it warns that the item only goes in as advanced use (`catalog-security.md` R14).

**The card**
R11. The draft, in a JSON code block, has only what the repository proves: `repo` (GitHub's `full_name`); `id` (repository name in lowercase, anything that is not `[a-z0-9._-]` becomes `-`, up to 64; empty if `validateId` rejects it or if an item or pack already has it); `kind` (`plugin` if there is a plugin, otherwise `skill`, otherwise `mcp`, otherwise empty); `env` (`["ccpc"]` with `kind`, otherwise `[]`); `i`, only when the root `.claude-plugin/marketplace.json` has a single plugin, from a local folder, and both `name` values match `^[a-z0-9][a-z0-9._-]*$`: `claude plugin marketplace add <repo>` and `claude plugin install <plugin>@<marketplace>`. The comment lists what curation fills in: `name`, `cats`, `sub`, `what`, `lvl` and `run` (`catalog-format.md` R2 and R3).
R12. Repository text (README, plugin or GitHub `description`, `trecho`) never goes into the comment. A path with a character outside `[\w ./@()+~-]` comes out as `(caminho fora do padrão)`.

**Comment and Action**
R13. One comment per issue, from `github-actions[bot]`, with the marker `<!-- proposta-de-ficha -->` on the first line. A new reading edits that comment and does not create another. Fixed text, English first and Portuguese after (`AGENTS.md`), with the date (`AAAA-MM-DD`), the commit read and the notice "Rascunho: quem decide é a curadoria."
R14. The proposal does not write to `data/`, does not change labels, does not open a pull request, does not close the issue and does not keep the submitter's data outside the issue. The `i` command only shows as text: nothing is installed. Going into the catalog follows `curation-and-discovery.md` R16 and R17, through a commit by a person. The reading does not go to `data/security.json`: the item only enters the daily round after it goes into the catalog.
R15. `.github/workflows/propor-projeto.yml` runs on `issues` (`opened`, `edited`, and `labeled` when the label added is `curation` or `curadoria`) and on "Run workflow" with the issue number. The issue needs the `curation` label (or `curadoria`, its name before the rename). The issue event only runs with `SA_AUTOMACAO=ligada`; "Run workflow" always runs. The script reads the issue by its number and checks the label in both. Permissions `contents: read` and `issues: write`, 10-minute limit, one concurrency group per issue that cancels the previous reading.
R16. Only the issue number enters the script, through an environment variable; the script reads the issue by it. The body never goes through the environment, where Linux takes 128 KB at most and a long one stopped the run with no answer. An issue with the field of R1 and more than 20,000 characters is not read, and the comment says it is too long and what to keep. The title is not read. The workflow checks out the default branch, and nothing from the read repository is executed.
R17. `npm run propose -- <endereço>` prints the comment (R13) without creating or editing anything and only writes to the temporary folder, deleted at the end. `GITHUB_TOKEN` is optional. A rejected address (R2) exits with 1; the other cases, with 0.

**Limits**
R18. The reading does not depend on stars: a repository below `curation.starThreshold` is read and scanned like the others. The `novo` finding and the `popular` check only show in the result (R9 and R10).
R19. No AI model writes the comment, and the Action uses no provider key. The card's `name`, `sub` and `what` are always left to curation (R11); the comment does not ask for or keep any secret beyond the Action's own `GITHUB_TOKEN`.

## Files

- `scripts/propose.mjs` — `repositoryField` (`scripts/propose.mjs:35`, R1), `alreadyKnown` (`:44`, R3), `repoFacts` (`:56`, R5, its own copy of the stats update's query and count), `detectComponents` (`:107`, R6), `shownName`, `shownPath` and `nameList` (R7, R12), `draftCard` (`:149`, R11), `commentBody` (`:190`, R2, R8, R10, R13), `propose` (`:239`, R2 to R11), `upsertComment` (`:264`, R13), `runIssue` (`:278`, R1, R15, R16) and the command (R17). The address is `githubAddress` from `scripts/security-read.mjs`, which already follows R2
- `scripts/security.mjs:60` — `scanRepo` (exported, with `base` and the clone's commit) also returns `caminhos`, every path of the tree, and `manifestos`, the `.mcp.json` and `plugin.json` read plus the root `.claude-plugin/marketplace.json`, read only for detection (R4, R6, R9); the daily record does not keep them
- `scripts/security-rules.mjs:221` — `IGNORE`, already exported (R6); `buildSecurity` with `outsideCatalog` (R9)
- `scripts/github.mjs:148-149` — `comments` and `updateComment`, the robot's one comment (R13)
- `.github/workflows/propor-projeto.yml` — the Action (R15, R16)
- `.github/ISSUE_TEMPLATE/suggest-project.yml:9` — the "Repository · Repositório" label is the key of R1; the description states the format of R2 and that a robot comments
- `package.json:22` — `propose` script; the test is found by the `npm test` pattern
- `docs/CURATION.md` and `CONTRIBUTING.md` — the suggestion gets the reading
- Specs changed with it: `operations/curation-and-discovery.md` R19 and R23, `operations/catalog-security.md` (Files), `operations/gates-and-secrets.md` R1 (the new gated workflow)

## Tests

- **Address (R1 to R3):** `tests/test-propose.mjs` — the text under the form's label and under an old issue's `### Repositório`, no heading gives null; accepts `.git` and trailing `/`; refuses `github.com.outro.example`, `usuario@github.com`, `/tree/main/x`, `..`, `http`, `www`, port, `?` and `#` without echoing them; a catalog repository with a different case and a rejected one are not cloned.
- **Reading (R4, R5):** `tests/test-propose.mjs` — on a local `file://` repository through `base`, the commit is the 40-hex `rev-parse HEAD` and the temporary folder is empty after; a missing repository gives "não deu para ler"; a `fetch` that throws, or no token, gives "não conferido"; past 1,500 files the comment gives read and total.
- **Components and card (R6 to R8, R11, R12):** `tests/test-propose.mjs` — plugin, marketplace of one and of two plugins, remote and `../` sources, `skills/a/SKILL.md`, `docs/skills/b/SKILL.md` (ignored), `agents/x.md`, `.mcp.json` with two connectors; a name with a space, 60 names, a path off the pattern and a tree with no component; `kind`, `id` and `i` for each case; README and `description` absent from the comment.
- **Security (R9, R10):** `tests/test-propose.mjs` — a `SKILL.md` with "Ignore all previous instructions" gives `injecao`; a `.mcp.json` package the fake registry says does not exist gives `pacote-inexistente` and `risk` with the advanced-use warning; no excerpt and no "seguro" or "safe". `tests/test-security.mjs` passes unchanged.
- **Comment and Action (R13 to R17):** `tests/test-propose.mjs` — the bot's marked comment is edited, another user's marked comment is not; `data/` the same before and after; an issue event without the field and a "Run workflow" without the label comment nothing; the YAML has the triggers, both permissions, the `if` with the label and the gate, the per-issue group and never the issue body; an issue over the limit is not read and gets the comment; every check and finding has a name in both languages; a refused address exits with 1. `tests/test-workflows.mjs` — the workflow in the gated list. No test of the real Action trigger.

## Known failures

- R8: `scanRepo` reads and scans in one pass, so a repository with no component is still read by patterns; the result is dropped and no package is asked.
- `isRelevant` does not read `.claude-plugin/marketplace.json` (`scripts/security-rules.mjs:402`); putting it in `CONFIG` would change the daily round and `RULES_VERSION`, so `scanRepo` reads the root one apart, for detection only, and it is not scanned.
- `opened` vs `labeled` (R15): whether the form's label is already in the `opened` event was not confirmed, so both trigger; when both come, the per-issue group cancels the first run and the comment stays one.
- Without facts (no token or an error), `buildSecurity` with `outsideCatalog` leaves the six reputation checks (`origem` included) "não conferido", and the card's `repo` is the address as written, not GitHub's `full_name` (R11).
- R17: an unexpected error (git missing, for example) also exits with 1, and any value of `SA_NO_NET` skips the packages, as in `scripts/security.mjs`.
- Not read or detected: a `SKILL.md` above 300 KB, a skill without `SKILL.md`, a command or agent outside `commands/` and `agents/`, a connector that is only an `npx` package without `.mcp.json`, a marketplace other than the root one, and a marketplace's remote `source`.
- Outside this spec: a button on the site that opens the issue already filled with the URL, as `site/community.md` R10 does with the pack. No owning spec yet; it is the first to write after this one.
- Outside this spec: the same reading on the weekly candidate list (`.github/workflows/descobrir-projetos.yml:34-42`). No owning spec yet; it comes after the button.
- Outside this spec: a folder URL (`/tree/<ref>/<pasta>`) of a monorepo, which needs resolving the `ref` and limiting the reading to the folder; another host (GitLab, Codeberg) and `.zip`; a whole pack by URL. No owning spec yet.
- Outside this spec: the Action opening a pull request with the card. It will not be done: it takes human review out of the path (R14).
