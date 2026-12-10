# Numbers dashboard

> Status: partial · Area: operations

## What it does

Every week an Action gathers the project's public numbers in a versioned file, `data/numbers.json`: downloads, stars, issues and submitted packs. It lets us decide with data what to build next. Nothing comes from anyone's computer. The site does not serve the file yet (R9).

## Rules

R1. `node scripts/numbers.mjs` writes one line per week in `data/numbers.json`: `{ version: 1, weeks: [{ week, at, npm, releases, releasesThisWeek, stars, forks, openIssues, packsSubmitted, packsApproved, items, packs }] }`. `week` is the ISO week (`2026-W50`) and `at` the day (`2026-12-10`), both in UTC. Each week takes one line of the file.
R2. `npm`: the downloads of the last week, from `https://api.npmjs.org/downloads/point/last-week/specialist-agent`. `releases`: the sum of `download_count` of every file of every Release. `releasesThisWeek`: `releases` minus the one of the week right before; `null` on the first line, when that week has no line or no number, and when the total went down.
R3. `stars` and `forks` come from the GitHub API, for the repository in `GITHUB_REPOSITORY` (the product repository when unset). `openIssues` counts the open issues, pull requests left out. `packsSubmitted` counts the issues with the `pack` label, open and closed. `packsApproved` counts the packs of `data/comunidade.json`. `items` and `packs` count `data/catalogo.json`.
R4. A number that did not arrive (error, rate limit, answer out of format, a search that GitHub marks as incomplete) is `null` for that week; the old value is not repeated. When no network source answered, or a local file cannot be read, the script exits with 1 and writes nothing.
R5. Running again in the same week replaces that week's line. The file keeps the 104 newest weeks, oldest first. A stored file that is not in this format stops the script: exit 1, nothing written.
R6. The script sends `GITHUB_TOKEN`, or `GH_TOKEN`, to `api.github.com` only, when one is set. It needs no other secret and runs without one. It reads no visit stats and no personal data.
R7. An answer 403, 429 or 5xx: it waits `retry-after` (or 2 s times the attempt) and tries up to 4 times, as `operations/stats-update.md` R7.
R8. The Action "Numbers dashboard · Painel de números": every Monday and "Run workflow". It runs on its own only with `SA_AUTOMACAO=ligada` (`operations/gates-and-secrets.md` R1). Permission `contents: write` and no other, a 10-minute limit, the concurrency group `catalogo`, shared with "Update catalog". It installs nothing, commits only `data/numbers.json` and pushes as the other data robots do (`operations/gates-and-secrets.md` R25). "Robot watch" watches it (`operations/method-gates.md` R23).
R9. Not built yet: the build copies the file to `catalog/numbers.json` and the site serves it at `/numbers.json` (changes `site/routes-and-static-export.md` R3). No page in this spec.

## Files

- `scripts/numbers.mjs:28` — `isoWeek` (R1); `:39` — `reader`, the retries and the token (R6, R7); `:85` — `gather`, the numbers from the network (R2 to R4); `:106` — `localCounts`, the two local files (R3); `:121` — `parseFile`, the stored file checked (R5); `:134` — `addWeek`, the line of the week and the 104 weeks (R2, R5); `:157` — `serialize`, one week per line (R1); `:160` — `main` and the exit code (R4)
- `.github/workflows/numbers.yml` — the Action (R8); `.github/workflows/robot-watch.yml` — its name in the list of the watch
- `data/numbers.json` — the versioned file, written by the Action; `data/comunidade.json` and `data/catalogo.json` — the local counts (R3)
- `docs/specs/operations/gates-and-secrets.md` — the Action in the list of R1 and of R25

Planned, not in the repository yet (R9): `apps/web/src/app/numbers.json/route.ts`, the copy in `scripts/data.mjs`.

## Tests

- `tests/test-numbers.mjs` — with made-up answers in place of the network: the ISO week at the turn of the year; the whole file after a first run; a failing source becomes `null`, the others stay; a search cut short gives no number; every source fails and nothing is written; the same week replaces its line; 105 weeks become 104; `releasesThisWeek` on the first line, after a gap and when the total goes down; the retries and their waits; the Releases read page by page; an answer out of format; the token sent to GitHub only; a stored file out of format and a missing catalog stop the script (R1 to R7)
- `tests/test-workflows.mjs` — the Action: its triggers, the gate, the permission, the limit, the group, nothing installed, only its file committed, its name in the watch (R8)
- R9: no test yet.

## Known failures

- Before this, these numbers only existed on the GitHub and npm screens: the weekly stars report of "Update catalog" only goes to the log.
- `releases` adds up new installs and auto-updates: GitHub does not separate the two.
- npm downloads count bots and mirrors together with people.
- The bot pushes directly to the product branch, like "Update catalog" (`operations/stats-update.md`, "Known failures"), and that push starts no "Validate". Nothing reads the file yet; the script checks the stored file before it adds to it (R5).
- The counts of issues come from GitHub's search, which can be some minutes behind.
- A week in which the Action does not run has no line, and the next `releasesThisWeek` is `null` (R2).
- Outside this spec: site visits (`operations/gates-and-secrets.md` R21); count per installed item (`planned/install-ranking.md`); a page that shows the numbers.
