# Google account on the site

> Status: partial · Area: site

## What it does

With the account connected, the site's My setup shows in the manager and what the manager installed shows on the site.
The data stays in a file in the app's hidden folder in the user's own Google Drive. There is no server of ours.
Today the button is hidden: `conta.googleClientIdWeb` is empty in `data/config.json`.
The step by step to turn it on is in `docs/ACCOUNT.md`.

## Rules

R1. Without `googleClientIdWeb`, nothing of the account shows. The generated HTML never has the button.
R2. Sign-in through Google Identity Services, popup token model. Scopes: `openid`, `email`, `profile`, `drive.appdata`.
R3. If the user unchecks the Drive permission, the sign-in is refused with the `negado` error.
R4. The token lasts `expires_in` (default 3600 s) and counts as expired 60 s before. When expired, the top bar shows "Sincronizar" ("Sync") and waits for the click.
R5. It syncs: on sign-in, on opening the page with a valid session, when focus returns to the tab and with the menu button. Also 2 s after the setup changes, but only after the first sync of the session; signing out and deleting reset this.
R6. The site sends the profile stored from the last sync (computers, web submissions, language) with My setup on top. On the site, only the choices change. The merge is item by item: the latest change wins.
R7. After the merge, the local setup becomes the profile list, filtered by the catalog.
R8. The file on Drive is `specialist-agent.json`. On read: up to 3000 choices and 24 devices, and removal marks older than 120 days disappear. Duplicate copies of the file are merged into the most recent one and the others are deleted. A 401 gets one retry.
R9. Stored in the browser: `localStorage['sa-conta']` (user, token and expiry) and `localStorage['sa-perfil']` (last profile).
R10. With the profile stored, the computers keep showing after the token expires.
R11. "Seus computadores" ("Your computers"): name, system, last seen, manager version and installed items.
R12. An item installed on one computer gets the mark "Instalado no (nome do PC)" ("Installed on (PC name)"); on 2 or more, "Instalado em {n} computadores" ("Installed on {n} computers"), with the names in the tooltip. It counts as `instalado` in the filter.
R13. "Sair" ("Sign out") revokes the token with Google and deletes `sa-conta` and `sa-perfil`. The local setup stays.
R14. "Apagar meus dados do Drive" ("Delete my data from Drive") asks for confirmation on the page itself, deletes the file and the stored profile.
R15. An account error becomes a 6 s toast. The `sem-login` error marks the session as expired.
R16. The sign-in frame (`accounts.google.com`) is allowed in the content policy.
R17. If the merge changes the local setup and a change came from another device, the `conta.recebido` toast shows.
R18. Signing in or out in one tab changes the session in the other tabs (`storage` event of `sa-conta`).
R19. When the page opens, the Google script starts loading right away. With no response in 15 s, it becomes the `rede` error.
R20. A new sign-in uses `prompt: ''` and the last e-mail as `login_hint`: if the user already authorized, the popup opens and closes on its own.
R21. The menu shows name, e-mail and the time of the last sync, or "nunca" before the first one.
R22. The privacy policy gets the account section if `googleClientIdWeb` or `googleClientIdDesktop` is filled in.

## Files

- `apps/web/src/features/account/AccountProvider.tsx:71` — sync, tab focus and the 2 s wait
- `apps/web/src/features/account/sync.ts:27` — profile sent and setup that comes back from the profile
- `apps/web/src/features/account/AccountMenu.tsx:24` — menu: sync, sign out and delete
- `apps/web/src/features/installed/ItemMarks.tsx:50` — computers mark
- `packages/sync/src/web.ts:128` — session in the browser
- `packages/sync/src/drive.ts:103` — reading, duplicate copies and writing on Drive
- `packages/sync/src/profile.ts:216` — `merge`, the merge; `withSetup` on line 253

## Tests

- `apps/web/test/account.test.tsx` — hidden without a client ID; sign in, merge, mark with 1 PC, delete and sign out; sync in 2 s
- `packages/sync/test/` — profile, Drive and sign-in
- No test: token expiring with the tab in focus, mark with 2 or more PCs, tab switch.

## Known failures

- R4 does not hold with the tab in focus: the token expires and `sincronizar` exits silently without marking the session as expired (`apps/web/src/features/account/AccountProvider.tsx:72`). The 2 s wait and the menu button (`apps/web/src/features/account/AccountMenu.tsx:24`) do nothing and do not warn. The top bar only shows "Sincronizar" ("Sync") when the tab loses and regains focus (`AccountProvider.tsx:120`).
- After deleting, the session stays active. On the next focus or click on Sincronizar, the file comes back to Drive with the local setup (`apps/web/src/features/account/AccountProvider.tsx:119`, `packages/sync/src/drive.ts:141`).
- An id that this site's catalog does not know is removed from the local setup and, on the next sync, goes out disabled to every device. `apps/web/src/features/account/sync.ts:30`, `packages/sync/src/profile.ts:253`
- The language is never synced: `withLanguage` is not called anywhere. `packages/sync/src/profile.ts:293`
- The limits of 3000 and 24 only cut what is read; the merge and the write can go past them. `packages/sync/src/profile.ts:154`, `packages/sync/src/profile.ts:164`
- On the site, the refusal for the missing Drive permission does not revoke the token already granted. `packages/sync/src/web.ts:151`
- suspected: an item disabled (`ativo: false`) on a computer counts as installed in the mark and in the filter. `packages/sync/src/profile.ts:303`
- The access token is stored in plain text in `localStorage['sa-conta']`. `packages/sync/src/web.ts:128`
