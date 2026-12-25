# Supply chain of the project itself

> Status: partial · Area: operations

## What it does

Describes how the Specialist Agent package reaches the user's computer and what protects that path today. It covers the repository, the Release, npm, the installers and the agent update. The security of third-party items is in `catalog-security.md`.

## Rules

**What exists**
R1. A single file: the `.tgz` built in "Release" goes to the Release and is the same one published on npm, checked against the Release `SHA256SUMS.txt` before publishing.
R2. npm receives the package through OIDC, without a token, with a provenance attestation (`publishConfig.provenance: true`).
R3. The sha256 of the `.tgz` is in `SHA256SUMS.txt` in the Release and in `/app.json` on the site.
R4. The installers and the agent update only accept a package from `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here; installed 3.2.0 agents only accept it, so the transition release still uses it), and they check the sha256 from the feed. `Howlks/specialist-agent` is a different repository and is never accepted. The rule applies to the initial address: the download follows redirects (`apps/manager/src/agent/update.ts:103`, `curl -L` and `Invoke-WebRequest`), and the final destination is protected only by the sha256. `<tag>` is `vX.Y.Z` (ASCII digits) and `<file>` starts with a letter or digit and only has letters, digits, `.`, `_` and `-`, because `fetch` and `Invoke-WebRequest` turn `\` into `/`, decode `%2e` and resolve dot segments before downloading. The same case-sensitive rule is copied in five places (see "Files"), and each one matches the whole raw string, so a query, fragment, user info, port, host in another case, dot segment, `\` or `%` escape is refused everywhere; `apps/web/test/package-url-allowlist.test.ts` runs the same cases against all five.
R5. The feed with the hash goes out through the site (GitHub Pages, `gh-pages` branch of the same repository) and the file through the Release. Both come from the same run: the file from the `pacote` job and the feed with its hash from the `lancar` job (`.github/workflows/lancar-versao.yml:64-107`, `:170-282`), so they are not independent sources (see R15).
R6. When the installer downloads Node.js, it comes from `nodejs.org/dist/latest-v24.x` (the newest 24, no pinned version) and is checked against the `SHASUMS256.txt` from the same server.
R7. Every install goes in the home folder, without administrator rights. The loader goes back to the previous version only if the `import` of the new one fails (`packages/cli/src/agent/paths.ts:142-147`); a version that loads and crashes later does not go back. Only the version in use and the previous one are kept (`apps/manager/src/agent/update.ts:229-237`).
R8. Each version is installed for real on the three systems before it goes out (see `install-test.md`).
R9. Outside dependencies have exact versions in the `package.json` files; the internal workspace packages (`@specialist-agent/*`) use `"*"`. The workflows install with `npm ci`. The `pacote` and `lancar` jobs rewrite `package-lock.json` with `npm install --package-lock-only --ignore-scripts` after changing the version (`.github/workflows/lancar-versao.yml:89`, `:257`).
R9a. The 7-day wait (R10b and `AGENTS.md`) has one exception: the project's own packages, published from a Howlks repository with npm trusted publishing (OIDC, with a provenance attestation). Today that is only `specialist-context`, from `Howlks/specialist-agent`; no other package uses the exception. It still has an exact version: `"specialist-context": "3.0.0"` in the `devDependencies` of `packages/core/package.json`, `packages/cli/package.json` and `apps/manager/package.json`, and the same version in `package-lock.json`. The terminal's build bundles it into the `.tgz` (`packages/cli/scripts/package.mjs`), so the user's computer does not download it from npm, and its license goes into `dist/licencas/TERCEIROS.txt`.
R10. Vulnerability reporting is private: `SECURITY.md` points to GitHub private reporting and to `hello@howlks.com`. The site publishes `/.well-known/security.txt` with the email of the person in charge and the security page.
R10a. Every action is pinned by commit, with the version in a comment. Dependabot proposes the changes.
R10b. Weekly Dependabot for npm and actions, on `v3`, only with a version published 7 days ago or more (`cooldown`). It skips major updates of `@types/node`: the types stay on the Node line that `engines` requires, so code cannot use an API that line lacks.
R10c. CodeQL (`javascript-typescript` and `actions`) and OpenSSF Scorecard in `codigo.yml`. They only run with the repository public.
R10d. `id-token: write` exists only in the `assinar` job (`.github/workflows/lancar-versao.yml:142`), in the `npm` job (`.github/workflows/lancar-versao.yml:295`) and in the `scorecard` job (`.github/workflows/codigo.yml:42`).

**What is missing**
R12. There is no secret scanning in CI. GitHub's secret scanning with push protection (free on public repositories) is on: a push that carries a known secret is refused.
R13. The `.tgz` of the Release has a GitHub build provenance attestation (`versioning-and-release.md` R8), checked by the agent when it updates itself (`manager/agent-self-update.md` R18) and by hand with `gh attestation verify` (`README.md`). An agent refuses a Release without one (R19 there). `SHA256SUMS.txt` is not signed.
R14. The `irm | iex` and `curl | sh` installers have no verification of their own: they rely on the site's HTTPS, and check only the package's sha256, not its attestation.
R15. The feed and the file depend on the same GitHub account: whoever controls the repository can change both. The attestation records the commit and the run in a public log, but does not stop whoever can change the release workflow.
R16. The GPG signature of the Node.js `SHASUMS256.txt` is not checked.
R17. The robots ("Update catalog", "Community showcase", "Author claim", "Catalog security", "Numbers dashboard", "Weekly newsletter", "Ecosystem report" and "Release") push straight to the product branch, with no pull request, by choice: a pull request opened with `GITHUB_TOKEN` does not run "Validate". "Update catalog" runs `npm test` before its push; "Release" only commits the version bump and `data/config.json`. The only branch protection is the ruleset "Protect v3", which blocks deleting `v3` and force pushes to it. It has no pull request rule and no required check: a repository ruleset cannot list GitHub Actions as a bypass actor, so such a rule would stop the robots (`docs/PUBLISHING.md`, "Set up once"). Anyone with write access also pushes straight to the branch.
R18. `npm ci` runs the install scripts of the dependencies.
R20. The catalog downloaded with `--update` is checked only against the sha256 in the site's own feed (`core/catalog-validate-download.md` R23), which does not stop whoever controls the site; the connector's `npx -y specialist-agent` does not pin a version. `SPECIALIST_CATALOG_URL` replaces the catalog address with any `https` one and skips that check (`packages/core/src/catalog.ts:169`, `packages/cli/src/context.ts:65`).

**Other paths**
R21. The installers accept `SA_PACKAGE`, a local `.tgz` installed without checking sha256 or address (`apps/web/public/install.sh:248-249`, `apps/web/public/install.ps1:178-179`), and `SA_SITE`, which changes the site the `/app.json` comes from (`install.sh:17`, `install.ps1:19`).
R22. The installer always uses its own Node in `~/.specialist-agent/node`, kept while its version is the current `latest-v24.x` and otherwise downloaded again and checked against `SHASUMS256.txt` (`install.sh:210`, `install.ps1:121`). The one exception is Linux with musl, where it uses the system Node 20 or newer without checks (`install.sh:202`). `SA_NODE_PROPRIO` is no longer read (`site/installers.md` R3, R9).
R23. "Run workflow" with the `npm` field publishes to npm the `.tgz` of an already released tag (format `vX.Y.Z`), only with `SA_NPM=ligado` and if the version is not on npm yet (`.github/workflows/lancar-versao.yml:31-34`, `:289`).

## Files

- `.github/workflows/lancar-versao.yml` — `lancar` job (package, hash, Release) and `npm` job (downloads from the Release, checks, publishes)
- `.github/workflows/codigo.yml` — CodeQL and Scorecard
- `.github/dependabot.yml` — updates with a 7-day wait
- `packages/cli/package.json` — `publishConfig`
- `packages/core/package.json`, `packages/cli/package.json`, `apps/manager/package.json`, `package-lock.json` — the exact `specialist-context` version (R9a)
- `apps/web/public/install.sh:257`, `apps/web/public/install.ps1:186` — installers and the address rule
- `apps/manager/src/agent/agent-package.ts:19` — address rule (`isPackageUrl`); `apps/manager/src/agent/update.ts:136` — sha256 check
- `scripts/feed-app.mjs:16`, `apps/web/src/lib/config.ts:37-42` — address rule in the feed and on the site
- `packages/cli/src/agent/paths.ts:52` — loader with version fallback
- `SECURITY.md`, `apps/web/src/features/legal/security-txt.ts` — how to report

## Tests

- `.github/workflows/testar-instalacao.yml` — real install (with a local package through `SA_PACKAGE`)
- `apps/manager/tests/agent/agent.test.ts` — refuses a package outside the rule and a wrong sha256; keeps only the version in use and the previous one
- `apps/web/test/package-url-allowlist.test.ts` — R4: the same accepted and refused URLs against the five copies (`isPackageUrl`, `agentPackage` in `apps/web/src/lib/config.ts`, `agentPackage` in `scripts/feed-app.mjs`, the `.sh` check run with Node and the `.ps1` pattern, plus real PowerShell on Windows)
- `tests/test-workflows.mjs` — every `uses:` outside the repository is pinned by a 40-character commit with the version in a comment (R10a)

## Known failures

- The address written in the feed is still the old owner's (`scripts/link-agent-release.mjs:17`, `data/config.json:54`). The download depends on the GitHub redirect; if someone recreates `HerbertJulio/specialist-agent`, the agents stop updating (`docs/PUBLISHING.md:86`). The feed sha256 still blocks a swapped file.
