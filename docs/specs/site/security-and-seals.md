# Security seal and README seal

> Status: ready · Area: site

## What it does
Shows the security seal of each item, with the checks and the findings of the daily check.
It also generates the "Instalar com Specialist Agent" ("Install with Specialist Agent") seal for the README of other projects.
The site only shows: the calculation is done by `scripts/security.mjs` (operations spec). The commit shown is the one scanned, while installing takes the current `HEAD` (pinning it is in `planned/security-phase-2.md`), and only some items get their content scanned; the rest get package findings only (`planned/full-catalog-scan.md`).

## Rules
### Security seal
R1. Levels: `ok`, `atencao`, `risco`. An item without `seg` shows no seal.
R2. The curation review (`seg.revisado.nivel`) beats the automatic check.
R3. The seal shows on the item card, in the drawer and in the "Ache o seu pack" ("Find your pack") result.
R4. The seal tooltip carries the summary, the check date and whether curation reviewed it. When the review changes the level, the summary (`seg.sum.rev.<nivel>`) says the curation set it; otherwise it speaks of the automatic analysis (`seg.sum.<nivel>`). The drawer summary follows the same rule.
R5. Drawer section: summary with date and short commit ("Analisado em <data>, no commit <7 hex>." / "Analyzed on <date>, at commit <7 hex>."), next to the summary the label the core computes (`securityLabel`, `planned/security-phase-2.md` R13) with its tooltip ("Bloqueado pela curadoria" (Blocked by curation), "Código não lido" (Code not read), "Instala uma versão fixa" (Installs a pinned version) or "Pode instalar uma versão mais nova" (May install a newer version); none for `risco`, which the seal already says; a screen reader reads the tooltip right after it), curation note (`notaEn` in English, when it exists), findings, "bom saber" ("Good to know"), the 8 checks and a link to the security page in the current language. The short commit is the first 7 characters and only shows when the commit has 7 to 40 hex characters. On the site `seg.commit` alone does not make the label `fixado` (`labelOf` passes `commitPinned: false`): the site scripts still clone HEAD (`planned/security-phase-2.md` R18), so only exact package versions do.
R6. A finding of level `info` goes in "bom saber" ("Good to know") and does not change the seal.
R7. Check: `ok`, failed or not applicable. "Oficial" ("Official") without a seal counts as not applicable. A check with an id outside the 8 is dropped.
R8. The finding's file shows. The package finding shows its package (`pacote`) and up to 5 advisory ids (`falhas`). Code snippet and line never reach the site.
R9. Item in `risco`: warning on the pack card and in the My setup panel; 5 points less in "Ache o seu pack" ("Find your pack").
R10. The Explore `seg` filter uses the level with the review already applied.
R11. An item in `risco` (with the review) becomes advanced use at build time: it gets `avancado: 1` and the risk text in pt and en, and leaves the regular packs. A pack whose items are all at risk becomes advanced use with the risk text instead of being emptied: it keeps its items and its id. The site shows the tag and the "Uso avançado" ("Advanced use") warning, but no button is blocked; the manager and the terminal ask for acceptance. A review to `ok` undoes this. An item that was already advanced use keeps its own risk text.
R12. The `/pt/security` and `/security` pages explain the 8 checks with the seal texts and the 22 warnings with the general text `seg.f.<id>` and, under each one, its per-level texts `seg.f.<id>.<nivel>` when they exist, labeled with `seg.nv.<nivel>`. They say the check runs every day, like the home page texts (`how.trustD`, `trust.1T`, `trust.1D`).

### README seal (`/badge`)
R13. Two SVG images of our own: `/badge/install-pt.svg` (Portuguese) and `/badge/install.svg` (English). The old `/selo/instalar.svg` and `/selo/install.svg` stay served for good, as copies (`site/routes-and-static-export.md` R19).
R14. The snippet comes out in Markdown or HTML, for an item or a pack.
R15. The seal goes to `/explore?item=<id>` or `/packs?pack=<id>`, with `&lang=en` in English. Never to a link that installs.
R16. The seal language follows the page's until the user picks another.

### Security seal texts in the drawer
R17. The finding text first uses the level key (`seg.f.<id>.<nivel>`), then the general one. An id outside the 22 falls to `seg.f.outro`, with the id in the text.
R18. With a seal, the drawer's "Confiança" section does not repeat the new project and stale warnings.
R19. The seal and summary texts (`seg.h`, `seg.b.*`, `seg.sum.*`, `seg.when`, `seg.whenV`, `seg.reviewed`, `seg.link`, `seg.packRisk`, `seg.setRisk`, `seg.label.*`, `seg.labelTip.*`) say "Analisado" ("Analyzed") and "análise" ("analysis"), never verified, safe, secure, seguro, segura or guaranteed. The risk warnings the build writes on the item and on the pack (`risco`, `en.risco`, `scripts/public-catalog.mjs:28-31`), the `seal.r3` of the `/badge` page and the descriptions of `search_catalog` and `get_item` in the MCP also speak of "análise de segurança" ("security analysis").

## Files
- `apps/web/src/features/security/security.ts:19` — level with the review, finding text, short commit; `:37`, `summaryKey`
- `apps/web/src/features/security/SecuritySeal.tsx:8` — seal
- `apps/web/src/features/security/SecuritySection.tsx:46` — drawer section; `apps/web/src/features/security/security.ts:107` — `labelOf`, the label without `seg.commit` (R5)
- `apps/web/src/features/drawer/Trust.tsx:16` — new project and stale warnings only without a seal
- `scripts/public-catalog.mjs:33` — risk becomes advanced use; `:65` — leaves the regular packs or makes the pack advanced
- `apps/web/src/features/advanced/AdvancedNotice.tsx:13` — advanced use warning
- `apps/web/src/features/legal/security.ts` — security page
- `apps/web/src/features/seal/snippets.ts:17` — README seal snippet
- `apps/web/src/features/seal/Seal.tsx:37` — the `/badge` page

## Tests
- `apps/web/test/logic.test.ts` — the review beats the check; the summary says the curation set the level (R4)
- `apps/web/test/texts.test.ts` — 8 checks and 22 warnings with the same ids as the check
- `apps/web/test/legal.test.ts` — security page: the 8 checks, every per-level warning text in both languages, and "every day" (R12)
- `apps/web/test/seal.test.tsx` — snippet, images, page and `?item=`; the package and advisory ids of a package finding in the drawer (R8); the label of each kind with its tooltip, read by a screen reader, none for `risco`, `analisado` for an item `fixado` only by its commit, and the date line with the 7 hex of the commit, in both languages (R5)
- `apps/web/test/texts-and-ci.test.ts` — seal texts and `seal.r3` without verified, safe or guaranteed; no `seg.*` or `pp.*` text with seguro, segura, safe or secure; a text and a tooltip for each label but `risco` (R19)
- `tests/test-security.mjs:150` — risk becomes advanced use, leaves the pack and the review undoes it; the risk warning says "análise" (R19)
- `tests/test-security.mjs:172` — a pack whose items are all at risk becomes advanced use with the risk text, and the review undoes it (R11, R19)
- `packages/cli/test/cli.test.ts:41` — `search_catalog` and `get_item` say "security analysis" (R19)
- No test: R5 (`notaEn`, link), R7 (drop), R17 and R18.

## Known failures
- Waits on the owner: the scheduled daily check only runs with the repository variable `SA_AUTOMACAO=ligada` (`.github/workflows/seguranca.yml:49`, `operations/gates-and-secrets.md`). Until it is turned on, the "todo dia" (every day) of the pages does not hold.
