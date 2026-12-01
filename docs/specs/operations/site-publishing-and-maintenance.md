# Site publishing and maintenance mode

> Status: partial · Area: operations

## What it does

The site is exported as static pages in `apps/web/out` and published to the `gh-pages` branch, which GitHub Pages serves at `specialistagent.com.br`. The build ends with maintenance mode, which can replace the pages with a notice before publishing. The rules of the mode are in [site/maintenance-mode.md](../site/maintenance-mode.md).

## Rules

**"Publicar o site" Action**
R1. Triggers: push to `main` or `v3` that changes `apps/web/**`, `packages/**`, `data/**`, `catalog/**` or `scripts/**`; successful end of "Atualizar catálogo" and of "Vitrine da comunidade"; "Run workflow"; call from "Lançar versão".
R2. It only runs on its own with `SA_AUTOMACAO=ligada`.
R3. Steps: `npm ci`, `npm run build`, check `index.html`, `CNAME`, `.nojekyll` and `catalog.json`, publish `apps/web/out` to `gh-pages` (with `clean: true`).
R4. Permission: `contents: write`. One run at a time. 20-minute limit.

**Publishing by hand**
R5. `npm run build && npm run publicar`. The script checks the four files, deletes everything in `gh-pages` (except `.git`), copies `apps/web/out` over it and pushes. The effect is the same as `clean`.
R6. Each publish is a new commit on `gh-pages`. A site equal to the published one: it does nothing.

**Build**
R11. `npm run build` runs, in this order: `scripts/data.mjs`, the `apps/web` build (with `postbuild`) and `scripts/maintenance.mjs`. When the mode acts, every `.html` in `apps/web/out` becomes the notice, `404.html` included; when it does not act, the script exits with 0 without touching anything.

**Edge cases**
R12. An Action called by another one accepts the `ref` input (tag or branch) and checks it out. "Lançar versão" passes the tag of the new version: the site goes out from the tag, not from the branch.
R13. `publicar` requires the `gh-pages` branch on `origin`. Without it, `git fetch` fails and the script stops.
R14. `postbuild` stops the build if `.nojekyll`, `index.html`, `404.html`, `catalog.json`, `app.json`, `cursos.json`, `termos.html`, `terms.html`, `.well-known/security.txt` or `robots.txt` is missing. It does not require `CNAME`: only the Action (R3) and `publicar` (R5) require it.

## Files

- `.github/workflows/publicar-site.yml:33` — gate and triggers; `:17` `ref` input
- `.github/workflows/lancar-versao.yml:175` — calls publishing with the tag
- `scripts/publish-site.mjs:23` — manual publishing
- `scripts/maintenance.mjs:17` — when the mode acts
- `data/manutencao.json` — switch and text of the notice
- `apps/web/scripts/pos-build.mjs:32` — checks the export and copies the navigation files
- `package.json:13` — build order

## Tests

- `apps/web/test/exportacao.test.ts` — exported site. It only skips when `index.html` is missing (`apps/web/test/exportacao.test.ts:12`); it does not check whether maintenance acted. With the notice in place, it fails.
- No test for `maintenance.mjs` and `publish-site.mjs`.

## Known failures

- The site is offline: the repository is private, free GitHub Pages only publishes public repositories, and the domain returns 404.
- `data/manutencao.json:2` has `ligada: true`. Any publish by Action goes out as the notice.
- On today's `origin/v3` the `SA_AUTOMACAO` gate does not exist (`.github/workflows/publicar-site.yml:30` there): "Publicar o site" runs on every trigger and writes the maintenance page to `gh-pages`.
- With `ligada: true`, no version goes out. The `testar` job of "Lançar versão" runs `npm test` (`.github/workflows/lancar-versao.yml:70`), which runs the build in an Action that is not "Validar"; `scripts/maintenance.mjs:16` replaces the pages, and `apps/web/test/exportacao.test.ts:41` and `:45` require `<!DOCTYPE html>` and `Specialist <b>Agent</b>`, which the notice does not have (`scripts/maintenance.mjs:25`). Conclusion from reading the code; it was not run.
- The installed agent reads `/app.json` from the site to update itself. In maintenance the file stays published; with Pages off, nobody updates.
- The notice pages answer 200 and the replaced `404.html` answers 404 with the notice (`scripts/maintenance.mjs:67`). Search engines see `noindex`, but not an unavailability code.
