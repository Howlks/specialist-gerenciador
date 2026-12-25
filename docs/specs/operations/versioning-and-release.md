# Versioning and release

> Status: ready · Area: operations

## What it does

The "Release" Action picks the number from the commits, builds the package once, tests and installs that package for real on the three systems, creates the tag and the Release with the same file, publishes it to npm and publishes the site. There is a single version for the manager and for the npm package.

## Rules

**Version number** (`scripts/version.mjs`)
R1. Reads the commits since the last `v*` tag, in the pattern `tipo(escopo): mensagem`. The last tag is the highest semver version, not the most recent in the history; a `v*` tag outside semver is ignored.
R2. `feat` bumps the middle number; `fix`, `perf`, `refactor` and `revert` bump the last one; `!` after the type or `BREAKING CHANGE:` in the body bumps the first one.
R3. A `docs`, `ci`, `chore`, `test`, `style`, `build` commit, of an unknown type or outside the pattern (such as `Merge ...`) has no weight. With no commit that has weight: no release (`lancar=false`).
R4. Without the tag for the version in `package.json`, it releases that same version.
R5. `--tipo patch|minor|major` forces the weight. `--aplicar <v>` writes the version to `package.json`, `packages/cli/package.json` and `apps/manager/package.json`, and pins the plugin launcher (`plugins/specialist-agent/bin/conector.mjs`, `CLI_VERSION`) to it (`core/plugin-and-marketplace.md` R13). A `--tipo` other than `auto`, `patch`, `minor` and `major` throws an error; so does `--aplicar` with a version outside semver.
R6. `--notas` generates the notes in Markdown, grouped under English-first headings: "Breaking changes · Mudanças grandes", "New features · Novidades" and "Fixes and improvements · Correções e melhorias". With no commit that has weight, it prints `Internal changes. · Ajustes internos.`. Nothing parses these headings: the manager's "Novidades da versão" (What's new) shows the Release body as plain text (`apps/manager/src/agent/versions.ts`, `whatsNew`), and neither the site, `packages/core` nor the scripts read it; so the change from "### Novidades" keeps every installed version working (`github-surfaces.md` R9).

**Action**
R7. Trigger: push to `main` or `v3` that changes `apps/**`, `packages/**` or `package-lock.json`, and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`.
R8. Job order: `versao`; `pacote`; `testar` (`npm ci`, `typecheck`, `test`) and `instalacao` in parallel; `assinar`; `lancar`; then `npm` and `site`. `pacote` checks out the commit that triggered the run, writes the version, runs `npm install --package-lock-only` and `npm pack`, copies `package/dist/sbom.cdx.json` out of that `.tgz` as `specialist-agent-<versão>.sbom.cdx.json`, generates `SHA256SUMS.txt` with a line for each and keeps the three as the run artifact `pacote`. `instalacao` installs that artifact (input `pacote` of "Install test"), so the tested package, the Release asset, `SHA256SUMS.txt`, the sha256 in the config and the npm file are the same bytes. `assinar` checks that artifact with `sha256sum -c`, makes its build provenance attestation (`actions/attest`) and keeps it as the run artifact `assinatura`: without it `lancar` does not run, so no version goes out unsigned. When the attestation service is down the action fails the job, and nothing was published yet.
R9. `lancar` downloads the artifact and checks it with `sha256sum -c`, runs `git pull --rebase origin <branch>` and stops when, after the tested commit, the branch changed `apps/`, `packages/`, `package.json` or `package-lock.json` (or the tested commit is no longer in it); commits of the data robots pass. It writes the version, runs `npm install --package-lock-only` and runs `link-agent-release.mjs` on the downloaded `.tgz`, without packing again. Then it makes the commit `chore(release): vX.Y.Z` (with `package-lock.json` and every file `--aplicar` writes, the plugin launcher included), creates the tag and pushes straight to the branch, with no pull request (`operations/supply-chain.md` R17). The commit and the tag go in one `git push --atomic`: both or none.
R9a. A failed run goes on with "Re-run failed jobs", which keeps the package and the version of the first attempt (the run artifacts last 7 days). A rerun of `assinar` signs the same file again. A rerun of `lancar` after its push finds the tag on the remote: when the tag's `data/config.json` has the sha256 of this package, it writes and pushes nothing and goes on to the Release, whose files are replaced; with another sha256 it stops. The notes of a rerun count from the version before (the local copy of the tag is deleted first). "Re-run all jobs" after the push releases nothing, because the version already has its tag. Until the Release exists, the site keeps the package it already had (`site-publishing-and-maintenance.md` R3a).
R10. `link-agent-release.mjs` writes to `data/config.json` the version, the address of the `.tgz` in the Release and its sha256. It refuses a tag other than `v<versão>` and a file with another name. A third argument, `dono/repositorio`, replaces `PACKAGE_REPO` in the address.
R11. The Release carries the `.tgz`, its attestation `specialist-agent-<versão>.tgz.sigstore.json`, the bill of materials `specialist-agent-<versão>.sbom.cdx.json` (CycloneDX, an exact copy of the one inside the `.tgz`, `core/packaging.md` R6) and `SHA256SUMS.txt`, marked as the latest. The notes are the ones from `--notas` plus a fixed "How to install · Como instalar" section, with the PowerShell, curl and `npx` commands and the text in English, then Portuguese.
R12. The `npm` job only runs with `SA_NPM=ligado`. It refuses a tag outside `vX.Y.Z`. It downloads the `.tgz`, its attestation, the bill of materials and `SHA256SUMS.txt` from the Release, checks them with `sha256sum -c` (every line needs its file) and with `gh attestation verify` (signed by `lancar-versao.yml` of this repository) and publishes that file. Without a valid attestation nothing goes to npm, also when the tag was typed by hand (R14), so a Release from before the signing cannot be published this way.
R13. Publishing to npm uses OIDC (trusted publishing), with no stored token, with provenance (`publishConfig.provenance`).
R14. A version that is already on npm is skipped. The `npm` field of "Run workflow" publishes an already released tag (format `vX.Y.Z`).
R15. The `site` job calls "Publish site", which builds the branch with the version commit already in it (`site-publishing-and-maintenance.md` R12). It depends only on `versao` and `lancar`: with `SA_NPM` off, the version goes out in the Release and on the site, but not on npm. "Publish site" repeats the `SA_AUTOMACAO` gate and runs `npm run build` with `MANUTENCAO=1`, so `scripts/maintenance.mjs` applies maintenance mode there when `data/maintenance.json` has it on. The `testar` job does not set the variable: it tests the real site even with maintenance on.
R16. Permissions: the workflow has only `contents: write`; the `pacote` job switches to `contents: read`, the `assinar` job to only `id-token: write` and `attestations: write` (it has no checkout, no npm and no secret), and the `npm` job to `contents: read` and `id-token: write`. The `lancar` job runs in the GitHub environment `lancar` and the `npm` job in `npm`, whose protection rules (branches `v3` and `main`, the two that trigger a release; required reviewer) the owner sets (`docs/PUBLISHING.md`). One run at a time (`concurrency: lancar-versao`, without canceling the one running).
R17. Optional secret: `SA_GOOGLE_DESKTOP_SECRET`, used only in the step of the `pacote` job that builds the package.

## Files

- `scripts/version.mjs:35` — `classify`; `:55` — `nextVersion`; `:92` — `lastTag`; `:107` — `apply`
- `scripts/link-agent-release.mjs:15` — arguments; `:17` — `PACKAGE_REPO`
- `.github/workflows/lancar-versao.yml` — Action; `:36` permissions; `:64` `pacote` job; `:121` install test of the artifact; `:132` `assinar` job; `:230-241` rerun after the push (R9a); `:262` release step; `:279` `npm` job; `:308` its signature check
- `tests/test-release-rerun.mjs` — runs the step that saves the version against a throwaway repository
- `.github/workflows/publicar-site.yml:57` — site gate
- `package.json:12` — `build` with `maintenance.mjs`
- `docs/PUBLISHING.md` — step by step and the owner transition

## Tests

- `tests/test-version.mjs` — weight of each commit, next version, notes, pin of the plugin launcher, and the release `git add` taking every file `--aplicar` writes (R9)
- The rest of the workflow, `link-agent-release.mjs` and the choice of the last tag have no test; "Install test" checks the sha256 of the artifact it installs.

## Known failures

- The written address is still `HerbertJulio/specialist-agent` (`scripts/link-agent-release.mjs:17`). This is the transition described in `docs/PUBLISHING.md`; it depends on the GitHub redirect.
