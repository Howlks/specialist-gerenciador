# Method gates

> Status: partial · Area: operations

## What it does

The checks that keep the way of working true without anyone remembering it: module boundaries, the size of what an agent reads, pull request policy, the guard of `v3`, the delivery commands and the watch on the robots. The way of working is the "Every session" block of `AGENTS.md`, the registry in `docs/STATUS.md` and the flows in `docs/FLOWS.md`. Each rule fails with a message that says what to do, because an agent reads it. R19 to R22 have code today. `docs/STATUS.md` follows R13, with no test yet.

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
R19. `.githooks/pre-push` refuses a push to `v3` or `main` of the product repository and says to open a pull request and merge it with `ship`. It knows the repository by the end of the remote address (`Howlks/specialist-gerenciador`, or its old name `HerbertJulio/specialist-agent`, in any letter case, with or without `.git`); another remote, such as a fork, is free. Inside GitHub Actions the hook does nothing, since the robots push there (`docs/adr/0002-v3-guard.md`). `npm install` and `npm ci` point `core.hooksPath` at `.githooks` through the `prepare` script, which never fails an install and changes nothing in CI, outside the top folder of a clone, or in a clone that already uses another hooks folder. The hook is a shell script kept with LF by `.gitattributes` and executable in the index.
R20. `npm run check -- <module>...` takes one or more of `manager`, `web`, `core`, `cli`, `sync`, `brand` and `root`, which is what lives outside the workspaces (`scripts/`, `tests/`, `.github/`, `data/` and `docs/`). For a workspace it runs its `typecheck` and its `test`, skipping the one it does not have (for `web`, `scripts/data.mjs` first when the generated `catalog/app.json` is not there); for `root`, `scripts/validate.mjs` and the `test:root` script, the same list of files that `npm test` runs. Then, once, it runs the spec reference check and, when they exist, the boundaries and context budget tests. It stops at the first step that fails and says how to run again. Without a module, or with an unknown one, it lists the names and exits with 2. It stops before any step when the running Node is older than `engines.node` in `package.json`, naming the version it needs, and when the dependencies are not installed.
R21. `npm run ship -- <PR>` refuses a pull request that is closed, a draft, not aimed at `v3`, in conflict, or with a check that failed, still runs or is missing: "Validate" and "Install test" must have ended in success, another check may have been skipped, and of a check that ran more than once only the latest attempt counts. Then it merges, with a merge commit, exactly the commit that was checked, and deletes the remote branch; when `gh` reports an error, the state of the pull request on GitHub decides whether it was merged. It follows the runs of the merge commit until all of them ended and the list is the same on two looks in a row. A run that fails ends it with 1; a run that waits for an approval is named once. It gives up after 45 minutes (`--wait <minutes>` changes that, up to 720), and running it again on the merged pull request keeps following. Last comes the live check of R22, tried for up to 5 minutes while npm or the site still show the previous version. It exits with 0 only when the change is live. It approves nothing: the `lancar` and `npm` environments stay with the owner.
R22. `npm run live` fetches `origin/v3` and compares the version in its root `package.json` with the `latest` version of the npm package (the name in `packages/cli/package.json`) and with `app.versao` in the site's `app.json` (the address in `marca.url` of `data/config.json`). It prints one line per target and exits with 0 when both carry the version, with 1 when one differs or does not answer, and with 2 for a wrong argument. With `--site <commit>` it passes when the last "Publish site" run for that commit ended in success: the check for a merge that releases no version. It only reads, and uses `gh` only for `--site`.

**Nothing fails in silence**
R23. "Robot watch · Vigia dos robôs" runs when a scheduled workflow, "Release" or "Publish site" ends. On a failure it opens one issue for that workflow ("Robot failing · Robô falhando:" and the workflow's name), or comments on the open one, with the link to the run. On the next success it closes the issue. It has `issues: write` only, checks out nothing and has no `SA_AUTOMACAO` gate, like the `cleanup` job (`operations/gates-and-secrets.md` R4a).
R24. `npm run health` runs every week and keeps one issue with: the robots failing, the branches older than 14 days with no pull request, the pull requests open for more than 7 days, and the specs with the `partial` status.

## Files

- `scripts/live.mjs:28` — `parseArgs`; `:36` — `readBranch`, the version, the package name and the site address on `origin/v3`; `:56` — `checkVersions` (R22); `:82` — `checkSite`, the `--site` mode; `:102` — `main` and the exit code
- `scripts/check.mjs:16` — `MODULES`; `:32` — `parseArgs`; `:39` — `nodeOk`; `:49` — `plan`, the steps of each module (R20); `:83` — `main` and the exit code
- `scripts/ship.mjs:57` — `judgeChecks`; `:72` — `refusal`, why a pull request is not merged; `:86` — `follow`, the runs of the merge commit; `:119` — `ship`, the merge and the live check (R21)
- `.githooks/pre-push` — the hook; `scripts/install-hooks.mjs:16` — `installHooks`; `.gitattributes` — LF for the hooks (R19)
- `package.json:24` — `test:root`, the list of root tests; `:31` — the `check`, `ship`, `live` and `prepare` scripts
- `docs/STATUS.md` — the registry (R13); `docs/FLOWS.md` — the flows; `.claude/commands/` — the `/slice`, `/bug` and `/handoff` shortcuts
- `docs/adr/0001-module-boundaries-check.md`, `docs/adr/0002-v3-guard.md` — the decisions behind R1 to R9 and behind R19 and R21

Planned, not in the repository yet:

- `tests/test-boundaries.mjs`, `tests/test-context-budget.mjs`, `tests/test-pr-policy.mjs`
- `scripts/pr-policy.mjs`, `scripts/health.mjs`; `package.json` (the `health` script, and `test` by pattern)
- `.github/workflows/validar.yml` (the `policy` job), `.github/workflows/robot-watch.yml`, `.github/workflows/health.yml`
- an `AGENTS.md` and a `CLAUDE.md` in each module

## Tests

- `tests/test-live.mjs` — the arguments; live and not live with made-up answers from git, npm and the site (another version, no answer, no version in the answer, `origin/v3` that cannot be read); `--site` with a run that ended in success, one that failed, one still running, none, and a commit that does not exist; the exit codes 0, 1 and 2 (R22)
- `tests/test-check.mjs` — the seven modules and a wrong one; the Node version against the range; the steps per module and the shared ones, which join only when their file exists; it stops at the first failing step and says how to run again; an old Node, no dependencies and no module stop before any step (R20)
- `tests/test-ship.mjs` — with made-up answers from `gh` and a clock that moves only when the script waits: the checks sorted into pending, failing and missing; a green pull request merged by its checked commit and followed to live; each refusal with no merge; a merged pull request only followed; a failed run; a run waiting for an approval and the wait running out; the live check tried again; `gh` refusing the merge (R21)
- `tests/test-hooks.mjs` — a real git against repositories in a temporary folder: a push to another branch passes, a push to `v3` or `main` of the product repository is refused with what to do, a fork is free, inside GitHub Actions the hook does nothing; the hook file has LF and is executable in the index; `installHooks` sets the folder, keeps another choice and does nothing in CI or outside a clone (R19)
- R1 to R18, R23 and R24: no test yet. Each script gets its `tests/test-*.mjs`, written before it, with made-up answers from `gh` and `npm` in place of the network.

## Known failures

- `npm run live` compares versions and does not know that a release is on its way. Between a merge that will release a version and the end of "Release", the three targets still agree on the previous version, and it passes. `ship` waits for the run first (R21); by hand, run it only after "Release" ended.
- A merge that touches neither `apps/web/`, `packages/`, `data/`, `catalog/` nor `scripts/` starts no "Publish site", so `--site` finds no run for it and fails. Nothing is published by such a merge: it is done when it is on `v3`.

- `tests/test-css-modules.mjs` is in no script, so it never runs. It fails today on `apps/manager/src/interface/src/features/versions/ReleaseChanges.tsx`, where a parameter named `s` hides the CSS module import `s` (R14).
- The "Protect v3" ruleset requires no pull request and no check, so the guard is local: `git push --no-verify` and the merge button on GitHub pass by the hook and by `ship` (R19, R21).
- "Publish site" builds without running the tests. It relies on every merge having passed "Validate".
- "Catalog security" pushes its data without running the tests, and a push by a robot starts no "Validate". On 2026-12-09 its commit left `v3` with two failing tests until the next pull request showed it.
- The index in `docs/specs/README.md` names a generator, `.claude/skills/spec-check/indice.mjs`, that is not in the repository.
