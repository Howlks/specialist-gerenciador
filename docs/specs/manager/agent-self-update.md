# Agent self-update

> Status: ready · Area: manager

## What it does

The agent looks for a new version of itself on the website, downloads the package from the GitHub Releases, checks the sha256 and switches version by restarting. The previous version is kept.

## Rules

**Check**

R1. Reads `https://specialistagent.com.br/app.json` (fixed address) 30 s after start and every 6 hours. Timeout of 15 s. With `SA_NO_NET`, the timer does not start and the "Procurar" (Check now) button does not go to the network either.
R2. The feed is only valid with version `x.y.z`, a 64-hex sha256 and a URL that is exactly `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition; see `docs/PUBLISHING.md`). `Howlks/specialist-agent` is a different repository and is never accepted. `<tag>` is `vX.Y.Z` (ASCII digits) and `<file>` starts with a letter or digit and only has letters, digits, `.`, `_` and `-`. `isPackageUrl` matches the whole raw string, case-sensitive, without parsing it: a query, fragment, user info, port, host in another case, dot segment, `\` or `%` escape is refused. The download (`fetch`) turns `\` into `/`, decodes `%2e` and resolves dot segments, so a looser tag or file segment could lead to another repository. The same rule is copied in `apps/web/src/lib/config.ts`, `scripts/feed-app.mjs` and both installers (`operations/supply-chain.md` R4).
R3. There is an update only if the feed version is greater than the current one and is not marked as bad (R15). A feed with an HTTP error status, an invalid feed, a network error or a timeout give `error` with `falha: 'procura'`, and the Settings screen shows "Não consegui procurar versão nova" (Couldn't check for a new version). `latest` is only a valid feed with no new version.
R4. States: `idle`, `checking`, `latest`, `available`, `downloading`, `ready`, `error`. Every change sends the `update` event.
R5. One check at a time: the timer and the button together do not download twice. In `downloading` or `ready`, checking does not go to the network.

**Download and install**

R6. "Atualizar sozinho" (Update automatically) starts off: the window shows the new version and the user clicks "Baixar" (Download). Whoever saved it on by their own choice keeps it on; with it on, the download starts as soon as the version shows up. Turning the setting on while a version is waiting also downloads.
R7. Download: limit of 10 minutes and 150 MB (over the cap, by `content-length` or by the bytes read, it becomes `error` with `falha: 'download'` without waiting for the sha256). Follows redirects to any host; only the first URL is checked. The file's sha256 must equal the feed's; otherwise `error`. The percentage only shows with `content-length` and stays at 99 at most until `ready`, which sets 100.
R8. The `.tgz` is opened by an in-house reader. It refuses an absolute path, a drive letter and `..`. It writes types `0`, `7` and empty as a file and `5` as a folder. It reads the long name from the pax `x` and GNU `L` headers and skips pax `g`. Any other type (links, for example) is refused.
R9. The package is extracted in `versoes/<v>.baixando`, must contain `package/dist/specialist-agent.mjs` and only then becomes `versoes/<v>`.
R10. Installing with a job queued or running is refused (state `ready` with `falha: 'fila'`, message "reinicie quando terminar" (Restart when it finishes)). A job that starts in the 300 ms before the restart also cancels the switch and restores `atual.json`. Installing checks that `versoes/<v>/dist/specialist-agent.mjs` is still there (the user or an antivirus may have removed it); otherwise it does not switch, logs `a versão baixada sumiu do disco` and the state goes back to `available`, so the banner offers "Baixar" (Download) again and the version is not marked as bad. Then it writes `atual.json` with `{versao, anterior, prova: 0}` and restarts through the `iniciar.mjs` loader. `updateInstall` asks for the window key, and so does every `settings` call (including the `autoUpdate` setting); `updateCheck` and `updateDownload` only ask for the session.
R11. Automatic switch: only with "Atualizar sozinho" (Update automatically) on, no window connected and nothing running in the queue. It is tried 60 s after the last window closes, right at the end of the download and on every check while the state is `ready`.

**Window**

R12. The banner shows "Reiniciar e atualizar" (Restart and update) in `ready`, "Baixar" (Download) (or "Como atualizar" (How to update) in manual mode) in `available` and the progress in `downloading`. In the Settings screen, the version row shows the state, with the "Procurar" (Check now) button (spinning in `checking`) or "Reiniciar e atualizar" (Restart and update) in `ready`. Windows reload on their own when the agent comes back.
R13. When running from outside `~/.specialist-agent/agente` (through `npx` or from the source code), the mode is manual. Checking goes on (timer and button), but download and install do nothing. The window leads to `<site>/#instalar` and the "Atualizar sozinho" (Update automatically) setting is hidden.

**Kept versions**

R14. On start, the agent keeps in `versoes/` only the version in use and the closest previous one. It deletes the rest: newer versions, `.baixando` folders and any name outside `x.y.z`.
R15. The loader goes back to the previous version when the `import` of the new version fails or when the just-switched version (`prova` in `atual.json`) was already tried and did not confirm it came up within 2 minutes (`provaEm`). Only the start from the update restart (variable `SA_PROVA=1`) spends the proof from 0 to 1; a command, MCP, link or background start that goes through the loader before that does not count. The agent deletes `SA_PROVA` from the environment on start and confirms once it is up, deleting `prova`. When going back, the loader writes the new version into `ruins` in `atual.json`: it is not offered or reinstalled on its own. The check gives `latest` with `version` and `falha: 'ruim'`, and the screen says this version did not open on this computer.
R16. Whoever already had the agent installed uses the old loader, which knows neither `prova` nor `ruins`. So, when starting from inside the install, the agent rewrites `iniciar.mjs` with its own version's loader (only if the file already exists and is different). The first switch still goes through the old loader; from then on the new one applies. The `falha: 'fila'` goes away when the queue empties.
R17. `atual.json` and `iniciar.mjs` are always written to a temporary file, flushed to disk (`fsync`) and renamed (install, undo the switch, confirm, rewrite the loader, and the loader when going back or when spending the proof): a reader never gets a half-written file, and a power cut does not leave the new file empty. If `atual.json` does not exist, is not JSON or has no `versao`, the loader uses the last version that came up (the `versao` the agent notes in `~/.specialist-agent/agente.json` on start), if it is installed (folder `versoes/x.y.z` with `dist/specialist-agent.mjs`): a downloaded version still waiting to be installed is not opened on its own. Without that hint (file missing, unreadable or with a version that is not installed), it uses the newest installed version. It puts in `anterior` the newest installed version below the chosen one, rewrites the file and warns on standard error. If the rewrite fails (disk full, read-only file), the loader warns with the error code and opens the chosen version anyway; the fix is tried again on every start. With no installed version, it exits with 1, says to install again and does not create the file.

## Files

- `apps/manager/src/agent/update.ts` — feed, check, download, install, automatic switch, version cleanup, `prova`/`ruins` and rewriting the loader
- `apps/manager/src/agent/agent-package.ts` — accepted URL, sha256 and `.tgz` reader
- `apps/manager/src/agent/start.ts` — restart (`SA_PROVA`), switch condition and loader rewritten on start
- `apps/manager/src/agent/rpc.ts` — window calls
- `packages/cli/src/agent/paths.ts` — `iniciar.mjs` loader
- `apps/manager/src/interface/src/features/updates/UpdateBanner.tsx` — banner in the window
- `apps/manager/src/interface/src/features/settings/SettingsScreen.tsx` — buttons in the Settings screen

## Tests

- `apps/manager/tests/agent/agent.test.ts` — `.tgz` with a path that escapes, Releases URL, feed, wrong sha256, two checks, switch on its own or wait, manual mode, cleanup; a downloaded version that left the disk is not installed and the download is offered again (R10).
- `apps/web/test/package-url-allowlist.test.ts` — R2: the same accepted and refused URLs against `isPackageUrl` and the four other copies of the rule.
- `apps/manager/tests/interface/app.test.tsx` — ready, available and "como atualizar" (How to update) banners.
- `apps/manager/tests/agent/atomic-write.test.ts` and `packages/cli/test/atomic-write.test.ts` — rename of `atual.json` and `iniciar.mjs`, the `fsync` before it and the proof spent in the loader, and the loader with `atual.json` cut, empty, without version or missing, with the `agente.json` version and without it, and with the rewrite that fails (R17).
- Also covered: failed check, `SA_NO_NET`, download cap, refusal with a job in the queue, bad version and the loader going back (`packages/cli/test/agent.test.ts`).
- No test: percentage, types `7`/`L`/`x`, cleanup of names outside `x.y.z` and Settings buttons.

## Known failures

- The self-update does not refresh the agent's own Node (`~/.specialist-agent/node`); only the website installer does (`site/installers.md` R4), so an install that only gets self-updates stays on the Node it was installed with.
- No signing: trust is the website's sha256 plus the Releases URL. Whoever controls the website and the Release gets through.
- Depends on the domain being up and on the Release being public. With a private repository, the download fails.
- The download still sits whole in memory (up to the 150 MB cap).
- The website installer (`instalar.sh`, `instalar.ps1`) trusts the sha256 in `app.json` and the SHASUMS256.txt from nodejs.org, without signing: signing of the package and of the catalog is missing (separate delivery).
- The `atual.json` fixed by the loader (R17) has neither `prova` nor `ruins`: the list of versions that did not open on this computer is lost (one of them may be offered again), and, if the chosen version loads and crashes later, no start goes back to the previous one on its own. Without `versao` in `agente.json`, a downloaded version that was waiting to be installed is the newest one and becomes the version in use.
- suspected: `updateDownload` runs without the window key (it writes the new version's file; installing asks for the key). Whoever already saved `autoUpdate` on switches without a click. `apps/manager/src/agent/rpc.ts`
