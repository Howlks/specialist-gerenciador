# Newsletter pages

> Status: partial · Area: site

## What it does

The site shows the published newsletters: the list at `/newsletter` and one page per issue at `/newsletter/<week>`. The text comes from `catalog/newsletter.json`, which the data build writes from the files a person reviewed and published (`operations/weekly-newsletter.md` R9 to R11). The feed is not built yet (R10).

## Rules

R1. `/newsletter` lists the published issues, newest first. Each one is a link to its page, with its week ("Semana 50 de 2026") and its title. With none published, the page says so and has no list.
R2. `/newsletter/<week>` shows one issue: the trail back to the list, with the week; the title as the page heading; the body. Under the body, a link to the issue before it and one to the issue after it, each only when there is one. Any other address under `/newsletter/` is the 404 page.
R3. One route file serves the list and the issues (an optional catch-all whose first page is the list). The static export refuses a dynamic route with no page to generate, and the site can have no published issue.
R4. The body is the blocks of the data file, each as its element: a heading as `h2` or `h3`, a paragraph as `p`, a list as `ul` or `ol` (with its `start` when it has one), inline code as `code`, a link as `a`. Every text of the file goes into the page as text, never as HTML.
R5. A link to an address of this site (the same origin as `marca.url`) stays in the tab and goes by its path, so it works on a copy of the site too; the path starts with one slash, because a browser reads two as another site. It is a plain link, so an address of the site that is not a page (`/feed.xml`) works like any other. Any other link opens in a new tab with `rel="noopener"`. An address that is not `https://` shows as text.
R6. Screen texts exist in Portuguese and English. In English an issue shows `titleEn` when it has one, otherwise `title`. The body comes out in the language it was written in: the English list and the English issue say that it is in Portuguese, and the body is marked as Portuguese (`lang`), and so is a title shown in Portuguese for lack of `titleEn`.
R7. The generated HTML is in Portuguese: the list has the title "Newsletter" and a description of its own; an issue has its `title` as the title and its week as the description. Canonical, alternates and Open Graph follow `site/seo.md`. With no issue published, the list comes out with `noindex`. In the browser the tab title follows the chosen language; until the page says which issue it shows, the title of the HTML stays.
R8. With a published issue, the sitemap lists `/newsletter` and one address per issue, each with its alternates. With none, it lists neither.
R9. The footer links to `/newsletter` only when there is a published issue. The header has no link: its row has no room for a seventh section at 1280 px (`site/site-header.md`, Tests).
R10. Not built yet: `/newsletter.xml`, the feed with the 20 newest issues.

## Files

- `apps/web/src/app/(site)/newsletter/[[...week]]/page.tsx` — the list and the issues in one route, the pages to generate and the metadata (R1 to R3, R7)
- `apps/web/src/lib/newsletter.server.ts` — `NEWSLETTERS`, the issues of `catalog/newsletter.json`, read on the server only
- `apps/web/src/lib/newsletter.ts` — `weekParts`, `weekLabel`, `issueTitle`, `titleLang`, `linkTarget` (R1, R5, R6)
- `apps/web/src/features/newsletter/NewsletterList.tsx` — the list and its empty state (R1)
- `apps/web/src/features/newsletter/NewsletterIssue.tsx` — one issue, its blocks and its links (R2, R4 to R6)
- `apps/web/src/lib/seo.ts` — `newsletterRoute`, `newsletterMetadata` (R7)
- `apps/web/src/features/files/public-files.ts` — `sitemapXml`, the list and one address per issue; `apps/web/src/app/sitemap.xml/route.ts` gives it the weeks (R8)
- `apps/web/src/features/layout/PageTitle.tsx` and `page-title.ts` — the tab title an issue gives for its own route (R7)
- `apps/web/src/app/(site)/layout.tsx`, `apps/web/src/features/layout/Frame.tsx` and `Footer.tsx` — whether there is an issue, down to the link (R9)
- `apps/web/src/lib/i18n/texts/newsletter.ts` — the screen texts (R6)
- `apps/web/scripts/post-build.mjs` — `newsletter/index.html` and each `newsletter/<week>/index.html`, and the build stops without them (`site/routes-and-static-export.md` R7, R9)

## Tests

- `apps/web/test/newsletter.test.tsx` — the list in both languages and empty; an issue with every block, a link inside the site (plain, and never to another site), a link out of it and an address that is not https; `titleEn`, the note and the `lang` marks in English; the links to the issues around it, in both languages; the pages the route generates and what it hands to each, with and without issues, and an unknown week; the metadata and the `noindex`; the tab title, with the component; the sitemap and the footer link, from the data down (R1 to R9)
- `apps/web/test/routes.test.ts` — the route in the list of pages; `apps/web/test/export.test.ts` — `newsletter.html` in the exported site, and the footer link and the sitemap following the data (R1, R3, R8, R9)
- No test of the look. On 2026-12-10 the two pages were seen in a browser with a made-up issue, in both languages and both themes.

## Known failures

- Until the first issue is published, nothing on the site links to `/newsletter` (R9): the address works and says that there is none.
- An issue has no date of its own: the page shows the week, not the day it was published.
- The heading levels are the ones the person typed: a body that starts with `###` puts a level 3 heading right under the title of the page.
- `export.test.ts` checks the issue pages only when the data has a published issue; until the first one, they were checked by hand, on Windows (2026-12-10).
- A link of the body to a page of this site loads the page again, instead of changing it in place like the links of the site itself (R5).
