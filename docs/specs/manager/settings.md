# Settings

> Status: ready · Area: manager

## What it does

Keeps the manager's preferences: language, theme, apps folder, automatic check, notifications and auto-update. The screen also shows the account, the Git backup (`git-backup-screen.md`), the version, the other windows, the app's own trash and how to uninstall.

## Rules

R1. Settings and defaults: `lang` (`auto`), `theme` (`auto`), `base` (empty, which means `~/SpecialistAgent`), `autoCheck` (on), `notify` (on), `autoUpdate` (off), `reportedGpu` (null: the detected GPU; see `my-pc.md`, R15), `contextWindow` (null: the window of the model, `usage.md` R25 and R27), `accountHintClosed` (off: the "sign in with Google" line on Installed still shows, `google-account.md` R20), `dismissedTips` (empty: the ids of the dismissed tips, `system-tips.md` R16). `lastCheck` belongs to the agent only.
R2. They live in `~/.specialist-agent/app-settings.json`.
R3. The `settings` call only accepts known keys with a valid value: `lang` in `auto|pt|en`, `theme` in `auto|light|dark`, `base` empty or an absolute path with fewer than 1000 characters, `reportedGpu` null or `{ gpu, vram }` with the values that the terminal's `--gpu` and `--vram` accept, `contextWindow` null, `200000` or `1000000`, `dismissedTips` a list of up to 200 texts of 1 to 200 characters, the others booleans. The rest is ignored. The settings file goes through the same rule when read and when written: an unknown key is removed and an invalid value goes back to the default. Every setting, with or without `base`, asks for the window key; without it, 403 `confirm` and nothing changes (see `window-confirmation.md`, R1).
R4. Changing `base` applies at once to the next installs, to the folder scan, to the web export folder and to My PC's free disk, which is detected again, and redoes the installed list at once. Nothing is moved: what is in the old folder stays in it and leaves the list, and the screen says so next to the setting. An item the app installed in a folder of the old base loses the app mark in `registry.json` (`via: 'app'`), so it does not come back as "já tenho" (I have it) without the folder; the "já tenho" (I have it) mark the user set stays. Going back to the old base brings the folders back, without that mark. Empty goes back to the default. A `base` that is not an absolute path, a folder that does not exist, a file or a folder that cannot be written (the agent creates and removes an empty folder in it, since the permission check ignores the Windows ACLs) is refused with 400 `argument`: nothing changes and the window says "Não troquei a pasta" (I didn't change the folder, `set.baseBad`). A valid `base` saved in the file applies from agent start; a relative one goes back to the default (R3).
R5. The folder is picked through a native dialog: PowerShell on Windows, `osascript` on Mac, `zenity` or `kdialog` on Linux. With none, nothing happens. The dialog title follows the call's language. `pickFolder` asks for the window key. With the dialog open, the agent keeps answering the other calls and `/health`. After 10 minutes, the dialog is closed and nothing changes.
R6. `auto` language in a window call: with `Accept-Language`, it is Portuguese if any language in the list starts with `pt` (any variant, in any position) or if the system time zone is Brazil's; without the header, the system language (locale, `LC_ALL`, `LANG`) and the time zone count. Otherwise, English.
R7. Theme: `light` and `dark` become `data-theme` on `<html>`; `auto` follows the system.
R8. "Avisar quando uma tarefa terminar" (Notify me when a task finishes): when turned on, the screen asks for the browser's notification permission and only turns on if the user allows it; if refused, the switch stays off. With notifications blocked in the browser, the switch shows off, does not turn on and the row says the browser blocked them and where to allow them (`set.notifyBlocked`). The click follows what the switch shows, not the saved setting: on and blocked, after the user allows it through the lock with the screen open, the first click turns it on (asks first, if the permission became undecided again) and never saves off. With the setting on, the permission is also asked on the click of every action that starts a job (update, update all, confirm the install, enable/disable, disable the unused ones, remove, roll back and confirm a bulk action), before the action waits for the agent. The browser only asks if the permission has not been decided yet.
R9. "Atualizar sozinho" (Update automatically) only shows when the agent runs from the install. Turning it on with a version available starts the download.
R10. The automatic check row shows how long ago the last one was.
R11. "Sobre" (About): version, update status, "Procurar agora" (Check now) or "Reiniciar e atualizar" (Restart and update) button, and website link.
R12. "Dados" (data): opens `~/.specialist-agent`. "Desinstalar" (uninstall): shows and copies `specialist-agent agent uninstall`.
R13. The window texts exist in Portuguese and English, with the same keys.
R14. Outside a window call, the agent's `auto` follows only the system language and the time zone, never the browser.
R15. The chosen language becomes the `lang` attribute of `<html>`: `en` or `pt-BR`.
R16. With "Avisar quando uma tarefa terminar" (Notify me when a task finishes) on and the permission granted, a job that ends (done, with an error or with a manual step) creates a browser notification, only with the window in the background. The toast in the window shows with the setting on or off.
R17. With "Atualizar sozinho" (Update automatically) on and the new version downloaded, the agent switches version without asking one minute after the last window closes, if no job is running.
R18. With the automatic check on, the agent checks on start, if the last one is more than 6 hours old, and then every 6 hours. `lastCheck` is only written on the check of all items, not on the check of chosen items.
R19. "Outras janelas" (Other windows): "Desconectar as outras" (Disconnect the others) keeps only this window's key (`session-and-window-key.md` R18).
R20. "Lixeira do app" (App's trash): the size and count of the removed folders the app kept and of the orphan `.zip` files, and "Esvaziar" (Empty), disabled when it is empty, which asks for confirmation before deleting them for good (`files-on-disk.md` R15). The removed folders are the agent's `trash`, the base folder's `.sa-trash` and the `.sa-trash` folders inside `.claude/agents` (down to 3 levels, like `usage.md` R19) of the user's Claude folder and of each project folder, or parent below the home folder, where the usage log saw an agent called (`usage.md` R23): an agent file removed on another disk lands there (`usage.md` R21). A folder is listed once, also when the usage log has it with another case on Windows (`c:\dev\loja` and `C:\dev\loja`). Links and junctions are never followed: a link inside `.claude/agents`, or a `.sa-trash` that is a link, is neither counted nor emptied.
R21. A setting changed on a screen (a switch, the language, the theme, the context window, the GPU in My PC, closing the "sign in" line) that the agent does not save because the call failed or did not answer shows "Não consegui fazer isso agora" (Couldn't do that right now), and the control keeps showing what is saved. Without the window key the key's banner already says how to confirm (R3), and nothing else shows.
R22. In a narrow window (760 px or less) a settings row keeps its text at a readable width (240 px or more) and its controls go to the next line when they do not fit beside it, here and in My PC's rows (`my-pc.md` R12, R15).

## Files

- `apps/manager/src/agent/store.ts:8` — defaults; `:11` — the valid value of each setting; `:48` — read and write
- `apps/manager/src/agent/own-trash.ts:65` — the app's trash, with the extra folders (R20); `apps/manager/src/agent/agent-sources.ts:84` — `agentTrashFolders`, the `.sa-trash` in agents folders; `:68` — `projectAgentDirs`; `apps/manager/src/agent/controller.ts:68` — the user's and the known projects' agents folders
- `apps/manager/src/agent/rpc.ts:73` — what the window can set; `:224` `settings` call, `:265` `pickFolder`
- `apps/manager/src/agent/files.ts:134` — `canWriteIn`, the base folder's write test
- `apps/manager/src/agent/system.ts:258` — folder dialog; `:32` — system program without blocking the agent, with the 10-minute limit
- `apps/manager/src/agent/lang.ts:8` — language rule and agent texts
- `apps/manager/src/agent/start.ts:92` — `base` on start; `:99` system and per-call language; `:166` version switch without a window
- `apps/manager/src/agent/controller.ts:275` — automatic check
- `apps/manager/src/agent/update.ts:197` — version switch without asking
- `apps/manager/src/interface/src/features/settings/SettingsScreen.tsx:80` — the screen; `:55` — the notifications switch
- `apps/manager/src/interface/src/state/actions.ts:122` — `saveSettings`, and the screens' copy that warns when the call fails (R21)
- `apps/manager/src/interface/src/features/settings/Settings.module.css` — the row in a narrow window (R22)
- `apps/manager/src/interface/src/lib/notify.ts:12` — permission request; `:22` — request on actions, only with the setting on; `:26` — notification; request on click in `apps/manager/src/interface/src/state/actions.ts:18` and `apps/manager/src/interface/src/state/request-actions.ts:127`, notification in `apps/manager/src/interface/src/state/events.ts:26`
- `apps/manager/src/interface/src/App.tsx:12-22` — `data-theme` and `lang` on `<html>`

## Tests

- `apps/manager/tests/agent/agent.test.ts` — only known and valid settings; version switch on its own only with nobody using it; `:221` — with the folder dialog open, the other calls and `/health` answer (R5).
- `apps/manager/tests/agent/base-folder-and-removal.test.ts` — changing the base folder redoes the list at once, and the item the app installed in the old base leaves it, with the user's "já tenho" (I have it) mark kept; a settings file with an invalid value, a relative base included, goes back to the default (R3, R4); "a base folder that is relative, does not exist or is a file is refused (400 argumento) and nothing changes" (R3, R4).
- `apps/manager/tests/interface/base-folder-and-removal.test.ts` — "a folder the agent refuses (400 argumento) changes nothing and the window says why" (R4).
- `apps/manager/tests/agent/agent-sources.test.ts:218` — the `.sa-trash` of the user's and of each known project's `.claude/agents`, down to 3 levels; a folder link (a junction on Windows) and a `.sa-trash` that is a link neither listed nor emptied, and their targets left whole; the same folder in `c:\` and `C:\` forms counted once (Windows); Settings counts and empties a file kept there (R20).
- `apps/manager/tests/agent/context-window.test.ts` — `contextWindow` takes only null, 200000 or 1000000, in the call and in the file (R1, R3).
- `apps/manager/tests/agent/confirmation.test.ts:257` — a setting without the window key gives 403 and nothing changes (R3).
- `apps/manager/tests/agent/core.test.ts` — language from the list and from the time zone, including `en-US` with a Brazil time zone.
- `apps/manager/tests/agent/texts.test.ts` — same keys in both languages; no "em breve" (Coming soon).
- `apps/manager/tests/interface/app.test.tsx` — changing the language changes the texts.
- `apps/manager/tests/interface/installed-and-discover-screens.test.tsx` — each action that starts a job asks for the permission before waiting for the agent, and none asks with the setting off; the switch with the browser blocking, with the permission refused, with the permission granted and with the permission allowed after the screen opened (R8).
- `apps/manager/tests/interface/ux-audit-2.test.tsx` — a switch whose save fails warns and keeps the saved value (R21).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — the row text's width in a narrow window (R22).
- No test for the notification (R16), the automatic check (R18) and the `lang` of `<html>` (R15).

## Known failures

- The app's trash finds the `.sa-trash` of a project's `.claude/agents` only while the usage log still has a transcript of that project (`usage.md` R5, R23); after that, its files stay on disk without showing here.
