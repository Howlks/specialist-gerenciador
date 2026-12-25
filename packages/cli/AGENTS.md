# packages/cli

The npm package `specialist-agent`: the terminal, the MCP connector, the local agent and the manager window, built with esbuild into `dist/` (`scripts/package.mjs`). The same `.tgz` goes to npm and to the GitHub Release, and the site's installers download it.

## Work here

- `npm run check -- cli` before a commit: the types, then the tests (`test/`, Vitest).
- `npm run cli -- <command>` at the root runs the terminal from the source; `npm run build -w specialist-agent` builds `dist/`.
- The behavior is in `docs/specs/core/` (the commands and the `cli-*` specs).

## Boundaries

- It has no `exports`, so no module imports it (`docs/specs/operations/method-gates.md` R3). It imports `@specialist-agent/core`, the agent and `shared/*` of `@specialist-agent/manager`, and the library `specialist-context`.

## Where things are

- A command: its file in `src/commands/` (the MCP connector in `src/mcp/`), its arguments in `src/args.ts`, its dispatch in `src/run.ts`, its help in `src/help.ts`. The agent's install, shortcuts and autostart are in `src/agent/`.
- Commands, subcommands and flags have English names only, with no Portuguese alias (`docs/specs/core/cli-commands.md` R21).
- Every text a person reads is a pair: `tx('texto', 'text')` (`say` of `src/lang.ts`), read when it is shown, never in a constant of the module (R22). `test/english.test.ts` fails when Portuguese shows in English.

## Watch out

- `agent setup`, `agent uninstall`, `open` and `agent start` act on the real home folder, the shortcuts and the autostart: try them in the tests, with a made-up home, never on your machine.
- The version comes from the commit types, through "Release": `feat` a minor; `fix`, `perf`, `refactor` and `revert` a patch. Never publish by hand.
- Only erasable TypeScript (`erasableSyntaxOnly`), imports with the `.ts` extension: `npm run cli` runs the source as it is.
