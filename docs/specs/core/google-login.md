# Google sign-in

> Status: ready · Area: core

## What it does

Signs in with the Google account to read and write the profile on Drive. There are two flows: on the site (Google Identity Services, token in a popup) and in the manager (installed app, PKCE with the return on `127.0.0.1`). Without configuration, the account stays hidden in both.

## Rules

R1. Requested scopes: `openid`, `email`, `profile` and `drive.appdata`.
R2. Without the Drive scope granted, the sign-in is rejected with the error `negado`. The token already granted is revoked: the refresh token in the manager, the access token on the site.
R3. Errors have a code: `sem-login`, `cancelado`, `tempo`, `negado`, `rede`, `google`, `config`.

**Manager (Node)**
R4. Opens the default browser. Google returns to `http://127.0.0.1:<free port>`.
R5. Uses PKCE with `S256`.
R6. Keeps the refresh token and the user in a "vault" that the caller provides. The access token stays only in memory. `usuario()` reads the account from the vault, without going to the internet.
R7. `token()` returns the token from memory only if `expiraEm - 60_000 > agora()`. With no token in memory, with 60 s or less to expire, or with `token(true)`, it renews through the refresh token.
R8. A renewal with the error `sem-login` clears the vault.
R9. `sair` revokes the refresh token and clears the vault. `esquecer` clears the vault and the token in memory without revoking: revocation cuts the app's access to the account on every computer. The manager's "Sair" (Sign out) uses `esquecer`; only "Apagar meus dados do Drive" (Delete my data from Drive) uses `sair` (`manager/google-account.md` R3). `cancelar` ends a sign-in in progress, and `entrar()` also cancels the previous one before starting.
R10. The client ID comes from `conta.googleClientIdDesktop` in the config; the installed-app secret comes only from the build variable `SA_GOOGLE_DESKTOP_SECRET`.

**Site (browser)**
R11. Loads Google Identity Services and asks for the token in a popup, with the hint of the last e-mail.
R12. Keeps `usuario`, `accessToken` and `expiraEm` in `localStorage`, in plain text: the token lasts about one hour and only reaches the app's folder on Drive (R1), and there is no server to keep it. Without storage, the session only lasts in the tab.
R13. There is no refresh token on the site: an expired session requires signing in again.
R14. `aoMudar` notifies when the session changes, including from another tab. A session that reached the storage is read from it by `sessao()` and `token()`, so signing out in another tab ends it in this tab too; a session kept only in memory (R12) stays in its tab.
R15. `sair` revokes the access token and clears the session.
R16. Popup closed: error `cancelado`. Popup blocked: error `negado`. Any other popup error: `google`. A token response with `access_denied` becomes `negado`; any other error, or a response without a token, becomes `google`.

**Manager: return, timeouts and errors**
R17. The return only counts with the request's `state`: a request to `127.0.0.1` without the right `state` is ignored and the sign-in keeps waiting. The return page, in pt or en, shows success or error. A path other than `/` gets 404.
R18. The request to Google carries `access_type=offline` and `prompt=consent`. The sign-in waits up to 5 minutes (changeable through `tempoLimiteMs`); past that, error `tempo`.
R19. On the return, `access_denied` becomes `negado` and any other error becomes `google`. An exchange without `access_token` or without `refresh_token` becomes `google`. `invalid_grant` in the exchange becomes `sem-login`.
R20. `createDesktopLogin` throws `config` without a client ID or without a secret. The agent hides the account if either one is missing.

**Site: session and script**
R21. The session only counts if `expiraEm - 60_000 > agora()`. Otherwise, `sessao()` returns null and `token()` fails with `sem-login`, but `ultimoUsuario()` still returns the last saved account.
R22. Calling `entrar()` with a pending request rejects the previous request with `cancelado`.
R23. The Google script has 15 s to load. A failure or a timeout becomes `rede`, and `preparar()` can try again.

**Common**
R24. A network failure on a request becomes `rede`. The account lookup with a 401 response becomes `sem-login`, and the photo only goes in if it starts with `https://`. The revocation ignores any failure: the local session is cleared anyway.
R25. The installed-app secret goes inside the published package (`__SA_GOOGLE_SECRET__`): Google treats it as public for installed apps, and PKCE with `S256` (R5) protects the code exchange (`docs/ACCOUNT.md`).

## Files

- `packages/sync/src/google.ts:5` — scopes, addresses, errors, account lookup and revocation
- `packages/sync/src/node.ts:77` — `createDesktopLogin`
- `packages/sync/src/web.ts:113` — `createWebLogin`; the script load is in `loadGIS` (line 74)
- `apps/manager/src/agent/account/account.ts:31` — account hidden without a client ID or secret
- `packages/cli/scripts/package.mjs:51` — client ID and secret at build time
- `docs/ACCOUNT.md` — how to configure

## Tests

- `packages/sync/test/login.test.ts` — sign-in in the desktop app (PKCE, `state` ignored, `access_type`, vault, `token(true)`, sign out, forget without revoking, no Drive, `invalid_grant`, cancel) and sign-in on the site (sign in, expired session, last user, sign out, no Drive with the token revoked, sign-out in another tab, storage that refuses the write, no client ID). No test: the 60 s margin (R7 and R21), the timeout, the return page and the script load.

## Known failures

- Waits on the owner, outside the repository: `conta.googleClientIdWeb` and `conta.googleClientIdDesktop` are empty in `data/config.json`, and the secret `SA_GOOGLE_DESKTOP_SECRET` does not exist, until the Google OAuth clients are created (`docs/ACCOUNT.md`): the account shows nowhere today.