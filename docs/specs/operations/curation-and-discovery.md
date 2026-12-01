# Curation and discovery

> Status: ready · Area: operations

## What it does

Defines what the code does with the curation items and how curation finds candidates. Every Thursday, the "Descobrir projetos" Action opens an issue with popular projects that are not in the catalog yet. Nothing comes in on its own: a person decides, following the guide `docs/CURATION.md`.

## Rules

**Showcase** (what the code applies)
R3. An archived project gets the `arquivado` finding (risk). If it is not archived, a project with no push for more than a year gets `parado` (caution). The two never come together.
R4. An item or pack with `avancado: 1` needs the `risco` text, 20 to 500 letters, in Portuguese and in English. `risco` or `rede` without `avancado` is an error. Curation is who marks advanced use.
R5. Support does not count in the order or in the seal. Only the optional filter "Só projetos que aceitam apoio" uses it, and only when the user turns it on.
R6. The threshold is `curadoria.limiteEstrelas` in `data/config.json` (500 if missing). Below it, the item is hidden by default on the site (until "novos" (new) is turned on) and in the terminal (until `--todos`; `mod` is never hidden). Official items are hidden too.

**Discovery** (`scripts/descobrir.mjs`, or `npm run descobrir`)
R7. Runs 8 searches on the GitHub API, each with a star floor: Claude Code (500), plugins (300), skills (300), agent skills (500), MCP connectors (1000), new projects with "claude" in the name or description (1000), voice (2000) and video (2000).
R8. Each search asks for repositories with a push in the last 60 days (or created in the last 120, in the new-projects search), sorted by stars, only the first 30.
R9. Discards forks, archived ones, what is already in `data/catalogo.json`, what is in `data/ignorados.json`, and repeats across searches.
R10. Shows up to 8 per theme, with stars, license, date and description (up to 140 characters), as a checkbox list.
R11. With no new candidate, the script exits with 0 and no text: the Action does not open an issue.
R12. Waits 2.2 s between searches. A search with an error is recorded in the log and skipped. The token (`GITHUB_TOKEN` or `GH_TOKEN`) is optional: without it, the search goes unauthenticated.

**"Descobrir projetos" Action**
R13. Trigger: cron `41 10 * * 4` and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`. Uses Node 24.
R14. Creates the `curadoria` label and opens the issue "Candidatos da semana (dd/mm/aaaa)".
R15. Permissions: `contents: read`, `issues: write`. 10-minute limit.

**After deciding**
R16. Accepted: add it to `data/catalogo.json`, run `npm run atualizar` (with a token) and `npm test`.
R17. Rejected: put `dono/projeto` in `data/ignorados.json`.

**Risk, suggestion and new projects**
R18. An item with effective level `risco` (archived, for example) gets `avancado: 1` and the risk warning in the public catalog, and leaves the regular packs. The curation review overrides it.
R19. Anyone can suggest a project through the "Sugerir um projeto" issue, which already comes with the `curadoria` label.
R20. An item with fewer stars than the threshold gets the `novo` finding (caution), except an official one.
R21. Packs never hide a new item. The manager does not either: it shows all of them, with the new tag.

## Files

- `scripts/descobrir.mjs:27` — searches; `:59` — candidate filter
- `scripts/seguranca-regras.mjs:123` — findings `arquivado`, `parado` and `novo`
- `scripts/catalogo-publico.mjs:29` — risk becomes advanced use; `:57` — leaves the packs
- `scripts/validar.mjs:33` — advanced use rule
- `packages/core/src/filtros.ts:449` — new projects hidden and support filter on the site
- `packages/cli/src/commands/catalogo.ts:41` — new projects hidden in the terminal
- `.github/workflows/descobrir-projetos.yml` — Action
- `.github/ISSUE_TEMPLATE/sugerir-projeto.yml` — suggestion by issue
- `data/ignorados.json` — list of rejected projects (empty today)

## Tests

- `tests/test-seguranca.mjs:104` — an item at risk gets advanced use and leaves the pack; the review overrides it (R18)
- `tests/test-seguranca.mjs:126` — findings `novo`, `parado` and `arquivado` (R3, R20)
- `packages/core/test/filtros.test.ts:114` — support filter and new projects hidden by default (R5, R6)
- No test: discovery, the Action and `validarAvancado` (R4).

## Known failures

- `scripts/descobrir.mjs:29-30` searches plugins and skills from 300 stars, and the comment at `:26` says it follows the showcase (500+). Candidates below 500 reach the issue.
- `scripts/descobrir.mjs:62` marks as seen every new project of a theme, including the ones past the cut of 8 (`:65`). Those disappear from the following themes and never show up.
- If every search fails (API limit or token), the script exits with 0 and no issue (`scripts/descobrir.mjs:56-58` and `:69`). The failure only shows in the log, the same as "no candidate".
- There is no check against an issue that is already open (`.github/workflows/descobrir-projetos.yml:39`): a candidate with no decision comes back every week in a new issue.
- A regular pack where every item turns into risk stays as it is: `scripts/catalogo-publico.mjs:61` only removes them when at least one is left.
- The candidate arrives with no security check at all: reading the README and the install is all manual.
- The manager does not hide new items (`apps/gerenciador/src/interface/src/features/discover/DiscoverScreen.tsx:111-124` does not pass the threshold), unlike the site and the terminal.
- The 500-star entry bar and the exception for mods (`docs/CURATION.md:5-6`) only exist in the guide. No code checks them.
