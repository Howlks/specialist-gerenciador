# Weekly newsletter

> Status: planned · Area: operations and site

## What it does

Every Friday an Action builds the newsletter draft from what changed in the week's data and opens a pull request. A person reviews, completes and merges it. The site publishes it at `/newsletter` and in a feed. No text goes out without review.

## Rules

R1. `node scripts/boletim.mjs` compares today's `data/catalogo.json`, `data/estatisticas.json`, `data/seguranca.json` and `data/seguranca-revisao.json` with those of the commit from 7 days before, read with `git show`. It writes `data/boletim/<semana>.md`, with `semana` in the format `AAAA-Www`.
R2. The file starts with a header (`semana`, `titulo`, `tituloEn`, `publicado: false`) and has three fixed sections, in this order: "Segurança", "O que mudou", "Em alta".
R3. "Segurança": the items whose effective seal changed, with the old one and the new one, and the new findings of level `atencao` or `risco`, per item, with the finding id. Never `trecho` or `linha`. Each cited item carries the link to its card on the site. With no change, the section says there was none.
R4. "O que mudou": items and packs that entered or left the catalog, and the repositories newly archived, renamed and not found, by the same count as the report of `operations/stats-update.md` R11.
R5. "Em alta": the 8 biggest star gains of the week, with the difference.
R6. The draft is fixed-template text: no AI and no network beyond `git`. With no commit from 7 days before in the history, the script exits with an error and does not write.
R7. Running again in the same week rewrites only the three generated sections; the header and what the person wrote outside them stay.
R8. Action "Boletim": Friday schedule and "Run workflow". It only runs on its own with `SA_AUTOMACAO=ligada`. Permissions `contents: write` and `pull-requests: write`. It opens a pull request from the `boletim/<semana>` branch and never pushes to the product branch. An open pull request for the same week is updated, not repeated.
R9. The site only publishes a newsletter with `publicado: true`. `/newsletter` lists from newest to oldest; `/newsletter/<semana>` shows one; `/newsletter.xml` is the feed, with the 20 newest.
R10. The body accepts only headings, paragraphs, lists, https links and inline code. HTML in the file shows as text.
R11. The build stops when: `publicado: true` with an empty `titulo`; the "Segurança" section cites an id that is not in the catalog; the header's `semana` differs from the file name.
R12. `nav.boletim` goes into the site header and the pages go into the sitemap. Screen texts exist in Portuguese and English; the body comes out in the language it was written in.

## Files

- `scripts/boletim.mjs` (new) — comparison, template and rewriting the sections (R1 to R7)
- `.github/workflows/boletim.yml` (new) — Action and pull request (R8)
- `data/boletim/` (new) — one file per week
- `scripts/update.mjs:142` — stars, archived and renamed report, today in the log and, for archived, renamed and not found, in the "Catalog review · Revisar no catálogo" issue (R4, R5)
- `scripts/public-catalog.mjs` — `effectiveLevel`, for the old and new seal (R3)
- `apps/web/src/app/(site)/newsletter/page.tsx`, `[semana]/page.tsx` and `apps/web/src/app/newsletter.xml/route.ts` (new) — pages and feed (R9, R10)
- `apps/web/src/features/layout/Header.tsx:17` and `apps/web/src/lib/seo.ts:8` — menu and sitemap (R12)
- `scripts/data.mjs:66` — check of R11 in the build

## Tests

- `tests/test-boletim.mjs` (new), with two sets of fake data — seal that changed; new finding without `trecho`; item and pack that entered and left; 8 biggest gains; section with no change; rewrite that keeps the person's text; error without the old commit (R1 to R7).
- `apps/web/test/newsletter.test.tsx` (new) — only `publicado: true` shows; order; feed with 20; HTML shown as text (R9, R10).
- `apps/web/test/data.test.ts` — the three errors of R11. `apps/web/test/legal.test.ts:168` — sitemap (R12).
- The Action (R8) has no test.

## Known failures

- Today the weekly stars report only goes to the Action log (`scripts/update.mjs:205`); archived and renamed also go to the "Catalog review · Revisar no catálogo" issue (`scripts/update.mjs:175`).
- No project Action opens a pull request: the ones that write push directly to the branch (`operations/stats-update.md`, "Known failures").
- The Actions checkout is shallow: "Boletim" needs at least 8 days of history.
- Outside this spec: sending by email; Discord notification (`planned/discord-notifications.md`); quarterly report (`planned/ecosystem-report.md`).
