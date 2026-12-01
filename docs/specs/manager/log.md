# Log

> Status: partial · Area: manager

## What it does

The agent writes a log to disk to diagnose problems. Each event is a JSON line. No log call passes the secret code or account tokens; the promise of never carrying content from the user's files does not hold yet (see "Known failures").

## Rules

R1. File: `<home>/.specialist-agent/logs/agente.log`. `<home>` is the `SA_HOME` variable when set; without it, the home folder. The file is created with mode 600; the `logs` folder is created without a mode of its own.
R2. Line format: `{ts, nivel, servico: "specialist-agent", pid, mensagem, …extra}`. The `extra` fields come after and overwrite a fixed field with the same name.
R3. Levels: `info`, `aviso`, `erro`.
R4. Before each line, the agent reads the file size. Over 1 MB, the file becomes `agente.log.1` (only one, the previous one is overwritten) and another one starts.
R5. With no disk or no permission, the agent keeps working without logging.
R6. With `console` on (`agente iniciar` in the terminal), each line also goes to stderr. It goes out before the write attempt, even when the file cannot be written.
R7. Error messages are cut at 300 characters and go without a stack.
R8. What is logged today: agent up (port, version, whether it is an install), stopping, refused entry, failed call (method and error), failed request, new version ready, update failure, restart on the new version, failure to check for a version, failure to clean old versions and failure to load.
R9. No line carries the secret code, account tokens or content from the user's files.
R10. A failed call goes back to the HTTP client with 500 and `{ok: false, erro}`, with the same short text as the log. The `confirmar` error becomes 403 and is not logged. A failed request goes back with 500 and `{erro: "interno"}`.

## Files

- `apps/gerenciador/src/agente/log.ts:11` — writing and rotating the file
- `apps/gerenciador/src/agente/log.ts:39` — short error text
- `apps/gerenciador/src/agente/inicio.ts:45` — root from `SA_HOME` and creation of the log
- `apps/gerenciador/src/agente/env.ts:66` — `logs` folder
- `apps/gerenciador/src/agente/servidor.ts:298` — log and response of a failed call
- `apps/gerenciador/src/agente/servidor.ts:365` — log and response of a failed request

## Tests

- `apps/gerenciador/tests/agente/agente.test.ts:622` — one JSON line with `ts`, `nivel`, `servico`, `mensagem` and the extra field. Despite its name ("sem o código", without the code), it does not check the absence of the secret code or of a token.
- Rotation, no disk, console, cut at 300 characters and R9 and R10: no test.

## Known failures

- R9 does not hold for errors: `apps/gerenciador/src/agente/servidor.ts:298` writes the message of any error thrown by a method. On Node 22, the `JSON.parse` error carries a piece of the text read, and `fs` errors carry the full path. Nothing filters this. The same text goes back to the client in `servidor.ts:299`.
- The mode 600 in `apps/gerenciador/src/agente/log.ts:29` restricts nothing on Windows, and the folder in `log.ts:21` is created without a restricted mode.
- If the rotation's `renameSync` fails, the error is swallowed as "primeiro registro" (first entry) (`apps/gerenciador/src/agente/log.ts:26`) and the file grows without limit.
- An `extra` with `ts`, `nivel`, `servico`, `pid` or `mensagem` overwrites the fixed field (`apps/gerenciador/src/agente/log.ts:16`). Today no call does this.
- `statSync` on every line written (`apps/gerenciador/src/agente/log.ts:25`).
- Queue jobs do not go to the log: install, update, remove and their commands only exist in the job log, in memory. After a restart, there is no history of what was installed or removed.
- There is no audit log of who asked for each change (window, link, terminal or MCP connector).
- The window does not show the log; only the button that opens the data folder.
