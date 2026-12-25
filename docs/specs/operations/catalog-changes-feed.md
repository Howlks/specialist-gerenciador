# Catalog changes feed

> Status: ready · Area: operations

## What it does

Keeps a list of what changed in the catalog, in `data/changes.json`, and publishes it as an RSS feed at `/feed.xml`: items that entered, left, changed seal, version or name, or stopped (archived or with no push for a year). `scripts/changes.mjs` compares today's catalog with the snapshot stored in the same file, never with the git history: the Actions checkout is shallow.

## Rules

R1. `node scripts/changes.mjs` (or `npm run changes`) builds the public catalog in memory from `data/` with `buildPublicCatalog`, the same function the data build uses, takes its snapshot and compares it with the `snapshot` stored in `data/changes.json`.
R2. Snapshot of each item, by id, sorted by id: `name`, `seal` (what the card shows, `sealMarks` of the core over the effective level, the curation review's over the robot's: `ok`, `warning`, `risk`, `not-analyzed`, or a level and `not-analyzed` joined with `+`), `version` (`security.commit`, the released commit, or `null`), `archived` (`gh.archived`) and `stale` (the item has the `parado` finding, `operations/curation-and-discovery.md` R3).
R3. Kinds of entry: `added` (an id that was not in the snapshot), `removed` (an id that left; the name is the stored one), `updated` (the seal or the name changed; `changes` holds only the fields that changed, each as `{ from, to }`, and the version too when it changed from one commit to another. A version change alone writes no entry, since an active repository moves its released commit almost every day, and the first release, from `null` to a commit, is never listed) and `stalled` (`archived` turned true, with `reason: "archived"`, or the `parado` finding appeared on an item that is not archived, with `reason: "stale"`). An archived item that also changed seal gets both an `updated` and a `stalled` entry.
R4. Each entry has `date` (the run day, `AAAA-MM-DD` in UTC), `kind`, `id` and `name`. The entries of one run are sorted by kind (`added`, `removed`, `updated`, `stalled`) and then by id, and go before the older ones; only the 200 newest stay.
R5. Without a stored snapshot (no file, or a file without `snapshot`), the script stores the snapshot and writes no entry. The file is only rewritten when the snapshot or the entries change, so a run with nothing new leaves no diff. Items in another order in `data/catalog.json` are no change: the comparison ignores the order of ids and keys.
R6. File: `{ version: 2, snapshot: { <id>: { name, seal, version, archived, stale } }, entries: [...] }`. It is a new contract, so its keys are in English. A `data/changes.json` with invalid JSON stops the script with exit code 1, and nothing is written. A file of version 1 has the level alone as `seal`: an item with the same level today counts as unchanged, so the first run writes the new seals and lists none of them.
R7. The comparison is pure and exported for the weekly newsletter (`operations/weekly-newsletter.md`): `snapshotOf(publicCatalog)`, `compareSnapshots(before, after, date)` and `compareCatalogs(oldPublicCatalog, newPublicCatalog, date)`, where each public catalog carries its seals (`security`); `nextChanges(stored, snapshot, date)` gives the next file.
R8. It runs in "Update catalog", after the security read and before the catalog build, and in the `varrer` job of "Catalog security", after the read; both add `data/changes.json` to their commit. An item added or edited by a merge shows in the feed on the next of these runs, with that run's date.

**The feed**
R9. `/feed.xml` is RSS 2.0, built at site build time from `data/changes.json` (`changesFeedXml`): channel title `<marca> · Mudanças no catálogo`, link `<url>/explore`, `atom:link` `rel="self"` to `<url>/feed.xml`, language `pt-BR`, and the newest entry's date as the channel `pubDate` and `lastBuildDate`, so the same data gives the same file.
R10. Up to the 50 newest entries, one `<item>` each: the title in Portuguese and English, the link `<url>/items/<id>` (`<url>/explore` for a removed item, and for any entry of an item that is no longer in the catalog being built, since its page is gone), a `guid` with `isPermaLink="false"` made of the date, the kind, the id and the new values, `pubDate` at 12:00 UTC of the entry's date, the kind as `category`, and a description in Portuguese and English. The seal shows with the site's names (`sealWords`: Analisado, Revise antes, Risco, Código não lido · Analyzed, Review first, Risk, Code not read) and the version as the first 7 characters of the commit.
R11. An entry with an unknown kind, an id outside the item id format (`core/catalog-format.md` R6) or a date outside `AAAA-MM-DD` is skipped. Every text is escaped for XML. Without `brand.url`, the links are paths.
R12. Every page of the `(site)` group has `<link rel="alternate" type="application/rss+xml" href="/feed.xml">` in its head (`site/seo.md` R18).
R13. No text of the feed says "seguro", "segura", "safe" or "secure".

## Files

- `scripts/changes.mjs:30` — `snapshotOf`; `:46` — `compareSnapshots`; `:68` — `compareCatalogs`; `:92` — `nextChanges`; `:101` — `readStored` (R1 to R7)
- `data/changes.json` — the snapshot and the entries
- `package.json` — script `changes`
- `.github/workflows/atualizar-catalogo.yml` and `.github/workflows/seguranca.yml` — where it runs (R8)
- `apps/web/src/features/files/changes-feed.ts:77` — `changesFeedXml` (R9 to R11, R13)
- `apps/web/src/app/feed.xml/route.ts` — the `/feed.xml` route
- `apps/web/src/features/layout/SiteRoot.tsx` — the `alternate` link (R12)

## Tests

- `tests/test-changes.mjs` — the snapshot of an item, its seal with the code not read, a file of version 1, each kind of entry, no entry for a version change alone or the first release, no rewrite when only the order changes, the order and the cut at 200, the first run without entries, no rewrite without a change, the stored name of a removed item, both entries for an archived item, invalid JSON stopping the script (R1 to R7)
- `apps/web/test/changes-feed.test.ts` — the channel and its dates, the 50 newest, link, guid and description of each kind, the Explore link for an item that left the catalog, the seal names, the malformed entries skipped, the escaping, paths without `brand.url`, no "seguro" (R9 to R11, R13); the route equal to the builder; the `alternate` link in the `(site)` layout (R12)
- `tests/test-workflows.mjs` — the two workflows run `scripts/changes.mjs` and commit `data/changes.json` (R8)

## Known failures

- The robots only run on their own with `SA_AUTOMACAO=ligada` (`operations/gates-and-secrets.md` R1), which does not exist yet: until then the feed only moves through "Run workflow" or `npm run changes` committed by hand.
