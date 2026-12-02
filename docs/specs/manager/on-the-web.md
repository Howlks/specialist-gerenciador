# On the web (skills for Claude.ai)

> Status: ready · Area: manager

## What it does

Claude.ai does not let another app install skills in the user's account. So the manager builds one `.zip` per installed skill, and the user uploads it once under Personalizar › Skills (Customize › Skills). The uploaded skill works in Claude.ai and in Claude Code on the web. The synced profile records each upload (R8), but nothing reads `perfil.web` yet.

## Rules

R1. Works for a standalone skill with `SKILL.md` and for a plugin (one `.zip` per skill of the inventory that has `SKILL.md`). A key that is not installed returns `sem-item`; another type, or no folder with `SKILL.md`, returns `sem-skill`.
R2. The files go to `<pasta base>/Para a web/<nome da pasta>.zip`.
R3. The `.zip` carries the whole folder, except `.git`, `node_modules`, `__pycache__`, `.DS_Store`, `.venv`, `venv` and shortcuts (links).
R4. If the sum of a skill's raw files goes over 30 MiB (31,457,280 bytes; exactly 30 MiB passes), it returns `grande` with the skill name and the item does not go into the list.
R5. If `nome.zip` is already among the files of another item in `web.json`, or already exists in the folder and is not from the item's own previous record (the user's file, never rewritten), case-insensitive, it becomes `nome (rótulo).zip`, then `nome (rótulo 2).zip`. The label is the key with each run of characters outside letter, digit, `_`, `.` and `-` replaced by `-` (`plugin:a@m` becomes `plugin-a-m`). The `.zip` files of the item's own previous record do not count, and the name is computed again on every build. The `.zip` files of the previous record that the new build no longer uses are deleted; a `.zip` is only deleted inside a `Para a web` folder. All `.zip` files are built in memory before writing; if the write fails, this build's new `.zip` files are deleted and the error is raised, without changing `web.json`.
R6. The list of what was taken lives in `~/.specialist-agent/web.json`: key, name, item, files and date.
R7. "Tirar da lista" (Remove from list) deletes the item's `.zip` files, except those that another item also lists. A failure to delete only removes it from the list.
R8. With a Google account, building and removing mark in the synced profile each skill by `<chave do item>/<nome>`, with the item and `on` turned on or off. Old records keyed only by the skill name (no `/`) are dropped when the profile is read.
R9. The screen has three parts: how it works (3 steps), "Já levadas" (Brought to the web) (build again, only if the item is still installed; show in folder; remove from list) and "Dá para levar" (Skills you can bring) (build).
R10. A successful build closes the drawer, reloads the list and opens a modal with each skill by the real file name and the size, steps 2 and 3 and the buttons "Mostrar na pasta" (show in folder) (the first file; if it was deleted, the "não achei para abrir" (Couldn't find it to open) warning shows), "Abrir o Claude.ai" (Open Claude.ai) and "Pronto" (Done). A failure shows a warning: one for `grande`, another for the rest.
R11. The drawer of an item with skills shows the same action and the date of the last upload.
R12. Build (`webExport`) and remove from list (`webForget`) ask for the window key; `webList` does not.
R13. The manager removes nothing from Claude.ai: the user removes it there and clicks "Tirar da lista" (Remove from list).

## Files

- `apps/gerenciador/src/agente/web.ts:16` — folder, exclusions and limit
- `apps/gerenciador/src/agente/web.ts:58` — building the `.zip` files and picking the name
- `apps/gerenciador/src/agente/web.ts:92` — remove from list
- `apps/gerenciador/src/agente/zip.ts` — in-house `.zip` builder
- `apps/gerenciador/src/agente/rpc.ts:224` — the `webList`, `webExport`, `webForget` calls
- `apps/gerenciador/src/agente/account/account.ts:180` — upload record in the profile
- `apps/gerenciador/src/interface/src/state/actions.ts:252` — build and remove on the screen, warnings
- `apps/gerenciador/src/interface/src/features/web/WebScreen.tsx:116` — the screen
- `apps/gerenciador/src/interface/src/features/web/WebModal.tsx:11` — modal after building
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:95` — block in the drawer

## Tests

- `apps/gerenciador/tests/agente/web.test.ts` — `.zip` with the folder and `SKILL.md`, without `.git`; wrong type refused; plugin skill without `SKILL.md` skipped; separate names for the same folder in three items, same name when building again, and "tirar" (remove) without deleting the other one's.
- Also covered: the user's file not rewritten, limit in the middle of the plugin without a loose `.zip`, deleting the `.zip` that the record no longer uses, write failure without an orphan, path outside `Para a web` not deleted, and the profile key.
- `packages/sync/test/profile.test.ts` — an old web record keyed only by the skill name is dropped on read and not written.
- `sem-item` and the screen have no test.

## Known failures

- It is the only path to the web and it is manual. It does not cover the paths without a file: plugin marketplace in Claude.ai and remote MCP connector (planned; see the install-from-web specs).
- A plugin's commands, agents, hooks and connectors do not go in the `.zip`.
- The `.zip` is built from the local copy, without checking security or pinning a version.
- Disabled skills have their folder in `disabled/skills` and build normally; a disabled plugin too. There is no warning about this.
- The screen counts the inventory's skills without checking `SKILL.md`: it offers "Gerar" (Build file) and shows a count that may be wrong (`apps/gerenciador/src/interface/src/state/derived.ts:96`).
- Changing the base folder leaves the old `.zip` files on the old path; the list keeps pointing there, and the collision compares full paths (`apps/gerenciador/src/agente/web.ts:61`, `apps/gerenciador/src/agente/rpc.ts:219`).
