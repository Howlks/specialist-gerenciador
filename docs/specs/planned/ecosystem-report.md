# Ecosystem report

> Status: planned · Area: operations and site

## What it does

Every quarter, a public report sums up what the catalog's security read found: how many items were read, how many have a finding and of which kind. It comes from data the project already keeps and goes through a person's review before reaching the site.

## Rules

R1. `node scripts/relatorio.mjs --trimestre AAAA-Tn` reads `data/catalogo.json`, `data/seguranca.json` and `data/seguranca-revisao.json` and writes `data/relatorios/AAAA-Tn.json`.
R2. The file carries: items in the catalog; items read, per type; items per effective seal; findings per id and level; packages checked and packages flagged, per finding type; date of the data (`atualizadoEm`) and `VERSAO_REGRAS`.
R3. From the second report on, it also carries how many items changed seal since the previous one, by direction (improved, worsened).
R4. The report counts, it does not accuse. A finding of level `atencao` only goes into the total, with no item name. An item with effective seal `risco` is cited by id, with the link to its details. Never `trecho` or `linha`.
R5. The file is born with `publicado: false` and the fields `resumo` and `resumoEn` empty, which a person writes. The site only shows it with `publicado: true`; the build stops with `publicado: true` and an empty `resumo`.
R6. Generating the same quarter again redoes the numbers and keeps `publicado`, `resumo` and `resumoEn`.
R7. `/relatorio` lists the published ones, from newest to oldest. `/relatorio/<trimestre>` shows one, with the numbers, the date of the data and the fixed notice that a pattern read does not catch a well-written attack (`operations/catalog-security.md`).
R8. The page says which types the read covers and which are left out, with the count of each, so the "items read" number does not pass for "all items".
R9. The texts do not use "seguro", "segura", "safe" or "secure" and exist in Portuguese and English.
R10. No Action of its own: it runs by hand, or in the "Boletim" of the first week of the quarter, which puts the file in the same pull request (`planned/weekly-newsletter.md` R8).

## Files

- `scripts/relatorio.mjs` (new) — totals and a rewrite that keeps the person's fields (R1 to R6)
- `data/relatorios/` (new) — one file per quarter
- `scripts/seguranca-regras.mjs` — `VERSAO_REGRAS` and the finding ids (R2)
- `scripts/catalogo-publico.mjs` — `nivelEfetivo` (R2, R4)
- `apps/web/src/app/(site)/relatorio/page.tsx` and `[trimestre]/page.tsx` (new) — pages (R7, R8)
- `apps/web/src/lib/i18n/textos/seguranca.ts` — name of each finding, already translated (R7)
- `scripts/dados.mjs:37` — R5 check in the build

## Tests

- `tests/test-relatorio.mjs` (new), with fake data — totals per type, per seal and per finding; a manual review that overrides the robot; `atencao` without an item name; `risco` with id; seal change between two quarters; a rewrite that keeps `resumo` (R1 to R6).
- `apps/web/test/relatorio.test.tsx` (new) — only published shows; fixed notice; covered and left-out types; texts without the R9 words (R7 to R9).
- `apps/web/test/dados.test.ts` — `publicado: true` with an empty `resumo` stops the build (R5).

## Known failures

- `data/seguranca.json` keeps only today's state: there is no history per quarter. The first report has nothing to compare with (R3).
- The daily read covers `plugin`, `mod`, `skill` and `mcp` (`operations/catalog-security.md` R4): program, library and terminal tool only get in through package findings, until `planned/full-catalog-scan.md`.
- Changing a rule bumps `VERSAO_REGRAS` and changes the numbers without the items having changed: two reports with different versions are not directly comparable.
- Outside this spec: a report of the user's machine (`planned/security-report.md`); charts.
