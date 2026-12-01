# Community showcase

> Status: partial · Area: operations

## What it does

Shows on the site the packs that the community sends as GitHub issues and that curation approves. The "Vitrine da comunidade" Action reads the issues and writes `data/comunidade.json`. Today the showcase is empty. What the site does with the file (a new check, up to 4 packs on the home page, all of them at `/packs`, empty state and a submit button) is in [site/community.md](../site/community.md).

## Rules

R1. A pack comes in through the "Enviar um pack" form, which adds the `pack` label. Curation approves it with the `aprovado` label.
R2. Only open issues with `pack` and `aprovado` come in. A pull request does not.
R3. The items come from the first `SA-`, `PLUG-` or `PAC-` code in the issue text, with the prefix in upper or lower case. One id with an invalid format drops the whole code. Ids that are not in the catalog are discarded.
R4. A pack with no valid item, no title, or a link outside `https://github.com/<dono>/<repo>/issues/<n>` is left out.
R5. Title: no control characters, without the `pack:` prefix, up to 80 characters.
R6. Author: a valid GitHub login and an avatar only from `avatars.githubusercontent.com`. Otherwise the field is empty.
R7. A pack edited (text or title) after the last `aprovado`, by someone who did not approve it, is left out until a new approval.
R8. When it is not known when the pack was approved, it is also left out.
R9. The edit history comes from the GraphQL API, which requires `GITHUB_TOKEN`. With no token, with an HTTP error, with `errors` in the response or without the issue list, the script exits with 1 and does not write `data/comunidade.json`.
R10. Reads up to 5 pages of 50 issues. From each one: the first 20 labels, the last 50 edits of the text and the last 100 label and title change events.
R11. Output: `{ versao: 1, packs: [{ numero, titulo, autor, url, criadoEm, itens }] }`, from the highest number to the lowest. `criadoEm` goes out as `AAAA-MM-DD` (empty if the date does not have that format) and an invalid `numero` becomes 0.
**Action**
R12. Triggers: an issue with the `pack` label that changes (label, edit, close, reopen), cron `23 8 * * *` and "Run workflow". Removing the `pack` label does not trigger it, because the issue no longer has the label. Issue and cron runs only happen with `SA_AUTOMACAO=ligada`. "Run workflow" always runs.
R13. An edit to an approved issue by someone without write permission: removes `aprovado`, adds `em-analise` and comments in Portuguese and English.
R14. The issue data reaches the script through an environment variable, never pasted into the command.
R15. If `data/comunidade.json` changed, it commits and pushes as `github-actions[bot]`. Without a change, it does not commit.
R16. Permissions: `contents: write`, `issues: write`. 10-minute limit. Concurrency group `comunidade`, without canceling the run in progress.
R17. The repository it reads comes from `comunidade.repositorio` in `data/config.json`, as `dono/repo` or a GitHub address. Empty or invalid, it uses `Howlks/specialist-gerenciador`.
R18. "Publicar o site" does not run from the showcase push. It runs when the showcase finishes with success, only with `SA_AUTOMACAO=ligada`, even if the showcase ran through "Run workflow" and even without a change in the file.
R19. On every run, the Action creates or forces the `pack` and `aprovado` labels, with a fixed color and description.

## Files

- `scripts/comunidade.mjs:18` — `repositorio`; `:41` — `precisaRevisar`; `:49` — `montarComunidade`; `:110` — `buscarIssues`
- `packages/core/src/codes.ts:30` — `decodeCode`, reading the code
- `.github/workflows/comunidade.yml` — Action
- `.github/workflows/publicar-site.yml:13` — publishing after the showcase
- `.github/ISSUE_TEMPLATE/pack.yml` — form
- `data/comunidade.json` — showcase (0 packs today)
- `docs/COMMUNITY.md` — how to turn on Discussions, giscus and support

## Tests

- `apps/web/test/comunidade.test.ts` — building the showcase, repository from the config, pack edited after approval, reading the GraphQL API, pagination and errors
- No test for the Action or for triggering "Publicar o site".

## Known failures

- Depends on a public repository with issues: today the repository is private and the showcase receives nothing.
- A community pack has no check of its own: the seal of each catalog item is what counts.
- The four giscus fields are empty (`data/config.json:42-47`): the comments stay hidden (`apps/web/src/lib/config.ts:75`). The showcase shows, because an empty `comunidade.repositorio` falls back to the default repository (`scripts/comunidade.mjs:18-22`).
- On the `v3` and `origin/v3` branches, `.github/workflows/comunidade.yml:22` does not have the `SA_AUTOMACAO` gate: the Action runs every day. On the `docs/spec-gaps` branch the gate exists (`.github/workflows/comunidade.yml:26`).
- With `SA_AUTOMACAO` off, "Run workflow" writes the showcase commit, but the site is not published (`.github/workflows/publicar-site.yml:33`). With it on, the site is published after every successful run, even without a change.
- Removing the `pack` label does not trigger the Action (`.github/workflows/comunidade.yml:26`): the pack only leaves the showcase on the next run.
- An issue with `pack` after the 20th label disappears from the showcase (`scripts/comunidade.mjs:73`). An approval older than the last 100 label and title events is lost and the pack is left out (`scripts/comunidade.mjs:75`).
