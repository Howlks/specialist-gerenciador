# On the web (skills for Claude.ai)

> Status: ready · Area: manager

## What it does

Claude.ai does not let another app install skills in the user's account: there is no API for it. So the manager does every step it can: it builds one `.zip` per installed skill, copies the file's path, shows the file in its folder and opens the Claude.ai skills page (Customize › Skills, `https://claude.ai/customize/skills`). The user's part is short: + › Create skill › Upload a skill, paste the path in the file window, and "Já enviei" (I've sent it). The uploaded skill works in Claude.ai and in Claude Code on the web. Each `.zip` records a content hash of the skill, so a skill that changed after its upload (an update) asks to be sent again. The synced profile records each build (R8), but nothing reads `perfil.web` yet. The paths without a file (plugin marketplace in Claude.ai, hosted connector) are `planned/install-from-web.md`.

## Rules

R1. Works for a standalone skill with `SKILL.md` and for a plugin (one `.zip` per skill of the inventory that has `SKILL.md`). A key that is not installed returns `no-item`; another type, or no folder with `SKILL.md`, returns `no-skill`.
R2. The files go to `<pasta base>/Para a web/<nome da pasta>.zip`. Nothing is written outside the `Para a web` folder, except the list (R6).
R3. The `.zip` carries the whole folder, except `.git`, `node_modules`, `__pycache__`, `.DS_Store`, `.venv`, `venv` and shortcuts (links). Its top folder is the `name` of the `SKILL.md` frontmatter when that name is valid for Claude.ai (lowercase letters, digits and single hyphens, up to 64 characters, without the words `anthropic` and `claude`); otherwise the skill's folder name. The `.zip` file keeps the folder name (R2, R5), and the record keeps the top folder used (`root`).
R4. If the sum of a skill's raw files goes over 30 MiB (31,457,280 bytes; exactly 30 MiB passes), it returns `too-large` with the skill name and the item does not go into the list.
R5. If `nome.zip` is already among the files of another item in `web.json`, or already exists in the folder and is not from the item's own previous record (the user's file, never rewritten), case-insensitive, it becomes `nome (rótulo).zip`, then `nome (rótulo 2).zip`. The label is the key with each run of characters outside letter, digit, `_`, `.` and `-` replaced by `-` (`plugin:a@m` becomes `plugin-a-m`). The `.zip` files of the item's own previous record do not count, and the name is computed again on every build. The `.zip` files of the previous record that the new build no longer uses are deleted; a `.zip` is only deleted inside a `Para a web` folder. All `.zip` files are built in memory before writing; if the write fails, this build's new `.zip` files are deleted and the error is raised, without changing `web.json`.
R6. The list of what was taken lives in `~/.specialist-agent/web.json`: key, name, item, date and, per skill, the file, its size, the content hash (R18) and, after "Já enviei", the upload date and the hash that went (R19).
R7. "Tirar da lista" (Remove from list) works per skill: it deletes that skill's `.zip`, except when another item also lists it, and the item leaves the list with its last skill. A failure to delete only removes it from the list. A skill still installed goes back to "Para enviar" (To send).
R8. With a Google account, building and removing mark in the synced profile each skill by `<chave do item>/<nome>`, with the item and `on` turned on or off. Old records keyed only by the skill name (no `/`) are dropped when the profile is read.
R9. The screen, one row per skill, has four parts: "Por que tem um passo seu" (Why one step is yours), which says once that Claude.ai lets no other app install into the account; "Para enviar" (To send), with the skills that changed since the upload first (R20) and then the rest by name, each with "Enviar para o Claude.ai" (Send to Claude.ai) and, when its `.zip` is already built, "Já enviei"; "Já no Claude.ai" (Already in Claude.ai), with the sent skills and the `.zip` files of skills no longer installed ("não está mais instalada"), each with "Mostrar arquivo" (Show file) and "Tirar da lista"; and "Conectores" (Connectors, R22).
R10. "Enviar para o Claude.ai" builds the item's `.zip` files only when one is missing, out of date (its hash differs from the installed skill's, or its top folder is not the one R3 gives now), from before the hash, or outside the current `Para a web` folder (`webExport`); an up-to-date `.zip` is not rewritten. On the click itself, before the build, the window starts the clipboard write (with the text still to come, where the browser allows it) and opens an empty tab, so the browser does not block it however long the build takes. After the build, in this order, the window gives the `.zip`'s full path to that clipboard write (where the browser has no such write, it copies the path then), loads the Claude.ai skills page in the tab, and asks the agent to show the file selected in the file manager. A build that fails or returns nothing closes the tab. Under the row, the guide shows: "+ › Create skill › Upload a skill"; in the file window, paste the path with Ctrl+V and Enter (Windows and Linux) or Cmd+Shift+G, Cmd+V and Enter (Mac), or drag the file from the folder that opened; then turn the skill on and click "Já enviei". The guide shows the full path with "Copiar caminho" (Copy path); when the browser refused the copy, it says so. It also has "Abrir a página de skills" (Open the skills page) and "Depois" (Later). A failure shows a warning: one for `too-large`, another for the rest. Without the window key nothing is copied or opened: a window that knows it lacks the key opens no tab on the click, and a key lost during the call closes the tab of the click.
R11. The drawer of an item with skills shows "Enviar para o Claude.ai" (or "Enviar de novo" when one changed) while a skill of the item is still to send, which runs R21 for that item, and the date of the last upload.
R12. `webExport`, `webMarkSent` and `webForget` ask for the window key; `webList` does not. The clipboard and the browser only change on the user's click.
R13. The manager removes nothing from Claude.ai: the user removes it there and clicks "Tirar da lista".
R14. A skill or plugin disabled on this PC (its folder in `disabled/skills`, or the plugin turned off) is still offered and builds normally: disabling is about the local context, and the web is a separate account. Its row carries the "desativado" (disabled) mark, whose tip says so.
R15. Only a plugin's skills go to the web: Claude.ai Skills takes only skills, so the plugin's commands, agents and hooks stay out (`planned/install-from-web.md`).
R16. The `.zip` is the installed copy as it is on disk: no new security read and no version check (the pinned version is `planned/security-phase-2.md`, R2 and R3).
R17. Changing the base folder moves nothing: the `.zip` files already built stay where they were and the list points there; the next send writes to the new folder and deletes the old ones (R5, R10).
R18. The content hash of a skill is the SHA-256 over, in path order, each file's path inside the folder and the SHA-256 of its bytes, with the files of R3. The agent keeps each file's hash while its size and date stay the same, so listing does not read every skill again.
R19. "Já enviei" (`webMarkSent`) records, per skill, the date and the hash of the `.zip` that went; a record from before the hash takes the installed skill's hash. Building again keeps the mark. It can be undone (`on` false).
R20. `webList` compares each sent skill with the installed one: `sent` while the hashes match or the item is no longer installed, `changed` when they differ, `new` before "Já enviei". A changed skill shows "Mudou desde o envio" (Changed since sent), whose tip says Claude.ai still has the old version, and "Enviar de novo" (Send again), at the top of "Para enviar". The window reads the list again when it opens the screen and after each scan.
R21. "Enviar todas (n)" (Send all), shown with two or more skills to send, opens the tab and starts the copy on the click like R10, builds every pending item at once (R10), copies the folder path, loads the Claude.ai skills page in the tab and opens the folder, and shows a checklist: the steps for paste-the-folder-then-pick-the-file, the folder path with "Copiar caminho", one row per `.zip` not yet sent with its size and "Já enviei" (which turns into "Enviada"), "Mostrar a pasta", "Abrir a página de skills" and "Pronto". An item that fails is warned and the rest go on.
R22. "Conectores" lists the installed MCP connectors. One whose transport is `http` or `sse` with an `https` address on a public host (not `localhost`, `.local`, a name without a dot, a loopback, private or link-local address) shows the address, "Copiar endereço" (Copy address) and "Abrir os conectores do Claude.ai" (`https://claude.ai/customize/connectors`), with the note "+ Add › Add custom connector". Any other says it only runs on this computer, with no action.

## Files

- `apps/manager/src/agent/web.ts:18` — folder, exclusions and limit
- `apps/manager/src/agent/web.ts:50` — `contentHash` (R18); `:71` — `fileState` (R20)
- `apps/manager/src/agent/web.ts:124` — `upToDate`, with the top folder; `:59` — `validSkillName`; `:62` — `zipRoot`, the top folder (R3); `:166` — the entries under it
- `apps/manager/src/interface/src/api/http.ts:101` — `openOnClick`, the tab and the copy started on the click (R10, R21)
- `apps/manager/src/agent/web.ts:214` — `list` with the state; `:223` — `markSent`; `:240` — `forget`, per skill
- `apps/manager/src/agent/zip.ts` — in-house `.zip` builder
- `apps/manager/src/agent/rpc.ts:272` — the `webList`, `webExport`, `webMarkSent`, `webForget` calls
- `apps/manager/src/agent/account/account.ts:189` — upload record in the profile
- `apps/manager/src/interface/src/state/actions.ts:269` — `webSend` (R10); `:299` — `webSendMany` (R21); `:332` — `webMarkSent`
- `apps/manager/src/interface/src/lib/claude-web.ts:6` — the Claude.ai pages; `:23` — `remoteConnectorUrl` (R22)
- `apps/manager/src/interface/src/features/web/rows.ts:30` — `webRows`, one row per skill; `:51` — `toSend`, changed first
- `apps/manager/src/interface/src/features/web/WebScreen.tsx:253` — the screen; `:58` — the guide in place; `:16` — the disabled mark (R14); `:210` — connectors
- `apps/manager/src/interface/src/features/web/WebGuide.tsx:8` — the steps for each system; `:22` — the path to paste
- `apps/manager/src/interface/src/features/web/WebModal.tsx:15` — the checklist of "Enviar todas"
- `apps/manager/src/interface/src/features/drawer/EntryDetails.tsx:97` — block in the drawer

## Tests

- `apps/manager/tests/agent/web.test.ts` — `.zip` with the folder and `SKILL.md`, without `.git`; wrong type refused; plugin skill without `SKILL.md` skipped; separate names for the same folder in three items, same name when building again, and "tirar" (remove) without deleting the other one's.
- Also covered: the user's file not rewritten, limit in the middle of the plugin without a loose `.zip`, deleting the `.zip` that the record no longer uses, write failure without an orphan, path outside `Para a web` not deleted, and the profile key.
- Same file: the hash recorded and an up-to-date `.zip` not rewritten, rebuilt after a change or when deleted, a record from before the hash and a new base folder (R10, R17, R18); "Já enviei", `changed` after an update and kept across a rebuild, undoing it, and the installed hash for an old record (R19, R20); "Tirar da lista" of one skill (R7); the calls pass the installed items and the skill.
- `apps/manager/tests/agent/confirmation.test.ts` — `webMarkSent` without the key is refused (R12).
- `packages/sync/test/profile.test.ts` — an old web record keyed only by the skill name is dropped on read and not written.
- `apps/manager/tests/interface/web-screen.test.tsx` — the disabled mark (R14); the send click: the tab opened on the click, the build, the full path copied, the skills page loaded into the tab and the file shown, the guide for Windows, Mac and Linux, "Já enviei" (R10, R19); the refused copy; nothing without the key (R12); "Enviar todas" with the checklist (R21); the changed skill first (R20); the connectors and which addresses count as online (R22); every text in both languages.
- `apps/manager/tests/agent/web.test.ts:314` — the top folder is the `SKILL.md` `name` when valid, else the folder; a `.zip` with another top folder is rebuilt (R3, R10).
- `apps/manager/tests/interface/open-on-click.test.ts` — the empty tab opens on the click and gets the page later without `opener`; only a web address goes in; a blocked tab opens the usual way; with `ClipboardItem` the write starts on the click; without it the copy happens when the text arrives (R10).
- `apps/manager/tests/interface/web-screen.test.tsx:122` — a window without the click tab (the demo) copies and then opens, as before; `:132` — without the key the tab of the click closes; `:143` — a window known to lack the key opens no tab on either button (R10, R12, R21).
- `apps/manager/tests/interface/window.test.tsx` — the send, send-all and "Já enviei" actions change nothing on an empty (403) call.
- `no-item` has no test.

## Known failures

- A browser without a clipboard write whose text comes later (R10) copies after the build, when the new tab already has the focus: it usually refuses, and the guide says so and offers "Copiar caminho" (Copy path).
- A skill whose `SKILL.md` `name` is not valid for Claude.ai (R3) goes with the folder name, which Claude.ai refuses when it differs from the `name`; the manager does not rewrite the user's `SKILL.md`.
