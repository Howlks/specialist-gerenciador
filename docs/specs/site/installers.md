# Installers (`install.ps1` and `install.sh`)

> Status: ready · Area: site

## What it does
Two scripts served by the site install Specialist Agent in the home folder, without administrator rights.
The site shows the command for each system, ready to copy.

## Rules
R1. Commands: `irm <site>/install.ps1 | iex` on Windows; `curl -fsSL <site>/install.sh | sh` on Mac and Linux. The old names `/instalar.ps1` and `/instalar.sh`, which the 3.2.0 install commands use, get the 404 (`site/routes-and-static-export.md` R19).
R2. The command shown follows the system from My PC, then the browser's, then Windows. The user can switch.
R3. It always uses its own Node in `~/.specialist-agent/node`, never the system Node, which can move or go away and break the shortcuts (they keep the Node path). The one exception is Linux with musl (Alpine), where the official Node does not run: there the `.sh` uses the system Node if it is 20 or newer, and stops otherwise. An install made before with the system Node keeps working until the installer runs again, which moves it to its own Node.
R4. It keeps its own Node when that Node runs and its version equals the one in `SHASUMS256.txt` of `nodejs.org/dist/latest-v24.x`; if that file cannot be read, it keeps the current one. Otherwise it downloads the official Node from there, checks the sha256, stops the agent and swaps the folder by rename (the old one comes back if the new one does not go in).
R5. Reads `<site>/app.json` and requires: version `x.y.z`, a sha256 of 64 lowercase hex digits and a URL `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition). `Howlks/specialist-agent` is another repository and is refused. `<tag>` is `vX.Y.Z` and `<file>` only has letters, digits, `.`, `_` and `-`, starting with a letter or digit, so `\`, `%` and dot segments are refused. The checks are case-sensitive in both scripts (the `.ps1` uses `-cnotmatch` and `-cne`); the URL rule is the same as `manager/agent-self-update.md` R2.
R6. Downloads the `.tgz` from the `app.json` URL and checks the sha256. If it does not match, it stops before extracting the agent, saying the agent was not installed. "Nada foi instalado" (nothing was installed) is only said by the Node checks, which run before anything is written.
R7. Extracts the `.tgz` and moves the `package` folder to `~/.specialist-agent/agent/versions/<versão>`. The version comes from the package's `package.json`: it must be `x.y.z` and, when the package was downloaded, equal `app.version`; otherwise it stops before moving anything. The old folder of the same version moves aside by rename; the new one goes in and only then the old one is deleted; if the new one does not go in, the old one comes back.
R8. Runs `agent setup` (shortcuts, autostart, `specialist-agent://` link) and then `open`.
R9. Variables: `SA_SITE` changes the site; `SA_PACKAGE` uses a local `.tgz` and skips the download; `SA_NO_START` does not turn on autostart; `SA_NO_OPEN` does not open the window. `SA_NODE_PROPRIO` (force its own Node) is no longer read: its own Node is always used (R3).
R10. Messages in Portuguese or English, by the system language. On Windows, also by the time zone.
R11. The `.sh` downloads only `https` URLs (anything else stops it). It uses `curl` with TLS 1.2 or newer; without `curl`, `wget`, with `--secure-protocol=TLSv1_2` when that `wget` knows the option (BusyBox does not). Without either, it stops.
R12. The `.sh` supports `x64` and `arm64`, only on Mac and Linux, and requires `tar`. The `.ps1` supports `x64` and `arm64` and requires the `tar.exe` of Windows, called by its path in `System32`: another one in front in the `PATH` (Git's, in a Git Bash terminal) takes `C:` for a computer's name and the install stops.
R13. The `.ps1` stays ASCII only: accents go as `\uXXXX`. In the Portuguese message only the `\uXXXX` becomes a letter; the backslash of a path (`\.specialist-agent\logs`) stays as it is.
R14. An error in any step stops the script, and each failing step prints its own message (in the `.ps1`, an unexpected error prints "Algo deu errado: <error>"). A failure ends with a non-zero exit code: the `.ps1` run as a file exits with 1; under `irm | iex`, where `exit` would close the window, it throws. The temporary folder is deleted at the end, on success or on error.
R15. The `.sh` warns when `~/.local/bin` is not in the `PATH`.
R16. On a phone (My PC or browser), the site only shows the `app.mobile` warning, with no command.
R17. Below the command there is always the `app.safe` warning. Outside compact mode, the three steps of the chosen system and the link to the installers' code also show.
R18. The installers check only the sha256: the package's comes from `app.json` on the same site, and Node's from `SHASUMS256.txt` on `nodejs.org`, without a signature or GPG check (`operations/supply-chain.md` R14; `README.md` shows the manual check of the signature).
R19. A download is asked again, at most twice, after 1 s and 2 s, only for a hiccup of the server, as in `core/download-retry.md` R1 and R2: 429, 502, 503, 504, a time out or a connection that drops. Any other answer, a refused connection, a name that does not exist, a bad certificate and a wrong sha256 are final. A longer `Retry-After` (seconds or a date) is respected up to 10 s; over that, the script stops at once. Limits: 30 s for a try and 60 s in all for the two text files; 30 minutes in all for Node.js and the package, where 30 s without a byte end a try. The file of a failed try is deleted before the next one, and nothing is opened before its sha256 is checked.
R20. When the server still did not answer, the message says so, with the address, and that trying again later is enough.
R21. The `.sh` uses only options that old versions know, and does the tries itself: `curl --retry` also repeats a 500 and does not repeat a dropped connection. The `wget` of BusyBox does not show the headers of an error, so there `Retry-After` is not read; one that takes half a file for a good one is caught by its `Content-Length`; without the `timeout` command, `wget` has no limit for the whole try, only 30 s without a byte.
R22. The `.ps1` downloads with `HttpWebRequest`, the same in PowerShell 5.1 and 7, with the proxy of the system. .NET itself sends again a request whose connection closed without a single byte (once in 5.1, up to three times in 7), and this cannot be turned off: such a try can reach the server more than once.
R23. A script cut in the middle runs nothing. The `.sh` is one function (`instalar`) that only the last line calls; the `.ps1` is one function too, and `Invoke-Expression` runs nothing of a text that does not parse.

## Files
- `apps/web/public/install.ps1:24` — `Texto`, the Portuguese message; `:28`, `NodeEmDia`; `:30`, `VersaoValida`
- `apps/web/public/install.ps1:121` — own Node; `:186`, `app.json` check; `:209`, version and target; `:267`, exit code; `:34`, `Soluco`; `:65`, `Baixar` (R19, R22)
- `apps/web/public/install.sh:137` — `buscar`, https only; `:170`, `node_em_dia`; `:176`, `versao_valida`; `:52`, `pedir`; `:89`, `soluco`; `:114`, `espera_pedida` (R19, R21)
- `apps/web/public/install.sh:202` — musl exception; `:210`, own Node; `:257`, `app.json` check
- `apps/web/src/features/app/links.ts:16` — command per system
- `apps/web/src/features/app/useHasApp.ts:14` — system of the command
- `apps/web/src/features/app/InstallCommand.tsx:20` — selector, copy, warning and steps
- `packages/cli/src/commands/agent.ts:98` — `agent setup`

## Tests
- `.github/workflows/testar-instalacao.yml` — runs the scripts with `SA_PACKAGE` and `SA_NO_OPEN`: Ubuntu with a usable system Node and a `HOME` with a space and an accent; Mac with a `node` in `~/.nvm` at the front of the `PATH`; Windows with Node 18 at the front of the `PATH` and a `USERPROFILE` with a space and an accent; Windows with a usable system Node and a `USERPROFILE` with a space and an accent. In every case the agent must end on its own Node, and in the "Node sistema" cases not on the system Node on the `PATH` (R3). Only runs when called by `.github/workflows/validar.yml:28` and `.github/workflows/lancar-versao.yml:129`.
- `apps/web/test/logic.test.ts:231` — command for each system
- `apps/web/test/agent-installers.test.ts` — what the scripts must and must not do, by reading their text (R3, R6, R11, R14), and that the site's install text says the Node is always its own (R3). Runs `node_em_dia` and `versao_valida` in real `sh` when there is one. Windows only: runs in PowerShell the message function with every Portuguese message (R13), `NodeEmDia` and `VersaoValida` (R4, R7), and the whole `.ps1` offline in a temporary home, as a file and through `iex`, for the message and the exit code (R14)
- `apps/web/test/package-url-allowlist.test.ts` — R5: runs the real `node -e` check of the `.sh` and the `.ps1` pattern (and, on Windows only, real PowerShell) against the same accepted and refused URLs as the other three copies of the rule; an uppercase sha256 is refused by both
- `apps/web/test/installer-retry.test.ts` — the whole scripts with real downloads from a server on this machine, which stands in for the three addresses, and a package that only leaves marks: `curl`, `wget` and the `wget` of BusyBox on Mac and Linux, PowerShell 5.1 and 7 on Windows; and the scripts cut at every line (R4 to R7, R14, R19 to R23)
- No test with a published Release (`operations/install-test.md`) nor of `open` with a window.

## Known failures
None.
