# Catalog format

> Status: ready · Area: core

## What it does

Defines the file `catalog/catalog.json`, which the site, the manager, the terminal and the MCP connector read. The hand-edited source is `data/catalogo.json`; the build adds the stats and the seal (see `operations/data-pipeline.md`).

## Rules

R1. Top of the file: `nome`, `site`, `versao` (1 today), `atualizadoEm`, `limiteEstrelas` (500), `categorias`, `tipos`, `ambientes`, `prerequisitos`, `prerequisitosInfo`, `temas`, `en`, `itens`, `pacotes`.
R2. Item, fields the core validation requires: `id`, `name`, `repo` (`dono/nome`), `kind` (key of `tipos`), `env` (non-empty list of keys of `ambientes`), `i` (how to install).
R3. Item, fields only the build validation requires: `cats`, `sub`, `what`, `lvl`, `run` (see `operations/catalog-validation.md`).
R4. Item, optional fields: `official`, `chat`, `ctx`, `note`, `models`, `poderes`, `videos`, `previa`, `detect`, `os`, `deps`, `need`, `req`, `usos`, `alvos`, `acesso`, `offline`, `disco`, `avancado`, `risco`, `rede`, `en`. The format of `previa` (`antes`, `depois`, `tarefa`, `tarefaEn`, `clipe`, `credito`) and of `videos` is in `operations/catalog-validation.md` (R10, R11).
R5. Fields the build adds: `gh` (`estrelas`, `contribuidores`, `apoio`, `licenca`, `push`, `criado`, `arquivado`, `linguagem`, `tamanho`) and `seg` (`nivel`, `verificadoEm`, `checks`, `achados`, `commit?`, `revisado?`).
R6. Item and pack `id` follows `^[a-z0-9][a-z0-9._-]{0,63}$` in both validations. Only the build rejects an id that starts with `sa-`, `pac-` or `plug-`, in any case (`scripts/validate.mjs:23-27`).
R7. `i.t` is one of: `cmd` (`c[]`), `one` (`win`, `mac`), `open` (`win`, `mac`, `msg`), `info` (`msg`), `pip` (`dir`, `pkgs`), `repo` (`url`, `dir`, `all[]`, `venv`, `pipLocal`, `msg`, `msgWin`, `msgMac`), `skilldir` (`url`, `dir`).
R8. `req`: `v` (minimum VRAM, GB), `r` (ideal VRAM), `ram`, `gpu` (`any`, `nvidia`, `nv+apple`), `cpu`, `cpuFast`, `from` (id of another item).
R9. Pack: the core requires a unique `id`, `name` and a non-empty `mods[]` with ids of items that exist; `tema`, when present, must be a key of `temas` (`packages/core/src/catalog.ts:92-96`). The build also requires `goal`, rejects a missing or unknown `tema` when `temas` exists, and rejects `rede` (`scripts/validate.mjs:189-192`). Optional: `pitch`, `en`, `videos`, `previa`, `avancado`, `risco`; no validation requires `pitch` or `en`.
R10. Advanced use: `avancado: 1` turns the warning on; the build requires `risco` and accepts `rede` only on an item. The English texts are in `en.risco` and `en.rede`.
R11. An item that only appears in advanced-use packs inherits the pack's warning. An item that is also in a regular pack does not inherit it. A regular pack with any advanced-use item also asks for the warning (`packHasAdvanced`, `packages/core/src/catalog.ts:256`).
R12. Current numbers: 144 items, 30 packs, 18 categories, 7 kinds, 7 themes, 4 environments.
R13. `lvl` is free text: the build only requires that it exists (`scripts/validate.mjs:18`). Today the catalog uses `Fácil`, `Médio` and `Avançado`.

**The core rejects**

R14. `versao` missing or greater than `SUPPORTED_VERSION` (1) (`packages/core/src/catalog.ts:56-57`).
R15. A `dir` of `pip`, `repo` and `skilldir` outside `^[A-Za-z0-9._-]+$` or equal to `.` or `..`; a `url` of `repo` and `skilldir` without https; an `open` page that is not http or https (`packages/core/src/catalog.ts:14-20, 38-46`).

**What the build and the core fill in**

R16. The build fills `os` (`win`, `mac`, `linux` at 1), and empty `deps` and `need` (`scripts/public-catalog.mjs:43-45`).
R17. The core fills `limiteEstrelas` 500, `os`, `deps`, `need`, `cats`, `req` and a zeroed `gh` (`packages/core/src/catalog.ts:102-115`).
R18. An item whose effective seal is `risco` (`seg.revisado.nivel` overrides `seg.nivel`) and that has no `avancado` gets `avancado: 1`, `risco` and `en.risco` with a fixed text (`scripts/public-catalog.mjs:27-35`).
R19. The build removes the `risco` items from regular packs. An advanced-use pack stays the same. A regular pack in which every item is `risco` keeps its items and its id and becomes advanced use: `avancado: 1`, with the default pack risk warning in `risco` and `en.risco` (`scripts/public-catalog.mjs:60-68`).

## Files

- `packages/core/src/types.ts:5` — types `InstallSpec`, `CatalogItem`, `Pack`, `Catalog`
- `packages/core/src/catalog.ts:65` — `validateCatalog`; `:120` — `normalizeCatalog`
- `packages/core/src/catalog.ts:263`, `:277`, `:284`, `:311` — `isAdvanced`, `packHasAdvanced`, `advancedPacksOf`, `isAdvancedItem`
- `scripts/validate.mjs:149` — build validation
- `scripts/public-catalog.mjs:37` — `buildPublicCatalog` (defaults, risk gate)
- `data/catalogo.json` — hand-edited source
- `catalog/catalog.json` — generated public file
- `docs/CURATION.md` — fill-in guide for curation

## Tests

- `packages/core/test/core.test.ts` — the real catalog loads, advanced use, `packHasAdvanced`
- `tests/test-security.mjs` — every item of the public catalog has `seg`; a risk item leaves the regular pack and the review puts it back (`:144`); a regular pack whose items are all at risk becomes advanced use with the risk warning (`:166`)

## Known failures

- The `ctx` field exists in 81 items and no code in `packages/core` or `packages/cli` reads it.
- `seg.commit` is the scanned commit, not the one that will be installed: the plan does not use it (`packages/core/src/plan.ts:118`).
- `docs/CURATION.md:87` lists 6 themes; the catalog has 7 (`reversa` is missing).
- The core does not reject an id that starts with `sa-`, `pac-` or `plug-` (`packages/core/src/catalog.ts:71`, `:92`). In a downloaded catalog, the terminal and the MCP connector read such an id as a setup code, and the item is not found (`packages/core/src/resolve.ts:35`).
- No validation limits the values of `lvl` (`scripts/validate.mjs:18`). On the English site, a value without `en.niveis` and without a `lvl.*` key shows as it is, untranslated (`apps/web/src/lib/i18n/translate.ts:86-92`).
