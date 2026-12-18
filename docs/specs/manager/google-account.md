# Google account

> Status: ready · Area: manager

## What it does

Signing in with the Google account syncs "Meu setup" (My setup) and the snapshot of this computer with the app's hidden folder in Google Drive. The tokens stay only in the agent; the window never sees them. The package built by "Release" carries the Google credentials (`account.googleClientIdDesktop` and the `SA_GOOGLE_DESKTOP_SECRET` secret, both set since 2026-12-03); version 3.2.0 and a run from the source code have none, so the account is hidden there. The profile format and the sign-in live in `packages/sync`. The language is not synced: the manager keeps its own setting (`core/synced-profile-and-drive.md` R1). Neither are the library and the profiles of the context controller: "Fazer cópia agora" (Back up now) sends them, on request, to separate files in the same hidden folder, and "Restaurar uma cópia" (Restore a backup) brings them back (`manager/drive-backup-and-export.md`).

## Rules

R1. The account only shows if the package was built with `__SA_GOOGLE_CLIENT_ID__` and `__SA_GOOGLE_SECRET__`. When running from the source code, it is hidden.
R2. Sign-in in the default browser (PKCE, callback on `127.0.0.1`). Only one sign-in at a time; it can be cancelled.
R3. The refresh token lives in `~/.specialist-agent/account/account.json`, written through a temporary file and a rename (`files-on-disk.md` R6), with mode 600 on every write (Mac and Linux); on Windows the mode does not apply: the home folder is already only the user's. "Sair" (Sign out) deletes the file without revoking the token at Google (`forget`), so the other computers signed in to the same account stay signed in; "Apagar meus dados do Drive" (Delete my data from Drive) revokes the token and deletes the file (`signOut`). To cut the app off every computer without deleting the data, the person removes the access in their Google account. An `invalid_grant` when renewing the token also deletes it, and so does Drive refusing with 401 during sync or erase, but without revoking (R12, R13). Deleting uses `unlinkSync` (Node 24.3's `rmSync` does not delete a path with an accent and gives no error); if the file is still there, the delete gives an error.
R4. The local copy of the profile lives in `account/profile.json`. The computer id, random and fixed, lives in `account/device.json`; an id outside `/^[A-Za-z0-9_-]{6,64}$/` is replaced by a new one. Signing out does not delete the id.
R5. Syncs: on start (if already signed in; the first sync waits for the first read of what is installed, R18), after signing in, every 15 minutes, 5 seconds after each job (several changes become a single sync), when the window gets focus back (the window calls `accountFocus`; it only syncs if the last sync attempt, good or with an error, is more than 2 minutes old and nothing is in progress) and on the "Sincronizar agora" (Sync now) button. The 15-minute loop is created on start whenever there are credentials and, without sign-in, does nothing.
R6. One sync at a time. Whoever arrives during one waits for the same one.
R7. Computer snapshot: name (up to 60 characters; empty becomes "Computador" (Computer)), system, agent version, what is installed (key, name, type, active, item, version; Cursor and Codex stay out, `manager-across-ais.md` R6) and a PC summary (brand, GPU, VRAM, RAM). With no PC detected, the previously saved summary stays.
R8. With no change in the snapshot, "visto em" (seen on) only moves every 12 hours, so as not to write to Drive for nothing.
R9. "Escolhidos no site" (Chosen on the website): the My setup items that are not on this computer and that the catalog knows. An item only in Cursor or Codex counts as not here, because the install goes to Claude Code (`manager-across-ais.md` R6). They show in Installed with "Instalar" (Install) and "Dispensar" (Dismiss); "Instalar todos" (install all) only shows with 2 or more.
R10. "Dispensar" (Dismiss) removes the item from My setup on every computer. Only an item in the chosen list (R9) can be dismissed; any other id, such as an item installed here, changes nothing.
R11. Building or removing a `.zip` on the "Na web" (On the web) screen records the upload in the profile.
R12. A `signed-out` error during a sync removes the user and the chosen items from the state (`user: null`, `chosen: []`) and does not delete the local profile. The vault only goes away when Google refused: the `invalid_grant` on renewal (R3) or Drive answering 401 even after renewing the token. In that case the vault is deleted without revoking the token at Google (`forget`), so as not to sign the other computers out of the account, and the next start stays signed out. A `signed-out` from an empty or unreadable vault deletes nothing, and the next start comes back signed in. Every error, `signed-out` included, shows in a banner on the account card; when the card already explains the ended session (R19), that text replaces the `signed-out` banner.
R13. "Sair" (Sign out) clears the local profile. "Apagar meus dados do Drive" (Delete my data from Drive) asks for confirmation, whose text says it also disconnects the app from the Google account on every computer and on the site (the revocation in R3 ends every session of the project), deletes every file of the app's folder in Drive (the setup file and the library backups) and signs out of the account. If Drive fails with `signed-out`, it signs out as in R12, without clearing the local profile; with another error, the user stays signed in. If the vault cannot be deleted, on "Sair" or after "Apagar", the user stays signed in, the local profile stays and the error `disco` shows, since the next start would come back signed in. The error shows in the banner.
R14. Busy states: `login`, `sync`, `logout`, `erase`. The buttons are disabled while it lasts.
R15. `accountLogin`, `accountLogout`, `accountDismiss` and `accountErase` ask for the window key. `accountCancel`, `accountSync` and `accountFocus` do not: `accountSync` and `accountFocus` only start the same sync the agent runs on its own every 15 minutes (R5), with the same snapshot.
R16. The chosen items are recomputed at the end of each job, before the sync.
R17. Without sign-in, "Dispensar" (Dismiss) and the upload record from "Na web" (On the web) do nothing.
R18. The signed-in user comes from the vault as soon as the agent starts, before the first read of what is installed; this asks nothing of the network (`DesktopLogin.user()`, `core/google-login.md` R6). So the card never shows "Entrar com Google" (Sign in with Google) while the vault still holds an account. Syncing, the 15-minute loop and the focus sync only begin after that first read, so the snapshot never goes out empty; a sync asked for before it (a job, the window focus, "Sincronizar agora" (Sync now), a sign-in during the read) is dropped, and the first sync after the read covers it. If the first read fails, the account starts anyway, the failure goes to the log and the rest of the agent's start (hardware, usage, update checks, self-update) still runs. Until a read succeeds, the snapshot keeps the installed list the local profile already has for this computer; with no record of this computer there, the sync leaves the computers in the profile as they are, and the chosen list stays empty (nothing says what is here yet).
R19. Session ended by Google: nobody is signed in, the vault is gone (or empty), yet `account/profile.json` still has this computer (`devices[id]`). That happens only when Google refused the session (R12 deletes the vault then), because "Sair" (Sign out) and "Apagar meus dados do Drive" (Delete my data from Drive) clear the local profile (R13). A vault still on disk that cannot be read, or that is corrupt, signs out without this text: Google did nothing there, and the next start can come back signed in (R12). It is worked out from those two files, at start and after every sign-in, sign-out and lost session, so it also shows after a restart. The card then shows, above "Entrar com Google": "O Google encerrou o acesso deste computador. Entre de novo para ele voltar a aparecer no site." / "Google ended this computer's access. Sign in again to see it on the site again."
R20. In reach: while the account is configured (R1) and nobody is signed in, the Installed screen shows one line: "Veja no site este computador e o que está instalado nele: entre com o Google." / "See this computer and what it has on the site: sign in with Google." Its "Entrar com Google" button runs the same sign-in as the card (R2) and, while it lasts, waits disabled. Its close button saves the `accountHintClosed` setting (`true`; default `false`), and the line does not come back. Without credentials it never shows.

## Files

- `apps/manager/src/agent/account/account.ts:31` — sign-in, sync, sign out, erase
- `apps/manager/src/agent/account/account.ts:127` — window focus: waits 2 minutes since the last attempt
- `apps/manager/src/agent/account/snapshot.ts:47` — computer snapshot and chosen items
- `apps/manager/src/agent/account/vault.ts:9` — refresh token file
- `apps/manager/src/agent/account/local.ts:6` — local profile and computer id
- `apps/manager/src/agent/start.ts:170` — credentials coming from the build
- `apps/manager/src/agent/account/account.ts:102-105` — `signed-out`: leaves the state and only deletes the vault on Drive's 401
- `apps/manager/src/agent/account/account.ts:79` — the session ended by Google, from the vault and the local profile (R19)
- `apps/manager/src/agent/account/vault.ts:25` — a vault on disk that cannot be read throws instead of passing for gone (R19)
- `apps/manager/src/agent/account/account.ts:153` — `load`: the user from the vault before the first read; `:172` — `start`: the loop and the first sync after it (R18)
- `apps/manager/src/agent/account/account.ts:36` — `aroundFirstRead`: `load` before the first read, `start` after it even when it fails, and a failed read only logged (R18)
- `apps/manager/src/agent/start.ts:229` — the agent's first read goes through `aroundFirstRead`, then the rest of the start runs (R18)
- `apps/manager/src/agent/account/snapshot.ts:50` — before a good read, the installed list the profile already has (R18)
- `apps/manager/src/agent/store.ts:24` — the `accountHintClosed` setting (R20)
- `apps/manager/src/interface/src/features/account/AccountCard.tsx:9` — the ended-session text above "Entrar com Google" (R19)
- `apps/manager/src/interface/src/features/account/AccountHint.tsx:10` — the line on Installed (R20)
- `apps/manager/src/agent/rpc.ts:329` — account calls coming from the window
- `apps/manager/src/interface/src/features/account/AccountCard.tsx:75` — card in Settings
- `apps/manager/src/interface/src/features/installed/ChosenOnSite.tsx:8` — chosen on the website
- `apps/manager/src/interface/src/state/events.ts:54` — window focus calls `accountFocus`

## Tests

- `apps/manager/tests/agent/sync.test.ts` — snapshot, "visto em" (seen on) unchanged, chosen items, vault for the user only.
- `apps/manager/tests/agent/other-ais.test.ts` — Cursor and Codex entries stay out of the snapshot and of the chosen items (R7, R9).
- `apps/manager/tests/agent/atomic-write.test.ts` — "account/account.json: the refresh token replaces the whole file, with mode 600 even over a file left with 644" (R3).
- `apps/manager/tests/interface/app.test.tsx` — sign in, see the chosen items and confirm before erasing, with the confirmation saying it disconnects every computer and the site (R13; on the demo API).
- `apps/manager/tests/agent/account-and-drive.test.ts` — Drive's double 401 signs out and deletes the vault without revoking (R3, R12); an unreadable vault only leaves the state, does not delete the vault and does not show the ended-session text (R12, R19); a vault in a folder with an accent is deleted even with the silent `rmSync` (R3); erase with `signed-out` signs out and, with a network error, stays signed in (R13); "Sair" deletes the vault without revoking and "Apagar" revokes (R3); a vault that does not leave the disk keeps the user, the local profile and the `disco` error (R13); "Dispensar" of an id outside the chosen list changes nothing (R10); window focus with the 2-minute wait, also after a sync that failed, and `accountFocus` without the key (R5, R15).
- `apps/manager/tests/interface/account-and-drive.test.ts` — the window getting focus back calls `accountFocus` (R5).
- `apps/manager/tests/agent/account-start.test.ts` — the user is known before the first read ends, without the network, and a job's sync (after its 5 seconds), the focus sync and "Sincronizar agora" asked for before `start` are dropped (R18); `aroundFirstRead` knows the user while the read runs, starts the account after a failed read without throwing and reports the failure, and after a good read reports nothing (R18); a failed first read still starts the account, keeps the installed list the profile has, sends no empty list and adds no computer the profile lacks (R18); the ended session shows after Drive's refusal and after a restart with the local profile kept, not after "Sair" or "Apagar", not with a corrupt vault still on disk, and not on a computer never signed in (R19); `accountHintClosed` defaults to off and takes only a boolean (R20).
- `apps/manager/tests/interface/account-visible.test.tsx` — the line on Installed shows only when configured and signed out, in pt and en; its button signs in and it goes away; its close button saves `accountHintClosed` (R20); the ended-session text shows above "Entrar com Google" in place of the `signed-out` banner, and not after "Sair" (R19).
- The real sign-in and Drive are tested in `packages/sync/test/`.
- No test for `local.ts`; R6, R16 and R17 have no test in the manager. The call to `aroundFirstRead` in `start.ts` and the steps that run after it are not tested on their own; `aroundFirstRead` itself is covered above.

## Known failures

None.
