# Setup codes

> Status: ready · Area: core

## What it does

Turns a list of ids into a short code to share (`SA-...`) and reads the code back. The site, the manager, the terminal and the community showcase use `encodeSetup` and `decodeCode`. The `specialist-agent://` links accept only part of the format: `SA-` in uppercase, base64url and from 2 to 1800 characters (see `specialist-agent-links.md`).

## Rules

R1. `encodeSetup(ids)` generates `SA-` plus the base64url (without `=`) of the ids joined by commas. The second argument replaces the prefix with any text. It does not validate the ids or remove repeated ones.
R2. Reading also accepts the old prefixes `PLUG-` and `PAC-`. The three prefixes are valid in any case (`sa-`, `Plug-`).
R3. `isSetupCode` trims the spaces at the ends and matches `/^(SA|PLUG|PAC)-[A-Za-z0-9_+/-]+={0,2}$/i`. It only checks the shape: `SA-A` is a code for it, but `decodeCode('SA-A')` returns `[]`.
R4. `decodeCode` returns the ids in order, without repeats.
R5. `decodeCode` returns `[]` when the text does not match the shape of R3, the base64 does not decode, the list ends up empty or some id falls outside `^[a-z0-9][a-z0-9._-]{0,63}$`: one bad id invalidates the whole code. It accepts base64url and standard base64 (`+`, `/`, `=`).
R6. The code does not check whether the ids exist in the catalog. The caller decides (see `targets-and-dependencies.md` and `specialist-agent-links.md`).
R7. The build rejects an item or pack id that starts with `sa-`, `sap-`, `pac-` or `plug-`, in any case, so that an id is never read as a code (`sap-` is the shared profile code, `core/shared-profiles.md` R6).
R8. Before checking the ids, `decodeCode` splits by comma, trims the spaces at the ends of each id and drops empty pieces: `a,,b` becomes `['a','b']` and `a,` becomes `['a']`.
R9. `decodeCode` does not limit the code length or the number of ids.
R10. The community showcase takes the first code out of the issue text with the shape of R3 (`issueCode`), so a code in standard base64 comes out whole. The prefix must not be glued to a letter, digit, `_` or `-` before it: `SAP-abc-SA-defg` gives no code.

## Files

- `packages/core/src/codes.ts:6` — code shape (`CODE_RE`) and id format (`ITEM_RE`, :7)
- `packages/core/src/codes.ts:22` — `encodeSetup`
- `packages/core/src/codes.ts:26` — `isSetupCode`
- `packages/core/src/codes.ts:31` — `decodeCode`; uses only `btoa`, `atob` and `TextEncoder` (:9-19), without `Buffer`
- `scripts/validate.mjs:57` — `validateId`, which rejects an id with a code prefix (:40); called for items at :221 and for packs at :249
- `apps/web/src/lib/codes.ts:6` — the site generates the code with the core `SA-` prefix (no prefix setting in the config)
- `scripts/community.mjs:32` — `issueCode` takes the code out of the issue text

## Tests

- `packages/core/test/core.test.ts:88` — round trip, `PLUG-`, `PAC-`, `sa-`, code from the old site, invalid shape (`SA-%%%`), odd id, `isSetupCode`
- `packages/core/test/isomorphic.test.ts` — the code equals the base64url of Node's `Buffer`, another prefix, invalid shape (`SA-***`)
- `apps/web/test/data.test.ts:191-208` — R7, and `isSetupCode('sa-tools')` true
- `packages/core/test/link.test.ts` — `SA-` code in the links; `PLUG-` rejected in the link
- `apps/manager/tests/agent/versions.test.ts:52` — the code of the previous versions goes back to the ids
- `apps/web/test/community.test.ts` — `issueCode` with standard base64 and with a prefix glued to another word (R10)
- No test: base64 that does not decode (`SA-A`) and empty list (R5), empty piece and spaces around the id (R8), and R9.

## Known failures

None.
