# Confirmation in the window

> Status: ready · Area: manager

## What it does

Install, update, enable, disable, remove, roll back, accept a command and restart on the new version only run with the key of a window opened from the shortcut or from the terminal. A call without the key does not run: it becomes a pending request, which the real window shows for the user to confirm. Every call that changes something, even metadata and lists, also asks for the key. Only read calls do not.

## Rules

R1. These ask for the key (`X-SA-Janela`): `install`, `update`, `toggle`, `remove`, `rollback`, `answer` (accept or refuse a marketplace's command, including with value `null`), `updateInstall` (restart on the new version), `settings` (every setting, with or without `base`), `mark`, `ignoreVersion`, `cancel`, `clearJobs`, `pickFolder`, `open`, `webExport`, `webForget`, `accountLogin`, `accountLogout`, `accountDismiss`, `accountErase`, `revokeWindows` ("Desconectar as outras janelas", `session-and-window-key.md` R18) and `emptyTrash` ("Esvaziar" the app's trash, `files-on-disk.md` R15).
R2. Without the key, the call answers 403 `confirmar` and does not go into the queue.
R3. Without the key, `install`, `update`, `toggle`, `remove` and `rollback` store a pending request (source `link`) and send the `request` event. The other calls that ask for the key only refuse (the 403 carries `guardado: false`). Ids outside the catalog are dropped; with no known id, there is no request and no event.
R4. The pending request of `update`, `toggle` and `remove` is by catalog item. The `rollback` one is by the key of the installed thing.
R5. With no window connected, the agent opens a new window on the pending request.
R6. With the key, the call puts the job in the queue and removes from the pending request the items it serves; with no item left, the request leaves, with the `request` `null` event to the windows (see `external-requests.md`, R16 and R19).
R7. These do not ask for the key: `boot`, `scan`, `check`, `plan`, `changelog`, `details`, `usage`, `hw`, `decode`, `copy` (returns `false`), `dismissRequest`, `webList`, `updateCheck`, `updateDownload`, `accountCancel`, `accountSync`, `accountFocus` and `trashInfo`. `dismissRequest`, `updateDownload`, `accountSync` and `accountFocus` write something (the pending request, a downloaded file, Drive) and go on without a key: see the known failures.
R8. Arguments checked before use: text of up to 500 characters, list of up to 200 texts of up to 200, settings by allowlist, `open` target with a single field (`url`, `path` or `reveal`, up to 2000). An invalid argument answers 400 `argumento`; the name of the check (`texto`, `lista`, `alvo`) only goes to the log, as a warning.
R9. `toggle` and `remove` with a key that does not exist or without the permission (`can.toggle`, `can.remove`), and `rollback` without a saved version, answer 200 `null` before checking the window key: no 403 and no request.
R10. In the window, the 403 `confirmar` closes the open modal and shows the banner "Esta janela não foi aberta pelo atalho" (This window wasn't opened from the Specialist Agent shortcut), with the "Abrir o gerenciador" (Open the manager) button (`POST /api/nova-janela`).
R11. A window marked as having no key stops opening pending requests: the new window is the one that confirms.
R12. Confirmation modals in the window: install plan, remove, roll back, bulk action (remove, disable, enable, update), delete from Drive and empty the app's trash. The modal does not replace the key: `accountErase` also asks for it (R1).
R13. Without a modal, straight to the queue: enable and disable, update one item, "Atualizar tudo" (Update all), "Desativar todos" (disable all) the idle ones, accept a command and "Reiniciar e atualizar" (Restart and update).
R14. The window exchanges the single-use code from the URL's `#` (valid for 2 minutes) for the key on `POST /api/janela`. An invalid or expired code answers 403 `janela`.
R15. The window keeps the key in memory and in the address's `localStorage`. The agent keeps the digest of the 20 newest keys in the user's file (permission 600), and they stay valid after a restart while the secret code stays the same (`session-and-window-key.md` R9).
R16. `POST /api/pedido`, with the cookie or with the secret code (`Bearer`), creates a pending install request with source `app`. It asks for 1 to 200 ids of fewer than 120 characters; outside that, 400 `ids`. The terminal and the MCP connector use this path and never run anything.
R17. When the call comes back empty because of the 403 `confirmar`, the window does not show "Na fila" (Queued) nor "Desativando" (Disabling), does not go to the Fila (Activity) screen and removes the item from `pending`, so it does not stay busy. Applies to `update`, `updateAll`, `toggle`, `disableIdle`, `remove` and `confirmPlan`.

## Files

- `apps/manager/src/agent/rpc.ts:106` — `inWindow`: checks the key or stores the request
- `apps/manager/src/agent/rpc.ts:138` — calls that change the computer
- `apps/manager/src/agent/rpc.ts:58` — argument check; `:91` — the context of each call
- `apps/manager/src/agent/server.ts:142` — stored window keys; `:347` the key becomes `confirmado`; `:352` the 403 `confirmar`; `:356` the 400 `argumento`; `:383` `/api/pedido`
- `apps/manager/src/agent/controller.ts:231` — pending request
- `apps/manager/src/agent/start.ts:111` — opens a window when there is none
- `apps/manager/src/interface/src/api/http.ts:26` — exchange of the code for the key; `:103` the 403 becomes the `sa:sem-chave` event
- `apps/manager/src/interface/src/state/actions.ts:164` — what the window does when the call comes back empty
- `apps/manager/src/interface/src/App.tsx:77` — banner for a window without a key
- `apps/manager/src/interface/src/features/shell/NoKey.tsx:6` — the banner
- `packages/cli/src/agent/open.ts:73` — request from the terminal and the MCP connector

## Tests

- `apps/manager/tests/agent/confirmation.test.ts` — with the cookie only nothing runs; with the key the same call runs; the key works after a restart; `:231` and `:253` — settings, open, `.zip`, Drive data, metadata and lists ask for the key (R1); `:297` — each call keeps its own language and key.
- `apps/manager/tests/interface/window.test.tsx` — the call comes back empty, the banner shows and the button asks for another window; `:77` — after the 403, no "Na fila" (Queued), the screen stays and the item does not stay busy (R17).
- `apps/manager/tests/agent/agent.test.ts:808` — an invalid argument answers 400 `argumento` and becomes a warning in the log (R8).

## Known failures

- With no catalog id (a thing installed outside it in `update`, `toggle` and `remove`, or unknown ids in `install`), there is no pending request: only the 403 comes. `apps/manager/src/agent/rpc.ts:108`, `apps/manager/src/agent/controller.ts:233`
- Without the key, `dismissRequest` clears the pending request, `updateDownload` writes the new version's file and `accountSync` and `accountFocus` write to Drive. They change little or only what the agent would do on its own, but the sentence "mudança pede a chave" (a change asks for the key) does not hold for them. `apps/manager/src/agent/rpc.ts`
- `confirmRollback` with the key and an empty return (no steps or no previous version) shows only the generic error warning. `apps/manager/src/interface/src/state/request-actions.ts`
- The key stays in the address's `localStorage`: a tab opened later on the same address, without the shortcut, inherits the key and confirms. `apps/manager/src/interface/src/api/http.ts:18`, `apps/manager/src/interface/src/api/http.ts:36`
