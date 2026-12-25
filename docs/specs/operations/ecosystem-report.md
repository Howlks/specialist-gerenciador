# Ecosystem report

> Status: ready · Area: operations and site

## What it does

Every quarter, a public report sums up what the automatic reading of the catalog found: how many projects were read, how much of each, and how many have each pattern. It comes from data the project already keeps, names no project, and only reaches the site after a person publishes it. A robot counts it when the quarter ends; the summary is made from the numbers.

## Rules

R1. `node scripts/ecosystem-report.mjs --quarter 2026-Q4` counts the items of the public catalog and writes the quarter into `data/ecosystem-reports.json`, newest first. A quarter that ended (midnight UTC) is counted from the data of the last commit of the branch's own line made before its end, read with `git show`: a late or repeated run gives the same numbers, and the report is `closed`. The current quarter is counted from `data/` as it is in the folder, with `closed: false`. `--ended` counts the quarter that ended last. No network. Any other argument shows the usage, exits with 2 and writes nothing; a quarter that has not started, no commit before its end, or a last reading from before it exits with 1 and writes nothing.
R2. A report carries: items in the catalog; per kind, the items and how many had code read; coverage (`full`, `partial`, `none`, from `security.reading`, `catalog-security.md` R26), and why the ones of `none` were not read (`unread`: over the size limit, a failed download, no file it reads, no reading yet); items per effective level, with curation's review over the automatic one, how many the review changed and how many of those the reading had put at `risk` (`loweredFromRisk`); of those, the skills of this repository whose alert is in a file outside `skills/` (`loweredOwn`); the items at `ok` with no code read (`okUnread`); items per finding `id` and level, one count per item however many files have it; items that run an npm or PyPI package and how many of those have a package finding; `dataDate` (the newest `checkedAt`) and `rules`, each version of the rules the items were read with and how many items have it (the command warns when there is more than one). An item never read counts as not read (`none`).
R3. `changes` compares with the newest earlier report, among the items in both: how many improved, how many got worse, and whether both were read with one and the same version of the rules. It is `null` in the first report. To compare, the file keeps `seals`, the level of each item, which never reaches the page.
R4. The report counts, it does not accuse. No project is named or linked, at any level (decided when built: the earlier plan cited the items with level `risk`). Findings are called patterns found by an automatic reading.
R5. `reportSummary` writes `summary` and `summaryEn` from the numbers of the report, on every count: fixed sentences, each left out or changed when its number is zero. They tell what a table alone would hide: the projects the reading put at `risk` and the review lowered, and that no alert does not mean the code was read. The reason of a review is on the page of the item (`data/security-review.json`). The texts say "the curation's review", not "a person's": the data does not record who did it. The site build and `npm test` stop when a summary, of a draft too, is not the one its numbers give. A report is born a draft: `published: false`; a person changes it, in a pull request. A draft never reaches the site. The site build also stops when a published report is not `closed`, or when a quarter is wrong or repeated.
R6. Counting the same quarter again redoes the numbers and the summary and keeps `published`. `--ended` leaves a published report alone and exits with 0.
R7. `/report` lists the published ones, newest first; `/report/<quarter>` shows one. Each has its twin under `/pt` ([language.md](../site/language.md) R17), and both come from one route file. With none published, `apps/web/scripts/post-build.mjs` takes the list out of the export: `/report` and `/pt/report` answer 404, with no footer link and no sitemap line.
R8. The table of seals has the words of the cards: an item at `ok` with no code read (`okUnread`) counts under "Código não lido" ("Code not read"), not under "Analisado". The page shows, per kind, how many projects there are and how many had code read, how many were read in full and in part, and the method with its limits: no code is run, what is left out, an install can bring something other than the repository read, and the catalog is a hand-picked selection. With more than one version of the rules in the readings, it says so, with how many projects each version read, in place of the single version next to the date.
R9. Every text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure". The page says that a pattern does not prove bad intent and that a well-written attack can go unnoticed.
R10. The Action "Ecosystem report · Relatório do ecossistema" runs `--ended` on the first day of each quarter, at 00:17 UTC, and on "Run workflow". It runs on its own only with `SA_AUTOMACAO=ligada` (`gates-and-secrets.md` R1), with `contents: write` and no secret, the whole history and a concurrency group of its own. Before it saves, it runs `tests/test-ecosystem-report.mjs`, which compares every summary of the file with its numbers. It commits only `data/ecosystem-reports.json`, straight to the branch, as the other data robots do (`gates-and-secrets.md` R25). It never publishes. "Robot watch" watches it (`method-gates.md` R23).

## Files

- `packages/core/src/ecosystem-report.ts` — `countReport`, `publishedReports`, `quarterSpan`, `endedQuarter` (R1 to R6)
- `packages/core/src/ecosystem-summary.ts` — `reportSummary` (R5)
- `scripts/ecosystem-report.mjs` — `rulesRead`, `withQuarter` and the command (R1, R2, R6)
- `.github/workflows/ecosystem-report.yml` — the Action (R10)
- `data/ecosystem-reports.json` — the reports, drafts included
- `apps/web/src/lib/ecosystem.server.ts` — the published ones, at build time (R5)
- `apps/web/src/app/(site)/report/[[...quarter]]/page.tsx` and its twin in `(site-pt)/pt`, `apps/web/src/features/site-routes/report.tsx`, `apps/web/src/features/ecosystem/EcosystemReport.tsx` — pages (R7, R8)
- `apps/web/src/lib/i18n/texts/ecosystem.ts` — texts (R9)

## Tests

- `tests/test-ecosystem-report.mjs` — made-up items: totals, the review over the automatic level, one count per item, the versions of the rules, the change between two quarters, the recount that keeps only `published`; the summary in both languages, with the same numbers; a summary that does not say its numbers and an open quarter refused; the file of the repository; wrong arguments write nothing. With a repository in a temp folder: the last commit of the quarter whatever the day of the run, a published report left alone, each reason to stop (R1 to R6).
- `tests/test-workflows.mjs` — the Action: its day, gate, permission, group, the check before the save and the only file it commits (R10)
- `apps/web/test/ecosystem-report.test.tsx` — the page parts, the note of more than one version of the rules, no project named, only published reports, the empty list, footer and sitemap, the words of R9 (R4, R5, R7 to R9).
- `apps/web/test/routes.test.ts` — the route and its twin; `apps/web/test/site-pages.test.tsx` — headings and links in both addresses; `apps/web/test/export.test.ts` — with none published, no file, link or sitemap line in either language (R7).

## Known failures

- The 2026-Q4 report is a draft counted before the quarter ended (`closed: false`): the Action counts it again on 2027-01-01.
- A project whose code was not read can still count as "Analisado": the level comes from the other checks. The summary says how many.
- A repository over the size limit that an earlier reading covered counts as not read after the next daily scan skips it (`catalog-security.md` R25), and its findings still count.
- A new `RULES_VERSION` changes the numbers without the projects having changed. The page says so (R3, R8), but does not separate the two causes.
- A closed quarter is counted from its data with the code of today: a later change in the build of the catalog can change its numbers until it is published.
- The last day counts as of its last commit before midnight UTC: a daily scan that failed or ran later is not in it. "Run workflow" before the first quarter with data ended fails, with the reason.
- Outside this spec: a report of the user's machine (`core/security-report.md`); charts.
