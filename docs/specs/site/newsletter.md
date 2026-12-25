# Newsletter pages

> Status: ready · Area: site

## What it does

The site shows the published newsletters: the list at `/newsletter` and one page per issue at `/newsletter/<week>`. The text comes from `catalog/newsletter.json`, which the data build writes from the files a person reviewed and published (`operations/weekly-newsletter.md` R9 to R11). `/newsletter.xml` is the feed of the same issues (R10 to R12).

## Rules

R1. `/newsletter` lists the published issues, newest first. Each one is a link to its page, with its week ("Semana 50 de 2026") and its title. With none published, the page says so and has no list.
R2. `/newsletter/<week>` shows one issue: the trail back to the list, with the week; the title as the page heading; the body. Under the body, a link to the issue before it and one to the issue after it, each only when there is one. Any other address under `/newsletter/` is the 404 page.
R3. One route file serves the list and the issues (an optional catch-all whose first page is the list). The static export refuses a dynamic route with no page to generate, and the site can have no published issue.
R4. The body is the blocks of the data file, each as its element: a heading as `h2` or `h3`, a paragraph as `p`, a list as `ul` or `ol` (with its `start` when it has one), inline code as `code`, a link as `a`. Every text of the file goes into the page as text, never as HTML.
R5. A link to an address of this site (the same origin as `brand.url`) stays in the tab and goes by its path, so it works on a copy of the site too; the path starts with one slash, because a browser reads two as another site. It is a plain link, so an address of the site that is not a page (`/feed.xml`) works like any other. Any other link opens in a new tab with `rel="noopener"`. An address that is not `https://` shows as text.
R6. Screen texts exist in Portuguese and English. In English an issue shows `titleEn` when it has one, otherwise `title`. The body comes out in the language it was written in: the English list and the English issue say that it is in Portuguese, and the body is marked as Portuguese (`lang`), and so is a title shown in Portuguese for lack of `titleEn`.
R7. The generated HTML is in English (`site/language.md` R4): the list has the title "Newsletter" and the English description of `nl.sub`; an issue has its `titleEn` as the title (its `title` without one) and its week as the description, "Newsletter for week <N> of <year>." Canonical, alternates and Open Graph follow `site/seo.md`. With no issue published, the list comes out with `noindex`. In the browser the tab title follows the chosen language; until the page says which issue it shows, the English title of the HTML stays.
R8. With a published issue, the sitemap lists `/newsletter` and one address per issue, each with its alternates. With none, it lists neither.
R9. The footer links to `/newsletter` only when there is a published issue. The header has no link: its row has no room for a seventh section at 1280 px (`site/site-header.md`, Tests).
R10. `/newsletter.xml` is an RSS 2.0 feed built at site build time from the same file: the 20 newest issues, newest first. The channel has the brand and "Newsletter" as its title, the address of the list, its own address, a description in Portuguese and English and `pt-BR`; its dates are the date of the newest item, so the same data gives the same file. With no issue the file exists, with no item and no date. Without `brand.url` every address of the site is a path.
R11. An item has the `title` of the issue, the address of its page, the id `newsletter:<week>` (not an address, so it stays the same if the domain changes) and its date. The description is the body as HTML: the elements of R4, every text escaped, a link with its full address (one to this site, the address its page goes to by R5), an address that is not `https://` as text, and no character that XML refuses (a control character makes a reader refuse the whole file). An issue has no date of its own, so the date of the item is the Friday of its ISO week at 12:00 UTC, the day the draft of the week is written. An issue whose week cannot be read is left out; the data build stops on one before (`operations/weekly-newsletter.md` R11).
R12. With a published issue, every page of the `(site)` group names the feed in its head (`<link rel="alternate" type="application/rss+xml" href="/newsletter.xml">`) and the list has a link to it, a plain one (R5). With none, neither. The feed is not in the sitemap.

## Files

- `apps/web/src/app/(site)/newsletter/[[...week]]/page.tsx`, with `apps/web/src/features/site-routes/newsletter.tsx` — the list and the issues in one route, the pages to generate and the metadata (R1 to R3, R7)
- `apps/web/src/lib/newsletter.server.ts` — `NEWSLETTERS`, the issues of `catalog/newsletter.json`, read on the server only
- `apps/web/src/lib/newsletter.ts` — `weekParts`, `weekLabel`, `issueTitle`, `titleLang`, `linkTarget`, `weekFriday` (R1, R5, R6, R11)
- `apps/web/src/features/newsletter/NewsletterList.tsx` — the list, its empty state and the link to the feed (R1, R12)
- `apps/web/src/features/files/newsletter-feed.ts` — `newsletterFeedXml`, the channel and the items; `apps/web/src/app/newsletter.xml/route.ts` gives it the issues (R10, R11)
- `apps/web/src/features/newsletter/NewsletterIssue.tsx` — one issue, its blocks and its links (R2, R4 to R6)
- `apps/web/src/lib/seo.ts` — `newsletterRoute`, `newsletterMetadata`, `NEWSLETTER_FEED` (R7, R10)
- `apps/web/src/features/files/public-files.ts` — `sitemapXml`, the list and one address per issue; `apps/web/src/app/sitemap.xml/route.ts` gives it the weeks (R8)
- `apps/web/src/features/layout/PageTitle.tsx` and `page-title.ts` — the tab title an issue gives for its own route (R7)
- `apps/web/src/features/layout/SiteRoot.tsx`, `apps/web/src/features/layout/Frame.tsx` and `Footer.tsx` — whether there is an issue, down to the link; the layout names the feed in the head (R9, R12)
- `apps/web/src/lib/i18n/texts/newsletter.ts` — the screen texts (R6)
- `apps/web/scripts/post-build.mjs` — `newsletter/index.html` and each `newsletter/<week>/index.html`, and the build stops without them (`site/routes-and-static-export.md` R7, R9)

## Tests

- `apps/web/test/newsletter.test.tsx` — the list in both languages and empty; an issue with every block, a link inside the site (plain, and never to another site), a link out of it and an address that is not https; `titleEn`, the note and the `lang` marks in English; the links to the issues around it, in both languages; the pages the route generates and what it hands to each, with and without issues, and an unknown week; the metadata and the `noindex`; the tab title, with the component; the sitemap and the footer link, from the data down; the link of the list to the feed and the head link, with an issue and with none (R1 to R9, R12)
- `apps/web/test/newsletter-feed.test.ts` — the channel, with issues and with none; an item with its title, address, id and date; the body as HTML with every block, a typed tag as text and an address that is not https; the Friday of a week, at both ends of a year and in a year of 53 weeks; a week that cannot be read; a title and a body with characters XML refuses, read back as XML; a heading level and a list start that are not what the data build writes; only the 20 newest; the addresses without `brand.url`; the file route, with issues and with none (R10, R11)
- `apps/web/test/routes.test.ts` — the route in the list of pages; `apps/web/test/export.test.ts` — `newsletter.html` and `newsletter.xml` in the exported site, and the footer link, the head link and the sitemap following the data (R1, R3, R8 to R10, R12)
- No test of the look. On 2026-12-10 the two pages were seen in a browser with a made-up issue, in both languages and both themes.

## Known failures

- Until the first issue is published, nothing on the site links to `/newsletter` (R9): the address works and says that there is none.
- An issue has no date of its own: the page shows the week, not the day it was published, and the feed dates it on the Friday of its week (R11). An issue published weeks later shows in a feed reader with the old date, below newer entries of other feeds.
- A week 53 typed for a year that has 52 is taken as a week (`operations/weekly-newsletter.md`, known failures): the feed dates it as week 1 of the next year.
- The feed carries the whole body of each issue. A feed reader decides what it shows of it: one that drops HTML shows the text in one block.
- The heading levels are the ones the person typed: a body that starts with `###` puts a level 3 heading right under the title of the page.
- `export.test.ts` checks the issue pages only when the data has a published issue; until the first one, they were checked by hand, on Windows (2026-12-10).
- A link of the body to a page of this site loads the page again, instead of changing it in place like the links of the site itself (R5).
