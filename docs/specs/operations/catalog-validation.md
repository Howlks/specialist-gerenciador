# Catalog validation

> Status: ready · Area: operations

## What it does

`node scripts/validate.mjs` checks that `data/catalog.json` is consistent before the site is generated. It is the first step of `npm test` and runs inside `data.mjs`. It enforces content rules (videos, preview, warnings, filters) that the core does not enforce. It does not repeat every core rule (a safe `dir`, non-empty `pkgs` and `env`, `version`, the type of `starThreshold`): the data build also runs the core validation on the public catalog, the same one a downloaded catalog goes through, so the build refuses everything the terminal, the manager and the connector would refuse (`operations/data-pipeline.md` R3).

## Rules

R1. Item, required fields: `id`, `name`, `repo`, `kind`, `cats`, `env`, `sub`, `what`, `lvl`, `i`, `run`. Missing or empty text is an error. When the catalog has `en.levels`, `lvl` must be one of its keys (`core/catalog-format.md` R13).
R2. Item and pack id: `^[a-z0-9][a-z0-9._-]{0,63}$`, unique, and never starting with `sa-`, `pac-` or `plug-` (in any case).
R3. `repo` in the `dono/nome` format. `kind`, `cats`, `env` and `need` must exist in the top-level lists (`kinds`, `categories`, `environments`, `prerequisites`).
R4. Every repository must have an entry in `data/stats.json` with an integer `stars`: an empty entry (a repository never found) is refused, so an item is never published with 0 stars by mistake.
R5. Each prerequisite needs an explanation in `prerequisiteInfo`. The explanation in `en.prerequisiteInfo` is only required when the catalog has `en.prerequisites`.
R6. `powers` and `en.powers`: 2 to 4 sentences, up to 120 characters each.
R7. Install by type: `cmd` with a non-empty list; `one` with `win` and `mac` as text, non-empty for every system the item supports in `os` (`mac` serves Mac and Linux), and at least one of them with a command (an empty line means no command for that system, so that system must be `0` in `os`: `core/catalog-validate-download.md` R21); `open` with some https page; `info` with a message; `pip` with `dir` and `pkgs` as text; `repo` and `skilldir` with an https `url` and `dir` as text.
R8. `deps` and `req.from` point to items that exist.
R9. Advanced use (item and pack): `advanced` can only be `1` or `true`; `risk` is required, 20 to 500 characters, with `en.risk`; `network` only on an item, with `en.network`, also 20 to 500. `risk` or `network` without `advanced` is an error.
R10. Videos: 1 to 6 on an item, 1 to 4 on a pack (`MAX_PACK_VIDEOS` from the core, the most the pack card shows); YouTube or Instagram `url`; `title` and `creator` up to 200 characters; `channel` from the same service; `checked` (YYYY-MM-DD); `language` `pt` or `en`; no repeats and no unknown key. The old `video` field on the item is an error. `videoQuery`, optional and only on an item (the search term of `operations/video-suggestions.md` R7), is text of 3 to 80 characters with no line break and no space at either end; on a pack it is an error.
R11. Preview (item and pack): only the keys `before`, `after`, `task`, `taskEn`, `clip` and `credit`. `before` and `after` with different `src` and different content (SHA-256 of the files), webp, avif, png or jpg image at `/previas/<id>/<arquivo>`, where the folder is the item or pack id and the file follows the id format (the clip too); up to 400 KB; `before`, `after` and `clip` with `alt` and `altEn` (10 to 300); `task` and `taskEn` (20 to 500); `clip` optional, mp4 or webm up to 3 MB, with integer `segundos` from 1 to 20; `credit.autor` up to 120 characters and `credit.licenca` from the list; a license other than `proprio` requires an https `fonte`. The file must exist in `apps/web/public`. The clip length is the declared `segundos`; the file itself is not measured.
R12. Filters: `uses` and `targets` as a non-empty list, no repeats, with values from `packages/core/src/filters.ts`; `access` from the list there; `offline` 0, 1, `true` or `false`; `disk` a number greater than 0 and up to 2000 (GB). With `selfUpdate` (only 1; `core/install-plan.md` R15), `note` and `en.note` name the exact version the commands install. `equivalents`: a non-empty list of ids of other items of the catalog, no repeats (`manager/system-tips.md` R18).
R13. Pack: `name`, `goal`, non-empty `mods` with items that exist, known `theme` (when the catalog has `themes`), no `network`, no `cover` written by hand. The same run checks the files of `apps/web/public/covers/` (`site/pack-cover.md` R2, R3) and each reference setup: its `source`, `summary`, `missing` and theme, with `checked` not after the build clock (`today`, from `generateData`); a source older than 180 days does not fail and is listed after "Catálogo ok" (`core/reference-setups.md` R2 to R4).
R14. Error: prints the list and exits with 1. Success: prints the count of projects and packs.
R15. A catalog without the top-level lists (`items`, `packs`) or maps (`kinds`, `categories`, `environments`, `prerequisites`), with an item or pack that is not an object, or stats without `repos` is reported as errors, never as an exception; the other checks only run once the shape is right.
R16. Exact versions (`validatePinning`, rule of the core's `unpinnedPackages`): every install line (`cmd`, the `one` lines and the `all` of `repo`) that runs `npx`, `bunx`, `pnpm dlx`, `uvx` or `uv tool install` names each package with an exact version. The texts that tell the person to run one (`run`, `note`, `i.msg`, `i.msgWin`, `i.msgMac` and their `en` versions, `shownTexts`) follow the same rule, since the person copies them. A quoted command inside a line (`bash -c "npx …"`) is read too, and the extra packages of `--with`, `-w` and `--with-editable` in `uvx` and `uv tool install` need `==<versão>`. On npm, `<pacote>@<n.n.n>` with an optional suffix (`-rc.1`), also in `-p` and `--package`; in `uvx`, `<pacote>@<versão>`; in `--from` and `uv tool install`, `<pacote>==<versão>`; a PyPI version starts with a digit. A git source ends with the full commit: `@<40 hex>` in uv, `#<40 hex>` on npm. `@latest`, another tag, a range (`^`, `~`, `>=`, `*`), a wildcard and a package without a version are errors, with the item, the package and the line. Every line of `data/catalog.json` follows it (`planned/security-phase-2.md` R4).
R17. `security.commit`, when present, is 40 lowercase hex (`COMMIT_RE`), the same rule as the core (`core/catalog-validate-download.md` R22).
R18. A connector's tools (`validateTools`): the core's `connectorToolsProblems` (`core/connector-tools.md` R2, R3: a name `^[A-Za-z0-9_.-]{1,64}$` once per list, at most 100 tools, descriptions of 1 to 160 characters, `toolsCheckedAt` a real date not in the future, `toolsSource` `author`, the extra fields only with `tools`, `tools` only on an MCP connector), plus `descEn` on every tool.
R19. `evaluation` in an item or a pack is an error: the score comes from `data/evaluations.json`, which the same run checks when it exists (`core/eval-score.md` R2 to R4).
R20. An install that is not fixed says so (`unpinnedInstall`). `lineStates` reads each install line as `pinned` (an exact npm or PyPI version, `skills add <owner>/<repo>#<40 hex>`, `img2threejs install --ref <40 hex>`, a script whose every address names a version or a commit), `none` (a remote server, `npm install` or `uv sync` in the cloned folder, a program an earlier line installed fixed) or `unpinned`, which is also every command it does not know: a new way to install stops the build until it is declared or taught. The clone of a repository other than the item's counts too, and so does a kind of install (`i.t`) it does not know, unless that names its own full `commit`. An item with such a line needs `unpinned: 1` in `data/catalog.json`, which the build drops from the public catalog; `unpinned: 1` with nothing unpinned is an error, so it leaves when the line is fixed. `unpinnedNote: 1` says the item's `note` and `en.note`, both required, tell what comes without a fixed version and when: in a line, or later, when the program runs. The plan shows it (`core/install-plan.md` R15).

## Files

- `scripts/validate.mjs:275` — `validateCatalog`
- `scripts/validate.mjs:68` — `validateId`; `:77` — `validateAdvanced`; `:33` — `validateOneLines`; `:44` — `validatePinning` (R16, R17, R20); `:254` — `validateTools` (R18)
- `scripts/validate.mjs:122` — `validatePreview`; `:178` — `validateVideos`; `:205` — `validateVideoQuery`; `:215` — `validateFilters`
- `packages/core/src/pinning.ts:111` — `unpinnedPackages`; `:133` — `installLines`; `:243` — `shownTexts`; `:13` — `COMMIT_RE`; `lineStates`, `unpinnedInstall` (R20)
- `packages/core/src/filters.ts` — lists `USES`, `TARGETS` and `ACCESS_TYPES`
- `scripts/data.mjs:211` — runs the validation in the data build
- `packages/core/src/catalog.ts:67` — core validation (minimal format)

## Tests

- `apps/web/test/data.test.ts` — inconsistent catalog stops the build, a public catalog the core refuses stops it too, advanced use, ids, filters, `lvl` (R1) and a catalog without its lists reported, not thrown (R15)
- `packages/core/test/core.test.ts:340` — the `one` rule of R7: an empty line only for a system off in `os`
- `apps/web/test/media.test.tsx` — preview (`:29-67`, with the folder named after the id and the content check of R11), videos and the old `video` field, and the whole catalog passing the rules (`:167-171`)
- `packages/core/test/pinning.test.ts` — R16: rejects `@latest`, `@next`, no version, `^`, `~`, `>=`, `*`, `==1.*`, `uvx` and `uv tool install` without a version and a git source without a commit, in `cmd`, `one` and `repo.all`, in the `run`, `note` and `msg` texts, in a quoted command and in `--with`; accepts `@1.2.3`, `-rc.1`, `-p`, `--package=`, `==1.2.3`, extras and `@<40 hex>`; every line of the real catalog passes. R17: a short, uppercase or flag-like `security.commit` is refused. R19: each state, an unknown command, an undeclared line, a needless declaration, a note missing in a language, and the pins of the real catalog
- `tests/test-video-suggestions.mjs` — `videoQuery` of R10: 3 to 80 characters, no line break or outer space, refused on a pack
- `packages/core/test/connector-tools.test.ts` — R18: a bad name, a future date and a missing `descEn` refused by the build, the same rules in the core
- `npm test` runs the script on the real catalog

## Known failures

None.
