# English names

> Status: partial · Area: operations

## What it does

Every code name becomes English: routes, API and protocol paths, MCP tools, JSON and storage keys, file names, identifiers, CLI and CI names. Portuguese stays only in screen texts (the pt/en pairs) and user docs. P1 to P3 are done; the rest goes with no compatibility (R14), in slices R16 to R30, one pull request each, in order.

## Rules

R1. New code, docs and tests use only English names. A name keeps its Portuguese form until its slice; nothing new is added in Portuguese.
R2. The P1 to P3 compatibility has one shape: one table of old names in one source file; a test that the table is exact; a test that no other source file, script or user doc names those names; every writer, link and doc uses the English name. The agent, the terminal and the window read both names and write only the English one, unless R8 says otherwise.
R3. A table leaves only in its own pull request (slice 13, R28).

### P1 · Site routes and public files (done, #195)

R5. Routes, sub-routes and public file names are English (`site/routes-and-static-export.md` R17 to R20). The old page routes are redirect pages and `/instalar.ps1`, `/instalar.sh` and `/selo/instalar.svg` are copies of the new files, all from one table.

### P2 · Local agent API, protocol and MCP (done, #199)

R6. Agent HTTP API: the paths, the `to` parameter, the JSON keys, the error codes, the `ready` event, the `X-SA-Window` header and the `sa_session_<port>` cookie are English (`manager/local-server.md`, `manager/session-and-window-key.md`). The agent answers each 3.2.0 path as 3.2.0 did and accepts the old cookie and header (`manager/local-server.md` R22, `manager/session-and-window-key.md` R21); the service worker lists the old entry and health paths; the terminal asks the English path and, from an older agent, the old one (`core/cli-open-and-agent.md` R26, R27).
R7. Not renamed in P2: the HMAC labels of the cookie value and of the window key file (changing them signs every window out).
R8. Protocol. The actions are `install`, `remove` and `disable`; the agent also reads `instalar`, `remover` and `desligar` (`core/specialist-agent-links.md` R2, R20). A 3.2.0 agent knows only the old names and refuses an English link silently, so the site's buttons write the old names (`site/one-click.md` R2) until the cutover in slice 13 (R28).
R9. MCP tools: `find_skills` (`task`, `limit`), `load_skill` (`id`) and `activate_profile` (`name`), with English reply keys (`core/mcp-connector.md`). Every call to `achar_skills`, `carregar_skill` or `ativar_perfil` works, with its old parameters; `tools/list` shows them only while a 3.2.0 router is visible to the client's AI (`core/mcp-connector.md` R19). The 3.2.0 router is never rewritten (`core/controller-router-and-suggestion.md` R9).

### P3 · Code identifiers (done)

R10. Changed: property names and type members, i18n keys, the window's storage keys, window event names, error class names, the window client's error codes, log messages and keys, and the window URL parameters. The inventory is what `docs/renames/*.json` list as not renamed in their `about`.
R11. A storage key moves read-old-write-new (read the new key, else the old one; write the new one; delete the old one). The window reads both URL parameter names, and the site and the terminal write the English ones only after the cutover (R28): a 3.2.0 window knows only the old ones.
R12. Storage keys: `sa-janela`, `sa-conta` and `sa-perfil` became `sa-window-key`, `sa-account` and `sa-profile`, from one table (`manager/session-and-window-key.md` R10, `site/site-google-account.md` R9). Window parameters: `install`, `code`, `remove`, `disable`, `rollback` and `from`, read under both names, from one table (`manager/external-requests.md` R6); `windowParameter` gives every writer the 3.2.0 name until the cutover. Renamed outright, since only one window or process sees them: the window events, the window client's error codes, the error class names, the log (`manager/log.md` R2, R8), the `ArgumentError` codes, the account error codes (`core/google-login.md` R3) and the site's `account.*` i18n keys.
R13. The rest of P3 had no compatibility: the only user, the owner, chose to rename outright (no table or read-both).
R13a. Done that way: Google sign-in (`packages/sync`, `core/google-login.md` R12), the site's account context, state fields (`site/local-state.md` R1), the catalog filters and the explore and packs URL parameters (`core/filters-and-search.md`, `site/explore-and-filters.md` R6, `site/packs.md` R24), the terminal's options and functions, the manager's agent, window, RPC, update, export and rollback members, the window's `#discover` route and the demo's `?scenario=` (`manager/demo-and-preview.md` R4), the service worker's cache name, the site's component props, hooks, window and legal page ids, CSS classes and attributes, and its i18n namespaces. The classes and i18n keys composed from a catalog key or value stay until its slice (`atencao`, `risco`, `lvl.facil`, the manager's `s.<status>`).
R13b. Left to the slices below: the catalog keys and values, the data file names, the home folder's file names and keys, the synced profile's keys, `app.json` and `data/config.json`, the CLI aliases, the `SA_*` variables, CI and GitHub names. Texts the terminal or a screen shows stay pt/en.
R13c. Left in P3: the tests' own helper names (locals and members of test-only helpers), which nothing outside one test file sees.

### The rest, with no compatibility (decided 2026-12-12)

R14. Decision (owner, 2026-12-12): no backward compatibility for what is left. No dual names, aliases, read-both, migration shim or table of old names. The official launch will be 1.0 under a new npm name, so installs of `specialist-agent` 3.x need not keep working.
R15. Every slice: one kind of name; every reader, writer, validator, workflow, test and spec in the same pull request; the build and every test green; screen texts unchanged; `refactor:` commits, which release a patch (never `!` or `BREAKING CHANGE`, which would make 4.0.0 in `scripts/version.mjs`). Under about 400 changed lines outside tests and docs, unless marked mechanical (bigger, still one kind). A later slice never renames again what an earlier one did. A slice that changes `catalog/catalog.json` regenerates it and removes its names from `keep` in `docs/en-map.json`. `docs/renames/*.json` are history and do not change.
R16. Slice 1, item text and filter fields (done): `poderes` (and `en.poderes`), `usos`, `alvos`, `acesso` and `disco` became `powers`, `uses`, `targets`, `access` and `disk` in `data/catalog.json` and the public catalog (`core/catalog-format.md` R4, `core/filters-and-search.md` R5). Their values stay until slice 8. Old installs: an older window shows no powers list in "Mais detalhes", and its filters fall back to the deduced use, AI, access and size; nothing refuses the catalog: the core requires none of these fields.
R17. Slice 2, data file names (done): `data/catalogo.json`, `comunidade`, `cursos`, `estatisticas`, `ignorados`, `manutencao`, `seguranca` and `seguranca-revisao` became `catalog`, `community`, `courses`, `stats`, `ignored`, `maintenance`, `security` and `security-review` (`git mv`), and the generated `catalog/cursos.json` became `catalog/courses.json`, with every script, workflow and doc. Only the repository reads them (the site's `/courses.json` keeps its name). The two readers of older commits follow the rename: the newsletter (`operations/weekly-newsletter.md` R6) and `added.mjs --seed` (`operations/catalog-added-date.md` R7).
R18. Slice 3, catalog envelope and pack theme (done, mechanical): `nome`, `versao`, `atualizadoEm`, `limiteEstrelas`, `categorias`, `tipos`, `ambientes` (`curto`, `nome`), `prerequisitos`, `prerequisitosInfo`, `temas`, `niveis` (in `en`), `itens`, `pacotes` and the pack's `tema` became `name`, `version`, `updatedAt`, `starThreshold`, `categories`, `kinds`, `environments` (`short`, `name`), `prerequisites`, `prerequisiteInfo`, `themes`, `levels`, `items`, `packs` and `theme` (`core/catalog-format.md` R1). The same words in other files (config, `app.json`, stats, security, home folder, shared profile, project manifest) wait for their slices. specialist-context 2.5.0 still reads the old names, so the core hands it the catalog through `contextCatalog`, which goes when the library reads the English ones. Old installs: every older agent, terminal and connector refuses the new `/catalog.json` (no `versao`) and stays on its cached copy. It goes before slices 5 and 7 so old installs fail closed, never losing a warning or seal.
R19. Slice 4, media keys (done): `videos[]` (`titulo`, `criador`, `canal`, `idioma`, `verificado`) and `previa` (`antes`, `depois`, `tarefa`, `tarefaEn`, `clipe`, `credito`) became `title`, `creator`, `channel`, `language`, `checked` and `preview` (`before`, `after`, `task`, `taskEn`, `clip`, `credit`), in the catalog, the creator list and the creator courses' channel check (`core/media.md` R7, R8). The filter value `previa` waits for slice 8. Old installs: nothing new, they refuse the catalog since R18; no reader of older commits reads these keys.
R20. Slice 5, advanced use (done): `avancado`, `risco`, `rede`, `en.risco` and `en.rede` on items and packs became `advanced`, `risk`, `network`, `en.risk` and `en.network`, with the risk gate; `contextCatalog` still hands the library `avancado`. The seal value `risco` waits for slice 8. Old installs: an older agent finds no `avancado` and could install an advanced item without its warning, but it refuses that catalog since R18. No reader of older commits reads them.
R21. Slice 6, repository stats (done): `gh` (`estrelas`, `contribuidores`, `apoio`, `licenca`, `criado`, `arquivado`, `linguagem`, `tamanho`) became `stars`, `contributors`, `funding`, `license`, `created`, `archived`, `language` and `size`, with their `data/stats.json` keys (`core/catalog-format.md` R5). Old installs: nothing new, they refuse the catalog since R18. The newsletter starts from a commit whose stats have `stars` (`operations/weekly-newsletter.md` R6).
R22. Slice 7, security seal (done, mechanical): `seg` (`nivel`, `verificadoEm`, `achados` (`arquivo`, `nivel`, `pacote`, `falhas`), `arquivos`, `arquivosSha256`, `leitura` (`lidos`, `cobertura`, `motivo`, `via`, `grandes`, `limite`, `binarios`, `fonte`), `revisado` (`nota`, `notaEn`, `bloqueado`)) became `security` (`level`, `checkedAt`, `findings` (`file`, `level`, `package`, `advisories`), `files`, `filesSha256`, `reading` (`read`, `coverage`, `reason`, `source`, `large`, `overLimit`, `binaries`, `otherSource`), `reviewed` (`note`, `noteEn`, `blocked`)), also in `data/security.json`, with its `pulado` and `puladoEm` (`skipped`, `skippedAt`); the review file's the same, with `liberar` as `release`; the `seg.*` i18n keys `security.*`. `contextCatalog` still hands the library `seg`. Old installs: nothing new, they refuse the catalog since R18.
R23. Slice 8, catalog values (done, mechanical): the category and theme ids, `lvl` and the attribute, seal, reading and status filter values, with the i18n keys and CSS classes built from them, became English (`codigo` as `code`, `Fácil` as `easy`, `atencao` as `warning`, `instalado` as `installed`…); `levels` holds the Portuguese level names. `contextCatalog` hands the library the old ids and seals; `fromLibrarySeal` reads its seals back. Old installs: nothing new, they refuse the catalog since R18; an old value in an Explore or Packs link opens without that filter.
R24. Slice 9, `catalog/app.json` and `data/config.json` keys (done): `versao`, `geradoEm`, `marca`, `responsavel`, `curadoria`, `apoio`, `afiliados`, `comunidade`, `conta`, `cursos`, `catalogo` and `app` (`versao`, `agente`, `porta`) became `version`, `generatedAt`, `brand`, `owner`, `curation`, `funding`, `affiliates`, `community`, `account`, `courses`, `catalog` and `app` (`version`, `agent`, `port`), with inner keys (`nome` as `name`…; `pix`, `cnpj` stay). Old installs: an older agent finds no `app.versao` nor `app.agente` and never sees an update again; only a reinstall helps. The newsletter starts from a config with `brand`.
R25. Slice 10, keys inside the home folder's files (robust track): `agente.json`, `atual.json`, `versoes-anteriores.json`, `janelas.json`, `status.json` (keys and values), `registry.json`, the usage history, the web export list, the `placa` setting, the vault's `usuario` (`nome`, `foto`) and the synced profile (`escolhas`, `dispositivos`, `instalados`…). Old data: the updated agent reads nothing an older version saved (installed items, previous versions, history, settings, a Drive profile) and starts empty. The owner confirms before the merge that this is fine on their own machine.
R26. Slice 11, home folder file and folder names and the ids shared with specialist-context (`agente/`, `agente.json`, `atual.json`, `janelas.json`, `preferencias.json`, `perfis.json`, `biblioteca/manifesto.json`, `controlador.json`, `mcp-medidas.json`, `conta/`, `lixeira/`, `claude:agente:<name>`, `specialist-roteador`). First a specialist-context release with the new names (Howlks/specialist-agent), then its exact version here. Old installs: the loader cannot roll back past this slice, and an older router and library are not found.
R27. Slice 12, CLI names, two pull requests: the Portuguese commands and flags (`packages/cli/src/legacy-names.ts` and its test leave) with the Portuguese npm script names; then the user `SA_*` variables (`SA_SEM_ABRIR`, `SA_SEM_INICIO`, `SA_SEM_INSTALAR`, `SA_CONECTOR_LIMITE`, `SA_CONECTOR_PORTA`, `SA_NODE_PROPRIO`, `SA_PACOTE`, `SA_PROVA`, `SA_ISOLAMENTO`) in the code and the installers. Breaks: a script or doc that types `specialist-agent instalar` or `--sim`; an installer run with an old variable ignores it.
R28. Slice 13, the P1 to P3 tables leave, three small pull requests: the site's redirect pages and old public files (`apps/web/src/lib/redirects.ts`); the 3.2.0 agent API, link actions, window parameters and storage keys, with the cutover (`oneClickLink` and `windowParameter` write the English names); the 3.2.0 MCP tools (`legacy-tools.ts`). Breaks: links and bookmarks to the Portuguese routes, `/selo/instalar.svg` badges in other READMEs and the 3.2.0 install commands get a 404; the site and the terminal cannot open a 3.2.0 agent; a 3.2.0 router's tool names stop answering.
R29. Slice 14, CI and GitHub: workflow files and jobs (`lancar-versao.yml`, `publicar-site.yml`, `testar-instalacao.yml`, `validar.yml`, `seguranca.yml`, `codigo.yml`…; `versao`, `lancar`, `pacote`), the `lancar` environment, `SA_AUTOMACAO=ligada` and `SA_NPM=ligado`, the labels `dica` and `risco`, the issue form field ids (`codigo`, `itens` and the course form's) and the repository name. Owner steps before the merge: the new variables and environment, the required check names, and the npm trusted publisher, best with the 1.0 launch.
R30. Slice 15, docs and leftovers: English is canonical for every doc and a user doc gets a pt-BR copy next to it, moved by `docs/en-map.json` with no stub (R14); the test helper names of R13c.

## Files

- `apps/web/src/lib/redirects.ts` — P1 table (R5)
- `apps/manager/src/shared/routes.ts:5` — `ROUTES`, the English API (R6)
- `apps/manager/src/agent/legacy-api.ts:14` — `LEGACY_PATHS` and the other 3.2.0 names (R6)
- `apps/manager/src/interface/public/sw.js:5` — `BYPASS` (R6)
- `packages/cli/src/agent/process.ts:125` — `postAgent` (R6)
- `packages/core/src/link.ts:23` — `LEGACY_LINK_ACTIONS` (R8)
- `apps/web/src/features/app/protocol.ts:18` — `oneClickLink`, the cutover line (R8)
- `packages/cli/src/mcp/legacy-tools.ts:18` — `LEGACY_TOOLS` (R9)
- `packages/core/src/storage-keys.ts:15` — `STORAGE_KEYS`; `:23` — `LEGACY_STORAGE_KEYS`; `:35` — `migrateStorageKeys` (R12)
- `packages/core/src/window-parameters.ts:12` — `WINDOW_PARAMETERS`; `:16` — `LEGACY_WINDOW_PARAMETERS`; `:29` — `windowParameter`, the cutover line (R12)
- `packages/core/src/filters.ts:151` — `FilterableItem` (R16)
- `scripts/validate.mjs:206` — `validateFilters`, and the `powers` check (R16)
- `scripts/maintenance.mjs:216` — `run` (R17)
- `scripts/newsletter.mjs:259` — `namesAt`; `scripts/added.mjs:56` — `seedFromHistory`: older commits read across the rename (R17); `scripts/newsletter.mjs:232` — `sinceEnglishKeys` (R18, R21 to R24)
- `packages/core/src/types.ts:167` — `Catalog`; `packages/core/src/catalog.ts:185` — `validateCatalog`; `scripts/public-catalog.mjs:43` — `buildPublicCatalog`; `packages/core/src/context-catalog.ts:57` — `contextCatalog` (R18, R23)
- `packages/core/src/media.ts:5` — `CreatorVideo`; `:23` — `Preview`; `scripts/validate.mjs:113` — `validatePreview`; `:169` — `validateVideos` (R19)
- `scripts/public-catalog.mjs:36` — `gateRisk`, the risk gate (R20)
- `scripts/security-rules.mjs:150` — `buildSecurity` (R22)

## Tests

- `apps/web/test/routes.test.ts` — P1 redirects and copies, nothing else naming the old routes (R5)
- `apps/manager/tests/agent/legacy-api.test.ts` — the exact API table, each old path answering as 3.2.0, no other source naming them (R6)
- `packages/cli/test/open.test.ts` — a fake 3.2.0 agent: health, POST and request fall back to the old paths (R6)
- `packages/core/test/link.test.ts` — the exact link table, the old names read as English (R8)
- `apps/web/test/one-click.test.tsx` — the buttons write the 3.2.0 action names until the cutover (R8)
- `packages/cli/test/legacy-tools.test.ts` — the exact tool table, old calls equal to English ones (R9)
- `packages/cli/test/manager-store.test.ts` — the 3.2.0 router stays byte for byte (R9)
- `packages/core/test/storage-keys.test.ts` — the exact key table and the move (R12)
- `packages/core/test/window-parameters.test.ts` — the exact parameter table, writers on the old names until the cutover (R12)
- `apps/manager/tests/interface/window.test.tsx` — a key under `sa-janela` is sent and moves (R12)
- `apps/manager/tests/interface/requests-and-modals.test.tsx` — every 3.2.0 parameter opens its request (R12)
- `apps/web/test/storage-keys.test.ts` — the profile and Google session under the old keys load and move (R12)
- `apps/web/test/data.test.ts` — `uses`, `targets`, `access`, `offline` and `disk` validated (R16); `tests/test-house-skills.mjs` — the in-house items' `powers` (R16)
- `tests/test-maintenance.mjs` — `run` reads `data/maintenance.json` (R17); `tests/test-newsletter.mjs` and `tests/test-added.mjs` — an older commit read across the rename (R17, R21 to R24); `tests/test-changes.mjs` — a snapshot from before R22; `tests/test-update.mjs` — the stats keys (R21)
- `packages/core/test/core.test.ts` — a missing `version` refused (R18); `packages/core/test/context-catalog.test.ts` — the library's catalog (R18, R20, R22, R23)
- `apps/web/test/media.test.tsx` — the video and preview keys validated and shown (R19)
- `tests/test-security.mjs` — the risk gate's keys (R20) and the seal (R22)
- `apps/web/test/explore.test.tsx` — a link with an old category (R23)

## Known failures

- Until slice 13, the site's links carry Portuguese action names, and the site's and the terminal's window addresses carry Portuguese parameter names.
- A site tab opened before the deploy loses a write to `sa-conta` made after a newer tab moved it to `sa-account` (the English key wins).
- With no compatibility (R13, R14), what an older version saved under a renamed name is not read: after R13a the disclaimer, theme, free disk, Google session and saved explore filter reset, and links with `?tipo=`, `?ordem=`, `?tema=`, `#descobrir` or `?cenario=` open without them.
- After R18, nothing reads the old keys of older commits (R14): `added.mjs --seed` dates no id before R18, and the newsletter compares from the first commit with every English key (R18, R21 to R24, `operations/weekly-newsletter.md` R6).
