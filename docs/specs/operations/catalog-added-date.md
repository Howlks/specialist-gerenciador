# Catalog entry date

> Status: ready · Area: operations

## What it does

Keeps the day each item and pack entered the catalog, in `data/added.json`, and puts it in the public catalog as `added`, so the site can say "No catálogo desde …" and, later, list what is new. It is phase 0 of "Discover in one place". `scripts/added.mjs` compares the ids of `data/catalog.json` with the stored file and never reads the git history (the Actions checkout is shallow), except the one-time seed.

## Rules

R1. `data/added.json` has a valid day for every item and pack id of `data/catalog.json`. A pull request that adds an item or a pack runs `npm run added`, so the merge day is kept; `npm test` fails without it and names the id.
R2. File: `{ version: 1, items: { <id>: "AAAA-MM-DD" }, packs: { <id>: "AAAA-MM-DD" } }`, ids sorted. It is a new contract, so its keys are in English.
R3. `node scripts/added.mjs` (or `npm run added`) keeps the stored day of each id, gives an id without one (or with a malformed day) the run day in UTC, and drops an id that left the catalog. An item that comes back gets a new day.
R4. `nextAdded(stored, catalogo, date)` is pure and exported; `addedDay(added, kind, id, today)` gives the day the public catalog uses.
R5. The file is rewritten only when its text changes, so a run with nothing new leaves no diff. Invalid JSON in it stops the script with exit code 1, and nothing is written.
R6. `buildPublicCatalog` writes `added` on each item and pack from `data/added.json`; an id the file does not have yet takes the build day, and an `added` written by hand in `data/catalog.json` is dropped.
R7. `node scripts/added.mjs --seed` builds the file from the git history of `data/catalog.json` (the first commit day of each id), following the file across renames: each commit is read under the name the file had then. It ran once, on a full clone: every id of the catalog of 2026-12-12 dates from 2026-11-01, the day the repository restarted.
R8. It runs in "Update catalog" and in the `varrer` job of "Catalog security", before the catalog build, and both add `data/added.json` to their commit.
R9. The item's security tab (drawer and page) and the pack page show "No catálogo desde <day>." ("In the catalog since <day>."), with the long date of the page language; without `added`, nothing shows.

## Files

- `scripts/added.mjs:21` — `nextAdded`; `:31` — `addedDay`; `:47` — `readStored`; `:56` — `seedFromHistory`; `:85` — `run` (R2 to R5, R7)
- `data/added.json` — the days
- `scripts/public-catalog.mjs:43` — `buildPublicCatalog` (R6)
- `packages/core/src/types.ts` and `apps/web/src/lib/catalog/types.ts` — `added` on items and packs
- `.github/workflows/atualizar-catalogo.yml` and `.github/workflows/seguranca.yml` — where it runs (R8)
- `apps/web/src/features/drawer/Trust.tsx:41` and `apps/web/src/features/packs/PackPage.tsx:227` — the line (R9)
- `package.json` — script `added`

## Tests

- `tests/test-added.mjs` — the next file (kept, new, gone, malformed, sorted), the write only on change and invalid JSON, the public field with today and the hand-written day dropped, the real file covering the catalog, the robots, the seed across a rename (R1 to R8)
- `apps/web/test/item-page.test.tsx:56` — the line in the security tab, in English (R9)
- `apps/web/test/pack-page.test.tsx:61` — the line under the pack goal (R9)

## Known failures

None.
