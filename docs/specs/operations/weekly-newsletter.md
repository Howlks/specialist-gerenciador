# Weekly newsletter

> Status: partial · Area: operations and site

## What it does

A script builds the newsletter draft of the week from what changed in the catalog data: seals and findings, items and packs that entered or left, the biggest star gains. A person reviews it, completes it and publishes it. No text goes out without review. The Action that runs it every Friday and the pages on the site are not built yet (R8 to R12).

## Rules

R1. `node scripts/newsletter.mjs` builds two public catalogs. Today's comes from the files in `data/` as they are in the folder, committed or not. The older one comes from the last commit made at least 7 days ago in the branch's own line (first parent: a commit of a branch merged later does not count), whose `data/catalogo.json`, `data/estatisticas.json`, `data/config.json`, `data/seguranca.json` and `data/seguranca-revisao.json` it reads with `git show`. It writes `data/newsletter/<week>.md`, where `week` is the ISO week of the run in UTC (`2026-W50`).
R2. The file starts with a header (`week`, `title`, `titleEn`, `published: false`) and has three fixed sections, in this order: "Segurança", "O que mudou", "Em alta". The text of the sections is in Portuguese; the header keys are in English. A name taken from the data goes in as one line of plain text, with a backslash before each character Markdown would read; an id goes into an address encoded.
R3. "Segurança": the items whose effective seal changed, with the old seal and the new one in the words the site shows ("Analisado", "Revise antes", "Risco"), by the comparison of `operations/catalog-changes-feed.md` R7. Then, for an item that is in both catalogs, each finding it did not have as `atencao` or `risco`, or had as `atencao` and has as `risco` now: the finding id and its level, once per item and id. Never `trecho` or `linha`. Each item is a link to its page on the site (`marca.url` of today's `data/config.json`, then `/items/<id>`). With no change, the section says there was none.
R4. "O que mudou": the items that entered, each with a link and its effective seal, and the names of the ones that left; the packs that entered, each with a link (`/packs/<id>`), and the names of the ones that left; the items newly archived, each with a link. With no change, the section says there was none.
R5. "Em alta": the 8 biggest star gains, with the gain and the total. A repository of today's catalog counts once, whatever the number of its items, and only when the stats of both sides have its stars. A gain of 0 or less is left out. The list starts with the two days the counts are from (`atualizadoEm` of each side), which are a week apart only when "Update catalog" ran in both weeks. With no gain, the section says there was none.
R6. The draft is fixed-template text: no AI and no network. The script exits with 1 and writes nothing when git cannot read the history, when there is no commit made at least 7 days ago, when one of the five data files of either side cannot be read, when the data of a side does not build a catalog, and when today's `marca.url` is not an https address. Each of these is said in one line, with the file and the side. A run that writes says which commit it compared with and the day of that commit.
R7. A file is rewritten only while its header says `published: false`. Then every generated section goes away, wherever it is, up to the next `## ` heading, and the three new ones go where the first one was, or to the end when there was none. The header, the text before the sections and everything under another `## ` heading stay as the person left them; the file is saved with LF line ends. An empty file counts as none. A header that says `published: true` (or `yes`) leaves the file alone, exit 0. A file with no header, or a header that says neither, is not touched: exit 1.
R8. Not built yet: the Action that runs the script every Friday, behind `SA_AUTOMACAO=ligada`. How the draft reaches the branch is decided in that slice: a pull request opened with `GITHUB_TOKEN` starts no "Validate" (`operations/supply-chain.md` R17).
R9. Not built yet: the site only publishes a newsletter with `published: true`. `/newsletter` lists from newest to oldest; `/newsletter/<week>` shows one; `/newsletter.xml` is the feed, with the 20 newest.
R10. Not built yet: the body accepts only headings, paragraphs, lists, https links and inline code. HTML in the file shows as text, and a backslash before a punctuation mark shows the mark (R2).
R11. Not built yet: the build stops when a file has `published: true` with an empty `title`, when the "Segurança" section cites an id that is not in the catalog, or when the header's `week` differs from the file name.
R12. Not built yet: the newsletter goes into the site header and the pages go into the sitemap. Screen texts exist in Portuguese and English; the body comes out in the language it was written in.

## Files

- `scripts/newsletter.mjs:44` — `compare`, what changed between the two sides (R3 to R5); `:93` — `sections`, the template (R2 to R5); `:122` — `draft`, the header and the rewrite of the sections (R2, R7); `:150` — `load`, one side from its five data files (R1, R6); `:180` — `main`, the commit of 7 days ago and the exit code (R1, R6)
- `scripts/changes.mjs:59` — `compareCatalogs`, the seals, the items in and out and the archived (R3, R4)
- `scripts/public-catalog.mjs:41` — `buildPublicCatalog`, the catalog with its seals (R1)
- `scripts/numbers.mjs:36` — `isoWeek` (R1)
- `apps/web/src/lib/i18n/texts/security.ts:4` — the words of the seals on the site (R3)
- `data/newsletter/` — one file per week; the folder comes with the first draft

Planned, not in the repository yet (R8 to R12): `.github/workflows/newsletter.yml`; `apps/web/src/app/(site)/newsletter/page.tsx`, `[week]/page.tsx` and `apps/web/src/app/newsletter.xml/route.ts`; the menu in `apps/web/src/features/layout/Header.tsx` and the sitemap in `apps/web/src/lib/seo.ts`; the check of R11 in `scripts/data.mjs`.

## Tests

- `tests/test-newsletter.mjs`, with made-up catalogs — a seal that changed, in the site's words; a new finding, with no `trecho`; a finding that got worse, and the same one in another file or package; an item and a pack that entered and left; an archived item; a name with a line break and Markdown in it; the 8 biggest of 9 gains, one line per repository, under the two days they are from; a loss; each section with no change; the whole file of a first run; a second run that keeps the header and the person's text, with a heading of the person between the sections, the sections in another order and a byte order mark; the ways a header says published; a file with no readable header (R2 to R5, R7)
- The same file, with a repository made in a temp folder and data the real catalog builder reads — the whole draft against the commit of 8 days ago, with a newer commit, an older one and a branch merged later around it; a change that comes from each security file; exactly 7 days; the week of the run in the file name; no commit old enough; no repository; each missing file on each side; a file that is not JSON; data of another shape; a site address that is not https (R1, R6)
- R6 "no AI and no network": no test; the script imports only Node, git and four scripts of this folder.
- R8 to R12: no test yet.

## Known failures

- Renamed repositories and repositories not found are not in the draft: `data/estatisticas.json` does not record them. They go to the log of "Update catalog" and to the "Catalog review · Revisar no catálogo" issue (`operations/stats-update.md` R11).
- The sections are written in Portuguese only.
- A finding counts by its id: the same finding in one more file, or in one more package, is not news (R3).
- No section shows a loss of stars, and an item whose repository changed gets no line for it.
- Text the person writes inside a generated section, or after the sections without a `## ` heading of its own, is rewritten by the next run of the same week (R7).
- The file has the name of the week of the run, and its content is what changed in the 7 days or more before it: a run on Monday writes the new week's file with the changes of the week before.
- The star gain is the difference between the two sides, not the `weekGain` of the stats: a week with two runs of "Update catalog" shows the sum.
- The Actions checkout is shallow: the Action of R8 needs the history back to a commit of at least 7 days ago.
- Outside this spec: sending by email; Discord notification (`planned/discord-notifications.md`); quarterly report (`planned/ecosystem-report.md`).
