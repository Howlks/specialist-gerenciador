# Community tips

> Status: planned · Area: operations, site, manager and core

## What it does

The user sends a short tip about a catalog item or about a controller profile, through a GitHub issue with the label `dica`. Curation approves it with the label `aprovado`. An Action writes `data/dicas.json`, and the site, the window and the terminal show the tip in the item's details or in the profile's explanation. It is the same moderation as the showcase (`operations/community-showcase.md`), with no server and no collection. It stays off until `comunidade.dicas` is `true` in `data/config.json`.

## Rules

**Submitting**
R1. `.github/ISSUE_TEMPLATE/dica.yml` ("Enviar uma dica") sets the label `dica` and the title "Dica: ". Fields: "Sobre" (`item:<id>` or `perfil:<id>`), "A dica" (10 to 400 characters) and three required boxes: I read the rules; no link, affiliate, personal data or secret; I accept appearing with my GitHub user.
R2. `urlEnviarDica(repositorio, tipo, id)` returns `https://github.com/<dono>/<repo>/issues/new?template=dica.yml&title=Dica%3A+&sobre=<tipo>%3A<id>`. With `repositorio` not in `dono/repo` form, it returns empty text and the button does not show.

**Moderation and reading the issue**
R3. Only open issues with `dica` and `aprovado`, without `pack` or `perfil`, get in. Pull requests do not get in. A tip edited after the last `aprovado`, by someone who did not approve it, stays out until approved again, and so does one with no approval date (`precisaRevisar`, `operations/community-showcase.md` R7 and R8, unchanged).
R4. `buscarIssues` uses the `rotulos` option (list of accepted labels) that `planned/profile-showcase.md` R4 creates, here with `['dica']`. The query, the 5 pages of 50 and the errors are the showcase ones (R9 and R10 there); the showcase stays the same.
R5. `sobre` is the first non-empty line of the body's `### Sobre` section. It is `item` or `perfil` (any case), a colon and the id in lowercase. The item must be in the catalog; the profile, among the ids of `perfisPadrao`. Otherwise the tip stays out.
R6. `texto` is the `### A dica` section, with control characters replaced by a space, runs of spaces joined and ends trimmed. It stays out if it has fewer than 10 or more than 400 characters, or `://`, or if it comes as `_No response_`. It is not truncated.
R7. `autor` is only the GitHub login (same test as showcase R6); without a valid login, it stays out. There is no avatar. `url` and `criadoEm` follow the showcase (R4 and R11 there).
R8. Output of `scripts/dicas.mjs` in `data/dicas.json`: `{ versao: 1, dicas: [{ numero, sobre: { tipo, id }, texto, autor, url, criadoEm }] }`, from the highest number to the lowest, at most 5 per `sobre` (the newest). Without `GITHUB_TOKEN`, with an HTTP error or without the list, it exits with 1 and does not write.

**Action**
R9. `.github/workflows/dicas.yml` ("Dicas da comunidade") follows `comunidade.yml`: same triggers, `SA_AUTOMACAO=ligada` (except "Run workflow"), permissions and 10 minutes, with the issue labeled `dica` and the group `dicas`. It creates or forces `dica`, `aprovado` and `em-analise`. An edit of an approved tip by someone without write access removes `aprovado`, adds `em-analise` and comments in Portuguese and English. Issue data only through environment variables.
R10. If `data/dicas.json` changed, it commits `chore(comunidade): atualiza as dicas` as `github-actions[bot]`, runs `git pull --rebase` and only then `git push`. "Publicar o site" also starts running at the end of a successful "Dicas da comunidade" (changes `operations/site-publishing-and-maintenance.md` R1).

**Public data**
R11. `scripts/dados.mjs` reads `data/dicas.json` (missing means no tips) and writes `catalog/dicas.json`: `{ versao: 1, geradoEm, ligado, repositorio, dicas }`. `ligado` is `comunidade.dicas === true`; with `false`, `dicas` comes out `[]`. `repositorio` comes from `repositorio(config)`. A tip for an item or profile that no longer exists is cut with no error; a file without `versao: 1` and a `dicas` list stops the build. Changes `operations/data-pipeline.md` R2.
R12. The site publishes `/dicas.json`, equal to `catalog/dicas.json`; `preparar.mjs` and `pos-build.mjs` require the file; the npm package ships `dist/dicas.json`. Changes `site/routes-and-static-export.md` R3, R6 and R9 and `core/packaging.md` R6.
R13. `lerDicas(bruto, { existeItem, perfis })` (`packages/core/src/dicas-comunidade.ts`, no `node:*`; `packages/core/src/dicas.ts` belongs to `planned/system-tips.md`) never throws and redoes the R5 to R8 check: at most 5 per target, order by number, `url` in `https://github.com/<dono>/<repo>/issues/<n>`. A broken file gives `ligado: false` and an empty list. `dicasDe(dicas, tipo, id)` filters one target. The text is always plain text: no HTML, markdown or link.

**Screens**
R14. With `ligado: false`, no screen shows a new block, button or part.
R15. Site: the drawer gains "Dicas da comunidade" after the details and before the script (changes `site/item-drawer.md` R6). Each tip shows the text, "por <login>", the date and "Ver no GitHub" (another tab, `rel="noopener"`). With no tip: "Ainda sem dicas para este item." The "Enviar uma dica" button always shows (R2). Nothing becomes a link.
R16. Window: `CatalogDetails` shows the same block after the item's packs and before the actions (changes `manager/drawer-and-media.md` R10). Links open through `ExternalLink`.
R17. Window: the agent starts with the newest (`geradoEm`) of `~/.specialist-agent/dicas.json` and `dist/dicas.json`; a broken copy is ignored. On start and once a day, together with `refreshRemote`, it downloads `<site>/dicas.json` (15 s; `SA_NO_NET` and a missing `site` turn it off). It only swaps and writes the cache if it passes `lerDicas` and has a greater `geradoEm`. The window gets `dicasComunidade` at boot and in the `dicasComunidade` event (`dicas` is the screen of `planned/system-tips.md`; changes `manager/catalog-and-feed.md` R5).
R18. Terminal: `perfil <id> --explicar` (`planned/guides-and-tips.md` R14 and R15) gains the sixth part, "Dicas da comunidade", after security: up to 5 tips for the profile, the text, the login, the link and the R2 address. With no tip, "Ainda sem dicas para este perfil." A profile that is not a default one does not get the part. It reads only `dist/dicas.json` (in the code, `catalog/dicas.json`), with no network and no writing.
R19. The tip does not go into an MCP tool, the router, `recomendar`, the plan or `get_item`: it is third-party text, and the AI would read it as an instruction.
R20. No screen calls the GitHub API or sends the user's data. The site reads the tips at build time; the window only downloads the site's own `dicas.json`.
R21. With `comunidade.dicas` `true`, the privacy page gains the "Dicas da comunidade" section (`dicasLigadas(cfg)`, like `comentariosLigados`): the login and the text come from a public issue, show on the site, in the window and in the terminal, and opting out is closing the issue. Changes `site/legal-pages.md` R5.
R22. The new texts exist in Portuguese and English on the site and in the window, never with "seguro", "safe" or "secure".

## Files

- `.github/ISSUE_TEMPLATE/dica.yml` (new) — form (R1); `.github/workflows/dicas.yml` (new) — Action (R9, R10); `.github/workflows/publicar-site.yml:13` — `workflow_run` (R10)
- `scripts/dicas.mjs` (new) — body sections and `data/dicas.json` (R5 to R8); `scripts/comunidade.mjs` — `rotulo` (R4); `data/dicas.json` (new, generated)
- `scripts/dados.mjs:37` and `:47` — `catalog/dicas.json` (R11); `apps/web/scripts/preparar.mjs:14`, `apps/web/scripts/pos-build.mjs:32`, `packages/cli/scripts/empacotar.mjs:60` and `.gitignore` — new file (R12); `apps/web/src/app/dicas.json/route.ts` (new)
- `packages/core/src/dicas-comunidade.ts` (new) — `lerDicas`, `dicasDe`, `urlEnviarDica` (R2, R13); `packages/core/src/controlador/perfis.ts:16` — exports the default profile ids
- `apps/web/src/features/gaveta/GavetaItem.tsx:92` and `apps/web/src/features/gaveta/Dicas.tsx` (new) — block (R15); `apps/web/src/lib/i18n/textos/gaveta.ts`; `apps/web/src/features/legal/privacidade.ts:94` and `apps/web/src/features/legal/comum.ts:61` — R21
- `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:80` — block (R16); `apps/gerenciador/src/agente/catalog.ts` — `loadDicasComunidade` and `refreshDicasComunidade`; `apps/gerenciador/src/agente/controller.ts:66` and `:251`, `env.ts:61`, `rpc.ts:125`, `apps/gerenciador/src/shared/types.ts:349`, `apps/gerenciador/src/shared/api.ts:104` and `apps/gerenciador/src/interface/src/state/events.ts:40` (R17)
- `packages/cli/src/commands/perfil.ts:36` — sixth part of `--explicar` (R18); `docs/COMMUNITY.md` — how to turn on and curate

## Tests

- **Data:** `packages/core/test/dicas-comunidade.test.ts` (new) — `lerDicas`: missing item and profile, short text, long text and text with `://`, 6th tip for the same target, URL outside the pattern, broken JSON; `urlEnviarDica`; `isomorfico.test.ts` keeps passing (R2, R13).
- **Script:** `apps/web/test/dicas-comunidade.test.ts` (new) — real form body, `_No response_`, `pack` or `perfil` together with `dica`, edit after `aprovado`, 5 per target, API errors without writing; the output passes `lerDicas`; the text of `dicas.yml` has the gate, the group and `pull --rebase`; `comunidade.test.ts` stays green with the showcase's default `rotulos` (R3 to R10).
- **Build:** `apps/web/test/dados.test.ts` — `catalog/dicas.json` with `ligado` false gives an empty list, removed profile and item are cut, wrong `versao` stops (R11, R12).
- **Screens:** `apps/web/test/componentes.test.tsx` — block with tips, empty, off, and a `<b>` in the text not becoming markup (R14, R15). `apps/gerenciador/tests/agente/core.test.ts` — the newest wins, broken cache, `refreshDicasComunidade` without a greater `geradoEm`; `apps/gerenciador/tests/interface/app.test.tsx` — block in the drawer (R16, R17). `packages/cli/test/controlador.test.ts` — `perfil video --explicar` with the sixth part and the home unchanged (`fotografar`), local profile without the part (R18).
- **Limits:** `packages/cli/test/controlador.test.ts` — no MCP tool returns the tip text (R19). `apps/web/test/legal.test.ts` and the `textos.test.ts` files — section only with `ligado`, two languages, no "seguro" (R20 to R22).

## Known failures

- `buscarIssues` only serves the showcase: the `pack` filter is fixed (`scripts/comunidade.mjs:123`) and the query only brings 20 labels and 100 events per issue (`scripts/comunidade.mjs:73`, `:75`). A tip with the label after the 20th goes missing, and an old approval is lost.
- `codigoDaIssue` reads the whole body, without splitting sections (`scripts/comunidade.mjs:25`); the tip needs the R5 section reader.
- The showcase Action runs `git push` without `git pull --rebase` (`.github/workflows/comunidade.yml:67`). With two Actions on the same branch, suspected: one of the pushes is refused.
- With the repository private, the form asks for a sign-in with access, and no tip arrives (`data/config.json:40`). That is why `comunidade.dicas` starts off.
- The feed downloaded by the window does not check `geradoEm` (`apps/gerenciador/src/agente/catalog.ts:154`); `refreshDicasComunidade` does.
- An item leaves the catalog and its tip stays in `data/dicas.json` until the next run; the build cuts it (R11).
- Outside this spec: reactions or votes, tip translation, tips about a pack or about the user's own profile, tips in `get_item` and `recomendar`, a new-tip notification and the "denunciar" button (today it is the issue link).
