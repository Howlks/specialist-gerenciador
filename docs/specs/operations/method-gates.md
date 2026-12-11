# Method gates

> Status: partial · Area: operations

## What it does

The checks that keep the way of working true without anyone remembering it: module boundaries, the size of what an agent reads, pull request policy and the watch on the robots. The guard of `v3` and the delivery commands are in `operations/delivery-commands.md`. The way of working is the "Every session" block of `AGENTS.md`, the registry in `docs/STATUS.md` and the flows in `docs/FLOWS.md`. Each rule fails with a message that says what to do, because an agent reads it. R1 to R18, R23 and R23a have code today.

## Rules

**Module boundaries** (`scripts/boundaries.mjs`, `tests/test-boundaries.mjs`)
The six modules are `apps/manager`, `apps/web`, `packages/core`, `packages/cli`, `packages/sync` and `packages/brand`. The rules read what every code file in them imports (`import`, `export ... from`, `import()`, `require()`, `import.meta.glob()`, `vi.mock()`), tests and build scripts included; not the installed files, nor the built and static folders directly in a module (`dist`, `out`, `public`, a name that starts with a dot). An import reaches a module by its package name (`@specialist-agent/*`, `specialist-agent`) or by a path that lands in its folder: relative, `@/` in the site, `@repo/` in the manager, the link in `node_modules`. A module's own name is read as the path its `exports` give. The files outside the modules (`catalog/`, `data/`, `scripts/`) are not judged.
R1. `packages/core`, `packages/sync` and `packages/brand` import no other module.
R2. `apps/web` does not import the manager or the terminal. `apps/manager` does not import the site or the terminal.
R3. Where a module may import another, it uses the package name and a path that the other's `exports` declares, read as Node reads them, never a path into its folder. A module with no `exports` (the site, the terminal) is imported by none.
R4. In `apps/manager/src`, `interface` and `agent` do not import each other, and `shared` imports neither. Both may import `shared`.
R5. In `apps/web/src` the layers point one way: `app`, then `features`, then `components` and `lib`. `components` and `lib` import no feature, and nothing outside `app` imports it. A feature may import another feature.
R6. The files directly in `packages/core/src` and in `packages/core/src/backup` also run in the browser: they import no Node built-in, with or without `node:`, and no file of `src/node`.
R7. The known exceptions are a list in the test, 24 today: 5 for R2 and 15 for R3, all in tests, and 4 for R5. The test fails on a new violation and on a listed exception that is gone from the code, so the list only shrinks.
R8. A failure names the rule, the file and the import, and says how to fix it.
R9. The test counts `new Error(` in the `src` folders of the modules. The ceiling is a number in the test, 43 today, that only goes down: more fails, and fewer fails until the number is lowered. A new error that leaves a module is a class of that module with a `code`.

**Context budget** (`tests/test-context-budget.mjs`)
R10. Limits in characters: the root `AGENTS.md` 4,500; a module's `AGENTS.md` 2,000; `docs/STATUS.md` 5,000; `docs/FLOWS.md` 7,000; `docs/ARCHITECTURE.md` 6,000; a file in `docs/adr/` 2,500; a spec 16,000; the spec index `docs/specs/README.md` 20,000 (`planned/spec-index.md`). A character is a code point and a line end one; a spec is a `.md` file other than the index.
R11. The eleven specs above 16,000 today are listed in the test with their size. A listed spec may not grow, and it leaves the list when it fits. The list only shrinks.
R12. Each of the six modules has an `AGENTS.md`, and a `CLAUDE.md` whose only line is `@AGENTS.md`.
R13. `docs/STATUS.md` has the headings "Queue", "Parked" and "Delivered", with at most ten items under "Queue" and ten under "Delivered".

**No test outside the gate** (`package.json`)
R14. `npm test` runs every `tests/test-*.mjs` by pattern, with no list of files.

**Pull request policy** (`scripts/pr-policy.mjs`, the `policy` job of "Validate")
R15. One slice at a time: a pull request by someone who can write to the repository (author association `OWNER`, `MEMBER` or `COLLABORATOR`, bots aside) fails while that person has an earlier pull request still open, unless this one has the `urgent` label. The earlier one, the slice in progress, is not held by the later one. The message names the earlier pull request and says how to pass. An outside contributor and Dependabot are neither held nor counted.
R16. A pull request whose title has the type `fix`, read as the release reads a commit (`fix:`, `fix(scope):`, `fix!:`), and that changes a code file (`.ts`, `.tsx`, `.js`, `.mjs` or `.cjs`) under a `src` folder or under `scripts/` also adds or changes a test file (`*.test.ts`, `*.test.tsx` or `tests/test-*.mjs`). A deleted file is neither code nor a test, a test that was only moved does not count, and a file moved out of `src` was code. A style, an image or a data file asks for no test.
R17. Only people sign commits: no commit of the pull request has a bot or an AI tool as author, committer or in a `Co-authored-by` line, however loosely that line is written, or a "Generated with" or "Generated by" line with an AI tool, or a link to its vendor, right after those words. A tool is known by the name it signs with, by a mailbox no person has at its vendor's domain (`noreply@anthropic.com`, not `jane@anthropic.com`) or by its GitHub account, all listed in the script; a first name that people also have ("Claude", "Devin") is not enough. Any account marked `[bot]` fails, except `dependabot[bot]` and `github-actions[bot]`. The subject is not read, and a tool named later in a line is only a word: this product is a catalog of AI tools. The message says to close the pull request and make the commits again on a new branch, since a branch is never force-pushed.
R18. The job runs only on a pull request, only reads (`contents: read`, `pull-requests: read`) and installs nothing; its only credential is the job's own token. It gets the pull request number through `env` (`operations/gates-and-secrets.md` R27) and reads the title, the labels, the files and the commits from the API on every run, so a new label or a new title counts as soon as the job runs again. What it prints of a title, a name or a file stays on one line, and no name, address or line is read past 1,000 characters. `node scripts/pr-policy.mjs <PR>` exits with 0 when every rule passes, with 1 when one fails, one line per rule with what to do, and with 2 for a wrong argument or when GitHub does not answer. `ship` requires this check and judges the rules again before the merge (`operations/delivery-commands.md` R3). `pr-policy`, `ship`, `live` and `check` also answer when started through a link to the folder (`scripts/is-main.mjs`).

**Nothing fails in silence**
R23. "Robot watch · Vigia dos robôs" runs when a workflow with a schedule, "Release" or "Publish site" ends, unless a pull request started that run. A run that failed, timed out or could not start, and a run of the schedule that was cancelled (a job over its time limit ends so), opens one issue for that workflow ("Robot failing · Robô falhando:" and the workflow's name, on one line and up to 200 characters, with the `robot` label, created when missing), or comments on the open one, with the link to the run when it is the address of a run. The next run that passes comments and closes it, when the jobs that failed in the run of the issue ran and passed in this one; otherwise the issue stays open and nothing is written. Another cancelled run and a skipped one change nothing. The job has no `SA_AUTOMACAO` gate (`operations/gates-and-secrets.md` R4b): it reads the repository and the jobs of a run and writes issues only, runs `scripts/robot-watch.mjs` of the branch the workflow runs on, the default one for a finished run, never the commit of the run it watches, and installs nothing. One run at a time for each workflow watched. "Run workflow" takes a workflow name and a conclusion, to try it. `node scripts/robot-watch.mjs` exits with 0 when done or with nothing to do, with 1 when GitHub refuses, and with 2 when the run is not in the environment.
R23a. A robot that saves catalog data on `v3` runs `npm test` on what it is about to save, before the commit: "Update catalog" and the `varrer` job of "Catalog security". A push by a robot starts no "Validate", so this is the only check that commit gets.
R24. `npm run health` runs every week and keeps one issue with: the robots failing, the branches older than 14 days with no pull request, the pull requests open for more than 7 days, and the specs with the `partial` status.

## Files

- `scripts/pr-policy.mjs:49` — `earlierSlice` (R15); `:60` — `untestedFix` (R16); `:106` — `aiSignatures` (R17); `:132` — `judge`, one line per failing rule; `:159` — `main` and the exit code (R18); `scripts/is-main.mjs:9` — `isMain`
- `scripts/github.mjs:95` — `paged`, the lists the policy reads; `:33` — the `urgent` label; `:35` — the `robot` label
- `.github/workflows/validar.yml:35` — the `policy` job
- `package.json:24` — `test:root`, every `tests/test-*.mjs` by pattern (R14)
- `scripts/robot-watch.mjs:34` — `verdict`, what a finished run means; `:44` — `ranWhatFailed`, the jobs read before closing; `:68` — `watch`, the issue opened, commented on, closed or kept; `:94` — `main` and the exit code (R23)
- `.github/workflows/robot-watch.yml:10` — the workflows watched; `:38` — the `watch` job (R23); `scripts/github.mjs:122` — `runJobs`
- `.github/workflows/seguranca.yml:68`, `.github/workflows/atualizar-catalogo.yml:47` — "Test before saving" (R23a)
- `docs/STATUS.md` — the registry (R13); `docs/FLOWS.md` — the flows; `.claude/commands/` — the `/slice`, `/bug` and `/handoff` shortcuts
- `scripts/boundaries.mjs:44` — `specifiers`, what a file imports; `:98` — `judge`, the rule one import breaks and its fix (R1 to R6, R8); `:149` — `violations`; `:165` — `compare`, new and gone against the list (R7); `:172` — `bareErrors` (R9); `:196` — `readModules`
- `tests/test-boundaries.mjs:16` — `KNOWN`, the listed exceptions (R7); `:47` — `ERROR_CEILING` (R9)
- `docs/adr/0001-module-boundaries-check.md` — the decision behind R1 to R9
- `tests/test-context-budget.mjs:22` — `LISTED` (R11); `:64` — `problems`, every rule broken (R10 to R13)

Planned, not in the repository yet:

- `scripts/health.mjs`; `package.json` (the `health` script)
- `.github/workflows/health.yml`

## Tests

- `tests/test-pr-policy.mjs` — with made-up answers from the API: who waits for whom and the `urgent` label; a fix with each kind of test file, moved and deleted files, other titles; people, tools and bots in each place a commit is signed, and lines of any length; one line per failing rule, each kept on one line; the exit codes; the command started for real, also through a link (R15 to R18)
- `tests/test-workflows.mjs` — the `policy` job: only on a pull request, its permissions, the number through `env`, no install, every check `ship` needs is a job of "Validate" (R18); the watch: its list is every workflow with a schedule plus the release and the site, no gate, its permissions, one run at a time for each workflow, the inputs of "Run workflow", the run through `env`, no install (R23); `npm test` after the catalog build and before the commit in the two catalog robots (R23a); `tests/test-github.mjs` — the lists read page by page
- `tests/test-check.mjs` — `test:root` is the pattern, and every script in `tests/` matches it (R14); `tests/test-css-modules.mjs` runs again with it
- `tests/test-robot-watch.mjs` — with a made-up repository: what each conclusion and event means, a cancelled run of the schedule included; a failure opens the issue or comments on the open one; a success closes every open issue of that workflow and of no other, and only when the jobs that failed ran and passed; nothing is written for a run that means nothing; the name on one line and a link that is not a run left out; the exit codes (R23)
- `tests/test-boundaries.mjs` — with a made-up repository: every way a file names another, with comments and with no spaces; each of R1 to R6 broken and kept, by name and by path; an alias, a module's own name, the link in `node_modules` and a bundler's query read as paths; the `exports` as Node reads them; an import named twice; new and gone against the list; the whole message of each rule; the errors counted in `src` only; the modules read from a folder with installed, built and static files. Then this repository: nothing new, nothing listed that is gone, the errors at the ceiling (R1 to R9)
- `tests/test-context-budget.mjs` — this repository, and a made-up one with each limit crossed, a listed spec grown, fitting or gone, a module file missing or wrong, a registry heading missing or twice, each list marker (R10 to R13)
- R24: no test yet.

## Known failures

- The imports are read with patterns, not with a parser: a path built at run time and a list given to `import.meta.glob` are not seen, and an import written inside a text or a comment is read as real. A file read from the disk (`readFileSync`, `new URL`) and an `@import` or a `url()` in a CSS file are not imports to this test; `packages/brand` has no code file, so R1 judges nothing there today (R1 to R6).
- Only the review keeps a pull request from adding a line to a list of exceptions or of long specs, or raising a ceiling or a listed size, and a new error from having no `code` (R7, R9, R11).
- The scripts at the root read `packages/core/src` by path: the root is not a module, so nothing judges it (R3).
- A feature of the site imports any file of another feature: no feature has an `index.ts`. The reason is in `docs/adr/0001-module-boundaries-check.md` (R5).
- The `policy` job runs the script of the pull request itself, as the tests do, so a pull request that changes the script or the job is judged by its own version (R18).
- R17 knows the AI tools by a list in the script: a tool that signs like a person passes. GitHub lists 250 commits of a pull request at most, and the rest is not read.
- The check is as old as its last run: a label, a new title, or another pull request closed or opened again start none. "Re-run jobs" or a push refresh it; `ship` judges again (R15; `operations/delivery-commands.md` R3).
- "Publish site" builds without running the tests. It relies on every merge having passed "Validate".
- After a rebase that brings in new commits, "Catalog security" pushes without testing again; "Update catalog" builds and validates again, without the tests (R23a). "Author claim" and "Community showcase" save their data file after their own checks, without `npm test`.
- The watch only hears a run that ended: a robot that is switched off, or a schedule that GitHub stops after 60 days without activity in the repository, raises nothing. Nothing watches the watch itself (R23).
- A run started by a push, by hand or by another workflow that runs out of time ends as cancelled and raises nothing; `ship` follows "Release" and "Publish site" after a merge instead. A run of the schedule cancelled by hand, or because another run took its place, opens an issue that the next success closes (R23).
- GitHub keeps one waiting run for each group: when three runs of one workflow end while the watch is busy, the middle one is dropped unread (R23).
- "Author claim" and "Sync labels" have no schedule, so nothing watches them (R23).
- The tests of R23a run in the job that holds the token that can push, as in "Update catalog": a dependency of the tests would run with it.
- `node --test` with a pattern that matches no file exits with 0, and the test that pins the pattern is itself found by it (R14).
- The watch finds its issue by the exact title: a workflow that is renamed while failing leaves its issue open (R23).
- The index in `docs/specs/README.md` names a generator, `.claude/skills/spec-check/indice.mjs`, that is not in the repository, and has no limit (17,672 characters).
