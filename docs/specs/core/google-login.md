# Google sign-in

> Status: ready · Area: core

## What it does

Signs in with the Google account to read and write the profile on Drive. There are two flows: on the site (Google Identity Services, token in a popup) and in the manager (installed app, PKCE with the return on `127.0.0.1`). Without configuration, the account stays hidden in both.

## Rules

R1. Requested scopes: `openid`, `email`, `profile` and `drive.appdata`. The manager's library backups live in the same app folder and need no other scope (`manager/drive-backup-and-export.md`). On the site, the `drive.file` scope of `site/drive-share.md` is never part of the sign-in: it has its own token client (`include_granted_scopes: false`), asked only in a click, and its token never reaches this session or `onChange`.
R2. Without the Drive scope granted, the sign-in is rejected with the error `denied`. The token already granted is dropped and never revoked, in the manager (refresh token) and on the site (access token): Google's revocation removes every scope the project was granted, for all its clients, and the site and the manager share one project, so a revocation would end the session of every computer.
R3. Errors have a code (`AccountError.code`): `signed-out`, `canceled`, `timeout`, `denied`, `network`, `google`, `config`. Before `planned/english-names.md` P3 they were `sem-login`, `cancelado`, `tempo`, `negado` and `rede`; no code is stored, so nothing reads the old ones.

**Manager (Node)**
R4. Opens the default browser. Google returns to `http://127.0.0.1:<free port>`.
R5. Uses PKCE with `S256`.
R6. Keeps the refresh token and the user in a "vault" that the caller provides. The access token stays only in memory. `user()` reads the account from the vault, without going to the internet.
R7. `token()` returns the token from memory only if `expiraEm - 60_000 > agora()`. With no token in memory, with 60 s or less to expire, or with `token(true)`, it renews through the refresh token.
R8. A renewal with the error `signed-out` clears the vault.
R9. `signOut` revokes the refresh token and clears the vault. `forget` clears the vault and the token in memory without revoking: revocation cuts the app's access to the account on every computer. The manager's "Sair" (Sign out) uses `forget`; only "Apagar meus dados do Drive" (Delete my data from Drive) uses `signOut` (`manager/google-account.md` R3). `cancel` ends a sign-in in progress, and `signIn()` also cancels the previous one before starting.
R10. The client ID comes from `account.googleClientIdDesktop` in the config; the installed-app secret comes only from the build variable `SA_GOOGLE_DESKTOP_SECRET`.

**Site (browser)**
R11. Loads Google Identity Services and asks for the token in a popup, with the hint of the last e-mail.
R12. Keeps `user`, `accessToken` and `expiresAt` in `localStorage`, in plain text: the token lasts about one hour and only reaches the app's folder on Drive (R1), and there is no server to keep it. Without storage, the session only lasts in the tab.
R13. There is no refresh token on the site: an expired session requires signing in again.
R14. `onChange` notifies when the session changes, including from another tab. A session that reached the storage is read from it by `session()` and `token()`, so signing out in another tab ends it in this tab too; a session kept only in memory (R12) stays in its tab.
R15. `signOut` revokes the access token and clears the session. `forget` clears the session and sends nothing to Google. The site's "Sair" (Sign out) uses `forget`; only "Apagar meus dados do Drive" (Delete my data from Drive) uses `signOut` (`site/site-google-account.md` R13, R14), as in the manager (R9).
R16. Popup closed: error `canceled`. Popup blocked (`popup_failed_to_open`): a `BlockedError` (code `canceled`, `blocked: true`), the same error the Drive share uses (`site/drive-share.md` R7): the user refused nothing. Any other popup error: `google`. A token response with `access_denied` becomes `denied`; any other error, or a response without a token, becomes `google`.

**Manager: return, timeouts and errors**
R17. The return only counts with the request's `state`: a request to `127.0.0.1` without the right `state` is ignored and the sign-in keeps waiting. The return page, in pt or en, shows success or error. A path other than `/` gets 404.
R18. The request to Google carries `access_type=offline` and `prompt=consent`. The sign-in waits up to 5 minutes (changeable through `timeoutMs`); past that, error `timeout`.
R19. On the return, `access_denied` becomes `denied` and any other error becomes `google`. An exchange without `access_token` or without `refresh_token` becomes `google`. `invalid_grant` in the exchange becomes `signed-out`.
R20. `createDesktopLogin` throws `config` without a client ID or without a secret. The agent hides the account if either one is missing.

**Site: session and script**
R21. The session only counts if `expiresAt - 60_000 > now()`. Otherwise, `session()` returns null and `token()` fails with `signed-out`, but `lastUser()` still returns the last saved account.
R22. Calling `signIn()` with a pending request rejects the previous request with `canceled`.
R23. The Google script has 15 s to load. A failure or a timeout becomes `network`, and `prepare()` can try again.

**Common**
R24. A network failure on a request becomes `network`. The account lookup with a 401 response becomes `signed-out`, and the photo only goes in if it starts with `https://`. The revocation ignores any failure: the local session is cleared anyway.
R25. The installed-app secret goes inside the published package (`__SA_GOOGLE_SECRET__`): Google treats it as public for installed apps, and PKCE with `S256` (R5) protects the code exchange (`docs/ACCOUNT.md`).

## Files

- `packages/sync/src/google.ts:5` — scopes, addresses, errors, account lookup and revocation
- `packages/sync/src/node.ts:77` — `createDesktopLogin`
- `packages/sync/src/web.ts:119` — `createWebLogin`; the script load is in `loadGIS` (line 74)
- `apps/manager/src/agent/account/account.ts:31` — account hidden without a client ID or secret
- `packages/cli/scripts/package.mjs:51` — client ID and secret at build time
- `docs/ACCOUNT.md` — how to configure

## Tests

- `packages/sync/test/login.test.ts` — sign-in in the desktop app (PKCE, `state` ignored, `access_type`, vault, `token(true)`, sign out, forget without revoking, no Drive with nothing revoked, `invalid_grant`, cancel) and sign-in on the site (sign in, expired session, last user, sign out that revokes, forget that sends nothing, no Drive with nothing revoked, blocked popup, sign-out in another tab, storage that refuses the write, no client ID). No test: the 60 s margin (R7 and R21), the timeout, the return page and the script load.

## Known failures

None.