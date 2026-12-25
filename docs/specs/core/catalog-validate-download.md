# Catalog: validate, normalize, load and download

> Status: ready · Area: core

## What it does

Checks the catalog format, fills the optional fields, chooses between the package's catalog and the downloaded copy, and downloads a new catalog when the user asks in the terminal. `packages/core/src/catalog.ts` imports nothing from Node; reading and writing on disk is in `packages/core/src/node/catalog.ts`. The manager loads on its own and downloads through `downloadCatalog`, without `SPECIALIST_CATALOG_URL`: see `manager/catalog-and-feed.md` R2.

## Rules

R1. `validateCatalog` returns the list of problems; an empty list means a valid catalog.
R2. A missing `version`, or one that is not a number, is rejected; a `version` greater than 1 is rejected with the message "Atualize o specialist-agent".
R3. A problem at the top stops the validation there, before the items: `version` (R2), `categories`, `kinds`, `environments` or `prerequisites` missing as an object, `starThreshold` present but not a number, `items` missing or empty, `packs` missing.
R4. Each item: valid and unique id that does not start like a setup code (`sa-`, `pac-`, `plug-`, `core/catalog-format.md` R6), name, repo `dono/nome`, `kind` in `kinds`, `env` non-empty and known, `deps`/`need`/`cats` as a list of texts, `os`/`req`/`gh` as an object when present, `i` valid for its type.
R5. `repo` and `skilldir` require an https `url` and a `dir` with only letters, digits, dot, hyphen and underscore, different from `.` and `..`. In `repo`, `all` is a list of texts when present.
R6. `deps` and `req.from` must point to items that exist.
R7. Each pack: valid and unique id that does not start like a setup code, name, non-empty `mods` with ids that exist, `theme` in `themes` when `themes` exists.
R8. `normalizeCatalog` fills: `starThreshold` 500, `os` all 1, empty `deps`, `need`, `cats`, empty `req`, zeroed `gh`.
R9. `loadCatalog` uses the package's catalog. The cache `~/.specialist-agent/catalog.json` is used only when its `updatedAt` is greater or equal, compared as dates (`Date.parse`): an offset or milliseconds do not change the instant, and on a tie the cache wins. The manager keeps the package's catalog on a tie (`manager/catalog-and-feed.md` R1); equal dates mean the same build, so both are the same catalog.
R10. A broken cache is ignored and the terminal warns (`cacheProblem`).
R11. In the terminal, the download only happens with `--update`. The address is `SPECIALIST_CATALOG_URL` or `<site>/catalog.json`, without a double slash. `catalogUrl` does not require https: the rejection is in `downloadCatalog`. From `<site>/catalog.json` the terminal passes `<site>/app.json` (`feedUrl`) as the feed of R23; with `SPECIALIST_CATALOG_URL` it does not, and says so in a warning line before the download. A `hash` error adds a line that the site may be in the middle of a publish, to try again in 15 minutes.
R12. `downloadCatalog` rejects an address that is not https before connecting and waits up to 15 s for the catalog (the feed of R23 has its own), 30 s with the new tries after a hiccup of the server ([download-retry.md](download-retry.md)); without an answer in any of them, the `CatalogError` has the code `noAnswer`. It follows redirects by hand (`redirect: 'manual'`), at most 3: each new address, resolved against the current one, must be https before any request goes to it; a redirect without `location`, or one the runtime hides (`opaqueredirect`), is an error. It rejects a response that is not `ok` and a final `res.url` outside https. The 5 MB limit counts bytes: a declared `content-length` above it stops before reading, and the body is read in pieces and cut as soon as it goes past it.
R13. The downloaded catalog goes through the same validation before it is used. `saveCache` writes to a temporary file and renames it.
R14. A download failure does not stop the command: the terminal warns, shows up to 5 validation problems and goes on with the catalog it already has.
R15. `matchesSearch` requires every word, ignoring accents; if nothing matches, it tries the typo-tolerant search of `filters.ts`, where a word the catalog has takes no typo.
R16. `resolveChoice` accepts an id, a label or an alias (`programa`, `conector`, `pc`...), ignoring accents and with a simple plural.
R17. The other ways to install: `cmd` is a non-empty list of non-empty texts; `one` accepts `win` and `mac` as text or missing; `open` accepts `win` and `mac` as http or https, and `msg` as text; `info` requires a non-empty `msg`; `pip` requires `dir` as in R5 and a non-empty `pkgs`. A `t` outside the list is rejected, except in the reading of R24.
R18. Without an address (no `SPECIALIST_CATALOG_URL` and no `site`), the terminal warns and goes on without downloading.
R19. With `--update`, the downloaded valid catalog is used and written to the cache even when its `updatedAt` is lower than the package's. On the next run, R9 goes back to the package's catalog.
R20. `SPECIALIST_CATALOG_URL` is trusted as the user's own choice. The site is the trust root for the catalog at this stage: the hash of R23 catches a catalog that is not the one the site published with its feed (a copy broken on the way, a cache that serves an old file next to a new one), not a change by whoever controls the site, who writes both files. The signature is `planned/signing-and-sbom.md` R14.
R21. In `one`, an empty or missing `win` or `mac` means there is no command for that system: the plan skips the item there (`core/install-plan.md`). The core accepts both missing; the build requires both keys as text, at least one of them with a command, and an empty line only for a system turned off in `os` (`win` for Windows, `mac` for Mac and Linux, since Linux runs the Mac line) (`scripts/validate.mjs:17`, `:27`).
R22. An item whose `security.commit` is present and does not match `^[0-9a-f]{40}$` (a short commit, uppercase, a number, `null`, a text like `--upload-pack=…`) is a problem, like the other item errors: the value becomes a `git` argument (`core/install-plan.md` R25). It applies to the bundled, the stored and the downloaded catalog.
R23. With `feedUrl`, `downloadCatalog`, after R12 and R13, downloads the site feed at that address the same way (https, redirects checked, time limits of its own, 1 MB at most) and keeps the catalog only when the sha256 of the downloaded text, as UTF-8 bytes in lowercase hex, is the feed's `catalog.sha256` (64 lowercase hex). A different value, a feed without it, or a feed that does not download is a `CatalogError` with the code `hash`, and the catalog is not used (R14). The feed is not asked for when the catalog already failed. The check is `checkCatalogFeed`, which the agent calls itself only for a catalog newer than its own (`manager/catalog-and-feed.md` R2).
R24. A catalog made for a newer app. In the stored and the downloaded catalog, and only there, an item whose `i.t` is well written (`^[a-z][a-z0-9-]{1,31}$`) and not in this version's list does not refuse the catalog: the item leaves `items` and goes to `catalog.newer`. Its id leaves the packs (a pack left empty goes away), `equivalents` and `deps`; a `req.from` that names it takes its numbers. Every other check runs first, on the whole catalog with that item in it, and still refuses everything: a repeated id, a bad commit, a dependency that does not exist, a known type written wrong, the hash of R23. A catalog with no item left is refused. The bundled catalog and the build stay strict. `newer` and `needsNewer` in the file are thrown away: only this reading writes them. The cache keeps the text as it came, so the item is back when the app that knows its type reads it.
R25. An item of a newer app is never installed: it is in no list, index, pack, code or suggestion, and `itemSteps` gives it no step even when it is asked for. An item that depends on one, directly or not, stays in the list with `needsNewer` and the plan skips it, saying which item it needs. A private item or pack that names one stays valid and follows the same rule; its own `i` stays strict.
R26. What is already installed of it does not change. The way the app installed it, taken from the catalog it had, recognizes it; without one, only the commands, the folder (a plain name) and the https address of the new `i` do, under a type with nothing to run. In the window it stays listed with its name and its risk, its drawer shows what the analysis found, and it can be turned off and removed; it has no update and no version check, because an update without its item would go past the analyzed commit. The policy (forbidden, allowed, required), the block and the risk of `installJudge`, the security report and the overlap still know it (`withNewer`), and no private item can take its id, name, repository or folder.
R27. The person is told how many items need a newer app: the terminal with each command that reads the catalog, and the window at the top of Discover. Asking for one by id, link or `open` says that it needs a newer version of the app, instead of that it is not in the catalog. The versions up to 3.66.0 do not have R24: they refuse the whole catalog, warn, and keep the one they have (R14).

## Files

- `packages/core/src/catalog.ts:84` — `checkInstall` (ways to install)
- `packages/core/src/catalog.ts:247` — `validateCatalog`
- `packages/core/src/catalog.ts:316` — `normalizeCatalog`
- `packages/core/src/catalog.ts:366` — `catalogUrl`
- `packages/core/src/catalog.ts:487` — `downloadCatalog`; `:397` — `readLimited` (bytes); `:504` — `checkCatalogFeed`, `:374` — `feedUrl` and `:380` — `sha256Hex` (R23)
- `packages/core/src/newer-types.ts:92` — `setNewerAside` (R24), `:49` — `withoutReferences` (R24, R25), `:104` — `withNewer` (R26), `:107` — `newerNote` (R27)
- `packages/core/src/node/catalog.ts:25` — `loadCatalog`
- `packages/core/src/node/catalog.ts:43` — `saveCache`
- `packages/cli/src/context.ts:95` — `getCatalog` (`--update`; the feed and the warning of R11)
- `packages/cli/src/args.ts:63` — `--update`

## Tests

- `packages/core/test/core.test.ts:321` — validation (folder `..`, repo without https, unknown type, new version, dependency and combo with a missing item, repeated id, id read as a setup code), `catalogUrl`, accepted and rejected download (http, not JSON, redirect to http, server error), the 5 MB limit in bytes (multibyte text, streamed body, declared size), redirects followed by hand (http refused before the request, https followed, hidden redirect, no `location`, too many), newer, older and broken cache, and the cache date compared as a date (offset, milliseconds, earlier instant).
- `packages/core/test/catalog-hash.test.ts` — R23: `sha256Hex` against Node's sha256, `feedUrl`, the match kept (catalog, then feed), one byte more, a feed without the hash or with one that is not 64 lowercase hex, a feed that does not download (server error, redirect to http, over 1 MB, no network), a feed address on http or empty refused before any request to it, a catalog over 1 MB still downloaded under its own limit, and no feed asked for after a failed catalog.
- `packages/cli/test/catalog-update.test.ts` — R11 and R23 in `--update`, with `homedir()` in a temp folder: from the site (a blank variable included) the feed is asked for, a mismatch keeps nothing and adds the line to try again, and a catalog from another site is refused before the feed; with `SPECIALIST_CATALOG_URL` only the catalog is asked for, after the warning line.
- `packages/core/test/newer-types.test.ts` — R24 to R27: what leaves and what stays, the strict readings, 12 ways to write a type wrong, 7 other errors that still refuse everything, forged marks, the hash, no step for the item or for what needs it, block, risk and policy kept, private items.
- `packages/cli/test/newer-types.test.ts` — R24 to R27 through `--update`, `catalog`, `install`, `open`, `link`, `policy` and `remove`.
- `apps/manager/tests/agent/newer-types.test.ts` and `apps/manager/tests/interface/newer-types.test.tsx` — R24 to R27 in the agent (round, start, plan, links, scan, turn off, remove, mark, policy) and in the window (count, tag, drawer, requests).
- `packages/core/test/pinning.test.ts` — R22: `b5b01ac4f889`, `--upload-pack=x`, uppercase hex, a number and `null` are refused; 40 lowercase hex passes and survives `normalizeCatalog`.
- `packages/core/test/core.test.ts:62-73` — `resolveChoice` and `matchesSearch`. The same file checks the build's `one` rule (R21).
- No test: the 15 s limit, R17, R18, R19 and the `--update` gate. No test proves that the validation runs in the browser.

## Known failures

None.
