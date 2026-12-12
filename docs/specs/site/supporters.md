# Supporters list

> Status: ready · Area: site

## What it does
`/support` shows "Quem apoia" ("Supporters"): the names of people who support the project and asked to be listed, with the month they started. Amounts never show anywhere. The list is a data file kept by hand from requests on GitHub; there is no payment integration, no server and no automatic import. Support itself is in [support.md](support.md).

## Rules
R1. `data/supporters.json` is `{ "version": 1, "supporters": [...] }`. Each entry has `name` (1 to 60 characters, no control character), `since` (`AAAA-MM`, from `2024-01` up to the current month), `via` (`pix`, `sponsors` or `other`) and, optionally, `url` (https, at most 300 characters, no space, no user or password, a host with a dot). `supporterProblems` (`packages/core/src/supporters.ts:79`) lists every problem with the entry's position.
R2. Any other field is a problem, so an amount (`valor`, `amount` or any other name) can never go in. A name repeated (case ignored) is a problem too.
R3. The root test stops on any problem in the repository's file (`tests/test-supporters.mjs`). The site reads the same file again at build time with `readSupporters` and the build day, and keeps only the entries that pass, trimmed, in the file's order, dropping a repeated name.
R4. The "Quem apoia" section sits on `/support` right after the donation cards, with a heading, the line "Só aparece quem pediu, com o nome que escolheu. Valores nunca aparecem." ("Only people who asked show here, with the name they chose. Amounts never show.") and one chip per supporter: the name, as a link when there is a `url`, and "desde <mês abreviado e ano>" ("since <short month and year>"), the month in UTC in the page's language.
R5. A supporter link opens in a new tab with `rel="nofollow ugc noopener noreferrer"`. The site fetches nothing from it.
R6. With no supporter, the section still shows, with "Ainda não há nomes aqui." ("No names here yet."), so `/support` keeps R4 of [support.md](support.md): "em breve" is not used here.
R7. The section always ends with "Apoia o projeto? Peça para aparecer aqui" ("Supporting the project? Ask to be listed here"), a link to the GitHub form `.github/ISSUE_TEMPLATE/supporter.yml` (label `curation`). The form asks for the name, an optional link, how they support and a required consent box, and warns not to write a Pix key, e-mail, phone or any payment detail, since the issue is public.
R8. Curation adds a name only after checking the support and only with the consent box ticked, and removes it the same day when the person closes the issue or asks to leave ([../../CURATION.md](../../CURATION.md), "Supporters").

## Files
- `packages/core/src/supporters.ts` — `supporterProblems`, `readSupporters`, `supporterUrl`
- `data/supporters.json` — the list, empty at first
- `apps/web/src/features/support/supporters.ts` — `SUPPORTERS` at build time and `supporterFormUrl`
- `apps/web/src/features/support/Support.tsx` — `Supporters` section
- `.github/ISSUE_TEMPLATE/supporter.yml` — the request form

## Tests
- `packages/core/test/supporters.test.ts` — R1 to R3: every field rule, unknown fields, repeated names, the month window, trimming and order
- `tests/test-supporters.mjs` — R3: the repository's file has no problem
- `apps/web/test/supporters.test.tsx` — R4 to R7: chips, link and `rel`, month label in both languages, the empty line, the form link
- `tests/test-github.mjs` — the form's field ids and its managed label

## Known failures
- Nothing checks that a listed person still supports the project; curation removes names by hand.
- The site reads the build day for the month window, so an entry for next month shows only after a later build.
