# CLI: roll back

> Status: ready · Area: core

## What it does

`specialist-agent rollback <id or key>` shows which version an item goes back to, asks and goes back, by the window's own code (`cli-update-and-list.md` R1).
How each type rolls back is in `docs/specs/manager/rollback-skip-whats-new.md`.

## Rules

R1. Accepts exactly one item. Any other number is a usage error, with the message `rollback <id do catálogo ou chave>` and exit 1. Flags: `--yes` and `--dry-run`.
R2. The agent does not have to run. When it runs and has a job, the terminal stops (`cli-update-and-list.md` R1).
R3. Finds the item as `cli-update-and-list.md` R2 says. With several entries (an item in two AIs), the first one with a kept version.
R4. Without a kept version: warns "Não há versão anterior guardada" and exits with 1. What was typed is shown escaped (`JSON.stringify`).
R5. The version is kept before each update made by the window or the terminal, only when there is a valid commit, version or pip packages. Up to 5 per item are kept; `previous` shows only the newest. After a successful rollback, the version used leaves the top.
R6. Shows: name, current version, target version, the date it was kept (`YYYY-MM-DD`), the plan's code, when there is one, what each connector of the item runs (with no secret, and a hidden character as its code) or, for a plugin, the catalog items its connectors are, and the commands. Without a version, each side shows the first 7 characters of the commit, or `?`.
R7. Asks `[y/N]`; `--yes` does not ask, `--dry-run` only shows, and without a terminal and without `--yes` it exits with 1 and changes nothing. An item the team policy refuses does not go back.
R8. When the type does not roll back on its own (`how: page`), it prints the address of the version's page and changes nothing.
R9. A failed rollback exits with 1 and the kept version stays kept.
R10. A call to a running agent waits at most 30 s, counting the reading of the response. Timeout, network failure, a response that is not JSON and an error of the agent come out as a sentence with the hint `agent status`, and exit 1.
R11. The window still opens a rollback from its address (`?rollback=`): a key of 1 to 200 characters with no control character (`ROLLBACK_KEY_RE`); any other is ignored, and it needs the click.

## Files

- `packages/cli/src/commands/rollback.ts` — `findRollback`, `cmdRollback`
- `packages/cli/src/agent/rpc.ts` — `agentRpc`, the call and the error sentences (R10)
- `apps/manager/src/agent/versions.ts` — `capture`, `beforeUpdate`, `all`, `markUsed`, `rollbackSteps`
- `apps/manager/src/interface/src/request-from-url.ts`, `apps/manager/src/shared/rollback-key.ts` — `?rollback=` (R11)

## Tests

- `packages/cli/test/rollback.test.ts` — by key, name and id, and with the item in two AIs (R3)
- `packages/cli/test/installed-in-terminal.test.ts` — the simulation and the rollback with a real git, no kept version, an npm program and a plugin's page (R4, R6, R7, R8)
- `packages/cli/test/connector-shown.test.ts` — what a connector runs in the plan, in both languages and without a secret (R6)
- `packages/cli/test/flags-and-errors.test.ts` — the errors of the call to the agent (R10), the usage message (R1) and the help
- `apps/manager/tests/interface/requests-and-modals.test.tsx` — the window's address (R11)

## Known failures

- The page of a plugin's version is a search in the Releases of its repository: a project that publishes no Release shows an empty list.
