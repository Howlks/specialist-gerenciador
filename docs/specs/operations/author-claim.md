# Author claim

> Status: ready · Area: operations

## What it does

The author of a catalog item claims it through a GitHub issue. The "Author claim · Pedido de autoria" Action checks the proof and comments the result; curation approves with the `approved` label (`aprovado` before the rename still counts, `github-surfaces.md` R3) and the Action records `claim` on the item. From then on the author proposes the item's description, links and videos by pull request. When curation merges one of them, the item gets `claim.reviewedAt` and the drawer and the item page show "O autor revisou" (Reviewed by the author) with the login.

## Rules

R1. The claim comes in through the "Claim an item · Reivindicar um item" form (`.github/ISSUE_TEMPLATE/claim.yml`), which adds the `claim` label. Like every GitHub-facing text of this feature (form, label description, workflow and step names, the comment), it is written in English first, with the Portuguese translation after it. The item comes from the first `/items/<id>` address or `?item=<id>` in the issue text, or else from the form's item field (the heading "Catalog item · Item do catálogo", or an older "Item do catálogo"); it must be in `data/catalog.json`.
R2. Issue proof: it counts only when the item repository's owner is a user (`owner.type` `User` in the GitHub API) and the issue author's login equals the owner's login the API returns (`owner.login`), without regard to case. A repository owned by an organization only accepts the file proof. The API follows the redirect of a transferred or renamed repository, so when its `full_name` differs from the item's `repo` (without regard to case) neither proof is checked: the claim fails with a "repo moved" comment, and curation updates the catalog first.
R3. File proof: the default branch of the item's repository has `.github/specialist-agent-claim`, and its text has the issue address (`https://github.com/<repositório>/issues/<n>`) not followed by another digit.
R4. The claim's login is always the issue author's. The Action comments in English and then, after a `---` rule, in Portuguese, which proof passed, or what is missing and how to add the file. It never approves. The robot keeps one comment per issue: the text starts with the hidden mark `<!-- specialist-agent-claim -->`, and each run updates the robot's comment that has it, or posts one when there is none. On an issue that already has the approval label (`approved`, or `aprovado` before the rename) it no longer says curation will review the claim.
R5. When curation adds `approved` (or `aprovado`), the Action checks the proof again. If it passes and the item has no claim from another login, it writes `claim: { login, since }` on the item in `data/catalog.json` (`since` is the day, `AAAA-MM-DD` in UTC), runs `scripts/validate.mjs` and pushes, before it comments; if the validation or the push fails, the comment only says that nothing was saved. A failed proof or a claim from another login writes nothing and is commented; the same login changes nothing. `catalog/catalog.json` follows on the next data build.
R6. `claim` on an item (`claimProblems`, in the core, read by the build validation): `login` a GitHub login (`GITHUB_LOGIN`), `since` an `AAAA-MM-DD` day, `reviewedAt` optional, a day not before `since`, and no other key.
R7. The mark comes from `reviewedClaim` in the core: only a valid claim with `reviewedAt`. The header of the drawer and of the item page shows "O autor revisou" (Reviewed by the author) and `@<login>`, linked to `https://github.com/<login>`. An approved claim without `reviewedAt` shows nothing.
R8. A claim lets the author propose by pull request the description (`sub`, `what`, `powers`, `run`, `note` and the same fields in `en`), links and videos (`videos`, `preview`). Curation adds `claim.reviewedAt` to the pull request, with the merge day, when it merges a change of these fields proposed by the claim's login. The order of items and packs, the stars (`gh`, `trending`), the seal (`security`), the install and the advanced use stay with curation.
R9. The mark says nothing about security: no text says "seguro", "segura", "safe" or "secure".

**Action**
R10. Triggers: an issue opened, edited, reopened or labeled, and "Run workflow" with the issue number. Issue runs only happen with `SA_AUTOMACAO=ligada`, on an issue with the `claim` label. It writes only when the run is the approval label being added (`approved`, or `aprovado` before the rename), or "Run workflow" on an issue that has one of them (`runPlan`: a pull request or an issue without `claim` gets no comment, and `--record` without the approval label writes nothing).
R11. The issue data and the token reach the script through environment variables, never pasted into the command (`operations/gates-and-secrets.md` R27). On every run it creates or forces the `claim` label.
R12. Permissions: `contents: write`, `issues: write`. 10-minute limit. One concurrency group for each claim, and one apart for its approval, on the job and without canceling the run in progress: with one group for all, a third claim would drop the one that waits (`operations/gates-and-secrets.md` R26). The push rebases first and tries once more (`operations/gates-and-secrets.md` R25).
R12a. A recorded claim is a commit in `data/catalog.json`, so "Publish site" runs after it; a claim that is only checked publishes nothing (`operations/site-publishing-and-maintenance.md` R4a).
R13. A network error reading the issue or the repository stops the script with exit code 1 and writes nothing; a repository that does not exist is a failed proof, commented.

**On the site**
R14. The account page lists, for the GitHub username the person types, the items whose `claim.login` is that login, with the mark of R7, and the items of that owner's repositories that have no claim, each with "Reivindicar" ("Claim"): a link to this form with the `item` field filled with the item's `/items/<id>` address ([../site/account-page.md](../site/account-page.md) R15 to R17). The page only filters the public catalog: the claim is still proved here, by R2 or R3.

## Files

- `scripts/claims.mjs:21` — `claimedItemId`; `:40` — `issueProof`; `:45` — `fileProof`; `:55` — `checkClaim`; `:69` — `withClaim`; `:105` — `claimComment`; `:151` — `runPlan` (R1 to R5, R10, R13)
- `packages/core/src/claim.ts:18` — `claimProblems`; `:33` — `reviewedClaim` (R6, R7)
- `scripts/validate.mjs` — `claim` in the build validation (R6)
- `apps/web/src/features/drawer/ItemDrawer.tsx` — `AuthorMark` in `ItemHeader` (R7)
- `apps/web/src/lib/i18n/texts/drawer.ts` — texts (R7, R9)
- `.github/ISSUE_TEMPLATE/claim.yml` — form
- `apps/web/src/features/community/submit.ts:47` — `claimItemUrl`, the form with its `item` field filled, from the account page (R14)
- `packages/core/src/author-projects.ts:41` — `authorProjects`, the items by claim login and the unclaimed items by owner (R14)
- `.github/workflows/claims.yml` — Action (R10 to R12)
- `CONTRIBUTING.md` and `docs/CURATION.md` — how to claim and how to approve (R8)

## Tests

- `tests/test-claims.mjs` — the item from the text and from the field, the issue proof only for the user owner, the file proof with the exact address, the check of both, a transferred or renamed repository refused, `runPlan` (skip and the write only with the approval label, `approved` or `aprovado`), the hidden mark and no review line after approval, recording the claim (new, same login, other login), the comment in English first and then Portuguese (R1 to R5)
- `packages/core/test/claim.test.ts` — the claim checks and the mark only with `reviewedAt` (R6, R7)
- `apps/web/test/item-page.test.tsx` — the mark on the item page and in the drawer, with the login link, and none without `reviewedAt` (R7, R9)
- `apps/web/test/account-projects.test.tsx:100` and `packages/core/test/author-projects.test.ts:35` — on the account page, the items by claim login ignoring case, the owner's unclaimed items with the form link filled with the `/items/<id>` address, and an item claimed by another login in neither list (R14)
- `tests/test-workflows.mjs` — triggers, gate, the write only on approval, the record before the one updated comment, permissions, limit and concurrency (R4, R5, R10 to R12)
- No test runs the Action itself: the label and the comment are only seen in a real run.

## Known failures

- Issue runs only happen with `SA_AUTOMACAO=ligada` (R10), which does not exist yet: until then a claim is only checked through "Run workflow".
- R8 is not checked by code: curation reads the author's pull request and refuses a change outside the allowed fields.
