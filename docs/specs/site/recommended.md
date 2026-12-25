# Recommended products and affiliate programs

> Status: ready · Area: site

## What it does

`/recommended` lists paid services and parts that help when the free projects of the catalog are not enough, grouped by need. The same products show, at most three, on the item, the drawer and the pack that really need them. The person who keeps the project fills in the id of each affiliate program in one file; until then the button is a plain link, with no notice and no commission. The owner guide is [AFFILIATES.md](../../AFFILIATES.md).

## Rules

R1. Everything lives in `data/affiliates.json`: `{ "version": 1, "programs", "needs", "products" }`. A program has `id`, `name`, `site`, `signup`, `link`, `affiliateId`, `status` (`open` or `closed`), `commission` and `countries` as its official page states them, `source` (that page), `checkedAt` (the day it was read) and `notes` (restrictions). A need has `id`, `name`, `intro` and `free` (catalog items that solve it for free). A product has `id`, `name`, `need`, `program`, `url` (its own plain page), `what`, `who`, `why` and `watch` (what to know before paying), `when`, `withoutId`, and optionally `itemUrl`, `items`, `packs`, `categories`, `vram` and `ptOnly`. Every screen text is `{ "pt", "en" }`.
R2. The data build stops on any problem, each line starting with `affiliates:` and the entry's name (`affiliateProblems`): an unknown field, a missing text or language, an address that is not https, a day that does not exist, a repeated id, an id the catalog does not have, or an `affiliateId` of the wrong form. There is no price field: prices change, and Amazon forbids showing them.
R3. A program gives an affiliate link only when it is `open` and has a valid `affiliateId`. `link` has three forms: an https address with one `{id}`; `?<parameter>={id}`, added to the product's address; or `{id}` alone, when the program gives a whole link. Without an affiliate link, `withoutId: "plain"` shows the product with its plain address, and `"hide"` leaves it out. A product is `plain` when the recommendation helps anyway, and `hide` when it is only a search in one store.
R4. Every affiliate link opens a new tab with exactly `rel="sponsored nofollow noopener"`, says "link de afiliado" ("affiliate link") in its accessible name and has the notice next to it: `en.affiliateNotice` in English, else `affiliates.notice` of `data/config.json`, else `affiliate.default`. A plain link has `rel="noopener"` and no notice. There is no redirect, tracker or click count of the project's own.
R5. Commission never changes what shows: products are in alphabetical order everywhere, the catalog items of `free` come before them, and no catalog order, filter, star, seal or curation rule reads this file.
R6. The page is in the `(site)` group and changes language like the others (`?lang=`, [routes-and-static-export.md](routes-and-static-export.md) R1), so it has no address under `/pt/`, which holds only the legal pages. A `ptOnly` product (sold only in Brazil) does not show in English, and a need with no product to show has no section. The lead says none of the products is needed to use Specialist Agent; when no link is an affiliate link, the page says so. Texts do not use "seguro", "segura", "safe" or "secure".
R7. On an item (page and drawer, overview tab) and on a pack ("Instalar" tab), at most three products that relate to it show, by name, with the way to `/recommended`. A product relates to an item by `items`, by `categories` or when the item asks for at least `vram` GB of GPU memory; with `when: "wont-run"`, only if the verdict is `no` or `slow`. It relates to a pack that `packs` names or that has an item it relates to through `wont-run`. With an `itemUrl`, `{vram}` becomes the memory the item asks for. With nothing related, the block is not there.
R8. `/support` lists only the products with an affiliate link, each marked, and always links to `/recommended`. The footer links to `/recommended`. The transparency page has the same rules in both languages ([legal-pages.md](legal-pages.md)).
R9. With the Amazon id filled in, the footer, `/support` and `/recommended` show the sentence of the Amazon agreement ([trending-week.md](trending-week.md) R5).
R10. The manager gets only `affiliates.cloud` in the feed: the first cloud GPU product, by name, with an affiliate link, or empty (`cloudOffer`; [../manager/catalog-and-feed.md](../manager/catalog-and-feed.md) R8). The Amazon id never goes into the feed: the program forbids its links in computer software.
R11. The page ends with a link to the form "Suggest a product · Sugerir um produto" (`suggest-product.yml`, label `product`), in both languages. The form asks for the official page with no affiliate code, the need (the names of `needs`, or something else), who it helps, the drawback and the person's relation to the product. No robot reads it. A proposal adds no product and no affiliate link by itself: the page and the form say so, and only the owner edits `data/affiliates.json`.

## Files

- `data/affiliates.json` — programs, needs and products (R1)
- `packages/core/src/affiliates.ts:101` — `affiliateUrl`; `:167` — `affiliateProblems`; `:208` — `readRecommendations`; `:245` — `cloudOffer`; `:258` — `relatesTo` (R1 to R3, R5, R7, R10)
- `scripts/data.mjs:223` — `citable`, the ids the build check accepts (R2)
- `scripts/feed-app.mjs:25` — `buildAppFeed` (R10)
- `apps/web/src/features/recommended/products.ts:16` — `amazonOn`; `:19` — `inLanguage`; `:29` — `relatedToItem`; `:36` — `relatedToPack` (R6, R7, R9)
- `apps/web/src/features/recommended/ProductLink.tsx:10` — `AFFILIATE_REL`; `:19` — `ProductLink` (R4)
- `apps/web/src/features/recommended/Recommended.tsx:37` — `Recommended`, the page (R5, R6)
- `.github/ISSUE_TEMPLATE/suggest-product.yml` — the form; `apps/web/src/features/community/submit.ts` — `suggestProductUrl` (R11)
- `apps/web/src/features/recommended/Related.tsx:36` — `RelatedToItem`; `:41` — `RelatedToPack` (R7)
- `apps/web/src/features/support/Support.tsx:66` — `Affiliates` (R8)
- `apps/web/src/lib/i18n/texts/recommended.ts:1` — the `rec.*` texts

## Tests

- `packages/core/test/affiliates.test.ts` — the real file against the real catalog, each wrong field, the three link forms, no link without an id, the order, the manager's offer and what relates to an item (R1 to R3, R5, R7, R10).
- `apps/web/test/recommended.test.tsx` — the data build and the feed; the page with no id and with every id, `rel` and notice on each affiliate link, the order with and without ids, English; the item, the pack, `/support`, the footer and the texts (R2 to R11).
- `tests/test-community-forms.mjs` — the form's fields, its needs against the data, and what it promises (R11).
- `apps/web/test/trending-week.test.tsx` — the Amazon sentence with and without the id (R9).

## Known failures

- Nothing checks later that a program is still open or pays the same: `checkedAt` says how old the reading is, and the owner guide asks for a new reading twice a year.
- The courses of catalog creators carry their own affiliate mark, in [creator-courses.md](creator-courses.md).
