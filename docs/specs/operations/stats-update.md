# Stats update

> Status: ready · Area: operations

## What it does

`node scripts/update.mjs` fetches from GitHub the numbers of each catalog repository and writes `data/estatisticas.json`. The "Atualizar catálogo" Action runs it every Monday, together with the security scan, and opens an issue with the repositories curation must review.

## Rules

R1. Reads the repositories from `data/catalogo.json`, without repeats.
R2. Uses `GITHUB_TOKEN` or `GH_TOKEN`. Without a token, the calls go out unauthenticated.
R3. Normal path: GraphQL, 25 repositories per query. Fields: stars, archived, last push, creation, SPDX license, support links, disk size and main language.
R4. If GraphQL fails in any batch, every repository is redone through the REST search (6 per query, 2.2 s between queries). The REST search does not bring support: it keeps the old value.
R5. `--rest` uses only the REST search and does not update contributors or support.
R6. Contributors: `GET /repos/<repo>/contributors?per_page=1&anon=1`, reading the last page from the `link` header. 5 calls in parallel.
R7. Response 403, 429 or 5xx: waits `retry-after` (or 2 s times the attempt) and tries up to 4 times.
R8. Repository not found: keeps the old data and goes into the "Não encontrados" report.
R9. A field that did not come keeps the old value; a field that came null becomes null (a license removed, no main language). Support in the REST search does not come, so it keeps the old value.
R10. `arquivado` is only written when it is true.
R11. The report in the log shows: the 8 biggest star gains of the week, the newly archived (that were not before), the renamed and the not found. With `--revisar <file>`, the renamed, newly archived and not found go to that file as a checkbox list; nothing is written when there is none.
R12. `atualizadoEm` is the date of the day (YYYY-MM-DD).

**"Atualizar catálogo" Action**
R13. Trigger: cron `17 9 * * 1` and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`.
R14. Steps: `npm ci`, `update.mjs --revisar`, `security.mjs`, `build.mjs`, `npm test`. Only when the tests pass and `git diff` sees a change in a tracked file, it commits `data/estatisticas.json`, `data/seguranca.json` and `catalog/` and pushes straight to the branch, with no pull request (`operations/supply-chain.md` R17).
R15. Permissions: `contents: write`, `issues: write`. 45-minute limit. "Publicar o site" runs after it only if it ended with success and `SA_AUTOMACAO=ligada`. When the review file is not empty, it closes the open "Revisar no catálogo" issues of earlier weeks, with a comment, and opens "Revisar no catálogo (dd/mm/aaaa)" with the `curadoria` label.
R16. Concurrency group `catalogo`, without canceling the run in progress. Runs with Node 24.

**When the fetch fails**
R17. If the REST search also fails (error status after the retries), the script stops with an error and does not write `data/estatisticas.json`.
R18. In the REST search, the data stays under the catalog name. A catalog name the search does not find is asked to `/repos/<name>`, which follows a rename: a renamed repository stays under the catalog name, with the new name, and goes into "Renomeados".
R19. A failure to count a repository's contributors (HTTP error or exception) keeps the old value, with no warning in the log.

## Files

- `scripts/update.mjs:41` — `viaGraphQL`; `:91` — `viaSearch`; `:113` — `countContributors`
- `scripts/update.mjs:142` — `mergeStats`, merge with the old data and report; `:175` — `reviewBody`
- `scripts/update.mjs:185` — `main`, fallback through the REST search and the review file
- `.github/workflows/atualizar-catalogo.yml` — Action
- `.github/workflows/publicar-site.yml:33` — condition to publish after the Action

## Tests

- `tests/test-update.mjs` — a null field becomes null and a missing one keeps the old value (R9), the report and the review text (R11), a renamed repository in the REST search (R18)
- The format of the result is checked by `scripts/validate.mjs:177` (every repository needs stats). The Action has no test.

## Known failures

- A repository transferred to another owner with the same name is not detected: the script does not store the repository's numeric id.
- On today's `v3` branch the `SA_AUTOMACAO` gate does not exist: the Action runs every Monday even without the variable.
- A new repository that is not found writes `{}`. `scripts/validate.mjs:177` accepts it, because it only checks that the key exists (`scripts/update.mjs:148-151`).
- A new untracked file in `catalog/` alone does not create a commit, because `git diff --quiet` does not see it (`.github/workflows/atualizar-catalogo.yml:46`).
