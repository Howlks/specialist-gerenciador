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
R3. If the user unchecks the Drive permission, the sign-in is refused with the `denied` error and the token just granted is dropped, never revoked. Google's revocation removes every scope the project was granted, for all its clients, and the site and the manager share one Google Cloud project: a revocation here would end the manager's session on every computer (`core/google-login.md` R2).
R4. The token lasts `expires_in` (default 3600 s) and counts as expired 60 s before. When expired, the top bar shows "Sincronizar" ("Sync") and waits for the click, also with the tab in focus: a timer marks the session as expired on time, and a sync that finds it expired does the same. The stored profile keeps showing (R10), and one click renews: `prompt: ''` with the last e-mail as `login_hint` (R20). The site never opens the Google window without a click: the browser token model has no refresh token and needs a user gesture for each new token.
R5. It keeps in step by itself while the access is valid: on sign-in, on opening the page with a valid session, when the tab becomes visible (`visibilitychange`) or the window gets focus, 2 s after the setup changes (only after the first sync of the session; signing out and deleting reset this), every 2 minutes while the tab is visible, and with the menu button. It never syncs while the tab is hidden or the access has expired. A sync asked for while another one runs is not dropped: it runs once, right after the current one. Coming back to the tab usually fires both `visibilitychange` and focus: an event less than 1 s after the one that started a sync is dropped, so one return makes one sync.
R5a. Each sync lists the file first. When the listing has the same single file, with the same id and `modifiedTime` as after the last sync of this page, and the setup did not change here since then, the sync stops there, after one request. Otherwise it downloads, merges and writes as in R6 to R8; the write also returns the file's new `modifiedTime`, so the next poll can stop at the listing.
R5b. A setup change made here while a sync runs is kept: the merged result is applied with the items turned on or off during the sync on top of it, and another sync runs right after to send the change to Drive.
R6. The site sends the profile stored from the last sync (computers, web submissions and the old `idioma` field, which nothing writes) with My setup on top. On the site, only the choices change. The merge is item by item: the latest change wins.
R7. After the merge, the local setup becomes the profile list, filtered by the catalog. A choice whose id this catalog does not know (added by a device with a newer catalog) stays as it is in the profile that goes to Drive: it never reaches the local setup, so it is not turned off.
R8. The file on Drive is `specialist-agent.json`. On read: up to 3000 choices and 24 devices, and removal marks older than 120 days disappear. The merge and every change keep the same limits, so the site never writes past them (`core/synced-profile-and-drive.md` R2). Duplicate copies of the file are merged into the most recent one and the others are deleted. A 401 marks the session as expired, because the token model cannot renew without a click: no retry with the same token, the `signed-out` toast and "Sincronizar" show (`core/synced-profile-and-drive.md` R14).
R9. Stored in the browser: `localStorage['sa-account']` (user, token and expiry) and `localStorage['sa-profile']` (last profile). An older site kept them in `sa-conta` and `sa-perfil`: the first read moves them to the English keys and deletes the old ones (`packages/core/src/storage-keys.ts`, `planned/english-names.md` R11). The token is stored in plain text: it lasts about one hour and only reaches the app's Drive folder. Any script running on the site's origin can read it, so the content policy (R16) is the defense.
R10. With the profile stored, the computers keep showing after the token expires.
R11. "Seus computadores" ("Your computers"): name, system, last seen, manager version and installed items.
R12. An item installed on one computer gets the mark "Instalado no (nome do PC)" ("Installed on (PC name)"); on 2 or more, "Instalado em {n} computadores" ("Installed on {n} computers"), with the names in the tooltip. It counts as `instalado` in the filter.
R13. "Sair" ("Sign out") deletes `sa-account` and `sa-profile` and sends nothing to Google (`forget`, `core/google-login.md` R15): a revocation would also sign the manager out on every computer (R3). It also forgets the Drive share's `drive.file` token without revoking it (`site/drive-share.md` R3). The local setup stays. The toast after it says the setup stays in this browser, the computers stay connected, and the access can be removed for good in the Google account's third-party connections (`myaccount.google.com/connections`).
R14. "Apagar meus dados do Drive" ("Delete my data from Drive") asks for confirmation on the page itself, deletes every file of the app folder (the setup file and the library backups the manager made, `core/synced-profile-and-drive.md` R16) and the stored profile, and signs out, so no later sync writes the file again. It is the only action of the site that revokes the access with Google (`signOut`), so the confirmation says it also disconnects the app from the Google account on every computer. While deleting, no sync starts, and a sync already running is waited for before the first delete, so none writes the file again. If deleting fails, the session stays.
R15. An account error becomes a 6 s toast when the person asked for it (signing in, the menu button) or when its code differs from the last error; a sync the site started by itself (opening, the tab coming back, the 2 s wait, the poll) that fails again the same way shows no new toast. In every case the account value keeps the last result: `lastSync`, or `lastError` (`{ code, at }`) until the next good sync, which the menu shows under the last sync time. Signing out and deleting clear it. The `signed-out` error marks the session as expired. A Google window the browser blocked (GIS `popup_failed_to_open`) gets the code `blocked` and the Drive share's text (`drive.error.blocked`, `site/drive-share.md` R7), not the Drive-box one: the user refused nothing.
R16. The sign-in frame (`accounts.google.com`) is allowed in the content policy; the Google Picker frame (`docs.google.com`) too, for `site/drive-share.md` R8.
R17. If the merge changes the local setup and a change came from another device, the `account.received` toast shows.
R18. Signing in or out in one tab changes the session in the other tabs (`storage` event of `sa-account`). Signed out in another tab, this tab shows "Entrar com Google" again and forgets the Drive share's `drive.file` token, without revoking it (`site/drive-share.md` R3).
R19. When the page opens, the Google script starts loading right away. With no response in 15 s, it becomes the `network` error.
R20. A new sign-in uses `prompt: ''` and the last e-mail as `login_hint`: if the user already authorized, the popup opens and closes on its own.
R21. The menu shows name, e-mail and the time of the last sync, or "nunca" before the first one.
R22. The privacy policy gets the account section if `googleClientIdWeb` or `googleClientIdDesktop` is filled in.
R23. An item disabled on a computer (`ativo: false`) is still on its disk, so it counts as installed in the mark and in the `instalado` filter; the computers window shows it as off.

## Files

- `apps/web/src/features/account/AccountProvider.tsx:136` — sync: the queued sync, the stamp of the last sync, a choice made during it (`onTop`) and `lastError` with its toast (R5, R5a, R5b, R15)
- `apps/web/src/features/account/AccountProvider.tsx:225` — the 2 s wait, the expiry timer, the tab coming back (`visibilitychange` and focus, merged within 1 s) and the 2-minute poll (R4, R5)
- `apps/web/src/features/account/AccountProvider.tsx:300` — "Sair" with `forget` and "Apagar" with `signOut`, waiting for a running sync and blocking new ones (R13, R14)
- `apps/web/src/features/account/AccountProvider.tsx:59` — `accountErrorKey`: the blocked window reuses `drive.error.blocked` (R15)
- `packages/sync/src/web.ts:221` — `token`, which expires the session after a 401; `forget` on line 238
- `packages/sync/src/drive.ts:185` — `syncProfile` with the stamp of the last sync (R5a)
- `apps/web/src/features/account/sync.ts:24` — profile sent (unknown choices kept) and setup that comes back from the profile; `onTop` on line 38 (R5b)
- `apps/web/src/features/account/AccountMenu.tsx:22` — menu: last error, sync, sign out and delete
- `apps/web/src/features/installed/ItemMarks.tsx:50` — computers mark
- `packages/sync/src/web.ts:133` — session in the browser
- `packages/sync/src/drive.ts:107` — reading, duplicate copies and writing on Drive
- `packages/sync/src/profile.ts:240` — `merge`, the merge; `withSetup` on line 278

## Tests

- `apps/web/test/account.test.tsx` — hidden without a client ID; sign in, merge, mark with 1 PC and "Sair" with no `/revoke` and the connections text (R13); sync in 2 s
- `apps/web/test/account.test.tsx:138` — deleting the Drive data revokes and signs out, and its confirmation says it disconnects every computer (R14); returning to the tab writes nothing
- `apps/web/test/account.test.tsx:161` — a choice this catalog does not know stays on in Drive across syncs and out of the local setup (R7)
- `apps/web/test/account.test.tsx:179` — the access expiring with the tab in focus shows "Sincronizar" with no focus event, while Drive does not answer
- `apps/web/test/account.test.tsx:212` — a poll every 2 minutes only while the tab is visible, with fake timers; an unchanged listing skips the download; a change from another computer comes in on the next poll (R5, R5a)
- `apps/web/test/account.test.tsx:234` — the tab becoming visible syncs (R5)
- `apps/web/test/account.test.tsx:257` — a sync asked for during another one runs once, right after it (R5)
- `apps/web/test/account.test.tsx:278` — the last error shows in the menu and goes away after the next good sync (R15)
- `apps/web/test/account.test.tsx:342` — a blocked Google window shows the blocked text, not the Drive-box one (R15)
- `apps/web/test/account.test.tsx:245` — focus and `visibilitychange` of one return make one sync (R5)
- `apps/web/test/account.test.tsx:292` — a background sync failing again the same way shows no new toast; the menu button does (R15)
- `apps/web/test/account.test.tsx:312` — a choice made while a sync runs stays here and reaches Drive (R5b)
- `apps/web/test/account.test.tsx:325` — a sync running when `Apagar` starts is waited for, so none writes the file again (R14)
- `apps/web/test/drive-share.test.tsx` — signing out, here or in another tab, forgets the Drive share's `drive.file` token with no `/revoke`, and a sign-out in another tab shows "Entrar com Google" here (R13, R18)
- `packages/sync/test/` — profile (count limits on the merge), Drive (the stamp that stops a sync at the listing, R5a) and sign-in
- `packages/sync/test/login.test.ts` — a refused Drive box sends no `/revoke` (R3); `forget` sends nothing; `signOut` still revokes
- `packages/sync/test/login.test.ts:212` — a token refused after a 401 expires the session in every tab and keeps the last user
- `apps/web/test/storage-keys.test.ts` — the session and the profile an older site kept under `sa-conta` and `sa-perfil` still load and move to the English keys (R9)
- No test: mark with 2 or more PCs; the real Google window and Drive (the tests use fakes).

## Known failures

- After the one-hour access ends, the site stops keeping in step until the click on "Sincronizar": the browser token model gives no new token without a click (R4).
- Each open tab polls on its own while visible, so two visible windows of the site make two listings every 2 minutes.
- A sync already on its way to Drive when "Sair" is clicked still finishes its write there; its result stays out of this browser.
