# Drive backup and export

> Status: partial · Area: manager

## What it does

With the Google account signed in, "Fazer cópia agora" (Back up now) sends the context controller's library and profiles to the app's hidden folder in the person's own Google Drive, and "Restaurar uma cópia" (Restore a backup) brings a copy back on this or another computer after showing the plan. It uses the `drive.appdata` scope the sign-in already has (`core/google-login.md` R1): no new scope and no owner step. Secrets and personal paths never leave the computer. The security report export to Google Docs and Sheets is not built yet (Known failures).

## Rules

R1. The "Cópia da biblioteca no Drive" (Library backup on Drive) part of the account card shows only when signed in (`manager/google-account.md` R1). "Fazer cópia agora", picking a copy and "Restaurar" ask for the window key (`manager/window-confirmation.md`); listing the copies reads only and does not. One backup or restore at a time: another call meanwhile gets `busy`.
R2. A copy is one file `specialist-agent-backup.json` in `appDataFolder`, with the Drive `appProperties` `device` (this computer's id, `manager/google-account.md` R4), `computer` (its name, up to 60 characters) and `at` (the date). The content is JSON with `version: 1`, `kind: "library"`, `at`, `computer` (`id`, `name`), the library's portable `manifest`, `profiles` (the text of `perfis.json` or null), `files` (path relative to the library and content in base64), `stripped` and `leftOut`.
R3. What goes is the library export (`exportLibrary` of specialist-context): only items with lever `arquivo` or `json`, with `~/` paths. Items in place (`toml`, `flag`), outside the home folder or whose copy is gone are left out and listed with the reason. `.git` and `node_modules` inside an item do not go.
R4. The secret detector (`packages/core/src/backup/secrets.ts`, pure) leaves an item out whole, with the reason, when a file is named `.env` or `.env.*` (except `.env.example`, `.env.sample`, `.env.template`), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa*` or `id_ed25519*`; when a text file has a value in a known key format (the library's formats, a `PRIVATE KEY` block or `Bearer` with 20 characters or more); or when it has a symbolic link. A binary file is not read.
R5. Personal paths: the home folder, with `/` or `\`, any case, also escaped inside JSON, becomes `~` in every text file, in the manifest and in the connector configuration.
R6. Connector (`json` lever): every `env` and `headers` value becomes `""`, except a variable reference (`${...}` or `$NAME`); any other text (command, arguments, address) with a secret is masked with `***`. Each connector with a change goes to `stripped` with the names of the fields (`env.API_KEY`, `headers.Authorization`, `args`), never the values. The manifest's texts (the connector description) are masked the same way.
R7. A `perfis.json` with a secret stays out (`profiles: null`) and is listed; the home folder in it becomes `~`.
R8. A library manifest that cannot be read, or of another version, stops the backup with error `library` before any request: a copy of it would carry an empty library.
R9. A copy above 20 MB (20,971,520 bytes) is refused with `too-big` before any request.
R10. After the upload, only this computer's copies (same `device`) beyond the 5 newest are deleted. Copies of another computer are never deleted. A deletion that fails leaves the copy for the next backup.
R11. The result says how many items went, the size, what was left out with the reason and which connectors had secrets taken out.
R12. "Restaurar uma cópia" lists every copy in Drive, of every computer, newest first, with the computer name, the date, the size and a mark on this computer's ones; the person picks one.
R13. Picking a copy downloads it and checks it: valid JSON, `version` 1, `kind` `library`, every file path relative with no `..`, drive letter or empty segment, and base64 content. A copy that fails gets `invalid` and nothing is written. The files go to a temporary folder that is removed at the end, and the library's `importLibrary` runs in simulation: the plan shows, per item, "entra" (goes in), "já tem" (already here), "IA ausente" (AI missing) or "recusado" (refused) with the reason; each connector in `stripped` is marked "preencha de novo" (fill in again) with the fields; and whether `perfis.json` goes in (only when there is none here). Nothing changes on the computer.
R14. "Restaurar" in the plan downloads the same copy again and runs the import for real. It never replaces anything local: an item already here, a taken destination and a local `perfis.json` stay. It never rewrites a file it could not read: an unreadable library manifest stops everything with `library`, an unreadable AI configuration fails only that item, an unreadable `perfis.json` is kept. The items enter the library and go back into context with `library return`; the router is ensured in the AIs that got items.
R15. A copy gone from Drive (404) gives `missing`. A `signed-out` from Drive signs out as in `manager/google-account.md` R12; any other account error shows its code.
R16. "Apagar meus dados do Drive" also deletes every copy (`core/synced-profile-and-drive.md` R16).
R17. Every text exists in Portuguese and English.

## Files

- `packages/core/src/backup/secrets.ts:19` — `isSecretFileName`; `:26` — `hasSecret`; `:36` — `toTilde`; `:64` — `cleanConnector`; `:96` — `cleanStrings` (R4 to R7)
- `packages/core/src/backup/copies.ts:5` — `MAX_BACKUP_BYTES`; `:26` — `copiesToPrune` (R9, R10)
- `packages/core/src/node/drive-backup.ts:80` — `buildBackup`; `:189` — `parseBackup`; `:245` — `restoreBackup` (R2 to R9, R13, R14)
- `packages/sync/src/drive.ts:207` — `createBackupStore`, the copies in Drive (R2, R10, R12)
- `apps/manager/src/agent/account/backup.ts:36` — `createDriveBackup`: backup, list, plan and restore (R1, R10, R11, R15)
- `apps/manager/src/agent/rpc.ts:348-351` — `backupList`, `backupNow`, `backupPlan`, `backupRestore` (R1)
- `apps/manager/src/interface/src/features/account/LibraryBackup.tsx:65` — `LibraryBackup`, the card part; `:131` — `RestoreModal`, the list, the plan and the confirmation (R11 to R13)

## Tests

- `packages/core/test/backup-secrets.test.ts` — secret file names, key formats, home folder to `~` (also escaped), connector values stripped with the field names, variable references kept, copies pruned per computer (R4 to R7, R10).
- `packages/core/test/drive-backup.test.ts` — with fake homes and a fake Drive: a `.env` and a key take the item out; a connector's `env` comes out empty and marked; the home folder never in the uploaded text; above 20 MB refused with no request; an unreadable manifest refused; 5 copies kept per computer and another computer's kept; restore plan changes nothing; restore writes only after it is asked and keeps what exists; an unreadable manifest on the receiving side stops it; an unsafe path refused (R2 to R15).
- `packages/sync/test/drive.test.ts` — upload with the computer and date, list of every computer, delete; erase also removes the copies (R2, R12, R16).
- `apps/manager/tests/agent/drive-backup.test.ts` — backup, list, plan and restore through the agent with a fake Drive; `busy`; `signed-out` signs out (R1, R15).
- `apps/manager/tests/agent/confirmation.test.ts` — `backupNow`, `backupPlan` and `backupRestore` without the key get 403 (R1).
- `apps/manager/tests/interface/drive-backup.test.tsx` — the buttons, the list with computer and date, the plan with "preencha de novo" and the confirmation (R11 to R13, R17).

## Known failures

- The security report export to Google Docs (HTML converted) and Sheets (CSV converted), with the `drive.file` scope asked only on that click, is not built yet (owner request 6d).
- The terminal has no backup command; the Git backup is `planned/git-backup.md`.
- The detector only finds known formats: a secret in another format inside a skill's text gets through (R4).
