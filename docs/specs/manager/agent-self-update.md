# Agent self-update

> Status: ready · Area: manager

## What it does

The agent looks for a new version of itself on the website, downloads the package from the GitHub Releases, checks the sha256 and the signature of the release run, and switches version by restarting. The previous version is kept. The website installers stay on sha256 and HTTPS (`operations/supply-chain.md` R14).

## Rules

**Check**

R1. Reads `https://specialistagent.com.br/app.json` (fixed address) 30 s after start and every 6 hours. Up to 15 s for each try; this file, the package (R7) and the signature (R18) are asked again only for a hiccup of the server ([../core/download-retry.md](../core/download-retry.md)). With `SA_NO_NET`, the timer does not start and the "Procurar" (Check now) button does not go to the network either.
R2. The feed is only valid with version `x.y.z`, a 64-hex sha256 and a URL that is exactly `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here, kept for the owner transition; see `docs/PUBLISHING.md`). `Howlks/specialist-agent` is a different repository and is never accepted. `<tag>` is `vX.Y.Z` (ASCII digits) and `<file>` starts with a letter or digit and only has letters, digits, `.`, `_` and `-`. `isPackageUrl` matches the whole raw string, case-sensitive, without parsing it: a query, fragment, user info, port, host in another case, dot segment, `\` or `%` escape is refused. The download (`fetch`) turns `\` into `/`, decodes `%2e` and resolves dot segments, so a looser tag or file segment could lead to another repository. The same rule is copied in `apps/web/src/lib/config.ts`, `scripts/feed-app.mjs` and both installers (`operations/supply-chain.md` R4).
R3. There is an update only if the feed version is greater than the current one and is not marked as bad (R15). A feed with an HTTP error status, an invalid feed, or no way to the network give `error` with `failure: 'check'`, and the Settings screen shows "Não consegui procurar versão nova" (Couldn't check for a new version). A server that did not answer in any of the tries gives `failure: 'no-answer'`, and the text says that trying again later is enough; for the package (R7), the banner says it too. `latest` is only a valid feed with no new version.
R4. States: `idle`, `checking`, `latest`, `available`, `downloading`, `ready`, `error`. Every change sends the `update` event.
R5. One check at a time: the timer and the button together do not download twice. In `downloading` or `ready`, checking does not go to the network.

**Download and install**

R6. "Atualizar sozinho" (Update automatically) starts off: the window shows the new version and the user clicks "Baixar" (Download). Whoever saved it on by their own choice keeps it on; with it on, the download starts as soon as the version shows up. Turning the setting on while a version is waiting also downloads.
R7. Download: limit of 10 minutes, new tries included, and 150 MB (over the cap, by `content-length` or by the bytes read, it becomes `error` with `failure: 'download'` without waiting for the sha256). Follows redirects to any host; only the first URL is checked. The file's sha256 must equal the feed's; otherwise `error`. The percentage only shows with `content-length` and stays at 99 at most until `ready`, which sets 100. The package is kept in memory (at most 150 MB) until the sha256 check and the extraction.
R8. The `.tgz` is opened by an in-house reader. It refuses an absolute path, a drive letter and `..`. It writes types `0`, `7` and empty as a file and `5` as a folder. It reads the long name from the pax `x` and GNU `L` headers and skips pax `g`. Any other type (links, for example) is refused.
R9. The package is extracted in `versions/<v>.downloading`, must contain `package/dist/specialist-agent.mjs` and only then becomes `versions/<v>`.
R10. Installing with a job queued or running is refused (state `ready` with `failure: 'queue'`, message "reinicie quando terminar" (Restart when it finishes)). A job that starts in the 300 ms before the restart also cancels the switch and restores `current.json`. Installing checks that `versions/<v>/dist/specialist-agent.mjs` is still there (the user or an antivirus may have removed it); otherwise it does not switch, logs `a versão baixada sumiu do disco` and the state goes back to `available`, so the banner offers "Baixar" (Download) again and the version is not marked as bad. Then it writes `current.json` with `{version, previous, proof: 0}` and restarts through the `start.mjs` loader. `updateInstall` asks for the window key, and so does every `settings` call (including the `autoUpdate` setting); `updateCheck` and `updateDownload` only ask for the session.
R11. Automatic switch: only with "Atualizar sozinho" (Update automatically) on, no window connected and nothing running in the queue. It is tried 60 s after the last window closes, right at the end of the download and on every check while the state is `ready`.

**Signature**

R18. After the sha256 and before opening the `.tgz`, the agent downloads `<package url>.sigstore.json` (up to 1 MB, 15 s): the build provenance attestation that the release run made (`operations/versioning-and-release.md` R11). It checks it with the Sigstore library, bundled in the agent, without the `gh` tool: the certificate chain, the public log and the signature; the issuer `https://token.actions.githubusercontent.com`; the signer, which must be `lancar-versao.yml` or `release.yml` (the same workflow under its next name) of `Howlks/specialist-gerenciador` on `main` or `v3`; and the sha256 of the attested file, equal to the one of the download.
R19. A Release without the file (404) is refused: `failure: 'signature'`, nothing extracted. Every version since 3.63.0 is signed and an agent only goes to a newer version, so none of them needs an unsigned Release; whoever controls only the Release cannot take the signature away.
R20. Any other result installs nothing: `error`, nothing extracted, `current.json` untouched and the version in use stays. `failure: 'signature'` is a signature that is missing (R19), does not match, comes from somebody else or is of another file. `failure: 'signature-unchecked'` is one that could not be checked now: no internet, a server error or no usable trust root. The banner and the Settings line say which one, and the next check offers the version again.
R21. The trust root comes from Sigstore's TUF repository (`tuf-repo-cdn.sigstore.dev`) on each signature check and is kept in `agent/trust/`. When Sigstore does not answer, the agent uses the kept copy or, without one, the copy bundled in the library: a network that blocks Sigstore can still update. With such a copy, a signature that fails gives `signature-unchecked` and not `signature`, because the copy may be older than the key that signed; a signature from somebody else is `signature` either way.

**Window**

R12. The banner shows the signature problem in `error` (R20), "Reiniciar e atualizar" (Restart and update) in `ready`, "Baixar" (Download) (or "Como atualizar" (How to update) in manual mode) in `available` and the progress in `downloading`. In the Settings screen, the version row shows the state, with the "Procurar" (Check now) button (spinning in `checking`) or "Reiniciar e atualizar" (Restart and update) in `ready`. Windows reload on their own when the agent comes back.
R13. When running from outside `~/.specialist-agent/agent` (through `npx` or from the source code), the mode is manual. Checking goes on (timer and button), but download and install do nothing. The window leads to `<site>/#instalar` and the "Atualizar sozinho" (Update automatically) setting is hidden.

**Kept versions**

R14. On start, the agent keeps in `versions/` only the version in use and the closest previous one. It deletes the rest: newer versions, `.downloading` folders and any name outside `x.y.z`.
R15. The loader goes back to the previous version when the `import` of the new version fails or when the just-switched version (`proof` in `current.json`) was already tried and did not confirm it came up within 2 minutes (`proofAt`). Only the start from the update restart (variable `SA_PROOF=1`) spends the proof from 0 to 1; a command, MCP, link or background start that goes through the loader before that does not count. The agent deletes `SA_PROOF` from the environment on start and confirms once it is up, deleting `proof`. When going back, the loader writes the new version into `failed` in `current.json`: it is not offered or reinstalled on its own. The check gives `latest` with `version` and `failure: 'bad'`, and the screen says this version did not open on this computer.
R16. Whoever already had the agent installed uses the old loader, which knows neither `proof` nor `failed`. So, when starting from inside the install, the agent rewrites `start.mjs` with its own version's loader (only if the file already exists and is different). The first switch still goes through the old loader; from then on the new one applies. The `failure: 'queue'` goes away when the queue empties.
R17. `current.json` and `start.mjs` are always written to a temporary file, flushed to disk (`fsync`) and renamed (install, undo the switch, confirm, rewrite the loader, and the loader when going back or when spending the proof): a reader never gets a half-written file, and a power cut does not leave the new file empty. If `current.json` does not exist, is not JSON or has no `version` (an older version's file, with `versao`, included), the loader uses the last version that came up (the `version` the agent notes in `~/.specialist-agent/agent.json` on start), if it is installed (folder `versions/x.y.z` with `dist/specialist-agent.mjs`): a downloaded version still waiting to be installed is not opened on its own. Without that hint (file missing, unreadable or with a version that is not installed), it uses the newest installed version. It puts in `previous` the newest installed version below the chosen one, rewrites the file and warns on standard error. If the rewrite fails (disk full, read-only file), the loader warns with the error code and opens the chosen version anyway; the fix is tried again on every start. With no installed version, it exits with 1, says to install again and does not create the file. The rewritten `current.json` has no `proof` and no `failed`: a version that did not open before can be offered again, and the chosen version has no automatic way back. A downloaded version waiting to be installed only exists between the download and the next start, which deletes newer versions (R14), and every start writes `version` in `agent.json`.

## Files

- `apps/manager/src/agent/update.ts` — feed, check, download, install, automatic switch, version cleanup, `proof`/`failed` and rewriting the loader
- `apps/manager/src/agent/agent-package.ts` — accepted URL, sha256 and `.tgz` reader
- `apps/manager/src/agent/signing.ts` — `checkSignature`, `checkBundle`, `trustedRoot`, `RELEASE_IDENTITY` (R18 to R21)
- `apps/manager/src/agent/start.ts` — restart (`SA_PROOF`), switch condition and loader rewritten on start
- `apps/manager/src/agent/rpc.ts` — window calls
- `packages/cli/src/agent/paths.ts` — `start.mjs` loader
- `apps/manager/src/interface/src/features/updates/UpdateBanner.tsx` — banner in the window
- `apps/manager/src/interface/src/features/settings/SettingsScreen.tsx` — buttons in the Settings screen

## Tests

- `apps/manager/tests/agent/agent.test.ts` — `.tgz` with a path that escapes, Releases URL, feed, wrong sha256, two checks, switch on its own or wait, manual mode, cleanup; a downloaded version that left the disk is not installed and the download is offered again (R10).
- `apps/manager/tests/agent/signing.test.ts` — with a real attestation of a public project (`fixtures/gh-cli-provenance.sigstore.json`) and no network: accepted for its file and workflow with the bundled root; another file, another project, a changed statement or signature refused; an old root gives `unchecked`; the signer's two names; 404 refused, offline, 503, a page instead of a signature and the size limit (R18 to R21). `agent.test.ts` covers what each result does to the update (R19, R20).
- `apps/web/test/package-url-allowlist.test.ts` — R2: the same accepted and refused URLs against `isPackageUrl` and the four other copies of the rule.
- `apps/manager/tests/interface/app.test.tsx` — ready, available and "como atualizar" (How to update) banners.
- `apps/manager/tests/agent/atomic-write.test.ts` and `packages/cli/test/atomic-write.test.ts` — rename of `current.json` and `start.mjs`, the `fsync` before it and the proof spent in the loader, and the loader with `current.json` cut, empty, without version or missing, with the `agent.json` version and without it, and with the rewrite that fails (R17).
- Also covered: failed check, `SA_NO_NET`, download cap, refusal with a job in the queue, bad version and the loader going back (`packages/cli/test/agent.test.ts`).
- No test: percentage, types `7`/`L`/`x`, cleanup of names outside `x.y.z` and Settings buttons.

## Known failures

- The self-update does not refresh the agent's own Node (`~/.specialist-agent/node`); only the website installer does (`site/installers.md` R4), so an install that only gets self-updates stays on the Node it was installed with.
- The feed address is fixed (R1): installed agents only see a new version after a release publishes the site's `/app.json`, and they find nothing while `specialistagent.com.br` is down.
