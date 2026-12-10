# Architecture

Specialist Agent is a monorepo with npm workspaces. Each part of the product is a package with a single responsibility, strict TypeScript and its own tests. The business rules (catalog, dependencies, install plan, whether it runs on the PC) exist only once, in `packages/core`, and are the same on the site, in the manager and in the terminal.

```
specialist-agent/
├── apps/
│   ├── web/          the specialistagent.com.br site (Next.js, static export to GitHub Pages)
│   └── manager/      the local agent (Node, on 127.0.0.1) and the manager window (React, PWA)
├── packages/
│   ├── core/         shared rules, no interface (runs in the browser and in Node)
│   ├── sync/         sign-in with Google and the profile in the user's own Drive
│   ├── cli/          the npm package "specialist-agent" (terminal, agent, window and MCP connector)
│   └── brand/        colors, fonts and logos
├── data/             the catalog source, curation and configuration (edited by hand)
├── catalog/          the generated public catalog (the terminal and the manager read from here)
├── scripts/          data build, security, curation and publishing
└── docs/
```

## How the parts connect

```
                 data/  ──scripts──▶  catalog/catalog.json
                                          │
        ┌─────────────────┬───────────────┼──────────────────┐
        ▼                 ▼               ▼                  ▼
   apps/web       apps/manager       packages/cli       (app.json feed)
   (site)         (agent + window)   (npm: bundles all)
        │                 │               │
        └──── packages/core (catalog, SA- codes, dependencies, plan, PC) ────┘
        │                 │
        └── packages/sync (Google + Drive appDataFolder) ──┘
```

- The **manager** has two parts. The agent (`apps/manager/src/agent`) runs in Node in the home folder, only listens on `127.0.0.1:47821` and does the work: scan, install, update, remove, account and its own update. The window (`src/interface`) is React and talks to the agent over HTTP (`/api/call/<method>`, with the paths in `src/shared/routes.ts` and the types in `src/shared/api.ts`) and through events (`/api/events`, Server-Sent Events). The agent still answers the 3.2.0 Portuguese paths for older windows and terminals, through one table (`src/agent/legacy-api.ts`). The security rules are in [APP.md](APP.md#security).
- The **npm package** (`packages/cli`) bundles the terminal, the MCP connector, the agent and the already built window into a single file, with esbuild. It is the same `.tgz` that goes to the Release and that the site installers (`apps/web/public/install.ps1` and `install.sh`) download and check by sha256.
- The **site** and the **manager** use `packages/sync` to sign in with Google and keep the profile in the user's Drive. What the user picks on the site shows up in the manager; what the manager installed shows up on the site. Details in [ACCOUNT.md](ACCOUNT.md).
- The site never talks to the agent: its buttons open a `specialist-agent://` link (registered only for the user) or, without it, the manager in a tab (`http://127.0.0.1:47821/?install=...`). The manager shows the plan and asks for confirmation. The link parsing lives in `packages/core/src/link.ts`.

## Packages

| Package | What it has | Where it runs |
|---|---|---|
| `@specialist-agent/core` | `catalog` (validation, index, search), `codes` (SA- codes), `resolve` (targets and dependencies), `hardware` (GPU and the "runs on your PC" verdict), `prereqs`, `plan` (install steps per system), `ai-recipe` (the Cursor and Codex install recipe), `types`. In `node/`: hardware detection, program checks, reading the catalog from disk, the context controller, removing Cursor and Codex items (`remove-from-ai`) and reading a git folder (`git-info`). | browser and Node; `node/*` Node only |
| `@specialist-agent/sync` | `profile` (format, validation and merge), `drive` (read, write, sync), `web` (sign-in in the browser), `node` (sign-in in the agent with PKCE), `google` (scopes and errors) | browser and Node |
| `@specialist-agent/manager` (private) | `src/agent` (local server, security, scan, queue, update, account), `src/interface` (screens and PWA), `src/shared` (API contract) | agent: Node 20+; window: browser |
| `specialist-agent` (cli) | commands `open`, `agent`, `catalog`, `combos`, `install`, `link`, `rollback`, `pc`, `pro`, `mcp`, `context`, `library`, `profile`, `project`, `report` (the Portuguese names of earlier versions are hidden aliases, `docs/specs/core/cli-commands.md` R21); agent install with shortcuts and autostart on each system | Node 20+ |
| `@specialist-agent/brand` | `tokens.css`, `fonts/`, `logos/` | site and manager |

## Conventions

- Strict TypeScript everywhere (`tsconfig.base.json`), imports with the `.ts` extension and only syntax that Node can run directly (no `enum`, no `namespace`).
- Small React components, organized by feature, with CSS Modules and the brand tokens.
- Everything in Portuguese and English. A feature without configuration stays hidden; no "em breve" (Coming soon). The exception is the Support page (`/support`): what is not turned on yet (Pix and GitHub Sponsors) shows as "em breve" (Coming soon), with no link.
- Tests with Vitest (`npm test` at the root runs everything). `npm run typecheck` checks the types of all packages.
- Commits in the `tipo(escopo): mensagem` (type(scope): message) pattern, in English.
- The behavior of each feature is in a spec in [specs/](specs/README.md). If the behavior changes, the spec changes.

## Commands

| Command | What it does |
|---|---|
| `npm install` | installs everything (once) |
| `npm test` | validates the catalog and runs all the tests |
| `npm run typecheck` | checks the types |
| `npm run cli -- catalogo voz` | runs the terminal straight from the code |
| `npm run build -w specialist-agent` | builds the npm package in `packages/cli/dist` (terminal, agent and window) |
| `npm run app` | opens the manager from the code, without installing |
| `npm run check -- core` | before a commit: the types and the tests of one module (`manager`, `web`, `core`, `cli`, `sync`, `brand` or `root`), then the spec references |
| `npm run ship -- 123` | merges a pull request whose checks are all green, follows the release or the site publishing and ends with the live check ([FLOWS.md](FLOWS.md)) |
| `npm run live` | says whether the version on `v3` is the one on npm and on the site (exit 0); with `-- --site <commit>`, whether the site was published for a merge that released no version |

The site and manager commands are in [PUBLISHING.md](PUBLISHING.md) and [APP.md](APP.md).

## Publishing (all free)

| What | How | Action |
|---|---|---|
| Site | GitHub Pages (`gh-pages` branch) on the domain | Publish site |
| Manager and terminal | the same `.tgz` in the GitHub Release and on npm, after a real install on Windows, Mac and Linux; the agent updates itself through the site's `/app.json` | Release (and Install test) |
| Catalog | every Monday | Update catalog |
| Catalog security | every day, and on each pull request that touches the catalog | Catalog security |

## Diagrams

The diagrams are Mermaid and GitHub draws them directly. The behavior of each piece is in the specs in [specs/](specs/README.md); here only how the pieces connect shows. The file, route and variable names were checked against the code.

### Context

Who talks to whom. The site only opens a link; the one that touches the computer is the local agent, and only after the confirmation in the window.

```mermaid
flowchart LR
    pessoa(["User"])

    subgraph pc["User's computer"]
        ger["Local manager<br/>agent on 127.0.0.1:47821<br/>and React window (PWA)"]
        cli["specialist-agent CLI<br/>terminal, link command<br/>and MCP connector"]
        ias["Managed AIs<br/>Claude Code, Cursor and Codex<br/>(configuration files on disk)"]
    end

    site["specialistagent.com.br site<br/>Next static export<br/>on GitHub Pages"]
    gh["GitHub<br/>Releases, catalog repositories,<br/>API, Actions and Pages"]
    npm["npm<br/>specialist-agent package"]
    goog["Google<br/>OAuth sign-in and Drive<br/>(appDataFolder folder)"]

    pessoa -->|"browses and picks"| site
    pessoa -->|"uses the window"| ger
    pessoa -->|"terminal commands"| cli
    pessoa -->|"talks to the AI"| ias

    site -->|"specialist-agent:// link<br/>opened by the system"| cli
    site -->|"sign-in in the browser<br/>and profile in Drive"| goog
    site -.->|"install.ps1 and install.sh"| gh

    cli -->|"starts the agent, asks for the window<br/>and hands over requests"| ger
    cli -->|"controller: profiles and library"| ias
    ias -->|"starts specialist-agent mcp<br/>over stdio"| cli
    cli -->|"catalog --update<br/>downloads /catalog.json"| site
    npm -->|"npx specialist-agent"| cli

    ger -->|"reads /app.json and /catalog.json"| site
    ger -->|"downloads the Release .tgz<br/>git clone and pull of items<br/>releases API (what's new)"| gh
    ger -->|"npm install -g<br/>of catalog programs"| npm
    ger -->|"sign-in with PKCE<br/>and profile in Drive"| goog
    ger -->|"scans, installs, enables, disables<br/>and removes (files and claude command)"| ias

    gh -->|"Actions publish the site<br/>to the gh-pages branch"| site
    gh -->|"Actions publish the package<br/>(OIDC, no token)"| npm
```

- There is no project server: the site is static, the agent runs on the user's computer and the synced profile lives in the user's Drive ([ACCOUNT.md](ACCOUNT.md)).
- The agent only listens on `127.0.0.1`. The site never calls it: the `specialist-agent://` link goes through the operating system to the `specialist-agent link` command.
- The terminal and the MCP connector do not install anything either: they ask the agent (`POST /api/request`), and the window shows the plan.

### Blocks

What exists in the repository and who depends on whom. Solid arrows are imports or generation; dashed ones are runtime conversation.

```mermaid
flowchart TB
    subgraph fontes["Data sources and outputs"]
        data["data/<br/>catalogo, estatisticas, seguranca,<br/>config, comunidade, cursos, manutencao"]
        catalog["catalog/ (generated)<br/>catalog.json, app.json,<br/>cursos.json, npm.json,<br/>repo.json, community.json,<br/>newsletter.json"]
    end

    subgraph scripts["scripts/"]
        dados["data.mjs<br/>(validate, public-catalog,<br/>feed-app, courses)"]
        robos["atualizar, seguranca,<br/>descobrir, comunidade,<br/>video-suggestions"]
        lancar["versao, ligar-agente,<br/>publicar-site, manutencao,<br/>conferir-agente"]
    end

    subgraph packages["packages/"]
        core["core<br/>catalog, SA- codes, link,<br/>dependencies, plan, PC,<br/>context controller"]
        sync["sync<br/>Google sign-in and profile in Drive"]
        brand["brand<br/>tokens, fonts, logos"]
        cli["cli (npm: specialist-agent)<br/>commands, MCP connector,<br/>agent install"]
    end

    subgraph apps["apps/"]
        web["web<br/>static Next site<br/>+ install.ps1 and install.sh"]
        subgraph manager["manager"]
            agente["agent (Node)<br/>local server, queue, scan,<br/>update, account"]
            janela["window (React, PWA)"]
            shared["shared/api.ts<br/>API contract"]
            workers["workers<br/>hw-worker, usage-worker"]
        end
    end

    plugins["plugins/specialist-agent<br/>plugin with the MCP connector<br/>(.claude-plugin/plugin.json and .mcp.json)"]

    subgraph acoes[".github/workflows"]
        validar["Validate<br/>Install test"]
        lancarv["Release"]
        publicar["Publish site"]
        rotinas["Update catalog<br/>Catalog security<br/>Community showcase<br/>Discover projects<br/>Suggest videos<br/>Author claim · Pedido de autoria"]
        codigo["Code security<br/>(CodeQL and Scorecard)"]
    end

    data --> dados --> catalog
    robos -->|"write estatisticas, seguranca,<br/>comunidade"| data
    catalog --> web
    catalog -->|"dist/catalog.json"| cli

    web --> core
    web --> sync
    web --> brand
    janela --> core
    janela --> brand
    agente --> core
    agente --> sync
    cli --> core
    cli -->|"esbuild: agent and workers"| agente
    cli -->|"Vite: dist/interface"| janela

    janela -.->|"HTTP /api/call and SSE /api/events<br/>on 127.0.0.1:47821"| agente
    agente --> workers
    shared --- janela
    shared --- agente
    plugins -.->|"npx specialist-agent mcp"| cli

    validar --> dados
    lancarv --> lancar
    lancarv -->|"npm pack"| cli
    publicar --> dados
    publicar --> web
    rotinas --> robos
    rotinas --> dados
```

- `apps/manager` is private: it does not go to npm on its own. `packages/cli` packages it (`packages/cli/scripts/package.mjs`) together with the terminal, the MCP connector and the already built window into a single `.tgz`.
- `packages/core` has no interface. The `node/` part (hardware, installed programs, file reading, the context controller's wiring) only runs in Node; the rest also runs in the browser.
- The context controller is the `specialist-context` package ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent)), pinned to an exact version. Its three adapters (Claude Code, Cursor and Codex) implement the same `Adapter` interface. `packages/core/src/node/context-controller.ts` only wires it to the manager: the `specialist-roteador` router, the `specialist-agent` connector and Portuguese messages. The CLI bundles the package into its `.tgz`, so it is not a runtime dependency.
- The library backup in Drive: `packages/core/src/backup/` holds the secret detector and the copy rules (pure), `packages/core/src/node/drive-backup.ts` builds and restores a copy through the library's export and import, `packages/sync/src/drive.ts` (`createBackupStore`) talks to the app's Drive folder and `apps/manager/src/agent/account/backup.ts` wires them to the signed-in account (`docs/specs/manager/drive-backup-and-export.md`).

### Install an item from the site in one click

From the site's button to the plan confirmed in the window and the job finished. Nothing runs before the confirm click.

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant S as Site (browser)
    participant SO as Operating system
    participant C as CLI (link command)
    participant A as Agent (127.0.0.1:47821)
    participant J as Window (browser)
    participant F as Job queue

    P->>S: clicks Instalar com um clique (Install in one click)
    S->>S: builds the install link, specialist-agent://...?ids=...<br/>(a pack becomes combo:id, above 30 ids it becomes an SA- code;<br/>the action keeps its 3.2.0 name until the cutover in planned/english-names.md)
    S->>SO: opens the link and waits 1500 ms for the focus loss
    Note over S: without focus loss "Não abriu?" shows<br/>with the manager's local address
    SO->>C: specialist-agent link "specialist-agent://..."
    C->>C: readLink checks action, ids, combo and SA- code<br/>against the catalog
    alt link outside the allowlist
        C-->>P: "Link inválido" and exit 1
    end
    C->>A: GET /health
    alt agent stopped
        C->>A: starts the agent in the background and waits for /health for up to 15 s
    end
    C->>A: POST /api/entry (Bearer with the secret code from agente.json)
    A-->>C: single-use entry code (lasts 2 min)
    C->>SO: opens the browser at /enter?c=code&to=/?install=ids
    SO->>J: opens the window
    J->>A: GET /enter?c=code
    A-->>J: cookie sa_session_<port> and redirects to /?install=ids with the claim in the URL fragment (sa-window)
    J->>A: POST /api/window with the claim
    A-->>J: window key (kept in localStorage)
    J->>A: POST /api/call/boot
    A-->>J: catalog, state, pending request
    J->>A: POST /api/call/plan with the ids
    A-->>J: install plan (items, prerequisites, steps), from core/plan
    J-->>P: shows the plan and asks for confirmation
    alt the user cancels
        J->>A: dismissRequest and nothing is installed
    else the user confirms
        J->>A: POST /api/call/install with X-SA-Window
        A->>A: checks the window key
        A->>F: creates the install job with the plan's steps
        loop each step (git, claude plugin, npm, copy)
            F-->>J: SSE events job and progress
        end
        F->>A: end of the job
        A->>A: marks it in registry.json, rescans, syncs the account, rechecks updates
        A-->>J: state and job events (done, manual or error)
        J-->>P: result and job log
    end
```

- A change call without the window key (for example, `install` made by the terminal with the secret code) answers 403 `confirm` and only becomes a pending request: the real window shows it ([window confirmation](specs/manager/window-confirmation.md)).
- Remove and disable follow the same path (`?remove=` and `?disable=`), but open the bulk confirmation instead of the plan ([external requests](specs/manager/external-requests.md)).
- Without the registered protocol, the user uses the local address shown by the site; without a cookie, the window falls on the "Entre pelo atalho" screen.

### Apply a profile through the controller in Claude Code, Cursor and Codex

`specialist-agent profile <nome> --ai all` enables what the task uses and stashes the rest in the library (`~/.specialist-agent/biblioteca`), without deleting anything. The MCP connector shows the same for a single AI, through the `activate_profile` tool, and returns the command the user runs.

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant T as Terminal (CLI profile)
    participant K as Controller (specialist-context, wired in core/node/context-controller)
    participant B as Library (manifesto.json)
    participant CC as Claude Code (~/.claude, ~/.claude.json)
    participant CU as Cursor (~/.cursor)
    participant CX as Codex (~/.codex)

    P->>T: specialist-agent profile video --ai all
    T->>K: openController with home, current folder and catalog
    K->>K: present() keeps the AIs whose folder exists
    Note over K: default profiles in the code + the user's perfis.json<br/>an item enters by include, catalogItems, tags or words

    K->>CC: inventory(): skills, agents, commands, plugins, connectors
    K->>K: profilePlan: enable (is in the library and matches)<br/>stash (enabled, does not match, costs more than 0)
    K->>B: setProfile(claude): ativo, antes, em
    K->>B: records the item before touching it
    K->>CC: moves skills, agents and commands to the library
    K->>CC: removes mcpServers.nome from ~/.claude.json and keeps the value
    K->>CC: enabledPlugins[id] = false in settings.json
    K->>CC: ensures the router (specialist-roteador skill) and the specialist-agent connector

    K->>CU: inventory() reads ~/.cursor/skills, ~/.agents/skills and mcp.json
    K->>B: setProfile(cursor) and records
    K->>CU: moves skills from ~/.cursor/skills (and ~/.agents/skills without Codex)
    K->>CU: removes the mcpServers key from ~/.cursor/mcp.json
    K->>CU: router as a skill, only if no folder read already has one<br/>and the connector in mcp.json

    K->>CX: inventory() reads skills, config.toml and AGENTS.md
    K->>B: setProfile(codex) and records
    K->>CX: moves skills from ~/.codex/skills
    K->>CX: enabled = false in the mcp_servers table of config.toml
    K->>CX: router as a skill and the mcp_servers.specialist-agent table

    K-->>T: token savings, errors and whether a restart is needed
    T-->>P: lists what it enabled and stashed<br/>warns that MCP, plugins and agents change in a new session
    Note over P,T: undo: profile --restore restores the state from before the first profile

    opt through the AI, via the MCP connector
        P->>CC: asks to activate the profile
        CC->>T: activate_profile(name) tool over stdio (specialist-agent mcp)
        T->>K: applyProfile, simulated, only on the AI of clientInfo.name (Claude Code, Cursor or Codex)
        K-->>CC: enabled, stashed, savings, restart
    end
```

- Each write uses a temporary file and a rename; the record in the manifest comes before the change and is removed if the change fails (the library's `library.ts`).
- The AI comes from `--ai` (default: Claude Code, or the first one present). In MCP it comes from the `clientInfo.name` of `initialize`, and `activate_profile` never changes the disk: it returns what would change and the terminal command ([MCP connector](specs/core/mcp-connector.md), R9).
- Cursor also reads `~/.claude/skills` and `~/.codex/skills`, but only as read-only: what lives there is not stashed by it.

### Publish a version

From the push until the installed agent switches version. The `SA_AUTOMACAO` and `SA_NPM` gates are repository variables; "Run workflow" ignores the first one.

```mermaid
sequenceDiagram
    autonumber
    actor D as Owner
    participant AV as Action Release
    participant TI as Install test (3 systems)
    participant RE as GitHub Release
    participant NPM as npm
    participant PS as Action Publish site
    participant GP as GitHub Pages (gh-pages)
    participant AG as Installed agent

    D->>AV: push to main or v3 that changes apps, packages or package-lock<br/>(or Run workflow)
    AV->>AV: versao job: scripts/version.mjs reads the commits since the last tag
    alt only docs, ci, chore, test, style or build
        AV-->>D: releases nothing
    end
    par testar job
        AV->>AV: npm ci, typecheck and npm test
    and instalacao job
        AV->>TI: npm pack package installed by install.sh and install.ps1<br/>(Ubuntu, Mac, Windows; always the own Node, with and without a system Node present)
        TI-->>AV: agent installed, running and removed successfully
    end
    AV->>AV: lancar job: versao --aplicar writes the version to 3 package.json files
    AV->>AV: npm pack -w specialist-agent (prepack runs package.mjs)<br/>and generates SHA256SUMS.txt
    AV->>AV: link-agent-release.mjs writes app.versao and app.agente (url and sha256) to data/config.json
    AV->>AV: chore(release) commit, vX.Y.Z tag and push to the branch
    AV->>RE: creates the Release with the .tgz and SHA256SUMS.txt
    par npm job (only with SA_NPM=ligado)
        AV->>RE: downloads the .tgz and SHA256SUMS.txt
        AV->>AV: sha256sum -c
        AV->>NPM: npm publish of the same file (OIDC and provenance)<br/>skips if the version already exists
    and site job
        AV->>PS: calls publicar-site.yml on the new tag
        PS->>PS: npm ci and npm run build<br/>(data.mjs generates catalog/app.json from the config, Next exports, maintenance.mjs)
        PS->>GP: deploy of apps/web/out with clean
        GP-->>PS: /app.json now carries the new version, the sha256 and the Release URL
    end

    loop 30 s after starting and every 6 hours
        AG->>GP: GET /app.json
    end
    AG->>AG: feed version greater than the current one and allowed Release URL
    AG->>RE: downloads the .tgz (10 min limit)
    AG->>AG: checks the feed's sha256, extracts into versoes/v.baixando<br/>and requires package/dist/specialist-agent.mjs
    AG->>AG: renames to versoes/v and state ready
    alt Atualizar sozinho (Update automatically) on, no window open and empty queue
        AG->>AG: writes atual.json (versao and anterior) and restarts through iniciar.mjs
    else window open
        AG-->>D: "Reiniciar e atualizar" (Restart and update) banner (updateInstall asks for the window key)
    end
    AG->>AG: if the import of the new version fails, the loader goes back to the previous one<br/>on start it keeps only the version in use and the previous one
```

- The agent running from outside `~/.specialist-agent/agente` (through `npx` or from the code) stays in manual mode: it looks for a version, but does not download or install it.
- "Update catalog" (Monday) and "Community showcase" write to `data/` and `catalog/`, and "Publish site" runs after them (`workflow_run` event, also under `SA_AUTOMACAO`); `/app.json` and `/catalog.json` come out of the same build.
- The site installer (`install.sh` and `install.ps1`) reads the same `/app.json` and checks the same sha256.
- The feed accepts Releases of this repository, `Howlks/specialist-gerenciador`, and of its old name `HerbertJulio/specialist-agent` during the owner transition; never `Howlks/specialist-agent`, which is another repository ([PUBLISHING.md](PUBLISHING.md#owner-transition)).
