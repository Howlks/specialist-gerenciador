# CLI: roll back

> Status: ready · Area: core

## What it does

`specialist-agent rollback <id or key>` shows which version an item rolls back to and opens the manager on the confirmation. The terminal changes nothing: the rollback only runs after the click in the window.
How each type rolls back is in `docs/specs/manager/rollback-skip-whats-new.md`.

## Rules

R1. Accepts exactly one argument. Any other number of arguments is a usage error, with the message `rollback <id do catálogo ou chave>` and exit 1.
R2. Requires the agent running. Stopped: message `agent start` and exit 1.
R3. Reads the agent's state through the `boot` call, with the secret code from `agente.json` in the `Authorization: Bearer` header. It is the only call the terminal makes.
R4. Looks first for the exact key of the entry; then for the catalog id, in lowercase (its first entry that is in `previous`).
R5. Without the entry in `previous`: warns "Não há versão anterior guardada" and exits with 1. `previous` only brings items with a saved version and a way to roll back (non-null `rollbackHow`); before the first scan, it is empty.
R6. The agent saves the version before each update requested from the manager, only when there is a valid commit, version or pip packages. Up to 5 per item are kept; `previous` shows only the newest.
R7. After a successful rollback, the version used leaves the top. A new `rollback` shows the one saved before it.
R8. Shows: name, current version, target version, the date it was saved (`AAAA-MM-DD`) and the plan's code, when there is one. Without a version, each side shows the first 7 characters of the commit, or `?`.
R9. When the type does not roll back on its own (`how: pagina`), it warns that the manager will open the version's page.
R10. Opens the window at `/?rollback=<encoded key>` (written under the 3.2.0 name `voltar` until the cutover of `planned/english-names.md` R11) and, only after it opened, says "Confirme a volta no gerenciador". If the window does not open, that sentence does not show and the exit is 1.
R11. Accepts no flag. `--no-window` is rejected with a usage error. The help (`rollback -h` and the general help) shows `rollback <id ou chave>`, with one example by id and another by key (`skill:<nome>`).
R12. The call to the agent waits at most 30 s, counting the reading of the response. Timeout (`não respondeu em 30 s`), also when the agent sends the header and hangs before the data, network failure (`não consegui falar com o agente`), a response that is not JSON and a response with an error (the agent's sentence) come out as `Não consegui ler o estado do agente: …`, with the hint `agent status`, and exit 1, without an exception and without opening the window.
R13. The guarantee that the terminal changes nothing is in the agent: the `rollback` RPC only runs with the window's confirmation; without it, it keeps the request and refuses.
R14. The window only accepts in `?rollback=` (or `?voltar=`) a key of 1 to 200 characters with no control character (`ROLLBACK_KEY_RE`), so a skill folder with a space or an accent (`skill:Minha Skill`) rolls back too; any other key is ignored without a warning. The key only picks an entry that the agent looks up, and the rollback still needs the click (R13). The terminal checks the key with the same rule before opening the window: a key that fails prints an error with the key escaped (`JSON.stringify`), exits 1 and does not open the window.

## Files

- `packages/cli/src/commands/rollback.ts:30` — `agentRpc`, the call and the error sentences
- `packages/cli/src/commands/rollback.ts:63` — `findRollback`
- `packages/cli/src/commands/rollback.ts:81` — `rollback`
- `packages/cli/src/commands/rollback.ts:114` — `cmdRollback`
- `packages/cli/src/args.ts:22` — the `rollback` command; `args.ts:94`, no flag
- `packages/cli/src/commands/open.ts:41` — `openAt`, opens the window
- `apps/manager/src/agent/controller.ts:84` — `previous`, only what has a way to roll back
- `apps/manager/src/agent/versions.ts:60`, `:256`, `:202`, `:280` — `capture`, `antesDeAtualizar`, `todas`, `usada`
- `apps/manager/src/agent/rpc.ts:178` — the `rollback` RPC, with `inWindow`
- `apps/manager/src/interface/src/request-from-url.ts:28` — reading of `?rollback=`
- `apps/manager/src/shared/rollback-key.ts:5`, `:7` — `ROLLBACK_KEY_RE`, `isRollbackKey`: the check of R14 for the window and the terminal

## Tests

- `packages/cli/test/rollback.test.ts` — by key, by id, without a saved version, only the `boot` call, path opened and text shown; a key with a space and an accent opens the window, and one with a control character fails, escaped, without opening it (R14). No test for a stopped agent and `how: pagina`.
- `apps/manager/tests/interface/requests-and-modals.test.tsx` — the window reads a `?rollback=` key with a space and an accent and drops one with a control character or longer than 200 (R14).
- `packages/cli/test/flags-and-errors.test.ts` — timeout (also while reading the response), network, a response that is not JSON and an agent error (R12), the confirm sentence only after the window opens (R10), the usage message (R1) and the help with id and key (R11)

## Known failures

None.
