# Installers (`instalar.ps1` and `instalar.sh`)

> Status: ready · Area: site

## What it does
Two scripts served by the site install Specialist Agent in the home folder, without administrator rights.
The site shows the command for each system, ready to copy.

## Rules
R1. Commands: `irm <site>/instalar.ps1 | iex` on Windows; `curl -fsSL <site>/instalar.sh | sh` on Mac and Linux.
R2. The command shown follows the system from My PC, then the browser's, then Windows. The user can switch.
R3. It uses the system Node if it is 20 or newer and its path is not from a version manager. The `.sh` refuses paths with `/.nvm/`, `/.fnm/`, `fnm_multishells`, `/.volta/`, `/.asdf/`, `/.n/`, `/.nodenv/` and `/mise/`. The `.ps1` refuses `\nvm`, `\fnm`, `\volta`, `\nodist`, `\scoop\apps\nvm`, `\mise\` and `\nvs\`, in the Node path and in the target of each link in that path (nvm for Windows leaves a link at `C:\Program Files\nodejs`).
R4. With no usable system Node, it uses its own Node already in `~/.specialist-agent/node`, without checking the version. Without it, it downloads the official one from `nodejs.org/dist/latest-v24.x`, checks the sha256 from `SHASUMS256.txt` and only then puts it in `~/.specialist-agent/node`.
R5. Reads `<site>/app.json` and requires: version `x.y.z`, a 64-hex sha256 and a URL `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition). `Howlks/specialist-agent` is another repository and is refused. `<tag>` is `vX.Y.Z` and `<file>` only has letters, digits, `.`, `_` and `-`, starting with a letter or digit, so `\`, `%` and dot segments are refused. The URL check is case-sensitive in both scripts (the `.ps1` uses `-cnotmatch`) and is the same rule as `manager/agent-self-update.md` R2.
R6. Downloads the `.tgz` from the `app.json` URL and checks the sha256. If it does not match, it stops before extracting the agent.
R7. Extracts the `.tgz` and moves the `package` folder to `~/.specialist-agent/agente/versoes/<versão>`. The version comes from the package's `package.json`. Before that, it deletes the folder of the same version.
R8. Runs `agente configurar` (shortcuts, autostart, `specialist-agent://` link) and then `abrir`.
R9. Variables: `SA_SITE` changes the site; `SA_PACOTE` uses a local `.tgz` and skips the download; `SA_NODE_PROPRIO` forces its own Node; `SA_SEM_INICIO` does not turn on autostart; `SA_SEM_ABRIR` does not open the window.
R10. Messages in Portuguese or English, by the system language. On Windows, also by the time zone.
R11. The `.sh` downloads with `curl` (https only, TLS 1.2 or newer). Without `curl`, it uses `wget --https-only`. Without either, it stops.
R12. The `.sh` supports `x64` and `arm64`, only on Mac and Linux, and requires `tar`. The `.ps1` supports `x64` and `arm64` and requires `tar.exe`.
R13. The `.ps1` stays ASCII only: accents go as `\uXXXX`. In the Portuguese message only the `\uXXXX` becomes a letter; the backslash of a path (`\.specialist-agent\logs`) stays as it is.
R14. An error in any step stops the script. The temporary folder is deleted at the end, on success or on error.
R15. The `.sh` warns when `~/.local/bin` is not in the `PATH`.
R16. On a phone (My PC or browser), the site only shows the `app.mobile` warning, with no command.
R17. Below the command there is always the `app.safe` warning. Outside compact mode, the three steps of the chosen system and the link to the installers' code also show.

## Files
- `apps/web/public/instalar.ps1:23` — `Texto`, the Portuguese message
- `apps/web/public/instalar.ps1:37` — `NodeDeGerenciador`; `:50`, Node choice on Windows
- `apps/web/public/instalar.ps1:86` — `app.json` check; `:109`, version and target
- `apps/web/public/instalar.sh:78` — version manager folders
- `apps/web/public/instalar.sh:116` — `app.json` check
- `apps/web/src/features/app/links.ts:13` — command per system
- `apps/web/src/features/app/useHasApp.ts:14` — system of the command
- `apps/web/src/features/app/InstallCommand.tsx:20` — selector, copy, warning and steps
- `packages/cli/src/commands/agent.ts:94` — `agente configurar`

## Tests
- `.github/workflows/testar-instalacao.yml` — runs the scripts with `SA_PACOTE` and `SA_SEM_ABRIR`, without `SA_NODE_PROPRIO`: Ubuntu with the system Node and a `HOME` with a space and an accent; Mac with a `node` in `~/.nvm` at the front of the `PATH` (R3: downloads its own Node); Windows with Node 18 at the front of the `PATH` and a `USERPROFILE` with a space and an accent (R3: refuses and downloads its own Node into it); Windows with the system Node and a `USERPROFILE` with a space and an accent. Checks which Node the agent uses at the end. Only runs when called by `.github/workflows/validar.yml:28` and `.github/workflows/lancar-versao.yml:120`.
- `apps/web/test/logic.test.ts:219` — command for each system
- `apps/web/test/agent-installers.test.ts` — what the scripts must not do, by reading their text. Windows only: runs in PowerShell the message function with every Portuguese message (R13) and `NodeDeGerenciador` (R3)
- `apps/web/test/package-url-allowlist.test.ts` — R5: runs the real `node -e` check of the `.sh` and the `.ps1` pattern (and, on Windows only, real PowerShell) against the same accepted and refused URLs as the other three copies of the rule
- No test of the path that downloads from the Release (R5, R6: the repository is private and the installer only accepts a GitHub address; see `operations/install-test.md`), nor of `abrir` with a window, nor of `SA_NODE_PROPRIO`.

## Known failures
- The Release must be public. With the repository private, downloading the `.tgz` without a sign-in fails.
- The `.ps1` refuses by the start of the name: a folder like `C:\Users\voltaire` matches `\volta` and the system Node is replaced by its own. `apps/web/public/instalar.ps1:46`
- The shortcuts store the path of the chosen Node (`process.execPath`). If the system Node moves or goes away, the shortcuts break; through `npx`, a version manager's Node is used anyway, only with the warning from `core/cli-open-and-agent.md` R25. `packages/cli/src/commands/agent.ts:102`
- Its own Node is never updated and its version is never checked. `apps/web/public/instalar.ps1:57`, `apps/web/public/instalar.sh:63`
- No signing: the sha256 comes from the same site that serves the script. Node is checked against the `SHASUMS256.txt` of `nodejs.org` itself, without GPG.
- "Nada foi instalado" lies when its own Node was already downloaded and put in `~/.specialist-agent/node` before. `apps/web/public/instalar.ps1:96`, `apps/web/public/instalar.sh:98`
- The `.ps1` accepts an uppercase sha256 (`-notmatch` and `-ne` are case-insensitive; only the URL uses `-cnotmatch`); the `.sh` refuses it. `apps/web/public/instalar.ps1:89`, `apps/web/public/instalar.sh:122`
- The version from `package.json` becomes a folder name without checking the format or whether it matches `app.versao`. `apps/web/public/instalar.ps1:109`, `apps/web/public/instalar.sh:104`
- In the `.ps1`, if the version folder is only partly deleted, `Move-Item` is skipped without a warning and `configurar` runs over a mixed version. `apps/web/public/instalar.ps1:112`
- With `wget`, `--https-only` only applies in recursive mode and there is no minimum TLS: with `SA_SITE` on `http://`, `app.json` comes without https. `apps/web/public/instalar.sh:28`
- Errors without their own message: in the `.sh`, `set -e` exits silently if the download, `tar`, `node -p`, `mv`, `configurar` or `abrir` fails. `apps/web/public/instalar.sh:12`
- In the `.ps1`, download, `Expand-Archive` and `Move-Item` exceptions surface raw: the `try` has no `catch`. `apps/web/public/instalar.ps1:29`
- In the `.ps1`, an error followed by `return` ends with exit code 0: the caller does not notice the failure. `apps/web/public/instalar.ps1:25`
