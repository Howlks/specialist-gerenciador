# Claude Code version and the Update Claude button

> Status: ready · Area: manager

## What it does

The agent reads the version of the Claude Code it runs (`claude --version`) and adapts the plugin commands to it, so updating, enabling, disabling and removing plugins work on older versions too. When that version is older than what the manager needs, the window says so in a banner at the top and in My PC, with a button that runs `claude update` as one job of the queue, after the user confirms. When `claude update` cannot finish, the window says why and what to run, and on Windows it can run the same update in a PowerShell window with administrator rights, again only after the user confirms. Sources: the plugin commands reference (https://code.claude.com/docs/en/plugins/cli-reference.md), the setup page (https://code.claude.com/docs/en/setup: Update Claude Code, Auto-updates, WinGet, Homebrew) and the environment variables page (https://code.claude.com/docs/en/env-vars: `DISABLE_UPDATES`).

## Rules

**Version and minimum**

R1. `CLAUDE_CODE_MIN` is the oldest Claude Code version the manager needs, one constant in `apps/manager/src/shared/types.ts`, which the agent and the window both import. It is the highest requirement among every `claude` call the agent makes; today `2.1.271`. The calls and what the reference requires:

| Call | Where | Requires |
| :- | :- | :- |
| `claude --version`, `claude update` | version read (R2), Update Claude (R10) | no version stated |
| `claude plugin list --json` | scan (`scan-installed.md`) | no version stated |
| `claude plugin details <name>` | drawer, token cost | no version stated |
| `claude plugin marketplace update [<name>]` (without `--json`) | update check, plugin update (`install-update-toggle-remove.md` R4) | no version stated |
| `claude plugin enable\|disable\|uninstall\|update <id> --json` | `install-update-toggle-remove.md` R4, R9, R13 | 2.1.268 (`--json`) |
| `claude plugin update <id> --accept-command <sha256>` | `install-update-toggle-remove.md` R5 | 2.1.271 |
| `claude plugin update <id>` without `--scope` | `install-update-toggle-remove.md` R4 | before 2.1.281 it means the user scope, and a plugin installed only at project or local scope fails with `Plugin "<name>" is not installed at scope user`; the reference says to pass `--scope` on those versions (no version stated for the flag). The agent passes `--scope <scope>` from the plugin's install record when it is `project`, `local` or `managed`, and no `--scope` for a user plugin, so the minimum does not rise for it |
| `claude mcp remove <name> -s user`, `claude mcp add-json -s user <name> <json>` | connectors (`install-update-toggle-remove.md` R11, R13) | no version stated |

`packages/core` and `packages/cli` run no `claude` command of their own: the catalog's install commands (`claude plugin marketplace add`, `claude plugin install`, `claude mcp add`) use none of these flags. A new call or flag with a higher requirement raises the constant in the same change.

R2. The agent reads `claude --version` (15 s limit) once per process and keeps the answer. The version is the first `x.y.z` in the output, with any suffix after it (`2.1.29 (Claude Code)` gives `2.1.29`); with no `claude` on the PATH, a command that fails or an output without a version, the version is `null`. It reads again only when the `claude` file the PATH resolves to changes (a new login shell PATH or a prerequisite install that points to another `claude`), on "Detectar de novo" (Detect again) in My PC, on "Verificar de novo" (Check again) (R12) and after the Update Claude job (R10): no timer and no network call. Versions are compared with `cmpVersion` (`apps/manager/src/agent/status.ts`), the same comparison as the update check.

R3. The state the window receives (`ScanState`, `state` event) carries `claudeCode`: `version` (or `null`), `outdated` (installed and below `CLAUDE_CODE_MIN`), `dir` (the folder of the `claude` the agent runs, or `null`) and `result` (the last Update Claude result, R10 and R11, or `null`).

**Plugin commands on any version**

R4. With a version of 2.1.268 or newer, or an unknown one, `plugin enable`, `disable`, `uninstall` and `update` get `--json`, and the JSON result decides (`outcome`). Below 2.1.268 they run without `--json`: exit code 0 is success and anything else is a failure, with the output in the log; the human lines are the ones the reference shows (`Successfully enabled plugin:`, `Successfully disabled plugin:`, `Successfully uninstalled plugin:`, `Checking for updates for plugin`, `is already at the latest version`, `Failed to uninstall plugin`).
R5. When a call with `--json` prints `unknown option '--json'` (an odd version text, or a version that does not have it), the agent runs the same call once more without `--json` and, for the rest of the process, calls these commands without it.
R6. A plugin that is already in the state asked (`Plugin "<name>" is already enabled` or `already disabled`, exit 1; with `--json`, `alreadyInGoalState: true`) counts as success: the switch is where the user wanted it.
R7. A plugin update whose marketplace shows a command to approve needs `--accept-command`, which needs 2.1.271. On an older `claude` (the JSON `shownCommand` with a version below 2.1.271, or, without `--json`, an output that says the command was only displayed or asks `Run this command now?`), the agent does not offer the approval: the step fails with a line in the log, in Portuguese and English, that names the installed version and points to the "Atualizar o Claude" (Update Claude) button.
R8. When a plugin step (update, enable, disable, remove) fails and the installed version is below `CLAUDE_CODE_MIN`, the log gets a line, in Portuguese and English, that says the old Claude Code may be the cause, with the version and the minimum, and points to the button. In the Fila (Activity) screen, a failed `update`, `enable`, `disable` or `remove` job of a plugin shows the same text with the button while `outdated` holds.
R9. When `plugin marketplace update` fails with `The marketplace.json file is no longer present`, the log gets a line, in Portuguese and English, that names the marketplace and says the problem is on the marketplace's side: try again later or check its repository. The agent never suggests `claude plugin marketplace remove`: removing a marketplace uninstalls every plugin installed from it and deletes their saved options, secrets and data.

**Banner and button**

R10. With `claude` installed and `outdated`, the top of every screen shows the banner "Seu Claude Code (<versão>) está desatualizado. O Specialist Agent precisa da versão <mínima> ou mais nova para atualizar, ativar e remover plugins." (Your Claude Code (<version>) is out of date. Specialist Agent needs version <minimum> or newer to update, turn on and remove plugins.) with the button "Atualizar o Claude" (Update Claude). Without `claude` or at the minimum or above, no banner. In My PC, the `claude` row shows the installed version and, while `outdated`, the same state and button. The button opens a confirmation that says it runs `claude update` on this computer; only "Atualizar" (Update) in it calls `claudeUpdate`, which asks for the window key. The agent puts one `claude-update` job in the queue with one step that runs `claude update` (5 minutes, output in the log), then reads the version again. At the minimum or above, the banner goes away, the log and a toast say "O Claude Code foi atualizado para a versão <versão>." (Claude Code was updated to version <version>.). While the job is queued or running, the banner says it is updating, without the button. The agent never runs it on its own, never asks for administrator rights except through R12, and never calls npm, winget or brew itself.
R11. When the version is still below the minimum after the job, the banner shows the reason and the next step, in Portuguese and English, with a "Copiar" (Copy) button for the command:
- (a) the output says `Claude is up to date!` (Homebrew, WinGet and apk installs, which `claude update` does not upgrade): on Windows `winget upgrade Anthropic.ClaudeCode`; on macOS `brew upgrade claude-code`, and `brew upgrade claude-code@latest` for whoever installed that separate cask, each command with its own copy button ("Copiar o do @latest", Copy the @latest one, for the second); on Linux, upgrade it with the package manager that installed it (apt, dnf or apk), with no command;
- (b) a permission error (`EPERM`, `EACCES` or the word "permission" in the output): Claude Code is installed in a folder that needs administrator rights, naming the folder of the `claude` the agent runs when known. On macOS and Linux: fix the npm folder's permissions and run `claude update`, never with `sudo`. On Windows, also the "Atualizar como administrador" (Update as administrator) button (R12);
- (c) a file in use (`EBUSY` or `resource busy or locked`): close the other Claude Code windows and try again, with "Atualizar o Claude" (Update Claude) again;
- (d) updates blocked: `DISABLE_UPDATES=1` in the agent's environment, or the output names `DISABLE_UPDATES` (the reference does not give the message's text): the computer blocks Claude Code updates, with no button to try again and no command;
- (e) anything else: the last lines of the output (up to 8) and `claude update` to run in a terminal.
R12. Windows only, only after a permission error (R11 b) and only on a click: "Atualizar como administrador" (Update as administrator) opens a confirmation that says Windows will ask for administrator permission and a PowerShell window will open running `claude update`. "Continuar" (Continue) in it calls `claudeUpdateAdmin`, which asks for the window key and takes no argument: whatever the call carries is ignored, and the agent refuses it outside Windows or without a permission error as the last result. The agent resolves the path of the `claude` it runs itself and checks it is an existing file named `claude`, `claude.cmd`, `claude.exe` or `claude.ps1`; otherwise the job fails without starting anything. It starts `powershell.exe` through the Windows shell with the `runas` verb (`System.Diagnostics.Process.Start` with `UseShellExecute` and `Verb = 'runas'`, then `WaitForExit`) and the arguments `-NoProfile -NoExit -Command "& '<path>' update"`, the path quoted as a PowerShell single-quoted string (single quotes doubled). It does not use `Start-Process -Verb RunAs`: Windows PowerShell 5.1's `Start-Process` replaces the Win32 error with an `InvalidOperationException` that carries no inner exception, so a refused prompt could not be told apart. A refused Windows prompt is told by the Win32 error 1223 (`ERROR_CANCELLED`) of the `Win32Exception`, never by the localized message, and the banner says the administrator request was refused, with the `claude update` command to copy. When PowerShell is missing or does not start, no window opened: the log says so and the result is (e) "anything else", with that line and the `claude update` command to copy, never "the window closed". The job waits for that window to close, at most 15 minutes, then reads the version again; the banner also shows "Verificar de novo" (Check again), which reads it again (`claudeCheck`, no key, it only reads).
R13. The window's demo has its own fake for the version, the job and the results: it never runs anything.

## Files

- `apps/manager/src/shared/types.ts` — `CLAUDE_CODE_MIN`, `CLAUDE_JSON_MIN`, `CLAUDE_ACCEPT_MIN`, `ClaudeCodeState` and `ClaudeUpdateResult`
- `apps/manager/src/agent/claude-code.ts` — `parseClaudeVersion`, `classifyClaudeUpdate`, `elevatedUpdateScript`, `claudePathOk` and the Update Claude steps (`createClaudeCode`)
- `apps/manager/src/agent/claude.ts` — the version read and the plugin commands by version (`pluginCli`)
- `apps/manager/src/agent/controller.ts` — `claudeCode` in the window state and the read after jobs
- `apps/manager/src/agent/rpc.ts` — `claudeUpdate`, `claudeUpdateAdmin` and `claudeCheck`
- `apps/manager/src/interface/src/features/claude/ClaudeCodeBanner.tsx` — banner, reasons, buttons and the job hint
- `apps/manager/src/interface/src/features/modals/ConfirmModals.tsx` — the two confirmations
- `apps/manager/src/interface/src/features/pc/PrereqCell.tsx` — the `claude` row in My PC
- `apps/manager/src/interface/src/api/demo/index.ts` — the demo's fake

## Tests

- `apps/manager/tests/agent/claude-code.test.ts` — version parse (`2.1.29 (Claude Code)`, `2.1.268`, garbage); `--json` by version; `plugin update --scope` only for a project, local or managed install; the `unknown option '--json'` retry kept for the process; success and failure without `--json`; already in the state asked; approval refused on an old version; the marketplace-gone line; the old-version line on a failed step; the update job asks for the key, runs `claude update` with 5 minutes and reads the version again; each failure kind (a) to (e) with its command; the administrator update only on Windows after a permission error, with the exact command for a path with spaces and a single quote, a call that tries to pass its own command or path ignored, the start script run through a real PowerShell (Windows only, no elevation) with a missing file, which shows that the catch reads the Win32 error code, a refused prompt (1223), a PowerShell that is missing or does not start, and the version read again after the window closes and on "Verificar de novo" (Check again) (R2 to R12).
- `apps/manager/tests/interface/claude-code.test.tsx` — banner below the minimum, hidden at or above it and without `claude`; the button asks for confirmation first; the success toast with the new version; each reason (a) to (e) and the refused prompt in Portuguese and English with its command; the Homebrew `claude-code@latest` command with its own copy button; the administrator button only on Windows after a permission error, with its confirmation; "Verificar de novo" (Check again); the My PC row; the job hint; the demo's fake (R8, R10 to R13).

## Known failures

- The reference gives no text for a `claude update` blocked by `DISABLE_UPDATES`: the agent knows it only from its own environment or from the variable's name in the output (R11 d).
- Without `--json`, the agent knows a command to approve only by the reference's description ("only displayed", `Run this command now?`), not by a documented line (R7).
- A `claude` updated outside the manager (from a terminal) at the same path keeps its old version in the agent until "Detectar de novo" (Detect again) or "Verificar de novo" (Check again): until then the banner stays and an approval is still refused with the old version (R2, R7).
- The administrator window's output does not reach the agent: after it closes, only the version read tells whether it worked (R12). The 15-minute limit stops the agent's wait, not that window.
