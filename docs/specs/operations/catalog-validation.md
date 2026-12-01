# Catalog validation

> Status: ready · Area: operations

## What it does

`node scripts/validate.mjs` checks that `data/catalogo.json` is consistent before the site is generated. It is the first step of `npm test` and runs inside `data.mjs`. It enforces content rules (videos, preview, warnings, filters) that the core does not enforce, but it does not enforce everything the core enforces.

## Rules

R1. Item, required fields: `id`, `name`, `repo`, `kind`, `cats`, `env`, `sub`, `what`, `lvl`, `i`, `run`. Missing or empty text is an error.
R2. Item and pack id: `^[a-z0-9][a-z0-9._-]{0,63}$`, unique, and never starting with `sa-`, `pac-` or `plug-` (in any case).
R3. `repo` in the `dono/nome` format. `kind`, `cats`, `env` and `need` must exist in the top-level lists (`tipos`, `categorias`, `ambientes`, `prerequisitos`).
R4. Every repository must have an entry in `data/estatisticas.json`.
R5. Each prerequisite needs an explanation in `prerequisitosInfo`. The explanation in `en.prerequisitosInfo` is only required when the catalog has `en.prerequisitos`.
R6. `poderes` and `en.poderes`: 2 to 4 sentences, up to 120 characters each.
R7. Install by type: `cmd` with a non-empty list; `one` with `win` and `mac` as text; `open` with some https page; `info` with a message; `pip` with `dir` and `pkgs` as text; `repo` and `skilldir` with an https `url` and `dir` as text.
R8. `deps` and `req.from` point to items that exist.
R9. Advanced use (item and pack): `avancado` can only be `1` or `true`; `risco` is required, 20 to 500 characters, with `en.risco`; `rede` only on an item, with `en.rede`, also 20 to 500. `risco` or `rede` without `avancado` is an error.
R10. Videos (item and pack): 1 to 6; YouTube or Instagram `url`; `titulo` and `criador` up to 200 characters; `canal` from the same service; `verificado` (YYYY-MM-DD); `idioma` `pt` or `en`; no repeats and no unknown key. The old `video` field on the item is an error.
R11. Preview (item and pack): only the keys `antes`, `depois`, `tarefa`, `tarefaEn`, `clipe` and `credito`. `antes` and `depois` different, webp, avif, png or jpg image at `/previas/<pasta>/<arquivo>`, where folder and file follow the id format (the folder does not have to be the item id); up to 400 KB; `antes`, `depois` and `clipe` with `alt` and `altEn` (10 to 300); `tarefa` and `tarefaEn` (20 to 500); `clipe` optional, mp4 or webm up to 3 MB, with integer `segundos` from 1 to 20; `credito.autor` up to 120 characters and `credito.licenca` from the list; a license other than `proprio` requires an https `fonte`. The file must exist in `apps/web/public`.
R12. Filters: `usos` and `alvos` as a non-empty list, no repeats, with values from `packages/core/src/filters.ts`; `acesso` from the list there; `offline` 0, 1, `true` or `false`; `disco` a number greater than 0 and up to 2000 (GB).
R13. Pack: `name`, `goal`, non-empty `mods` with items that exist, known `tema` (when the catalog has `temas`), no `rede`.
R14. Error: prints the list and exits with 1. Success: prints the count of projects and packs.

## Files

- `scripts/validate.mjs:149` — `validateCatalog`
- `scripts/validate.mjs:24` — `validateId`; `:33` — `validateAdvanced`
- `scripts/validate.mjs:66` — `validatePreview`; `:108` — `validateVideos`; `:134` — `validateFilters`
- `packages/core/src/filters.ts` — lists `USES`, `TARGETS` and `ACCESS_TYPES`
- `scripts/data.mjs:38` — runs the validation in the data build
- `packages/core/src/catalog.ts:65` — core validation (minimal format)

## Tests

- `apps/web/test/dados.test.ts` — inconsistent catalog stops the build, advanced use, ids and filters
- `apps/web/test/midia.test.tsx` — preview (`:29-46`), videos and the old `video` field, and the whole catalog passing the rules (`:133-137`)
- `npm test` runs the script on the real catalog

## Known failures

- `one` accepts `win` or `mac` as empty text (`scripts/validate.mjs:11`). The items `claude-squad`, `aoe`, `radare2` and `binwalk` have an empty `win` (`data/catalogo.json:3218`, `:3269`, `:6770`, `:7437`): on Windows they become "sem comando" (no command).
- Without the `en.prerequisitos` block, a prerequisite with no English explanation passes (`scripts/validate.mjs:155`). Today the block exists in the catalog.
- The real length of the clip is not measured: the declared `segundos` is what counts (`scripts/validate.mjs:87-88`).
- A catalog without `itens`, `pacotes` or `tipos` crashes the script with an exception instead of listing the error (`scripts/validate.mjs:157`, `:164`, `:185`).
- The validation does not check whether the commands pin a version, nor whether the `repo` still belongs to the same owner.
- There are two validations with different rules (this one and the core one). Only the core enforces a safe `dir` and non-empty `pkgs` in pip/repo/skilldir, non-empty `env`, `versao` and the type of `limiteEstrelas` (`packages/core/src/catalog.ts:42-46`, `:56-61`, `:77`). A downloaded catalog only goes through the core one.
