# Security seal and README seal

> Status: partial · Area: site

## What it does
Shows the security seal of each item, with the checks and the findings of the daily check.
It also generates the "Instalar com Specialist Agent" ("Install with Specialist Agent") seal for the README of other projects.
The site only shows: the calculation is done by `scripts/seguranca.mjs` (operations spec).

## Rules
### Security seal
R1. Levels: `ok`, `atencao`, `risco`. An item without `seg` shows no seal.
R2. The curation review (`seg.revisado.nivel`) beats the automatic check.
R3. The seal shows on the item card, in the drawer and in the "Ache o seu pack" ("Find your pack") result.
R4. The seal tooltip carries the summary, the check date and whether curation reviewed it.
R5. Drawer section: summary with date and short commit, curation note (`notaEn` in English, when it exists), findings, "bom saber" ("Good to know"), the 8 checks and a link to the security page in the current language. The short commit is the first 7 characters and only shows when the commit has 7 to 40 hex characters.
R6. A finding of level `info` goes in "bom saber" ("Good to know") and does not change the seal.
R7. Check: `ok`, failed or not applicable. "Oficial" ("Official") without a seal counts as not applicable. A check with an id outside the 8 is dropped.
R8. The finding's file shows. Code snippet and line never reach the site.
R9. Item in `risco`: warning on the pack card and in the My setup panel; 5 points less in "Ache o seu pack" ("Find your pack").
R10. The Explore `seg` filter uses the level with the review already applied.
R11. An item in `risco` (with the review) becomes advanced use at build time: it gets `avancado: 1` and the risk text in pt and en, and leaves the regular packs. The site shows the tag and the "Uso avançado" ("Advanced use") warning, but no button is blocked. A review to `ok` undoes this. An item that was already advanced use keeps its own risk text.
R12. The `/seguranca` and `/security` pages explain the 8 checks with the seal texts and the 22 warnings with the general text `seg.f.<id>`.

### README seal (`/selo`)
R13. Two SVG images of our own: `/selo/instalar.svg` and `/selo/install.svg`.
R14. The snippet comes out in Markdown or HTML, for an item or a pack.
R15. The seal goes to `/explorar?item=<id>` or `/packs?pack=<id>`, with `&lang=en` in English. Never to a link that installs.
R16. The seal language follows the page's until the user picks another.

### Security seal texts in the drawer
R17. The finding text first uses the level key (`seg.f.<id>.<nivel>`), then the general one. An id outside the 22 falls to `seg.f.outro`, with the id in the text.
R18. With a seal, the drawer's "Confiança" section does not repeat the new project and stale warnings.
R19. The seal and summary texts (`seg.h`, `seg.b.*`, `seg.sum.*`, `seg.when`, `seg.whenV`, `seg.revisado`, `seg.link`, `seg.packRisk`, `seg.setRisk`) say "Analisado" ("Analyzed") and "análise" ("analysis"), never verified, safe or guaranteed. The risk warning the build writes on the item (`risco`, `en.risco`, `scripts/catalogo-publico.mjs:26-27`), the `selo.r3` of the `/selo` page and the descriptions of `search_catalog` and `get_item` in the MCP also speak of "análise de segurança" ("security analysis").

## Files
- `apps/web/src/features/seguranca/seguranca.ts:19` — level with the review, finding text, short commit
- `apps/web/src/features/seguranca/SeloSeguranca.tsx:8` — seal
- `apps/web/src/features/seguranca/SecaoSeguranca.tsx:33` — drawer section
- `apps/web/src/features/gaveta/Confianca.tsx:16` — new project and stale warnings only without a seal
- `scripts/catalogo-publico.mjs:29` — risk becomes advanced use and leaves the regular packs
- `apps/web/src/features/avancado/AvisoAvancado.tsx:13` — advanced use warning
- `apps/web/src/features/legal/seguranca.ts` — security page
- `apps/web/src/features/selo/trechos.ts:17` — README seal snippet
- `apps/web/src/features/selo/Selo.tsx:37` — the `/selo` page

## Tests
- `apps/web/test/logica.test.ts` — the review beats the check
- `apps/web/test/textos.test.ts` — 8 checks and 22 warnings with the same ids as the check
- `apps/web/test/legal.test.ts` — security page: only the 8 checks, not the 22 warnings
- `apps/web/test/selo.test.tsx` — snippet, images, page and `?item=`
- `apps/web/test/textos-e-ci.test.ts` — seal texts and `selo.r3` without verified, safe or guaranteed (R19)
- `tests/test-seguranca.mjs:104` — risk becomes advanced use, leaves the pack and the review undoes it; the risk warning says "análise" (R19)
- `packages/cli/test/cli.test.ts:40` — `search_catalog` and `get_item` say "security analysis" (R19)
- No test: R5 (short commit, `notaEn`, link), R7 (drop), R17 and R18.

## Known failures
- The security page promises that "quem já tem recebe um aviso no app". The manager only shows the at-risk items banner on the Installed screen; there is no notification. `apps/web/src/features/legal/seguranca.ts:99`
- The page says "toda semana" ("every week"), but the scheduled run is daily (`.github/workflows/seguranca.yml:9`). `apps/web/src/features/legal/seguranca.ts:26`, `:79`; the comment of `apps/web/src/features/seguranca/seguranca.ts:1` also says "semanal".
- The page only shows the general warning text (`apps/web/src/features/legal/seguranca.ts:12`). Five per-level texts that the drawer shows are not on it: `apps/web/src/lib/i18n/textos/seguranca.ts:43`, `:53`, `:61`, `:63`, `:68`.
- The finding's package name (`pacote`, `falhas`) never shows: the drawer only shows the file. `apps/web/src/features/seguranca/SecaoSeguranca.tsx:18`, `scripts/seguranca-regras.mjs:299`
- The `risco` summary says "A análise automática achou um risco" ("The automatic analysis found a risk") even when the risk came only from the curation review. `apps/web/src/lib/i18n/textos/seguranca.ts:9`, `apps/web/src/features/seguranca/seguranca.ts:38`
- A pack where every item is at risk stays the same, with the at-risk items. `scripts/catalogo-publico.mjs:61`
- suspected: the operations spec and the comment of `scripts/catalogo-publico.mjs:24` say that on the site an at-risk item only installs with the warning accepted; the site only shows the warning, without asking for acceptance.
- The commit shown is the one that was scanned, not the one that will be installed: installation takes the HEAD.
- 82 of the 144 items do not have their content scanned (types `app`, `lib` and `cli`).
