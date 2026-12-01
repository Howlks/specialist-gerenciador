# Settings

> Status: ready · Area: manager

## What it does

Keeps the manager's preferences: language, theme, apps folder, automatic check, notifications and auto-update. The screen also shows the account, the version and how to uninstall.

## Rules

R1. Settings and defaults: `lang` (`auto`), `theme` (`auto`), `base` (empty, which means `~/SpecialistAgent`), `autoCheck` (on), `notify` (on), `autoUpdate` (off), `placa` (null: the detected GPU; see `my-pc.md`, R15). `lastCheck` belongs to the agent only.
R2. They live in `~/.specialist-agent/app-settings.json`.
R3. The `settings` call only accepts known keys with a valid value: `lang` in `auto|pt|en`, `theme` in `auto|light|dark`, `base` a text with fewer than 1000 characters, `placa` null or `{ gpu, vram }` with the values that the terminal's `--gpu` and `--vram` accept, the others booleans. The rest is ignored. The settings file goes through the same rule when read and when written: an unknown key is removed and an invalid value goes back to the default. Every setting, with or without `base`, asks for the window key; without it, 403 `confirmar` and nothing changes (see `window-confirmation.md`, R1).
R4. Changing `base` applies at once to the next installs, to the folder scan, to the web export folder and to My PC's free disk, which is detected again, and redoes the installed list at once. Nothing is moved: what is in the old folder stays in it and leaves the list, and the screen says so next to the setting. An item the app installed in a folder of the old base loses the app mark in `registry.json` (`via: 'app'`), so it does not come back as "já tenho" (I have it) without the folder; the "já tenho" (I have it) mark the user set stays. Going back to the old base brings the folders back, without that mark. Empty goes back to the default. A valid `base` saved in the file applies from agent start.
R5. The folder is picked through a native dialog: PowerShell on Windows, `osascript` on Mac, `zenity` or `kdialog` on Linux. With none, nothing happens. The dialog title follows the call's language. `pickFolder` asks for the window key. With the dialog open, the agent keeps answering the other calls and `/saude`. After 10 minutes, the dialog is closed and nothing changes.
R6. `auto` language in a window call: with `Accept-Language`, it is Portuguese if any language in the list starts with `pt` (any variant, in any position) or if the system time zone is Brazil's; without the header, the system language (locale, `LC_ALL`, `LANG`) and the time zone count. Otherwise, English.
R7. Theme: `light` and `dark` become `data-theme` on `<html>`; `auto` follows the system.
R8. "Avisar quando uma tarefa terminar" (Notify me when a task finishes): when turned on, the screen asks for the browser's notification permission and only turns on if the user allows it; if refused, the switch stays off. With notifications blocked in the browser, the switch shows off, does not turn on and the row says the browser blocked them and where to allow them (`set.notifyBlocked`). The click follows what the switch shows, not the saved setting: on and blocked, after the user allows it through the lock with the screen open, the first click turns it on (asks first, if the permission became undecided again) and never saves off. With the setting on, the permission is also asked on the click of every action that starts a job (update, update all, confirm the install, enable/disable, disable the unused ones, remove, roll back and confirm a bulk action), before the action waits for the agent. The browser only asks if the permission has not been decided yet.
R9. "Atualizar sozinho" (Update automatically) only shows when the agent runs from the install. Turning it on with a version available starts the download.
R10. The automatic check row shows how long ago the last one was.
R11. "Sobre" (About): version, update status, "Procurar agora" (Check now) or "Reiniciar e atualizar" (Restart and update) button, and website link.
R12. "Dados" (data): opens `~/.specialist-agent`. "Desinstalar" (uninstall): shows and copies `specialist-agent agente remover`.
R13. The window texts exist in Portuguese and English, with the same keys.
R14. Outside a window call, the agent's `auto` follows only the system language and the time zone, never the browser.
R15. The chosen language becomes the `lang` attribute of `<html>`: `en` or `pt-BR`.
R16. With "Avisar quando uma tarefa terminar" (Notify me when a task finishes) on and the permission granted, a job that ends (done, with an error or with a manual step) creates a browser notification, only with the window in the background. The toast in the window shows with the setting on or off.
R17. With "Atualizar sozinho" (Update automatically) on and the new version downloaded, the agent switches version without asking one minute after the last window closes, if no job is running.
R18. With the automatic check on, the agent checks on start, if the last one is more than 6 hours old, and then every 6 hours. `lastCheck` is only written on the check of all items, not on the check of chosen items.

## Files

- `apps/gerenciador/src/agente/store.ts:7` — defaults; `:10` — the valid value of each setting; `:46` — read and write
- `apps/gerenciador/src/agente/rpc.ts:68` — what the window can set; `:219` `settings` call, `:256` `pickFolder`
- `apps/gerenciador/src/agente/sistema.ts:245` — folder dialog; `:28` — system program without blocking the agent, with the 10-minute limit
- `apps/gerenciador/src/agente/lang.ts:8` — language rule and agent texts
- `apps/gerenciador/src/agente/inicio.ts:81` — `base` on start; `:87` system and per-call language; `:153` version switch without a window
- `apps/gerenciador/src/agente/controller.ts:264` — automatic check
- `apps/gerenciador/src/agente/atualizacao.ts:141` — version switch without asking
- `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:79` — the screen; `:54` — the notifications switch
- `apps/gerenciador/src/interface/src/lib/avisos.ts:12` — permission request; `:22` — request on actions, only with the setting on; `:26` — notification; request on click in `apps/gerenciador/src/interface/src/state/actions.ts:18` and `apps/gerenciador/src/interface/src/state/request-actions.ts:127`, notification in `apps/gerenciador/src/interface/src/state/events.ts:26`
- `apps/gerenciador/src/interface/src/App.tsx:12-22` — `data-theme` and `lang` on `<html>`

## Tests

- `apps/gerenciador/tests/agente/agente.test.ts` — only known and valid settings; version switch on its own only with nobody using it; `:219` — with the folder dialog open, the other calls and `/saude` answer (R5).
- `apps/gerenciador/tests/agente/pasta-base-e-remocao.test.ts` — changing the base folder redoes the list at once, and the item the app installed in the old base leaves it, with the user's "já tenho" (I have it) mark kept; a settings file with an invalid value goes back to the default (R3, R4).
- `apps/gerenciador/tests/agente/confirmacao.test.ts:187` — a setting without the window key gives 403 and nothing changes (R3).
- `apps/gerenciador/tests/agente/core.test.ts` — language from the list and from the time zone, including `en-US` with a Brazil time zone.
- `apps/gerenciador/tests/agente/textos.test.ts` — same keys in both languages; no "em breve" (Coming soon).
- `apps/gerenciador/tests/interface/app.test.tsx` — changing the language changes the texts.
- `apps/gerenciador/tests/interface/telas-instalados-descobrir.test.tsx` — each action that starts a job asks for the permission before waiting for the agent, and none asks with the setting off; the switch with the browser blocking, with the permission refused, with the permission granted and with the permission allowed after the screen opened (R8).
- No test for the notification (R16), the automatic check (R18) and the `lang` of `<html>` (R15).

## Known failures

- The base folder changes without checking whether it exists, is writable or is an absolute path. `apps/gerenciador/src/agente/store.ts:13`, `apps/gerenciador/src/agente/rpc.ts:226`
