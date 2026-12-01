# Profile showcase

> Status: planned · Area: site and operations

## What it does

For those who do not know what to install: a `/perfis` page with profiles per task (web, video, games, data and writing), some curated in the repository and others submitted by the community. Each card shows the preview (what it enables, what it stashes and what it installs), the context cost, the seal of each item and the "funcionou?" of those who used it. The site only shows and hands over the command: what installs is `perfil importar`, which asks before writing (`planned/shared-profiles.md`). No server, no new account and no usage count. It is built after `shared-profiles.md` (R1 to R5 and R16 to R18) and `advisor.md` R18, in three PRs: (1) R1, R2, R10, R12 to R14, R16 and R18, with only the curated ones; (2) R3 to R9, R11 and R15; (3) R17 and R19.

## Rules

**Curated profiles**
R1. `data/perfis.json` (new) is `{ versao: 1, perfis: [{ id, tarefa, nome, nota, palavras[], categorias[], ligados[], guardados[], en: { nome, nota } }] }`: the format of `shared-profiles.md` R1 plus `tarefa` and the English text. It starts with five profiles, one per task `web`, `video`, `jogos`, `dados` and `escrita`, with id `<tarefa>-curado`.
R2. `scripts/perfis.mjs` (new), called by `gerarDados` after the public catalog, stops the build with the list of errors when: the profile does not pass `decodePerfil(encodePerfil(p))` (same limits as `shared-profiles.md` R3); `tarefa` is not one of the five; `en.nome` does not have 1 to 40 letters or `en.nota` 1 to 280; the id repeats, is a default profile's (`perfisPadrao`) or is `exportar`, `importar`, `fixar` or `soltar`; an item id is not in the catalog; an item has the effective seal `risco` (`nivelEfetivo`). An advanced-use item may be included.

**Community submission and curation**
R3. `.github/ISSUE_TEMPLATE/perfil.yml` (new), "Enviar um perfil": label `perfil`, title `Perfil: `, fields `Código do perfil` (required, starts with `SAP-`; the text says to run `npx specialist-agent perfil exportar <id>`), `Tarefa` (list: `web`, `video`, `jogos`, `dados`, `escrita`, `outra`; required), `Para que serve` and the three checkboxes of `pack.yml`.
R4. The Action creates or forces the `perfil` label and also runs on issues with `perfil`. `buscarIssues` gets the `rotulos` option (list of accepted labels; default `['pack', 'perfil']`) and keeps the approved issue with any of them; `planned/community-tips.md` R4 uses it with `['dica']`. With `perfil` it is a profile, even with `pack`; with no label list (test format) it is a pack, as today. Changes `operations/community-showcase.md` R1, R2, R12 and R19.
R5. `montarComunidade` returns `{ versao: 1, packs, perfis }`. `packs` does not change. `perfis` goes from the highest number to the lowest, with at most 100, each one `{ numero, autor, url, criadoEm, tarefa, codigo, funcionou: { sim, nao } }`. Changes `operations/community-showcase.md` R11.
R6. For a profile, rules R2, R6, R7 and R8 of `operations/community-showcase.md` apply, plus the link rule of R4: open issue, approved, no edit after the approval by someone other than the approver, author and avatar checked, GitHub link. The issue title is not kept: the card uses the code's `nome`.
R7. The `codigo` is the first `SAP-` in the issue text that is not glued to a letter, digit, `_` or `-`, read by `decodePerfil`. `forma` or `versao` leaves the profile out. An id in `ligados` or `guardados` outside `data/catalogo.json` also leaves the whole profile out, because `importar` would reject it (`shared-profiles.md` R12). The file keeps the `encodePerfil` of what was read: a field the reader does not know is not kept.
R8. `tarefa` is the text under the `### Tarefa` heading of the body, in lowercase; outside the six it becomes `outra`.
R9. `funcionou` counts the 👍 (`THUMBS_UP`) and 👎 (`THUMBS_DOWN`) reactions on the issue, read in the GraphQL query that already exists (`reactions(content:)`, `totalCount`). Other reactions do not count; a missing or invalid value counts as 0. The reactions are read again on every run, including the daily one, because a reaction does not trigger the event. Nothing is measured on the site, in the terminal or in the agent.

**Page**
R10. `/perfis` (group `(site)`) goes into the header (`nav.perfis`), the page title and `sitemap.xml`. It lists the curated ones and then the community ones, from the highest number to the lowest. Chips `Todas` and the five tasks filter; `outra` only shows in `Todas`. `?tarefa=` picks the chip; a value outside the list counts as `Todas`. With no profile in the task, the screen says so and shows "Enviar meu perfil", which opens a new issue with the `perfil.yml` template in the `comunidade.repositorio` repository (`site/community.md` R12).
R11. The browser checks again (like `site/community.md` R2): a community profile is left out if its `url` does not start with `https://github.com/`, if `decodePerfil` cannot read its `codigo`, if it has an id outside the loaded catalog or an item with the effective seal `risco`; an invalid `tarefa` becomes `outra`; the avatar follows `site/community.md` R4.
R12. The card shows name, note, task, "Curado" or "por <login>" with the date, how many items it enables and how many stay stashed, the cost (R14) and the preview (R13). It has "Copiar comando" (`npx specialist-agent perfil importar <código>`) and "Copiar código". The text says it only works for Claude Code and that the command shows the preview again and asks before writing. The card does not install, does not write and makes no network request. For curated ones the name and note come in the page language; for community ones, as the person wrote them.
R13. `previaDoPerfil` (`packages/core/src/controlador/vitrine.ts`, new, pure) returns the `ligados` and `guardados` items with the catalog name, the seal (the function from `shared-profiles.md` R18, with `sem selo`), the advanced-use mark (`isAdvancedItem`) and the dependencies of the enabled ones (R16 there) as "e mais N que eles pedem", plus the count of items per seal.
R14. The cost is the sum of `tok` (`planned/advisor.md` R18) of the enabled items and their dependencies, each id once; a stashed item weighs nothing. It shows as `~N tokens sempre ligados`. An item without `tok` counts as 0 and the card says how many there are; with no `tok` at all, it says "sem estimativa" instead of the number.
R15. "Funcionou?" only on community ones. With `sim + nao` of 3 or more, the card says "<sim> de <sim + nao> dizem que funcionou"; with fewer, it shows "poucos votos" and both numbers. The link "Contar se funcionou" goes to the issue and the text says the vote is a 👍 or 👎 reaction from someone with a GitHub account and does not prove the person installed it.
R16. The new texts (`apps/web/src/lib/i18n/textos/perfis.ts`, new) exist in Portuguese and English and do not have "seguro", "segura", "safe" or "secure" (`planned/security-phase-2.md` R15). "Perfil" is the controller's profile; what Drive keeps is "conta sincronizada".
R17. The paste-a-code field on `/packs` reads `SAP-`: it shows the preview and the command of R12 and R13 and adds nothing to My setup. `versao` shows "atualize o Specialist Agent"; `forma` or an id outside the catalog shows `import.bad`. `SA-`, `PLUG-` and `PAC-` work as today.
R18. The page reads only `data/perfis.json` and `data/comunidade.json` from the build: no server, new account or profile usage count. `site/legal-pages.md` does not change.
R19. In "Ache o seu pack" ("Find your pack"), a result with a pack of theme `design`, `midia` or `jogos` gets the link "Ver perfis de <tarefa>" to `/perfis?tarefa=web`, `video` or `jogos`. Changes `site/find-your-pack.md` R12.

## Files

- `data/perfis.json`, `scripts/perfis.mjs` (new) and `scripts/dados.mjs:37` — curated profiles and the build check (R1, R2)
- `.github/ISSUE_TEMPLATE/perfil.yml` (new) and `.github/workflows/comunidade.yml:26` and `:36` — form, filter by label and `perfil` label (R3, R4)
- `scripts/comunidade.mjs:49` — `montarComunidade`; `:65` — query with `reactions`; `:110` — `buscarIssues` (R4 to R9)
- `packages/core/src/controlador/vitrine.ts` (new), with `encodePerfil`, `decodePerfil` and `compartilhar.ts` from `shared-profiles.md` — preview and cost (R13, R14)
- `apps/web/src/app/(site)/perfis/page.tsx` and `apps/web/src/features/perfis/` (new) — page, data, card and chips (R10 to R15); `apps/web/src/features/comunidade/dados.ts:17` — model for the check (R11)
- `apps/web/src/features/comunidade/enviar.ts:11` — `urlEnviarPerfil` next to `urlEnviarPack` (R10)
- `apps/web/src/features/layout/Cabecalho.tsx:16`, `apps/web/src/features/layout/TituloPagina.tsx:11` and `apps/web/src/features/arquivos/publicos.ts:22` — route (R10)
- `apps/web/src/features/packs/ImportarCodigo.tsx:16` — reading `SAP-` (R17); `apps/web/src/features/achar-pack/CartaoAchar.tsx:23` — link (R19)
- `apps/web/src/lib/i18n/textos/index.ts:11` — adds `perfis.ts` (R16); `CONTRIBUTING.md` and `docs/COMMUNITY.md` — profile submission

## Tests

- **Curated:** `apps/web/test/perfis-dados.test.ts` (new) — the real `data/perfis.json` passes; one case per error in R2, with id `video`, a missing item and a `risco` item (R1, R2).
- **Community:** `apps/web/test/comunidade.test.ts` — a valid profile becomes the entry of R5 with the normalized code; `SAP-abc-SA-defg` does not give `SA-`; `forma`, `versao`, id outside the catalog, edit after approval and `pack` and `perfil` together; `tarefa` with an odd value becomes `outra`; `funcionou` from fake `reactions`; 101 profiles give 100; `packs` equal to today's (R4 to R9).
- **Preview and cost:** `packages/core/test/vitrine.test.ts` (new) — seals, advanced use, dependencies, sum of `tok` without repeating ids, item without `tok` counted, stashed item without weight (R13, R14).
- **Page:** `apps/web/test/perfis.test.tsx` (new) — chips and `?tarefa=`, empty state and the button, the filters of R11, card with copied command and code, "funcionou?" with 2 and with 5 votes, fake `fetch` that fails without being called, texts without the words of R16 (R10 to R16, R18). `apps/web/test/componentes.test.tsx` — pasting `SAP-` shows the preview, `SA-` still adds to the setup, `versao` and `forma` warn; the "Ache o seu pack" link (R17, R19).

## Known failures

- The paste field only reads `decodeCode` (`apps/web/src/lib/codigos.ts:9`) and shows `import.bad` for `SAP-` (`apps/web/src/features/packs/ImportarCodigo.tsx:16-19`).
- `codigoDaIssue` uses `\b` and pulls `SA-defg` out of a `SAP-` (`scripts/comunidade.mjs:25`); the fix belongs to `shared-profiles.md` R7, and the reading in R7 here does not depend on it.
- The query and the filter only look at `pack` (`scripts/comunidade.mjs:123`, `.github/workflows/comunidade.yml:26`), and `data/comunidade.json` has no `perfis`.
- The catalog has no `tok`: the cost shows "sem estimativa" until `planned/advisor.md` R18 lands; only `ctx` exists, in 81 of the 144 items.
- `dados` and `escrita` have few items: in today's categories only `docs` (3 items: `anthropic-skills`, `anythingllm`, `graphify`) and `local`; curation picks the items before PR 1.
- suspected: GitHub reactions get inflated by new accounts and count the author's own; R15 only warns that it does not prove use, and the number has no minimum account age.
- Depends on a public repository with issues, like the pack showcase (`operations/community-showcase.md`).
- Outside this spec: taking the curated profiles to the public catalog, so the terminal and the window list them (`perfil importar <id>`); the profiles screen in the manager and the `specialist-agent://` link to import, which follow the window confirmation (`profiles-screen` R19 to R22; no owning spec yet).
- Outside this spec: "funcionou?" on curated profiles; profiles for Cursor and Codex (`shared-profiles.md` R14); counting how many times a profile was imported, which would need the optional count of `planned/install-ranking.md`.
