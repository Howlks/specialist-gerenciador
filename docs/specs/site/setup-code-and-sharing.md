# Setup code and sharing

> Status: ready · Area: site

## What it does

Turns the user's setup into a short code (`SA-...`) and a link to send to someone else.
The code comes in by link (`/pack?c=` or the older `?setup=`) or pasted on the packs page.
The code format and reading belong to the core package: see `docs/specs/core/setup-codes.md`. This spec only covers the use on the site. The page that opens a received code is [shared-pack.md](shared-pack.md).
See also: sending a pack to the community (`site/community.md` R10) and the manager card's `?code=` above 30 ids (`site/one-click.md` R9 and R19) use the same code.

## Rules

R1. The site generates the code with the core `SA-` prefix plus the base64url of the comma-separated ids. The config has no prefix setting: every reader (site, manager, terminal, links) only knows the core prefixes.
R2. Reading accepts the prefixes `SA-`, `PLUG-` and `PAC-`, fixed in the core, in any case.
R3. Each id must match `^[a-z0-9][a-z0-9._-]{0,63}$`, after trimming the spaces at the ends. One id outside the format invalidates the whole code.
R4. The site keeps only the ids that exist in the catalog, in order and without repeats.
R5. "Compartilhar" ("Share") opens a box with `<origem>/pack?c=<código>` and copies the link the moment the box opens. Whoever opens it sees the pack before anything goes into their setup ([shared-pack.md](shared-pack.md) R7).
R6. The code carries only what the user plugged in, without the resolved dependencies.
R7. `?setup=<código>` only works on the pages of the `(site)` group. The legal pages (`(legal-pt)` and `(legal-en)`) ignore the parameter.
R8. "Recebeu um código?" on the packs page opens the code on the shared pack page, `/pack?c=<code>`, with its preview and the `risk` filter; nothing goes into the setup from the field. A setup code, a profile code (`SAP-`, [profile-showcase.md](profile-showcase.md) R17) and a whole `/pack?c=` link work. A code with no valid id shows `import.bad`.
R9. On that page, items already in the setup do not repeat. If nothing is new, the toast is `toast.already`.
R10. If the browser does not allow copying, the field is selected for the user to copy by hand.
R11. With the box open, each setup change generates a new link and copies again. Typing the name (R18) changes the link without copying.
R12. After copying, a toast shows: `copy.ok` when it copied, `copy.sel` when it only selected the field, `copy.fail` when it failed.
R13. "Limpar" ("Clear") closes the share box.
R14. `?setup=` is read once per page load, after the language is ready.
R15. `?setup=` adds nothing by itself: valid or not, it leads to `/pack?c=<código>`, where the user sees the pack and chooses ([shared-pack.md](shared-pack.md) R6). There is no toast.
R16. The `setup` parameter leaves the URL; the other parameters go along to `/pack`. On `/pack` itself the URL is rewritten with `history.replaceState`.
R17. Pasting a valid code clears the field. An invalid code stays in the field.
R18. The box has an optional name for the setup. It goes in the link as `n=<name>` ([shared-pack.md](shared-pack.md) R12) and in the text for the networks; it is not stored. Under the link, the visible links of the networks (`ShareRow`, [share.md](share.md) R9).
R19. The box also has "Enviar meu pack" ([community.md](community.md) R10), so the showcase is reached from the setup itself.

## Files

- `apps/web/src/lib/codes.ts:6` — `setupCode` (core `SA-` prefix)
- `apps/web/src/lib/codes.ts:15` — `readCode`, the ids in the catalog and the ones that no longer exist
- `apps/web/src/lib/codes.ts:38` — `codeIds` (filter by catalog)
- `packages/core/src/codes.ts:6` — prefixes accepted on read and `decodeCode`
- `apps/web/src/features/setup/MySetup.tsx:86` — share box and "Limpar"
- `apps/web/src/features/setup/Share.tsx:16` — `packLinkOf`, link and copy
- `apps/web/src/lib/external-scripts.ts:70` — `copy`
- `apps/web/src/features/layout/UrlEffects.tsx:48` — `?setup=`
- `apps/web/src/features/layout/Frame.tsx:38` — where `UrlEffects` is mounted
- `apps/web/src/features/packs/ImportCode.tsx:19` — paste the code
- `apps/web/src/features/setup/useSetup.ts:29` — `add` and the toasts

## Tests

- `apps/web/test/logic.test.ts` — round trip with the core `SA-` prefix, old `PLUG-` prefix, an id outside the catalog, the card's `?code=` decoded by the core, and a `brand.prefixoCodigo` in the config that is ignored (R1)
- `apps/web/test/data.test.ts` — a catalog id cannot start like a code
- `apps/web/test/setup-code.test.tsx` — the share box: the `/pack?c=` link, copied on open, a new link on each change, the copy toasts and "Limpar" (R5, R10 to R13); `?setup=` leads to `/pack?c=` once, without adding and without a toast, keeping the other parameters (R14 to R16); the name in the link and the button to the showcase (R18, R19); the paste field: a valid code goes to `/pack?c=` and clears the field, an invalid code shows `import.bad` and stays (R8, R17)

## Known failures

None.
