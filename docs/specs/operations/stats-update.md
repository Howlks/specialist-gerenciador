# Stats update

> Status: ready · Area: operations

## What it does

`node scripts/update.mjs` fetches from GitHub the numbers of each catalog repository and writes `data/estatisticas.json`, with the stars each one gained since the previous run. The "Update catalog" Action runs it every Monday, together with the security scan, and opens an issue with the repositories curation must review. The weekly gain is what the site and the window sort by in "Em alta na semana" (Trending this week), through the catalog item's `trending` (`core/catalog-format.md` R22).

## Rules

R1. Reads the repositories from `data/catalogo.json`, without repeats.
R2. Uses `GITHUB_TOKEN` or `GH_TOKEN`. Without a token, the calls go out unauthenticated.
R3. Normal path: GraphQL, 25 repositories per query. Fields: stars, archived, last push, creation, SPDX license, support links, disk size and main language.
R4. If GraphQL fails in any batch, every repository is redone through the REST search (6 per query, 2.2 s between queries). The REST search does not bring support: it keeps the old value.
R5. `--rest` uses only the REST search and does not update contributors or support.
R6. Contributors: `GET /repos/<repo>/contributors?per_page=1&anon=1`, reading the last page from the `link` header. 5 calls in parallel.
R7. Response 403, 429 or 5xx: waits `retry-after` (or 2 s times the attempt) and tries up to 4 times.
R8. Repository not found: keeps the old data and goes into the "Não encontrados" report. A repository never seen before gets no entry, so the build validation stops until the `repo` field is fixed (`operations/catalog-validation.md` R4).
R9. A field that did not come keeps the old value; a field that came null becomes null (a license removed, no main language). Support in the REST search does not come, so it keeps the old value.
R10. `arquivado` is only written when it is true.
R11. The report in the log shows: the 8 biggest known star gains of the week (R21), the newly archived (that were not before), the renamed, the not found and the gains far above the usual pace (R23). With `--revisar <file>`, the renamed, newly archived, not found and far above the pace go to that file as a checkbox list; nothing is written when there is none.
R12. `atualizadoEm` is the date of the day (YYYY-MM-DD).

**"Update catalog" Action**
R13. Trigger: cron `17 9 * * 1` and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`.
R14. Steps: `npm ci`, `update.mjs --revisar`, `security.mjs`, `build.mjs`, `npm test`. Only when the tests pass and `git diff` sees a change in a tracked file, it commits `data/estatisticas.json`, `data/seguranca.json` and `catalog/` and pushes straight to the branch, with no pull request (`operations/supply-chain.md` R17).
R15. Permissions: `contents: write`, `issues: write`. 45-minute limit. "Publish site" runs after it only if it ended with success and `SA_AUTOMACAO=ligada`. When the review file is not empty, it closes the open lists of earlier weeks, found by their title, new ("Catalog review · Revisar no catálogo") or old ("Revisar no catálogo (dd/mm/aaaa)"), with a comment, and opens "Catalog review · Revisar no catálogo (YYYY-MM-DD)" with the `curation` label (`scripts/github.mjs weekly-list review`, `github-surfaces.md` R4). The section headings are English first.
R16. Concurrency group `catalogo`, without canceling the run in progress. Runs with Node 24.

**When the fetch fails**
R17. If the REST search also fails (error status after the retries), the script stops with an error and does not write `data/estatisticas.json`.
R18. In the REST search, the data stays under the catalog name. A catalog name the search does not find is asked to `/repos/<name>`, which follows a rename: a renamed repository stays under the catalog name, with the new name, and goes into "Renomeados".
R19. A failure to count a repository's contributors (HTTP error or exception) keeps the old value, with no warning in the log.
R20. The commit step only sees changes to tracked files (`git diff --quiet`): a new generated output must be committed once or listed in `.gitignore` when it is introduced. Today every output the Action commits is tracked, and the others are ignored.

**Weekly gain**
R21. Each repository gets `weekGain`: its stars now minus its stars in the previous `data/estatisticas.json`, an integer that can be 0 or negative. A repository with no previous star count (seen for the first time) gets no `weekGain`: the gain is unknown, never the whole count. A repository not found keeps its old data without `weekGain` (R8), so a stale gain is never published. A second run on the same day (`atualizadoEm` equal to today, a manual rerun) adds its difference to the first run's `weekGain`, so the rerun does not wipe the week.
R22. The build publishes `weekGain` as the catalog item's `trending` (`core/catalog-format.md` R22), and the shared sort order `trending` uses it (`core/filters-and-search.md` R4).
R23. A gain far above the usual pace goes to curation: `weekGain` of at least `SPIKE_MIN` (50) and at least `SPIKE_FACTOR` (5) times the usual weekly pace, which is the previous star count divided by the weeks from `criado` to the previous run's `atualizadoEm` (at least 1 week). Without `criado` or the previous date the pace is unknown and nothing is listed. The review file gets the section "Subida fora do ritmo" (Gain far above the usual pace), one line per repository with the gain and the pace, from the biggest gain, so curation checks a sudden jump (a launch, a viral post or bought stars) before it shows as trending. Nothing is hidden automatically.

## Files

- `scripts/update.mjs:43` — `viaGraphQL`; `:93` — `viaSearch`; `:115` — `countContributors`
- `scripts/update.mjs:162` — `mergeStats`, merge with the old data, weekly gain and report; `:210` — `reviewBody`
- `scripts/update.mjs:140` — `SPIKE_MIN`; `:148` — `usualPace` (R23)
- `scripts/update.mjs:225` — `main`, fallback through the REST search and the review file
- `scripts/public-catalog.mjs` — `buildPublicCatalog`, `weekGain` to `trending` (R22)
- `.github/workflows/atualizar-catalogo.yml` — Action
- `.github/workflows/publicar-site.yml:33` — condition to publish after the Action

## Tests

- `tests/test-update.mjs` — a null field becomes null and a missing one keeps the old value (R9), a repository never seen and not found gets no entry (R8), the report and the review text (R11), a renamed repository in the REST search (R18), the weekly gain stored, unknown for a new repository, dropped for one not found and added up on a same-day rerun (R21), the gain far above the pace in the review text (R23), and `trending` in the public catalog with a hand-written one dropped (R22)
- The format of the result is checked by `scripts/validate.mjs:240` (every repository needs stats with a star count). The Action has no test.

## Known failures

- `weekGain` is the gain since the previous run, not over exactly 7 days. The Action only runs on its own with `SA_AUTOMACAO=ligada` (R13): while the runs are manual, a gain can cover several weeks, and the pace check of R23 sees it as one week's jump.
- The build publishes `trending` whatever the age of `atualizadoEm`. If the Action stops (`SA_AUTOMACAO` off, a failing run), "Em alta na semana" keeps sorting by the last gain it knows, from weeks or months before, still labeled as this week. The build does not drop an old gain by date on purpose: `catalog/catalog.json` is versioned and the test requires it to equal the generated output (`operations/data-pipeline.md` R21), so a rule that reads the build date would make the same commit pass one day and fail eleven days later. A fix would hide an old gain where it is read, from the catalog's `atualizadoEm`, in the shared sort order.
- Until the first run after this rule, `data/estatisticas.json` has no `weekGain`, so no item has `trending` and the "Em alta na semana" order falls back to stars for every item (`core/filters-and-search.md` R16).
