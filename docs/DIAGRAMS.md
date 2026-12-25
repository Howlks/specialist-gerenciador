# Diagrams

The diagrams are Mermaid and GitHub draws them directly. The behavior of each piece is in the specs in [specs/](specs/README.md); here only how the pieces connect shows. The code map is in [ARCHITECTURE.md](ARCHITECTURE.md). The file, route and variable names were checked against the code.

## Context

Who talks to whom. The site only opens a link; the one that touches the computer is the local agent, and only after the confirmation in the window.

```mermaid
flowchart LR
    pessoa(["User"])

    subgraph pc["User's computer"]
        ger["Local manager<br/>agent on 127.0.0.1:47821<br/>and React window (PWA)"]
        cli["specialist-agent CLI<br/>terminal, link command<br/>and MCP connector"]
        ias["Managed AIs<br/>Claude Code, Cursor, Codex and 5 more<br/>(configuration files on disk)"]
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

## Blocks

What exists in the repository and who depends on whom. Solid arrows are imports or generation; dashed ones are runtime conversation.

```mermaid
flowchart TB
    subgraph fontes["Data sources and outputs"]
        data["data/<br/>catalogo, estatisticas, seguranca,<br/>config, comunidade, cursos, manutencao"]
        catalog["catalog/ (generated)<br/>catalog.json, app.json,<br/>courses.json, npm.json,<br/>repo.json, community.json,<br/>newsletter.json"]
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
- The context controller is the `specialist-context` package ([Howlks/specialist-agent](https://github.com/Howlks/specialist-agent)), pinned to an exact version. Its eight adapters (Claude Code, Cursor, Codex, Antigravity, VS Code, Gemini CLI, Windsurf and OpenCode) implement the same `Adapter` interface. `packages/core/src/node/context-controller.ts` only wires it to the manager: the `specialist-router` router, the `specialist-agent` connector and Portuguese messages. The CLI bundles the package into its `.tgz`, so it is not a runtime dependency.
- The library backup in Drive: `packages/core/src/backup/` holds the secret detector and the copy rules (pure), `packages/core/src/node/drive-backup.ts` builds and restores a copy through the library's export and import, `packages/sync/src/drive.ts` (`createBackupStore`) talks to the app's Drive folder and `apps/manager/src/agent/account/backup.ts` wires them to the signed-in account (`docs/specs/manager/drive-backup-and-export.md`).

## Install an item from the site in one click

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
    S->>S: builds the install link, specialist-agent://...?ids=...<br/>(a pack becomes combo:id, above 30 ids it becomes an SA- code)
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
    C->>A: POST /api/entry (Bearer with the secret code from agent.json)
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

## Apply a profile through the controller in Claude Code, Cursor and Codex

`specialist-agent profile <nome> --ai all` enables what the task uses and stashes the rest in the library (`~/.specialist-agent/library`), without deleting anything. The MCP connector shows the same for a single AI, through the `activate_profile` tool, and returns the command the user runs.

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant T as Terminal (CLI profile)
    participant K as Controller (specialist-context, wired in core/node/context-controller)
    participant B as Library (manifest.json)
    participant CC as Claude Code (~/.claude, ~/.claude.json)
    participant CU as Cursor (~/.cursor)
    participant CX as Codex (~/.codex)

    P->>T: specialist-agent profile video --ai all
    T->>K: openController with home, current folder and catalog
    K->>K: present() keeps the AIs whose folder exists
    Note over K: default profiles in the code + the user's profiles.json<br/>an item enters by include, catalogItems, tags or words
    K-->>T: the simulation in each AI
    T-->>P: shows what would change and asks [s/N]<br/>(for one AI, an open window that shows it asks instead)
    P->>T: yes (any other answer, or no terminal: nothing changes)
    T->>K: works the change out again and applies it

    K->>CC: inventory(): skills, agents, commands, plugins, connectors
    K->>K: profilePlan: enable (is in the library and matches)<br/>stash (enabled, does not match, costs more than 0)
    K->>B: setProfile(claude): ativo, antes, em
    K->>B: records the item before touching it
    K->>CC: moves skills, agents and commands to the library
    K->>CC: removes mcpServers.nome from ~/.claude.json and keeps the value
    K->>CC: enabledPlugins[id] = false in settings.json
    K->>CC: ensures the router (specialist-router skill) and the specialist-agent connector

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
        T->>K: applyProfile, simulated, only on the AI of clientInfo.name
        K-->>CC: enabled, stashed, savings, restart, command
    end
```

- Each write uses a temporary file and a rename; the record in the manifest comes before the change and is removed if the change fails (the library's `library.ts`).
- The AI comes from `--ai` (default: Claude Code, or the first one present). In MCP it comes from the `clientInfo.name` of `initialize`, and `activate_profile` never changes the disk: it returns what would change and the terminal command ([MCP connector](specs/core/mcp-connector.md), R9).
- Cursor also reads `~/.claude/skills` and `~/.codex/skills`, but only as read-only: what lives there is not stashed by it.

## Publish a version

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
    AV->>AV: link-agent-release.mjs writes app.version and app.agent (url and sha256) to data/config.json
    AV->>AV: chore(release) commit, vX.Y.Z tag and push to the branch
    AV->>RE: creates the Release with the .tgz and SHA256SUMS.txt
    par npm job (only with SA_NPM=ligado)
        AV->>RE: downloads the .tgz and SHA256SUMS.txt
        AV->>AV: sha256sum -c
        AV->>NPM: npm publish of the same file (OIDC and provenance)<br/>skips if the version already exists
    and site job
        AV->>PS: calls publicar-site.yml, which builds the branch
        PS->>PS: npm ci and npm run build<br/>(data.mjs generates catalog/app.json from the config, Next exports, maintenance.mjs)
        PS->>GP: deploy of apps/web/out with clean
        GP-->>PS: /app.json now carries the new version, the sha256 and the Release URL
    end

    loop 30 s after starting and every 6 hours
        AG->>GP: GET /app.json
    end
    AG->>AG: feed version greater than the current one and allowed Release URL
    AG->>RE: downloads the .tgz (10 min limit)
    AG->>AG: checks the feed's sha256, extracts into versions/v.downloading<br/>and requires package/dist/specialist-agent.mjs
    AG->>AG: renames to versions/v and state ready
    alt Atualizar sozinho (Update automatically) on, no window open and empty queue
        AG->>AG: writes current.json (version and previous) and restarts through start.mjs
    else window open
        AG-->>D: "Reiniciar e atualizar" (Restart and update) banner (updateInstall asks for the window key)
    end
    AG->>AG: if the import of the new version fails, the loader goes back to the previous one<br/>on start it keeps only the version in use and the previous one
```

- The agent running from outside `~/.specialist-agent/agent` (through `npx` or from the code) stays in manual mode: it looks for a version, but does not download or install it.
- "Update catalog" (Monday) and "Community showcase" write to `data/` and `catalog/`, and "Publish site" runs after them (`workflow_run` event, also under `SA_AUTOMACAO`); `/app.json` and `/catalog.json` come out of the same build.
- The site installer (`install.sh` and `install.ps1`) reads the same `/app.json` and checks the same sha256.
- The feed accepts Releases of this repository, `Howlks/specialist-gerenciador`, and of its old name `HerbertJulio/specialist-agent` during the owner transition; never `Howlks/specialist-agent`, which is another repository ([PUBLISHING.md](PUBLISHING.md#owner-transition)).
