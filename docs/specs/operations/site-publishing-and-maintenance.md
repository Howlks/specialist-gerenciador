# Site publishing and maintenance mode

> Status: ready · Area: operations

## What it does

The site is exported as static pages in `apps/web/out` and published to the `gh-pages` branch, which GitHub Pages serves at `specialistagent.com.br` (this repository's custom domain since 2026-12-03, HTTPS enforced; `docs/PUBLISHING.md`, "Move the domain"). The build ends with maintenance mode, which can replace the pages with a notice before publishing. The rules of the mode are in [site/maintenance-mode.md](../site/maintenance-mode.md). Maintenance has been off since 2026-12-04 (`data/maintenance.json:2` has `enabled: false`), so every publish goes out as the full site.

## Rules

**"Publish site" Action**
R1. Triggers: push to `main` or `v3` that changes `apps/web/**`, `packages/**`, `data/**`, `catalog/**` or `scripts/**`; successful end of "Update catalog", of "Community showcase", of "Community tips" (`community-tips.md` R10), of "Social links" (`social-links.md` R4) and of "Author claim" (`author-claim.md` R12a); "Run workflow"; call from "Release".
R2. It only runs on its own with `SA_AUTOMACAO=ligada`.
R3. Steps: `npm ci`, the package check (R3a), `npm run build` with `MANUTENCAO=1` (the only step that applies maintenance mode) and `SA_PUBLISH=1` (a build without the public data of GitHub and npm stops here, `data-pipeline.md` R23a), check `index.html`, `CNAME`, `.nojekyll` and `catalog.json`, publish `apps/web/out` to `gh-pages` (with `clean: true`), with the commit it was built from in the message ("Publish the site <commit>").
R3a. Between `npm ci` and the build, `scripts/live-package.mjs` asks for the header of the package address in `data/config.json`. A release writes that address and pushes it before its Release exists (`versioning-and-release.md` R9), so one that stops in between names a file that is not there. A 404, or no good answer in three tries, makes this build use the version, address and sha256 of the `app.json` in `gh-pages`, with a warning on the run; with no usable package there, the site names none. Only the run's copy of the config changes. The next publish after the Release exists takes the new version.
R4. Permission: `contents: write`. One run at a time, and every run that waits keeps its place, in order (`queue: max`, up to 100): with GitHub's default a new run cancels the one that waits, and that one could be the release's. 20-minute limit.
R4a. After a robot that an issue started, the job `changed`, which only reads and waits in no queue, runs `scripts/site-changed.mjs`: it compares the commit online (R3) with the branch, in the paths of R1. With nothing new the site is not published. An approval, a removal or an author claim that changes the data is a commit in `data/`, so it is published, and so is whatever a failed publish left behind. With no sure answer (no `gh-pages`, a message without the commit, a commit that cannot be read, a job that failed), it publishes. The robots' daily runs and "Run workflow" always publish: the build also reads the stars and the contributors.
R4b. Every publish builds the branch as it is when its job starts, never the commit of its event, so what is online never goes back. Two examples. Of two approvals close together, whichever is published last puts both online. A push that waited while a robot saved an approval does not take that approval off. "Run workflow" on another branch or on a tag builds that one: it is how a person goes back to an older version (`docs/PUBLISHING.md`).

**Publishing by hand**
R5. `npm run build && npm run publish-site`. The script checks the four files and refuses an empty `CNAME`, like the Action (`site/routes-and-static-export.md` R16), deletes everything in `gh-pages` (except `.git`), copies `apps/web/out` over it and pushes. The effect is the same as `clean`.
R6. Each publish is a new commit on `gh-pages`. A site equal to the published one: it does nothing.

**Build**
R11. `npm run build` runs, in this order: `scripts/data.mjs`, the `apps/web` build (with `postbuild`) and `scripts/maintenance.mjs`. The mode acts only with `enabled: true` and `MANUTENCAO=1`, which only the build step of "Publish site" sets (R3): Validate, the `testar` job of "Release" and `npm test` build and test the real site. When it acts, every `.html` in `apps/web/out` except the legal pages becomes the notice, `404.html` included; when it does not act, the script exits with 0 without touching anything.

**Edge cases**
R12. "Release" calls this Action after its own job pushed the version commit, and the site is built from the branch, like every other publish (R4b). It used to receive the tag, because the commit that started the release does not have the version yet. The branch has it, and it also has what was merged or approved after the tag, which the tag alone would take off the site. One release ends before the next one starts (`versioning-and-release.md`), so the branch names no later version whose Release is still being made. If a release stopped halfway, R3a covers it.
R13. `publicar` requires the `gh-pages` branch on `origin`. Without it, `git fetch` fails and the script stops.
R14. `postbuild` stops the build if `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `courses.json`, `community.json`, `tips.json`, `install.ps1`, `install.sh`, `badge/install.svg`, `terms.html`, `pt/terms.html`, `.well-known/security.txt` or `robots.txt` is missing (`site/routes-and-static-export.md` R9). It does not require `CNAME`: only the Action (R3) and `publicar` (R5) require it.
R15. GitHub Pages serves the notice pages with status 200, and the replaced `404.html` with 404 for unknown paths: a static host cannot answer 503, so the notice relies on `noindex` (`site/maintenance-mode.md` R6).

## Files

- `.github/workflows/publicar-site.yml:57` — gate; `:12` — triggers; `:32` — the job `changed` (R4a); `:96` — build step with `MANUTENCAO=1`
- `.github/workflows/lancar-versao.yml:338` — calls publishing
- `scripts/site-changed.mjs:18` — `siteChanged` (R4a)
- `scripts/live-package.mjs:20` — `answers`; `:38` — `livePackage` (R3a)
- `scripts/publish-site.mjs:20` — `checkExport`; `:28` — manual publishing
- `scripts/maintenance.mjs:23` — when the mode acts
- `data/maintenance.json` — switch and text of the notice
- `apps/web/scripts/post-build.mjs:58` — checks the export; it also copies the navigation files
- `package.json:12` — build order

## Tests

- `apps/web/test/export.test.ts` — exported site. It only skips when `index.html` is missing (`apps/web/test/export.test.ts:14`). `npm test` never sets `MANUTENCAO`, so it always tests the real site.
- `tests/test-site-changed.mjs` — on real git repositories: nothing saved, an approval, a removal, a claim, a failed publish, no sure answer, two approvals close together, a push that waited, a release behind a newer merge, "Run workflow" on a tag (R4a, R4b, R12). The checkout follows the `ref` written in the workflow.
- `tests/test-live-package.mjs` — the package that answers, the one that does not, the published site without a usable one, the three tries, and the step before the build (R3a).
- `tests/test-maintenance.mjs` — when the mode acts and what it changes in the export (R11).
- `tests/test-publish-site.mjs` — the check before publishing by hand (R5); the git part has no test.
- `tests/test-workflows.mjs` — the Action's `workflow_run` names match the workflows and need their success, the gate (R1, R2), its permissions and concurrency (R4), and when each job runs by the event and the answer (R4a), and what is checked out (R4b, R12). GitHub's own queue is not tested there.

## Known failures

- Publishing by hand (R5) does not check the package address (R3a).
- The plugin launcher and `npx specialist-agent` take the version from npm, not from this address: R3a does not cover a version missing there.
- A robot that saved data and then failed in a later step does not start a publish. The next event or daily run publishes what it saved (R4a).
