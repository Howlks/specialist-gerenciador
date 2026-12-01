# System tips

> Status: planned · Area: manager

## What it does

The window looks at what is installed and says, with the reason, where the AI can be made lighter or less confused: an enabled item with no use, two items that do the same thing, a global plugin that only one project uses, a high-cost item and an item that does not run on this PC. Each tip carries an action. An action that changes the computer only runs after confirmation in the window. Today only the tip for 3 or more unused items exists (`manager/installed-screen.md` R18). This spec only applies in the window and only for Claude Code; the terminal and the other AIs are in "Known failures".

## Rules

**Computation**
R1. `calcularDicas(entrada)` (`packages/core/src/dicas.ts`, new, no `node:*`) is a pure function: it does not read the disk and uses no network or clock (the date comes in `entrada.hoje`). It returns the list of `{ id, tipo, chaves, porque, economia, acao }`. `tipo` is `nao-roda`, `duplicado`, `sem-uso`, `pesado` or `escopo`. `id` is `<tipo>:` plus the `chaves` in alphabetical order, separated by `|`.
R2. An item goes into one tip only. The priority is `nao-roda`, `duplicado`, `sem-uso`, `pesado`, `escopo`. An item that already went into a higher-priority tip leaves the others; a `duplicado` pair with one of the two already used does not go in.
R3. The list goes from the highest `economia` (tokens per conversation) to the lowest; on a tie, by the priority of R2 and then by `id`.
R4. `sem-uso`: an enabled entry that `idleEligible` accepts (`apps/gerenciador/src/interface/src/state/derived.ts:85`), with `usageOf` other than `null` and 0 uses in 30 days, `tokens` of 100 or more, history read (`usage[30].files` greater than 0) and no `installedAt` within the last 14 days. `economia` is the `tokens`. The `porque` carries the last use, if any. Action `desligar`.
R5. `pesado`: an enabled entry with `can.toggle`, `tokens` of 1,000 or more, not in `sem-uso`, with no `installedAt` in the last 14 days and with 4 uses or fewer in 30 days (with no history read, only the `tokens` counts). `economia` is the `tokens`. Action `desligar`.
R6. `duplicado`: two enabled entries, each with `can.toggle`, where (a) the catalog item of one lists the other's in `equivale` (R16), or (b) both have the same `itemId` with a different `source` among `plugin`, `skill` and `mcp`. Two plugins of the same item (`installed-screen.md` R17) do not count. The tip proposes disabling the one with fewer uses in 30 days (no data counts as 0); on a tie, the one with more `tokens`; then, the one with the greater `key`. `economia` is the `tokens` of the disabled one. The `porque` names the other one and the reason (`equivale` or `mesmo-item`).
R7. `escopo`: a plugin with `scope` `user`, enabled, with 5 or more uses in 90 days, all in a single `projects` folder, when 3 or more folders had some event in those 90 days. `economia` is the `tokens`. The `porque` carries the folder name. Action `copiar-comando`.
R8. `nao-roda`: an entry with an `itemId` whose PC verdict is `no` (`core/hardware-and-verdict.md` R8, R10 and R13), with the PC read. `none`, `slow` and `addon` produce no tip. The `porque` is the verdict text. Enabled plugin, skill and connector: action `desligar`. A folder or program with `can.remove`: action `remover`. `economia` is the `tokens`, or 0. A disabled entry produces no tip.

**Data**
R9. The agent fills `Entry.tokens` of a Claude Code plugin, loose skill and connector with the `custo` of the item that `criarClaude(...).inventario(lerMedidas(<~/.specialist-agent/mcp-medidas.json>))` returns (`packages/core/src/node/controlador/claude.ts:129`), with no project open, matching by type and name. A connector without a measurement carries `tokensEstimado: true`, and the screen writes `~`. With no matched item, `tokens` stays absent and the entry does not go into R4 or R5. Changes `manager/scan-installed.md` R12.
R10. `UsageTotals` gets `pastas` (how many `projects` folders had an event in the window) and `porPasta` (usage key, then folder, then uses). The folder is the first level under `projects`, as Claude Code writes it. `usageOf` also returns the uses per folder, adding up the entry's keys. Changes `manager/usage.md` R7, R9 and R10.
R11. Each tip uses the usage window of its period: 30 days in R4 and R5, 90 in R7 and in `pastas`.

**Screen and actions**
R12. Installed replaces the tip of R18 with a "Dicas" banner with the first 3 tips not dismissed: the `porque`, the `economia` (`~n tokens`), the action button and "Dispensar" ("Dismiss"), plus "Ver todas (n)". With no tip, the banner does not show. Changes `manager/installed-screen.md` R18 and `manager/usage.md` R16.
R13. The `dicas` screen (new in the menu, with the count) lists all of them in the order of R3, shows the sum of the `economia` values (without counting an item twice) and has "Mostrar dispensadas", which clears `dicasDispensadas`.
R14. `desligar` and `remover` open the confirmation modal with the entries and the `porque`, and show what happens (disable: it can be enabled again in Installed; remove: today's `rm.<source>` text). Only "Confirmar" calls `api.toggle(chave, false)` or `api.remove(chave)`. Cancel, close and Esc do not call the agent. On confirmation, a busy or already-disabled entry is skipped. The agent follows `manager/window-confirmation.md` R1 and R2: without the window key, nothing runs. Outside that, no action changes the computer.
R15. `copiar-comando` copies `claude plugin install <id> --scope project` and shows the copied toast, with no modal, no writing and no running. The `porque` says to run the command inside the project and remove the global plugin afterwards, from the drawer.
R16. `dicasDispensadas` goes into `app-settings.json`: a list of up to 200 strings of up to 200 characters. "Dispensar" appends the `id`; the tip disappears from both screens. A tip with a different set of `chaves` has another `id` and comes back. Changes `manager/settings.md` R1 and R3.
R17. After an action, the next scan (`manager/scan-installed.md` R15) recomputes the tips, and the resolved one disappears.

**Catalog**
R18. The catalog item gets `equivale`, an optional list of ids of other items that do the same thing. The build rejects an empty list, a repeated id, the item's own id and an id outside the catalog. The field passes whole to the public catalog. It starts with no value on every item: with no curated pair, only the `mesmo-item` of R6 applies. Changes `core/catalog-format.md` R4 and `operations/catalog-validation.md` R12.

**Limits**
R19. The computation runs in the window, with no network request and without sending anything: usage stays on the computer (`manager/usage.md`). The texts exist in Portuguese and English, with the same keys.

## Files

- `packages/core/src/dicas.ts` — new: `calcularDicas`, the thresholds (100, 1,000, 4, 14 days, 5 uses, 3 folders) and the priority (R1 to R8)
- `apps/gerenciador/src/agente/usage.ts:164` — `totals` with `pastas` and `porPasta` (R10); `apps/gerenciador/src/shared/types.ts:232` — `UsageTotals`
- `apps/gerenciador/src/agente/scanner.ts:95` — `tokens` and `tokensEstimado` from the core (R9); `apps/gerenciador/src/shared/types.ts:40` — `Entry`
- `apps/gerenciador/src/interface/src/state/derived.ts:55` — `usageOf` with `porPasta` and `useDicas` (R4 to R8, R11); `apps/gerenciador/src/interface/src/lib/verdict.ts:12` — verdict of R8
- `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:124` — banner (R12); `apps/gerenciador/src/interface/src/features/dicas/DicasScreen.tsx` — new (R13); `apps/gerenciador/src/interface/src/features/modals/DicaModal.tsx` — new (R14)
- `apps/gerenciador/src/interface/src/features/shell/views.ts:13` and `apps/gerenciador/src/interface/src/state/store.ts:26` — the `dicas` view
- `apps/gerenciador/src/interface/src/state/actions.ts:173` — actions of R14 to R17; `apps/gerenciador/src/agente/store.ts:10` — `dicasDispensadas` in `AJUSTE_VALIDO`; `apps/gerenciador/src/agente/store.ts:7` — default
- `scripts/validate.mjs` — `equivale` (R18); `apps/gerenciador/src/interface/src/i18n/pt/screens.ts` and `en/screens.ts` — texts

## Tests

- **Computation:** `packages/core/test/dicas.test.ts` (new) — one fake entry per type; thresholds of R4 and R5 (99 and 100 tokens, 13 and 14 days, no history); one item per tip and the priority (R2); the order of R3; the three choices of `duplicado`, and two plugins of the same item left out; `escopo` with 4 and 5 uses, 2 and 3 folders; verdict `no`, `slow` and `none`; `isomorphic.test.ts` keeps passing (R1 to R8).
- **Data:** `apps/gerenciador/tests/agente/core.test.ts` (changes) — `tokens` equal to the core's `custo` for plugin, skill and connector, `~` on a connector without a measurement, an unmatched entry without `tokens`; `porPasta` and `pastas` with two fake projects (R9, R10).
- **Screens and actions:** `apps/gerenciador/tests/interface/dicas.test.tsx` (new) — the banner shows 3 and "Ver todas"; the screen lists all and sums without repeating; disable and remove only call the API after "Confirmar"; a busy entry is skipped; the `copiar-comando` command and no call to the agent; dismiss, come back with another set and "Mostrar dispensadas" (R12 to R17).
- **Confirmation in the agent:** `apps/gerenciador/tests/agente/confirmacao.test.ts` (changes) — `toggle` and `remove` without the key do not run, also when coming from a tip; `settings` accepts a valid `dicasDispensadas` and ignores one with 201 items (R14, R16).
- **Catalog:** `apps/web/test/dados.test.ts` (changes) — `equivale` empty, repeated, with the item's own id and outside the catalog; the valid list reaches the public catalog (R18).
- **Texts:** `apps/gerenciador/tests/agente/textos.test.ts` (changes) — `dica.*` keys in both languages (R19).

## Known failures

- Installed counts unused items without checking whether there is history: with 0 files read, everything becomes "sem uso". The Usage screen checks (`UsageScreen.tsx:63`), Installed does not. `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:95`, `apps/gerenciador/src/interface/src/features/installed/InstalledScreen.tsx:124`
- Plugin tokens only arrive when the drawer or the Usage screen's unused list is opened, and skill tokens are description/4 + 20, a different count from the core's. `apps/gerenciador/src/agente/scanner.ts:95`, `apps/gerenciador/src/interface/src/features/usage/IdleList.tsx:30`, `packages/core/src/controlador/tokens.ts:15`
- Loose skills and connectors have no `installedAt`: R4 and R5 do not protect a freshly installed item of these two types. `apps/gerenciador/src/agente/scanner.ts:82`, `apps/gerenciador/src/agente/scanner.ts:106`
- Usage does not keep the project folder: it comes from the `.jsonl` path, and the name is the encoded form Claude Code writes, without the real path. That is why R15 does not put the folder in the command. `apps/gerenciador/src/agente/usage.ts:128`
- The same `plugin:<id>` key serves two installs of the same plugin in different scopes, and the per-file reading drops the `projectPath`. suspected: R7 and the Installed list mix up the two. `apps/gerenciador/src/agente/scanner.ts:46`, `apps/gerenciador/src/agente/claude.ts:108`
- The manager's verdict is a hand copy and already differs from the core's (no "Depende do", no `none` on Mac). `apps/gerenciador/src/interface/src/lib/verdict.ts:15`, `apps/gerenciador/src/interface/src/lib/verdict.ts:19`
- suspected: `claude plugin install --scope project` is the command of R15; the flag was not checked in this repository's code. `apps/gerenciador/src/agente/catalog.ts:102`
- The `equivale` field starts empty: the curated `duplicado` tip only shows up after curation fills in pairs. `data/catalogo.json`
- Outside this spec: the same tips in the terminal (`specialist-agent contexto`, `core/controller-cost-measurement.md` R16) and in the MCP connector; Cursor, Codex and other AIs (`planned/manager-across-ais.md` R10: no usage for now).
- Outside this spec: scope of a loose skill, a connector and a project item; a project plugin installed in 3 or more projects, which calls for global scope; "Desativar todos" per tip type; community tips (`planned/community-tips.md`).
