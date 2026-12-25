<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="packages/brand/logos/logo-full-dark-animated.svg"><img src="packages/brand/logos/logo-full-animated.svg" alt="Specialist Agent" width="360"></picture></p>

<p align="center"><b>The package manager for AI coding agents.</b><br>
Install, update, enable and disable skills, plugins, MCP servers, mods and AI apps for Claude Code, Cursor, Codex and 5 more AI agents in one place.</p>

<p align="center">
<a href="https://www.npmjs.com/package/specialist-agent"><img src="https://img.shields.io/npm/v/specialist-agent?label=npm" alt="npm version"></a>
<a href="https://github.com/Howlks/specialist-gerenciador/actions/workflows/validar.yml"><img src="https://github.com/Howlks/specialist-gerenciador/actions/workflows/validar.yml/badge.svg?branch=v3" alt="Validate"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="Code: MIT"></a>
<a href="LICENSE-CONTENT.md"><img src="https://img.shields.io/badge/catalog-CC%20BY%204.0-lightgrey" alt="Catalog: CC BY 4.0"></a>
</p>

---

**The problem:** skills, plugins and MCP servers for AI coding agents are spread over hundreds of GitHub repositories, each with its own install steps, and nothing tells you what you have installed, what is out of date, what is safe or what your agent loads into every session.

Specialist Agent is a free, open source package manager that fixes this, for Windows, Mac and Linux:

- **Find**: a curated catalog of well-known GitHub projects and ready-made packs, each with its stars, license, last update and a security check.
- **Install**: one click on the site or one command in the terminal, for Claude Code, Cursor, Codex, Antigravity, VS Code, Gemini CLI, Windsurf and OpenCode ([what works in each](#which-ais-it-works-with)).
- **Manage**: one local screen shows what is installed and what has an update; enable, disable, update, roll back or remove with a switch.
- **Check your PC**: what runs well, what runs at the limit and what does not run, and a risk warning before advanced tools.
- **Keep the context lean**: `specialist-agent context` shows what each agent loads every session and its token cost.

Site and manager in Portuguese and English, with automatic switching.

*Em português: [README.pt-BR.md](README.pt-BR.md).*

## Install

One command, the same way Claude Code is installed. No store, no administrator and no security warning.

| Where | Command |
|---|---|
| Windows (PowerShell) | `irm https://specialistagent.com.br/install.ps1 \| iex` |
| Mac and Linux (Terminal) | `curl -fsSL https://specialistagent.com.br/install.sh \| sh` |
| Already have Node.js | `npx specialist-agent open` |

The installer puts a small agent in your home folder, creates the shortcut and opens the manager in the browser, in its own window (in Chrome and Edge it can be installed as an app). The installers' code is in [apps/web/public](apps/web/public). To uninstall: `specialist-agent agent uninstall`.

**Check the download (optional).** From the first signed release on, each package in the [Releases](https://github.com/Howlks/specialist-gerenciador/releases) carries a build provenance attestation: a public record that the file came out of this repository's release workflow. With the [GitHub CLI](https://cli.github.com):

```
gh attestation verify specialist-agent-<version>.tgz --repo Howlks/specialist-gerenciador
```

A Release without a `.tgz.sigstore.json` file is from before the signatures: compare the sha256 with its `SHA256SUMS.txt`. When it updates itself, the agent makes both checks on its own and refuses a version without a signature. The installers check only the sha256.

<p align="center"><img src="docs/screenshots/en-1-installed.png" alt="The manager's Installed screen: plugins, mods, skills, connectors and programs with version, status and uses" width="760"></p>

## Which AIs it works with

| AI | Skills | MCP connectors | Plugins, mods and agents |
|---|---|---|---|
| Claude Code | Yes | Yes | Yes |
| Cursor | Yes | Yes | No |
| Codex | Yes | Yes, except SSE ones | No |
| Antigravity | Yes | Yes, except SSE ones | No |
| VS Code (Copilot) | Yes | Yes | No |
| Gemini CLI | Yes | Yes | No |
| Windsurf (Devin Desktop) | Yes | Yes | No |
| OpenCode | Yes | Yes, except SSE ones | No |

"Yes" means install, enable, disable and remove, from the manager or with `--ai` in the terminal. A few catalog items have no install steps outside Claude Code, and the plan says so before anything runs. Except in Antigravity, a catalog skill installed for an AI other than Claude Code goes to `~/.agents/skills`, a folder several AIs read: it then shows in each of them that is on the computer. Plugins, mods and agents install only in Claude Code. In Antigravity, skills go to the folder its documentation names, but the program itself has not confirmed yet that it reads them.

## What it has

- **Manager**: shows what is installed, what has an update and what is stale, enables and disables skills, plugins, mods and connectors with a switch, shows what you use most and updates itself. See [docs/APP.md](docs/APP.md).
- **Secure by default**: the agent only listens on the computer itself (`127.0.0.1`), requires a secret code created at install time, refuses requests from other sites and only installs what is in the catalog, after your confirmation. Each version is really installed on Windows, Mac and Linux before it goes out.
- **Google account**: what you pick on the site shows up in the manager, and what the manager installed shows up on the site. The data lives in the user's own Google Drive, with no server of ours. See [docs/ACCOUNT.md](docs/ACCOUNT.md).
- **196 projects** with stars, contributors, license and update date from GitHub, and **43 ready-made packs** by theme: Terminal and mods, Games, Design, Video and voice, Programming, AI on the PC and Reverse engineering (marked as advanced use, with a risk warning before installing).
- **PC check**: says what runs well, what runs at the limit and what does not run.
- **Filters**: type, which AI it works with (the eight above, Claude in the browser, ChatGPT), what it is for, system, whether it runs on your PC (memory, GPU and disk), GPU, license, stars, update, security, video or preview, language, size, internet, account or key, and what is already installed. Each value shows how many remain, the search tolerates typos and the filter stays in the link, the same on the site and in the manager. What the catalog does not state shows as "não informado" (not stated).
- **Terminal and MCP connector**: `npx specialist-agent` also installs from the terminal and connects the catalog to your AI.
- **Teams**: your own private catalog next to the public one, and a policy of allowed, forbidden and required items, checked in CI. See [docs/TEAMS.md](docs/TEAMS.md).
- **Community showcase**: packs sent as an issue and approved by curation show up on the site.
- **Community tips**: a short tip about an item, sent as an issue and approved by curation, shows on the item in the site and in the manager.
- **Security analysis**: 8 automatic checks per project, shown on the site and in the manager.
- **Zero cost**: site on GitHub Pages, bots, install tests and packages on GitHub Actions, sign-in data in each user's Drive.

## Context: only what the task uses

Each installed skill, agent, command, plugin and MCP connector puts its description (and the tool schemas) in every conversation, even when the task does not use it. Specialist Agent shows this cost and stashes what is not needed, in the eight AIs above:

| Command | What it does |
|---|---|
| `specialist-agent context` | a table per AI with the token cost of each item and the always-loaded total, and where to save; `--measure` starts the MCP connectors and measures the real tools; `--tools <connector>` shows each tool of one |
| `specialist-agent list`, `update`, `remove` | what each AI has installed and what has a newer version; the update shows what changes first, and `rollback` goes back; a removal keeps a copy, and `remove --undo` brings it back |
| `specialist-agent library store <item>` | moves the item to `~/.specialist-agent/library` with a manifest (nothing is deleted); `library return` puts it back as it was |
| `specialist-agent profile video` | enables only what is for video and stashes the rest (`video`, `web`, `data`, `games`, `dev`... come from the catalog themes); `profile --restore` goes back to how it was |
| `specialist-agent project` | compares the project's `specialist.json` (the catalog skills, plugins, mods and connectors it uses, with the commit of what comes from a repository) with Claude Code: what is missing, extra or at another commit; installs what is missing after a yes; `--check` checks only the file, for CI; `--write` builds the file from what Claude Code has |
| `specialist-agent report` | the security report of what the AIs have installed: the seal of each catalog item, what is at risk, what is outside the catalog (not read), plain-text secrets, connectors over `http:` or without a pinned version, and Claude Code's hooks and permission rules (`bypassPermissions` and broad rules marked); it only reads, prints no secret value or home folder, and exits with 2 on a risk; `--file` writes Markdown, `--json` prints JSON. The manager has the same report on the Installed screen |

With something stashed, a one-line router (a skill) and the MCP connector with `--compact` come in. The AI calls `find_skills` with the task (local ranking, no network and no model), `load_skill` to read only the instructions it will use and `activate_profile` or `restore_profile` to see what a profile, or going back, would change: you run the command and confirm. Only the user's items change: Claude Code (`~/.claude/skills`, `agents`, `commands`, `enabledPlugins` and the connectors in `~/.claude.json`), Cursor (`~/.cursor/skills` and `~/.cursor/mcp.json`) and Codex (`~/.agents/skills` and `enabled = false` in `~/.codex/config.toml`), and in the other five their own skills folder and connector file. What belongs to the project only shows in the count.

## How it is organized

Monorepo with npm workspaces, TypeScript everywhere and the business rules in a single package. Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
apps/web/          the site (Next.js, static export to GitHub Pages) and the installers
apps/manager/      the local agent (Node, on 127.0.0.1) and the manager window (React, PWA)
packages/core/     shared rules: catalog, SA- codes, dependencies, install plan, PC
packages/sync/     sign-in with Google and the profile in the user's own Drive
packages/cli/      the specialist-agent npm package (terminal, agent, window and MCP connector)
packages/brand/    colors, fonts and logos
data/              catalog, curation and configuration (edited by hand)
catalog/           the generated public catalog
scripts/           data, security, curation, versioning and publishing
docs/              architecture, manager, account, publishing and curation
```

## Run on your computer

It needs [Node.js](https://nodejs.org) 24 (or 22.22 and later).

```bash
npm install
npm run dev
```

Open http://localhost:4321. To stop, press Ctrl+C.

| Command | What it does |
|---|---|
| `npm run dev` | site in development mode |
| `npm run build` | builds the data and the exported site in `apps/web/out` |
| `npm run serve` | serves `apps/web/out` as on GitHub Pages |
| `npm run app` | opens the manager straight from the code, without installing |
| `npm run cli -- catalog voice` | uses the terminal straight from the code |
| `npm test` | validates the catalog and runs all the tests |
| `npm run typecheck` | checks the types of all packages |
| `npm run update-stats` | fetches stars and dates from GitHub (needs `GITHUB_TOKEN`) |
| `npm run discover` | lists popular projects that are not in the catalog yet |

## Zero-cost automation

The Actions that publish, release a version or write to the repository stay off until the variable `SA_AUTOMACAO=ligada` exists in the repository; npm also needs `SA_NPM=ligado`. Details in [docs/PUBLISHING.md](docs/PUBLISHING.md#automation-stays-off-until-you-turn-it-on).

| When (with the automation on) | What happens |
|---|---|
| With each new feature | The **Release** Action picks the next number from the commits, runs the tests, really installs on Windows, Mac and Linux, creates the Release with the agent package, publishes the same package to npm and updates the site. Installed managers update themselves. |
| With each push | **Validate** runs the tests, checks the types and tests the install on the three systems. **Publish site** publishes the site when it or the data changes. |
| Every Monday | **Update catalog** fetches stars, contributors, license and dates. |
| Every day | **Security check** looks for changes in each project and checks again the ones that changed. |
| Every Monday | **Numbers dashboard** adds the week's public numbers (downloads, stars, issues, packs) to `data/numbers.json`. |
| Every Thursday | **Discover projects** opens an issue with popular projects for curation to review. Nothing gets in by itself. |
| Every Friday | **Weekly newsletter** writes the draft of the week's newsletter to `data/newsletter/`. A person reviews and publishes it. |
| First day of each quarter | **Ecosystem report** counts the quarter that ended into `data/ecosystem-reports.json`. A person reviews and publishes it. |
| When a pack issue changes | **Community showcase** builds the list with the approved packs. |
| When a tip issue changes | **Community tips** builds the list with the approved tips. |
| When an author claims an item | **Author claim · Pedido de autoria** checks the proof and comments; curation approves. |

How to publish and what to set up once: [docs/PUBLISHING.md](docs/PUBLISHING.md).

## How the project sustains itself

Specialist Agent is free and has no ads. It is funded by donations (Pix and GitHub Sponsors, on the [Support](https://specialistagent.com.br/support?lang=en) page) and, when there are any, by labeled affiliate links, which never change the order, the stars or the filters of the catalog. Everything is on the [transparency](https://specialistagent.com.br/transparency) page.

Specialist Agent is a personal project kept by Herbert Vicente Cotta Julio, a private individual. Howlks is the name of its GitHub organization, not a company: donations are gifts to that person and buy nothing in return. The code is provided as is, under the [MIT license](LICENSE), and the catalog projects belong to their authors (see the [terms](https://specialistagent.com.br/terms)).

## Seal for your project

A project in the catalog can put the seal in its README. It leads to the project's page on the site, where one click opens the manager with the plan (nothing is installed without confirmation). Generate the snippet for your project at [specialistagent.com.br/badge](https://specialistagent.com.br/badge?lang=en):

[![Install with Specialist Agent](https://specialistagent.com.br/badge/install.svg)](https://specialistagent.com.br/explore?item=superpowers)

```markdown
[![Install with Specialist Agent](https://specialistagent.com.br/badge/install.svg)](https://specialistagent.com.br/explore?item=<project id>)
```

The Portuguese seal is `https://specialistagent.com.br/badge/install-pt.svg` ("Instalar com Specialist Agent").

## Community

- Questions, ideas and setups: [Discussions](https://github.com/Howlks/specialist-gerenciador/discussions).
- Suggest a project, send a pack or report a bug: [issues](https://github.com/Howlks/specialist-gerenciador/issues/new/choose).
- How to contribute and the curation rules: [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/CURATION.md](docs/CURATION.md). Code of conduct: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Security flaw: never in a public issue. See [SECURITY.md](SECURITY.md).
- Contact: hello@howlks.com.

## Support

Pix and GitHub Sponsors on the [Support](https://specialistagent.com.br/support?lang=en) page. Starring the repository and sending your setup to the showcase also help.

## Disclaimer

Specialist Agent is not the owner, author or maintainer of the listed projects. Each project belongs to its authors and follows its own license. Specialist Agent is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

## License

The code uses the [MIT](LICENSE) license. The catalog and the documentation use [CC BY 4.0](LICENSE-CONTENT.md). The Specialist Agent name and logos are not licensed ([BRAND.md](BRAND.md)). The fonts in `packages/brand/fonts` use the SIL Open Font License 1.1.
