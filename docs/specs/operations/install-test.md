# Install test

> Status: ready · Area: operations

## What it does

The "Install test" workflow installs Specialist Agent for real, with the same command as the site, on Windows, Mac and Linux. Then it checks the installed agent and uninstalls it. It runs on every push to `main` and `v3`, on every pull request and before each version. It does not cover the MCP connector, the context controller or installing a catalog item: they need the network (R4) or have their own tests (`core/mcp-connector.md`, `core/install-plan.md`).

## Rules

R1. It is a reusable workflow (`workflow_call`). "Validate" calls it on every pull request and on every push to `main` and `v3`. "Release" calls it only when `scripts/version.mjs` decides to release (`lancar == 'true'`), on the commit that triggered the workflow, with the input `pacote`: the name of the run artifact with the `.tgz` the release ships and its `SHA256SUMS.txt`. It checks out the commit of the calling run; the unused `ref` input was removed (CodeQL took a checkout from an input named `ref` for an untrusted one).
R2. Matrix of 4 cases, named "<os> (system Node · Node do sistema)" or "<os> (own Node · Node próprio)" (`github-surfaces.md` R8; no check is required by the ruleset), with the matrix values `sistema` and `proprio` kept for `check-agent.mjs --node`: Ubuntu with a usable system Node (Node 24 from `setup-node`) and `HOME` in a folder with a space and an accent (`José da Conceição`, inside `RUNNER_TEMP`); macOS with a `node` in `~/.nvm/versions/node/v24.0.0/bin` (a link to Node 24) at the front of `PATH`; Windows with Node 18 at the front of `PATH` and `USERPROFILE` in the folder with a space and an accent, so the own Node is downloaded into it (the most common real user: an account with an accent and no usable Node); Windows with a usable system Node and `USERPROFILE` in the folder with a space and an accent. The installer always downloads its own Node (`site/installers.md` R3): "proprio" puts an unusable or moving Node in front of `PATH`, "sistema" a usable one that must not be used.
R3. No case uses `SA_NODE_PROPRIO` (no longer read). In every case the installer ignores the Node on `PATH` (Node 18, the `node` inside `/.nvm/` or the usable Node 24) and downloads the official Node.js. Node 18 and the nvm link are only at the front of `PATH` in the install step. The nvm link is created and enters `PATH` only in that step; Node 18, put there by `setup-node`, stays in the `PATH` of the other steps behind Node 24, so `npm ci`, `npm pack` and the checks run on Node 24.
R4. `SA_NO_NET=1` turns off the agent's network during the test. It stays that way: the agent update has a unit test, not this one.
R5. Without `pacote`, builds the package with `npm pack -w specialist-agent`; with `pacote`, downloads the artifact and checks the sha256 of each file against `SHA256SUMS.txt` (with Node, the same on the three systems) instead of packing. It passes the local file in `SA_PACKAGE`. The new home folder is written to `$GITHUB_ENV` by a `bash` step after `npm pack` and before installing (the name is built by Node, letter by letter), and it holds for all the following steps: install, check, `agent status`, `remover` and `--removido`. On Windows, the step also creates in it the Start menu, the Startup folder and the desktop, and points `APPDATA` there: Windows takes these folders from `%USERPROFILE%`, and `GetFolderPath` returns empty for a folder that does not exist, which would skip the shortcuts.
R6. Mac and Linux run `sh apps/web/public/install.sh`. Windows runs `install.ps1` in PowerShell 5.1. With `SA_NO_OPEN=1`, the window does not open. No case uses `SA_NO_START`: autostart is always created and checked.
R7. `scripts/check-agent.mjs` checks, with exit code 1 on any failure:

- `agent.json` has the secret code as text of at least 43 characters (the code comes from `randomBytes(32)` in base64url; one sample cannot show entropy, so only the length is checked); on Mac and Linux, permission 600;
- agent up at the version in `agent/current.json`, serving the window (`id="root"`) and the manifest;
- header `frame-ancestors 'none'`;
- API without the code: 401; with an `Origin` from another site: 403; with an outside `Host`: 421;
- API with the code: `boot` answers with the installed version and a catalog with more than 50 items;
- the entry code opens the session (302) with an `HttpOnly; SameSite=Strict` cookie and works only once (403 the second time);
- the cookie is not the secret code, does not install without confirmation (403) and does not open a new window (403);
- the agent does not answer on the machine's first 3 external IPv4 addresses (the server binds only to `127.0.0.1`, so a sample of 3 IPv4 addresses is enough and IPv6 is not tried);
- `agent/preferences.json` exists, and these exist: on Windows, the Start menu shortcut, the autostart one and, with `desktop` (the installer default), the desktop one (each pointing to a Node and a loader that exist; the desktop folder comes from `GetFolderPath`, as `configure` takes it), `bin\specialist-agent.cmd`, the entry in Settings > Apps, `<home>\.specialist-agent\bin` in the user `PATH` (`HKCU\Environment`) and, with `protocol`, the `HKCU\Software\Classes\specialist-agent` key with the `link "%1"` command; on Mac, the app in `~/Applications` with an icon, the LaunchAgent, `~/.local/bin/specialist-agent` and, with `protocol`, the app that receives the links (`agent/Specialist Agent Link.app`); on Linux, the menu `.desktop`, the autostart one, `~/.local/bin/specialist-agent` and, with `protocol`, `~/.local/share/applications/specialist-agent-link.desktop`;
- with `--node=proprio` or `--node=sistema`: `~/.specialist-agent/node` exists, the executable of the agent process (pid from `/health`) is the Node from there and the terminal command points to it; with `--node=sistema`, also: the agent process and the terminal command do not use the system Node on `PATH` (the Node running the check).

R8. Then it runs `agent status` and `agent uninstall --all-data` through the installed command (on Windows, through `pwsh`).
R9. `check-agent.mjs --removido` waits up to 40 seconds for `~/.specialist-agent` to go and port 47821 to close: `agent uninstall` returns only after the agent's process ended (`core/cli-open-and-agent.md` R28), and on Windows the separate `cmd` deletes the folder about 2 seconds later and keeps trying for about 30 seconds while a file is in use (R16 there). The wait is longer than those tries, so a correct removal never fails the check. Then it checks that the whole `~/.specialist-agent` (agent, own Node, data and `agent.json`), the same files as R7, the links registration, the desktop shortcut, the `bin` folder in the user `PATH` and the uninstall entry (Windows) and port 47821 are gone.
R10. On failure, the agent log is printed. `--all-data` has already deleted the log, so when `~/.specialist-agent` is still there, `--removido` lists what is left inside it (up to 40 paths): the file a process still holds is the clue.
R11. Permission: `contents: read`. No secrets. 20-minute limit per case.

## Files

- `.github/workflows/testar-instalacao.yml` — workflow; `:28` — matrix; `:106` — home folder with an accent; `:173` — check after removal
- `scripts/check-agent.mjs:28` — shortcut list; `:69` — `windowsState` (PATH, links and desktop); `:99` — `leftovers`, what is left after a failed removal (R10); `:119` — check after removal; `:138` — preferences, desktop, links and PATH; `:163` — which Node the agent uses
- `apps/web/public/install.sh`, `apps/web/public/install.ps1` — installers
- `.github/workflows/validar.yml:6` — triggers; `:27` — call
- `.github/workflows/lancar-versao.yml:125-132` — call before release, with the `pacote` artifact
- `packages/cli/src/agent/installation.ts:265` — `configure`; `:616` — `remove`

## Tests

- The workflow itself is the test. The pieces and the downloads of the installers are tested in `site/installers.md`.

## Known failures

- The test always uses the local package (`SA_PACKAGE`): the real path, which reads `app.json` from the site and downloads the `.tgz` from the Release checking the sha256, is only exercised against a local server that stands in for the addresses (`apps/web/test/installer-retry.test.ts`), because the installer only accepts a `https://github.com/...` address (`apps/web/public/install.sh:257`, `apps/web/public/install.ps1:186`). No case installs a published Release: the version being released has no Release yet when the test runs (the `lancar` job comes after it).
