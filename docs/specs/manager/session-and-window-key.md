# Session, secret code and window key

> Status: ready · Area: manager

## What it does

Three credentials, with different powers. The secret code belongs to the terminal and the MCP connector. The cookie gives the window reading and requests. The window key is what authorizes changing the computer.

## Rules

R1. Secret code: 256 random bits, in `~/.specialist-agent/agente.json`, mode 600. It is created when the agent starts and the file does not have a valid one: file missing or unreadable, without `token` or with a `token` of fewer than 32 characters. A new code also changes the cookie.
R2. The file keeps the code's generation (today 2). A code from another generation is replaced when the agent starts; the rest of the file stays.
R3. The terminal and the MCP connector send `Authorization: Bearer <secret code>`. The comparison is constant-time.
R4. The secret code never goes in a URL. To open the window, the agent creates a single-use entry code, valid for 2 minutes.
R5. `GET /enter?c=<entry code>&to=<path>`: an invalid, used or expired code gets a 403 page.
R6. An accepted code sets the cookie `sa_session_<port>` (the port in the name: two agents in the same browser do not step on each other): HMAC-SHA256 of the secret code, `HttpOnly`, `SameSite=Strict`, `Path=/`, 1 year. The cookie is not the secret code and does not work in `Authorization`. The same answer expires the 3.2.0 cookie (`sa_sessao_<port>`, R21).
R7. After entry, the server redirects to `<to>#sa-window=<claim>`. `to` only counts if it starts with `/`, without `//`, without `\` and without a control character (TAB, `\r`, `\n` and the others) or space, which the browser strips from the URL and could form `//`; otherwise it becomes `/`. A `#` that comes in `to` is dropped, because the agent puts its own `#sa-window=` there; so a `#discover` filter survives only in a window that already has the session (`discover-screen.md` R9).
R8. The claim is single-use and lasts 2 minutes. The window exchanges it through `POST /api/window {code}` and receives the window key, `{key}` (256 bits). An invalid claim gets 403 `window`.
R9. The agent keeps only the sha256 of the keys, the 20 newest, in `~/.specialist-agent/janelas.json` (mode 600). Each new key pushes out the oldest one beyond the 20th, which stops working. They stay valid after restarting the agent while the secret code is the same: the file (`{ windows, fingerprint }`) also keeps a fingerprint of the code (`fingerprint`, an HMAC-SHA256 of it), and when the code changes (R1, R2) the keys of the old code stop working and leave the file. A file without `fingerprint` keeps its keys and gets one. A file an older version saved (`janelas`, `de`) has no valid key: every window enters again. If writing the file fails, the error is ignored and the new key only works until the agent restarts.
R10. The window keeps the key in memory and in `localStorage['sa-window-key']`; a key a 3.2.0 window kept in `sa-janela` moves there on the first read (`planned/english-names.md` R11). It goes in `X-SA-Window` only on `POST /api/call/<method>` calls; `/api/new-window` and `/api/events` go without it. The window reads the claim from the `#` only if it has 16 to 100 `[A-Za-z0-9_-]` characters; otherwise the `#` stays in the URL. Once read, the claim leaves the URL before `POST /api/window`, even if the exchange fails. The exchange runs before `api.boot()` and before the URL requests (`?install=` and others) clear the URL.
R11. `POST /api/entry` (creates an entry code, `{code}`) and `POST /api/shutdown` only accept the secret code; with a cookie, 403 `terminal`.
R12. `POST /api/new-window` and `POST /api/request` accept the cookie. `/api/new-window` opens one window at a time: requests less than 15 s after the last one are merged into it (the response is the same). `GET /api/session` returns 200 with a valid session (401 without one).
R13. Without a session (401), the window shows the "Entre pelo atalho" (enter through the shortcut) screen and the `specialist-agent open` command. If the event stream closes for good (the browser gives up with 401, for example because the secret code changed with the window open), the window waits a little and checks `/api/session`: with 401 it reloads (and lands on the screen above); with 200 or no answer from the agent, it reopens the stream.
R14. Every `/api/` route, `/api/window` included, asks for the cookie or the secret code (otherwise 401 `no-session`). The cookie only counts if the request says it comes from the window itself: `Origin` of this address or `Sec-Fetch-Site: same-origin` (the browser sends it on its own); a cookie replayed without that, by another local server on another port, gets 401. The secret code in `Authorization` does not need this. The API refuses an `Origin` outside `http://127.0.0.1:<port>` and `http://localhost:<port>` or a `Sec-Fetch-Site` other than `same-origin`/`none` (403 `origin`).
R15. The window key is only checked on `/api/call`. Whoever does not send it, not even the terminal with the secret code, changes nothing: the change call gets 403 `confirm`. These changes ask for the key, including metadata and list changes (left out, for now, are `dismissRequest`, `updateDownload`, `accountSync` and `accountFocus`): skip version, mark, cancel job, clear the queue, settings (with or without `base`), pick folder, sign in, sign out and dismiss in the account, disconnect the other windows (R18) and empty the app's trash (`files-on-disk.md` R15). The 403 carries `stored`: `true` only if the request really became a pending request (install, update, enable, disable, remove and roll back of an item that exists); in the others, `false`. The window only says "o pedido ficou guardado" (The request was saved) when `stored` is `true`, and after a 403 the interface does not read a field of the empty response nor say it went into the queue.
R16. Only a text of 32 to 99 characters whose sha256 is in the list counts as a key.
R17. The entry code and the claim have 192 random bits each.
R18. "Desconectar as outras" (Disconnect the others), in Settings, calls `revokeWindows`, which asks for the key: only the calling window's key stays in `janelas.json`, and every other tab and the installed app get 403 `confirm` and enter again through the shortcut. The window says "só esta janela confirma mudanças" (only this window confirms changes).
R19. The key in `localStorage` is shared by every tab of this address and does not expire: a tab opened later by a link (`?install=`, `?remove=`) or the installed app also confirms, but only through a click in its own modal (R15, `window-confirmation.md` R12). Taking the key to a per-tab `sessionStorage` would leave the installed app and the site's one-click links without a key on every launch; R18 is the way to cut the other windows off.
R20. The cookie is part of the defense, not all of it: a client outside the browser that replays it with `Sec-Fetch-Site: same-origin` (R14) reads the state and creates pending requests, but changes nothing without the window key (R15). Whoever can get the cookie is a process of the same user, which can already read the secret code in `agente.json`; moving the session to a header would rewrite the event stream and the installed app's entry for no real gain.
R21. A 3.2.0 window (still open, or the installed app before it reloads) sends the cookie `sa_sessao_<port>` and the header `X-SA-Janela`: both count like the current ones, with the same value checks, and the names live only in `apps/manager/src/agent/legacy-api.ts` (`local-server.md` R22). The cookie value and the stored keys did not change, so nobody enters again because of the new names. The redirect after an old `/entrar` also carries `#sa-window=`: the window the agent serves is always its own version.

## Files

- `apps/manager/src/agent/state.ts:40` — creation, generation and file of the secret code
- `apps/manager/src/agent/server.ts:40` — cookie value
- `apps/manager/src/agent/server.ts:141` — `safeDestination`
- `apps/manager/src/agent/server.ts:142` — window keys (digest, limit of 20, fingerprint of the code, `isValid`, `keepOnly`)
- `apps/manager/src/agent/server.ts:233` — entry code and claim
- `apps/manager/src/agent/server.ts:323` — the `/api/` routes, claim exchange (303)
- `apps/manager/src/agent/server.ts:430` — `ROUTES.enter`, the `/enter` path
- `apps/manager/src/agent/server.ts:260` — the cookie and the window key header, current or 3.2.0 (R21)
- `apps/manager/src/agent/start.ts:97` — entry URL
- `apps/manager/src/interface/src/api/http.ts:36` — exchange and storage of the key in the window
- `apps/manager/src/interface/src/main.tsx:26` — order of the exchange when the window opens
- `apps/manager/src/agent/rpc.ts:375` — `revokeWindows`; `apps/manager/src/interface/src/features/settings/SettingsScreen.tsx:141` — the Settings row

## Tests

- `apps/manager/tests/agent/agent.test.ts` — single-use entry, cookie, safe destination, code generation, 256 bits.
- `apps/manager/tests/agent/legacy-api.test.ts` — a 3.2.0 window enters through `/entrar` with `ir`, gets `#sa-window=`, the current cookie and the expired old one, and confirms with the old cookie and `X-SA-Janela` (R21).
- `apps/manager/tests/agent/confirmation.test.ts` — the cookie does not open a window, does not exchange an invented code, does not stop the agent; the key works after a restart; "a key stops working when the secret code changes; a file from before the fingerprint keeps its keys" (R9); "Desconectar as outras janelas": only the calling window keeps its key, and only with a key (R15, R18).
- `apps/manager/tests/interface/window.test.tsx` — exchange of the `#` for the key, clean URL, header on each call; "Desconectar as outras" in Settings calls the agent and says so (R18).
- `apps/manager/tests/interface/window.test.tsx` — a key a 3.2.0 window kept under `sa-janela` is sent and moves to `sa-window-key` (R10)

## Known failures

None.
