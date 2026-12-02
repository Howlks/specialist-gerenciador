# Versioning and release

> Status: ready · Area: operations

## What it does

The "Lançar versão" Action picks the number from the commits, tests, installs for real on the three systems, builds the package, creates the tag and the Release, publishes the same file to npm and publishes the site. There is a single version for the manager and for the npm package.

## Rules

**Version number** (`scripts/version.mjs`)
R1. Reads the commits since the last `v*` tag, in the pattern `tipo(escopo): mensagem`. The last tag is the highest semver version, not the most recent in the history; a `v*` tag outside semver is ignored.
R2. `feat` bumps the middle number; `fix`, `perf`, `refactor` and `revert` bump the last one; `!` after the type or `BREAKING CHANGE:` in the body bumps the first one.
R3. A `docs`, `ci`, `chore`, `test`, `style`, `build` commit, of an unknown type or outside the pattern (such as `Merge ...`) has no weight. With no commit that has weight: no release (`lancar=false`).
R4. Without the tag for the version in `package.json`, it releases that same version.
R5. `--tipo patch|minor|major` forces the weight. `--aplicar <v>` writes the version to `package.json`, `packages/cli/package.json` and `apps/gerenciador/package.json`, and pins the plugin launcher (`plugins/specialist-agent/bin/conector.mjs`, `CLI_VERSION`) to it (`core/plugin-and-marketplace.md` R13). A `--tipo` other than `auto`, `patch`, `minor` and `major` throws an error; so does `--aplicar` with a version outside semver.
R6. `--notas` generates the notes in Markdown, grouped into "Mudanças grandes", "Novidades" and "Correções e melhorias". With no commit that has weight, it prints `Ajustes internos.`.

**Action**
R7. Trigger: push to `main` or `v3` that changes `apps/**`, `packages/**` or `package-lock.json`, and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`.
R8. Job order: `versao`; `testar` (`npm ci`, `typecheck`, `test`) and `instalacao` in parallel; `lancar`; then `npm` and `site`.
R9. `lancar` runs `git pull --rebase origin <branch>`, writes the version, runs `npm install --package-lock-only`, runs `npm pack`, generates `SHA256SUMS.txt` and runs `link-agent-release.mjs`. Then it makes the commit `chore(release): vX.Y.Z` (with `package-lock.json`), creates the tag and pushes to the branch.
R10. `link-agent-release.mjs` writes to `data/config.json` the version, the address of the `.tgz` in the Release and its sha256. It refuses a tag other than `v<versão>` and a file with another name. A third argument, `dono/repositorio`, replaces `PACKAGE_REPO` in the address.
R11. The Release carries the `.tgz` and `SHA256SUMS.txt`, marked as the latest. The notes are the ones from `--notas` plus a fixed "Como instalar" section, with the PowerShell, curl and `npx` commands.
R12. The `npm` job only runs with `SA_NPM=ligado`. It refuses a tag outside `vX.Y.Z`. It downloads only the `.tgz` and `SHA256SUMS.txt` from the Release, checks them with `sha256sum -c` and publishes that file.
R13. Publishing to npm uses OIDC (trusted publishing), with no stored token, with provenance (`publishConfig.provenance`).
R14. A version that is already on npm is skipped. The `npm` field of "Run workflow" publishes an already released tag (format `vX.Y.Z`).
R15. The `site` job calls "Publicar o site" on the new tag. It depends only on `versao` and `lancar`: with `SA_NPM` off, the version goes out in the Release and on the site, but not on npm. "Publicar o site" repeats the `SA_AUTOMACAO` gate and runs `npm run build`, which runs `scripts/maintenance.mjs` at the end.
R16. Permissions: the workflow has only `contents: write`; the `npm` job switches to `contents: read` and `id-token: write`. One run at a time (`concurrency: lancar-versao`, without canceling the one running).
R17. Optional secret: `SA_GOOGLE_DESKTOP_SECRET`, used only in the step that builds the package.

## Files

- `scripts/version.mjs:35` — `classify`; `:55` — `nextVersion`; `:90` — `lastTag`; `:105` — `apply`
- `scripts/link-agent-release.mjs:15` — arguments; `:17` — `PACKAGE_REPO`
- `.github/workflows/lancar-versao.yml` — Action; `:32` permissions; `:110` release step; `:145` `npm` permissions
- `.github/workflows/publicar-site.yml:33` — site gate
- `package.json:13` — `build` with `maintenance.mjs`
- `docs/PUBLISHING.md` — step by step and the owner transition

## Tests

- `tests/test-version.mjs` — weight of each commit, next version, notes, pin of the plugin launcher
- The workflow, `link-agent-release.mjs` and the choice of the last tag have no test.

## Known failures

- With `data/manutencao.json` on, the `testar` job runs the build with the maintenance notice in place of the pages, and the exported site tests fail (`scripts/maintenance.mjs:16`, `apps/web/test/export.test.ts`). Releasing a version requires turning maintenance off first.
- The written address is still `HerbertJulio/specialist-agent` (`scripts/link-agent-release.mjs:17`). This is the transition described in `docs/PUBLISHING.md`; it depends on the GitHub redirect.
- The `.tgz` and `SHA256SUMS.txt` are not signed (see `supply-chain.md`).
- The robot commits and pushes straight to the product branch (`.github/workflows/lancar-versao.yml:126`).
- The release commit does not add the plugin launcher (`.github/workflows/lancar-versao.yml:123`): the `CLI_VERSION` that `--aplicar` writes stays out of the commit, so the plugin keeps the previous version and `packages/cli/test/marketplace.test.ts` fails until the file goes into `git add`.
