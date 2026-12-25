# Community showcase

> Status: ready · Area: operations

## What it does

Shows on the site the packs that the community sends as GitHub issues and that curation approves. The "Community showcase" Action reads the issues and writes `data/community.json`. Today the showcase is empty. What the site does with the file (a new check, all of them at `/packs` and `/community`, empty state and a submit button) is in [site/community.md](../site/community.md).

## Rules

R1. A pack comes in through the "Send a pack · Enviar um pack" form, which adds the `pack` label. Curation approves it with the `approved` label (`aprovado` before the rename, `github-surfaces.md` R2).
R2. Only open issues with `pack` and the approval label come in, under its new name `approved` or its old name `aprovado`: the query runs once per name and each issue counts once (`github-surfaces.md` R3). A pull request does not.
R3. The items come from the first `SA-`, `PLUG-` or `PAC-` code in the issue text, with the prefix in upper or lower case, in base64url or standard base64 (`+`, `/`, `=`), and not glued to a letter, digit, `_` or `-` before it (from `SAP-abc-SA-defg` nothing is read). One id with an invalid format drops the whole code. Ids that are not in the catalog are discarded.
R4. A pack with no valid item, no title, or a link outside `https://github.com/<dono>/<repo>/issues/<n>` is left out.
R5. Title: no control characters, without the `pack:` prefix, up to 80 characters.
R6. Author: a valid GitHub login and an avatar only from `avatars.githubusercontent.com`. Otherwise the field is empty.
R7. A pack edited (text or title) after the last approval (a label event of `approved` or `aprovado`), by someone who did not approve it, is left out until a new approval.
R8. When it is not known when the pack was approved, it is also left out. An approval older than the last 100 label and title events is not seen, so the pack is left out until it is approved again (it fails safe).
R9. The edit history comes from the GraphQL API, which requires `GITHUB_TOKEN`. With no token, with an HTTP error, with `errors` in the response or without the issue list, the script exits with 1 and does not write `data/community.json`.
R10. Reads, for each label name, up to 5 pages of 50 issues. From each one: all its labels (the first 100, the most GitHub allows on an issue), the last 50 edits of the text and the last 100 label and title change events.
R11. Output: `{ version: 1, packs: [{ number, title, author, url, createdAt, items }], profiles }`, from the highest number to the lowest. `createdAt` goes out as `AAAA-MM-DD` (empty if the date does not have that format) and an invalid `number` becomes 0.
R11a. An issue with the label `profile` (form "Send a profile · Enviar um perfil") is a profile, even with `pack`: R2 and R6 to R10 apply to it, and its own rules are in `site/profile-showcase.md` R3 to R9.
**Action**
R12. Triggers: an issue with the `pack` or `profile` label that changes (label, edit, close, reopen), cron `23 8 * * *` and "Run workflow". Removing that label also triggers it, so the entry leaves the showcase on that run. Issue and cron runs only happen with `SA_AUTOMACAO=ligada`. "Run workflow" always runs.
R13. An edit to an approved issue by someone without write permission: `scripts/github.mjs back-to-review` removes the approval label under either name, adds `in-review` (was `em-analise`) and comments in English, then in Portuguese.
R14. The issue data reaches the script through an environment variable, never pasted into the command.
R15. If `data/community.json` changed, it commits and pushes as `github-actions[bot]`, rebasing on the branch first (`git pull --rebase`); if the push fails, it rebases and tries once more (`operations/gates-and-secrets.md` R25). Without a change, it does not commit.
R16. Permissions: `contents: write`, `issues: write`. 10-minute limit. Concurrency group `comunidade`, without canceling the run in progress.
R17. The repository it reads comes from `community.repository` in `data/config.json`, as `dono/repo` or a GitHub address. Empty or invalid, it uses `Howlks/specialist-gerenciador`.
R18. "Publish site" does not run from the showcase push. It runs when the showcase finishes with success, only with `SA_AUTOMACAO=ligada`, even if the showcase ran through "Run workflow". After an issue event it publishes only what is not online yet (`site-publishing-and-maintenance.md` R4a).
R19. On every run, the Action ensures the `pack`, `profile`, `approved` and `in-review` labels, with a fixed color and an "English · Português" description, renaming an old Portuguese label in place (`scripts/github.mjs labels`, `github-surfaces.md` R2).
R20. A community pack has no seal of its own: each item keeps its catalog seal and advanced-use warning.

**Public feed**
R21. One check, in the core (`readCommunityPacks`), decides which packs can be shown: a title that is not blank (cut at 80 characters), a `https://github.com/` address and at least one item still in the catalog; ids that left the catalog are dropped, an author login that is not a valid GitHub login (`GITHUB_LOGIN`, the same rule the contributors list of `catalog/repo.json` uses) and an avatar outside `avatars.githubusercontent.com` become empty, and an invalid `number` becomes 0. The site showcase, the contributors list of `catalog/repo.json` and the public feed all use it.
R22. The data build writes `catalog/community.json` and the site serves it as `/community.json`, so the window and anyone else read the approved packs without the site's code. It is a new public contract, so its keys are in English: `{ version: 1, generatedAt, packs: [{ number, title, author: { login, avatar }, url, createdAt, items }] }` (`operations/data-pipeline.md` R24), mapped by `buildCommunityFeed` from the packs R21 keeps; `data/community.json` and the site showcase keep their own keys (R11). The packs change only with `data/community.json` or the catalog; `generatedAt`, the time of the data build, changes on every build. The window reads the feed back through `readCommunityFeed`, which applies the same check to the English keys ([../manager/community.md](../manager/community.md) R2, R5).

## Files

- `scripts/github.mjs` — the labels and `back-to-review` (R13, R19)
- `scripts/community.mjs:29` — `repository`; `:78` — `needsReview`; `:94` — `buildCommunity`; `:173` — `searchIssues` (its `labels` option, default `["pack"]`, also serves the tips: `community-tips.md` R4)
- `packages/core/src/codes.ts:31` — `decodeCode`, reading the code
- `packages/core/src/community.ts` — `GITHUB_LOGIN`, `readCommunityPacks` and `buildCommunityFeed` (R21, R22)
- `scripts/data.mjs` — `shownPacks` and the write of `catalog/community.json` (R22)
- `apps/web/src/app/community.json/route.ts` — the `/community.json` route (R22)
- `.github/workflows/comunidade.yml` — Action; `:69` — rebase and single retry before the push (R15)
- `.github/workflows/publicar-site.yml:16` — publishing after the showcase
- `.github/ISSUE_TEMPLATE/pack.yml` — form
- `data/community.json` — showcase (0 packs today)
- `docs/COMMUNITY.md` — how to turn on Discussions, giscus and support

## Tests

- `apps/web/test/community.test.ts` — the query per approval label name, each issue once, and an approval event of either name (R2, R7); building the showcase, a code in standard base64 and a prefix inside another word (R3), repository from the config, the query asking for 100 labels and a pack label after the 20th (R10), pack edited after approval, reading the GraphQL API, pagination and errors
- `tests/test-workflows.mjs` — reads the Action as text: its triggers and the gate that leaves "Run workflow" free (R12), the issue data only in `env` and no `${{ }}` with event data in a `run` line (R14), the rebase before the push and the single retry (R15), permissions, 10-minute limit and concurrency group (R16), and "Publish site" running only after the showcase's success, with the gate (R18)
- `packages/core/test/community.test.ts` — the shared check, an invalid login made empty and the feed's English keys (R21, R22); `apps/web/test/logic.test.ts:279` — the site showcase through it; `apps/web/test/data.test.ts` — `/community.json` equal to `catalog/community.json` (R22)
- No test runs the Action itself: what the GitHub runner does with it (the labels of R19, the comment of R13) is only seen in a real run.

## Known failures

- No pack and no profile was sent yet, so the whole path (issue, approval, commit, publication) was never seen running with a real submission.
