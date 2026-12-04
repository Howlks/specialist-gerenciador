# Site publishing and maintenance mode

> Status: ready · Area: operations

## What it does

The site is exported as static pages in `apps/web/out` and published to the `gh-pages` branch, which GitHub Pages serves (today at `https://howlks.github.io/specialist-gerenciador/`; at `specialistagent.com.br` once the domain moves here, `docs/PUBLISHING.md`, "Move the domain"). The build ends with maintenance mode, which can replace the pages with a notice before publishing. The rules of the mode are in [site/maintenance-mode.md](../site/maintenance-mode.md). Today `data/manutencao.json:2` has `ligada: true`, so any publish by Action goes out as the notice: this is the state until the site opens. Maintenance is turned off in the same pull request that opens the site (repository public and Pages on, both done; domain moved here and `SA_AUTOMACAO` created, both still missing), so the first real publish is the full site and the transition release starts its 30 days with the site up (`docs/PUBLISHING.md`, "Owner transition").

## Rules

**"Publicar o site" Action**
R1. Triggers: push to `main` or `v3` that changes `apps/web/**`, `packages/**`, `data/**`, `catalog/**` or `scripts/**`; successful end of "Atualizar catálogo" and of "Vitrine da comunidade"; "Run workflow"; call from "Lançar versão".
R2. It only runs on its own with `SA_AUTOMACAO=ligada`.
R3. Steps: `npm ci`, `npm run build` with `MANUTENCAO=1` (the only step that applies maintenance mode), check `index.html`, `CNAME`, `.nojekyll` and `catalog.json`, publish `apps/web/out` to `gh-pages` (with `clean: true`).
R4. Permission: `contents: write`. One run at a time. 20-minute limit.

**Publishing by hand**
R5. `npm run build && npm run publish-site`. The script checks the four files and refuses an empty `CNAME`, like the Action (`site/routes-and-static-export.md` R16), deletes everything in `gh-pages` (except `.git`), copies `apps/web/out` over it and pushes. The effect is the same as `clean`.
R6. Each publish is a new commit on `gh-pages`. A site equal to the published one: it does nothing.

**Build**
R11. `npm run build` runs, in this order: `scripts/data.mjs`, the `apps/web` build (with `postbuild`) and `scripts/maintenance.mjs`. The mode acts only with `ligada: true` and `MANUTENCAO=1`, which only the build step of "Publicar o site" sets (R3): Validar, the `testar` job of "Lançar versão" and `npm test` build and test the real site. When it acts, every `.html` in `apps/web/out` except the legal pages becomes the notice, `404.html` included; when it does not act, the script exits with 0 without touching anything.

**Edge cases**
R12. An Action called by another one accepts the `ref` input (tag or branch) and checks it out. "Lançar versão" passes the tag of the new version: the site goes out from the tag, not from the branch.
R13. `publicar` requires the `gh-pages` branch on `origin`. Without it, `git fetch` fails and the script stops.
R14. `postbuild` stops the build if `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `cursos.json`, `termos.html`, `terms.html`, `.well-known/security.txt` or `robots.txt` is missing. It does not require `CNAME`: only the Action (R3) and `publicar` (R5) require it.
R15. GitHub Pages serves the notice pages with status 200, and the replaced `404.html` with 404 for unknown paths: a static host cannot answer 503, so the notice relies on `noindex` (`site/maintenance-mode.md` R6).

## Files

- `.github/workflows/publicar-site.yml:33` — gate and triggers; `:17` `ref` input; `:47` build step with `MANUTENCAO=1`
- `.github/workflows/lancar-versao.yml:237` — calls publishing with the tag
- `scripts/publish-site.mjs:20` — `checkExport`; `:28` — manual publishing
- `scripts/maintenance.mjs:22` — when the mode acts
- `data/manutencao.json` — switch and text of the notice
- `apps/web/scripts/post-build.mjs:32` — checks the export and copies the navigation files
- `package.json:12` — build order

## Tests

- `apps/web/test/export.test.ts` — exported site. It only skips when `index.html` is missing (`apps/web/test/export.test.ts:12`). `npm test` never sets `MANUTENCAO`, so it always tests the real site.
- `tests/test-maintenance.mjs` — when the mode acts and what it changes in the export (R11).
- `tests/test-publish-site.mjs` — the check before publishing by hand (R5); the git part has no test.

## Known failures

- Waits on the owner: Pages serves the maintenance notice at `https://howlks.github.io/specialist-gerenciador/`, without the domain. `specialistagent.com.br` still serves the maintenance page of `HerbertJulio/specialist-manutencao`, and GitHub refuses the domain on this repository until it is verified for the Howlks organization (`docs/PUBLISHING.md`, "Move the domain").
- The installed agent reads `/app.json` from the site to update itself, always at `specialistagent.com.br` (`manager/agent-self-update.md` R1). In maintenance the file stays published (today at the `howlks.github.io` address), but the domain does not serve it, so nobody updates until the domain moves here.
