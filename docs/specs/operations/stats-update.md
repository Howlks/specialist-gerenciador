# Stats update

> Status: ready · Area: operations

## What it does

`node scripts/atualizar.mjs` fetches from GitHub the numbers of each catalog repository and writes `data/estatisticas.json`. The "Atualizar catálogo" Action runs it every Monday, together with the security scan.

## Rules

R1. Reads the repositories from `data/catalogo.json`, without repeats.
R2. Uses `GITHUB_TOKEN` or `GH_TOKEN`. Without a token, the calls go out unauthenticated.
R3. Normal path: GraphQL, 25 repositories per query. Fields: stars, archived, last push, creation, SPDX license, support links, disk size and main language.
R4. If GraphQL fails in any batch, every repository is redone through the REST search (6 per query, 2.2 s between queries). The REST search does not bring support: it keeps the old value.
R5. `--rest` uses only the REST search and does not update contributors or support.
R6. Contributors: `GET /repos/<repo>/contributors?per_page=1&anon=1`, reading the last page from the `link` header. 5 calls in parallel.
R7. Response 403, 429 or 5xx: waits `retry-after` (or 2 s times the attempt) and tries up to 4 times.
R8. Repository not found: keeps the old data and goes into the "Não encontrados" report.
R9. A field that did not come or came null keeps the old value.
R10. `arquivado` is only written when it is true.
R11. The report in the log shows: the 8 biggest star gains of the week, the newly archived (that were not before), the renamed and the not found.
R12. `atualizadoEm` is the date of the day (YYYY-MM-DD).

**"Atualizar catálogo" Action**
R13. Trigger: cron `17 9 * * 1` and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`.
R14. Steps: `atualizar.mjs`, `seguranca.mjs`, `build.mjs`. If `git diff` sees a change in a tracked file, it commits `data/estatisticas.json`, `data/seguranca.json` and `catalog/` and pushes to the branch.
R15. Permission: `contents: write`. 45-minute limit. "Publicar o site" runs after it only if it ended with success and `SA_AUTOMACAO=ligada`.
R16. Concurrency group `catalogo`, without canceling the run in progress. Runs with Node 24.

**When the fetch fails**
R17. If the REST search also fails (error status after the retries), the script stops with an error and does not write `data/estatisticas.json`.
R18. In the REST search, the data stays under the catalog name when the returned name is the same (ignoring case). If another name comes back, it stays under the returned name.
R19. A failure to count a repository's contributors (HTTP error or exception) keeps the old value, with no warning in the log.

## Files

- `scripts/atualizar.mjs:44` — `viaGraphQL`; `:80` — `viaBusca`; `:107` — `contarContribuidores`
- `scripts/atualizar.mjs:133` — fallback through the REST search
- `scripts/atualizar.mjs:141` — merge with the old data and report
- `.github/workflows/atualizar-catalogo.yml` — Action
- `.github/workflows/publicar-site.yml:33` — condition to publish after the Action

## Tests

- No test. The format of the result is checked by `scripts/validar.mjs:177` (every repository needs stats).

## Known failures

- A renamed or archived repository only shows in the Action log. It does not become an issue, a finding or a seal (`scripts/atualizar.mjs:173-174`).
- A repository transferred to another owner with the same name is not detected: the script does not store the repository's numeric id.
- The robot pushes straight to the product branch, without a pull request.
- On today's `v3` branch the `SA_AUTOMACAO` gate does not exist: the Action runs every Monday even without the variable.
- In the REST search, a renamed repository stays under the new name and the catalog name falls into "Não encontrados", not "Renomeados" (`scripts/atualizar.mjs:89`).
- A new repository that is not found writes `{}`. `scripts/validar.mjs:177` accepts it, because it only checks that the key exists (`scripts/atualizar.mjs:144-148`).
- A value that GitHub started to return as null (license removed, null language) does not erase the old one: null is treated as "did not come" (`scripts/atualizar.mjs:67-72`, `:159-163`).
- A new untracked file in `catalog/` alone does not create a commit, because `git diff --quiet` does not see it (`.github/workflows/atualizar-catalogo.yml:39`).
