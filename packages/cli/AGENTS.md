# packages/cli

The npm package `specialist-agent`: the terminal, the MCP connector, the local agent and the manager window, built into one file with esbuild (`scripts/package.mjs`). The same `.tgz` goes to npm and to the GitHub Release, and the site's installers download it.

## Work here

- `npm run check -- cli` before a commit: the types, then the tests (`test/`, Vitest).
- `npm run cli -- <command>` at the root runs the terminal from the code; `npm run build -w specialist-agent` builds `dist/`.
- The behavior is in `docs/specs/core/` (the commands and the `cli-*` specs).

## Boundaries

- It has no `exports`, so no module imports it (`docs/specs/operations/method-gates.md` R3). It imports `@specialist-agent/core` and the agent of `@specialist-agent/manager` by package name.

## Where things are

- One file per command in `src/commands/`; the arguments in `src/args.ts`, the help in `src/help.ts`.
- `src/legacy-names.ts`: the Portuguese names of earlier versions, as hidden aliases only. A new command or flag gets only an English name, and no help, message or doc shows an old one.

## Watch out

- `agent setup`, `agent uninstall`, `open` and `agent start` act on the real home folder, the shortcuts and the autostart: try them in the tests, with a made-up home, never on your machine.
- The version comes from the commits (`feat`, `fix`) through "Release"; never publish by hand.
