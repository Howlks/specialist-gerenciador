# Specialist Agent

AI package manager: catalog, local manager, terminal and context controller. The code map is in `docs/ARCHITECTURE.md`.

## Every session

1. Read `docs/STATUS.md` and run `gh pr list`. Each open pull request that is not Dependabot's is a slice in progress: check out its branch (in its worktree) and continue from the handoff at the top of its description. None open: take the top of "Queue".
2. At most three slices at a time, in files that do not overlap, each in its own worktree. A slice is one change a user or a robot can see, small enough for one session. A new request becomes a line in "Queue"; it does not interrupt a slice.
3. Say the task type and the track in one line, then follow that flow in `docs/FLOWS.md`. Ask only when the type is unclear.
4. Push early: open the draft pull request at the first commit, with the slice brief and the handoff from `docs/FLOWS.md`.
5. Done means live, not merged: `npm run ship -- <PR>` exits 0. If the session ends earlier, push what is done and rewrite the handoff.

## Before you change anything

- Read the feature's spec in `docs/specs/` (the index is `docs/specs/README.md`). Only that one.
- Read the `AGENTS.md` of the module you change: each of the six (`apps/*`, `packages/*`) has one.
- If the behavior changes, change the spec in the same commit. A new feature starts with the spec, in `docs/specs/planned/`.
- A past decision and its reason are in `docs/adr/`. Read one only before changing that decision; a new one copies `0000-template.md`.

## Rules

- Work from `v3`. `main` is version 2, which is over.
- Node 22.22 or newer. `npm run check -- <module>` must pass before the commit; CI runs the full gate (`npm test`, `npm run typecheck` and the install test).
- Commits in English, in the conventional commits format, under the git identity of the person at the keyboard: no AI as author or co-author, no "generated with" line. One branch per slice, with a pull request, merged only with `npm run ship -- <PR>`; never a push to `v3` or `main`, never `--no-verify`, never a force push.
- A `fix` comes with a test that failed before it.
- Never open, print or log a secret, a token or a `.env` file.
- Infrastructure stays on free plans; anything else needs a decision in `docs/adr/` first.
- Dependencies with an exact version, published at least 7 days ago. Actions pinned by commit. The only exception to the 7 days: the project's own packages, published from a Howlks repository with npm trusted publishing. Today that is only `specialist-context`, and it still has an exact version (`docs/specs/operations/supply-chain.md` R9a). Do not use the exception for any other package.
- Business rules live in `packages/core`, only once. Site, manager and terminal use the same ones. The context controller's rules live in `specialist-context` (Howlks/specialist-agent); `packages/core/src/node/context-controller.ts` only wires it to the manager.
- All code and documentation are in English; public contracts (catalog keys, `SA_*` variables, URL parameters, file names in the home folder, i18n keys, issue form field ids) keep their names.
- GitHub-facing text (labels, discussion categories and forms, issue and PR forms, workflow, job and step names, and the text that bots or agents post) is English first, with the Portuguese translation after it ("Video suggestions · Sugestões de vídeos"). Names that code uses (labels, slugs, file names) are English only. A renamed label or title stays readable under its old name (`docs/specs/operations/github-surfaces.md`). CLI commands, subcommands and flags are in English; the Portuguese names of earlier versions stay accepted only as hidden aliases (`packages/cli/src/legacy-names.ts`, `docs/specs/core/cli-commands.md` R21) and never show in the help, messages, docs or anything the package writes. A new command or flag gets only an English name.
- Every screen text in Portuguese and English.
- Nothing changes on the user's machine without the user confirming. Another tool's configuration file is never rewritten if it could not be read.
- The security seal says "analisado" (analyzed), never "seguro" (safe).
- Not allowed in this repository: price, cost, revenue and business decisions; secrets of any kind.
