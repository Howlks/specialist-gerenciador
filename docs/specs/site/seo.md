# SEO (title, canonical, sitemap)

> Status: partial · Area: site

## What it does
Metadata for search engines and social networks: title, description, canonical, alternate languages, Open Graph, structured data, sitemap and robots.

## Rules
R1. The default title is the brand name. Each page uses `<página> · <marca>`.
R2. The description of the pages of the `(site)` group is the slogan from `marca.slogan`.
R3. Open Graph of the `(site)` group: type `website`, `siteName` and `title` equal to `marca.nome` on every page, description equal to the slogan, image `/og.png`, locale `pt_BR` with alternate `en_US`. Twitter with a `summary_large_image` card.
R4. `WebApplication` structured data in JSON-LD: brand name and description, URL (only with `marca.url`), `applicationCategory` `DeveloperApplication`, `operatingSystem` `Windows, macOS, Linux`, `inLanguage` `pt-BR` and `en`, and an offer with `price` `0` and `priceCurrency` `BRL`.
R5. The JSON-LD escapes `<` so it does not close the script tag.
R6. Alternate languages of the site pages: `/?lang=pt`, `/?lang=en` and `/` as `x-default`.
R7. Without `marca.url` in the config, `metadataBase`, canonical and alternates do not come out.
R8. `sitemap.xml`: `/`, `/?lang=pt`, `/?lang=en`, the routes `/explorar`, `/packs`, `/setup`, `/como-funciona`, `/apoie`, `/selo` and the eight legal pages (four in each language).
R9. Each sitemap entry carries `lastmod` equal to the catalog's `atualizadoEm` and the alternates `pt-BR`, `en` and `x-default`. On the home page they are `/?lang=pt`, `/?lang=en` and `/`. On each route they are `<rota>?lang=pt`, `<rota>?lang=en` and `<rota>`. On the legal pages they are the Portuguese page, the English page and, as `x-default`, the Portuguese page.
R10. With `marca.url`, `robots.txt` is `User-agent: *`, `Allow: /` and `Sitemap: <url>/sitemap.xml`. Without `marca.url`, it comes out without the `Sitemap` line.
R11. The legal pages have their own canonical and alternates (see [legal-pages.md](legal-pages.md)). The title is `<título da página> · <marca>` and the description comes from the page generator, not from the slogan.
R12. The maintenance page comes out with `noindex`. In maintenance, `sitemap.xml` keeps only the legal pages, which stay live, and `robots.txt` does not change, so crawlers can still read the `noindex` (see [maintenance-mode.md](maintenance-mode.md) R4 and R5).
R13. Visit stats: only Cloudflare Web Analytics, with no cookie, only in the `(site)` group. The script only comes out with the token filled in and with the service name containing `cloudflare`, case-insensitive.
R14. Without `marca.url`, `sitemap.xml` comes out empty.
R15. The legal pages have no Open Graph, Twitter, JSON-LD or visit stats.
R16. The 404 page only has a title, fixed in the code: `Página não encontrada · Page not found · Specialist Agent`. It has no description, canonical, alternates or Open Graph.

## Files
- `apps/web/src/app/(site)/layout.tsx:15` — site metadata; JSON-LD on line 44
- `apps/web/src/features/files/public-files.ts:19` — sitemap; robots on line 6
- `apps/web/src/app/sitemap.xml/route.ts` and `apps/web/src/app/robots.txt/route.ts` — serve the two files with `marca.url` and `atualizadoEm`
- `apps/web/src/features/legal/LegalPage.tsx:27` — legal page metadata
- `apps/web/src/features/legal/LegalRoot.tsx` — legal root, without Open Graph, JSON-LD or stats
- `apps/web/src/features/analytics/Analytics.tsx:6` — stats
- `apps/web/src/app/global-not-found.tsx:8` — 404 title
- `scripts/maintenance.mjs:40` — `noindex` of the maintenance page; `:88` — sitemap in maintenance

## Tests
- `apps/web/test/legal.test.ts` — sitemap, robots and CNAME
- `apps/web/test/export.test.ts` — language, alternates and JSON-LD on the home page; `hreflang` of the legal pages. Only runs with `apps/web/out` built (`skipIf`, line 12): without a build, R6 and R11 have no proof.
- `apps/web/test/seal.test.tsx` — `/selo` in the sitemap
- `tests/test-maintenance.mjs` — `noindex` of the notice and the sitemap in maintenance (R12)
- No test for R4, R5, R13, R14, R15 and R16.

## Known failures
- Every page of the `(site)` group comes out with `canonical: '/'` and the home page alternates. `/explorar`, `/packs` and the others tell the search engine that the right page is the home page. `apps/web/src/app/(site)/layout.tsx:19`
- `og:url` is also `/` and `og:title` is always the brand name on every page of the group. `apps/web/src/app/(site)/layout.tsx:23` and `:25`
- The sitemap and the HTML contradict each other: the sitemap gives `/explorar` the alternates `/explorar?lang=pt` and `/explorar?lang=en` (`apps/web/src/features/files/public-files.ts:25`), and the HTML of the same page says `/?lang=pt` and `/?lang=en` (`apps/web/src/app/(site)/layout.tsx:19`).
- The 404 title has the name `Specialist Agent` written in the code, outside `marca.nome`. `apps/web/src/app/global-not-found.tsx:8`
- There is no page per item or per pack: the whole catalog lives in `/explorar` and `/packs`, with no indexable address for each one.
- The HTML comes out only in Portuguese. The English version depends on JavaScript.
