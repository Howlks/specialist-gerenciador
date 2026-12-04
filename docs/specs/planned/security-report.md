# Security report

> Status: planned · Area: core and manager

## What it does

A command and a button generate the report of what is installed in the AIs on this computer: each item's seal, what was left outside the catalog and the risk signals in the configuration. The report is a file the user decides whom to show. Nothing leaves the computer.

## Rules

R1. `specialist-agent report` reads the controller's inventory in the present AIs (Claude Code, Cursor and Codex) and the loaded catalog. `--ai` limits it to one. It only reads: it does not write configuration or make network requests (only `--update` downloads the catalog).
R2. Each installed thing goes into one of three lists: from the catalog, with the effective seal, the check date and the count of findings per level; at `risco`, when the effective seal is `risco`; outside the catalog, with no seal, with the text "não lido".
R3. Configuration signals, one per line, with the file and the item name and without the value: a secret in plain text in a connector's command, arguments, address or `env`; a connector over `http:`; a connector without a pinned version (`@latest` or no version); `permissions.defaultMode` set to `bypassPermissions` in Claude Code's `settings.json`.
R4. What counts as a secret: an `env` key whose name has `KEY`, `TOKEN`, `SECRET` or `PASSWORD` with a value that is not a variable reference (`${...}`), and an argument or address with a value in a known key format.
R5. The report never carries a secret value, file content, project name or the home folder spelled out: the path comes out with `~`.
R6. Output: text in the terminal; `--file <path>` writes Markdown; `--json` prints JSON. Without `--file`, nothing goes to disk. A file that already exists is only replaced with `--overwrite`.
R7. The header carries the date, the Specialist Agent version, the catalog date and two fixed warnings: "analisado" does not mean "seguro", and an item outside the catalog was not read.
R8. Exit code: 0 with no item at `risco` and no plain-text secret; 2 with any. `--no-fail` always exits with 0.
R9. In the window, the Installed screen gets "Relatório de segurança", with the same content. "Salvar" ("Save") asks for the folder and the window key, like every write (`manager/window-confirmation.md`); viewing the report does not.
R10. The computation lives in the core, once: terminal and window call the same function.
R11. Every text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure" outside the warnings of R7.

## Files

- `specialist-context: src/core/controller/relatorio.ts` (new, pure) — lists, signals and format (R2 to R5, R7, R10)
- `packages/cli/src/commands/report.ts` (new) — output, file and exit code (R1, R6, R8)
- `packages/cli/src/args.ts:12` and `:15` — `report` command and the new flags
- [specialist-context mcp-description.ts](https://github.com/Howlks/specialist-agent/blob/v1.0.0/src/core/controller/mcp-description.ts) — the connector description, which already comes out without arguments or the full address (`core/controller-library.md` R18) and is what the report shows (R5)
- [specialist-context claude.ts](https://github.com/Howlks/specialist-agent/blob/v1.0.0/src/core/node/controller/claude.ts) — Claude Code inventory (R1)
- `apps/manager/src/agent/rpc.ts:132` — new read call, next to `scan`, and the save call, with the key (R9)
- `apps/manager/src/interface/src/features/installed/` — button and screen (R9)

## Tests

- `packages/core/test/relatorio.test.ts` (new) — the three lists; each signal of R3; a variable reference does not count; secret value and project name out of the output; path with `~`; header warnings (R2 to R5, R7).
- `packages/cli/test/report.test.ts` (new), with a fake home — `--ai`; `--file` and `--overwrite`; `--json`; codes 0 and 2; no network request (fake `fetch` that fails); same configuration afterwards (R1, R6, R8).
- `apps/manager/tests/agent/core.test.ts` — view without the key, save with the key (R9).

## Known failures

- The window's scanner only sees Claude Code (`manager/scan-installed.md`, "Known failures"); the report uses the core controller's inventory, which reads the three AIs.
- An item outside the catalog comes out as "não lido" until `planned/analyze-outside-item.md`.
- Outside this spec: a report of several computers together; sending the report to someone; usage over the last 30 days (`manager/usage.md`).
