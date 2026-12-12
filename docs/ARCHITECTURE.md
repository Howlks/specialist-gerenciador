# Architecture

Specialist Agent is a monorepo with npm workspaces. Each part of the product is a package with a single responsibility; the code packages have strict TypeScript and their own tests. The business rules (catalog, dependencies, install plan, whether it runs on the PC) exist only once, in `packages/core`, and are the same on the site, in the manager and in the terminal.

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
├── plugins/          the Claude Code plugin that turns on the MCP connector
├── scripts/          data build, security, curation and publishing
├── skills/           the in-house skills of the catalog, one folder each (`npx skills add ... --skill <id>`)
├── tests/            the tests of the scripts and of the workflows (`npm run test:root`)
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

## Modules

Each of the six modules has an `AGENTS.md` that says what it has, how to check it, what it may import and what to watch out for: [apps/manager](../apps/manager/AGENTS.md), [apps/web](../apps/web/AGENTS.md), [packages/core](../packages/core/AGENTS.md), [packages/cli](../packages/cli/AGENTS.md), [packages/sync](../packages/sync/AGENTS.md) and [packages/brand](../packages/brand/AGENTS.md). The imports between them are tested (`docs/specs/operations/method-gates.md` R1 to R8).

## Commands

| Command | What it does |
|---|---|
| `npm install` | installs everything (once) |
| `npm test` | validates the catalog and runs all the tests |
| `npm run typecheck` | checks the types |
| `npm run cli -- catalog voz` | runs the terminal straight from the code |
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

How the pieces connect, in Mermaid: who talks to whom, the blocks, the one-click install, a profile applied through the controller and a version published. They are in [DIAGRAMS.md](DIAGRAMS.md).
