# Weekly newsletter

> Status: partial · Area: operations and site

## What it does

A script builds the newsletter draft of the week from what changed in the catalog data: seals and findings, items and packs that entered or left, the biggest star gains. Every Friday an Action runs it and saves the draft in the repository. A person reviews it, completes it and publishes it. No text goes out without review. The pages on the site, the notice that a draft is ready and the link from one draft to the next are not built yet (R9 to R14).

## Rules

R1. `node scripts/newsletter.mjs` builds two public catalogs. Today's comes from the files in `data/` as they are in the folder, committed or not. The older one comes from the last commit made at least 7 days ago in the branch's own line (first parent: a commit of a branch merged later does not count), whose `data/catalogo.json`, `data/estatisticas.json`, `data/config.json`, `data/seguranca.json` and `data/seguranca-revisao.json` it reads with `git show`. It writes `data/newsletter/<week>.md`, where `week` is the ISO week of the run in UTC (`2026-W50`).
R2. The file starts with a header (`week`, `title`, `titleEn`, `published: false`) and has three fixed sections, in this order: "Segurança", "O que mudou", "Em alta". The text of the sections is in Portuguese; the header keys are in English. A name taken from the data goes in as one line of plain text, with a backslash before each character Markdown would read; an id goes into an address encoded.
R3. "Segurança": the items whose effective seal changed, with the old seal and the new one in the words the site shows ("Analisado", "Revise antes", "Risco"), by the comparison of `operations/catalog-changes-feed.md` R7. Then, for an item that is in both catalogs, each finding it did not have as `atencao` or `risco`, or had as `atencao` and has as `risco` now: the finding id and its level, once per item and id. Never `trecho` or `linha`. Each item is a link to its page on the site (`marca.url` of today's `data/config.json`, then `/items/<id>`). With no change, the section says there was none.
R4. "O que mudou": the items that entered, each with a link and its effective seal, and the names of the ones that left; the packs that entered, each with a link (`/packs/<id>`), and the names of the ones that left; the items newly archived, each with a link. With no change, the section says there was none.
R5. "Em alta": the 8 biggest star gains, with the gain and the total. A repository of today's catalog counts once, whatever the number of its items, and only when the stats of both sides have its stars. A gain of 0 or less is left out. The list starts with the two days the counts are from (`atualizadoEm` of each side), which are a week apart only when "Update catalog" ran in both weeks. With no gain, the section says there was none.
R6. The draft is fixed-template text: no AI and no network. The script exits with 1 and writes nothing when git cannot read the history, when there is no commit made at least 7 days ago, when one of the five data files of either side cannot be read, when the data of a side does not build a catalog, and when today's `marca.url` is not an https address. Each of these is said in one line, with the file and the side. A run that writes says which commit it compared with and the day of that commit.
R7. A file is rewritten only while its header says `published: false`. Then every generated section goes away, wherever it is, up to the next `## ` heading, and the three new ones go where the first one was, or to the end when there was none. The header, the text before the sections and everything under another `## ` heading stay as the person left them; the file is saved with LF line ends. An empty file counts as none. A header that says `published: true` (or `yes`) leaves the file alone, exit 0. A file with no header, or a header that says neither, is not touched: exit 1.
R8. The Action "Weekly newsletter · Newsletter semanal": every Friday and "Run workflow". It runs on its own only with `SA_AUTOMACAO=ligada` (`operations/gates-and-secrets.md` R1). Permission `contents: write` and no other, no secret, a 10-minute limit, a concurrency group of its own. It fetches the whole history (`fetch-depth: 0`, which brings every branch and tag), installs the dependencies of the repository with `npm ci --ignore-scripts` and the npm cache off (the catalog builder imports one package), runs the script and commits only `data/newsletter/`. It pushes the draft straight to the branch, as the other data robots do (`operations/gates-and-secrets.md` R25): a pull request opened with `GITHUB_TOKEN` starts no "Validate" (`operations/supply-chain.md` R17), and the draft says `published: false`. Publishing is a pull request of a person, which runs "Validate". "Robot watch" watches the Action (`operations/method-gates.md` R23).
R9. Not built yet: the site only publishes a newsletter with `published: true`. `/newsletter` lists from newest to oldest; `/newsletter/<week>` shows one; `/newsletter.xml` is the feed, with the 20 newest.
R10. Not built yet: the body accepts only headings, paragraphs, lists, https links and inline code. HTML in the file shows as text, and a backslash before a punctuation mark shows the mark (R2).
R11. Not built yet: the build stops when a file has `published: true` with an empty `title`, when the "Segurança" section cites an id that is not in the catalog, or when the header's `week` differs from the file name.
R12. Not built yet: the newsletter goes into the site header and the pages go into the sitemap. Screen texts exist in Portuguese and English; the body comes out in the language it was written in.
R13. Not built yet: when the Action saves a new draft, the curator is told, with the link to the file and the steps to publish it.
R14. Not built yet: a draft names the commit it read as today's side, and the draft of the next week compares from that commit, so no change falls between two drafts or into both.

## Files

- `scripts/newsletter.mjs:45` — `compare`, what changed between the two sides (R3 to R5); `:94` — `sections`, the template (R2 to R5); `:123` — `draft`, the header and the rewrite of the sections (R2, R7); `:151` — `load`, one side from its five data files (R1, R6); `:181` — `main`, the commit of 7 days ago and the exit code (R1, R6)
- `scripts/changes.mjs:59` — `compareCatalogs`, the seals, the items in and out and the archived (R3, R4)
- `scripts/public-catalog.mjs:41` — `buildPublicCatalog`, the catalog with its seals (R1)
- `scripts/numbers.mjs:36` — `isoWeek` (R1)
- `apps/web/src/lib/i18n/texts/security.ts:4` — the words of the seals on the site (R3)
- `.github/workflows/newsletter.yml` — the Action (R8); `.github/workflows/robot-watch.yml` — its name in the list of the watch
- `data/newsletter/` — one file per week, written by the Action
- `docs/specs/operations/gates-and-secrets.md` — the Action in the list of R1 and of R25

Planned, not in the repository yet (R9 to R12): `apps/web/src/app/(site)/newsletter/page.tsx`, `[week]/page.tsx` and `apps/web/src/app/newsletter.xml/route.ts`; the menu in `apps/web/src/features/layout/Header.tsx` and the sitemap in `apps/web/src/lib/seo.ts`; the check of R11 in `scripts/data.mjs`.

## Tests

- `tests/test-newsletter.mjs`, with made-up catalogs — a seal that changed, in the site's words; a new finding, with no `trecho`; a finding that got worse, and the same one in another file or package; an item and a pack that entered and left; an archived item; a name with a line break and Markdown in it; the 8 biggest of 9 gains, one line per repository, under the two days they are from; a loss; each section with no change; the whole file of a first run; a second run that keeps the header and the person's text, with a heading of the person between the sections, the sections in another order and a byte order mark; the ways a header says published; a file with no readable header (R2 to R5, R7)
- The same file, with a repository made in a temp folder and data the real catalog builder reads — the whole draft against the commit of 8 days ago, with a newer commit, an older one and a branch merged later around it; a change that comes from each security file; exactly 7 days; the week of the run in the file name; no commit old enough; no repository; each missing file on each side; a file that is not JSON; data of another shape; a site address that is not https (R1, R6)
- R6 "no AI and no network": no test; the script imports only Node, git and four scripts of this folder.
- `tests/test-workflows.mjs` — the Action: one Friday tick and "Run workflow", the gate, the permission, no secret and no expression in the file, the limit, a group no other workflow uses, the five steps line by line (the whole history, the cache off, no install script), the save script line by line, its name in the watch (R8)
- R9 to R14: no test yet.

## Known failures

- Renamed repositories and repositories not found are not in the draft: `data/estatisticas.json` does not record them. They go to the log of "Update catalog" and to the "Catalog review · Revisar no catálogo" issue (`operations/stats-update.md` R11).
- The sections are written in Portuguese only.
- A finding counts by its id: the same finding in one more file, or in one more package, is not news (R3).
- No section shows a loss of stars, and an item whose repository changed gets no line for it.
- Text the person writes inside a generated section, or after the sections without a `## ` heading of its own, is rewritten by the next run of the same week (R7).
- The file has the name of the week of the run, and its content is what changed in the 7 days or more before it: a run on Monday writes the new week's file with the changes of the week before.
- The star gain is the difference between the two sides, not the `weekGain` of the stats: a week with two runs of "Update catalog" shows the sum.
- The Action does not run `npm test` before it saves: nothing reads `data/newsletter/` yet. The slice that makes the site read it (R9, R11) adds that step.
- Nobody is told that a draft was saved (R13): until then the curator finds it in the commit of the bot.
- A draft covers the 7 days before the start of its run, and the schedule ticks once a week. A change committed between the start of one Friday run and 7 days before the start of the next is in no draft; when the next run starts earlier in the day, a change of that gap is in both (R14).
- A Friday run that fails, or that GitHub drops, leaves the week with no draft. "Run workflow" before Monday 00:00 UTC writes it; from Monday on it writes the file of the next week.
- `fetch-depth: 0` brings every branch and tag, `gh-pages` included (about 115 MiB on 2026-12-10, 32 MiB of them `v3`): the fetch grows with every site publish.
- The bot's push starts no "Validate" (`operations/supply-chain.md` R17).
- Outside this spec: sending by email; Discord notification (`planned/discord-notifications.md`); quarterly report (`planned/ecosystem-report.md`).
