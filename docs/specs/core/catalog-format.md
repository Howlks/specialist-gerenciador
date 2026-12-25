# Catalog format

> Status: ready · Area: core

## What it does

Defines the file `catalog/catalog.json`, which the site, the manager, the terminal and the MCP connector read. The hand-edited source is `data/catalog.json`; the build adds the stats and the seal (see `operations/data-pipeline.md`).

## Rules

R1. Top of the file: `name`, `site`, `version` (1 today), `updatedAt`, `starThreshold` (500), `categories`, `kinds`, `environments` (each with `name`, `short` and `desc`), `prerequisites`, `prerequisiteInfo`, `themes`, `levels`, `en` (`categories`, `kinds`, `environments`, `prerequisites`, `prerequisiteInfo`, `themes`, `levels`), `items`, `packs`. These names are English since slice 3 of `planned/english-names.md` (R18), with no old name kept: a catalog with the Portuguese names has no `version` and is refused (R14).
R2. Item, fields the core validation requires: `id`, `name`, `repo` (`dono/nome`), `kind` (key of `kinds`), `env` (non-empty list of keys of `environments`), `i` (how to install).
R3. Item, fields only the build validation requires: `cats`, `sub`, `what`, `lvl`, `run` (see `operations/catalog-validation.md`).
R4. `private: true`, on an item or a pack, never comes from a file: only `mergePrivateCatalog` writes it (`private-catalog.md` R10). Item, optional fields: `official`, `chat`, `ctx`, `note`, `models`, `selfUpdate`, `unpinnedNote`, `installNote`, `powers`, `videos`, `preview`, `detect`, `os`, `deps`, `need`, `req`, `uses`, `targets`, `access`, `offline`, `disk`, `advanced`, `risk`, `network`, `en`, `equivalents` (the ids of other items that do the same thing, `manager/system-tips.md` R18), `claim` (the author claim, `{ login, since, reviewedAt? }`, written on approval and checked by the build, `operations/author-claim.md` R5, R6), and, on an MCP connector, `tools`, `toolsCheckedAt` and `toolsSource` (the tools its author lists, `core/connector-tools.md` R1 to R3), `plugin` (`{ name, folder }`, the item's Claude Code plugin for the generated marketplace, `site/install-with-ai.md` R7) and, on an `mcp` item, `mcp` (`{ command, args }` or `{ url }`, the server of the Cursor and VS Code links, R12 there) and, on an `mcp` or `plugin` item, `connector` (what else its connector runs, R23) and, on a `skill` or `plugin` item, `skills` (the repository folders with a `SKILL.md`, the skill `.zip` files, R14 there). `videoQuery` (text, 3 to 80 characters) exists only in `data/catalog.json`: it is the curation's search term for the weekly video suggestions (`operations/video-suggestions.md` R7), and the build drops it from the public catalog (`scripts/public-catalog.mjs:44`). The format of `preview` (`before`, `after`, `task`, `taskEn`, `clip`, `credit`) and of `videos` is in `operations/catalog-validation.md` (R10, R11).
R5. Fields the build adds: `tok` (R21), `trending` (R22), `evaluation` (a measured skill, `core/eval-score.md` R5), `toolsTok` (the estimate of the listed tools, `core/connector-tools.md` R4), `gh` (`stars`, `contributors`, `funding`, `license`, `push`, `created`, `archived`, `language`, `size`) and `security` (`level`, `checkedAt`, `checks`, `findings`, `commit?`, `files?`, `filesSha256?`, `reading?`, `changes?`, `packages?` (`operations/package-provenance.md` R3), `reviewed?`). `security.commit` is the released commit, in 40 lowercase hex, with its file count and hash (`operations/catalog-security.md` R13, R20); a fresh clone of a `repo` or `skilldir` item installs it (`core/install-plan.md` R25), and the core refuses one in another format (`core/catalog-validate-download.md` R22). `security.reading` says what was read and what was left out (`large`, `overLimit`, `binaries`, `otherSource`, `links`, `submodules`, `lfs`, `read`, `coverage`, `source`, `reason?`; `operations/catalog-security.md` R26) and `security.changes` summarizes what changed since the previous released commit (`from`, `at`, `findings`, `rulesChanged?`, `instructions?`, `added?`, `removed?`, `scripts?`, `access?` with `tools` and `hooks`, the tool permissions and hook events the update starts to ask for; R27).
R6. Item and pack `id` follows `^[a-z0-9][a-z0-9._-]{0,63}$` in both validations, and both reject an id that starts with `sa-`, `pac-` or `plug-`, in any case, because it would be read as a setup code. The two rules live in the core (`ID_RE`, `CODE_PREFIX_RE`, `packages/core/src/catalog.ts:13-15`) and the build imports them.
R7. `i.t` is one of: `cmd` (`c[]`), `one` (`win`, `mac`), `open` (`win`, `mac`, `msg`), `info` (`msg`), `pip` (`dir`, `pkgs`), `repo` (`url`, `dir`, `all[]`, `venv`, `pipLocal`, `msg`, `msgWin`, `msgMac`), `skilldir` (`url`, `dir`), `agentfile` (`url`, `dir`, `agents[]`, [agents-in-catalog.md](agents-in-catalog.md) R1), `rulefile` (`file`, `commit`, `sha256`, only for the kind `rule`, `rules-in-catalog.md` R1).
R8. `req`: `v` (minimum VRAM, GB), `r` (ideal VRAM), `ram`, `gpu` (`any`, `nvidia`, `nv+apple`), `cpu`, `cpuFast`, `from` (id of another item).
R9. Pack: the core requires a unique `id`, `name` and a non-empty `mods[]` with ids of items that exist; `theme`, when present, must be a key of `themes` (`packages/core/src/catalog.ts:95-99`). The build also requires `goal`, rejects a missing or unknown `theme` when `themes` exists, and rejects `network` and `videoQuery` (`scripts/validate.mjs:306-310`). Optional: `pitch`, `en`, `videos`, `preview`, `advanced`, `risk`; no validation requires `pitch` or `en`. A reference setup adds `source` (`author`, `url`, `title?`, `checked`), `summary` (with `en.summary`) and `missing`, with the `reference` theme; the core refuses a `source` that is not an object with an `https:` `url` ([reference-setups.md](reference-setups.md) R1 to R5). `cover` is written by the build from the cover files, and one written by hand stops it (`site/pack-cover.md` R3).
R10. Advanced use: `advanced: 1` turns the warning on; the build requires `risk` and accepts `network` only on an item. The English texts are in `en.risk` and `en.network`.
R11. An item that only appears in advanced-use packs inherits the pack's warning. An item that is also in a regular pack does not inherit it. A regular pack with any advanced-use item also asks for the warning (`packHasAdvanced`, `packages/core/src/catalog.ts:315`).
R12. Current numbers: 196 items (6 in-house), 43 packs (3 of them reference setups, 6 in-house), 19 categories, 9 kinds, 8 themes, 4 environments.
R13. `lvl` is one of the keys of `en.levels` (today `easy`, `medium` and `advanced`, since slice 8 of `planned/english-names.md`, R23), so the English site always has its translation; the build refuses any other value and an `en.levels` key without its Portuguese name in `levels`. In a catalog without `en.levels`, `lvl` is free text.

**The core rejects**

R14. `version` missing or greater than `SUPPORTED_VERSION` (1) (`packages/core/src/catalog.ts:58-59`).
R15. A `dir` of `pip`, `repo` and `skilldir` outside `^[A-Za-z0-9._-]+$` or equal to `.` or `..`; a `url` of `repo` and `skilldir` without https; an `open` page that is not http or https (`packages/core/src/catalog.ts:16-22, 40-48`).

**What the build and the core fill in**

R16. The build fills `os` (`win`, `mac`, `linux` at 1), and empty `deps` and `need` (`scripts/public-catalog.mjs:47-49`).
R17. The core fills `starThreshold` 500, `os`, `deps`, `need`, `cats`, `req` and a zeroed `gh` (`packages/core/src/catalog.ts:105-119`).
R18. An item whose effective seal is `risk` (`security.reviewed.level` overrides `security.level`) and that has no `advanced` gets `advanced: 1`, `risk` and `en.risk` with a fixed text (`scripts/public-catalog.mjs:28-36`).
R19. The build removes the `risk` items from regular packs. An advanced-use pack stays the same. A regular pack in which every item is `risk` keeps its items and its id and becomes advanced use: `advanced: 1`, with the default pack risk warning in `risk` and `en.risk` (`scripts/public-catalog.mjs:64-72`).
R20. `ctx` (0 to 4, the context weight of an item) is read only by the site (`apps/web/src/features/setup/resolve.ts:31`); the core, the terminal and the connector ignore it.
R21. `tok` (an integer, 0 or more) is the item's always-on token estimate: what it puts in the AI's context while enabled, with the library's formula (`listingCost`, about 4 characters per token). The build writes it from the security scan of the item's repository (`operations/catalog-security.md` R28): a `skill` from the listing lines of the `SKILL.md` files it installs, a `plugin` or `mod` (or a `skill` installed as a plugin) from the listing lines of the parts of the plugins it installs, a `rule` from its text. An item whose repository was not read, one whose install names no skill or plugin the clone has (a marketplace only, a plugin from another repository), a `skill` with no `SKILL.md` read or with its own installer, and the `mcp`, `app`, `cli` and `lib` kinds have no `tok`; a `tok` written by hand in `data/catalog.json` is dropped. It does not replace `ctx`, which the site still reads (R20). `itemTokens` and `catalogWeight` of specialist-context read it.

### Trending

R22. `trending` (an integer, can be 0 or negative) is the number of stars the item's repository gained in the last weekly stats run: the build copies it from `weekGain` in `data/stats.json` (`operations/stats-update.md` R21). It is absent when the gain is unknown: a repository seen for the first time, one not found in the last run, or stats from before the weekly gain existed. A `trending` written by hand in `data/catalog.json` is dropped. The shared sort order `trending` ("Em alta na semana", Trending this week) reads it, in the site's Explore and Packs and in the window's Discover (`core/filters-and-search.md` R4, R16); a pack's gain is the sum of its items' known gains.

### What a connector is

R23. `connector` says what tells the item's connector apart, whatever its name on the computer (`team-policy.md` R21): `npm` and `pypi` packages, `images` of a registry (with its owner, without the tag), `urls`, `programs` it installs (without the path) and `names`, the ones its own installer gives it. It installs nothing. Written by hand only for what the install does not say: the `claude mcp add` lines, the `mcp` field and `uv tool install` are read on their own. An address on this computer (`localhost`, `127.0.0.1`) is only a port, where a person's own server may be, so it counts only together with one of the item's names. An image without an owner (`node`, `my-server`) is anybody's and says nothing. The build refuses a `mcp` item that nothing recognises, a value that is not exact, and a value two items share (`connectorItemProblems`). The reading of a catalog never judges the field: a list with a wrong or newer shape is left out, and an app from before it ignores it.

Known limits. A plugin's own connector (claude-mem, oh-my-claudecode, ruflo and aseprite-ai start a file of the plugin; universal-modder and expo bring the public address of fal and of Expo; ecc brings chrome-devtools) is judged with the plugin, and by the item it is when it is one; copied by hand into an AI, the first six are not recognised, because the file or the address alone is not the plugin. burp-suite is the program: its connector is `burp-mcp`. A local server whose person changed the port or the name is found only by its name. Not read: `docker compose`, `docker exec` and `docker mcp`, a JSR package or an address in `deno run`, a `deno task`, `npm run` or `bun run` script (the text is in another file), `python -m <module>`, and other launchers (`nix run`, `mise exec`, `volta run`, `dotenv-cli`, `op run`).

## Files

- `packages/core/src/types.ts:5` — types `InstallSpec`, `CatalogItem`, `Pack`, `Catalog`
- `packages/core/src/catalog.ts:246` — `validateCatalog`; `:315` — `normalizeCatalog`
- `packages/core/src/catalog.ts:642`, `:656`, `:664`, `:691` — `isAdvanced`, `packHasAdvanced`, `advancedPacksOf`, `isAdvancedItem`
- `scripts/validate.mjs:206` — build validation
- `scripts/public-catalog.mjs:46` — `buildPublicCatalog` (defaults, risk gate, `tok`, `trending`)
- `packages/core/src/node/catalog-tokens.ts` — `cloneTokens` and `itemTok` (R21)
- `packages/core/src/connector-items.ts` — `connectorProblem`, `connectorItemProblems` (R23)
- `data/catalog.json` — hand-edited source
- `catalog/catalog.json` — generated public file
- `docs/CURATION.md` — fill-in guide for curation

## Tests

- `packages/core/test/core.test.ts` — the real catalog loads, advanced use, `packHasAdvanced`, an item or pack id that starts like a setup code rejected (R6)
- `apps/web/test/data.test.ts` — `lvl` outside `en.levels` refused (R13)
- `tests/test-video-suggestions.mjs` — `videoQuery` validated and dropped from the public catalog (R4)
- `packages/core/test/catalog-tokens.test.ts` — the estimate per item kind and none without a reading; `tests/test-security.mjs:630` — the build writes `tok`, none without a reading, a hand-written one dropped (R21)
- `tests/test-update.mjs` — the build copies `weekGain` to `trending` and drops a hand-written one (R22); `packages/core/test/filters.test.ts` — the `trending` order and a pack's sum (R22)
- `tests/test-security.mjs` — every item of the public catalog has `security`; a risk item leaves the regular pack and the review puts it back (`:148`); a regular pack whose items are all at risk becomes advanced use with the risk warning (`:170`)

- `packages/core/test/known-connectors.test.ts` — every connector of the catalog found from what its own install writes, the near names and the person's own servers that are not, and the field's checks (R23)

## Known failures

None.
