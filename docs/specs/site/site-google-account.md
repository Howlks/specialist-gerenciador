# Google account on the site

> Status: ready · Area: site

## What it does

With the account connected, the site's My setup shows in the manager and what the manager installed shows on the site.
The data stays in a file in the app's hidden folder in the user's own Google Drive. There is no server of ours.
`conta.googleClientIdWeb` is filled in `data/config.json` since 2026-12-03, so the button shows from the next site publication; while maintenance is on, the pages that would show it are replaced by the notice.
The step by step to turn it on is in `docs/ACCOUNT.md`.
The language is not synced: the site takes it from the address (`core/synced-profile-and-drive.md` R1).

## Rules

R1. Without `googleClientIdWeb`, nothing of the account shows. The generated HTML never has the button.
R2. Sign-in through Google Identity Services, popup token model. Scopes: `openid`, `email`, `profile`, `drive.appdata`. Sending and opening a pack through Drive asks for `drive.file` apart, only in its click, with a token kept only in memory (`site/drive-share.md` R2, R3): it never changes these scopes nor goes into `sa-account`.
R3. If the user unchecks the Drive permission, the sign-in is refused with the `denied` error and the token just granted is revoked.
R4. The token lasts `expires_in` (default 3600 s) and counts as expired 60 s before. When expired, the top bar shows "Sincronizar" ("Sync") and waits for the click, also with the tab in focus: a timer marks the session as expired on time, and a sync that finds it expired does the same.
R5. It syncs: on sign-in, on opening the page with a valid session, when focus returns to the tab and with the menu button. Also 2 s after the setup changes, but only after the first sync of the session; signing out and deleting reset this.
R6. The site sends the profile stored from the last sync (computers, web submissions and the old `idioma` field, which nothing writes) with My setup on top. On the site, only the choices change. The merge is item by item: the latest change wins.
R7. After the merge, the local setup becomes the profile list, filtered by the catalog. A choice whose id this catalog does not know (added by a device with a newer catalog) stays as it is in the profile that goes to Drive: it never reaches the local setup, so it is not turned off.
R8. The file on Drive is `specialist-agent.json`. On read: up to 3000 choices and 24 devices, and removal marks older than 120 days disappear. The merge and every change keep the same limits, so the site never writes past them (`core/synced-profile-and-drive.md` R2). Duplicate copies of the file are merged into the most recent one and the others are deleted. A 401 marks the session as expired, because the token model cannot renew without a click: no retry with the same token, the `signed-out` toast and "Sincronizar" show (`core/synced-profile-and-drive.md` R14).
R9. Stored in the browser: `localStorage['sa-account']` (user, token and expiry) and `localStorage['sa-profile']` (last profile). An older site kept them in `sa-conta` and `sa-perfil`: the first read moves them to the English keys and deletes the old ones (`packages/core/src/storage-keys.ts`, `planned/english-names.md` R11). The token is stored in plain text: it lasts about one hour and only reaches the app's Drive folder. Any script running on the site's origin can read it, so the content policy (R16) is the defense.
R10. With the profile stored, the computers keep showing after the token expires.
R11. "Seus computadores" ("Your computers"): name, system, last seen, manager version and installed items.
R12. An item installed on one computer gets the mark "Instalado no (nome do PC)" ("Installed on (PC name)"); on 2 or more, "Instalado em {n} computadores" ("Installed on {n} computers"), with the names in the tooltip. It counts as `instalado` in the filter.
R13. "Sair" ("Sign out") revokes the token with Google and deletes `sa-account` and `sa-profile`; it also revokes and forgets the Drive share's `drive.file` token (`site/drive-share.md` R3). The local setup stays.
R14. "Apagar meus dados do Drive" ("Delete my data from Drive") asks for confirmation on the page itself, deletes every file of the app folder (the setup file and the library backups the manager made, `core/synced-profile-and-drive.md` R16) and the stored profile, and signs out as in R13, so no later sync writes the file again. If deleting fails, the session stays.
R15. An account error becomes a 6 s toast. The `signed-out` error marks the session as expired.
R16. The sign-in frame (`accounts.google.com`) is allowed in the content policy; the Google Picker frame (`docs.google.com`) too, for `site/drive-share.md` R8.
R17. If the merge changes the local setup and a change came from another device, the `account.received` toast shows.
R18. Signing in or out in one tab changes the session in the other tabs (`storage` event of `sa-account`). Signed out in another tab, this tab shows "Entrar com Google" again and forgets the Drive share's `drive.file` token (`site/drive-share.md` R3).
R19. When the page opens, the Google script starts loading right away. With no response in 15 s, it becomes the `network` error.
R20. A new sign-in uses `prompt: ''` and the last e-mail as `login_hint`: if the user already authorized, the popup opens and closes on its own.
R21. The menu shows name, e-mail and the time of the last sync, or "nunca" before the first one.
R22. The privacy policy gets the account section if `googleClientIdWeb` or `googleClientIdDesktop` is filled in.
R23. An item disabled on a computer (`ativo: false`) is still on its disk, so it counts as installed in the mark and in the `instalado` filter; the computers window shows it as off.

## Files

- `apps/web/src/features/account/AccountProvider.tsx:72` — sync, tab focus and the 2 s wait; `:121-131` the expiry timer
- `packages/sync/src/web.ts:215` — `token`, which expires the session after a 401
- `apps/web/src/features/account/sync.ts:24` — profile sent (unknown choices kept) and setup that comes back from the profile
- `apps/web/src/features/account/AccountMenu.tsx:24` — menu: sync, sign out and delete
- `apps/web/src/features/installed/ItemMarks.tsx:50` — computers mark
- `packages/sync/src/web.ts:133` — session in the browser
- `packages/sync/src/drive.ts:107` — reading, duplicate copies and writing on Drive
- `packages/sync/src/profile.ts:240` — `merge`, the merge; `withSetup` on line 278

## Tests

- `apps/web/test/account.test.tsx` — hidden without a client ID; sign in, merge, mark with 1 PC and sign out; sync in 2 s
- `apps/web/test/account.test.tsx:87` — deleting the Drive data revokes and signs out; returning to the tab writes nothing
- `apps/web/test/account.test.tsx:108` — a choice this catalog does not know stays on in Drive across syncs and out of the local setup (R7)
- `apps/web/test/account.test.tsx:126` — the access expiring with the tab in focus shows "Sincronizar" with no focus event, while Drive does not answer
- `apps/web/test/drive-share.test.tsx` — signing out, here or in another tab, revokes and forgets the Drive share's `drive.file` token, and a sign-out in another tab shows "Entrar com Google" here (R13, R18)
- `packages/sync/test/` — profile (count limits on the merge), Drive and sign-in
- `packages/sync/test/login.test.ts:178` — a token refused after a 401 expires the session in every tab and keeps the last user
- `apps/web/test/storage-keys.test.ts` — the session and the profile an older site kept under `sa-conta` and `sa-perfil` still load and move to the English keys (R9)
- No test: mark with 2 or more PCs, tab switch.

## Known failures

None.
