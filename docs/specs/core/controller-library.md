# Controller: library

> Status: partial · Area: core

## What it does

Takes an item out of the AI's context without deleting it: the item goes to `~/.specialist-agent/biblioteca`, with the way back written down. The library code is `specialist-context` ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent), pinned at `2.1.0`); `specialist-agent library store|return|router|list` is the manager's interface to it.

## Rules

R1. How storing and returning work is the library's rule: [Controller, "Library"](https://github.com/Howlks/specialist-agent/blob/v2.1.0/docs/areas/controller.md#library). That covers what is manageable, the four levers, the manifest, the order of keys, the atomic write with `fsync`, the `.sa-bak` copy, the check that another program did not write the file in between, the move to another disk, deleting and copying without `fs.rmSync` alone or `fs.cpSync`, targets, `--all` and the description of a server without its arguments.
R2. The files are the ones the manager 3.2.0 wrote, at the same paths and with the same keys: `biblioteca/manifesto.json`, `perfis.json` and `mcp-medidas.json` in `~/.specialist-agent` ([the shared home folder](https://github.com/Howlks/specialist-agent/blob/v2.1.0/docs/areas/controller.md#the-shared-home-folder-contract-with-the-manager)). Nothing is migrated: a 3.2.0 store is read as it is, and returning everything puts each file back byte for byte.
R3. `library` without an action lists what is stored. Actions: `store` (alias `add`), `return`, `router` and `list`, plus the hidden Portuguese names (`core/cli-commands.md` R21). An unknown action is a usage error.
R4. `--ai` takes `claude`, `cursor`, `codex` or `all` (and the hidden `todas`); `claude-code` counts as `claude`. Another value is a usage error. Without `--ai` or with `all`, each target applies in the AI where it exists.
R5. `store` and `return` need a target or `--all`; without one, it is a usage error. `--dry-run` is the library's `simulate`: it shows what would change, without touching anything.
R6. `--project` works only with `library router` (a Cursor project rule, `controller-router-and-suggestion.md` R5); with any other action it is a usage error.
R7. Exit 1 when some item gave an error.
R8. The manager's own files use the library's file operations, with the same rules as R1: `remove` (delete and check), `copyTree`, `writeText` (temporary file, `fsync`, rename, a check of the text read before), `readConfigJson` and `move` (to another disk, with `SourceLeftError` when only the source stayed). That covers the agent's installation, update, vault and web data.
R9. The library also writes a server registration of the person's (`register`: only that key, never in the manifest's `criados`) and removes one with a copy in `~/.specialist-agent/removidos` first (`removeConnector`), and `store`/`unstore` take `noRouter`. The manager wraps the first two so its own `specialist-agent` connector is refused; the rules are in `planned/manage-cursor-and-codex.md` R5, R8 and R13.

## Files

- `packages/cli/src/commands/library.ts:64` — `library`; `:53` — `LIBRARY_ACTIONS`; `:16` — `showChange`, the result of a change
- `packages/cli/src/context-controller.ts:40` — `readAi` (R4)
- `packages/core/src/node/context-controller.ts:256` — `store`; `:257` — `unstore`; both give the router lines with the manager's names
- `apps/manager/src/agent/files.ts:62` — `writeText`; `:101` — `editConfig`; `:167` — `moveDir` (R8)
- `packages/cli/src/agent/installation.ts:77` — `copyPackage`; `:491` — `removeCreated`, which takes out what the controller created when the agent is removed with `--all-data` (R8)
- In the library: [library.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/library.ts), [files.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/files.ts), [store-format.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/store-format.ts) (the Portuguese keys on disk), [copy.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/copy.ts) and [remove.ts](https://github.com/Howlks/specialist-agent/blob/v2.1.0/src/core/node/controller/remove.ts)

## Tests

- `packages/cli/test/manager-store.test.ts:111` — a store written by 3.2.0: read whole, `profile pin` keeps the other keys, `profile --restore` and `library return --all` put every file back as it was, the agent's removal takes out what 3.2.0 created (R2)
- `packages/cli/test/controller.test.ts:297` — targets without `--ai`: missing or ambiguous exits with 1 and nothing changes; `:317` — store and return by name (R4, R7)
- `packages/cli/test/flags-and-errors.test.ts` — `--project` outside the router (R6)
- `apps/manager/tests/agent/atomic-write.test.ts` — the manager's writes and moves over the library, `SourceLeftError` (R8)
- `packages/cli/test/agent.test.ts:935` — `--all-data` takes out the router and the connector in every AI (R8)
- `packages/core/test/remove-from-ai.test.ts` and `packages/cli/test/install-ai.test.ts` — `removeConnector` and `register` through the manager, its connector refused (R9)
- The library's own tests: `test/core/servers.test.ts` (`register`, `removeConnector`, `noRouter`), `test/core/controller-library.test.ts`, `test/core/atomic-write.test.ts` and `test/core/remove-copy.test.ts`.

## Known failures

- `library router --dry-run` creates the router anyway: the command does not pass `flags.dryRun` to `ensureRouter` (`packages/cli/src/commands/library.ts:75`), though the library accepts `simulate` there.
- In the library: on Windows there is no folder `fsync`. In a power failure right after a move to another disk, the rename of the copy may not have persisted, with the source already deleted; the whole copy stays hidden (`.<name>.<pid>.<n>.sa-movendo`) until the next move to the same target.
- In the library: a stored server's configuration (env, headers, tokens) stays in plain text in `biblioteca/<ai>/mcp/*.json`, and so does a removed server's copy in `removidos/<ai>/mcp/*.json`; mode 600 restricts nothing on Windows.
- In the library: between the check that a file did not change and the rename there is a moment without protection. Suspected: an open Claude Code session can rewrite `~/.claude.json` afterwards, on top of the change.
