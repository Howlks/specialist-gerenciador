# English names

> Status: partial · Area: operations

## What it does

Every code name becomes English: routes and sub-routes, API and protocol paths, MCP tool names, JSON and storage keys, identifiers, CI names. Portuguese stays only in the screen texts (the pt/en pairs) and in the user docs. A Portuguese name that something outside the repository still reads or writes (a 3.2.0 agent, an open window, a link, a file on the user's disk, another tool) survives only as hidden compatibility. The work goes in six phases, one PR each, in order.

## Rules

R1. New code, docs and tests use only English names, from the phase's PR on. A name a phase has not reached yet keeps its Portuguese form until then; nothing new is added in Portuguese.
R2. Hidden compatibility has one shape: one table of old names in one source file; a test that the table is exact; a test that no other source file, script or user doc names those names; and every writer, link and doc using the English name. The agent, the terminal and the window read both names; they write only the English one, unless R8 says otherwise.
R3. Each phase says what changes, what stays readable and for how long. A table leaves only in its own PR, when its condition holds and the owner agrees in an issue.
R4. Nothing measures how many 3.2.0 installs remain (no telemetry), and the agent's self-update starts off (`manager/agent-self-update.md` R6). "While 3.2.0 installs remain" therefore means: at least 6 months after the first release with the phase, and then an owner decision.

### P1 · Site routes and public files (done, #195)

R5. Routes, sub-routes and public file names are English (`site/routes-and-static-export.md` R17 to R20). The old page routes are redirect pages and `/instalar.ps1`, `/instalar.sh` and `/selo/instalar.svg` are copies of the new files, all from one table (`apps/web/src/lib/redirects.ts`). They stay for good: other sites, old docs and the 3.2.0 install commands use them.

### P2 · Local agent API, protocol and MCP (done, #199)

R6. Agent HTTP API. Paths (`/health`, `/enter`, `/api/call/<method>`, `/api/events`, `/api/session`, `/api/window`, `/api/new-window`, `/api/request`, `/api/entry`, `/api/shutdown`), the `to` parameter, the JSON keys (`value`, `error`, `stored`, `code`, `key`, `version`), the error codes, the `ready` event, the `X-SA-Window` header and the `sa_session_<port>` cookie are English (`manager/local-server.md`, `manager/session-and-window-key.md`). Stays readable: the agent answers each 3.2.0 path as 3.2.0 did and accepts the old cookie and header (`manager/local-server.md` R22, `manager/session-and-window-key.md` R21); the service worker lists the old entry and health paths, since it cannot import the table. The terminal asks the English path and, from an older agent, the old one (`core/cli-open-and-agent.md` R26, R27). For how long: while 3.2.0 installs remain (R4); the terminal fallback leaves with the agent table.
R7. Not renamed in P2, because they are not names on the wire: the HMAC labels of the cookie value and of the window key file (changing them signs every window out) and `janelas.json` (P4).
R8. Protocol. The actions are `install`, `remove` and `disable`; the agent also reads `instalar`, `remover` and `desligar` (`core/specialist-agent-links.md` R2, R20); the docs, the terminal help and the tests show the English ones. A 3.2.0 agent knows only the old names until it updates itself, and it refuses an English link without showing anything, while the site counts the click as opened. So the site's buttons keep writing the old names (`site/one-click.md` R2). Owner step (cutover): when R4 holds, switch `oneClickLink` to the English names and change its test. The agent reads the old names for good: they live in pages, bookmarks and other people's READMEs.
R9. MCP tools. `find_skills` (`task`, `limit`), `load_skill` (`id`) and `activate_profile` (`name`), with English reply keys (`core/mcp-connector.md`, table and R18): the names of the specialist-context library's own tools, so the library's texts need no rewrite. Stays readable: every call to `achar_skills`, `carregar_skill` or `ativar_perfil` works, with its old parameters; `tools/list` shows them only while a 3.2.0 router is visible to the client's AI (`core/mcp-connector.md` R19). The 3.2.0 router is never rewritten (`core/controller-router-and-suggestion.md` R9). For how long: while a 3.2.0 router can exist, which is until that AI's library empties, possibly for good. They can go after a library release that rewrites a router it created and records the new content, with the user's confirmation.

### P3 · Code identifiers (in progress)

R10. Changes: property names and type members (RPC payloads and events included), i18n keys, the window's storage keys (`sa-janela` and the others in `localStorage` and `sessionStorage`), window event names (`sa:sem-chave`, `sa:conexao`), error class `this.name` strings (`ErroArgumento`, `PrecisaConfirmar`), the window client's error codes (`sem-agente`, `sem-sessao`, `erro`), log messages and keys, and the window URL parameters (`?instalar=`, `?remover=`, `?desligar=`, `?codigo=`, `?voltar=`, `&de=terminal`). The inventory is what `docs/renames/*.json` list as not renamed in their `about`.
R11. Stays readable: a storage key is migrated read-old-write-new (read the new key, else the old one; write the new one; delete the old one) for 6 months. The window reads both URL parameter names for good, and the site and the terminal write the English ones only after the R8 cutover: a 3.2.0 window knows only the old ones.
R12. Done (window names). Storage keys: `sa-janela`, `sa-conta` and `sa-perfil` became `sa-window-key`, `sa-account` and `sa-profile`, from one table (`packages/core/src/storage-keys.ts`); the window and the site move an old key before the first read (`manager/session-and-window-key.md` R10, `site/site-google-account.md` R9). Window parameters: `install`, `code`, `remove`, `disable`, `rollback` and `from`, read under both names, from one table (`packages/core/src/window-parameters.ts`, `manager/external-requests.md` R6); `windowParameter` gives every writer the 3.2.0 name. Owner step (cutover, with R8's): make `windowParameter` return the English name and change its tests. Renamed with no old name kept, since nothing outside one window or one process sees them: the window events `sa:no-key` (detail `stored`) and `sa:connection`, the window client's error codes `no-agent`, `no-session` and `error` (`AgentError.code`), and the error class names `AgentError`, `ArgumentError`, `ConfigError`, `NeedsConfirmation` (`stored`), `AccountError` and `PartialRemovalError`. Also renamed with no old name kept: the log (`manager/log.md` R2, R8: the keys `level`, `service` and `message`, the levels `info`, `warn` and `error`, English messages, and the `job` line with `action`, `ids`, `result` and `source`, whose values are `window`, `site`, `connector` and `link`), since nothing reads the file; the `ArgumentError` codes; the account error codes `signed-out`, `canceled`, `timeout`, `denied`, `network` and the manager's `disk` (`core/google-login.md` R3), never stored; and the site's account i18n keys `account.*`, which were `conta.*`.
R13. The rest of P3 has no compatibility window: when it started (December 2026) the project had no users besides the owner's own 3.2.0 install, so the owner chose to rename outright. The names below get no table of old names, no read-both and no migration, and R11 does not apply to them; the P1, P2 and P3a tables stay until a cleanup after the next release (R3).
R13a. Done in the packages and their call sites. Google sign-in (`packages/sync`): the vault (`read`, `write`), the desktop and web login members (`user()`, `signIn`, `signOut`, `forget`, `cancel`, `session()`, `lastUser()`, `prepare()`, `onChange`, `timeoutMs`, `now`), the web session stored as `{ user, accessToken, expiresAt }` (`core/google-login.md` R12), the Drive members (`read`, `write`, `erase`, `profile`, `corrupted`, `sent`, `received`) and English thrown-error texts. The site's account context and components, its `account.*` i18n keys and CSS classes, and the site state fields `disclaimerAccepted`, `theme` and `pc.disk` (`site/local-state.md` R1). The catalog filters (`core/filters-and-search.md`): facet names, attribute, entry, filter, context and result members, sort orders, size bands, filter-text keys, and the explore and packs URL parameters (`order`, `min-stars`, `max-stars`, `days`, `fits`, `new`, `funding`, `ai`, the group names and `theme`; `site/explore-and-filters.md` R6, `site/packs.md` R24). The terminal's agent paths, installation target and configuration, opening and rollback options, removal options and counts, MCP options (`compact`, `client`, `short`, `request`) and the plugin launcher's functions (`connectorArgs`, `connectorCommand`).
R13b. Kept, because they are P4 data: the vault file's `usuario` (`nome`, `foto`), the synced profile's keys (`escolhas`, `dispositivos`, `instalados`…), the home files' keys (`preferencias.json`, `atual.json`, `agente.json`'s `porta`), the catalog's keys and the values that come from them (the facet values `codigo`, `outra`, `nenhuma`, `atencao`, `risco`, `livre`, `conta`, `chave`, `pago`, `previa`, and the status values `instalado`, `nao`, `atualizar`, which the manager's item status shares), and the i18n keys composed from those values. Texts the terminal or a screen shows stay pt/en.
R13c. Left in P3: the manager's property names and type members (RPC payloads, events, the window's `#descobrir` route), its i18n keys, CSS classes and thrown-error texts; the site's component props, CSS classes (`idioma-pendente` and the module classes) and the rest of its i18n keys.

### P4 · Data files and JSON keys

R14. Changes: the `data/*.json` file names (`catalogo`, `comunidade`, `cursos`, `estatisticas`, `ignorados`, `manutencao`, `seguranca`, `seguranca-revisao`) and the keys of `data/config.json`, at once with every reader, since only the repository reads them. `catalog/app.json` and `catalog/catalog.json` are read by installed agents and installers: every key is emitted under both names while 3.2.0 installs remain (R4); readers take the English one first.
R15. The files in `~/.specialist-agent` (`agente.json`, `atual.json`, `janelas.json`, `preferencias.json`, `perfis.json`, `biblioteca/manifesto.json`, `controlador.json`, `mcp-medidas.json`), the id segments (`claude:agente:<name>`) and the router name `specialist-roteador` are shared with the specialist-context library and with older agent versions that the loader may restore (`manager/agent-self-update.md` R15). Renaming them needs a library release with a read-old-write-new migration first; the old names stay readable for good, because a rollback opens a version that knows only them.

### P5 · CI and infrastructure

R16. Changes: workflow file and job names (`lancar-versao.yml`, `publicar-site.yml`, `testar-instalacao.yml` and the others; jobs such as `versao`, `lancar`, `pacote`), the `lancar` environment, the `SA_*` variables and their values (`SA_AUTOMACAO=ligada`, `SA_NPM=ligado`), and the repository name `specialist-gerenciador`.
R17. Stays readable: the variables a user sets for the installers and the terminal (`SA_SEM_ABRIR`, `SA_SEM_INICIO`, `SA_SEM_INSTALAR`) read both names for good. The agent URL allowlist keeps accepting the old repository name for good, as it already does for `HerbertJulio/specialist-agent` (`site/one-click.md` R1).
R18. Owner steps, before the merge: set the new repository variables and environment; update the npm trusted publisher on npmjs.com to the new workflow file name and the new repository name (otherwise the release fails); rename the repository. Renaming `lancar-versao.yml` or the repository without the trusted publisher step breaks publishing.

### P6 · Docs

R19. English is canonical for every doc; a user doc (the READMEs, `docs/APP.md`) gets a pt-BR copy next to it. Files move by `docs/en-map.json` (`git mv`, then every link and `path:line` reference). A doc that the site, the terminal or the wiki links keeps a one-line stub with the new link for 6 months.

## Files

- `apps/web/src/lib/redirects.ts` — P1 table (R5)
- `apps/manager/src/shared/routes.ts:5` — `ROUTES`, the English API (R6)
- `apps/manager/src/agent/legacy-api.ts:14` — `LEGACY_PATHS` and the other 3.2.0 API names (R6)
- `apps/manager/src/interface/public/sw.js:5` — `FORA`, the paths the service worker never caches (R6)
- `packages/cli/src/agent/process.ts:125` — `postAgent`, the terminal fallback (R6)
- `packages/core/src/link.ts:23` — `LEGACY_LINK_ACTIONS` (R8)
- `apps/web/src/features/app/protocol.ts:18` — `oneClickLink`, the cutover line (R8)
- `packages/cli/src/mcp/legacy-tools.ts:18` — `LEGACY_TOOLS` (R9)
- `packages/core/src/storage-keys.ts:12` — `STORAGE_KEYS`; `:19` — `LEGACY_STORAGE_KEYS`; `:31` — `migrateStorageKeys` (R12)
- `packages/core/src/window-parameters.ts:12` — `WINDOW_PARAMETERS`; `:16` — `LEGACY_WINDOW_PARAMETERS`; `:29` — `windowParameter`, the cutover line (R12)

## Tests

- `apps/web/test/routes.test.ts` — P1 redirects and copies, nothing else naming the old routes (R5)
- `apps/manager/tests/agent/legacy-api.test.ts` — the exact API table, each old path answering as 3.2.0, the English paths only in English, no other source naming the old paths (R6)
- `packages/cli/test/open.test.ts` — a fake 3.2.0 agent: health, POST and request fall back to the old paths (R6)
- `packages/core/test/link.test.ts` — the exact link table, the old names read as English, no other source or user doc writing an old link (R8)
- `apps/web/test/one-click.test.tsx` — the buttons write the 3.2.0 action names until the cutover (R8)
- `packages/cli/test/legacy-tools.test.ts` — the exact tool table, old calls equal to English ones, old names listed only with an old router, no other source naming them (R9)
- `packages/cli/test/manager-store.test.ts` — the 3.2.0 router stays byte for byte (R9)
- `packages/core/test/storage-keys.test.ts` — the exact key table, the move (old only, both, blocked or full storage), no other source naming an old key (R12)
- `packages/core/test/window-parameters.test.ts` — the exact parameter table, the English name first and the old one else, the writers on the old names until the cutover, no other source naming an old parameter (R12)
- `apps/manager/tests/interface/window.test.tsx` — a key under `sa-janela` is sent and moves (R12)
- `apps/manager/tests/interface/requests-and-modals.test.tsx` — every 3.2.0 parameter still opens its request (R12)
- `apps/web/test/storage-keys.test.ts` — the profile and the Google session under the old keys still load and move (R12)

## Known failures

- The Claude Code plugin pins its connector to the released version (`core/plugin-and-marketplace.md` R13). A plugin still at 3.2.0, next to a router that a newer version wrote, offers only the 3.2.0 tools while the router names the English ones: the AI finds no tool until the plugin updates (`core/mcp-connector.md`, Known failures).
- Until the R8 cutover, the site's links carry Portuguese action names, and the site's and the terminal's window addresses carry Portuguese parameter names.
- A site tab opened before the deploy that writes `sa-conta` after a newer tab moved it loses that write when the newer tab already holds `sa-account` (the English key wins).
- With no compatibility window (R13), what a browser saved before R13a is not read: the disclaimer must be accepted again, the chosen theme and the free disk go back to empty, the Google session asks to sign in again and the saved explore filter resets. A link with the old explore or packs parameters (`?tipo=`, `?ordem=`, `?tema=`) opens the page without the filter.
