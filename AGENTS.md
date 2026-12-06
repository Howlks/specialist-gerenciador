# Specialist Agent

AI package manager: catalog, local manager, terminal and context controller. The code map is in `docs/ARCHITECTURE.md`.

## Before you change anything

- Read the feature's spec in `docs/specs/` (the index is `docs/specs/README.md`). Only that one.
- If the behavior changes, change the spec in the same commit. A new feature starts with the spec, in `docs/specs/planned/`.

## Rules

- Work from `v3`. `main` is version 2, which is over.
- Node 22.22 or newer. `npm test` and `npm run typecheck` must pass before the commit.
- Commits in English, in the conventional commits format, without mentioning AI. One branch per piece of work, with a PR; never a force push.
- Dependencies with an exact version, published at least 7 days ago. Actions pinned by commit. The only exception to the 7 days: the project's own packages, published from a Howlks repository with npm trusted publishing. Today that is only `specialist-context`, and it still has an exact version (`docs/specs/operations/supply-chain.md` R9a). Do not use the exception for any other package.
- Business rules live in `packages/core`, only once. Site, manager and terminal use the same ones. The context controller's rules live in `specialist-context` (Howlks/specialist-agent); `packages/core/src/node/context-controller.ts` only wires it to the manager.
- All code and documentation are in English; public contracts (catalog keys, `SA_*` variables, URL parameters, file names in the home folder, i18n keys, issue form field ids) keep their names.
- GitHub-facing text (labels, discussion categories and forms, issue and PR forms, workflow, job and step names, and the text that bots or agents post) is English first, with the Portuguese translation after it ("Video suggestions · Sugestões de vídeos"). Names that code uses (labels, slugs, file names) are English only. A renamed label or title stays readable under its old name (`docs/specs/operations/github-surfaces.md`). CLI commands, subcommands and flags are in English; the Portuguese names of earlier versions stay accepted only as hidden aliases (`packages/cli/src/legacy-names.ts`, `docs/specs/core/cli-commands.md` R21) and never show in the help, messages, docs or anything the package writes. A new command or flag gets only an English name.
- Every screen text in Portuguese and English.
- Nothing changes on the user's machine without the user confirming. Another tool's configuration file is never rewritten if it could not be read.
- The security seal says "analisado" (analyzed), never "seguro" (safe).
- Not allowed in this repository: price, cost, revenue and business decisions; secrets of any kind.
