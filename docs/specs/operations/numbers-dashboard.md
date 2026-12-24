# Numbers dashboard

> Status: ready · Area: operations

## What it does

Every week an Action gathers the project's public numbers in a versioned file, `data/numbers.json`: downloads, stars, issues and submitted packs. It lets us decide with data what to build next. Nothing comes from anyone's computer. The site serves the file at `/numbers.json` (R9).

## Rules

R1. `node scripts/numbers.mjs` writes one line per week in `data/numbers.json`: `{ version: 1, weeks: [{ week, at, npm, releases, releasesThisWeek, stars, forks, openIssues, packsSubmitted, packsApproved, items, packs }] }`. `week` is the ISO week (`2026-W50`) and `at` the day (`2026-12-10`), both in UTC. Each week takes one line of the file.
R2. `npm`: the downloads of the last week, from `https://api.npmjs.org/downloads/point/last-week/specialist-agent`. `releases`: the sum of `download_count` of every file of every Release. `releasesThisWeek`: `releases` minus the one of the week right before; `null` on the first line, when that week has no line or no number, and when the total went down.
R3. `stars` and `forks` come from the GitHub API, for the repository in `GITHUB_REPOSITORY` (the product repository when unset). `openIssues` counts the open issues, pull requests left out. `packsSubmitted` counts the issues with the `pack` label, open and closed. `packsApproved` counts the packs of `data/community.json`. `items` and `packs` count `data/catalog.json`.
R4. A number that did not arrive (error, rate limit, answer out of format, a search that GitHub marks as incomplete) is `null` for that week: the value of another week is never repeated. The log names each number that did not arrive and why. When no network source answered, or a local file cannot be read, the script exits with 1 and writes nothing.
R5. Running again in the same week replaces that week's line; a number the new run did not get keeps the one that week already had. The file keeps the 104 newest weeks, oldest first; an older week is not written (exit 1). A stored file that is not in this format stops the script, exit 1 and nothing written: another `version`, no list of `weeks`, a `week` that is not the ISO week of its `at`, a week with two lines, a number that is neither a whole number of 0 or more nor `null`.
R6. The script sends `GITHUB_TOKEN`, or `GH_TOKEN`, to `api.github.com` only, when one is set. It needs no other secret and runs without one. It reads no visit stats and no personal data.
R7. An answer 403, 429 or 5xx: it waits `retry-after` (or 2 s times the attempt) and tries up to 4 times, as `operations/stats-update.md` R7. A wait over 60 s is not waited and a request waits 30 s for its answer: past either, that number did not arrive (R4).
R8. The Action "Numbers dashboard · Painel de números": every Monday and "Run workflow". It runs on its own only with `SA_AUTOMACAO=ligada` (`operations/gates-and-secrets.md` R1). Permission `contents: write` and no other, a 10-minute limit, the concurrency group `catalogo`, shared with "Update catalog" and "Catalog security". It installs nothing, commits only `data/numbers.json` and pushes as the other data robots do (`operations/gates-and-secrets.md` R25). "Robot watch" watches it (`operations/method-gates.md` R23).
R9. The data build copies the file to `catalog/numbers.json` and the site serves it at `/numbers.json` (`site/routes-and-static-export.md` R3). No page in this spec.

## Files

- `scripts/numbers.mjs:36` — `isoWeek` (R1); `:54` — `reader`, the retries and the token (R6, R7); `:110` — `gather`, the numbers from the network (R2 to R4); `:147` — `localCounts`, the two local files (R3); `:162` — `parseFile`, the stored file checked (R5); `:185` — `addWeek`, the line of the week and the 104 weeks (R2, R5); `:211` — `serialize`, one week per line (R1); `:214` — `main` and the exit code (R4)
- `.github/workflows/numbers.yml` — the Action (R8); `.github/workflows/robot-watch.yml` — its name in the list of the watch
- `data/numbers.json` — the versioned file, written by the Action; `data/community.json` and `data/catalog.json` — the local counts (R3)
- `docs/specs/operations/gates-and-secrets.md` — the Action in the list of R1 and of R25

- `apps/web/src/app/numbers.json/route.ts` — the route; `scripts/data.mjs` — the copy (R9)

## Tests

- `tests/test-numbers.mjs` — with made-up answers in place of the network: the ISO week at the turn of the year; the week and the day in UTC on a machine west of it; the whole file after a first run, each request with its time limit; the product repository when none is named; a failing source becomes `null`, the others stay; a search cut short, a negative number and a fraction give no number, and the log names each one and why; a missing number keeps the one of the same week and never the one of another week; every source fails and nothing is written; the same week replaces its line; 105 weeks become 104 and an older week is not written; `releasesThisWeek` on the first line, after a gap, when the total goes down and across the turn of the year; the retries, their waits and the wait that is too long; the Releases read page by page; the token sent to GitHub only; each way a stored file is out of format, and a missing catalog, stop the script (R1 to R7)
- `tests/test-workflows.mjs` — the Action: its triggers, the gate, the permission, the limit, the group, only the checkout and Node as actions, nothing installed, only its file added and committed, its name in the watch (R8)
- `apps/web/test/data.test.ts` and `apps/web/test/export.test.ts` — the copy and the file in the export (R9)

## Known failures

- Before this, these numbers only existed on the GitHub and npm screens: the weekly stars report of "Update catalog" only goes to the log.
- `releases` adds up new installs and auto-updates: GitHub does not separate the two.
- npm downloads count bots and mirrors together with people.
- The bot pushes directly to the product branch, like the other data robots (`operations/supply-chain.md` R17), and that push starts no "Validate". The script checks the stored file before it adds to it (R5).
- The counts of issues come from GitHub's search, which can be some minutes behind.
- A week in which the Action does not run has no line, and the next `releasesThisWeek` is `null` (R2).
- The line is read on Monday, so it carries what came before the read: npm counts the seven days up to the day before, and `releasesThisWeek` is the gain since the read of the week before.
- A line written twice in a week can mix days: a number the second run did not get is the one of the first run, under the `at` of the second (R5).
- GitHub keeps one waiting run per concurrency group: while a long "Catalog security" run holds `catalogo`, a newer run of the group takes the place of a waiting "Numbers dashboard" run, which ends cancelled. "Robot watch" reports it; "Run workflow" writes the week.
- A repository with more than 5,000 Releases gets no `releases` number: the script reads 50 pages.
- Outside this spec: site visits (`operations/gates-and-secrets.md` R21); count per installed item (`planned/install-ranking.md`); a page that shows the numbers.
