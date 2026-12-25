# Confirmation in the window

> Status: ready · Area: manager

## What it does

Install, update, enable, disable, remove, roll back, accept a command and restart on the new version only run with the key of a window opened from the shortcut or from the terminal. A call without the key does not run: it becomes a pending request, which the real window shows for the user to confirm. Every call that changes something, even metadata and lists, also asks for the key, except those in R18. Read calls do not.

## Rules

R1. These ask for the key (`X-SA-Window`): `install`, `update`, `toggle`, `remove`, `rollback`, `answer` (accept or refuse a marketplace's command, including with value `null`), `updateInstall` (restart on the new version), `settings` (every setting, with or without `base`), `mark`, `ignoreVersion`, `cancel`, `clearJobs`, `pickFolder`, `open`, `webExport`, `webMarkSent`, `webForget`, `accountLogin`, `accountLogout`, `accountDismiss`, `accountErase`, `revokeWindows` ("Desconectar as outras janelas", `session-and-window-key.md` R18), `claudeUpdate` and `claudeUpdateAdmin` (run `claude update` on this computer, `claude-code-version.md` R10 and R12), `emptyTrash` ("Esvaziar" the app's trash, `files-on-disk.md` R15) `removeAgent` (an agent file to the trash, `usage.md` R21), `saveSecurityReport` (the security report to a file, `core/security-report.md` R9; viewing it with `securityReport` does not ask) `skillCreate` (a new skill in the AIs' folders, `create-skill-screen.md` R4) `skillProject` (the agent's folder dialog for a project, R6 there), and `profileSave`, `profileDelete`, `profilePin`, `budgetSave`, `profileApply` and `profileRestore` (`profiles-screen.md` R19), and `analyze` (`analyze-in-the-window.md` R1).
R2. Without the key, the call answers 403 `confirm` and does not go into the queue.
R3. Without the key, `install`, `update`, `toggle`, `remove` and `rollback` store a pending request (source `link`) and send the `request` event. The other calls that ask for the key only refuse (the 403 carries `stored: false`). Ids outside the catalog are dropped; with no known id, there is no request and no event.
R4. The pending request of `update`, `toggle` and `remove` is by catalog item. The `rollback` one is by the key of the installed thing.
R5. With no window connected, the agent opens a new window on the pending request.
R6. With the key, the call puts the job in the queue and removes from the pending request the items it serves; with no item left, the request leaves, with the `request` `null` event to the windows (see `external-requests.md`, R16 and R19).
R7. These do not ask for the key: `boot`, `scan`, `check`, `plan`, `changelog`, `details`, `usage`, `hw`, `decode`, `copy` (returns `false`), `dismissRequest`, `webList`, `updateCheck`, `updateDownload`, `accountCancel`, `accountSync`, `accountFocus`, `trashInfo`, `agentSources`, `claudeCheck` (reads the Claude Code version again), `githubCounts` (the live GitHub counts, `community.md` R14) and `skillPreview` (the Criar screen's draft and checks, reads only, `create-skill-screen.md` R2), `profiles`, `profilePreview` and `restorePreview` (`profiles-screen.md` R2, R9), and `sessions` (`cache-cost-warning.md` R7). `dismissRequest`, `updateDownload`, `accountSync` and `accountFocus` write something and go on without a key (R18).
R8. Arguments checked before use: text of up to 500 characters, list of up to 200 texts of up to 200, settings by allowlist, `open` target with a single field (`url`, `path` or `reveal`, up to 2000). An invalid argument answers 400 `argument`; the name of the check (`text`, `list`, `target`) only goes to the log, as a warning.
R9. `toggle` and `remove` with a key that does not exist or without the permission (`can.toggle`, `can.remove`), and `rollback` without a saved version, answer 200 `null` before checking the window key: no 403 and no request. With the key, a `rollback` that comes back `null` (no saved version, or no way to restore it) makes the window say "Não há mais uma versão anterior para voltar" (There is no previous version to roll back to anymore), not the generic error.
R10. In the window, the 403 `confirm` closes the open modal and shows the banner "Esta janela não foi aberta pelo atalho" (This window wasn't opened from the Specialist Agent shortcut), with the "Abrir o gerenciador" (Open the manager) button (`POST /api/new-window`).
R11. A window marked as having no key stops opening pending requests: the new window is the one that confirms.
R12. Confirmation modals in the window: install plan, apply a profile, go back and delete a profile (`profiles-screen.md`), remove, roll back, bulk action (remove, disable, enable, update), delete from Drive, empty the app's trash, remove an agent file (`usage.md` R21), "Atualizar o Claude" (Update Claude), which says it runs `claude update` on this computer, and "Atualizar como administrador" (Update as administrator), which says Windows will ask for administrator permission and a PowerShell window will open running `claude update` (`claude-code-version.md` R10 and R12). The modal does not replace the key: `accountErase` also asks for it (R1).
R13. Without a modal, straight to the queue: enable and disable, update one item, "Atualizar tudo" (Update all), "Desativar todos" (disable all) the idle ones, accept a command and "Reiniciar e atualizar" (Restart and update).
R14. The window exchanges the single-use code from the URL's `#` (valid for 2 minutes) for the key on `POST /api/window`. An invalid or expired code answers 403 `window`.
R15. The window keeps the key in memory and in the address's `localStorage`, shared by every tab of this address: a tab opened later by a link, or the installed app, also confirms, but only through the click in its own modal (R12). A per-tab key would leave the installed app and the site's one-click links without a key on every launch (`session-and-window-key.md` R19). The agent keeps the digest of the 20 newest keys in the user's file (permission 600), and they stay valid after a restart while the secret code stays the same (`session-and-window-key.md` R9).
R16. `POST /api/request`, with the cookie or with the secret code (`Bearer`), creates a pending install request with source `app`. It asks for 1 to 200 ids of fewer than 120 characters; outside that, 400 `ids`. The terminal and the MCP connector use this path and never run anything.
R17. When the call comes back empty because of the 403 `confirm`, the window does not show "Na fila" (Queued) nor "Desativando" (Disabling), does not go to the Fila (Activity) screen and removes the item from `pending`, so it does not stay busy. Applies to `update`, `updateAll`, `toggle`, `disableIdle`, `remove` and `confirmPlan`.
R18. `dismissRequest`, `updateDownload`, `accountSync` and `accountFocus` run without the key: they only clear the pending request or do what the agent already does on its own (download the new version, sync Drive).

## Files

- `apps/manager/src/agent/rpc.ts:204` — `inWindow`: checks the key or stores the request
- `apps/manager/src/agent/rpc.ts:160` — calls that change the computer, from `install` on, each one through `inWindow`
- `apps/manager/src/agent/rpc.ts:69` — argument check (`text`); `:160` — `validTarget`; `:105` — the context of each call
- `apps/manager/src/agent/server.ts:142` — stored window keys; `:355` the key becomes `confirmed`; `:360` the 403 `confirm`; `:364` the 400 `argument`; `:391` `/api/request`
- `apps/manager/src/agent/controller.ts:235` — pending request
- `apps/manager/src/agent/start.ts:114` — opens a window when there is none
- `apps/manager/src/interface/src/api/http.ts:36` — exchange of the code for the key; `:113` the 403 becomes the `sa:no-key` event
- `apps/manager/src/interface/src/state/actions.ts:171` — what the window does when the call comes back empty
- `apps/manager/src/interface/src/App.tsx:77` — banner for a window without a key
- `apps/manager/src/interface/src/features/shell/NoKey.tsx:6` — the banner
- `packages/cli/src/agent/open.ts:73` — request from the terminal and the MCP connector

## Tests

- `apps/manager/tests/agent/confirmation.test.ts` — with the cookie only nothing runs; with the key the same call runs; the key works after a restart; `:228` and `:276` — settings, open, `.zip`, Drive data, metadata and lists ask for the key (R1); `:320` — each call keeps its own language and key.
- `apps/manager/tests/interface/window.test.tsx` — the call comes back empty, the banner shows and the button asks for another window; `:105` — after the 403, no "Na fila" (Queued), the screen stays and the item does not stay busy (R17); `:255` — a `rollback` with the key that comes back `null` says there is no previous version (R9).
- `apps/manager/tests/agent/agent.test.ts:793` — an invalid argument answers 400 `argument` and becomes a warning in the log (R8).

## Known failures

None.
