# Local server and network defenses

> Status: ready · Area: manager

## What it does

The agent starts an HTTP server on the computer itself only. It serves the window (static files), the window API and the live events (SSE). No other website and no other computer on the network can call it. Entry, cookie and window key are in [Session, secret code and window key](session-and-window-key.md); `/api/pedido`, in [External requests](external-requests.md).

## Rules

R1. Listens only on `127.0.0.1`, port `47821` by default. With it taken (another user, another program), it tries the next 9 (`PORT_RANGE`) and writes the one that worked in `agente.json`. With no free port in the range, the start fails with `EADDRINUSE` and the agent logs `o agente não subiu` (the agent did not start) with the cause in `agente.log`. Only one agent per user starts: the `agente.json.lock` lock (see `docs/specs/core/cli-open-and-agent.md`, R23) blocks the second one, so the port range does not create orphan agents; on Windows, `EACCES` also moves to the next port. Any start failure goes to `agente.log`. The CLI reads the port from `agente.json` and only treats as the agent the process whose pid is the one in `agente.json`: it never sends the secret code to one that is not.
R2. A `Host` other than `127.0.0.1:<porta>` or `localhost:<porta>` gets 421 `host` (defense against DNS rebinding).
R3. In the API, an outside `Origin` or a `Sec-Fetch-Site` other than `same-origin` and `none` gets 403 `origem`.
R4. In the API, without a valid cookie and without `Authorization: Bearer <código secreto>`, the response is 401 `sem-sessao`. The cookie is named `sa_sessao_<porta>` (two agents in the same browser do not step on each other) and only counts if the request says it comes from the window itself (`Origin` of this address or `Sec-Fetch-Site: same-origin`); the `Bearer` has no such requirement. A cookie with a malformed `%`, which `decodeURIComponent` refuses, counts as a missing cookie: 401 `sem-sessao`, never 500, and the window enters again through `/entrar`.
R5. `/saude` answers without authentication: `{app, versao, pid}`.
R6. `POST /api/chamar/<método>`: the body is the argument list; a body that is not a list becomes `[]`, without an error. A name with a character outside `[A-Za-z]` gets 404 `nao-achei`; a method outside the agent's list, 404 `metodo`. `Accept-Language` becomes `ctx.idiomas`, without the `;q=` weights.
R7. Response to a call: 200 `{ok: true, valor}`; 403 `{erro: "confirmar"}` when the window key is missing; 400 `{erro: "avisos"}` when the advanced-use `install` arrives without the "li os avisos" (read-the-warnings) check; 400 `{erro: "argumento"}` when the argument is invalid (warning log entry); 500 `{erro: "interno"}` for the other errors, with the cause in the log (without paths and without pieces of JSON, `log.md` R7) and never in the response. The language and the window key of each call apply only to it, even with others running at the same time.
R8. `GET /api/eventos` opens the SSE. The first event is `pronto`, with the version. There is a heartbeat every 25 s and `retry: 2000`.
R9. Events sent: `state`, `job`, `jobs`, `progress`, `hw`, `usage`, `request`, `catalog`, `feed`, `update`, `account`.
R10. Every response carries `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy` set to `same-origin`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy` without camera, microphone and location.
R11. Every HTML carries the CSP: `default-src`, `script-src`, `font-src`, `connect-src`, `manifest-src` and `worker-src` set to `'self'`; `style-src 'self' 'unsafe-inline'`; `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`.
R12. The CSP allows `data:` images, images and media from `SITE_ORIGIN` (`https://specialistagent.com.br`, in `apps/manager/src/shared/site.ts`, the same constant the window builds the preview addresses from; a test ties it to `data/config.json`, where the catalog's `site` comes from), photos from `*.googleusercontent.com` and frames only from the official video players.
R13. Static files: only `GET` and `HEAD` (405 `metodo`). A malformed URI or one with `\0` gets 400 `caminho`. The path is normalized from the window root: `..` does not leave the folder. A file that does not exist: with an extension, 404 `nao-achei`; without an extension, `index.html`. With no window folder or no `index.html`, an HTML 404 page.
R14. `/assets/*` goes with an immutable 1-year cache. The rest goes with `no-cache`. `/sw.js` carries `Service-Worker-Allowed: /`.
R15. On stop, the server closes the SSE streams and all connections.
R16. In the API, every request that is not `GET /api/eventos` must be `POST`; another verb gets 405 `metodo`. Before looking at the route, `POST` requires `Content-Type: application/json` (415 `tipo`), a body of up to 1 MB (413 `corpo`) and valid JSON (400 `corpo`). An empty body counts as `null`. An API route that does not exist gets 404 `nao-achei`.
R17. `POST /api/nova-janela` calls `aoPedirJanela` (the agent opens a window through `/entrar`) and answers 200. Requests less than 15 s after the previous one answer 200 without opening another window. `POST /api/desligar` answers 200 and calls `aoDesligar` 50 ms later.
R18. When the last SSE connection closes, the server calls `aoFicarSemJanelas` (the agent uses it for the automatic version switch).
R19. Unhandled error in a request: 500 `{erro: "interno"}` and log `pedido falhou` (request failed); if the headers were already sent, the connection is cut. `keepAliveTimeout` is 5 s.
R20. The window cookie has no port scope (cookies ignore ports): another local server on a different port of `127.0.0.1` that the user visits also receives it. With the `Origin`/`Sec-Fetch-Site` check (R4), a forged request can read the state and create a pending request, never change the computer without the window key (`session-and-window-key.md` R15, R20). A process of the same user can already read the secret code in `agente.json`; taking the session out of the cookie would cost a new entry on every tab and in the installed app.
R21. The site's fallback link (`http://127.0.0.1:<app.porta>/?instalar=…`) only reaches an agent on the default port. With the agent on another port of the range (R1), the `specialist-agent://` link, the terminal (`abrir`) and the shortcut, which read the port from `agente.json`, still reach it.

## Files

- `apps/manager/src/agent/server.ts:24` — port, limits and CSP
- `apps/manager/src/agent/server.ts:115` — cookie read
- `apps/manager/src/agent/server.ts:207` — body read (1 MB limit)
- `apps/manager/src/agent/server.ts:281` — origin check
- `apps/manager/src/agent/server.ts:288` — static files; the 403 at `:299` is a second barrier that the normalization at `:298` leaves unused
- `apps/manager/src/agent/server.ts:323` — API routes
- `apps/manager/src/agent/server.ts:402` — entry of each request (Host, `/saude`, `/entrar`)
- `apps/manager/src/agent/server.ts:429` — start and stop, unhandled error
- `apps/manager/src/agent/events.ts:9` — SSE
- `apps/manager/src/shared/api.ts:112` — event list

## Tests

- `apps/manager/tests/agent/agent.test.ts` — Host and `/saude`, 401 and 403 by origin, 415, method 404, Authorization, CSP, `/assets` cache, a secret outside the folder does not leak (without checking the status), 404 with extension, SSE.
- `apps/manager/tests/agent/media.test.ts` — frames only from the players, preview only from the website (whose origin is the one in `data/config.json`, R12), `Referrer-Policy`.
- `scripts/check-agent.mjs` — checks the same rules on a really installed agent (install workflow).
- 405, 400 `caminho` and `/sw.js` have no test. The 413, the 400 `argumento`, the 500 `interno`, the port range, the merging of `/api/nova-janela`, the cookie without Origin and the malformed cookie (`apps/manager/tests/agent/agent.test.ts:198`) do (`agent/agent.test.ts`); the events reconnection, `tests/interface/events.test.ts`.

## Known failures

None.
