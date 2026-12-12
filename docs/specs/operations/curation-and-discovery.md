# Curation and discovery

> Status: ready · Area: operations

## What it does

Defines what the code does with the curation items and how curation finds candidates. Every Thursday, the "Discover projects" Action opens an issue with popular projects that are not in the catalog yet. Nothing comes in on its own: a person decides, following the guide `docs/CURATION.md`.

## Rules

**Showcase** (what the code applies)
R3. An archived project gets the `arquivado` finding (risk). If it is not archived, a project with no push for more than a year gets `parado` (caution). The two never come together.
R4. An item or pack with `avancado: 1` needs the `risco` text, 20 to 500 letters, in Portuguese and in English. `risco` or `rede` without `avancado` is an error. Curation is who marks advanced use.
R5. Support does not count in the order or in the seal. Only the optional filter "Só projetos que aceitam apoio" uses it, and only when the user turns it on.
R6. The threshold is `curadoria.limiteEstrelas` in `data/config.json` (500 if missing). Below it, the item is hidden by default on the site (until "novos" (new) is turned on) and in the terminal (until `--all`; `mod` is never hidden). Official items are hidden too.

**Discovery** (`scripts/discover.mjs`, or `npm run discover`)
R7. Runs 8 searches on the GitHub API, each with a star floor: Claude Code (500), plugins (300), skills (300), agent skills (500), MCP connectors (1000), new projects with "claude" in the name or description (1000), voice (2000) and video (2000).
R8. Each search asks for repositories with a push in the last 60 days (or created in the last 120, in the new-projects search), sorted by stars, only the first 30.
R9. Discards forks, archived ones, what is already in `data/catalogo.json`, what is in `data/ignorados.json`, and repeats across searches (only the ones already shown count: a project past the cut of one theme can show in a later one).
R10. Shows up to 8 per theme, with stars, license, date and description (up to 140 characters), as a checkbox list.
R11. With no new candidate, the script exits with 0 and no text: the Action does not open an issue. If every search fails (API limit or token), it exits with 1 and the Action fails.
R12. Waits 2.2 s between searches. A search with an error is recorded in the log and skipped; when there are candidates, the issue also says how many searches failed and their themes. The token (`GITHUB_TOKEN` or `GH_TOKEN`) is optional: without it, the search goes unauthenticated.

**"Discover projects" Action**
R13. Trigger: cron `41 10 * * 4` and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`. Uses Node 24.
R14. Ensures the `curation` label (renaming the old `curadoria` in place) and opens the issue "Weekly candidates · Candidatos da semana (YYYY-MM-DD)" (`scripts/github.mjs weekly-list candidates`, `github-surfaces.md` R4). The body is English first, the topic headings too.
R15. Permissions: `contents: read`, `issues: write`. 10-minute limit.

**After deciding**
R16. Accepted: add it to `data/catalogo.json`, run `npm run update-stats` (with a token) and `npm test`.
R17. Rejected: put `dono/projeto` in `data/ignorados.json`.

**Risk, suggestion and new projects**
R18. An item with effective level `risco` (archived, for example) gets `avancado: 1` and the risk warning in the public catalog, and leaves the regular packs; a pack whose items are all at risk becomes advanced use with the risk warning. The curation review overrides it.
R19. Anyone can suggest a project through the "Suggest a project · Sugerir um projeto" issue (`suggest-project.yml`), which already comes with the `curation` label. The "Project reading · Leitura do projeto" Action reads the address under its "Repository · Repositório" field and comments a draft card (`operations/submit-by-url.md`); an issue without that field, like the weekly list, gets no comment.
R20. An item with fewer stars than the threshold gets the `novo` finding (caution), except an official one.
R21. Packs never hide a new item. The manager does not either: it shows all of them, with the new tag.
R22. Before opening the issue, the Action closes the open lists of earlier weeks, with a comment, found by their title, new ("Weekly candidates · Candidatos da semana") or old ("Candidatos da semana (dd/mm/aaaa)"), under the label `curation` or `curadoria`; the new list repeats the candidates with no decision. The project suggestions stay open.
R23. The weekly discovery candidates are not scanned: their security read starts when the item enters `data/catalogo.json` (`operations/catalog-security.md`). A suggested repository gets its reading on the issue (`operations/submit-by-url.md` R9), which does not go to `data/seguranca.json`; the scan of the weekly list has no owning spec yet.
R24. The entry bar (500 stars; mods, plugins and skills earlier, `docs/CURATION.md:5-6`) is a curation guideline: the build does not refuse an item below it. The item gets the `novo` finding (R20) and is hidden by default (R6).

## Files

- `scripts/discover.mjs:17` — `searches`; `:46` — `pickSections`, candidate filter; `:89` — `outcome`, exit code
- `scripts/security-rules.mjs:123` — findings `arquivado`, `parado` and `novo`
- `scripts/public-catalog.mjs:33` — risk becomes advanced use; `:65` — leaves the packs
- `scripts/validate.mjs:47` — advanced use rule
- `packages/core/src/filters.ts:449` — new projects hidden and support filter on the site
- `packages/cli/src/commands/catalog.ts:41` — new projects hidden in the terminal
- `.github/workflows/descobrir-projetos.yml` — Action
- `.github/ISSUE_TEMPLATE/suggest-project.yml` — suggestion by issue; `.github/workflows/propor-projeto.yml` and `scripts/propose.mjs` — its reading (R19)
- `scripts/github.mjs` — the label and the weekly list (R14, R22)
- `data/ignorados.json` — list of rejected projects (empty today)

## Tests

- `tests/test-security.mjs:150` — an item at risk gets advanced use and leaves the pack; the review overrides it; `:172` — a pack with all items at risk (R18)
- `tests/test-security.mjs:192` — findings `novo`, `parado` and `arquivado` (R3, R20)
- `packages/core/test/filters.test.ts:114` — support filter and new projects hidden by default (R5, R6)
- `tests/test-discover.mjs` — repeats only for projects already shown, the filters, every search failing (exit 1), failed searches in the issue (R9 to R12)
- No test: what the Action does on the runner and `validateAdvanced` (R4). Its gate is read by `tests/test-workflows.mjs` (`operations/gates-and-secrets.md` R1).

## Known failures

None.
