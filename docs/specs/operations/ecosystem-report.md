# Ecosystem report

> Status: ready · Area: operations and site

## What it does

Every quarter, a public report sums up what the automatic reading of the catalog found: how many projects were read, how much of each, and how many have each pattern. It comes from data the project already keeps, names no project, and only reaches the site after a person writes its summary and publishes it.

## Rules

R1. `node scripts/ecosystem-report.mjs --quarter 2026-Q4` counts the items of the public catalog (built from `data/`, no network) and writes the quarter into `data/ecosystem-reports.json`, newest first. Any other argument shows the usage, exits with 2 and writes nothing.
R2. A report carries: items in the catalog; per kind, the items and how many had code read; coverage (`full`, `partial`, `none`, from `security.reading`, `catalog-security.md` R26); items per effective level, with curation's review over the automatic one, how many the review changed and how many of those the reading had put at `risk` (`loweredFromRisk`); items per finding `id` and level, one count per item however many files have it; items that run an npm or PyPI package and how many of those have a package finding; `dataDate` (the newest `checkedAt`) and `rulesVersion`, the oldest one the repositories were read with (the command warns when it is not the current one). An item never read counts as not read (`none`).
R3. `changes` compares with the newest earlier report, among the items in both: how many improved, how many got worse, and whether the rules version is the same. It is `null` in the first report. To compare, the file keeps `seals`, the level of each item, which never reaches the page.
R4. The report counts, it does not accuse. No project is named or linked, at any level (decided when built: the earlier plan cited the items with level `risk`). Findings are called patterns found by an automatic reading.
R5. The summary tells what a table alone would hide: a project the reading put at `risk` and the review lowered, with the reason the review recorded (`data/security-review.json`). The texts say "the curation's review", not "a person's": the data does not record who did it. A report is born a draft: `published: false`, `summary` and `summaryEn` empty. A person writes both and changes `published`. A draft never reaches the site. The site build stops when a published report lacks either summary, or when a quarter is wrong or repeated.
R6. Counting the same quarter again redoes the numbers and keeps `published`, `summary` and `summaryEn`.
R7. `/report` lists the published ones, newest first; `/report/<quarter>` shows one. Each has its twin under `/pt` ([language.md](../site/language.md) R17), and both come from one route file. With none published, `apps/web/scripts/post-build.mjs` takes the list out of the export: `/report` and `/pt/report` answer 404, with no footer link and no sitemap line.
R8. The page shows, per kind, how many projects there are and how many had code read, how many were read in full and in part, and the method with its limits: no code is run, what is left out, an install can bring something other than the repository read, and the catalog is a hand-picked selection.
R9. Every text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure". The page says that a pattern does not prove bad intent and that a well-written attack can go unnoticed.
R10. No Action runs it: a person does, once per quarter.

## Files

- `packages/core/src/ecosystem-report.ts` — `countReport`, `publishedReports`, `QUARTER_RE` (R2 to R6)
- `scripts/ecosystem-report.mjs` — `withQuarter` and the command (R1, R6)
- `data/ecosystem-reports.json` — the reports, drafts included
- `apps/web/src/lib/ecosystem.server.ts` — the published ones, at build time (R5)
- `apps/web/src/app/(site)/report/[[...quarter]]/page.tsx` and its twin in `(site-pt)/pt`, `apps/web/src/features/site-routes/report.tsx`, `apps/web/src/features/ecosystem/EcosystemReport.tsx` — pages (R7, R8)
- `apps/web/src/lib/i18n/texts/ecosystem.ts` — texts (R9)

## Tests

- `tests/test-ecosystem-report.mjs` — made-up items: totals, the review over the automatic level, one count per item, the change between two quarters, the rewrite that keeps the summary, drafts out and a published report without a summary refused, wrong arguments write nothing (R1 to R6).
- `apps/web/test/ecosystem-report.test.tsx` — the page parts, no project named, only published reports, the empty list, footer and sitemap, the words of R9 (R4, R5, R7 to R9).
- `apps/web/test/routes.test.ts` — the route and its twin; `apps/web/test/site-pages.test.tsx` — headings and links in both addresses; `apps/web/test/export.test.ts` — with none published, no file, link or sitemap line in either language (R7).

## Known failures

- The 2026-Q4 report is a draft counted from the data of 3.66.0 on 2026-12-25, before the quarter ended. Most readings there are of the rules 4, so the report says 4 and the command warns. Count again after the last reading of 2026-12-31, correct the numbers of both summaries by hand (R6 keeps the text) and only then change `published`.
- A project whose code was not read can still count as "Analisado": the level comes from the other checks. The summary says how many.
- A new `RULES_VERSION` changes the numbers without the projects having changed. The page says so, but does not separate the two causes.
- `data/security.json` keeps only today's state: a quarter not counted in time cannot be counted later.
- Outside this spec: a report of the user's machine (`core/security-report.md`); charts.
