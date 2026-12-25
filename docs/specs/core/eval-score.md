# Quality score by evaluation

> Status: partial · Area: core

## What it does

A catalog skill can have a measured score: the same task ran without and with the skill, and the score shows how often each side met the criteria and the tokens it spent. It shows in the item's details on the site and in the manager, and gives a filter and a sort order. No skill has one yet: the manager says so in the item's details, and nothing else of it shows. The script that runs the evaluations is not built, because it needs paid model calls (see "Known failures").

## Rules

**Data**
R1. Optional input: `data/evaluations.json`, `{ "version": 1, "items": { "<item id>": <evaluation> } }`. Without the file, no item has a score. No number is ever invented: an entry comes only from a real run.
R2. An item has one evaluation, with one model: a new measurement replaces the whole object. It has only these fields, and an unknown one is an error: `task` and `taskEn` (20 to 500 characters), `model` (1 to 80), `evaluatedOn` (a real date, `AAAA-MM-DD`), `commit` (40 lowercase hex characters, what was measured), `runs` (5 to 100), `without` and `with`, each `{ success, tokens }`: `success` is an integer from 0 to 100, the % of the criteria met, average of the runs; `tokens` is an integer above 0, input plus output, average per run.
R3. The key is the `id` of a catalog item of `kind` `skill`. Another id or kind is an error. The errors go to the `Dados parados` list and nothing is written (`operations/data-pipeline.md` R3); `scripts/validate.mjs` reports them too.
R4. An `evaluation` written by hand in an item or a pack of `data/catalog.json` is an error.
R5. The build puts `evaluation` on each measured item: the fields of R2 plus `gain`, `with.success` minus `without.success`, in points. An item without a measurement has no such field, and a pack never has one, nor the average of its items.
R6. `evaluationOf(item)` (core) returns the evaluation, or `null` when it is missing or malformed, without an error: a downloaded catalog only went through the core validation.

**Filter and order**
R7. The attribute `score` is the `gain`, or `null` without a measurement. A pack's is always `null`.
R8. `minScore`, outside the groups, is 0 by default (off). Above 0, only an item with at least that gain passes. It counts in `activeFilterCount`.
R9. In the address it is `score`: rounded, 100 at most, and 0 when negative or not a number.
R10. The order `score` ("Maior nota", Highest score) puts the highest gain first and the items without a measurement last, tied by stars.
R11. The filter ("Nota medida", Measured score) has the steps 0 (any), 10, 25 and 50; a value from the address outside the steps also shows. Explore and Discover offer the filter and the order only when at least one item has a score (`hasScores`, `sortOrders`); a link that already asks for the order keeps it in the list. The Packs page has neither.

**Screens**
R12. After the preview, in the item's details on the site and in the manager, the section "Nota medida" (Measured score) shows the task; a table with "Sem a skill" and "Com a skill" (Without and With the skill), each with the success and the tokens per run; the gain in points and the token change, both with the sign; and the runs, the model and the date. Everything in the language of the page (`evaluationView`, one text for both programs).
R13. Without an evaluation, the manager's section of a `skill` has only the title and one sentence: nobody measured it yet, and a score comes only from a real test (`evaluationMissing`). On the site, and for the other kinds, which are never measured, the section does not exist.
R14. When `commit` is not the `security.commit` of the item, the section says "A skill mudou depois desta medida." (The skill changed after this measurement.). The score still counts in the filter and the order. Without `security.commit` there is no warning.
R15. Showing, filtering and sorting make no network request and write nothing: the numbers come in the catalog. Nothing is collected from the user.
R16. The preview and the score do not depend on each other: each shows on its own.

## Files

- `scripts/evaluations.mjs` — `evaluationProblems` (R1 to R3), `evaluationField` (R5)
- `scripts/data.mjs`, `scripts/public-catalog.mjs`, `scripts/validate.mjs` — read, write and check (R3 to R5)
- `packages/core/src/evaluation.ts` — `evaluationOf` (R6), `evaluationView` (R12 to R14), `evaluationMissing` (R13)
- `packages/core/src/filters.ts` — `SCORE_STEPS`, `minScore`, `hasScores`, `sortOrders` (R7 to R11); `packages/core/src/filter-texts.ts` — `scoreLabel`
- `apps/web/src/features/media/Score.tsx`, `apps/manager/src/interface/src/features/media/Media.tsx` — the section (R12)
- `apps/web/src/features/explore/FilterPanel.tsx`, `apps/web/src/features/explore/ActiveFilters.tsx`, `apps/manager/src/interface/src/features/discover/DiscoverScreen.tsx` — the filter (R11)

## Tests

The numbers in the tests are made up and never reach the catalog.

- `packages/core/test/evaluation.test.ts` — the check, the gain, a malformed evaluation, the texts in both languages, the filter, the order and the address (R1 to R14)
- `apps/web/test/data.test.ts` — the build puts it on the skill, refuses another kind and one written by hand (R3 to R5)
- `apps/web/test/media.test.tsx`, `apps/manager/tests/interface/media.test.tsx` — the section, and what shows without a measurement (R12 to R14)
- `apps/web/test/explore.test.tsx` — the filter and the order only with a measured skill (R11)

## Known failures

- **Not built: the script that runs the evaluations.** Each measurement takes at least 10 runs of a model (5 without and 5 with the skill), and grading what a script cannot check takes a second model. Those are paid calls with someone's account, and this project has no budget for them and never spends the user's. When someone pays for them, the script needs an owner spec: the common task per use, the criteria, a check by script where possible, a judge model different from the one measured, a public record of the runs, and off by default.
- No skill has a score, so no number, filter or order shows anywhere yet.
- `security.commit` is the commit the catalog analyzed, not always the one the user installs (`core/catalog-format.md`): the warning of R14 can be wrong for items installed by their own command.
- Some `skill` items install many skills (`--skill '*'`) or a whole marketplace: a single score says little about them. Curation decides which ones get a measurement.
- `ctx` (0 to 4) is a guess by hand, not a measurement, and has no relation to the `tokens` here.
- Outside this spec: the score in the advisor and in `find_skills` (`core/advisor.md`), a score per model, a measurement on the user's computer and a mark on the list card.
