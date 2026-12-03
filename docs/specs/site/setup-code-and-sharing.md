# Setup code and sharing

> Status: ready · Area: site

## What it does

Turns the user's setup into a short code (`SA-...`) and a link to send to someone else.
The code comes in by link (`?setup=`) or pasted on the packs page.
The code format and reading belong to the core package: see `docs/specs/core/setup-codes.md`. This spec only covers the use on the site.
See also: sending a pack to the community (`site/community.md` R10) and the manager card's `?codigo=` above 30 ids (`site/one-click.md` R9 and R19) use the same code.

## Rules

R1. The site generates the code with the core `SA-` prefix plus the base64url of the comma-separated ids. The config has no prefix setting: every reader (site, manager, terminal, links) only knows the core prefixes.
R2. Reading accepts the prefixes `SA-`, `PLUG-` and `PAC-`, fixed in the core, in any case.
R3. Each id must match `^[a-z0-9][a-z0-9._-]{0,63}$`, after trimming the spaces at the ends. One id outside the format invalidates the whole code.
R4. The site keeps only the ids that exist in the catalog, in order and without repeats.
R5. "Compartilhar" ("Share") opens a box with `<origem>/?setup=<código>` and copies the link the moment the box opens.
R6. The code carries only what the user plugged in, without the resolved dependencies.
R7. `?setup=<código>` only works on the pages of the `(site)` group. The legal pages (`(legal-pt)` and `(legal-en)`) ignore the parameter.
R8. "Recebeu um código?" on the packs page adds the items to the setup. A code with no valid id shows `import.bad`.
R9. Items already in the setup do not repeat. If nothing is new, the toast is `toast.already`.
R10. If the browser does not allow copying, the field is selected for the user to copy by hand.
R11. With the box open, each setup change generates a new link and copies again.
R12. After copying, a toast shows: `copy.ok` when it copied, `copy.sel` when it only selected the field, `copy.fail` when it failed.
R13. "Limpar" ("Clear") closes the share box.
R14. `?setup=` is read once per page load, after the language is ready.
R15. With at least one valid id, the items go into the setup with the `toast.setupLink` label. With no valid id, nothing goes in and there is no toast.
R16. Valid or not, the `setup` parameter leaves the URL with `history.replaceState`.
R17. Pasting a valid code clears the field. An invalid code stays in the field.

## Files

- `apps/web/src/lib/codes.ts:6-9` — `setupCode` (core `SA-` prefix) and `codeIds` (filter by catalog)
- `packages/core/src/codes.ts:6` — prefixes accepted on read and `decodeCode`
- `apps/web/src/features/setup/MySetup.tsx:88` — share box and "Limpar"
- `apps/web/src/features/setup/Share.tsx:10` — link and copy
- `apps/web/src/lib/external-scripts.ts:70` — `copy`
- `apps/web/src/features/layout/UrlEffects.tsx:41` — `?setup=`
- `apps/web/src/features/layout/Frame.tsx:37` — where `UrlEffects` is mounted
- `apps/web/src/features/packs/ImportCode.tsx:16` — paste the code
- `apps/web/src/features/setup/useSetup.ts:26` — `adicionar` and the toasts

## Tests

- `apps/web/test/logic.test.ts` — round trip with the core `SA-` prefix, old `PLUG-` prefix, an id outside the catalog, the card's `?codigo=` decoded by the core, and a `marca.prefixoCodigo` in the config that is ignored (R1)
- `apps/web/test/data.test.ts` — a catalog id cannot start like a code
- No test of the share box, of `?setup=` or of the paste field.

## Known failures

None.
