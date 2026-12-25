# Catalog and feed inside the agent

> Status: ready · Area: manager

## What it does

The agent loads the catalog and the feed from the website to show in the window. It uses the ones that came in the package and swaps them for the website's when there is a newer one. From the feed, the window uses the cloud affiliate and the courses mark. The support link and the website link come from the catalog.

## Rules

R1. Catalog on start: the package one (`dist/catalog.json`) or the cached one (`~/.specialist-agent/catalog.json`), whichever has the greater `updatedAt`. On a tie, the package one stays. A broken cache is ignored. A package catalog that is missing or invalid is ignored when the cache is valid: the cache is used, even if older. With both invalid, the agent does not start.
R2. Website catalog: `<catalog site>/catalog.json`, only when that site is https, through the core's download (`downloadCatalog`, `core/catalog-validate-download.md`): each redirect is checked before it is followed and must stay on https, the body has a size limit, a hiccup of the server is asked again ([../core/download-retry.md](../core/download-retry.md)) and the format is validated. A catalog whose `site` has another origin is refused and not cached, so it cannot change where the next catalogs and the feed come from. It is only accepted if it has an `updatedAt` greater than the current one; then it is written to the cache and the window receives the `catalog` event. `SPECIALIST_CATALOG_URL` is a terminal option: the agent fetches only `<site>/catalog.json`. Only a newer catalog is checked against `<site>/app.json` as in `core/catalog-validate-download.md` R23 (`checkCatalogFeed`); an older one asks for nothing more. One that does not pass is not kept, the agent log gets a `warn` line with the error, and the round runs once more 15 minutes later, since right after a publish the site's cache can serve the two files from different builds for some minutes; the round that retries schedules no other.
R3. Feed on start: the cached one (`~/.specialist-agent/app-feed.json`) or the package one, whichever has the greater `generatedAt`. On a tie, the cached one stays.
R4. Website feed: `<catalog site>/app.json`, up to 1 MB, 15 s for each try (`../core/download-retry.md` R6). It is accepted with `version: 1` and a `generatedAt` greater than the current one and not more than 24 h in the future; then it overwrites the cache and the window receives the `feed` event. Before the cache and the window, the fields the window uses are filtered (`sanitizeFeed`): `affiliates.cloud` only with an `http`/`https` `url`, `name`, `notice` and `noticeEn` only as text, `courses` only as `true`, `github` only with `repo` as `owner/name` (otherwise it is dropped) and `stars` and `forks` as whole numbers of 0 or more (otherwise `null`); the rest of the feed stays as it came. The cached and the package feeds go through the same filter when read.
R5. Both are fetched on start and once a day, catalog first. The feed comes from the `site` of the catalog that was just accepted, in the same round, then the community packs (`<site>/community.json`, [community.md](community.md) R1 to R4) and the community tips (`<site>/tips.json`, [community-tips.md](../operations/community-tips.md) R17), with the same freshness rule (only a newer `generatedAt` replaces the cache). `SA_NO_NET` turns this off.
R6. When a new catalog arrives, the agent runs the scan again, because the link to the catalog may change.
R7. Language: in English, the item texts come from the `en` block, when they exist (name, summary, what it does, how to use, note and install messages).
R8. Cloud affiliate: shows in My PC only when there is an item that does not run, and in the drawer of an item that does not run. Without `affiliates.cloud.url` in the feed, it is hidden; the data build fills it from `data/affiliates.json` ([../site/recommended.md](../site/recommended.md) R10). The notice is `affiliates.noticeEn` (in English) or `affiliates.notice`, and without them the default text `ad.affiliate`; text with only spaces counts as missing, and the notice is never empty. The cloud name comes from `affiliates.cloud.name`, default `GPU`.
R9. Support: the "Apoiar" (Support) link leads to `<site>/support`. Courses: the `<site>/#cursos` link only shows with `cursos` in the feed. `<site>` is the catalog's `site`, or `https://specialistagent.com.br` when it is missing.
R10. The manager shows no ads or sponsorship. From the feed, the window only reads `affiliates`, `courses`, `github` (the repository link and its counts, [community.md](community.md) R10, R11) and `app.videoThumbnails`; `funding` and the rest of `app` are not used. Nothing from the feed changes the order, the stars or the suggestions.
R11. The agent self-update reads another address, a fixed one (see `agent-self-update.md`).
R12. Without `site` in the loaded catalog, neither the catalog nor the feed is fetched.
R13. The affiliate, support and courses links open in the system browser only if they are `http` or `https`.
R14. When the website cannot be reached (an HTTP error, no network, a timeout), after the new tries of `../core/download-retry.md`, the agent keeps the catalog and the feed it has, without a warning and without a log line, and tries again the next day.
R15. The catalog is trusted as the site serves it over HTTPS. The hash of R2 catches a copy that is not the one the site published with its feed, not a change by whoever controls the site, who writes both files: that one can change the install commands of every item (`core/catalog-validate-download.md` R20). The signature comes with `planned/signing-and-sbom.md` R14.
R16. A cached or website catalog with items of an install type this version does not know is used without them (`core/catalog-validate-download.md` R24 to R27). Discover says how many need a newer app, and what is installed of one stays in Installed, with the tag "Precisa de app mais novo" ("Needs a newer app"), to be turned off and removed.

## Files

- `apps/manager/src/agent/catalog.ts:29` — package or cached catalog
- `apps/manager/src/agent/catalog.ts:70` — website catalog, checked against `<site>/app.json` (R2); `apps/manager/src/agent/controller.ts:438` — `retryLater`, the round once more after a hash error (R2)
- `apps/manager/src/agent/catalog.ts:82` — item translation
- `apps/manager/src/agent/catalog.ts:158` — cached and package feed; `:167` — website feed; `:117` — the filter of the fields the window uses
- `apps/manager/src/agent/controller.ts:259` — fetch round and daily read
- `apps/manager/src/agent/start.ts:229` — fetch on start
- `apps/manager/src/agent/system.ts:84` — addresses that can open
- `apps/manager/src/interface/src/features/shell/SideFoot.tsx:9` — support, courses and website
- `apps/manager/src/interface/src/features/pc/CloudOffer.tsx:8` — cloud affiliate (used in `PcScreen.tsx:84` and `CatalogDetails.tsx:69`)
- `apps/manager/src/interface/src/lib/catalog.ts:58` — window default site

## Tests

- `apps/manager/tests/agent/core.test.ts` — the app catalog, the cache only when it is newer and the broken cache ignored; a package catalog that is missing or invalid with a valid cache (R1); item translation; "a catalog from another site is refused and does not go to the cache", the current site without https is not used, a catalog dated in the future is refused, "a catalog that does not match the sha256 in the site feed is not kept, and the log says why" (and an older catalog does not ask for the feed) and "the site catalog goes through the core download: a redirect to http and an oversized body are refused" (R2); an older feed and a feed more than 1 day in the future are refused, a cached feed with a future or unreadable date is dropped, and "a feed whose affiliate link is not http(s) or has the wrong type loses it" and "the feed GitHub counts" (R3, R4).
- `apps/manager/tests/agent/community.test.ts` — "the round asks for app.json and then community.json; only a newer file sends the event and reaches boot", through the real controller, and "SA_NO_NET: the round fetches nothing" (R5); through the real controller, the round hands its log to the catalog download, and "after a hash error the round runs once more 15 minutes later, and the retry schedules no other" (R2).
- `apps/manager/tests/interface/installed-and-discover-screens.test.tsx` — a blank affiliate notice in the feed falls back to the next one or to the default, in both languages (R8).

## Known failures

None.
