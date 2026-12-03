# Log

> Status: partial · Area: manager

## What it does

The agent writes a log to disk to diagnose problems. Each event is a JSON line. No line carries the secret code, account tokens, the path of the user's folders or content from the user's files (R9). The window does not show the log; Settings opens the data folder where it lives. Who asked for each change (the audit) is a separate log, planned after this one (`planned/team-policy.md`); the source of each job is already in its `tarefa` line (R8).

## Rules

R1. File: `<home>/.specialist-agent/logs/agente.log`. `<home>` is the `SA_HOME` variable when set; without it, the home folder. The file is created with mode 600 and the `logs` folder with 700 (Mac and Linux); on Windows the mode does not apply: the home folder is already only the user's.
R2. Line format: `{ts, nivel, servico: "specialist-agent", pid, mensagem, …extra}`. The `extra` fields come after; one with the name of a fixed field is dropped.
R3. Levels: `info`, `aviso`, `erro`.
R4. Before each line, the agent reads the file size. Over 1 MB, the file becomes `agente.log.1` (only one, the previous one is overwritten) and another one starts. If the rename fails (the file held open on Windows), the file is copied to `agente.log.1` when it can and then emptied; if it cannot be emptied either, the line is not written, so the file never grows without limit.
R5. With no disk or no permission, the agent keeps working without logging.
R6. With `console` on (`agente iniciar` in the terminal), each line also goes to stderr. It goes out before the write attempt, even when the file cannot be written.
R7. Error messages are cut at 300 characters and go without a stack. Before the cut, the error of a failed call, a failed request, the update and the start goes through `errorTextWithoutPath`: a path under the home folder, `SA_HOME`, `CLAUDE_CONFIG_DIR` or the base folder becomes `~`, and the piece of the text read that `JSON.parse` quotes (`Unexpected token 'a', "..." is not valid JSON`) becomes `JSON inválido`.
R8. What is logged today: agent up (port, version, whether it is an install), stopping, refused entry, failed call (method and error), failed request, new version ready, update failure, a downloaded version that left the disk before installing, restart on the new version, failure to check for a version, failure to clean old versions, failure to load and each finished job: a `tarefa` line with the action (`acao`: `install`, `update`, `enable`, `disable`, `remove` or `rollback`), the `ids` (catalog ids for an install, keys of what is installed for the rest), the result (`resultado`: the job's final state, `done`, `manual`, `error` or `canceled`) and the source (`origem`): `conector` when the job handles the MCP connector's request (`/api/pedido`), `link` when it handles a request left by a call without the window key, and `janela` otherwise. No command line, path or output of the job goes into it.
R9. No line carries the secret code, account tokens, the path of the user's folders or content from the user's files (R7).
R10. A failed call goes back to the HTTP client with 500 and `{ok: false, erro: "interno"}`; the cause stays only in the log, without paths and without pieces of JSON (R7). The `confirmar` error becomes 403 and is not logged; an invalid argument becomes 400 `{ok: false, erro: "argumento"}` and is logged as `argumento recusado`. A failed request goes back with 500 and `{erro: "interno"}`.

## Files

- `apps/manager/src/agent/log.ts:15` — writing the file; `:20` — rotating it
- `apps/manager/src/agent/log.ts:65` — short error text; `:81` — the error text without paths and without pieces of JSON
- `apps/manager/src/agent/start.ts:59` — root from `SA_HOME` and creation of the log
- `apps/manager/src/agent/env.ts:67` — `logs` folder
- `apps/manager/src/agent/server.ts:361` — log and response of a failed call
- `apps/manager/src/agent/server.ts:435` — log and response of a failed request
- `apps/manager/src/agent/controller.ts:241` — the `tarefa` line of each finished job; `apps/manager/src/agent/rpc.ts:314` — its source, from the pending request

## Tests

- `apps/manager/tests/agent/agent.test.ts:644` — one JSON line with `ts`, `nivel`, `servico`, `mensagem` and the extra field. Despite its name ("sem o código", without the code), it does not check the absence of the secret code or of a token.
- `apps/manager/tests/agent/agent.test.ts` — "the error text for the log has neither the piece of the file JSON.parse quotes nor the paths under the home, Claude Code and base folders" (R7, R9); "call failure: the response body has neither the message nor the path; the cause goes to the log without the folder path" and "call failure with a JSON.parse error: the log has the failure, not the piece of the text read" (R9, R10).
- `apps/manager/tests/agent/agent.test.ts` — "an extra field with the name of a fixed field is dropped" (R2); "the logs folder is only the user's (700) and the file 600, on Mac and Linux" (R1, skipped on Windows); "over 1 MB with a rotation that cannot rename" empties the file, and a normal rotation renames (R4).
- `apps/manager/tests/agent/requests-and-modals.test.ts` — "each job carries its source for the log" and "a finished job writes one tarefa line in the log: action, ids, result and source, without commands or paths" (R8).
- No disk, console and the cut at 300 characters: no test.

## Known failures

- A request that comes in the window's address (`?instalar=` from the site or from the terminal's `abrir`, a `specialist-agent://` link) stays in the window, which confirms it as its own action: its `tarefa` line says `janela`. The window does not pass the request's source to the agent.
