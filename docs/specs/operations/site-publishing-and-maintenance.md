# Site publishing and maintenance mode

> Status: ready · Area: operations

## What it does

The site is exported as static pages in `apps/web/out` and published to the `gh-pages` branch, which GitHub Pages serves at `specialistagent.com.br` (this repository's custom domain since 2026-12-03, HTTPS enforced; `docs/PUBLISHING.md`, "Move the domain"). The build ends with maintenance mode, which can replace the pages with a notice before publishing. The rules of the mode are in [site/maintenance-mode.md](../site/maintenance-mode.md). Maintenance has been off since 2026-12-04 (`data/maintenance.json:2` has `enabled: false`), so every publish goes out as the full site.

## Rules

**"Publish site" Action**
R1. Triggers: push to `main` or `v3` that changes `apps/web/**`, `packages/**`, `data/**`, `catalog/**` or `scripts/**`; successful end of "Update catalog", of "Community showcase" and of "Community tips" (`community-tips.md` R10); "Run workflow"; call from "Release".
R2. It only runs on its own with `SA_AUTOMACAO=ligada`.
R3. Steps: `npm ci`, `npm run build` with `MANUTENCAO=1` (the only step that applies maintenance mode), check `index.html`, `CNAME`, `.nojekyll` and `catalog.json`, publish `apps/web/out` to `gh-pages` (with `clean: true`).
R4. Permission: `contents: write`. One run at a time. 20-minute limit.

**Publishing by hand**
R5. `npm run build && npm run publish-site`. The script checks the four files and refuses an empty `CNAME`, like the Action (`site/routes-and-static-export.md` R16), deletes everything in `gh-pages` (except `.git`), copies `apps/web/out` over it and pushes. The effect is the same as `clean`.
R6. Each publish is a new commit on `gh-pages`. A site equal to the published one: it does nothing.

**Build**
R11. `npm run build` runs, in this order: `scripts/data.mjs`, the `apps/web` build (with `postbuild`) and `scripts/maintenance.mjs`. The mode acts only with `enabled: true` and `MANUTENCAO=1`, which only the build step of "Publish site" sets (R3): Validate, the `testar` job of "Release" and `npm test` build and test the real site. When it acts, every `.html` in `apps/web/out` except the legal pages becomes the notice, `404.html` included; when it does not act, the script exits with 0 without touching anything.

**Edge cases**
R12. An Action called by another one accepts the `tag` input and checks it out. "Release" passes the tag of the new version, which its own job created: the site goes out from the tag, not from the branch. Empty (push, "Run workflow", after another workflow) it checks out the run's commit. The input was `ref`; it is named for what it carries, and CodeQL no longer takes it for a pull request's head (its heuristic flags a checkout from a field named like `ref`, `head` or `branch` in a workflow that `workflow_run` starts).
R13. `publicar` requires the `gh-pages` branch on `origin`. Without it, `git fetch` fails and the script stops.
R14. `postbuild` stops the build if `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `courses.json`, `community.json`, `tips.json`, `install.ps1`, `install.sh`, `badge/install.svg`, `terms.html`, `pt/terms.html`, `.well-known/security.txt`, `robots.txt`, a redirect page of an old address or an old file name is missing (`site/routes-and-static-export.md` R9). It does not require `CNAME`: only the Action (R3) and `publicar` (R5) require it.
R15. GitHub Pages serves the notice pages with status 200, and the replaced `404.html` with 404 for unknown paths: a static host cannot answer 503, so the notice relies on `noindex` (`site/maintenance-mode.md` R6).

## Files

- `.github/workflows/publicar-site.yml:38` — gate; `:11` — triggers; `:22` — `tag` input; `:54` — build step with `MANUTENCAO=1`
- `.github/workflows/lancar-versao.yml:249` — calls publishing with the tag
- `scripts/publish-site.mjs:20` — `checkExport`; `:28` — manual publishing
- `scripts/maintenance.mjs:23` — when the mode acts
- `data/maintenance.json` — switch and text of the notice
- `apps/web/scripts/post-build.mjs:48` — checks the export; it also makes the old file names and copies the navigation files
- `package.json:12` — build order

## Tests

- `apps/web/test/export.test.ts` — exported site. It only skips when `index.html` is missing (`apps/web/test/export.test.ts:14`). `npm test` never sets `MANUTENCAO`, so it always tests the real site.
- `tests/test-maintenance.mjs` — when the mode acts and what it changes in the export (R11).
- `tests/test-publish-site.mjs` — the check before publishing by hand (R5); the git part has no test.
- `tests/test-workflows.mjs` — the Action's `workflow_run` names match the two workflows and need their success, the gate (R1, R2), its permissions and concurrency (R4).

## Known failures

- `SA_AUTOMACAO` (R2) does not exist yet: a push to `v3` does not publish the site. It only goes out through "Run workflow", of this Action or of "Release".
