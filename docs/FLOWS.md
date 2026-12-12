# Flows

How a slice goes from the queue to live. The queue is in [STATUS.md](STATUS.md); the checks named here are specified in [method gates](specs/operations/method-gates.md), and the commands in [delivery commands](specs/operations/delivery-commands.md).

## The slice

- A slice is one change that a user or a robot can notice, cut across whatever modules it needs, that fits one session.
- More than about 400 changed lines outside tests and docs: cut the scope and add what was cut to "Queue".
- Start: branch from `v3`, make the first commit (the failing test or the spec), open a draft pull request with the brief below.
- End: `npm run ship -- <PR>` exits 0. Its last step is the live check.
- A session that ends before that pushes what is done and rewrites the handoff in the description. Nothing stays only on the machine.
- At most three at a time is checked: a fourth open pull request of yours fails "Pull request policy" while three are open. Run them side by side only in files that do not overlap, each in its own worktree; `docs/STATUS.md` is updated by one of them at a time. After one is shipped or closed, or the fourth got the `urgent` label because it cannot wait, run the job again ("Re-run jobs").

```markdown
## Slice · Fatia
- Type and track · Tipo e trilha: bug | visual tweak | feature | refactor | docs and tooling · fast | robust
- Spec: docs/specs/<area>/<file>.md (R?, R?)
- Outcome · Resultado: <what a user or a robot can do when this is live>
- Left out · Fica de fora: <what was cut to fit one session; each cut is a line in "Queue">
- Done when · Pronto quando: `npm run ship` exits 0 and <one check anyone can repeat>

## Handoff · Bastão
- Did · Feito: <what is committed and pushed>
- Stopped at · Parou em: <the file, or the failing test and its message>
- Next command · Próximo comando: <the first command to run>
```

## Type and track

| Type | Track | Steps |
|---|---|---|
| Bug | fast | failing test, fix, `check`, pull request `fix:`, `ship` |
| Visual tweak | fast | change, `check`, before and after screenshots in the pull request, `ship` |
| Feature | robust | spec rules, tests for the rules, code, `check`, reviewer, pull request `feat:`, `ship`, screenshot of it live |
| Refactor | robust | no test changes, `check`, reviewer, pull request `refactor:`, `ship` |
| Docs, CI, tooling, dependencies | fast | change, `check`, pull request `docs:`, `ci:` or `chore:` (they release nothing), `ship` |

- Always robust, whatever the type: user data on disk, install and update, release and publishing, the security seal.
- A fast slice that needs a new rule or a second module: say so and switch to robust.
- Say the type and the track in one line before starting. Ask only when the type is unclear.

## Reviewer (robust track)

A new subagent that did not write the code. It gets the diff and the spec, and nothing else. It answers three questions: does each changed rule have a test, does the diff do something the spec does not say, does it cross a module boundary. Each finding is fixed or answered in the pull request before `ship`.

## Commands

| Command | What it does | Passes when |
|---|---|---|
| `npm run check -- <module>` | the Node version, then the types and the tests of that module (`manager`, `web`, `core`, `cli`, `sync`, `brand`, or `root` for what lives outside them), then the spec references | exit 0 |
| `npm test` and `npm run typecheck` | the full gate; CI runs it on every pull request | exit 0 |
| `npm run ship -- <PR>` | refuses a pull request with a failing, pending or missing check, or that breaks the policy at that moment; merges it; follows "Validate", "Release" and "Publish site" on the merge commit; ends with the live check | exit 0 |
| `npm run live` | compares the version on `v3` with npm and with the site's `app.json` | exit 0 |

A local push to `v3` or `main` is refused by the pre-push hook that `npm install` sets up. Never pass it with `--no-verify`.

"Pull request policy" also fails a commit signed by a bot or an AI tool (author, committer, `Co-authored-by` or a "Generated with" line). The way out: close it, make the commits again on a new branch, open a new pull request. Never a force push. To read a verdict before CI does: `node scripts/pr-policy.mjs <PR>`.

## Tests

- In `packages/core` the test comes before the code.
- A bug gets a test that fails before the fix. A `fix` pull request that changes code and no test file fails "Pull request policy".
- A test reads fixtures. It never reads live data or depends on today's date.
- A flaky test is fixed or deleted in the next slice. It is never run again until it passes.

## Preview and rollback

- Preview: `npm run build` then `npm run serve` for the site, `npm run app:preview` for the window. The screenshots go in the pull request, never in the repository.
- Rollback: revert the merge in a pull request whose commit starts with `revert:`, then `ship`. The steps, and what happens to a released version, are in [PUBLISHING.md](PUBLISHING.md#roll-back).

## Decisions

A choice that someone would otherwise reopen goes in `docs/adr/`, from the template, in the same pull request. Not for what a spec already records.
