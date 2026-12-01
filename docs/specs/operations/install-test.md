# Install test

> Status: ready · Area: operations

## What it does

The "Testar a instalação" workflow installs Specialist Agent for real, with the same command as the site, on Windows, Mac and Linux. Then it checks the installed agent and uninstalls it. It runs on every push to `main` and `v3`, on every pull request and before each version.

## Rules

R1. It is a reusable workflow (`workflow_call`). "Validar" calls it on every pull request and on every push to `main` and `v3`. "Lançar versão" calls it only when `scripts/versao.mjs` decides to release (`lancar == 'true'`), on the commit that triggered the workflow. The `ref` input exists, but neither of them passes it.
R2. Matrix of 4 cases, with the same names as before (`<sistema> (Node sistema|proprio)`): Ubuntu with the system Node and `HOME` in a folder with a space and an accent (`José da Conceição`, inside `RUNNER_TEMP`); macOS with a `node` in `~/.nvm/versions/node/v24.0.0/bin` (a link to Node 24) at the front of `PATH`; Windows with Node 18 at the front of `PATH`; Windows with the system Node and `USERPROFILE` in the folder with a space and an accent.
R3. No case uses `SA_NODE_PROPRIO`. The agent's own Node comes from the refusal: the installer does not accept Node 18 (below 20) nor the `node` inside `/.nvm/`, and downloads the official Node.js, as for someone who has no Node. Node 18 and the nvm link are only at the front of `PATH` in the install step. The nvm link is created and enters `PATH` only in that step; Node 18, put there by `setup-node`, stays in the `PATH` of the other steps behind Node 24, so `npm ci`, `npm pack` and the checks run on Node 24.
R4. `SA_NO_NET=1` turns off the agent's network during the test. It stays that way: the agent update has a unit test, not this one.
R5. Builds the package with `npm pack -w specialist-agent` and passes the local file in `SA_PACOTE`. The new home folder is written to `$GITHUB_ENV` by a `bash` step after `npm pack` and before installing (the name is built by Node, letter by letter), and it holds for all the following steps: install, check, `agente status`, `remover` and `--removido`. On Windows, the step also creates in it the Start menu, the Startup folder and the desktop, and points `APPDATA` there: Windows takes these folders from `%USERPROFILE%`, and `GetFolderPath` returns empty for a folder that does not exist, which would skip the shortcuts.
R6. Mac and Linux run `sh apps/web/public/instalar.sh`. Windows runs `instalar.ps1` in PowerShell 5.1. With `SA_SEM_ABRIR=1`, the window does not open. No case uses `SA_SEM_INICIO`: autostart is always created and checked.
R7. `scripts/conferir-agente.mjs` checks, with exit code 1 on any failure:

- `agente.json` has the secret code as text of at least 43 characters; on Mac and Linux, permission 600;
- agent up at the version in `agente/atual.json`, serving the window (`id="root"`) and the manifest;
- header `frame-ancestors 'none'`;
- API without the code: 401; with an `Origin` from another site: 403; with an outside `Host`: 421;
- API with the code: `boot` answers with the installed version and a catalog with more than 50 items;
- the entry code opens the session (302) with an `HttpOnly; SameSite=Strict` cookie and works only once (403 the second time);
- the cookie is not the secret code, does not install without confirmation (403) and does not open a new window (403);
- the agent does not answer on the machine's first 3 external IPv4 addresses;
- these exist: on Windows, the Start menu shortcut, the autostart one (each pointing to a Node and a loader that exist), `bin\specialist-agent.cmd` and the entry in Settings > Apps; on Mac, the app in `~/Applications` with an icon, the LaunchAgent and `~/.local/bin/specialist-agent`; on Linux, the menu `.desktop`, the autostart one and `~/.local/bin/specialist-agent`;
- with `--node=proprio`: `~/.specialist-agent/node` exists, the executable of the agent process (pid from `/saude`) is the Node from there and the terminal command points to it; with `--node=sistema`: `~/.specialist-agent/node` does not exist and the agent process runs outside `~/.specialist-agent`.

R8. Then it runs `agente status` and `agente remover --tudo` through the installed command (on Windows, through `pwsh`) and waits 8 seconds, because on Windows the folder only goes away after the agent closes.
R9. `conferir-agente.mjs --removido` checks that `~/.specialist-agent/agente`, the same files as R7, the uninstall entry (Windows) and port 47821 are gone.
R10. On failure, the agent log is printed.
R11. Permission: `contents: read`. No secrets. 20-minute limit per case.

## Files

- `.github/workflows/testar-instalacao.yml` — workflow; `:24` — matrix; `:76` — home folder with an accent; `:147` — wait before `--removido`
- `scripts/conferir-agente.mjs:26` — shortcut list; `:61` — check after removal; `:74` — checks of the running agent; `:81` — which Node the agent uses
- `apps/web/public/instalar.sh`, `apps/web/public/instalar.ps1` — installers
- `.github/workflows/validar.yml:6` — triggers; `:27` — call
- `.github/workflows/lancar-versao.yml:72` — call before release
- `packages/cli/src/agente/instalacao.ts:241` — `configurar`; `:534` — `remover`

## Tests

- The workflow itself is the test. The installers have no unit test.

## Known failures

- The test always uses the local package (`SA_PACOTE`): the real path, which reads `app.json` from the site and downloads the `.tgz` from the Release checking the sha256, is never exercised. It cannot be served locally without weakening the installer: it only accepts a `https://github.com/...` address (`apps/web/public/instalar.sh:121`, `apps/web/public/instalar.ps1:89`), and the repository is private, so the Release does not download without sign-in.
- `SA_NODE_PROPRIO` is not used by any case: only the refusal of Node (old, or from a version manager) leads to the own Node.
- The folder with an accent is only tested with the system Node: the own Node downloaded to a folder with an accent does not run in any case.
- In "Lançar versão", the tested package is the one from the commit that triggered it, not from the release commit, which is created later by `git pull --rebase` and `versao.mjs --aplicar` (`.github/workflows/lancar-versao.yml:113-117`).
- Only the length of the secret code is checked (`scripts/conferir-agente.mjs:74`): neither format nor entropy.
- Only the first 3 external IPv4 addresses are tested, and no IPv6 (`scripts/conferir-agente.mjs:145-146`).
- On Windows, the desktop shortcut and the `specialist-agent://` links that `configurar` creates (`packages/cli/src/agente/instalacao.ts:269`, `:311`) are not checked on install or on removal (`scripts/conferir-agente.mjs:26`). Neither is the `bin` folder in the user PATH (`packages/cli/src/agente/sistemas.ts:73`, `:91`): the workflow calls the `.cmd` by its full path (`.github/workflows/testar-instalacao.yml:138`).
- After `remover --tudo`, only the removal of `~/.specialist-agent/agente` is checked (`scripts/conferir-agente.mjs:62`); the own Node and the data in `~/.specialist-agent`, which remove deletes (`packages/cli/src/agente/instalacao.ts:578`, `:583`), are not.
- The MCP connector, the context controller and installing a catalog item are not part of this test.
- `npm ci` runs the install scripts of the dependencies (without `--ignore-scripts`).
