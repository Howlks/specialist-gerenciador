# Report a problem

> Status: ready · Area: site and operations

## What it does

Every item page and every pack page ends with "Reportar problema" ("Report a problem"): a link to a new GitHub issue with the "Report a pack or an item" form, the page's address already filled in. Curation reads the issue and fixes the page, hides the item or pack, or blocks its install. There is no server: the person writes and sends the issue on GitHub, with their own account.

## Rules

R1. The last element of the item page ([item-page.md](item-page.md)) and of the pack page ([pack-page.md](pack-page.md)) is one line under a rule: "Este item não instala, não funciona ou parece perigoso?" (or "Este pack…") and the "Reportar problema" link, which opens in a new tab with `noopener noreferrer` and tells screen readers it opens GitHub. The drawer has no link of its own: its "Ver a página do item" leads to the page.
R2. The link (`reportUrl`) is `https://github.com/<comunidade.repositorio>/issues/new` with `template=report.yml`, `title=Report · Problema: <name>` (the catalog name, in Portuguese, so curation sees the same name in any language) and `pagina=` the page's address on the site's own domain (`marca.url`, the public site when it is empty), with no language or other parameter. A repository outside the `owner/repo` shape falls back to the project's.
R3. `.github/ISSUE_TEMPLATE/report.yml`, "Report a pack or an item · Reportar um pack ou item": label `report`, title `Report · Problema: `, fields `pagina` (required), `problema` (required: "Não instala", "Não funciona depois de instalado", "Parece perigoso", "Informação errada na página", "Outro", each with its English text first), `detalhes` (required) and the checkbox that no key, password, token or personal data was pasted. Its text sends a flaw of Specialist Agent itself to `SECURITY.md` and a bug of the project's own program to that project's repository. The `report` label is in the managed list (`scripts/github.mjs`).
R4. Nothing is sent from the site and nothing is counted: the link is plain, and the page loads nothing from GitHub before the click.
R5. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".

## Files

- `apps/web/src/features/share/ReportProblem.tsx:13` — `reportUrl`; `:18` — `ReportProblem` (R1, R2, R4)
- `apps/web/src/features/items/ItemPage.tsx:39` and `apps/web/src/features/packs/PackPage.tsx:283` — the link at the end of each page (R1)
- `.github/ISSUE_TEMPLATE/report.yml` (new) and `scripts/github.mjs:31` — the form and its label (R3)
- `apps/web/src/lib/i18n/texts/share.ts:10` — the `report.*` texts (R5)

## Tests

- `apps/web/test/report-problem.test.tsx` — the link's address, title and page field, the fallbacks of R2, the form's fields and problems, the link at the end of the item and pack pages, English, texts without the words of R5 (R1 to R3, R5).
- `tests/test-github.mjs` — the form's field ids, its English-first labels and its managed label (R3).

## Known failures

- Sending needs a GitHub account; a report without one waits for the small server of `planned/install-ranking.md`.
- Curation answers in the issue; the site does not show open reports on the page.
