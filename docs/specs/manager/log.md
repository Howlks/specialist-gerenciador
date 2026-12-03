# Log

> Status: partial · Area: manager

## What it does

The agent writes a log to disk to diagnose problems. Each event is a JSON line. No line carries the secret code, account tokens, the path of the user's folders or content from the user's files (R9).

## Rules

R1. File: `<home>/.specialist-agent/logs/agente.log`. `<home>` is the `SA_HOME` variable when set; without it, the home folder. The file is created with mode 600; the `logs` folder is created without a mode of its own.
R2. Line format: `{ts, nivel, servico: "specialist-agent", pid, mensagem, …extra}`. The `extra` fields come after and overwrite a fixed field with the same name.
R3. Levels: `info`, `aviso`, `erro`.
R4. Before each line, the agent reads the file size. Over 1 MB, the file becomes `agente.log.1` (only one, the previous one is overwritten) and another one starts.
R5. With no disk or no permission, the agent keeps working without logging.
R6. With `console` on (`agente iniciar` in the terminal), each line also goes to stderr. It goes out before the write attempt, even when the file cannot be written.
R7. Error messages are cut at 300 characters and go without a stack. Before the cut, the error of a failed call, a failed request, the update and the start goes through `errorTextWithoutPath`: a path under the home folder, `SA_HOME`, `CLAUDE_CONFIG_DIR` or the base folder becomes `~`, and the piece of the text read that `JSON.parse` quotes (`Unexpected token 'a', "..." is not valid JSON`) becomes `JSON inválido`.
R8. What is logged today: agent up (port, version, whether it is an install), stopping, refused entry, failed call (method and error), failed request, new version ready, update failure, restart on the new version, failure to check for a version, failure to clean old versions and failure to load.
R9. No line carries the secret code, account tokens, the path of the user's folders or content from the user's files (R7).
R10. A failed call goes back to the HTTP client with 500 and `{ok: false, erro: "interno"}`; the cause stays only in the log, without paths and without pieces of JSON (R7). The `confirmar` error becomes 403 and is not logged; an invalid argument becomes 400 `{ok: false, erro: "argumento"}` and is logged as `argumento recusado`. A failed request goes back with 500 and `{erro: "interno"}`.

## Files

- `apps/manager/src/agent/log.ts:11` — writing and rotating the file
- `apps/manager/src/agent/log.ts:42` — short error text; `:58` — the error text without paths and without pieces of JSON
- `apps/manager/src/agent/start.ts:59` — root from `SA_HOME` and creation of the log
- `apps/manager/src/agent/env.ts:66` — `logs` folder
- `apps/manager/src/agent/server.ts:338` — log and response of a failed call
- `apps/manager/src/agent/server.ts:412` — log and response of a failed request

## Tests

- `apps/manager/tests/agent/agent.test.ts:625` — one JSON line with `ts`, `nivel`, `servico`, `mensagem` and the extra field. Despite its name ("sem o código", without the code), it does not check the absence of the secret code or of a token.
- `apps/manager/tests/agent/agent.test.ts` — "the error text for the log has neither the piece of the file JSON.parse quotes nor the paths under the home, Claude Code and base folders" (R7, R9); "call failure: the response body has neither the message nor the path; the cause goes to the log without the folder path" and "call failure with a JSON.parse error: the log has the failure, not the piece of the text read" (R9, R10).
- Rotation, no disk, console and the cut at 300 characters: no test.

## Known failures

- The mode 600 in `apps/manager/src/agent/log.ts:29` restricts nothing on Windows, and the folder in `log.ts:21` is created without a restricted mode.
- If the rotation's `renameSync` fails, the error is swallowed as "primeiro registro" (first entry) (`apps/manager/src/agent/log.ts:26`) and the file grows without limit.
- An `extra` with `ts`, `nivel`, `servico`, `pid` or `mensagem` overwrites the fixed field (`apps/manager/src/agent/log.ts:16`). Today no call does this.
- `statSync` on every line written (`apps/manager/src/agent/log.ts:25`).
- Queue jobs do not go to the log: install, update, remove and their commands only exist in the job log, in memory. After a restart, there is no history of what was installed or removed.
- There is no audit log of who asked for each change (window, link, terminal or MCP connector).
- The window does not show the log; only the button that opens the data folder.
