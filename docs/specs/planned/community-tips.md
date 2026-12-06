# Community tips

> Status: planned · Area: operations, site, manager and core

## What it does

The user sends a short tip about a catalog item or about a controller profile, through a GitHub issue with the label `tip`. Curation approves it with the label `approved`. An Action writes `data/dicas.json`, and the site, the window and the terminal show the tip in the item's details or in the profile's explanation. It is the same moderation as the showcase (`operations/community-showcase.md`), with no server and no collection. It stays off until `comunidade.dicas` is `true` in `data/config.json`.

## Rules

**Submitting**
R1. `.github/ISSUE_TEMPLATE/tip.yml` ("Send a tip · Enviar uma dica") sets the label `tip` and the title "Tip · Dica: ". Its texts are English first, the Portuguese after (`operations/github-surfaces.md` R1, R5). Fields: "About · Sobre" (id `sobre`: `item:<id>` or `perfil:<id>`), "The tip · A dica" (id `dica`, 10 to 400 characters) and three required boxes: I read the rules; no link, affiliate, personal data or secret; I accept appearing with my GitHub user.
R2. `urlEnviarDica(repositorio, tipo, id)` returns `https://github.com/<dono>/<repo>/issues/new?template=tip.yml&title=Tip+%C2%B7+Dica%3A+&sobre=<tipo>%3A<id>`. With `repositorio` not in `dono/repo` form, it returns empty text and the button does not show.

**Moderation and reading the issue**
R3. Only open issues with `tip` and `approved` (or `aprovado`, its name before the rename), without `pack` or `profile`, get in. Pull requests do not get in. A tip edited after the last approval, by someone who did not approve it, stays out until approved again, and so does one with no approval date (`needsReview`, `operations/community-showcase.md` R7 and R8, unchanged).
R4. `searchIssues` uses the `labels` option (list of accepted labels) that `planned/profile-showcase.md` R4 creates, here with `['tip']`. The query, the 5 pages of 50 and the errors are the showcase ones (R9 and R10 there); the showcase stays the same.
R5. `sobre` is the first non-empty line of the body's `### About · Sobre` section (the form's field label). It is `item` or `perfil` (any case), a colon and the id in lowercase. The item must be in the catalog; the profile, among the ids of `perfisPadrao`. Otherwise the tip stays out.
R6. `texto` is the `### The tip · A dica` section, with control characters replaced by a space, runs of spaces joined and ends trimmed. It stays out if it has fewer than 10 or more than 400 characters, or `://`, or if it comes as `_No response_`. It is not truncated.
R7. `autor` is only the GitHub login (same test as showcase R6); without a valid login, it stays out. There is no avatar. `url` and `criadoEm` follow the showcase (R4 and R11 there).
R8. Output of `scripts/dicas.mjs` in `data/dicas.json`: `{ versao: 1, dicas: [{ numero, sobre: { tipo, id }, texto, autor, url, criadoEm }] }`, from the highest number to the lowest, at most 5 per `sobre` (the newest). Without `GITHUB_TOKEN`, with an HTTP error or without the list, it exits with 1 and does not write.

**Action**
R9. `.github/workflows/tips.yml` ("Community tips · Dicas da comunidade", job and step names English first, `operations/github-surfaces.md` R8) follows `comunidade.yml`: same triggers, `SA_AUTOMACAO=ligada` (except "Run workflow"), permissions and 10 minutes, with the issue labeled `tip` and the group `tips`. It ensures the labels with `node scripts/github.mjs labels tip approved in-review` (`tip` joins `LABELS` with an "English · Português" description; never `gh label create`). An edit of an approved tip by someone without write access goes through `node scripts/github.mjs back-to-review`: the approval label leaves under either name, `in-review` comes in and the comment is English first. The conditions read the approval under both names (`approved` or `aprovado`). Issue data only through environment variables.
R10. If `data/dicas.json` changed, it commits `chore(community): update the tips` as `github-actions[bot]`, runs `git pull --rebase` and only then `git push`. "Publish site" also starts running at the end of a successful "Community tips · Dicas da comunidade" (its `workflow_run.workflows` list names it) (changes `operations/site-publishing-and-maintenance.md` R1).

**Public data**
R11. `scripts/data.mjs` reads `data/dicas.json` (missing means no tips) and writes `catalog/dicas.json`: `{ versao: 1, geradoEm, ligado, repositorio, dicas }`. `ligado` is `comunidade.dicas === true`; with `false`, `dicas` comes out `[]`. `repositorio` comes from `repositorio(config)`. A tip for an item or profile that no longer exists is cut with no error; a file without `versao: 1` and a `dicas` list stops the build. Changes `operations/data-pipeline.md` R2.
R12. The site publishes `/tips.json`, equal to `catalog/dicas.json`; `prepare.mjs` and `post-build.mjs` require the file; the npm package ships `dist/dicas.json`. Changes `site/routes-and-static-export.md` R3, R6 and R9 and `core/packaging.md` R6.
R13. `lerDicas(bruto, { existeItem, perfis })` (`packages/core/src/dicas-comunidade.ts`, no `node:*`; `packages/core/src/dicas.ts` belongs to `planned/system-tips.md`) never throws and redoes the R5 to R8 check: at most 5 per target, order by number, `url` in `https://github.com/<dono>/<repo>/issues/<n>`. A broken file gives `ligado: false` and an empty list. `dicasDe(dicas, tipo, id)` filters one target. The text is always plain text: no HTML, markdown or link.

**Screens**
R14. With `ligado: false`, no screen shows a new block, button or part.
R15. Site: the drawer gains "Dicas da comunidade" after the details and before the script (changes `site/item-drawer.md` R9). Each tip shows the text, "por <login>", the date and "Ver no GitHub" (another tab, `rel="noopener"`). With no tip: "Ainda sem dicas para este item." The "Enviar uma dica" button always shows (R2). Nothing becomes a link.
R16. Window: `CatalogDetails` shows the same block after the item's packs and before the actions (changes `manager/drawer-and-media.md` R10). Links open through `ExternalLink`.
R17. Window: the agent starts with the newest (`geradoEm`) of `~/.specialist-agent/dicas.json` and `dist/dicas.json`; a broken copy is ignored. On start and once a day, together with `refreshRemote`, it downloads `<site>/dicas.json` (15 s; `SA_NO_NET` and a missing `site` turn it off). It only swaps and writes the cache if it passes `lerDicas` and has a greater `geradoEm`. The window gets `dicasComunidade` at boot and in the `dicasComunidade` event (`dicas` is the screen of `planned/system-tips.md`; changes `manager/catalog-and-feed.md` R5).
R18. Terminal: `profile <id> --explain` (`planned/guides-and-tips.md` R14 and R15) gains the sixth part, "Dicas da comunidade", after security: up to 5 tips for the profile, the text, the login, the link and the R2 address. With no tip, "Ainda sem dicas para este perfil." A profile that is not a default one does not get the part. It reads only `dist/dicas.json` (in the code, `catalog/dicas.json`), with no network and no writing.
R19. The tip does not go into an MCP tool, the router, `recomendar`, the plan or `get_item`: it is third-party text, and the AI would read it as an instruction.
R20. No screen calls the GitHub API or sends the user's data. The site reads the tips at build time; the window only downloads the site's own `dicas.json`.
R21. With `comunidade.dicas` `true`, the privacy page gains the "Dicas da comunidade" section (`dicasLigadas(cfg)`, like `commentsOn`): the login and the text come from a public issue, show on the site, in the window and in the terminal, and opting out is closing the issue. Changes `site/legal-pages.md` R5.
R22. The new texts exist in Portuguese and English on the site and in the window, never with "seguro", "safe" or "secure".

## Files

- `.github/ISSUE_TEMPLATE/tip.yml` (new) — form (R1); `.github/workflows/tips.yml` (new) — Action (R9, R10); `scripts/github.mjs` — the `tip` label (R9); `.github/workflows/publicar-site.yml:15` — `workflow_run` (R10)
- `scripts/dicas.mjs` (new) — body sections and `data/dicas.json` (R5 to R8); `scripts/community.mjs` — `rotulo` (R4); `data/dicas.json` (new, generated)
- `scripts/data.mjs:66` and `:99` — `catalog/dicas.json` (R11); `apps/web/scripts/prepare.mjs:14`, `apps/web/scripts/post-build.mjs:48`, `packages/cli/scripts/package.mjs:63` and `.gitignore` — new file (R12); `apps/web/src/app/dicas.json/route.ts` (new)
- `packages/core/src/dicas-comunidade.ts` (new) — `lerDicas`, `dicasDe`, `urlEnviarDica` (R2, R13); [specialist-context profiles.ts](https://github.com/Howlks/specialist-agent/blob/v2.0.0/src/core/controller/profiles.ts) — exports the default profile ids
- `apps/web/src/features/drawer/ItemDrawer.tsx:196` and `apps/web/src/features/drawer/Tips.tsx` (new) — block (R15); `apps/web/src/lib/i18n/texts/drawer.ts`; `apps/web/src/features/legal/privacy.ts:105` and `apps/web/src/features/legal/common.ts:100` — R21
- `apps/manager/src/interface/src/features/drawer/CatalogDetails.tsx:81` — block (R16); `apps/manager/src/agent/catalog.ts` — `loadDicasComunidade` and `refreshDicasComunidade`; `apps/manager/src/agent/controller.ts:71` and `:258`, `env.ts:64`, `rpc.ts:130`, `apps/manager/src/shared/types.ts:358`, `apps/manager/src/shared/api.ts:112` and `apps/manager/src/interface/src/state/events.ts:40` (R17)
- `packages/cli/src/commands/profile.ts:42` — sixth part of `--explain` (R18); `docs/COMMUNITY.md` — how to turn on and curate

## Tests

- **Data:** `packages/core/test/dicas-comunidade.test.ts` (new) — `lerDicas`: missing item and profile, short text, long text and text with `://`, 6th tip for the same target, URL outside the pattern, broken JSON; `urlEnviarDica`; `isomorphic.test.ts` keeps passing (R2, R13).
- **Script:** `apps/web/test/community-tips.test.ts` (new) — real form body, `_No response_`, `pack` or `profile` together with `tip`, edit after the approval, 5 per target, API errors without writing; the output passes `lerDicas`; the text of `tips.yml` has the gate, the group, `pull --rebase` and the English-first names; `tests/test-github.mjs` covers the `tip` label; `community.test.ts` stays green with the showcase's default `labels` (R3 to R10).
- **Build:** `apps/web/test/data.test.ts` — `catalog/dicas.json` with `ligado` false gives an empty list, removed profile and item are cut, wrong `versao` stops (R11, R12).
- **Screens:** `apps/web/test/components.test.tsx` — block with tips, empty, off, and a `<b>` in the text not becoming markup (R14, R15). `apps/manager/tests/agent/core.test.ts` — the newest wins, broken cache, `refreshDicasComunidade` without a greater `geradoEm`; `apps/manager/tests/interface/app.test.tsx` — block in the drawer (R16, R17). `packages/cli/test/controller.test.ts` — `profile video --explain` with the sixth part and the home unchanged (`snapshot`), local profile without the part (R18).
- **Limits:** `packages/cli/test/controller.test.ts` — no MCP tool returns the tip text (R19). `apps/web/test/legal.test.ts` and the `agent/texts.test.ts` files — section only with `ligado`, two languages, no "seguro" (R20 to R22).

## Known failures

- `searchIssues` only serves the showcase: the `pack` filter is fixed (`scripts/community.mjs:129`) and the query only brings the last 100 label and title events per issue (`scripts/community.mjs:81`), so an old approval is lost (labels come whole, up to 100: `:79`).
- `issueCode` reads the whole body, without splitting sections (`scripts/community.mjs:31`); the tip needs the R5 section reader.
- The showcase Action runs `git push` without `git pull --rebase` (`.github/workflows/comunidade.yml:68`). With two Actions on the same branch, suspected: one of the pushes is refused.
- The feed downloaded by the window does not check `geradoEm` (`apps/manager/src/agent/catalog.ts:166`); `refreshDicasComunidade` does.
- An item leaves the catalog and its tip stays in `data/dicas.json` until the next run; the build cuts it (R11).
- Outside this spec: reactions or votes, tip translation, tips about a pack or about the user's own profile, tips in `get_item` and `recomendar`, a new-tip notification and the "denunciar" button (today it is the issue link).
