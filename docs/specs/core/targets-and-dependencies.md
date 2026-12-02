# Targets and dependencies

> Status: ready · Area: core

## What it does

Turns what the user typed (ids, packs, codes) into the final list of items, with the dependencies in the right order. It also suggests similar ids when the target does not exist.

## Rules

R1. Accepted targets: item id, `combo:<id>`, `pacote:<id>`, `pack:<id>`, a bare pack id and an `SA-`, `PLUG-` or `PAC-` code.
R2. Reading trims the ends and skips an empty or null target. Item id, pack id and the `combo:`/`pacote:`/`pack:` prefix are case-insensitive. In the code, only the `SA-`/`PLUG-`/`PAC-` prefix is case-insensitive; the rest keeps its case. The space after `combo:` is not trimmed: `combo: metodo` becomes `unknown`.
R3. When an id is both an item and a pack, the item wins.
R4. A pack becomes the items of `mods`, in the pack's order. The final list does not repeat an id.
R5. A code that does not decode becomes an `unknown` of type `code`.
R6. A code with an id outside the catalog: the known ids go in and each unknown id becomes an `unknown` of type `item`, with `fromCode`.
R7. `resolveTargets` returns `ids`, `unknown` and `used` (packs and codes used).
R8. `resolveDeps` puts each dependency before whoever needs it.
R9. `why[dep]` says who pulled in a dependency that the user did not choose.
R10. A dependency cycle does not hang: an item being visited is not visited again.
R11. `suggest` scores the normalized text (R18): 3 when the id contains the text or the text contains the id; 2 when the normalized name contains the text; 1 when the edit distance between text and id is at most `max(1, floor(tamanho do id / 4))`. It sorts by points and, on a tie, by stars (a pack has 0 stars). It returns up to `limit` suggestions, 3 by default.
R12. A pack suggestion comes out as `combo:<id>`.

**Reading details**

R13. The reading order is: `combo:`/`pacote:`/`pack:` prefix, code, item id, pack id. Text shaped like a code (`sa-…`, `plug-…`, `pac-…`) is never read as an item or a pack.
R14. A prefix with a pack that does not exist becomes an `unknown` of type `combo`. Text that is neither an item nor a pack becomes an `unknown` of type `item`.
R15. `unknown.target` keeps the trimmed target, with its original case. In an `unknown` that came from a code, `target` is the decoded id and `fromCode` is the code.
R16. `used` of type `code` carries every decoded id, including the ones that went to `unknown`.
R17. A requested id or a dependency outside `byId` is dropped without a warning. `why` can still point to that dependency.
R18. In `suggest`, the text loses the `combo:`/`pacote:`/`pack:` prefix and is normalized: without accents, in lowercase, with spaces collapsed. An empty text after that returns `[]`. The catalog id is not normalized.
R19. The MCP connector (`expandIds`) uses `resolveTargets`: it accepts the same targets, skips empty and null, and returns `ids`, `unknown` (with `kind` and `fromCode`) and `used`.

## Files

- `packages/core/src/resolve.ts:14` — `resolveTargets`
- `packages/core/src/resolve.ts:59` — `resolveDeps`
- `packages/core/src/resolve.ts:94` — `suggest`
- `packages/core/src/codes.ts:6` — code format and prefix case
- `packages/core/src/text.ts:5` — `norm`, used in the suggestions
- `packages/cli/src/mcp/tools.ts:148` — `expandIds`, the MCP connector's reading with `resolveTargets`

## Tests

- `packages/core/test/core.test.ts:100` — chained and cyclic dependencies, `why`
- `packages/core/test/core.test.ts:113` — targets, combos, prefix case, code, no repeats, suggestion by edit distance
- `packages/cli/test/cli.test.ts:226` — `expandIds` with `combo:`, code and an id as a single text
- `packages/cli/test/flags-and-errors.test.ts` — `expandIds` with `pacote:`, empty and null skipped, `unknown` with `kind` and `fromCode`, `install_plan` with `pacote:`, and the warning of the advanced-use pack requested through `pacote:` with the items also in a regular pack (R19)
- No test: trimming, `used` of a code, points 3 and 2 and the normalization of `suggest`.

## Known failures

- A dependency that is not in the catalog disappears without a warning: the item goes in without it and `why` points to an id that is not in `ids` (`packages/core/src/resolve.ts:66`, `:69`).
