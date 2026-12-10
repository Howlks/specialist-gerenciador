# Method gates

> Status: partial · Area: operations

## What it does

The checks that keep the way of working true without anyone remembering it: module boundaries, the size of what an agent reads, pull request policy, the guard of `v3`, the delivery commands and the watch on the robots. The way of working is the "Every session" block of `AGENTS.md` and the registry in `docs/STATUS.md`; `docs/FLOWS.md` comes with R19 to R21. Each rule fails with a message that says what to do, because an agent reads it. Only R22 has code today. `docs/STATUS.md` follows R13, with no test yet.

## Rules

**Module boundaries** (`tests/test-boundaries.mjs`)
R1. `packages/core`, `packages/sync` and `packages/brand` import no internal package (`@specialist-agent/*` or `specialist-agent`).
R2. `apps/web` does not import the manager or the terminal. `apps/manager` does not import the site or the terminal.
R3. An import of another package uses the package name and a path that its `exports` declares, never a relative path that leaves the package.
R4. In `apps/manager/src`, `interface` and `agent` do not import each other. Both may import `shared`.
R5. In `apps/web/src/features`, a feature imports another only through that feature's `index.ts`.
R6. The files directly in `packages/core/src` and in `packages/core/src/backup` import no `node:` module.
R7. The known exceptions are a list in the test: nine today, six for R3 and three for R5. The test fails on a new violation and on a listed exception that is gone from the code, so the list only shrinks.
R8. A failure names the rule, the file and the import, and says how to fix it.
R9. The test counts `new Error(` in the `src` folders. The ceiling is a number in the test, 43 today, that only goes down. A new error that leaves a module is a class of that module with a `code`.

**Context budget** (`tests/test-context-budget.mjs`)
R10. Limits in characters: the root `AGENTS.md` 4,500; a module's `AGENTS.md` 2,000; `docs/STATUS.md` 5,000; `docs/FLOWS.md` 7,000; a file in `docs/adr/` 2,500; a spec 16,000.
R11. The eleven specs above 16,000 today are listed in the test with their size. A listed spec may not grow, and it leaves the list when it fits.
R12. Each of the six modules (`apps/manager`, `apps/web`, `packages/core`, `packages/cli`, `packages/sync`, `packages/brand`) has an `AGENTS.md`, and a `CLAUDE.md` whose only line is `@AGENTS.md`.
R13. `docs/STATUS.md` has the headings "Queue", "Parked" and "Delivered", with at most ten items under "Queue" and ten under "Delivered".

**No test outside the gate** (`package.json`)
R14. `npm test` runs every `tests/test-*.mjs` by pattern, with no list of files.

**Pull request policy** (`scripts/pr-policy.mjs`, job `policy` of "Validate")
R15. One slice at a time: a pull request by the repository owner fails when the owner has another open pull request, unless this one has the `urgent` label. The message names the other pull request.
R16. A pull request whose title starts with `fix` and that changes a file under a `src` folder or under `scripts/` also changes a test file (`*.test.ts`, `*.test.tsx` or `tests/test-*.mjs`).
R17. No commit of the pull request has an AI tool as author, committer or `Co-authored-by`, or a "Generated with" line. The subject is not read: this product's own subjects name AI tools. `dependabot[bot]` and `github-actions[bot]` pass.
R18. The job only reads (`contents: read`, `pull-requests: read`), uses no secret and gets event data through `env` (`operations/gates-and-secrets.md` R27).

**Guard of `v3` and delivery**
R19. `.githooks/pre-push` refuses a push to `v3` or `main` and says to open a pull request. `npm install` sets `core.hooksPath` to `.githooks` in the clone. Inside GitHub Actions the hook does nothing, since the robots push there (`docs/adr/0002-v3-guard.md`).
R20. `npm run check -- <module>` runs the `typecheck` and `test` of that workspace, then the boundaries and context budget tests. Without a module it lists the six names. It stops first, naming the version it needs, when the running Node is older than `engines.node` in `package.json`.
R21. `npm run ship -- <PR>` stops unless every check of the pull request ended in success, with none pending and with "Validate" and "Install test" present. Then it merges with a merge commit, deletes the branch, waits for "Release" or "Publish site" when the merge starts one, and runs `live`. It approves nothing: the `lancar` and `npm` environments stay with the owner.
R22. `npm run live` fetches `origin/v3` and compares the version in its root `package.json` with the `latest` version of the npm package (the name in `packages/cli/package.json`) and with `app.versao` in the site's `app.json` (the address in `marca.url` of `data/config.json`). It prints one line per target and exits with 0 when both carry the version, with 1 when one differs or does not answer, and with 2 for a wrong argument. With `--site <commit>` it passes when the last "Publish site" run for that commit ended in success: the check for a merge that releases no version. It only reads, and uses `gh` only for `--site`.

**Nothing fails in silence**
R23. "Robot watch · Vigia dos robôs" runs when a scheduled workflow, "Release" or "Publish site" ends. On a failure it opens one issue for that workflow ("Robot failing · Robô falhando:" and the workflow's name), or comments on the open one, with the link to the run. On the next success it closes the issue. It has `issues: write` only, checks out nothing and has no `SA_AUTOMACAO` gate, like the `cleanup` job (`operations/gates-and-secrets.md` R4a).
R24. `npm run health` runs every week and keeps one issue with: the robots failing, the branches older than 14 days with no pull request, the pull requests open for more than 7 days, and the specs with the `partial` status.

## Files

- `scripts/live.mjs:28` — `parseArgs`; `:36` — `readBranch`, the version, the package name and the site address on `origin/v3`; `:56` — `checkVersions` (R22); `:82` — `checkSite`, the `--site` mode; `:102` — `main` and the exit code
- `package.json:30` — the `live` script
- `docs/STATUS.md` — the registry (R13)
- `docs/adr/0001-module-boundaries-check.md`, `docs/adr/0002-v3-guard.md` — the decisions behind R1 to R9 and behind R19 and R21

Planned, not in the repository yet:

- `tests/test-boundaries.mjs`, `tests/test-context-budget.mjs`, `tests/test-pr-policy.mjs`
- `scripts/check.mjs`, `scripts/ship.mjs`, `scripts/pr-policy.mjs`, `scripts/health.mjs`
- `.githooks/pre-push`; `package.json` (the `check`, `ship`, `health` and `prepare` scripts, and `test` by pattern)
- `.github/workflows/validar.yml` (the `policy` job), `.github/workflows/robot-watch.yml`, `.github/workflows/health.yml`
- `docs/FLOWS.md`; an `AGENTS.md` and a `CLAUDE.md` in each module

## Tests

- `tests/test-live.mjs` — the arguments; live and not live with made-up answers from git, npm and the site (another version, no answer, no version in the answer, `origin/v3` that cannot be read); `--site` with a run that ended in success, one that failed, one still running, none, and a commit that does not exist; the exit codes 0, 1 and 2 (R22)
- R1 to R21, R23 and R24: no test yet. Each script gets its `tests/test-*.mjs`, written before it, with made-up answers from `gh` and `npm` in place of the network.

## Known failures

- `npm run live` compares versions and does not know that a release is on its way. Between a merge that will release a version and the end of "Release", the three targets still agree on the previous version, and it passes. Until `ship` waits for the run (R21), run it only after "Release" ended.
- A merge that touches neither `apps/web/`, `packages/`, `data/`, `catalog/` nor `scripts/` starts no "Publish site", so `--site` finds no run for it and fails. Nothing is published by such a merge: it is done when it is on `v3`.

- `tests/test-css-modules.mjs` is in no script, so it never runs. It fails today on `apps/manager/src/interface/src/features/versions/ReleaseChanges.tsx`, where a parameter named `s` hides the CSS module import `s` (R14).
- The "Protect v3" ruleset requires no pull request and no check (R19, R21).
- "Publish site" builds without running the tests. It relies on every merge having passed "Validate".
- "Catalog security" pushes its data without running the tests, and a push by a robot starts no "Validate". On 2026-12-09 its commit left `v3` with two failing tests until the next pull request showed it.
- On a Windows checkout the full gate does not pass: three cases of `tests/test-workflows.mjs` fail (the workflow files come with CRLF), and some tests of `packages/core` and `packages/cli` that run real git pass the 5 second limit on a busy machine. `npm test` took 7 minutes there.
- The index in `docs/specs/README.md` names a generator, `.claude/skills/spec-check/indice.mjs`, that is not in the repository.
