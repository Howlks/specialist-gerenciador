# Session, secret code and window key

> Status: ready · Area: manager

## What it does

Three credentials, with different powers. The secret code belongs to the terminal and the MCP connector. The cookie gives the window reading and requests. The window key is what authorizes changing the computer.

## Rules

R1. Secret code: 256 random bits, in `~/.specialist-agent/agente.json`, mode 600. It is created when the agent starts and the file does not have a valid one: file missing or unreadable, without `token` or with a `token` of fewer than 32 characters. A new code also changes the cookie.
R2. The file keeps the code's generation (today 2). A code from another generation is replaced when the agent starts; the rest of the file stays.
R3. The terminal and the MCP connector send `Authorization: Bearer <código secreto>`. The comparison is constant-time.
R4. The secret code never goes in a URL. To open the window, the agent creates a single-use entry code, valid for 2 minutes.
R5. `GET /entrar?c=<código de entrada>&ir=<caminho>`: an invalid, used or expired code gets a 403 page.
R6. An accepted code sets the cookie `sa_sessao_<porta>` (the port in the name: two agents in the same browser do not step on each other): HMAC-SHA256 of the secret code, `HttpOnly`, `SameSite=Strict`, `Path=/`, 1 year. The cookie is not the secret code and does not work in `Authorization`.
R7. After entry, the server redirects to `<ir>#sa-janela=<reivindicação>`. `ir` only counts if it starts with `/`, without `//`, without `\` and without a control character (TAB, `\r`, `\n` and the others) or space, which the browser strips from the URL and could form `//`; otherwise it becomes `/`. A `#` that comes in `ir` is dropped.
R8. The claim is single-use and lasts 2 minutes. The window exchanges it through `POST /api/janela {codigo}` and receives the window key (256 bits). An invalid claim gets 403 `janela`.
R9. The agent keeps only the sha256 of the keys, the 20 newest, in `~/.specialist-agent/janelas.json` (mode 600). Each new key pushes out the oldest one beyond the 20th, which stops working. They stay valid after restarting the agent. If writing the file fails, the error is ignored and the new key only works until the agent restarts.
R10. The window keeps the key in memory and in `localStorage['sa-janela']`. It goes in `X-SA-Janela` only on `POST /api/chamar/<método>` calls; `/api/nova-janela` and `/api/eventos` go without it. The window reads the claim from the `#` only if it has 16 to 100 `[A-Za-z0-9_-]` characters; otherwise the `#` stays in the URL. Once read, the claim leaves the URL before `POST /api/janela`, even if the exchange fails. The exchange runs before `api.boot()` and before the URL requests (`?instalar=` and others) clear the URL.
R11. `POST /api/entrada` (creates an entry code) and `POST /api/desligar` only accept the secret code; with a cookie, 403 `terminal`.
R12. `POST /api/nova-janela` and `POST /api/pedido` accept the cookie. `/api/nova-janela` opens one window at a time: requests less than 15 s after the last one are merged into it (the response is the same). `GET /api/sessao` returns 200 with a valid session (401 without one).
R13. Without a session (401), the window shows the "Entre pelo atalho" (enter through the shortcut) screen and the `specialist-agent abrir` command. If the event stream closes for good (the browser gives up with 401, for example because the secret code changed with the window open), the window waits a little and checks `/api/sessao`: with 401 it reloads (and lands on the screen above); with 200 or no answer from the agent, it reopens the stream.
R14. Every `/api/` route, `/api/janela` included, asks for the cookie or the secret code (otherwise 401 `sem-sessao`). The cookie only counts if the request says it comes from the window itself: `Origin` of this address or `Sec-Fetch-Site: same-origin` (the browser sends it on its own); a cookie replayed without that, by another local server on another port, gets 401. The secret code in `Authorization` does not need this. The API refuses an `Origin` outside `http://127.0.0.1:<porta>` and `http://localhost:<porta>` or a `Sec-Fetch-Site` other than `same-origin`/`none` (403 `origem`).
R15. The window key is only checked on `/api/chamar`. Whoever does not send it, not even the terminal with the secret code, changes nothing: the change call gets 403 `confirmar`. These changes ask for the key, including metadata and list changes (left out, for now, are `dismissRequest`, `updateDownload`, `accountSync` and `accountFocus`): skip version, mark, cancel job, clear the queue, settings (with or without `base`), pick folder, sign in, sign out and dismiss in the account. The 403 carries `guardado`: `true` only if the request really became a pending request (install, update, enable, disable, remove and roll back of an item that exists); in the others, `false`. The window only says "o pedido ficou guardado" (The request was saved) when `guardado` is `true`, and after a 403 the interface does not read a field of the empty response nor say it went into the queue.
R16. Only a text of 32 to 99 characters whose sha256 is in the list counts as a key.
R17. The entry code and the claim have 192 random bits each.

## Files

- `apps/gerenciador/src/agente/estado.ts:40` — creation, generation and file of the secret code
- `apps/gerenciador/src/agente/servidor.ts:39` — cookie value
- `apps/gerenciador/src/agente/servidor.ts:127` — `destinoSeguro`
- `apps/gerenciador/src/agente/servidor.ts:134` — window keys (digest, limit of 20, `vale`)
- `apps/gerenciador/src/agente/servidor.ts:208` — entry code and claim
- `apps/gerenciador/src/agente/servidor.ts:298` — the `/api/` routes, claim exchange (303)
- `apps/gerenciador/src/agente/servidor.ts:383` — `/entrar`
- `apps/gerenciador/src/agente/inicio.ts:92` — entry URL
- `apps/gerenciador/src/interface/src/api/http.ts:26` — exchange and storage of the key in the window
- `apps/gerenciador/src/interface/src/main.tsx:26` — order of the exchange when the window opens

## Tests

- `apps/gerenciador/tests/agente/agente.test.ts` — single-use entry, cookie, safe destination, code generation, 256 bits.
- `apps/gerenciador/tests/agente/confirmacao.test.ts` — the cookie does not open a window, does not exchange an invented code, does not stop the agent; the key works after a restart.
- `apps/gerenciador/tests/interface/janela.test.tsx` — exchange of the `#` for the key, clean URL, header on each call.

## Known failures

- The key in `localStorage` does not expire and is not revoked. Any tab opened later on that origin (`127.0.0.1:47821`) inherits the power to confirm. `apps/gerenciador/src/interface/src/api/http.ts:15`
- There is no way to revoke a key, other than deleting `janelas.json` or waiting for 20 newer keys to push it out. `apps/gerenciador/src/agente/servidor.ts:153`
- Changing the secret code (new generation or corrupted file) invalidates the cookie, but not the keys in `janelas.json`: an old key keeps working. `apps/gerenciador/src/agente/estado.ts:42`, `apps/gerenciador/src/agente/servidor.ts:137`
- The cookie is part of the defense, not all of it: whoever replays the cookie outside the browser only needs to add `Sec-Fetch-Site: same-origin`. The real defense is the window key, which does not go in a cookie. Closing this for good requires sending the session in a header kept in `localStorage` (separated by port), with the events through a streaming `fetch` instead of `EventSource`. Design decision, not made yet.
- A `#descobrir?...` link does not get through `/entrar`: the `#` of `ir` is cut. `apps/gerenciador/src/agente/servidor.ts:390`
