# The AI explains the item in the conversation

> Status: planned · Area: core

## What it does

The MCP connector returns, in `get_item` and `install_plan`, the item's guide: how it works, what changes on the computer and what the check read and did not read. The AI explains this in plain words before asking to install. It is the same guide as the drawer's (`planned/guides-and-tips.md` R3 to R8); here it only reaches the conversation. The connector still does not install or change anything: installing follows `open_in_app` and the confirmation in the window.

## Rules

**`get_item`**
R1. `get_item` gains `guia`: `{ comoFunciona, vemJunto, status, efeitos, disco, acesso, leu }`. `status`, `efeitos`, `disco` and `acesso` come from `guiaDoItem(m, { os, base, home })`, with the connector's `os`, `base` from `defaultBase()` and `home` from `homedir()`. `vemJunto` are the ids that `resolveDeps` (`packages/core/src/resolve.ts:59`) adds to the item, without the item itself. `comoFunciona` is `textoDoTipo(catalogo, kind, lang)`: `tiposInfo[kind]` in the connector's language (`core/mcp-connector.md` R11), with `en.tiposInfo[kind]` in English and the Portuguese text when the English one is missing; with no text, `null`.
R2. A catalog without `tiposInfo` (stored or downloaded before `planned/guides-and-tips.md` R1) leaves `comoFunciona` `null`, with no error; the rest of the guide stands.
R3. `guia.leu` is never `null`. Without `seg`, it is `{ analisado: false }`. With `seg`, it is the `leu` of guides-and-tips R8 plus `analisado: true`. Compact mode deletes null fields (`podar`, `packages/cli/src/mcp/tools.ts:125`): that is why the lack of analysis is an object, not `null`.
R4. With `analisado: true`, `guia.naoConfere` carries the fixed list of guides-and-tips R9 (natural-language injection, what a hook's script does beyond the patterns, secrets and binary content), in short sentences in English, always in English like `tip` (`core/mcp-connector.md` R11).

**`install_plan`**
R5. Each item of `items[]` gains `guia: { efeitos, disco, acesso, leu }`, computed with `guiaDoItem(m, { os, base, home, plano: it })`, where `it` is the plan item already built. `efeitos` describes the same `steps` of the item, never another computation. A `skip` item has empty `efeitos`. `leu` follows R3.
R6. The top of `install_plan` gains `comoFunciona`, an object from `kind` to text, only with the types of the items that are not `skip` and only those that have text, and `naoConfere` (R4) a single time, when some item has `leu.analisado` true. Both go away when empty.
R7. `guiaDoItem` accepts `plano` (an `ItemPlan`, `packages/core/src/plan.ts:62`) in `opcoes`: with it, it uses its `status` and `steps` and does not call `itemSteps`; without it, it calls as today. Without `os`, `guia.ts` does not build `status` or `efeitos`; `disco`, `acesso` and `leu` come from the pure functions `discoDe`, `acessoDe` and `leuDe`, which `guiaDoItem` already uses and `guia.ts` starts to export. Changes `planned/guides-and-tips.md` R3.

**Compact mode and network**
R8. `--compacto` keeps `guia` whole: `podar` only removes empty fields, `tip`, `dica` and `securityCheck`. `securityCheck` stays cut; `guia.leu` is its short form.
R9. `get_item` and `install_plan` still make no network request, do not write to disk and do not run anything (`core/mcp-connector.md` R7). The guide uses only the loaded catalog.

**What the AI is told to do**
R10. The description and the `curta` of `get_item` and of `install_plan` tell the AI, before asking to install, to explain with `guia`: what the item is and how it works; what changes on the computer, one effect at a time (folder, connector, program, installer that downloads and runs a script, command); what the check read and did not read, saying the sentence "the code was not read" when `leu.codigo` is `nao-leu`. The one for `open_in_app` starts to say "only after explaining the item and the user agreed". The texts are fixed and in English, and never contain "safe", "secure" or "seguro"; the seal is called "analisado" ("analyzed") (`AGENTS.md`).
R11. The explanation does not replace the advanced-use warning: `advancedUse` still asks for an explicit yes (`core/mcp-connector.md` R17). The guide does not change `advancedUse`, `security` or `level`.

**Changes in other specs**
`core/mcp-connector.md`: the `get_item` and `install_plan` rows of the table, R10 (compact), R11 (language of `comoFunciona` and `naoConfere`). `planned/guides-and-tips.md` R3 (R7 here), and the "Outside this spec" line about the AI explaining goes away. `planned/hosted-connector.md` R1: the hosted `get_item` carries `guia` without `status` and `efeitos` (they depend on the user's system), next to `runsOnThisPC` and `tip` in the list of what differs.

## Files

- `packages/core/src/guia.ts` (new, from guides-and-tips) — optional `plano`, `discoDe`, `acessoDe`, `leuDe` exported and `textoDoTipo(catalogo, kind, lang)` (R1, R2, R7)
- `packages/core/src/types.ts:111` — `Catalog` gains `tiposInfo?` and `en?`, today read by cast (`packages/core/src/filtros.ts:342`)
- `packages/cli/src/mcp/tools.ts:188` — `get_item` with `guia` (R1 to R4); `:219` — `install_plan` with `guia`, `comoFunciona` and `naoConfere` (R5, R6)
- `packages/cli/src/mcp/tools.ts:80`, `:98`, `:104` — descriptions and `curta` (R10); `:125` — `podar` (R3, R8)
- `docs/specs/core/mcp-connector.md`, `docs/specs/planned/guides-and-tips.md`, `docs/specs/planned/hosted-connector.md` — change together

## Tests

- **Guide in `get_item`:** `packages/cli/test/cli.test.ts` ("conector MCP") — item with `skilldir` and item with `claude mcp add`: `guia.efeitos`, `vemJunto` of an item with `deps`, `comoFunciona` in `en` and in `pt`, item without `seg` with `leu: { analisado: false }`, item with `seg` and null `conteudo` with `leu.codigo` `nao-leu` and `naoConfere` (R1 to R4).
- **Guide in `install_plan`:** `packages/cli/test/cli.test.ts` — `pack:jogos-roblox`: each item's `guia.efeitos` matches `steps` (same count, order and command), `skip` item with empty `efeitos`, `comoFunciona` only with the plan's types, `naoConfere` once (R5, R6).
- **Core:** `packages/core/test/guia.test.ts` — with `plano`, `itemSteps` is not called and the result is equal to the one without `plano`; without `os`, no `status` and `efeitos`; `textoDoTipo` with and without `tiposInfo` and without the English (R2, R7).
- **Compact and network:** `packages/cli/test/controlador.test.ts` — with `compacto: true`, `guia.efeitos`, `guia.leu` (also `{ analisado: false }`) and `comoFunciona` stay and `securityCheck` does not; every catalog item goes through `get_item` with `fetch` swapped for one that throws, with no error and the fake home unchanged (R3, R8, R9).
- **Texts:** `packages/cli/test/controlador.test.ts` — the descriptions of `get_item`, `install_plan` and `open_in_app` cite `guia` or "explaining"; neither they nor `naoConfere` contain "safe", "secure" or "seguro"; `advancedUse` equal to before (R10, R11).

## Known failures

- `get_item` returns raw `securityCheck`, and a null `conteudo` check looks like "does not apply": the AI does not know the code was not read. In compact mode the field is cut and the AI is left with nothing about security. `packages/cli/src/mcp/tools.ts:204`, `packages/cli/src/mcp/tools.ts:130`
- No description tells the AI to explain the item: `install_plan` only asks for the advanced-use warnings and `open_in_app`, the user's yes. `packages/cli/src/mcp/tools.ts:100`, `:106`
- `install_plan` does not pass `has` or `hasPrereq`: on Linux the guide of an item with `brew` comes out `manual`, and the prerequisites, `found: null`. `packages/cli/src/mcp/tools.ts:222`
- The `install_plan` `steps` come out in Portuguese ("cria a pasta", "página para baixar") inside an answer in English. `packages/cli/src/install/print.ts:11-12`
- `Catalog` has no `tiposInfo` or `en`, and `guia.ts` does not exist. This spec comes after `planned/guides-and-tips.md` R1 to R8 and the `recomendar` of `planned/advisor.md` R4. `packages/core/src/types.ts:111`
- The effective level (the review wins) is already in `packages/cli/src/mcp/tools.ts:62`; `leuDe` does not create another copy, it uses the core one that guides-and-tips consolidates.
- Outside this spec: guide for the `instalar` items of `recomendar` (the AI calls `get_item` with the id), guide for `list_packs` and for `achar_skills` (item already stashed, no install) and the profile explanation (`planned/guides-and-tips.md` R14 to R17).
- Outside this spec: the AI saying "two items do the same thing" and tips per task. Owners: `system-tips` and `community-tips`.
