# Security seal and README seal

> Status: ready · Area: site

## What it does
Shows the security seal of each item, with the checks and the findings of the daily check.
Each item also gets a report page with the analyzed commit, the hash of the files read and the findings by layer.
It also generates the "Instalar com Specialist Agent" ("Install with Specialist Agent") seal for the README of other projects.
The site only shows: the calculation is done by `scripts/security.mjs` (operations spec). The commit shown is the one scanned, while installing takes the current `HEAD` (pinning it is in `planned/security-phase-2.md`), and only some items get their content scanned; the rest get package findings only (`operations/full-catalog-scan.md`).

## Rules
### Security seal
R1. Levels: `ok`, `warning`, `risk`. An item without `security` shows no seal.
R2. The curation review (`security.reviewed.level`) beats the automatic check.
R3. The seal shows on the item card, in the drawer, in the "Ache o seu pack" ("Find your pack") result and in every other list with an item's seal. When the code was not read (`codeNotRead`, from the core's `readState`: `security.reading.coverage` is `none` or, without `reading`, the `conteudo` check has no result), "Código não lido" ("Code not read"), with the label's tooltip (R5), takes the place of "Analisado" ("Analyzed"); beside "Revise antes" ("Review first") or "Risco" ("Risk") it is a second seal. The rule is `sealMarks` in the core, for the site, the manager and the terminal (`packages/cli/src/seal.ts`, in `profile import`, `profile --explain` and `rules install`), and the words are `SEAL_WORDS` (`packages/core/src/seal-texts.ts`), the one place the site, the newsletter, the feed and the terminal take them from (the manager has its own copy, kept equal by a test); the label, the pack page and the compare page use the same `codeNotRead`.
R4. The seal tooltip carries the summary, the check date and whether curation reviewed it, plus "Leitura parcial." or "O código não foi lido." when the reading was not full (`operations/full-catalog-scan.md` R13). When the review changes the level, the summary (`security.sum.rev.<nivel>`) says the curation set it; otherwise it speaks of the automatic analysis (`security.sum.<nivel>`). The drawer summary follows the same rule.
R5. Drawer section: summary with date and short commit ("Analisado em <data>, no commit <7 hex>." / "Analyzed on <date>, at commit <7 hex>."), next to the summary the label the core computes (`securityLabel`, `planned/security-phase-2.md` R13) with its tooltip ("Bloqueado pela curadoria" (Blocked by curation), "Código não lido" (Code not read), "Instala uma versão fixa" (Installs a pinned version) or "Pode instalar uma versão mais nova" (May install a newer version); none for `risk`, which the seal already says; a screen reader reads the tooltip right after it), curation note (`noteEn` in English, when it exists), "O que foi lido" ("What was read", `operations/full-catalog-scan.md` R11), "Origem dos pacotes" (`operations/package-provenance.md` R4), findings, "bom saber" ("Good to know"), the 8 checks, a link to the item's report (R20, "Ver o relatório completo" ("See the full report")) and a link to the security page, both in the current language. The short commit is the first 7 characters and only shows when the commit has 7 to 40 hex characters. On the site the label is the core's, `security.commit` included: the site scripts clone the analyzed commit (`site/scripts-and-zip.md` R27).
R6. A finding of level `info` goes in "bom saber" ("Good to know") and does not change the seal.
R7. Check: `ok`, failed or not applicable. "Oficial" ("Official") without a seal counts as not applicable. A check with an id outside the 8 is dropped.
R8. The finding's file shows. The package finding shows its package (`package`) and up to 5 advisory ids (`advisories`). Code snippet and line never reach the site.
R9. Item in `risk`: warning on the pack card and in the My setup panel; 5 points less in "Ache o seu pack" ("Find your pack").
R10. The Explore `security` filter uses the level with the review already applied.
R11. An item in `risk` (with the review) becomes advanced use at build time: it gets `advanced: 1` and the risk text in pt and en, and leaves the regular packs. A pack whose items are all at risk becomes advanced use with the risk text instead of being emptied: it keeps its items and its id. The site shows the tag and the "Uso avançado" ("Advanced use") warning, but no button is blocked; the manager and the terminal ask for acceptance. A review to `ok` undoes this. An item that was already advanced use keeps its own risk text.
R12. The `/pt/security` and `/security` pages explain the 8 checks with the seal texts and the 22 warnings with the general text `security.f.<id>` and, under each one, its per-level texts `security.f.<id>.<nivel>` when they exist, labeled with `security.nv.<nivel>`. They say the check runs every day, like the home page texts (`how.trustD`, `trust.1T`, `trust.1D`).

### README seal (`/badge`)
R13. Two SVG images of our own: `/badge/install-pt.svg` (Portuguese) and `/badge/install.svg` (English). The old `/selo/instalar.svg` and `/selo/install.svg` get the 404 (`site/routes-and-static-export.md` R19).
R14. The snippet comes out in Markdown or HTML, for an item or a pack.
R15. The seal goes to `/explore?item=<id>` or `/packs?pack=<id>`, with `&lang=en` in English. Never to a link that installs.
R16. The seal language follows the page's until the user picks another.

### Security seal texts in the drawer
R17. The finding text first uses the level key (`security.f.<id>.<nivel>`), then the general one. An id outside the 22 falls to `security.f.outro`, with the id in the text.
R18. With a seal, the drawer's "Confiança" section does not repeat the new project and stale warnings.
R19. The seal and summary texts (`security.h`, `security.b.*`, `security.sum.*`, `security.when`, `security.whenV`, `security.reviewed`, `security.link`, `security.packRisk`, `security.setRisk`, `security.label.*`, `security.labelTip.*`) say "Analisado" ("Analyzed") and "análise" ("analysis"), never verified, safe, secure, seguro, segura or guaranteed. The risk warnings the build writes on the item and on the pack (`risk`, `en.risk`, `scripts/public-catalog.mjs:28-31`), the `seal.r3` of the `/badge` page and the descriptions of `search_catalog` and `get_item` in the MCP also speak of "análise de segurança" ("security analysis").

### Per-item report
R20. Each catalog item has `/pt/security/<id>` and `/security/<id>` in the static build, in the groups of the legal pages, with their header and footer; another id falls on `404.html`. The language link goes to the same report in the other language, and a link goes back to the item page (`/pt/items/<id>` or `/items/<id>?lang=en`, in the report's language). The reports are not in `sitemap.xml`.
R21. With `security`: the summary with the date and "Revisado pela curadoria" when reviewed (R4), the label with its tooltip as text (R5) and the curation note. Then "O que foi lido" ("What was read"), the block of the drawer (`operations/full-catalog-scan.md` R11), and under it: with `security.commit`, the full commit (40 hex, linking to `https://github.com/<repo>/tree/<commit>`, "ver no GitHub") and `filesSha256` with how to compute it again (`planned/security-phase-2.md` R1); without it and with the code read, the commit read is not released yet (`planned/security-phase-2.md` R17). Each value only when the catalog has it. Without `security`: "Este item ainda não foi analisado" ("This item has not been analyzed yet") and no layers.
R22. The findings by layer, in the order of `securityLayers` (`packages/core/src/security-layers.ts`): `instalacao`, `instrucoes`, `codigo`, `pacotes` and `reputacao` (`planned/security-phase-2.md` R14). A layer whose checks have a result is "Conferido" ("Checked"), with its findings or "Nenhum aviso" ("No warnings"); `instalacao` also needs an install line. One without is "Não conferido" ("Not checked"), never with "Nenhum aviso"; it still lists a finding it has, and for `instrucoes` and `codigo` says it comes from an earlier reading. `pacotes` shows only when the plan runs a registry package the analysis queries (`packagesOf`: `npx`, `bunx`, `pnpm dlx` or `uvx`, not a git or URL address), or a finding names one, and is then "Conferido".
R23. A finding shows as in R8 and R17: the text, the file, the package and up to 5 advisory ids, never a snippet or a line.

## Files
- `apps/web/src/features/security/security.ts:19` — level with the review, finding text, short commit; `:38`, `summaryKey`
- `apps/web/src/features/security/SecuritySeal.tsx:8` — seal; `packages/core/src/filters.ts` — `codeNotRead` and `sealMarks`; `packages/core/src/seal-texts.ts` — `SEAL_WORDS` and `sealWords` (R3)
- `apps/web/src/features/security/SecuritySection.tsx:15` — drawer section; `apps/web/src/features/security/security.ts:124` — `labelOf`, the label without `security.commit` (R5)
- `apps/web/src/features/drawer/Trust.tsx:16` — new project and stale warnings only without a seal
- `scripts/public-catalog.mjs:33` — risk becomes advanced use; `:65` — leaves the regular packs or makes the pack advanced
- `apps/web/src/features/advanced/AdvancedNotice.tsx:13` — advanced use warning
- `apps/web/src/features/legal/security.ts` — security page
- `apps/web/src/features/seal/snippets.ts:17` — README seal snippet
- `apps/web/src/features/seal/Seal.tsx:37` — the `/badge` page
- `packages/core/src/security-layers.ts` — `securityLayers`, `findingLayer`, `runsPackage` (R22); `apps/web/src/features/security/SecurityReport.tsx` — the report (R20 to R23); `apps/web/src/features/security/FindingList.tsx` — a finding, in the drawer and in the report (R8, R23); `apps/web/src/app/(legal-pt)/pt/security/[id]/page.tsx` and `apps/web/src/app/(legal-en)/security/[id]/page.tsx` — its routes; `apps/web/src/features/legal/LegalShell.tsx` — the header and footer of the legal pages and of the report

## Tests
- `apps/web/test/logic.test.ts` — the review beats the check; the summary says the curation set the level (R4)
- `apps/web/test/texts.test.ts` — 8 checks and 22 warnings with the same ids as the check
- `apps/web/test/legal.test.ts` — security page: the 8 checks, every per-level warning text in both languages, and "every day" (R12)
- `packages/core/test/filters.test.ts` — what a seal says by level and reading (R3); `apps/manager/tests/interface/texts-and-ci.test.ts` — the manager uses the same words
- `apps/web/test/seal.test.tsx` — no card of the real catalog says "Analisado" for code nobody read (R3); snippet, images, page and `?item=`; the package and advisory ids of a package finding in the drawer (R8); the label of each kind with its tooltip, read by a screen reader, none for `risk`, `analyzed` for an item `pinned` only by its commit, and the date line with the 7 hex of the commit, in both languages (R5)
- `apps/web/test/texts-and-ci.test.ts` — seal texts and `seal.r3` without verified, safe or guaranteed; no `security.*` or `pp.*` text with seguro, segura, safe or secure; a text and a tooltip for each label but `risk` (R19)
- `tests/test-security.mjs:150` — risk becomes advanced use, leaves the pack and the review undoes it; the risk warning says "análise" (R19)
- `tests/test-security.mjs:172` — a pack whose items are all at risk becomes advanced use with the risk text, and the review undoes it (R11, R19)
- `packages/cli/test/cli.test.ts:46` — `search_catalog` and `get_item` say "security analysis" (R19)
- `packages/core/test/security-layers.test.ts` — the layer of each finding, the order, when a layer ran (`instalacao` without an install line, `pacotes` with `packagesRead`), when `pacotes` shows (not for a git address), and no finding of the real catalog left out (R22)
- `apps/web/test/security-report.test.tsx` — a route per item in both languages, the commit and its link, the hash, a commit not released yet and code not read, the layers with "Não conferido" and never "Nenhum aviso" there, no snippet or line, no layers without `security`, the language and item links, the metadata, out of the sitemap and the drawer link (R5, R20 to R23)
- `apps/web/test/export.test.ts` — `security/<id>.html`, `pt/security/<id>.html` and their folders for each item (R20)
- No test: R5 (`noteEn`, the security page link), R7 (drop), R17 and R18.

## Known failures
- Waits on the owner: the scheduled daily check only runs with the repository variable `SA_AUTOMACAO=ligada` (`.github/workflows/seguranca.yml:49`, `operations/gates-and-secrets.md`). Until it is turned on, the "todo dia" (every day) of the pages does not hold.
