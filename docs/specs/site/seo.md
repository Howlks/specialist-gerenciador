# SEO (title, canonical, sitemap)

> Status: ready · Area: site

## What it does
Metadata for search engines, AI assistants and social networks: title, description, canonical, alternate languages, Open Graph, structured data, sitemap, robots and `llms.txt`.
Each item has its own page, `/items/<id>` ([item-page.md](item-page.md)), and so does each official pack, `/packs/<id>` ([pack-page.md](pack-page.md)).
The HTML comes out only in English ([language.md](language.md) R4) and the Portuguese version depends on JavaScript: search engines that run it index `?lang=pt` in Portuguese. Portuguese HTML at its own routes is left out, because it doubles every static route and changes the sitemap and the alternates.

## Rules
R1. The default title is the brand name. Each page uses `<página> · <marca>`, in English like the HTML: the English text of the dictionary key the tab title uses (`pageTitle`); an item page uses the item name (`item-page.md` R3) and a pack page the pack name (`pack-page.md` R11), from their `en` block with the Portuguese fallback of `language.md` R10.
R2. The description of the pages of the `(site)` group is the English slogan, `marca.sloganEn` (`marca.slogan` without it), except on a page with its own: an item page, where it is the item's description (`item-page.md` R3), a pack page, where it is the pack's tagline, or its goal without one (`pack-page.md` R11), and the pages that pass one (`/news`, `/newsletter`, `/profiles`, a creator page, an issue page). Every description is in English, falling back to Portuguese like `language.md` R10.
R3. Open Graph of the `(site)` group: type `website`, `siteName` equal to `marca.nome`, `og:url` equal to the page route and `og:title` equal to the page title (`<página> · <marca>`), the brand name on the home page; description equal to the English slogan, except on a page with its own (R2); image `/og.png`, unless the page passes its own to `routeMetadata` (the pack cover, `pack-cover.md` R4), locale `en_US` with alternate `pt_BR`. Twitter with a `summary_large_image` card.
R4. `WebApplication` structured data in JSON-LD: brand name and the English slogan as the description (R2), URL (only with `marca.url`), `applicationCategory` `DeveloperApplication`, `operatingSystem` `Windows, macOS, Linux`, `inLanguage` `en` and `pt-BR`, and an offer with `price` `0` and `priceCurrency` `BRL`.
R5. The JSON-LD escapes `<` so it does not close the script tag.
R6. Each page of the `(site)` group has its own canonical (its route) and alternate languages: `<rota>?lang=pt`, `<rota>?lang=en` and `<rota>` as `x-default` (on the home page, `/?lang=pt`, `/?lang=en` and `/`), the same as its sitemap entry (R9). The `x-default` route serves the English HTML.
R7. Without `marca.url` in the config, `metadataBase`, canonical and alternates do not come out.
R8. `sitemap.xml`: `/`, `/?lang=pt`, `/?lang=en`, the routes `/explore`, `/packs`, `/news`, `/community`, `/profiles`, `/setup`, `/how-it-works`, `/support`, `/badge`, `/create-skill`, the eight legal pages (four in each language, the Portuguese ones under `/pt/`), the example pages `/examples/<slug>/` of `EXAMPLES` ([example-pages.md](example-pages.md)) one `/items/<id>` per catalog item ([item-page.md](item-page.md)) and one `/packs/<id>` per official pack ([pack-page.md](pack-page.md)). With a published newsletter, also `/newsletter` and one `/newsletter/<week>` per issue ([newsletter.md](newsletter.md) R8). The old Portuguese addresses are not in it (`site/routes-and-static-export.md` R20).
R9. Each sitemap entry carries `lastmod` equal to the catalog's `atualizadoEm` and the alternates `pt-BR`, `en` and `x-default`. On the home page they are `/?lang=pt`, `/?lang=en` and `/`. On each route, each example page, each item page, each pack page and each newsletter page they are `<rota>?lang=pt`, `<rota>?lang=en` and `<rota>`. On the legal pages they are the Portuguese page, the English page and, as `x-default`, the Portuguese page.
R10. With `marca.url`, `robots.txt` is `User-agent: *`, `Allow: /` and `Sitemap: <url>/sitemap.xml`. Without `marca.url`, it comes out without the `Sitemap` line.
R11. The legal pages have their own canonical and alternates (see [legal-pages.md](legal-pages.md)). The title is `<título da página> · <marca>` and the description comes from the page generator, not from the slogan.
R12. The maintenance page comes out with `noindex`. With the preview key (the mode in use), the pages keep their content, with no `noindex`, and `sitemap.xml` keeps every page, so maintenance does not take the site out of search ([maintenance-mode.md](maintenance-mode.md) R15). Without the key, `sitemap.xml` keeps only the legal pages, which stay live, and `robots.txt` does not change, so crawlers can still read the `noindex` (R4 and R5 there).
R13. Visit stats: only Cloudflare Web Analytics, with no cookie, only in the `(site)` group. The script only comes out with the token filled in and with the service name containing `cloudflare`, case-insensitive.
R14. Without `marca.url`, `sitemap.xml` comes out empty.
R15. The legal pages have no Open Graph, Twitter, JSON-LD or visit stats.
R16. The 404 page only has a title: `Página não encontrada · Page not found · <marca>`, with the brand from `marca.nome`. It has no description, canonical, alternates or Open Graph.
R17. The shared pack page `/pack` ([shared-pack.md](shared-pack.md) R9) comes out with `noindex` and is not in the sitemap; its canonical is `/pack`, without the code, and its image the default `/og.png`.
R18. Every page of the `(site)` group links the catalog changes feed in its head: `<link rel="alternate" type="application/rss+xml" href="/feed.xml">` ([catalog-changes-feed.md](../operations/catalog-changes-feed.md) R12). With a published newsletter, the head names the newsletter feed too, `/newsletter.xml` ([newsletter.md](newsletter.md) R12). Neither feed is in the sitemap.
R19. `/llms.txt` ([llmstxt.org](https://llmstxt.org)): `# <marca>`, the English slogan as the `> ` summary (R2's fallback; no summary line without either), one fixed English paragraph with facts only (free, open source, which tools, installs from the authors' repositories after a plan to confirm, source, license and security scan on every item, two languages), then the sections Site (`/explore`, `/packs`, `/how-it-works`, `/security`, `/news`), Data (`/catalog.json`, `/feed.xml`), Source (the GitHub repository and the npm package) and Packs (one line per official pack: English name, Portuguese fallback, link to `/packs/<id>` and the English goal, control characters as spaces). Links are absolute with `marca.url` (without the trailing slash) and root-relative without it. It is not in the sitemap. The text makes no claim about rankings, citations or results.

## Files
- `apps/web/src/app/(site)/layout.tsx:19` — site metadata; JSON-LD on line 39; the feed link in the head (R18)
- `apps/web/src/lib/seo.ts:72` — `routeMetadata`, canonical, alternates and Open Graph of each route; `:11`, `SITE_ROUTES`
- `apps/web/src/features/files/public-files.ts:20` — sitemap; robots on line 7
- `apps/web/src/app/sitemap.xml/route.ts` and `apps/web/src/app/robots.txt/route.ts` — serve the two files with `marca.url` and `atualizadoEm`; `apps/web/src/app/llms.txt/route.ts` serves `/llms.txt` (R19) from `llmsTxt` in `public-files.ts`
- `apps/web/src/features/legal/LegalPage.tsx:29` — legal page metadata
- `apps/web/src/features/legal/LegalRoot.tsx` — legal root, without Open Graph, JSON-LD or stats
- `apps/web/src/features/analytics/Analytics.tsx:6` — stats
- `apps/web/src/app/global-not-found.tsx:10` — 404 title
- `scripts/maintenance.mjs:80` — `noindex` of the maintenance page; `:96` — sitemap in maintenance

## Tests
- `apps/web/test/legal.test.ts` — sitemap, robots and CNAME
- `apps/web/test/llms-txt.test.ts` — R19: title, summary and its fallback, absolute and relative links, one line per pack, no promise in the fixed text
- `apps/web/test/seo.test.ts` — R3, R6 and R7: canonical, alternates and Open Graph of each route, the same alternates as the sitemap; the example pages, the item pages and the pack pages in the sitemap with their alternates (R8, R9); the item and pack descriptions and a page's own image (R2, R3); the English locale, slogan and `en` blocks with the Portuguese fallback (R1 to R3)
- `apps/web/test/export.test.ts` — `lang="en"`, alternates and JSON-LD on the home page; canonical, alternates, English title and Open Graph of `/explore`; the English title and description of an item page; the 404 title (R16); `hreflang` of the legal pages. Only runs with `apps/web/out` built (`skipIf`, line 16): without a build, R6 and R11 have no proof.
- `apps/web/test/seal.test.tsx` — `/badge` in the sitemap; `apps/web/test/create-skill.test.tsx` — `/create-skill` in the sitemap
- `tests/test-maintenance.mjs` — `noindex` of the notice and the sitemap in maintenance (R12)
- `apps/web/test/changes-feed.test.ts` — the feed link in the `(site)` head (R18)
- No test for R5, R13, R14 and R15. R4 is only checked on the built home page (`export.test.ts`).

## Known failures

None.
