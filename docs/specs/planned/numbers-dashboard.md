# Numbers dashboard

> Status: planned · Area: operations

## What it does

Every week an Action gathers the project's public numbers in a versioned file, `data/numeros.json`: downloads, stars, issues and submitted packs. It lets us decide with data what to build next. Nothing comes from anyone's computer.

## Rules

R1. `node scripts/numeros.mjs` writes one line per week in `data/numeros.json`: `{ versao: 1, semanas: [{ semana, em, npm, releases, releasesNaSemana, estrelas, forks, issuesAbertas, packsEnviados, packsAprovados, itens, packs }] }`. `semana` is `AAAA-Www` (ISO) and `em` is the day's date.
R2. `npm`: downloads of the last week, from `https://api.npmjs.org/downloads/point/last-week/specialist-agent`. `releases`: sum of `download_count` of all Release files. `releasesNaSemana`: the difference from the previous week, or `null` on the first line.
R3. `estrelas`, `forks` and `issuesAbertas` come from the GitHub API, for the repository in `GITHUB_REPOSITORY`. `packsEnviados` counts the issues with the `pack` label, open and closed. `packsAprovados` counts `data/comunidade.json`. `itens` and `packs` count the catalog.
R4. A number that did not arrive (error, rate limit, response out of format) is `null` for that week. The script does not repeat the old value. If no network source answered, it exits with an error and does not write.
R5. Running again in the same week replaces that week's line. The file keeps the 104 newest weeks, from oldest to newest.
R6. The script uses `GITHUB_TOKEN` or `GH_TOKEN` when present, with no other secret. It does not read visit stats or personal data.
R7. Response 403, 429 or 5xx: waits and retries up to 4 times, like `operations/stats-update.md` R7.
R8. Action "Painel de números": weekly schedule and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`. Permission `contents: write`, 10-minute limit, concurrency group `catalogo`. It commits only `data/numeros.json`.
R9. The build copies the file to `catalog/numeros.json` and the site serves it at `/numbers.json`. Changes `site/routes-and-static-export.md` R3. No new page in this spec.

## Files

- `scripts/numeros.mjs` (new) — sources, merge and week limit (R1 to R7)
- `.github/workflows/numeros.yml` (new) — Action, with the gate from `.github/workflows/atualizar-catalogo.yml:24` (R8)
- `scripts/data.mjs:125` — `generateData` takes the numbers to `catalog/` (R9)
- `apps/web/src/app/numbers.json/route.ts` (new), modeled on `apps/web/src/app/courses.json/route.ts` (R9)
- `data/numeros.json` (new) — versioned file; `data/comunidade.json` — source of `packsAprovados` (R3)
- `docs/specs/operations/gates-and-secrets.md` — the Action joins the list in R1

## Tests

- `tests/test-numeros.mjs` (new), with a fake `fetch` — full line; a failing source becomes `null`; all fail and nothing is written; same week replaces the line; 105 weeks become 104; `releasesNaSemana` on the first line; retry on 429 (R1 to R7).
- `apps/web/test/export.test.ts` — `/numbers.json` equal to `catalog/numeros.json` (R9).
- The Action (R8) has no test, like the others.

## Known failures

- Today these numbers only exist on the GitHub and npm screens: no project file keeps them, and the weekly stars report only goes to the log (`scripts/update.mjs:142`, `:205`).
- `releases` adds up new installs and auto-updates: GitHub does not separate the two.
- npm downloads count bots and mirrors together with people.
- The bot pushes directly to the product branch, like "Atualizar catálogo" (`operations/stats-update.md`, "Known failures").
- Outside this spec: site visits (`operations/gates-and-secrets.md` R21); count per installed item (`planned/install-ranking.md`); a page that shows the numbers.
