# Guides and tips: how it works, is it safe, how the big ones do it

> Status: planned · Area: core, manager and site

## What it does

Before installing or enabling, the user reads in plain words what the item is, how it works, what changes on their computer and what the security check read and did not read. The controller profile gets the same in the terminal. This spec only explains: choosing what to enable for the task belongs to `planned/advisor.md`. It is the first slice of "guides and tips": reference setups, system tips and community tips are in other specs (see "Known failures").

## Rules

**How it works**
R1. `data/catalog.json` gains `kindInfo`, one text per `kinds` key, and `en.kindInfo` with the same in English, like `prerequisiteInfo` (`scripts/validate.mjs:213-214`). The build refuses a `kinds` key without text in both languages and `scripts/public-catalog.mjs:83` takes the field to the public catalog. Each text says what the type is and when the AI uses it, with no number. Changes `core/catalog-format.md` R1 and `operations/catalog-validation.md` R5.
R2. The drawer shows the "Como funciona" ("How it works") block with `tiposInfo[kind]` in the screen's language. A catalog without `tiposInfo`, or without the `kind` key, has no block and no error.

**What changes on the computer**
R3. `guiaDoItem(item, { os, base, home })` (`packages/core/src/guia.ts`, new, no `node:*`) calls `itemSteps` (`packages/core/src/plan.ts:76`), the same code as the plan, and returns `{ status, efeitos, disco, acesso, leu }`. It does not read the disk, does not use the network and does not run anything. It passes `{TORCH}` as `torch`: the plan is what chooses.
R4. `efeitos` has one effect per step, in order. `pasta` (`mkdir`; `git clone` with `unlessExists`: `caminho` and, for the clone, `de`), `plugin` and `marketplace` (`claude plugin install` and `claude plugin marketplace add`: `nome`), `conector` (`claude mcp add`: `nome` through `mcpName` and `lancamento`, the text after ` -- ` or, for `--transport`, the URL), `programa` (`npm install -g` or `--global`, `uv tool install`, `uv pip install`: `cmd`), `instalador` (`exec` of `powershell` or `bash`: the `linha` that downloads and runs), `pagina` (`open`: `url`), `manual` (`msg`, only with `status` `manual`: `texto`) and `comando` (any other `shell`: `cmd`). `uv venv` and `msg` outside `manual` produce no effect. A step that no case recognizes becomes `comando`: it never disappears.
R5. `conector` and `comando` keep the text as the step has it (on Windows, with `cmd /c` before `npx`). The screen does not hide `@latest` or a missing version; pinning the version belongs to `planned/security-phase-2.md` R4.
R6. `status` `skip` gives empty `efeitos` and the screen says "sem versão para <sistema>" (`TXT.noOs`, `packages/core/src/plan.ts:48`). `status` `manual` makes the screen say the install is done by the user.
R7. `disco` is the item's `disk` field (GB, greater than 0), otherwise `null`. `acesso` is the `access` field when it is `conta`, `chave` or `pago`, otherwise `null`.

**What the check read**
R8. `leu` is `null` without `security` (as in `site/security-and-seals.md` R1). With `security`, the layers are the five of `planned/security-phase-2.md` R14, in this order: `instalacao` (check `comandos`), `instrucoes` and `codigo` (both by the `conteudo` check, which reads both), `pacotes` (only when the item's plan runs a package through `npx`, `bunx`, `pnpm dlx` or `uvx`, or a finding names one; otherwise the layer is not included; `securityLayers` in `packages/core/src/security-layers.ts`) and `reputacao` (any of `licenca`, `manutencao`, `popular`, `comunidade`). Each one is `leu` when `ok` is true or false and `nao-leu` when it is `null` or missing (`instalacao` also needs an install line); `pacotes` is `leu` with `security` present; `arquivos` is `security.files` (`planned/security-phase-2.md` R1) or `null`; plus `level` (the review wins), `data` and `commit`.
R9. The "O que foi lido" block of the Security section (`planned/full-catalog-scan.md` R11, which comes first) gains one line per R8 layer, "Não li o código deste item" when `codigo` is `nao-leu`, and a fixed list of what no read checks (natural-language injection, what a hook's script does beyond the patterns, secrets and binary content; `operations/catalog-security.md`). The number of files read, the large ones, the cut, the binaries and the code in other languages come from `security.reading`, not from this list; without `security.reading`, the `arquivos` number applies when it exists. It does not change the seal or the 8 checks of `site/security-and-seals.md` R7, and it complements the report of `planned/security-phase-2.md` R14. Changes `site/security-and-seals.md` R5 and `manager/drawer-and-media.md` R12.

**Screens**
R10. Site: the drawer shows "Como funciona" and "O que muda no seu computador" between the verdict and the affiliates. The `os` is the global state's (`site/item-drawer.md` R18) and `base` is `~/SpecialistAgent`. "O que muda" goes away with the item in `have`. Changes `site/item-drawer.md` R9.
R11. Manager: `CatalogDetails` shows the same two blocks between the PC verdict and "Como usar" ("How to use"). "O que muda" only shows with the item not installed. Changes `manager/drawer-and-media.md` R10.
R12. The blocks only inform: they do not enable, install or write anything. Installing follows the plan and the confirmation of `manager/install-plan-and-advanced-use.md` R19 and R20.
R13. The new texts (types, effects and layers) exist in Portuguese and English on the site and in the manager, never with "seguro", "safe" or "secure" (`planned/security-phase-2.md` R15; the seal says "analisado" ("analyzed")).

**Profile, in the terminal**
R14. `profile <id> --explain` (new flag, `packages/cli/src/args.ts:100`) prints and exits with 0 without changing anything, also without `--dry-run`. The AI follows `--ai`. With `--restore`, with no name, or with `pin` or `unpin`, it is a usage error. An unknown profile gives the error of `core/controller-profiles.md` R17. Changes `core/controller-profiles.md` R14 and the table of `core/cli-commands.md`.
R15. The output has five parts, in this order. **What it is**: `nome` and `descricao`. **How it works**: fixed text (enables what matches, stashes the rest in the library without deleting anything, `profile --restore` goes back; `core/controller-profiles.md` R10 and R11). **What changes**: the "Liga", "Guarda" and "Ficam" lines and the savings from `showChange` (`packages/cli/src/commands/library.ts:16`). **Files that change**: without repetition, the `caminho` or the `arquivo` of the `alavanca` of each item of `ligar` and `guardar` (when it has one) and the library folder. **Security of what it enables** (R16).
R16. For each item of `ligar` with `catalogo`, the catalog's effective level applies (the review wins). The part counts `ok`, `atencao`, `risco` and "sem análise" (no `catalogo` or no `security`) and lists the names of `atencao` and `risco`. What is already enabled is not included.
R17. Without a loaded catalog (`packages/cli/src/context-controller.ts:15`), every item counts as "sem análise", the output says the catalog did not load and the other four parts come out the same.

## Files

- `packages/core/src/guia.ts` (new) — `guiaDoItem` (R3 to R8); `packages/core/src/plan.ts:87` — `itemSteps`, the source of the effects
- [specialist-context catalog-link.ts:14](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/catalog-link.ts#L14) — `mcpName`, which becomes exported (R4)
- `specialist-context: src/core/controller/explicar.ts` (new) — files that change and security count (R15, R16); [specialist-context controller.ts:227](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/node/controller/controller.ts#L227) — `profilePlan`, base of the new `explicarPerfil`
- `packages/cli/src/commands/profile.ts:42` and `packages/cli/src/args.ts:100` — `--explain` (R14)
- `data/catalog.json`, `scripts/validate.mjs`, `scripts/public-catalog.mjs` — `tiposInfo` (R1)
- `apps/web/src/lib/catalog/types.ts` — `tiposInfo` in the type; `apps/web/src/features/drawer/ItemDrawer.tsx:182` — blocks (R10); `apps/web/src/features/security/SecuritySection.tsx:15` — "O que leu" (R9); `apps/web/src/lib/i18n/texts/drawer.ts` and `security.ts` — texts
- `apps/manager/src/interface/src/features/drawer/CatalogDetails.tsx:18` and `features/security/SecuritySection.tsx:14` — blocks (R11, R9); `apps/manager/src/shared/catalog.ts` — type; `apps/manager/src/interface/src/i18n/pt/base.ts` and `en/base.ts` — texts

## Tests

- **Effects:** `packages/core/test/guia.test.ts` (new) — one fake item per R4 effect (`skilldir`, `repo` with `venv`, `claude plugin install` and `marketplace add`, `claude mcp add` with `npx` and with `--transport http`, `npm install -g`, `one` on Windows and on Mac, `open`, `info`, an unknown `shell`); `skip` without a version; `disco` and `acesso`; `isomorphic.test.ts` keeps passing (R3 to R7).
- **What it read:** `packages/core/test/guia.test.ts` — null `conteudo` gives `nao-leu` in `instrucoes` and `codigo`, without `security` gives `leu: null`, `pacotes` only with `npx` or `uvx` in the plan, the review wins (R8).
- **Catalog and texts:** `apps/web/test/data.test.ts` — the build refuses `kinds` without `kindInfo` in pt or en (R1). `apps/web/test/texts.test.ts` and `apps/manager/tests/agent/texts.test.ts` — keys in both languages and without "seguro", "safe" or "secure" (R13).
- **Screens:** `apps/web/test/components.test.tsx` — the blocks in the drawer, `os` changing the text, "O que muda" going away with `have`, catalog without `tiposInfo` (R2, R9, R10). `apps/manager/tests/interface/app.test.tsx` — installed item without "O que muda"; no click on the block calls the agent (R11, R12).
- **Profile:** `packages/cli/test/controller.test.ts` — `profile video --explain` in the fake home has the five parts and leaves the home unchanged (`snapshot`); `--restore` together exits with 1; without a catalog, everything "sem análise" (R14 to R17).

## Known failures

- A null `conteudo` shows as "não se aplica", the same as a check that does not apply to the item: the user does not know the code was not read. 82 of the 144 items are like this. `apps/web/src/features/security/security.ts:56`
- `security.files` only comes with a released commit (`operations/catalog-security.md` R20): until the first one, 7 days after the first run that reads the repository again, `files` stays `null`. `scripts/security-rules.mjs:146-150`
- No text explains the types: `kinds` only carries the label. `data/catalog.json:23`
- The plan shows the raw command, without saying what it changes. `apps/manager/src/interface/src/features/plan/PlanModal.tsx:18`
- Connectors run the newest version of the package on every start: `comfyui-mcp`, `playwright-mcp` and `task-master` use `npx ...@latest`. The guide only shows the line. `data/catalog.json:597`, `data/catalog.json:2734`, `data/catalog.json:3080`
- The effective level (the review wins) already exists in five copies, and R8 adds a sixth. `apps/web/src/features/security/security.ts:19`, `packages/core/src/catalog.ts:263`, `packages/core/src/filters.ts:168`, `packages/cli/src/mcp/tools.ts:67`, `scripts/public-catalog.mjs:32`
- `mcpName` returns `null` when the `--` comes before the name and is not exported today. [specialist-context catalog-link.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/catalog-link.ts)
- Outside this spec: system tips (based on `manager/usage.md`; today only the tip about 3 unused items exists, `manager/installed-screen.md` R18) and "two items that do the same thing" (an `equivale` field curated and validated in the build, plus the exact duplicate of `manager/installed-screen.md` R17). Owner spec: `system-tips`.
- Outside this spec: reference setups ("how so-and-so sets up the AI for web"): a pack with a `source` field (author, URL, check date) and a summary written by curation, only from public sources, without copying text or files. Built in `core/reference-setups.md`.
- Outside this spec: moderated community tips: an issue with the labels `dica` and `approved`, read by the Action like the showcase (`operations/community-showcase.md`), with no server and no collection. Owner spec: `community-tips`.
- Outside this spec: the AI explaining the item in the conversation (`get_item` and `install_plan` of the connector with `guia`, parts of R3 to R8), after the `recomendar` of `planned/advisor.md` R4. Owner spec: `ai-explains-item`.
- Outside this spec: the profile outside the terminal (a profiles screen in the manager with the same text as R15). Owner spec: `profiles-screen`.
- suspected: the catalog does not record whether the package registry answered (`SA_NO_NET=1` or 15 s without an answer, `operations/catalog-security.md` R12), so `pacotes` is `leu` with `security` present even in a run that skipped the packages. `scripts/security-rules.mjs:128`
