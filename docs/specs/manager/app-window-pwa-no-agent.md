# App window, PWA and no-agent screen

> Status: ready · Area: manager

## What it does

The window is a browser page that the agent serves. It opens in "app" mode (no address bar), can be installed as a PWA and keeps opening with the agent off, when it shows how to start it again.

## Rules

R1. Opening the window: `--app=<url> --window-size=1280,840` in Chrome, Edge or Brave (and Chromium on Mac and Linux).
R2. On Windows, it uses the default browser if it is Chrome, Edge or Brave; otherwise, Edge. On Mac and Linux, the first one in the list that exists.
R3. With none of these browsers, it opens the URL in the default browser. In Firefox or Safari the window is a normal tab, without app mode or PWA install.
R4. It only opens an `http:` or `https:` URL. The only exception is `ms-settings:appsfeatures`, on Windows.
R5. External links (`ExternalLink`), in the app: the click calls `open({url})` and the window itself does `window.open(url, '_blank', 'noopener,noreferrer')` only for an `http:` or `https:` URL; a link with another scheme (it comes from the catalog or the feed) does not open, and the window says "Não consegui fazer isso agora" (Couldn't do that right now). In the demo: the link stays native, with `target="_blank"` and `rel="noopener"`. Folders and "mostrar na pasta" (show in folder) are opened by the agent, in the file manager.
R6. Opening the folder of an app or of a Mac app shows the file in the folder, without running it.
R7. PWA: `standalone` manifest (also in `display_override`), `lang` `pt-BR`, icons of 192 and 512 and one 512 `maskable`. "Instalar como app" (Install as app) shows in the sidebar when the browser offers it and the window is not yet the installed app.
R8. The service worker is only registered on `127.0.0.1` or `localhost`, and not in the demo.
R9. The service worker caches `/`, the manifest, the icon and `/assets/`. It never caches `/api/`, `/enter` or `/health`, nor the 3.2.0 entry and health paths (`local-server.md` R22): the service worker cannot import the table, so it is the one file besides it that lists them. It ignores requests that are not `GET` and those from another origin.
R10. Navigation: network first; with no network, the cached page. On every new cached page, it deletes the `/assets/` that the HTML does not cite.
R11. Without the agent (network failure in `boot`), the window shows "O agente está desligado". Without a session (401), "Entre pelo atalho". Any other error, "Algo deu errado". Always with the `specialist-agent open` command and "Tentar de novo", which reloads the page.
R12. This screen does not use React and picks the language from the browser: Portuguese if any language starts with `pt`, otherwise English.
R13. The window receives events through SSE. If the connection drops, the banner "Sem conexão com o agente. Tentando de novo..." (Lost connection to the agent. Retrying...) shows. When the agent comes back (`ready` event), the page reloads.
R14. Shortcuts: `Esc` closes the modal or, with no modal, the drawer. `Ctrl/Cmd+F` focuses the screen's search (`main input[data-search]`); without that field, the browser search opens.
R15. Side menu: "Instalados" (Installed), "Na web" (On the web), "Descobrir" (Discover), "Packs", "Criar" (Create, `create-skill-screen.md` R1), "Uso" (Usage), "Fila" (Activity), "Meu PC" (My PC), "Ajustes" (Settings). Installed shows the number of updates (or the total); Fila (Activity) shows the active jobs.
R16. Side footer: "Apoiar" (Support) (`<site>/support`), "Cursos" (Courses) (`<site>/#cursos`, only if the feed brings `cursos`) and "Site" (Website). No ads.
R17. Switching screens scrolls back to the top.
R18. The no-agent screen sets the title `Specialist Agent` and says to open it from the computer shortcut (Start menu, Applications or Launchpad).
R19. The new service worker takes over at once (`skipWaiting` and `clients.claim`) and, on activation, deletes caches with another name.
R20. Every successful navigation, on any path, writes the HTML under the `/` key. With no network, any path receives that `/`.
R21. The SSE connection only opens on the first `api.on()`, which `App` does on mount, after `boot`.
R22. After a drop, any `ready` reloads the page. The version that `ready` brings is not read. A 3.2.0 window still open gets `pronto` on its old events path, so it reloads into the current window too (`local-server.md` R22).
R23. The `appinstalled` event hides "Instalar como app" (Install as app). After `installAsApp`, the prompt is discarded, even if the user declines.
R24. In the demo, `open` only opens an `http:` or `https:` URL, with `noopener`.
R25. When the browser gives up on the event stream for good (`CLOSED`, for example after a 401), the window waits 3 s and calls `/api/session`: a 401 reloads the page (no-session screen, R11); otherwise, or with no answer, it opens the stream again. A common drop, which the browser reconnects on its own, opens no second stream.
R26. In a narrow window (760 px or less) the side menu becomes a row at the top that scrolls sideways. When the screen changes and its item is out of view in that row, the row scrolls to center it; an item already in view does not move the row.
R27. In a narrow window a section title keeps its words on one line, and its subtitle and button go below it when they do not fit beside it.
R28. "Copiar" (Copy), anywhere in the window, says "Copiado" (Copied) only when the copy went. When the browser refuses it, or the call fails, it says "Não deu para copiar: o navegador não deixou. Selecione o texto e copie à mão." (Couldn't copy: the browser didn't allow it. Select the text and copy it yourself.).

## Files

- `apps/manager/src/agent/system.ts:84` — allowed URLs (`:134` browsers with app mode, `:289` opening the window)
- `apps/manager/src/interface/src/main.tsx:15` — registers the SW and decides between `App` and the no-agent screen
- `apps/manager/src/interface/public/sw.js:3` — service worker
- `apps/manager/src/interface/public/manifest.webmanifest` — manifest
- `apps/manager/src/interface/src/pwa.ts:16` — install prompt and registration; button in `apps/manager/src/interface/src/features/shell/InstallApp.tsx`
- `apps/manager/src/interface/src/no-agent-screen.ts:20` — no-agent screen
- `apps/manager/src/interface/src/api/http.ts:122` — SSE, reload and `open`; server in `apps/manager/src/agent/server.ts:298` and `apps/manager/src/agent/events.ts:31`
- `apps/manager/src/interface/src/components/ExternalLink.tsx:12` — external links; demo in `apps/manager/src/interface/src/api/demo/index.ts:176`
- `apps/manager/src/interface/src/App.tsx:27` — shortcuts
- `apps/manager/src/interface/src/features/shell/Sidebar.tsx:11` — menu; `Layout.tsx` (scroll and banner), `AgentConnection.tsx` (banner), `SideFoot.tsx` (footer)
- `apps/manager/src/interface/src/features/shell/Sidebar.tsx:50` — the narrow menu row scrolled to the current screen (R26)
- `apps/manager/src/interface/src/components/Blocks.module.css` — the section title in a narrow window (R27)
- `apps/manager/src/interface/src/state/actions.ts:276` — `copy`, "Copiado" only when it went (R28)

## Tests

- `apps/manager/tests/agent/agent.test.ts` — web addresses only, app window on the Windows default, app folder without running it.
- `apps/manager/tests/interface/app.test.tsx` — each menu screen opens; `Esc` closes the drawer.
- `apps/manager/tests/interface/window.test.tsx` — a link opens only with `http:` or `https:`, with `noopener,noreferrer` (R5).
- `apps/manager/tests/interface/events.test.ts` — the stream given up with a valid session reopens and reloads on `ready`, with 401 it reloads, with no agent it keeps trying, and a common drop opens no other stream (R13, R22, R25).
- `apps/manager/tests/interface/ux-audit-2.test.tsx` — the narrow menu row scrolls to the current screen and stays put for one in view (R26); "Copiado" only when the copy went, and the hand-copy message when it was refused or failed, in Portuguese and English (R28).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — the section title rule in a narrow window (R27).
- PWA, service worker, no-agent screen and `ExternalLink` have no test.

## Known failures

None.
