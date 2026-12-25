# Security report

> Status: ready · Area: core and manager

## What it does

A command and a button generate the report of what is installed in the AIs on this computer: each item's seal, what was left outside the catalog, the risk signals in the configuration, and Claude Code's hooks and permission rules. The report is a file the user decides whom to show. Nothing leaves the computer.

## Rules

R1. `specialist-agent report` reads the controller's inventory in the present AIs (Claude Code, Cursor and Codex), every MCP server they see (the user's, the open project's and the plugins') and the loaded catalog. `--ai` limits it to one (`all`: every present AI). It only reads: it does not write configuration or make network requests (only `--update` downloads the catalog). The manager's own router and connector (`specialist-router`, `specialist-agent`, also as a plugin) and the library's are left out of the lists; of the connector's signals only its expected one goes (`npx -y specialist-agent` without a version): a plain-text secret or an `http:` address under that name stays.
R2. Each installed thing, the instruction files aside, goes into one of three lists: from the catalog, with the effective seal, the check date and the count of findings per level; at `risco`, when the effective seal is `risco`; outside the catalog, with no seal, with the text "não lido". Then Claude Code's hooks, one per line: event, matcher, source (managed policy, user, project, local, plugin, skill, subagent), on or off, what turns it off, whether its output enters the conversation, the target (a command's executable, an address's origin, an `mcp_tool`'s server and tool) and the file. Then the permission rules (list, source, rule, file), with a broad allow rule (everything of a tool that runs, writes or fetches, as `Bash` or `Bash(*)`) marked and listed again apart, and every settings file with `permissions.defaultMode` set to `bypassPermissions`. The managed policy is only read. Project and local settings are read only for the open project: the terminal's current folder when it is not the home folder; the window reads none. A settings file that cannot be read is listed with a fixed reason (the file system code, "JSON inválido" or the front matter that cannot be read), never the parser's message, which quotes the file; nothing of it is read.
R3. Configuration signals, one per line, with the file and the item name and without the value: a secret in plain text in a connector's command, arguments, address, `env` or `headers`, or in a hook's command or address; a connector over `http:`; a connector without a pinned version (`@latest` or no version, in what `npx`, `uvx`, `bunx` or `pnpm dlx` runs); `permissions.defaultMode` set to `bypassPermissions` in a Claude Code settings file.
R4. What counts as a secret: an `env` or `headers` entry whose name ends a word with `KEY`, `TOKEN`, `SECRET` or `PASSWORD` (`API_KEY`, not `MAX_TOKENS`), or a credential header (`Authorization`), with a value that is not a variable reference (`${...}`) or a plain number or yes/no; and any value, argument, address or hook command in a known key format.
R5. The report never carries a secret value (it is masked), file content (not even in the reason of an unreadable file), project name or the home folder spelled out: a path under the home comes out with `~`, the open project's folder as `<projeto>`, also inside a hook's target and matcher and a permission rule.
R6. Output: text in the terminal; `--file <path>` also writes Markdown; `--json` prints JSON with English keys. Without `--file`, nothing goes to disk. A file that already exists is only replaced with `--overwrite`; without it, the command exits with 1 before reading anything. `--overwrite` without `--file`, and `--file` with `--json`, are usage errors. With `--json`, the messages (`--update`, a missing AI) go to stderr.
R7. The header carries the date, the Specialist Agent version, the catalog date and two fixed warnings: "analisado" does not mean "seguro", and an item outside the catalog was not read.
R8. Exit code: 0 with no item at `risco` and no plain-text secret (a hook's included); 2 with any. `bypassPermissions` and broad rules do not change it. `--no-fail` always exits with 0.
R9. In the window, the Installed screen's top bar gets "Relatório de segurança", which opens the view with the same content: header, warnings, at risk, signals, from the catalog, outside, hooks, permission rules, `bypassPermissions` and broad rules. Viewing does not need the window key; the agent builds the report in the window's language, so the reasons of an unreadable file match it. "Salvar" ("Save") asks for the window key, like every write (`manager/window-confirmation.md`), then for the folder; it writes `specialist-agent-security-report-<date>.md` in the window's language, never replaces a file (`-2`, `-3`... instead) and tells the path with `~`. "Salvar" stays off while a save runs.
R10. The computation lives once: the library's pure `buildSecurityReport`, read through `createContextController().securityReport` in `packages/core`; terminal and window call the same function, and the Markdown comes from the same `securityReportMarkdown`.
R11. Every text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure" outside the warning of R7.

## Files

- [specialist-context security-report.ts](https://github.com/Howlks/specialist-agent/blob/v3.2.2/src/core/controller/security-report.ts) — `buildSecurityReport`, lists, signals, hooks and permissions, masking and the three formats (R2 to R5, R7, R8); [hooks-and-permissions.ts](https://github.com/Howlks/specialist-agent/blob/v3.2.2/src/core/node/controller/hooks-and-permissions.ts) — the read of hooks and rules (R2); [secrets.ts](https://github.com/Howlks/specialist-agent/blob/v3.2.2/src/core/controller/secrets.ts) — what counts as a secret (R4)
- `packages/core/src/node/context-controller.ts:214` — `withoutManagerItems`; `:194` `unreadableReason`, the fixed reason of an unreadable file; `:288` `managerSignals`, the manager connector's signals, which the library skips as its own old name; `:321` the controller's `securityReport` (R1, R2, R5, R8, R10)
- `packages/core/src/node/security-report.ts:15` — `inLanguage`; `:27` `reportMarkdown`; `:36` `homeTilde`; `:52` `writeReportFile`; `:63` `saveReportIn` (R5, R6, R9)
- `packages/cli/src/commands/report.ts:39` — `report`: flags, output, file and exit code (R1, R6, R8)
- `packages/cli/src/args.ts:133` — `report` and its flags; `packages/cli/src/help.ts` — `report` topic
- `apps/manager/src/agent/security-report.ts:21` — `createSecurityReports`, the window's read and save (R9)
- `apps/manager/src/agent/rpc.ts:509-510` — `securityReport` and `saveSecurityReport`, the save with the key (R9)
- `apps/manager/src/interface/src/features/installed/SecurityReport.tsx:121` — `SecurityReportModal`, the view (R9)

## Tests

- `packages/core/test/security-report.test.ts` — the three lists; each signal of R3; a variable reference does not count; the manager's router and connector left out; hooks with source and target and broad rules; no secret value, home folder or project folder in text, Markdown or JSON, in both languages; header warnings; `seguro`/`safe` only in the warning; reads only; `--ai`; no catalog; a settings file with broken JSON next to a key, listed with a fixed reason and no piece of it; the manager's connector with a secret still gives exit 2; file never replaced without overwrite (R1 to R8, R11).
- `packages/cli/test/report.test.ts`, with a fake home — text; `--ai`; `--file` and `--overwrite`; `--json`; `--update` makes exactly one request, to the catalog address; codes 0, 2 and 1; `--no-fail`; no network request (a fake `fetch` that fails); same files afterwards; the real terminal, with `--ai cursor` so the machine's managed policy is not read (R1, R6, R8).
- `apps/manager/tests/agent/security-report.test.ts` — view without the key; save refused without the key, no dialog; save with the key, new name each time, window language, `~` path; closing the dialog leaves the fake home as it was; an unreadable file's reason in the window language (R5, R9).
- `apps/manager/tests/interface/security-report.test.tsx` — the button, every section, "Salvar", "Salvar" off while a save runs, a failed read, no "seguro"/"safe" in the `rep.*` texts (R9, R11).
- `apps/manager/tests/agent/confirmation.test.ts` — `saveSecurityReport` without the key gets 403 (R9).

## Known failures

- The window's scanner only sees Claude Code (`manager/scan-installed.md`, "Known failures"); the report uses the core controller's inventory, which reads the three AIs.
- The window reads no project's settings: a project's hooks and rules only appear in the terminal, run in that project's folder.
- The terminal's report text comes out in the language of `SPECIALIST_LANG` when the person set it, not in the terminal's.
- An item outside the catalog comes out as "não lido" in the report: the analysis of `core/analyze-outside-item.md` is kept nowhere, so the report cannot use it.
- The library skips every signal of a server named `specialist-agent` (its own old name) and quotes the parser in the reason of an unreadable file; until a library version changes both, `packages/core` reads the manager connector's signals again under a stand-in name and replaces each reason with a fixed one.
- Outside this spec: a report of several computers together; sending the report to someone; usage over the last 30 days (`manager/usage.md`).
