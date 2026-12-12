# News page

> Status: ready · Area: site

## What it does

`/news` ("Novidades", "What's new") shows what entered and changed in the catalog and in the manager, week by week, newest first, with one filter, by kind. A card never installs anything: it leads to the page where the item or pack is installed, or to the notes of a release. `/feed.json` carries the same entries as a JSON Feed. It is phase 2 of "Descobrir num lugar só"; the header link and the Explore tabs come in the next slice.

## Rules

R1. The route is `/news`, in the `(site)` group and in `SITE_ROUTES` (so in the sitemap), with the title "Novidades" and its own description. The footer links to it, in the product column, after "Packs".
R2. Entries from the catalog, built at site build time (`newsEntries`): the day the catalog opened is the earliest `added` of the items and packs (`operations/catalog-added-date.md`), and it is one card with how many items and packs entered that day. An item or pack whose `added` is later gets a card of its own. The other entries of `data/changes.json` (`operations/catalog-changes-feed.md`): a seal or name change, an archived or stale item and an item that left. An `added` entry of that file is left out, since the item's own `added` already gives it. With no `added` at all, there is no opening card and no item or pack card.
R3. Entries of the manager: the product releases the data step writes to `catalog/repo.json` (`operations/data-pipeline.md` R23), up to 30, version 3 or newer, with no draft or pre-release, each with its version, day, address on GitHub and up to 6 notes: the bullets of the release body under every heading but "How to install" / "Como instalar". A release that is not well formed is left out. The releases of one day are one card: "Specialist Agent <oldest> a <newest>" ("… to …") when there is more than one, with up to 8 of their notes, newest first, leading to the newest one. The published newsletters are entries too, dated on the Friday of their week (`site/newsletter.md` R11).
R4. Each card leads to: the item page for an item that entered or changed; Explore for an item that left or is no longer in the catalog, and for the opening card; the pack page for a pack; the issue page for a newsletter; the notes of the newest release of the day on GitHub, in a new tab with `rel="noopener"`, for a release.
R5. One filter, by kind, as chips: "Tudo" ("All") and one chip per kind with at least one entry, in this order: "Projetos" (items and the opening card), "Packs", "Gerenciador" (releases) and "Newsletter", each with its count. A chip writes `?type=<item|pack|app|newsletter>` with `replaceState` (no history step), keeping the other parameters and the hash; "Tudo" removes it. An address with `?type=` opens with that kind; the HTML comes out with every kind.
R6. The entries come in weeks, newest first, each under "Semana de <the Monday of its ISO week>" ("Week of …") as an `h2`. On the same day, the order is the order of the chips, then a stable key. The page shows the 100 newest entries.
R7. A card: the kind tile, the label ("Novo no catálogo", "Pack novo", "Selo mudou" with "De <seal> para <seal>", "Projeto arquivado", "Saiu do catálogo", "Versão do gerenciador", "Newsletter"…), the date, the title as an `h3` (the item and pack names in the page language), a line under it when there is one and the link. A release lists its notes as each release wrote them: the newer ones are the change titles in English, the first ones are in Portuguese. Every label is in the page language; the seals use the site's names (never "seguro").
R8. `/feed.json` is a JSON Feed 1.1, built at site build time from the same entries (`newsFeedJson`): title `<marca> · Novidades`, `home_page_url` `<url>/news`, `feed_url` `<url>/feed.json`, language `pt-BR`, and up to the 50 newest entries, each with its key as `id`, the full address it leads to, a title and a text in Portuguese and English, `date_published` at 12:00 UTC of its day and its kind as the one tag. Without `marca.url`, the addresses of the site are paths. Under the list, the page links to `/feed.json` and `/feed.xml` with plain links.
R9. With no entry, the page says so and has no chips.

## Files

- `apps/web/src/features/news/news.ts` — `newsEntries`, `releasesOf`, `weekMonday`, `byWeek`, `kindOf` (R2 to R6)
- `apps/web/src/features/news/news.server.ts` — the entries from the data, on the server only
- `apps/web/src/features/news/NewsPage.tsx` — the page, the chips and the cards (R5 to R7, R9); `news-text.ts` — `cardText`, the words of a card (R7)
- `apps/web/src/features/files/news-feed.ts` — `newsFeedJson` (R8); `apps/web/src/app/feed.json/route.ts` — the route
- `apps/web/src/app/(site)/news/page.tsx` — the route and its metadata (R1)
- `apps/web/src/lib/i18n/texts/news.ts` — the screen texts
- `scripts/data.mjs` — `releaseList`, `releaseNotes` (R3)
- `apps/web/src/lib/seo.ts`, `apps/web/src/features/layout/PageTitle.tsx`, `Footer.tsx` — the route, its tab title and the footer link (R1)

## Tests

- `apps/web/test/news.test.tsx` — the entries and their order, the opening card, where each card leads, no opening without `added`, a release not well formed; the Monday of a week, the weeks, the kinds; the page with its chips, counts, weeks and cards, the filter and `?type=` both ways, a release card, English, the empty page, the sitemap list and the tab title; the feed, its 50 newest and paths, and its route (R1 to R9)
- `apps/web/test/data.test.ts` — `releaseNotes` and `releaseList`: the filters, the notes, no token and an empty list on any error (R3)
- `apps/web/test/routes.test.ts` and `export.test.ts` — the route and the exported `news.html` and `feed.json` (R1, R8)

## Known failures

- No header link yet: the header row has no room for another section until Packs moves into Explore (next slice).
- The catalog robots only run with `SA_AUTOMACAO=ligada` (`operations/gates-and-secrets.md` R1): until then, new items and seal changes only show after a manual run, and the releases only after a site build.
- The release notes come in the language each release wrote them, with no `lang` mark: mostly English, on the Portuguese page too.
