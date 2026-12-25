# Specialist Agent manager (Windows, Mac and Linux)

*Em português: [APP.pt-BR.md](APP.pt-BR.md).*

The manager is an AI package manager, in the style of game mod managers. It shows everything installed in Claude Code and on the computer, warns about what has an update, what was discontinued and what is stale, and lets you enable, disable, update and remove with one click.

It has two parts:

- **the local agent**, a small Node.js program that lives in the home folder and is the one that installs, updates and removes things on the computer. It only listens on the local address `127.0.0.1`, port 47821;
- **the window**, made in React, which the agent serves to the browser. It opens in its own Chrome, Edge or Brave window (or in the default browser) and, in Chrome and Edge, can be installed as an app.

There is no store, developer account, signed installer or administrator along the way, and so no security warning shows during the install.

## How to install

| Where | Command |
|---|---|
| Windows (PowerShell) | `irm https://specialistagent.com.br/install.ps1 \| iex` |
| Mac and Linux (Terminal) | `curl -fsSL https://specialistagent.com.br/install.sh \| sh` |
| Anyone who already has Node.js 20 or newer | `npx specialist-agent open` |

The site shows the right command for the visitor's system. The installer (the code is in `apps/web/public`):

1. always uses its own Node.js in `~/.specialist-agent/node`, only for the agent, never the computer's one, which can move or go away and break the shortcuts. It downloads the official Node.js from `nodejs.org/dist/latest-v24.x`, checks it against `SHASUMS256.txt`, and on each run replaces it when a newer one is out. The one exception is Linux with musl (Alpine), where the official Node.js does not run: there it uses the computer's Node.js if it is 20 or newer. An install made before with the computer's Node.js keeps working until the installer runs again;
2. reads the site's `/app.json` (version, package address and sha256), downloads the package from the GitHub Releases (it only accepts an address of this repository) and checks the sha256. The site and the package come from the same repository: the sha256 catches a broken or swapped download, not a compromised repository;
3. keeps the package in `~/.specialist-agent/agent/versions/<versão>` and runs `specialist-agent agent setup`, which creates the shortcut, the autostart and the terminal command;
4. starts the agent and opens the window.

| | Windows | Mac | Linux |
|---|---|---|---|
| Shortcut | Start menu and desktop | `~/Applications/Specialist Agent.app` (shows in Launchpad) | applications menu |
| Starts when you log in | Startup folder | LaunchAgent `br.com.specialistagent.agente` | `~/.config/autostart` |
| `specialist-agent` command in the terminal | `~\.specialist-agent\bin`, added to the user PATH | `~/.local/bin` | `~/.local/bin` |
| Uninstall | **Settings > Apps** or `specialist-agent agent uninstall` | `specialist-agent agent uninstall` | `specialist-agent agent uninstall` |

`uninstall` removes the agent, the shortcuts and the autostart. With `--all-data`, it also deletes the settings and the log, and takes the `specialist-router` skill and the `specialist-agent` connector out of your AIs; without it, those two stay. The skills, plugins and programs the manager installed stay where they are.

## Security

Any program that installs things needs care. The agent follows these rules, and the **Install test** Action checks each one after a real install on Windows, Mac and Linux:

- **Only on the computer.** The server listens on `127.0.0.1`, not on the network. A request with another `Host` (the DNS rebinding trick) gets 421, and a request made by another site (`Origin` and `Sec-Fetch-Site` headers) gets 403.
- **Secret code.** The install creates a 256-bit code in `~/.specialist-agent/agent.json`, which only the user can read (permission 600 on Mac and Linux). Without it, the API answers 401. The window signs in with a single-use code that lasts 2 minutes and becomes an `HttpOnly` and `SameSite=Strict` cookie, derived from the secret code (the cookie cannot be used in its place): the secret code never shows in an address or in the process list. The terminal only sends the code to the process that `agent.json` names (pid), and, with port 47821 taken, the agent starts on one of the next 9 and records the port.
- **Every change confirmed in the window.** Install, update, enable, disable, remove, roll back, accept a marketplace command and restart on the new version only run with the window key, which arrives once in the `#` of the entry URL and goes in the `X-SA-Window` header (it stays in memory and in this address's storage, never in a cookie). Without it, the request becomes a pending plan that the window shows for the user to confirm, and the call answers 403. Only the terminal (the secret code) opens a new window or stops the agent.
- **Closed window.** Strict content policy (CSP), `frame-ancestors 'none'` and `X-Frame-Options: DENY` (it does not open inside another site), plus `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy`.
- **Only what is in the catalog.** The window asks "install this catalog item", never a loose command, and each argument is checked before use. Requests that come from outside (`specialist-agent://` link from the site, MCP connector) only open the plan or the confirmation: nothing is installed, removed or disabled without the user confirming in the window.
- **No administrator.** The agent runs as the user, in the home folder.
- **Checked package.** Install and update only download from this repository's Releases and check the sha256 published by the site. The Release also carries `SHA256SUMS.txt` and the bill of materials (`.sbom.cdx.json`, CycloneDX), and npm receives the same file.

## Screens

| Screen | What it has |
|---|---|
| Instalados (Installed) | Plugins, mods, skills, MCP connectors and programs, with version, status and uses in 30 days. Switch to enable and disable, update, open the folder and remove. |
| Na web (On the web) | Builds the file of each installed skill to upload to Claude.ai, keeps the list of what was taken and builds it again after an update. |
| Descobrir (Discover) | The whole catalog, with filters by category, type and "Roda no meu PC" (Runs on my PC). |
| Packs | The packs split by theme (Terminal and mods, Games, Design, Video, Programming, AI on the PC, Reverse engineering), with the progress of each one and the "Instalar o que falta" (Install what's missing) button. |
| Uso (Usage) | Which skills, plugins, connectors and agents you use most, and what is enabled without use (with the cost in tokens). |
| Fila (Activity) | Each install, update or change with its steps, the live log, cancel, the manual steps and the what's new of each update. |
| Meu PC (My PC) | GPU, memory, what runs well and the tools already on the computer. |
| Ajustes (Settings) | Language (automatic, Portuguese or English), theme, program folder, automatic check, warnings, auto-update and how to uninstall. |

Without the agent running (computer just turned on, agent stopped), the window installed as an app shows how to start it again, instead of an error page.

### How each thing is enabled and disabled

| Type | Disable | Enable | Remove |
|---|---|---|---|
| Plugin and mod | `claude plugin disable` | `claude plugin enable` | `claude plugin uninstall` |
| Skill in `~/.claude/skills` | the folder goes to `~/.specialist-agent/disabled/skills` | the folder comes back | the folder goes to the app's trash |
| MCP connector | the configuration is kept in `~/.specialist-agent/disabled/mcp.json` and leaves Claude Code | the same configuration goes back to `~/.claude.json` | `claude mcp remove`, with a copy of the configuration kept by the app |
| Folder in `~/SpecialistAgent` | (none) | (none) | the folder goes to the app's trash |

What the window or the terminal removes comes back with `specialist-agent remove --undo`, until the app's trash is emptied in Settings.

### How it knows there is an update

- Plugins and mods: updates the marketplaces (`claude plugin marketplace update`) and compares the installed version with the marketplace one. Without a version, it compares the commit.
- Skills and folders that came from GitHub: compares the local commit with the GitHub one (`git ls-remote`).
- Programs installed by npm: the exact version the catalog installs, or `npm outdated -g` when it has none.
- A project archived on GitHub becomes "Descontinuado" (Discontinued). With no changes for more than a year it becomes "Parado" (stale). These two come from the catalog, which the bot updates every week.

### Roll back, skip version and what's new

- **Roll back.** Before each update, the agent keeps the version in use of each item in `~/.specialist-agent/previous-versions.json` (up to 5 per item): the git commit (skills and folders), the npm version, the pip versions of the item's packages and the version of the plugin or program, together with the plan's `SA-` code. The **Voltar versão** (Roll back) button (in the item drawer) and the `specialist-agent rollback <id>` command show which version it goes to; the rollback only runs after you confirm, in the window or in the terminal. Skills and folders go back with `git reset --keep <commit>` (it refuses if there is a local change, nothing is deleted), npm programs with `npm install -g pacote@versão`, pip packages with the kept versions. Plugins and system programs have no way to pin a version: the manager opens the version's page on GitHub for you to download.
- **Skip a version.** In the drawer of an item with an update, **Ignorar a versão X** (Ignore version X) hides the warning until a version different from X comes out. **Voltar a avisar** (Notify me again) undoes it.
- **What's new.** In the drawer and in each update in the **Fila** (Activity), **O que mudou** (What changed) fetches the Release notes on GitHub (tag `v<versão>`, then `<versão>`) only when you open it. For items that update by commit, the compare link shows (`/compare/<antes>...<depois>`). The notes show as plain text.

### Agent self-update

The agent reads the site's `/app.json` 30 seconds after it starts and every 6 hours. With a new version, it downloads the package from the Release, checks the sha256 and keeps it next to the version in use. With **Atualizar sozinho** (Update automatically) on (the default), the switch happens as soon as nobody is using it: no window open and nothing in the queue. With the window open, **Reiniciar e atualizar** (Restart and update) shows. The window reloads by itself on the new version.

The previous version stays kept. If the new one does not even open, the loader (`~/.specialist-agent/agent/start.mjs`) goes back to the previous one. When running without installing (from the code, or through `npx` with `SA_NO_INSTALL`), the window only warns and shows how to update.

### Skill usage

The manager reads the history that Claude Code itself keeps on the computer (`~/.claude/projects`) and counts the skills, commands, agents and connectors used per day. It only reads what is new since the last time and keeps the summary in `~/.specialist-agent/usage.json`. Nothing leaves the computer.

## On the web (Claude.ai and Claude Code on the web)

Claude.ai has no API for another app to install, list or remove skills, plugins or connectors in the user's account. So the path is this:

- The manager builds one `.zip` per skill (the folder with `SKILL.md`, without `.git` or `node_modules`) in the `~/SpecialistAgent/Para a web` folder. For a plugin, it builds one `.zip` for each skill inside it.
- The user uploads it once in Claude.ai, in **Customize › Skills › +**, with code execution on. It works on all plans.
- The skill uploaded to Claude.ai also works in Claude Code sessions on the web.
- To remove it, the user removes it in Claude.ai and clicks **Tirar da lista** (Remove from list) in the manager. After an update, **Enviar de novo** (Send again) and upload the new file.
- Commands, agents and connectors of a plugin do not go by file. Connectors are added in Claude.ai in **Customize › Connectors**. In Claude Code on the web, the repository can carry the skills in `.claude/skills` and the connectors in `.mcp.json`; plugins declared in the repository are not installed by themselves in the cloud.
- Teams (Team and Enterprise) have one more path: the organization owner syncs a plugin marketplace from GitHub (private repository) and chooses what is available or installed for everyone.

The list of what was taken lives in `~/.specialist-agent/web.json`.

## Site links

The site never talks to the agent. The **Instalar com um clique** (Install in one click) and **Remover** (Remove) buttons open a `specialist-agent://` link, which the system hands to the agent:

| Link | What it opens in the manager |
|---|---|
| `specialist-agent://install?ids=superpowers,context7` | the install plan |
| `specialist-agent://install?ids=combo%3Aia-local` | the plan of the whole pack |
| `specialist-agent://install?ids=SA-...` | the plan of a large setup built on the site |
| `specialist-agent://remove?ids=ollama` | the remove confirmation |
| `specialist-agent://disable?ids=context7` | the disable confirmation |

- **Only for the user.** `agent setup` (which the installers call) registers the link in the user's account: `HKCU\Software\Classes\specialist-agent` on Windows, a small app with `CFBundleURLTypes` inside `~/.specialist-agent/agent` on Mac (made with the system's own `osacompile`) and `~/.local/share/applications/specialist-agent-link.desktop` with `x-scheme-handler/specialist-agent` on Linux. Nothing goes to the whole computer. To skip registering: `specialist-agent agent setup --no-protocol`. `agent uninstall` removes the registration.
- **Older agents.** Version 3.2.0 knows these actions only by their Portuguese names, so it does not open the site's links: update or reinstall it.
- **Allowlist.** The `specialist-agent link <link>` command only accepts the three actions, the `ids` parameter and targets that exist in the catalog (`id`, `combo:<id>` or an `SA-` code). Anything extra (another parameter, user, port, `#`, an extra argument or a flag) refuses the whole link.
- **Always with confirmation.** The link starts the agent, if it is stopped, and opens the window on the plan or the confirmation. Nothing is installed, removed or disabled before the user's click.
- **Without the link.** If the page does not lose focus right after the click (old agent or not installed), the site shows the usual path: `http://127.0.0.1:47821/?install=...` (or `?code=SA-...`, `?remove=...`, `?disable=...`) and how to install. Like the link actions, these addresses still carry the Portuguese parameter names until most installs have updated; every window reads both. On Windows, the Node terminal may flash for a moment when the link opens.

## Ask Claude directly (MCP connector)

The CLI has an MCP connector. Enabled in Claude Code, Claude itself searches the catalog, shows the packs, checks the PC and sends the request to the agent, which opens the manager with the plan and asks for confirmation.

```bash
claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp
```

On Windows, without WSL, Claude Code starts `npx` through `cmd /c`:

```bash
claude mcp add --scope user specialist-agent -- cmd /c npx -y specialist-agent mcp
```

Add `--compact` at the end for short tool descriptions and responses (fewer tokens).

It can also be enabled through the Claude Code plugin format: the repository carries a marketplace (`.claude-plugin/marketplace.json`) with the `specialist-agent` plugin (`plugins/specialist-agent`), which enables the same connector.

```text
/plugin marketplace add Howlks/specialist-gerenciador
/plugin install specialist-agent@specialist-agent
```

To test straight from the code, before a release: `claude mcp add --scope user specialist-agent -- node /caminho/do/projeto/packages/cli/src/main.ts mcp`.

## Agent commands

| Command | What it does |
|---|---|
| `specialist-agent open [items]` | starts the agent, if needed, and opens the manager (with items, it opens their plan) |
| `specialist-agent agent status` | shows whether it is running, the version and where the log is |
| `specialist-agent agent start [--background]` | starts the agent in the terminal or in the background |
| `specialist-agent agent stop` | stops the agent |
| `specialist-agent agent setup` | creates the shortcuts, the autostart and the `specialist-agent://` links again (`--no-autostart`, `--no-desktop`, `--no-protocol`) |
| `specialist-agent rollback <id>` | shows the version from before the last update, asks and goes back to it |
| `specialist-agent list` | what each AI has installed, the version and what has an update |
| `specialist-agent update [items]` | shows what a newer version changes, asks and updates |
| `specialist-agent remove <items>` | takes items out of any AI and keeps a copy; `remove --undo` brings them back |
| `specialist-agent link <link>` | what the system runs on a `specialist-agent://` link from the site: checks it, starts the agent and opens the plan |
| `specialist-agent agent uninstall [--all-data]` | uninstalls |

The terminal speaks the computer's language: Portuguese or English. `--lang pt` or `--lang en` on any command changes it for that run, and the `SA_LANG` variable changes it for good.

## Run on your computer

It needs Node.js 24 (or 22.22 and later). Everything from the project root:

```bash
npm install
npm run app                 # builds the package and opens the manager from the code, without installing anything
npm run app -- --install    # really installs, as npx does the first time
npm run app:preview         # the window in a single HTML file, with sample data
```

If an installed agent is already running, that one answers: stop it first with `specialist-agent agent stop`. Inside `apps/manager`:

```bash
npm test               # agent and screen tests
npm run typecheck      # checks the types
npm run demo           # the window with sample data, at http://localhost:5199
```

The code lives in `src/agent` (the agent: local server, install, scan, update, account), `src/interface` (the React screens, split by feature, and the PWA) and `src/shared` (the API types between the two parts, in `src/shared/api.ts`). The npm package (`packages/cli`) bundles the terminal, the agent and the window into a single file, with `npm run build -w specialist-agent`.

## Release versions (automatic)

There is nothing to do. With each new feature that reaches the product branch, the **Release** Action:

1. picks the next number from the commits (`feat` goes from 3.1.0 to 3.2.0, `fix` from 3.1.0 to 3.1.1) and runs the tests;
2. really installs through the site command on Windows (with and without a Node.js on the computer, which it must not use), on Mac and on Linux, checks the security rules and uninstalls. If something fails, the version does not go out;
3. builds the package (`specialist-agent-<versão>.tgz`), writes the version and the sha256 to `data/config.json` and creates the Release `v3.x.y` with the package and `SHA256SUMS.txt`;
4. publishes the same file to npm;
5. publishes the site, which starts sending new installs, and the agents already installed, to the new version.

To force a version, open **Actions > Release > Run workflow** and choose the type. Zero cost, because the repository is public.

## Support and affiliates inside the manager

The agent reads the site's `/app.json` (generated by the build from `data/config.json`) when it starts and every 6 hours. From there come:

- **Cloud affiliate:** shows in "Meu PC" (My PC) and in the details of a program that does not run on the computer, always with the affiliate link warning.
- **Support:** the "Apoiar" (Support) link in the sidebar goes to the site's [Support](https://specialistagent.com.br/support) page, with Pix and GitHub Sponsors.

The manager shows no ads and no paid sponsorship. An empty field in the config keeps the space hidden. Nothing changes the order, the stars or the suggestions.

## Where the data lives

| Folder | What it has |
|---|---|
| `~/.specialist-agent/agent/` | the agent: `start.mjs` (the loader), `current.json` (version in use and the previous one) and `versions/` |
| `~/.specialist-agent/agent.json` | the agent's port and secret code (only the user can read it) |
| `~/.specialist-agent/logs/agent.log` | the agent's log, one JSON line per event, with no secret code or personal data |
| `~/.specialist-agent/node/` | the official Node.js the agent runs on (not on Linux with musl, which uses the computer's one) |
| `~/.specialist-agent/` | also: settings, registry of what was installed, update status, usage index, disabled skills and connectors |
| `~/SpecialistAgent/` | programs and models installed by the manager (can be changed in Settings) |
