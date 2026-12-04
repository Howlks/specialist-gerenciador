# On the web (skills for Claude.ai)

> Status: ready · Area: manager

## What it does

Claude.ai does not let another app install skills in the user's account. So the manager builds one `.zip` per installed skill, and the user uploads it once under Personalizar › Skills (Customize › Skills). The uploaded skill works in Claude.ai and in Claude Code on the web. The synced profile records each upload (R8), but nothing reads `perfil.web` yet. It is the only path to the web, and a manual one: the paths without a file (plugin marketplace in Claude.ai, remote MCP connector) are `planned/install-from-web.md`.

## Rules

R1. Works for a standalone skill with `SKILL.md` and for a plugin (one `.zip` per skill of the inventory that has `SKILL.md`). A key that is not installed returns `no-item`; another type, or no folder with `SKILL.md`, returns `no-skill`.
R2. The files go to `<pasta base>/Para a web/<nome da pasta>.zip`.
R3. The `.zip` carries the whole folder, except `.git`, `node_modules`, `__pycache__`, `.DS_Store`, `.venv`, `venv` and shortcuts (links).
R4. If the sum of a skill's raw files goes over 30 MiB (31,457,280 bytes; exactly 30 MiB passes), it returns `too-large` with the skill name and the item does not go into the list.
R5. If `nome.zip` is already among the files of another item in `web.json`, or already exists in the folder and is not from the item's own previous record (the user's file, never rewritten), case-insensitive, it becomes `nome (rótulo).zip`, then `nome (rótulo 2).zip`. The label is the key with each run of characters outside letter, digit, `_`, `.` and `-` replaced by `-` (`plugin:a@m` becomes `plugin-a-m`). The `.zip` files of the item's own previous record do not count, and the name is computed again on every build. The `.zip` files of the previous record that the new build no longer uses are deleted; a `.zip` is only deleted inside a `Para a web` folder. All `.zip` files are built in memory before writing; if the write fails, this build's new `.zip` files are deleted and the error is raised, without changing `web.json`.
R6. The list of what was taken lives in `~/.specialist-agent/web.json`: key, name, item, files and date.
R7. "Tirar da lista" (Remove from list) deletes the item's `.zip` files, except those that another item also lists. A failure to delete only removes it from the list.
R8. With a Google account, building and removing mark in the synced profile each skill by `<chave do item>/<nome>`, with the item and `on` turned on or off. Old records keyed only by the skill name (no `/`) are dropped when the profile is read.
R9. The screen has three parts: how it works (3 steps), "Já levadas" (Brought to the web) (build again, only if the item is still installed; show in folder; remove from list) and "Dá para levar" (Skills you can bring) (build).
R10. A successful build closes the drawer, reloads the list and opens a modal with each skill by the real file name and the size, steps 2 and 3 and the buttons "Mostrar na pasta" (show in folder) (the first file; if it was deleted, the "não achei para abrir" (Couldn't find it to open) warning shows), "Abrir o Claude.ai" (Open Claude.ai) and "Pronto" (Done). A failure shows a warning: one for `too-large`, another for the rest.
R11. The drawer of an item with skills shows the same action and the date of the last upload.
R12. Build (`webExport`) and remove from list (`webForget`) ask for the window key; `webList` does not.
R13. The manager removes nothing from Claude.ai: the user removes it there and clicks "Tirar da lista" (Remove from list).
R14. A skill or plugin disabled on this PC (its folder in `disabled/skills`, or the plugin turned off) is still offered and builds normally: disabling is about the local context, and the web is a separate account. In "Dá para levar" (Skills you can bring) and "Já levadas" (Brought to the web), its row carries the "desativado" (disabled) mark, whose tip says so.
R15. Only a plugin's skills go to the web: Claude.ai Skills takes only skills, so the plugin's commands, agents, hooks and connectors stay out (`planned/install-from-web.md`).
R16. The `.zip` is the installed copy as it is on disk: no new security read and no version check (the pinned version is `planned/security-phase-2.md`, R2 and R3).
R17. Changing the base folder moves nothing: the `.zip` files already built stay where they were and the list points there; building again writes to the new folder and deletes the old ones (R5).

## Files

- `apps/manager/src/agent/web.ts:16` — folder, exclusions and limit
- `apps/manager/src/agent/web.ts:58` — building the `.zip` files and picking the name
- `apps/manager/src/agent/web.ts:92` — remove from list
- `apps/manager/src/agent/zip.ts` — in-house `.zip` builder
- `apps/manager/src/agent/rpc.ts:233` — the `webList`, `webExport`, `webForget` calls
- `apps/manager/src/agent/account/account.ts:189` — upload record in the profile
- `apps/manager/src/interface/src/state/actions.ts:259` — build and remove on the screen, warnings
- `apps/manager/src/interface/src/features/web/WebScreen.tsx:137` — the screen; `:13` — the disabled mark (R14)
- `apps/manager/src/interface/src/features/web/WebModal.tsx:11` — modal after building
- `apps/manager/src/interface/src/features/drawer/EntryDetails.tsx:95` — block in the drawer

## Tests

- `apps/manager/tests/agent/web.test.ts` — `.zip` with the folder and `SKILL.md`, without `.git`; wrong type refused; plugin skill without `SKILL.md` skipped; separate names for the same folder in three items, same name when building again, and "tirar" (remove) without deleting the other one's.
- Also covered: the user's file not rewritten, limit in the middle of the plugin without a loose `.zip`, deleting the `.zip` that the record no longer uses, write failure without an orphan, path outside `Para a web` not deleted, and the profile key.
- `packages/sync/test/profile.test.ts` — an old web record keyed only by the skill name is dropped on read and not written.
- `apps/manager/tests/interface/web-screen.test.tsx` — a disabled skill is offered with the disabled mark, in both lists and languages (R14).
- `no-item` and the rest of the screen have no test.

## Known failures

None.
