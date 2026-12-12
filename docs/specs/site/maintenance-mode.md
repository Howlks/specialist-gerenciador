# Maintenance mode

> Status: ready · Area: site

## What it does
Replaces the pages of the published site with a maintenance notice in Portuguese and English.
The legal pages, the redirect pages of the old addresses and the files that the manager and the installers read stay online.
Since 2026-12-12 it is on with a preview key (`data/maintenance.json:2`, R14 to R19): visitors see the notice, and only a browser that opened the site with the key sees the real site, while the site is not finished. It was off from 2026-12-04, when the site opened, to 2026-12-12 (see `docs/specs/operations/site-publishing-and-maintenance.md`).
The publishing that uses this mode is in `docs/specs/operations/site-publishing-and-maintenance.md` and in `docs/specs/operations/versioning-and-release.md`.

## Rules
R1. Configuration in `data/maintenance.json`: `ligada`, `texto` (the notice sentence in Portuguese) and the optional `textoEn` (the same sentence in English).
R2. The script runs at the end of `npm run build`.
R3. It only acts when `ligada` is the boolean `true` and the `MANUTENCAO=1` variable is set. Only the build step of "Publish site" sets it; Validate, the `testar` job of "Release" and a local `npm test` build the real site. Any other value of `ligada` (`"true"`, `"false"`, `1`, `"sim"`) leaves the mode off and prints a warning.
R4. It replaces every `.html` file in `apps/web/out`, in any folder, with the same notice page, `404.html` included, except the pages of the `(legal-pt)`, `(legal-en)` and `(redirects)` groups of `apps/web`, by their route, nested ones included: the legal pages (`/pt/terms`, `/pt/privacy`, `/pt/transparency`, `/pt/security`, `/terms`, `/privacy`, `/transparency`, `/security`) and the redirect pages of the old addresses (`site/routes-and-static-export.md` R18), which carry no content. They stay live with their navigation data. The installed 3.2.0 manager links to `/seguranca` (a redirect to `/pt/security`) and `/security`, and the terms and the privacy policy of software people already run stay reachable. Its links to the home page and to `/#instalar` land on the notice: that is the point of the mode.
R5. It deletes the navigation data (`*.txt`) of the replaced pages: the `__next.*` files and folders and the `<page>.txt` next to a replaced `<page>.html`. `sitemap.xml` keeps only the `<url>` entries of the legal pages, so it does not list pages that answer with `noindex`. `robots.txt` keeps allowing everything, so crawlers can still read the `noindex`. `app.json`, `catalog.json`, `courses.json`, `install.sh`, `install.ps1`, their old names (`site/routes-and-static-export.md` R19), `.well-known/security.txt` and the other files come out with the real content.
R6. The notice page has `noindex`, light and dark theme, and each block in Portuguese and then in English (`lang="en"`): the tag "Em manutenção" / "Under maintenance", the title "Estamos preparando uma versão nova" / "We are preparing a new version", the config texts and the contact e-mail. The page title is "Em manutenção · Under maintenance · <brand>". The brand name (`marca.nome`) and the contact e-mail (`responsavel.email`) come from `data/config.json`; with no e-mail, or when the config cannot be read, the contact line is left out and the brand is "Specialist Agent".
R7. The config texts and the e-mail are escaped before they go into the HTML. With no text, "O site volta em breve." and "The site will be back soon." apply.
R8. When the mode acts and `apps/web/out` is missing, the script stops with an error and exit code 1. When it does not act, it exits with 0 without checking the folder.
R9. To publish in maintenance from the computer: `MANUTENCAO=1 npm run build && npm run publish-site`.
R10. To leave maintenance: set `"ligada": false`, commit and publish again.
R11. With no `data/maintenance.json`, the config becomes empty and the script exits with 0 without replacing anything and without a warning.
R12. When it finishes, the script prints how many pages it replaced, how many navigation files it removed and which pages stayed live.
R13. "Publish site" sets `MANUTENCAO=1` in its build step, so it also publishes in maintenance when "Release" calls it.
R14. Preview key: the optional `previewHash` in `data/maintenance.json` is the SHA-256, in 64 lowercase hex, of a key only the owner keeps (outside the repository). The key never goes into the repository, the build or the pages.
R15. With a valid `previewHash`, the pages R4 would replace keep their real content, and each gets, right after its opening `<head>`, a gate: a style that hides the page only while the script decides, and a small script. No `noindex`, no redirect and no `<noscript>` exit: the pages stay whole and indexable, and a crawler that does not run JavaScript reads them as they are (owner decision, 2026-12-12: maintenance must not take the site out of search). The notice of R6 is written to `/maintenance.html`, without the gate; it keeps its own `noindex`, so the notice itself does not show up in search. The navigation data (`*.txt`) stays, so the site works for whoever passes the gate. The legal and redirect pages and the public files are as in R4 and R5, and the sitemap keeps every page.
R16. The gate script first takes `preview` out of the address (`history.replaceState`), keeping the rest of the address, so the key does not stay in the address bar or the history entry.
R17. With `?preview=<key>`, the browser computes the SHA-256 of the key (`crypto.subtle`) and, when it equals `previewHash`, keeps the hash in `localStorage` (`sa-preview`) and shows the page; a wrong key forgets any kept hash and covers the page with the notice. Covering means a full-window frame with `/maintenance.html` on top of the page, without changing the address. `?preview=off` forgets it and covers the page. Without the parameter, the page shows uncovered only when the kept hash equals the current `previewHash`, so changing the key closes every browser that had the old one. Any error covers the page.
R18. This is a curtain for visitors, not protection: the HTML of each page is still downloadable and readable without JavaScript, as search engines need it, and the code is public. Nothing secret goes on the site in this mode.
R19. A `previewHash` that is not 64 lowercase hex prints a warning and the mode works as R4, with no preview.

## Files
- `scripts/maintenance.mjs:23` — preview hash and the gate (R14 to R17); `:68` — when it acts
- `scripts/maintenance.mjs:28` — notice page
- `scripts/maintenance.mjs:120` — `livePages`, the legal and redirect pages that stay live
- `scripts/maintenance.mjs:96` — sitemap
- `scripts/maintenance.mjs:116` — page replacement and navigation data
- `scripts/maintenance.mjs:161` — config reading and run
- `data/maintenance.json` — configuration
- `package.json:12` — `build` calls the script at the end
- `.github/workflows/publicar-site.yml:47` — build step with `MANUTENCAO=1`
- `.github/workflows/lancar-versao.yml:239` — calls "Publish site"

## Tests
- `tests/test-maintenance.mjs` — the preview hash, the gate in the head, the gate script run in a fake browser (no key, right key, kept hash, wrong key, `off`, old hash), the site with the gate, `/maintenance.html` and the whole sitemap, the bad hash fallback (R14 to R19); the repository's `data/maintenance.json` read by `run`, its hash in the gate, and no file meaning off (R1, R11, R14); when it acts (the boolean, `MANUTENCAO=1`, an Action without the variable), the bilingual notice with the brand and the e-mail of the config, the sitemap, the live pages (`/pt/` legal pages and redirect pages included) and the public files, the removed navigation data, and the exit code without the export.

## Known failures
None.
