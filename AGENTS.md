# Specialist Agent

AI package manager: catalog, local manager, terminal and context controller. The code map is in `docs/ARCHITECTURE.md`.

## Before you change anything

- Read the feature's spec in `docs/specs/` (the index is `docs/specs/README.md`). Only that one.
- If the behavior changes, change the spec in the same commit. A new feature starts with the spec, in `docs/specs/planned/`.

## Rules

- Work from `v3`. `main` is version 2, which is over.
- Node 22.22 or newer. `npm test` and `npm run typecheck` must pass before the commit.
- Commits in English, in the conventional commits format, without mentioning AI. One branch per piece of work, with a PR; never a force push.
- Dependencies with an exact version, published at least 7 days ago. Actions pinned by commit.
- Business rules live in `packages/core`, only once. Site, manager and terminal use the same ones.
- All code and documentation are in English; public contracts (catalog keys, `SA_*` variables, URL parameters, file names in the home folder, i18n keys, issue labels) keep their names. CLI commands, subcommands and flags are in English; the Portuguese names of earlier versions stay accepted only as hidden aliases (`packages/cli/src/legacy-names.ts`, `docs/specs/core/cli-commands.md` R21) and never show in the help, messages, docs or anything the package writes. A new command or flag gets only an English name.
- Every screen text in Portuguese and English.
- Nothing changes on the user's machine without the user confirming. Another tool's configuration file is never rewritten if it could not be read.
- The security seal says "analisado" (analyzed), never "seguro" (safe).
- Not allowed in this repository: price, cost, revenue and business decisions; secrets of any kind.
