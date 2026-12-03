# Browser local state

> Status: ready · Area: site

## What it does
Keeps in the browser what the user chose: setup, items they already have, PC, language, filter and preferences.
There is no server. Without `localStorage`, the state only lives in the open tab.

## Rules

R1. A single key: `localStorage['specialist-agent-v1']`. Fields: `setup`, `have`, `pc`, `termo`, `notice`, `os`, `f`, `lang`, `tema`, `incl`.
R2. On read, each field is checked. What does not fit goes back to the default: empty list, `''`, `false` or `null` (`f`).
R3. On read, `setup` and `have` keep only ids that exist in the catalog, without repeats. On write there is no filter: `alternar` and `adicionar` only accept catalog ids, but `trocarTudo` writes the list as it comes (`useSetup.ts:33`).
R4. `os` accepts `win` or `mac`. `pc.os` accepts `win`, `mac`, `linux` or `mobile`.
R5. On read, `pc.disco` only goes in with 1 to 5 digits; otherwise the field leaves `pc`. On write, `changeField` writes the chosen value without checking (`PCDialog.tsx:22`).
R6. Unknown fields (from old versions) are kept on write. They are read once, on the first read of the tab.
R7. Every change goes through `changeState`: it writes the whole JSON (unknown fields and current state) and notifies the screens. If the function returns the same object, nothing is written or notified.
R8. During build and hydration the empty initial state applies. The saved one comes in afterwards.
R9. Read or write errors are swallowed: nothing breaks in a private tab. Invalid JSON is read as `null`.
R10. The Google account uses two other keys: `sa-conta` and `sa-perfil` (see [site-google-account.md](site-google-account.md)).
R11. `pc.brand` accepts `nvidia`, `amd`, `intel`, `apple` or `none`. `pc.src` accepts `auto`, `manual` or `ia`. `pc.note` only goes in if it is an object with `k` as text. `pc.lap` becomes 0 or 1. `pc.vram`, `pc.ram` and `pc.gpu` accept any text.
R12. GPU names from old versions: `Chip Apple`, `Intel integrada` and `Radeon integrada` become `''`. The `(notebook)` suffix leaves the name and `pc.lap` becomes 1.
R13. `lang` goes through `normLang`: only the first 2 characters, trimmed and in lowercase; valid values are `pt` or `en`. `tema` accepts any text. `termo`, `notice` and `incl` become booleans. `f` only goes in if it is an object.
R14. `savePC` writes `pc` and changes `os` when `pc.os` is `win` or `mac`.
R15. On the first visit (`pc.src` empty), `detectOnFirstVisit` detects the PC and writes `src` `auto` if it found the brand, else `''`. If `os` is empty, it becomes `mac` when `pc.os` is `mac`, stays empty when `pc.os` is `linux` (there is no Linux script: `site/scripts-and-zip.md` R1); else, `win`.
R16. The script before the first paint reads `lang` straight from the same key, outside `estado.ts`, with the same rule as `normLang` (see [language.md](language.md)).

## Files

- `apps/web/src/lib/storage.ts:2` — key and protected read/write
- `apps/web/src/lib/state.ts:89` — `clearState`, the check of each field
- `apps/web/src/lib/state.ts:71` — `clearPC`, PC fields and old GPU names
- `apps/web/src/lib/state.ts:65` — `idList`, filter by catalog ids
- `apps/web/src/lib/state.ts:107-110` — `load` and `extras`, the old fields kept
- `apps/web/src/lib/state.ts:122` — `changeState`
- `apps/web/src/lib/i18n/detect.ts:12` — `normLang`
- `apps/web/src/features/my-pc/usePC.ts:18-26` — `savePC` and `detectOnFirstVisit`
- `apps/web/src/lib/i18n/language-script.ts:7` — reading `lang` before paint
- `packages/sync/src/web.ts:64` — `sa-conta` key

## Tests

- `apps/web/test/explore.test.tsx:49` — a filter written by `changeState` comes back when Explore opens (in memory, without rereading `localStorage`)
- `apps/web/test/setup.ts` — clears `localStorage` and the in-memory state before each file
- `apps/web/test/components.test.tsx` — `detectOnFirstVisit` on Linux leaves `os` empty and on Windows sets `win` (R15)
- `apps/web/test/logic.test.ts:115` tests `fromSaved` and `toSave`, the Explore filter format, not the saved state.
- No test of `clearState`, `clearPC`, `extras`, the key, or the protected read and write.

## Known failures

- No sync between tabs: there is no `storage` listener in `apps/web/src`. The state is read once per tab (`apps/web/src/lib/state.ts:110-116`) and the last tab that writes erases the other's change (`apps/web/src/lib/state.ts:127`).
- `extras` is stuck to the first read: a new field written by another tab after that is lost on the next write. `apps/web/src/lib/state.ts:113`
- `setup` and `pc.disco` are not checked on write; a value outside the rule stays saved until the next read drops it. `apps/web/src/features/setup/useSetup.ts:33`, `apps/web/src/features/my-pc/PCDialog.tsx:22`
