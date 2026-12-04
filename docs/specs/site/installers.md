# Installers (`install.ps1` and `install.sh`)

> Status: ready · Area: site

## What it does
Two scripts served by the site install Specialist Agent in the home folder, without administrator rights.
The site shows the command for each system, ready to copy.

## Rules
R1. Commands: `irm <site>/install.ps1 | iex` on Windows; `curl -fsSL <site>/install.sh | sh` on Mac and Linux. The site also serves both under their old names, `/instalar.ps1` and `/instalar.sh`, which the 3.2.0 install commands and old docs use: copies made at build from these files (`site/routes-and-static-export.md` R19). Nothing new shows the old names.
R2. The command shown follows the system from My PC, then the browser's, then Windows. The user can switch.
R3. It always uses its own Node in `~/.specialist-agent/node`, never the system Node, which can move or go away and break the shortcuts (they keep the Node path). The one exception is Linux with musl (Alpine), where the official Node does not run: there the `.sh` uses the system Node if it is 20 or newer, and stops otherwise. An install made before with the system Node keeps working until the installer runs again, which moves it to its own Node.
R4. It keeps its own Node when that Node runs and its version equals the one in `SHASUMS256.txt` of `nodejs.org/dist/latest-v24.x`; if that file cannot be read, it keeps the current one. Otherwise it downloads the official Node from there, checks the sha256, stops the agent and swaps the folder by rename (the old one comes back if the new one does not go in).
R5. Reads `<site>/app.json` and requires: version `x.y.z`, a sha256 of 64 lowercase hex digits and a URL `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition). `Howlks/specialist-agent` is another repository and is refused. `<tag>` is `vX.Y.Z` and `<file>` only has letters, digits, `.`, `_` and `-`, starting with a letter or digit, so `\`, `%` and dot segments are refused. The checks are case-sensitive in both scripts (the `.ps1` uses `-cnotmatch` and `-cne`); the URL rule is the same as `manager/agent-self-update.md` R2.
R6. Downloads the `.tgz` from the `app.json` URL and checks the sha256. If it does not match, it stops before extracting the agent, saying the agent was not installed. "Nada foi instalado" (nothing was installed) is only said by the Node checks, which run before anything is written.
R7. Extracts the `.tgz` and moves the `package` folder to `~/.specialist-agent/agente/versoes/<versão>`. The version comes from the package's `package.json`: it must be `x.y.z` and, when the package was downloaded, equal `app.versao`; otherwise it stops before moving anything. The old folder of the same version moves aside by rename; the new one goes in and only then the old one is deleted; if the new one does not go in, the old one comes back.
R8. Runs `agent setup` (shortcuts, autostart, `specialist-agent://` link) and then `open`.
R9. Variables: `SA_SITE` changes the site; `SA_PACOTE` uses a local `.tgz` and skips the download; `SA_SEM_INICIO` does not turn on autostart; `SA_SEM_ABRIR` does not open the window. `SA_NODE_PROPRIO` (force its own Node) is no longer read: its own Node is always used (R3).
R10. Messages in Portuguese or English, by the system language. On Windows, also by the time zone.
R11. The `.sh` downloads only `https` URLs (anything else stops it). It uses `curl` with TLS 1.2 or newer; without `curl`, `wget`, with `--secure-protocol=TLSv1_2` when that `wget` knows the option (BusyBox does not). Without either, it stops.
R12. The `.sh` supports `x64` and `arm64`, only on Mac and Linux, and requires `tar`. The `.ps1` supports `x64` and `arm64` and requires `tar.exe`.
R13. The `.ps1` stays ASCII only: accents go as `\uXXXX`. In the Portuguese message only the `\uXXXX` becomes a letter; the backslash of a path (`\.specialist-agent\logs`) stays as it is.
R14. An error in any step stops the script, and each failing step prints its own message (in the `.ps1`, an unexpected error prints "Algo deu errado: <error>"). A failure ends with a non-zero exit code: the `.ps1` run as a file exits with 1; under `irm | iex`, where `exit` would close the window, it throws. The temporary folder is deleted at the end, on success or on error.
R15. The `.sh` warns when `~/.local/bin` is not in the `PATH`.
R16. On a phone (My PC or browser), the site only shows the `app.mobile` warning, with no command.
R17. Below the command there is always the `app.safe` warning. Outside compact mode, the three steps of the chosen system and the link to the installers' code also show.
R18. The installers check only the sha256: the package's comes from `app.json` on the same site, and Node's from `SHASUMS256.txt` on `nodejs.org`, without a signature or GPG check (`operations/supply-chain.md` R14; `planned/signing-and-sbom.md` R7).

## Files
- `apps/web/public/install.ps1:24` — `Texto`, the Portuguese message; `:28`, `NodeEmDia`; `:30`, `VersaoValida`
- `apps/web/public/install.ps1:43` — own Node; `:106`, `app.json` check; `:127`, version and target; `:179`, exit code
- `apps/web/public/install.sh:47` — `buscar`, https only; `:62`, `node_em_dia`; `:68`, `versao_valida`
- `apps/web/public/install.sh:94` — musl exception; `:102`, own Node; `:149`, `app.json` check
- `apps/web/src/features/app/links.ts:16` — command per system
- `apps/web/src/features/app/useHasApp.ts:14` — system of the command
- `apps/web/src/features/app/InstallCommand.tsx:20` — selector, copy, warning and steps
- `packages/cli/src/commands/agent.ts:99` — `agent setup`

## Tests
- `.github/workflows/testar-instalacao.yml` — runs the scripts with `SA_PACOTE` and `SA_SEM_ABRIR`: Ubuntu with a usable system Node and a `HOME` with a space and an accent; Mac with a `node` in `~/.nvm` at the front of the `PATH`; Windows with Node 18 at the front of the `PATH` and a `USERPROFILE` with a space and an accent; Windows with a usable system Node and a `USERPROFILE` with a space and an accent. In every case the agent must end on its own Node, and in the "Node sistema" cases not on the system Node on the `PATH` (R3). Only runs when called by `.github/workflows/validar.yml:28` and `.github/workflows/lancar-versao.yml:120`.
- `apps/web/test/logic.test.ts:231` — command for each system
- `apps/web/test/agent-installers.test.ts` — what the scripts must and must not do, by reading their text (R3, R6, R11, R14), and that the site's install text says the Node is always its own (R3). Runs `node_em_dia` and `versao_valida` in real `sh` when there is one. Windows only: runs in PowerShell the message function with every Portuguese message (R13), `NodeEmDia` and `VersaoValida` (R4, R7), and the whole `.ps1` offline in a temporary home, as a file and through `iex`, for the message and the exit code (R14)
- `apps/web/test/package-url-allowlist.test.ts` — R5: runs the real `node -e` check of the `.sh` and the `.ps1` pattern (and, on Windows only, real PowerShell) against the same accepted and refused URLs as the other three copies of the rule; an uppercase sha256 is refused by both
- No test of the path that downloads from the Release (R5, R6: the installer only accepts a GitHub address, so a local copy cannot stand in for it; see `operations/install-test.md`), of the Node refresh with a real download (R4), nor of `open` with a window.

## Known failures
- The default site, `specialistagent.com.br` (`apps/web/public/install.sh:14`, `apps/web/public/install.ps1:19`), serves this repository's `gh-pages` since 2026-12-03, whose last publication is the 2026-11-20 maintenance build. That build only has the old names: until the site is published again, the R1 commands find no `/install.ps1` or `/install.sh` there, and the old commands run that build's `instalar.sh` and `instalar.ps1`, not the ones in this folder, and install 3.2.0 from its `app.json` (`docs/PUBLISHING.md`, "What still blocks the launch"). The Release downloads without sign-in.
