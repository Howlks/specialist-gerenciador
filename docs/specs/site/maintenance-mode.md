# Maintenance mode

> Status: ready · Area: site

## What it does
Replaces the pages of the published site with a maintenance notice in Portuguese and English.
The legal pages, the redirect pages of the old addresses and the files that the manager and the installers read stay online.
Today it is off: `data/manutencao.json:2` has `"ligada": false` since 2026-12-04, when the site opened (see `docs/specs/operations/site-publishing-and-maintenance.md`). The mode stays available for a later outage.
The publishing that uses this mode is in `docs/specs/operations/site-publishing-and-maintenance.md` and in `docs/specs/operations/versioning-and-release.md`.

## Rules
R1. Configuration in `data/manutencao.json`: `ligada`, `texto` (the notice sentence in Portuguese) and the optional `textoEn` (the same sentence in English).
R2. The script runs at the end of `npm run build`.
R3. It only acts when `ligada` is the boolean `true` and the `MANUTENCAO=1` variable is set. Only the build step of "Publicar o site" sets it; Validar, the `testar` job of "Lançar versão" and a local `npm test` build the real site. Any other value of `ligada` (`"true"`, `"false"`, `1`, `"sim"`) leaves the mode off and prints a warning.
R4. It replaces every `.html` file in `apps/web/out`, in any folder, with the same notice page, `404.html` included, except the pages of the `(legal-pt)`, `(legal-en)` and `(redirects)` groups of `apps/web`, by their route, nested ones included: the legal pages (`/pt/terms`, `/pt/privacy`, `/pt/transparency`, `/pt/security`, `/terms`, `/privacy`, `/transparency`, `/security`) and the redirect pages of the old addresses (`site/routes-and-static-export.md` R18), which carry no content. They stay live with their navigation data. The installed 3.2.0 manager links to `/seguranca` (a redirect to `/pt/security`) and `/security`, and the terms and the privacy policy of software people already run stay reachable. Its links to the home page and to `/#instalar` land on the notice: that is the point of the mode.
R5. It deletes the navigation data (`*.txt`) of the replaced pages: the `__next.*` files and folders and the `<page>.txt` next to a replaced `<page>.html`. `sitemap.xml` keeps only the `<url>` entries of the legal pages, so it does not list pages that answer with `noindex`. `robots.txt` keeps allowing everything, so crawlers can still read the `noindex`. `app.json`, `catalog.json`, `courses.json`, `install.sh`, `install.ps1`, their old names (`site/routes-and-static-export.md` R19), `.well-known/security.txt` and the other files come out with the real content.
R6. The notice page has `noindex`, light and dark theme, and each block in Portuguese and then in English (`lang="en"`): the tag "Em manutenção" / "Under maintenance", the title "Estamos preparando uma versão nova" / "We are preparing a new version", the config texts and the contact e-mail. The page title is "Em manutenção · Under maintenance · <brand>". The brand name (`marca.nome`) and the contact e-mail (`responsavel.email`) come from `data/config.json`; with no e-mail, or when the config cannot be read, the contact line is left out and the brand is "Specialist Agent".
R7. The config texts and the e-mail are escaped before they go into the HTML. With no text, "O site volta em breve." and "The site will be back soon." apply.
R8. When the mode acts and `apps/web/out` is missing, the script stops with an error and exit code 1. When it does not act, it exits with 0 without checking the folder.
R9. To publish in maintenance from the computer: `MANUTENCAO=1 npm run build && npm run publish-site`.
R10. To leave maintenance: set `"ligada": false`, commit and publish again.
R11. With no `data/manutencao.json`, the config becomes empty and the script exits with 0 without replacing anything and without a warning.
R12. When it finishes, the script prints how many pages it replaced, how many navigation files it removed and which pages stayed live.
R13. "Publicar o site" sets `MANUTENCAO=1` in its build step, so it also publishes in maintenance when "Lançar versão" calls it.

## Files
- `scripts/maintenance.mjs:23` — when it acts
- `scripts/maintenance.mjs:28` — notice page
- `scripts/maintenance.mjs:81` — `livePages`, the legal and redirect pages that stay live
- `scripts/maintenance.mjs:96` — sitemap
- `scripts/maintenance.mjs:116` — page replacement and navigation data
- `scripts/maintenance.mjs:161` — config reading and run
- `data/manutencao.json` — configuration
- `package.json:12` — `build` calls the script at the end
- `.github/workflows/publicar-site.yml:47` — build step with `MANUTENCAO=1`
- `.github/workflows/lancar-versao.yml:239` — calls "Publicar o site"

## Tests
- `tests/test-maintenance.mjs` — when it acts (the boolean, `MANUTENCAO=1`, an Action without the variable), the bilingual notice with the brand and the e-mail of the config, the sitemap, the live pages (`/pt/` legal pages and redirect pages included) and the public files, the removed navigation data, and the exit code without the export.

## Known failures
- None known.
