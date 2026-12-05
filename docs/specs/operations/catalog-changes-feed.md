# Catalog changes feed

> Status: ready · Area: operations

## What it does

Keeps a list of what changed in the catalog, in `data/changes.json`, and publishes it as an RSS feed at `/feed.xml`: items that entered, left, changed seal, version or name, or stopped (archived or with no push for a year). `scripts/changes.mjs` compares today's catalog with the snapshot stored in the same file, never with the git history: the Actions checkout is shallow.

## Rules

R1. `node scripts/changes.mjs` (or `npm run changes`) builds the public catalog in memory from `data/` with `buildPublicCatalog`, the same function the data build uses, takes its snapshot and compares it with the `snapshot` stored in `data/changes.json`.
R2. Snapshot of each item, by id: `name`, `seal` (the effective level, the curation review over the robot's, `effectiveLevel`), `version` (`seg.commit`, the released commit, or `null`), `archived` (`gh.arquivado`) and `stale` (the item has the `parado` finding, `operations/curation-and-discovery.md` R3).
R3. Kinds of entry: `added` (an id that was not in the snapshot), `removed` (an id that left; the name is the stored one), `updated` (the seal, the version or the name changed; `changes` holds only the fields that changed, each as `{ from, to }`) and `stalled` (`archived` turned true, with `reason: "archived"`, or the `parado` finding appeared on an item that is not archived, with `reason: "stale"`). An archived item that also changed seal gets both an `updated` and a `stalled` entry.
R4. Each entry has `date` (the run day, `AAAA-MM-DD` in UTC), `kind`, `id` and `name`. The entries of one run are sorted by kind (`added`, `removed`, `updated`, `stalled`) and then by id, and go before the older ones; only the 200 newest stay.
R5. Without a stored snapshot (no file, or a file without `snapshot`), the script stores the snapshot and writes no entry. The file is only rewritten when the snapshot or the entries change, so a run with nothing new leaves no diff.
R6. File: `{ version: 1, snapshot: { <id>: { name, seal, version, archived, stale } }, entries: [...] }`. It is a new contract, so its keys are in English. A `data/changes.json` with invalid JSON stops the script with exit code 1, and nothing is written.
R7. The comparison is pure and exported for the weekly newsletter (`planned/weekly-newsletter.md`): `snapshotOf(publicCatalog)`, `compareSnapshots(before, after, date)` and `compareCatalogs(oldPublicCatalog, newPublicCatalog, date)`, where each public catalog carries its seals (`seg`); `nextChanges(stored, snapshot, date)` gives the next file.
R8. It runs in "Atualizar catálogo", after the security read and before the catalog build, and in the `varrer` job of "Segurança do catálogo", after the read; both add `data/changes.json` to their commit. An item added or edited by a merge shows in the feed on the next of these runs, with that run's date.

**The feed**
R9. `/feed.xml` is RSS 2.0, built at site build time from `data/changes.json` (`changesFeedXml`): channel title `<marca> · Mudanças no catálogo`, link `<url>/explore`, `atom:link` `rel="self"` to `<url>/feed.xml`, language `pt-BR`, and the newest entry's date as the channel `pubDate` and `lastBuildDate`, so the same data gives the same file.
R10. Up to the 50 newest entries, one `<item>` each: the title in Portuguese and English, the link `<url>/items/<id>` (`<url>/explore` for a removed item, which has no page), a `guid` with `isPermaLink="false"` made of the date, the kind, the id and the new values, `pubDate` at 12:00 UTC of the entry's date, the kind as `category`, and a description in Portuguese and English. The seal shows with the site's names (Analisado, Revise antes, Risco · Analyzed, Review first, Risk) and the version as the first 7 characters of the commit.
R11. An entry with an unknown kind, an id outside the item id format (`core/catalog-format.md` R6) or a date outside `AAAA-MM-DD` is skipped. Every text is escaped for XML. Without `marca.url`, the links are paths.
R12. Every page of the `(site)` group has `<link rel="alternate" type="application/rss+xml" href="/feed.xml">` in its head (`site/seo.md` R18).
R13. No text of the feed says "seguro", "segura", "safe" or "secure".

## Files

- `scripts/changes.mjs:21` — `snapshotOf`; `:36` — `compareSnapshots`; `:55` — `compareCatalogs`; `:61` — `nextChanges`; `:70` — `readStored` (R1 to R7)
- `data/changes.json` — the snapshot and the entries
- `package.json` — script `changes`
- `.github/workflows/atualizar-catalogo.yml` and `.github/workflows/seguranca.yml` — where it runs (R8)
- `apps/web/src/features/files/changes-feed.ts:76` — `changesFeedXml` (R9 to R11, R13)
- `apps/web/src/app/feed.xml/route.ts` — the `/feed.xml` route
- `apps/web/src/app/(site)/layout.tsx` — the `alternate` link (R12)

## Tests

- `tests/test-changes.mjs` — the snapshot of an item, each kind of entry, the order and the cut at 200, the first run without entries, no rewrite without a change, the stored name of a removed item, both entries for an archived item, invalid JSON stopping the script (R1 to R7)
- `apps/web/test/changes-feed.test.ts` — the channel and its dates, the 50 newest, link, guid and description of each kind, the seal names, the malformed entries skipped, the escaping, paths without `marca.url`, no "seguro" (R9 to R11, R13); the route equal to the builder; the `alternate` link in the `(site)` layout (R12)
- `tests/test-workflows.mjs` — the two workflows run `scripts/changes.mjs` and commit `data/changes.json` (R8)

## Known failures

- The robots only run on their own with `SA_AUTOMACAO=ligada` (`operations/gates-and-secrets.md` R1), which does not exist yet: until then the feed only moves through "Run workflow" or `npm run changes` committed by hand.
