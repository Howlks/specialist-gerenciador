# Browser local state

> Status: ready · Area: site

## What it does
Keeps in the browser what the user chose: setup, items they already have, PC, language, filter and preferences.
There is no server. Without `localStorage`, the state only lives in the open tab.

## Rules

R1. A single key: `localStorage['specialist-agent-v1']`. Fields: `setup`, `have`, `pc`, `disclaimerAccepted`, `notice`, `os`, `f`, `lang`, `theme`, `incl`, `compare`, `ia`.
R2. On read, each field is checked. What does not fit goes back to the default: empty list, `''`, `false` or `null` (`f`).
R3. On read, `setup`, `have` and `compare` keep only ids that exist in the catalog, without repeats; `compare` keeps at most the first 3 ([compare-items.md](compare-items.md) R2). On write there is no filter: `toggle` and `add` only accept catalog ids, but `replaceAll` writes the list as it comes (`useSetup.ts:33`). Every caller passes values that already pass the read check: "Desfazer" restores the setup just read, "Limpar" writes `[]` and the account writes the profile list filtered by the catalog.
R4. `os` accepts `win` or `mac`. `pc.os` accepts `win`, `mac`, `linux` or `mobile`.
R5. On read, `pc.disco` only goes in with 1 to 5 digits; otherwise the field leaves `pc`. On write, `changeField` writes the chosen value without checking (`PCDialog.tsx:22`); the window only offers the fixed sizes or `''`, which the read drops as unknown.
R6. Unknown fields (from old versions) are kept on write. They are read again whenever another tab writes the key.
R7. Every change goes through `changeState`: it writes the whole JSON (unknown fields and current state) and notifies the screens. If the function returns the same object, nothing is written or notified.
R8. During build and hydration the empty initial state applies. The saved one comes in afterwards.
R9. Read or write errors are swallowed: nothing breaks in a private tab. Invalid JSON is read as `null`.
R10. The Google account uses two other keys: `sa-account` and `sa-profile` (`sa-conta` and `sa-perfil` before `planned/english-names.md` P3, which move on the first read) (see [site-google-account.md](site-google-account.md)).
R11. `pc.brand` accepts `nvidia`, `amd`, `intel`, `apple` or `none`. `pc.src` accepts `auto`, `manual` or `ia`. `pc.note` only goes in if it is an object with `k` as text. `pc.lap` becomes 0 or 1. `pc.vram`, `pc.ram` and `pc.gpu` accept any text.
R12. GPU names from old versions: `Chip Apple`, `Intel integrada` and `Radeon integrada` become `''`. The `(notebook)` suffix leaves the name and `pc.lap` becomes 1.
R13. `lang` goes through `normLang`: only the first 2 characters, trimmed and in lowercase; valid values are `pt` or `en`. `theme` accepts any text. `disclaimerAccepted`, `notice` and `incl` become booleans. `f` only goes in if it is an object.
R14. `savePC` writes `pc` and changes `os` when `pc.os` is `win` or `mac`.
R15. On the first visit (`pc.src` empty), `detectOnFirstVisit` detects the PC and writes `src` `auto` if it found the brand, else `''`. If `os` is empty, it becomes `mac` when `pc.os` is `mac`, stays empty when `pc.os` is `linux` (there is no Linux script: `site/scripts-and-zip.md` R1); else, `win`.
R16. The script before the first paint reads `lang` straight from the same key, outside `state.ts`, with the same rule as `normLang` (see [language.md](language.md)). The filter script before the first paint reads `f` and `theme` from it the same way, only to know whether a filter will apply (see [explore-and-filters.md](explore-and-filters.md) R32). The notice script before the first paint reads `notice` from it the same way: when it is true it marks `html.notice-ok`, so the top notice, which is in the generated HTML, is hidden from the first frame (see [legal-pages.md](legal-pages.md)). The values these scripts carry (the key, the Brazilian time zones) go in as JSON with `<`, `>`, U+2028 and U+2029 written as `\u` escapes, so no value can close the script tag or end a line.
R17. A write from another tab (a `storage` event on the key, or the storage cleared) is read again and shown; the next write starts from it, unknown fields included. The listener is on while some screen reads the state.
R18. One key lives in `sessionStorage`, not in the state: `specialist-agent-github`, `{ stars, forks, at }`: the last good stars and forks the GitHub API gave in this browser tab and when, plus `waitUntil` after a rate limit and `triedAt` after a failed request ([../core/github-counts.md](../core/github-counts.md) R3 to R5). It shows at once on the next page of the tab and is used again without a request for at most a minute ([github-stars.md](github-stars.md) R3). A failure is never stored as counts. It holds only the two public numbers and these times, and goes away when the tab is closed.
R19. `localStorage['sa-github-login']` (`STORAGE_KEYS.githubLogin` in `packages/core/src/storage-keys.ts`) keeps the GitHub username typed on the account page ([account-page.md](account-page.md) R15), as a JSON string. It is written only when it passes `GITHUB_LOGIN`, and on read anything else is ignored as no username. "Esquecer" removes the key. It is not part of `specialist-agent-v1` and never goes into the Drive file; it has no older name to move.
R20. `ia` is the AI of "Instalar na sua IA" ([install-with-ai.md](install-with-ai.md) R1): `gerenciador`, `claude`, `claude-web`, `cursor` or `vscode`. On read, any other value becomes `''`.

## Files

- `apps/web/src/lib/storage.ts:4` — key and protected read/write
- `apps/web/src/lib/state.ts:99` — `clearState`, the check of each field
- `apps/web/src/lib/state.ts:81` — `clearPC`, PC fields and old GPU names
- `apps/web/src/lib/state.ts:72` — `idList`, filter by catalog ids
- `apps/web/src/lib/state.ts:119-122` — `load` and `extras`, the old fields kept
- `apps/web/src/lib/state.ts:134` — `changeState`
- `apps/web/src/lib/state.ts:144-157` — `onStorage` and `listen`, the read again after another tab writes
- `apps/web/src/lib/i18n/detect.ts:12` — `normLang`
- `apps/web/src/features/my-pc/usePC.ts:18-26` — `savePC` and `detectOnFirstVisit`
- `apps/web/src/lib/i18n/language-script.ts:8` — reading `lang` before paint
- `apps/web/src/features/explore/filter-script.ts:8` — reading `f` and `theme` before paint
- `apps/web/src/features/layout/notice-script.ts:7` — reading `notice` before paint (R16)
- `apps/web/src/lib/inline-script.ts:10` — `scriptValue`, the values written into those scripts (R16)
- `apps/web/src/features/layout/GitHubStars.tsx:16` — `GITHUB_SESSION_KEY`, the session key (R18)
- `packages/sync/src/web.ts:73` — `sa-account` key
- `packages/core/src/storage-keys.ts:15` — `STORAGE_KEYS`, with `githubLogin` (R19)
- `apps/web/src/features/account/github-login.ts:8` — `loadGitHubLogin`; `:11` — `saveGitHubLogin`; `:18` — `forgetGitHubLogin` (R19)

## Tests

- `apps/web/test/explore.test.tsx:52` — a filter written by `changeState` comes back when Explore opens (in memory, without rereading `localStorage`)
- `apps/web/test/state.test.ts:11` — a setup and a new field written by another tab are read again, shown, and kept on the next write; a write to another key is ignored
- `apps/web/test/setup.ts` — clears `localStorage` and the in-memory state before each file; each test starts with a fresh stored GitHub answer and a `fetch` that refuses, so no test reaches the network
- `apps/web/test/site-header.test.tsx` — the notice script marks the page only when `notice` is true and survives a broken value; `scriptValue` leaves no `<`, `>`, U+2028 or U+2029 and reads back the same value (R16)
- `apps/web/test/github-stars.test.tsx` — the session key: the answer kept with its time, shown at once on the next page, reused within the minute, and a 403 stores no failure (R18)
- `apps/web/test/components.test.tsx` — `detectOnFirstVisit` on Linux leaves `os` empty and on Windows sets `win` (R15)
- `apps/web/test/account-projects.test.tsx:51` — the GitHub username stored as JSON only under its key, an invalid one not stored, a stored value that is not a login ignored, "Esquecer" removes the key (R19)
- `apps/web/test/install-with-ai.test.tsx` — an `ia` outside the five values, or not text, reads as `''`; each of the five reads back (R20)
- `apps/web/test/logic.test.ts:168` tests `fromSaved` and `toSave`, the Explore filter format, not the saved state.
- No test of `clearState`, `clearPC`, `extras`, the key, or the protected read and write.

## Known failures

None.
