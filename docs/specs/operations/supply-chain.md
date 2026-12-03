# Supply chain of the project itself

> Status: partial · Area: operations

## What it does

Describes how the Specialist Agent package reaches the user's computer and what protects that path today. It covers the repository, the Release, npm, the installers and the agent update. The security of third-party items is in `catalog-security.md`.

## Rules

**What exists**
R1. A single file: the `.tgz` built in "Lançar versão" goes to the Release and is the same one published on npm, checked against the Release `SHA256SUMS.txt` before publishing.
R2. npm receives the package through OIDC, without a token, with a provenance attestation (`publishConfig.provenance: true`).
R3. The sha256 of the `.tgz` is in `SHA256SUMS.txt` in the Release and in `/app.json` on the site.
R4. The installers and the agent update only accept a package from `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (the old name of this repository, which redirects here; installed 3.2.0 agents only accept it, so the transition release still uses it), and they check the sha256 from the feed. `Howlks/specialist-agent` is a different repository and is never accepted. The rule applies to the initial address: the download follows redirects (`apps/gerenciador/src/agente/atualizacao.ts:99`, `curl -L` and `Invoke-WebRequest`), and the final destination is protected only by the sha256. `<tag>` is `vX.Y.Z` (ASCII digits) and `<file>` starts with a letter or digit and only has letters, digits, `.`, `_` and `-`, because `fetch` and `Invoke-WebRequest` turn `\` into `/`, decode `%2e` and resolve dot segments before downloading. The same case-sensitive rule is copied in five places (see "Files"), and each one matches the whole raw string, so a query, fragment, user info, port, host in another case, dot segment, `\` or `%` escape is refused everywhere; `apps/web/test/package-url-allowlist.test.ts` runs the same cases against all five.
R5. The feed with the hash goes out through the site (GitHub Pages, `gh-pages` branch of the same repository) and the file through the Release. Both come from the same run: the file from the `pacote` job and the feed with its hash from the `lancar` job (`.github/workflows/lancar-versao.yml:62-98`, `:159-187`), so they are not independent sources (see R15).
R6. When the installer downloads Node.js, it comes from `nodejs.org/dist/latest-v24.x` (the newest 24, no pinned version) and is checked against the `SHASUMS256.txt` from the same server.
R7. Every install goes in the home folder, without administrator rights. The loader goes back to the previous version only if the `import` of the new one fails (`packages/cli/src/agent/paths.ts:142-147`); a version that loads and crashes later does not go back. Only the version in use and the previous one are kept (`apps/gerenciador/src/agente/atualizacao.ts:169-177`).
R8. Each version is installed for real on the three systems before it goes out (see `install-test.md`).
R9. Outside dependencies have exact versions in the `package.json` files; the internal workspace packages (`@specialist-agent/*`) use `"*"`. The workflows install with `npm ci`. The `pacote` and `lancar` jobs rewrite `package-lock.json` with `npm install --package-lock-only --ignore-scripts` after changing the version (`.github/workflows/lancar-versao.yml:86`, `:179`).
R10. Vulnerability reporting is private: `SECURITY.md` points to GitHub private reporting and to `hello@howlks.com`. The site publishes `/.well-known/security.txt` with the email of the person in charge and the security page.
R10a. Every action is pinned by commit, with the version in a comment. Dependabot proposes the changes.
R10b. Weekly Dependabot for npm and actions, on `v3`, only with a version published 7 days ago or more (`cooldown`).
R10c. CodeQL (`javascript-typescript` and `actions`) and OpenSSF Scorecard in `codigo.yml`. They only run with the repository public.
R10d. `id-token: write` exists only in the `npm` job (`.github/workflows/lancar-versao.yml:209`) and in the `scorecard` job (`.github/workflows/codigo.yml:42`).

**What is missing**
R12. There is no secret scanning in CI. When the repository opens, turn on GitHub's with push protection (free on public repositories).
R13. The `.tgz` and `SHA256SUMS.txt` are not signed (no cosign, no GitHub artifact attestation).
R14. The `irm | iex` and `curl | sh` installers have no verification of their own: they rely on the site's HTTPS.
R15. The feed and the file depend on the same GitHub account: whoever controls the repository can change both.
R16. The GPG signature of the Node.js `SHASUMS256.txt` is not checked.
R17. The robots ("Atualizar catálogo", "Vitrine da comunidade", "Segurança do catálogo" and "Lançar versão") push straight to the product branch, with no pull request, by choice: a pull request opened with `GITHUB_TOKEN` does not run "Validar". "Atualizar catálogo" runs `npm test` before its push; "Lançar versão" only commits the version bump and `data/config.json`. There is no branch protection yet; once the repository is public, the owner turns it on with a bypass for GitHub Actions (`docs/PUBLISHING.md`, "Set up once"). Until then, anyone with write access also pushes straight to the branch.
R18. `npm ci` runs the install scripts of the dependencies.
R20. The catalog downloaded with `--atualizar` and the connector's `npx -y specialist-agent` do not pin a version or hash. `SPECIALIST_CATALOG_URL` replaces the catalog address with any `https` one (`packages/core/src/catalog.ts:143-145`, `packages/cli/src/context.ts:59`).

**Other paths**
R21. The installers accept `SA_PACOTE`, a local `.tgz` installed without checking sha256 or address (`apps/web/public/instalar.sh:81-82`, `apps/web/public/instalar.ps1:82-83`), and `SA_SITE`, which changes the site the `/app.json` comes from (`instalar.sh:14`, `instalar.ps1:18`).
R22. The installer uses the system Node without checks if it is 20 or newer and is not in a version manager folder (`instalar.sh:52-62`, `instalar.ps1:37-55`), or the one already in `~/.specialist-agent/node`. `SA_NODE_PROPRIO` forces the agent's own Node.
R23. "Run workflow" with the `npm` field publishes to npm the `.tgz` of an already released tag (format `vX.Y.Z`), only with `SA_NPM=ligado` and if the version is not on npm yet (`.github/workflows/lancar-versao.yml:30-33`, `:203`).

## Files

- `.github/workflows/lancar-versao.yml` — `lancar` job (package, hash, Release) and `npm` job (downloads from the Release, checks, publishes)
- `.github/workflows/codigo.yml` — CodeQL and Scorecard
- `.github/dependabot.yml` — updates with a 7-day wait
- `packages/cli/package.json` — `publishConfig`
- `apps/web/public/instalar.sh:121`, `apps/web/public/instalar.ps1:89` — installers and the address rule
- `apps/gerenciador/src/agente/pacote.ts:19` — address rule (`urlDoPacote`); `apps/gerenciador/src/agente/atualizacao.ts:132` — sha256 check
- `scripts/feed-app.mjs:14`, `apps/web/src/lib/config.ts:37-42` — address rule in the feed and on the site
- `packages/cli/src/agent/paths.ts:52` — loader with version fallback
- `SECURITY.md`, `apps/web/src/features/legal/security-txt.ts` — how to report

## Tests

- `.github/workflows/testar-instalacao.yml` — real install (with a local package through `SA_PACOTE`)
- `apps/gerenciador/tests/agente/agente.test.ts` — refuses a package outside the rule and a wrong sha256; keeps only the version in use and the previous one
- `apps/web/test/package-url-allowlist.test.ts` — R4: the same accepted and refused URLs against the five copies (`urlDoPacote`, `agentPackage` in `apps/web/src/lib/config.ts`, `agentPackage` in `scripts/feed-app.mjs`, the `.sh` check run with Node and the `.ps1` pattern, plus real PowerShell on Windows)

## Known failures

- Private vulnerability reporting must be turned on in GitHub before the repository opens; until then, the `SECURITY.md` link gives 404 (`docs/COMMUNITY.md`, section "Before making the repository public").
- npm trusted publishing still points to the old owner: the next publish is refused until it is changed (`docs/PUBLISHING.md:53`).
- With the repository private, downloading the Release without sign-in fails: installer and update stop.
- The address written in the feed is still the old owner's (`scripts/link-agent-release.mjs:17`, `data/config.json:53`). The download depends on the GitHub redirect; if someone recreates `HerbertJulio/specialist-agent`, the agents stop updating (`docs/PUBLISHING.md:60`). The feed sha256 still blocks a swapped file.
- The installer comments say "duas origens diferentes" (two different sources) (`apps/web/public/instalar.sh:80`, `apps/web/public/instalar.ps1:79`), but feed and file come from the same repository (R5, R15).
