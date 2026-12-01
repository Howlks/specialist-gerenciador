# Maintenance mode

> Status: ready · Area: site

## What it does
Replaces every page of the published site with a maintenance notice.
The files that the manager and the installers read stay online.
Today it is on: `data/manutencao.json:2` has `"ligada": true`.
The publishing that uses this mode is in `docs/specs/operations/site-publishing-and-maintenance.md` and in `docs/specs/operations/versioning-and-release.md`.

## Rules
R1. Configuration in `data/manutencao.json`: `ligada` and `texto` (the notice sentence).
R2. The script runs at the end of `npm run build`.
R3. It only acts when `ligada` has a truthy value for JavaScript and one of these holds: the build runs in a GitHub Action whose `GITHUB_WORKFLOW` is not "Validar", or the `MANUTENCAO=1` variable is set.
R4. It replaces every `.html` file in `apps/web/out`, in any folder, with the same notice page, `404.html` included.
R5. It does not touch any file that does not end in `.html`: `app.json`, `catalog.json`, `cursos.json`, `instalar.sh`, `instalar.ps1`, the `*.txt` navigation data, `sitemap.xml` and `robots.txt` come out with the real content.
R6. The notice page has `noindex`, light and dark theme, the title "Estamos preparando uma versão nova", the config text and the contact e-mail.
R7. The config text is escaped before it goes into the HTML. With no text, "O site volta em breve." applies.
R8. When the mode acts and `apps/web/out` is missing, the script stops with an error and exit code 1. When it does not act, it exits with 0 without checking the folder.
R9. To publish in maintenance from the computer: `MANUTENCAO=1 npm run build && npm run publicar`.
R10. To leave maintenance: set `"ligada": false`, commit and publish again.
R11. With no `data/manutencao.json`, the config becomes empty and the script exits with 0 without replacing anything and without a warning.
R12. When it finishes, the script prints how many pages it replaced.
R13. When called by "Lançar versão", "Publicar o site" runs with the caller's name, which is not "Validar", and also publishes in maintenance.

## Files
- `scripts/maintenance.mjs:15` — config reading
- `scripts/maintenance.mjs:17` — when it acts
- `scripts/maintenance.mjs:25` — notice page
- `scripts/maintenance.mjs:63` — page replacement
- `data/manutencao.json` — configuration
- `package.json:13` — `build` calls the script at the end
- `.github/workflows/lancar-versao.yml:177` — calls "Publicar o site"

## Tests
- No test.

## Known failures
- With maintenance on, no version ships. The `testar` job of "Lançar versão" runs `npm test` (`.github/workflows/lancar-versao.yml:70`), which builds with the pages replaced. The export test requires `<!DOCTYPE html>` and `Specialist <b>Agent</b>` (`apps/web/test/exportacao.test.ts:41`, `:45`) and forbids "em breve" outside the Apoie page (`:64`); the current text (`data/manutencao.json:3`) and the default text (`scripts/maintenance.mjs:24`) have "em breve". Conclusion from reading; not run. The fix has no spec yet and goes in a separate PR: `scripts/maintenance.mjs` acts only with a variable that the build step of `.github/workflows/publicar-site.yml` sets. It changes R3 here and `operations/site-publishing-and-maintenance.md` R11.
- `ligada` is not checked as a boolean: `"false"` as text, `1` or `"sim"` also turn the mode on. `scripts/maintenance.mjs:17`
- The notice page is only in Portuguese, against the rule that every screen text is in Portuguese and English. `scripts/maintenance.mjs:26`, `:31`, `:53-56`
- The contact e-mail is fixed in the script, without reading the config. `scripts/maintenance.mjs:56`
- `sitemap.xml` stays published and points to pages that are now a notice with `noindex`; the `*.txt` navigation files keep the real content of the pages. `scripts/maintenance.mjs:67`
- With maintenance on, the manager keeps reading the previews (`apps/gerenciador/src/interface/src/features/midia/Midia.tsx:31`) and the catalog (`apps/gerenciador/src/agente/catalog.ts:45`) from the site, but its links to site pages land on the notice (`apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:78`, `apps/gerenciador/src/interface/src/features/settings/SettingsScreen.tsx:128`, `apps/gerenciador/src/interface/src/features/updates/UpdateBanner.tsx:49`).
