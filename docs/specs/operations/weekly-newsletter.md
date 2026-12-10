# Weekly newsletter

> Status: partial · Area: operations and site

## What it does

A script builds the newsletter draft of the week from what changed in the catalog data: seals and findings, items and packs that entered or left, the biggest star gains. A person reviews it, completes it and publishes it. No text goes out without review. The Action that runs it every Friday and the pages on the site are not built yet (R8 to R12).

## Rules

R1. `node scripts/newsletter.mjs` builds two public catalogs: today's, from the files in `data/`, and the one of the last commit made at least 7 days ago, whose `data/catalogo.json`, `data/estatisticas.json`, `data/config.json`, `data/seguranca.json` and `data/seguranca-revisao.json` it reads with `git show`. It writes `data/newsletter/<week>.md`, where `week` is the ISO week in UTC (`2026-W50`).
R2. The file starts with a header (`week`, `title`, `titleEn`, `published: false`) and has three fixed sections, in this order: "Segurança", "O que mudou", "Em alta". The text of the sections is in Portuguese; the header keys are in English.
R3. "Segurança": the items whose effective seal changed, with the old seal and the new one, by the comparison of `operations/catalog-changes-feed.md` R7; and, for an item that is in both catalogs, each finding of level `atencao` or `risco` that it did not have, with the finding id. Never `trecho` or `linha`. Each item is a link to its page on the site (`marca.url` of `data/config.json`, then `/items/<id>`). With no change, the section says there was none.
R4. "O que mudou": the items that entered, each with its seal, and the ones that left; the packs that entered and that left; the items newly archived. With no change, the section says there was none.
R5. "Em alta": the 8 biggest star gains of the week, with the gain and the total. A repository counts once, whatever the number of its items, and only when both catalogs have its stars. A gain of 0 or less is left out. The list starts with the two days the counts are from (`atualizadoEm` of each side), which are a week apart only when "Update catalog" ran in both weeks. With no gain, the section says there was none.
R6. The draft is fixed-template text: no AI and no network. With no commit made at least 7 days ago, or when a data file cannot be read (today's, or the catalog, the stats and the config of that commit), the script exits with 1 and writes nothing. That commit without security files counts as no security record.
R7. Running again in the same week rewrites only the three generated sections. The header, the text before "## Segurança" and everything from the first other `## ` heading after the sections stay as the person left them. A file with `published: true` is not rewritten.
R8. Not built yet: the Action that runs the script every Friday, behind `SA_AUTOMACAO=ligada`. How the draft reaches the branch is decided in that slice: a pull request opened with `GITHUB_TOKEN` starts no "Validate" (`operations/supply-chain.md` R17).
R9. Not built yet: the site only publishes a newsletter with `published: true`. `/newsletter` lists from newest to oldest; `/newsletter/<week>` shows one; `/newsletter.xml` is the feed, with the 20 newest.
R10. Not built yet: the body accepts only headings, paragraphs, lists, https links and inline code. HTML in the file shows as text.
R11. Not built yet: the build stops when a file has `published: true` with an empty `title`, when the "Segurança" section cites an id that is not in the catalog, or when the header's `week` differs from the file name.
R12. Not built yet: the newsletter goes into the site header and the pages go into the sitemap. Screen texts exist in Portuguese and English; the body comes out in the language it was written in.

## Files

- `scripts/newsletter.mjs:33` — `compare`, what changed between the two sides (R3 to R5); `:77` — `sections`, the template (R2 to R5); `:102` — `draft`, the header and the rewrite of the sections (R2, R7); `:128` — `load`, one side from its five data files (R1, R6); `:163` — `main`, the commit of 7 days ago and the exit code (R1, R6)
- `scripts/changes.mjs:59` — `compareCatalogs`, the seals, the items in and out and the archived (R3, R4)
- `scripts/public-catalog.mjs:41` — `buildPublicCatalog`, the catalog with its seals (R1)
- `scripts/numbers.mjs:36` — `isoWeek` (R1)
- `data/newsletter/` — one file per week; the folder comes with the first draft

Planned, not in the repository yet (R8 to R12): `.github/workflows/newsletter.yml`; `apps/web/src/app/(site)/newsletter/page.tsx`, `[week]/page.tsx` and `apps/web/src/app/newsletter.xml/route.ts`; the menu in `apps/web/src/features/layout/Header.tsx` and the sitemap in `apps/web/src/lib/seo.ts`; the check of R11 in `scripts/data.mjs`.

## Tests

- `tests/test-newsletter.mjs` — with two made-up catalogs: a seal that changed; a new finding, with no `trecho`; an item and a pack that entered and left; an archived item; the 8 biggest gains, one line per repository, under the two days they are from; each section with no change; the whole file of a first run; a second run that keeps the header and the person's text; a published file left alone. With a repository made for the test: the commit of 7 days ago read with `git show`, and the error when there is none (R1 to R7)
- R8 to R12: no test yet.

## Known failures

- Renamed repositories and repositories not found are not in the draft: `data/estatisticas.json` does not record them. They go to the log of "Update catalog" and to the "Catalog review · Revisar no catálogo" issue (`operations/stats-update.md` R11).
- The sections are written in Portuguese only.
- Text the person writes inside a generated section, or after the sections without a `## ` heading of its own, is rewritten by the next run of the same week (R7).
- The star gain is the difference between the two catalogs, not the `weekGain` of the stats: a week with two runs of "Update catalog" shows the sum.
- The Actions checkout is shallow: the Action of R8 needs at least 8 days of history.
- Outside this spec: sending by email; Discord notification (`planned/discord-notifications.md`); quarterly report (`planned/ecosystem-report.md`).
