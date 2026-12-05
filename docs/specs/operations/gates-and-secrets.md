# Gates, variables and secrets

> Status: partial · Area: operations

## What it does

Gathers the switches that turn automation on or off and the names of the secrets the workflows use. No secret value appears here or in the repository.

## Rules

**Repository variables** (Settings > Secrets and variables > Actions > Variables)
R1. `SA_AUTOMACAO=ligada` allows the automatic run of: "Lançar versão" (push to `main` and `v3`), "Publicar o site" (push to `main` and `v3`, end of another workflow), "Atualizar catálogo" (schedule), "Vitrine da comunidade" (schedule and issues), "Descobrir projetos" (schedule) and the `varrer` job of "Segurança do catálogo" (schedule only), which writes and runs `git push`.
R2. Without `SA_AUTOMACAO`, these workflows only run through "Run workflow".
R3. `SA_NPM=ligado` allows the `npm` job of "Lançar versão". Without it, the version goes out in the Release and on the site, not on npm.
R4. "Validar", "Testar a instalação" and the `conferir` job of "Segurança do catálogo" (on pull requests) have no gate and do not write to the repository.
R5. Order to turn on: switch the npm trusted publishing to `Howlks/specialist-gerenciador` + `lancar-versao.yml`, create `SA_NPM` (both done); with the repository public, Pages on and `specialistagent.com.br` as this repository's custom domain (all done, the domain on 2026-12-03; `docs/PUBLISHING.md`, "Move the domain"), create `SA_AUTOMACAO` (still missing).

**Secrets**
R6. `GITHUB_TOKEN` (automatic): used by every workflow that writes or reads the API.
R7. `SA_GOOGLE_DESKTOP_SECRET` (optional): secret of the Google installed app, read only in the package build. Without it or without `conta.googleClientIdDesktop`, the agent's account stays hidden.
R8. npm uses no secret: publishing is through OIDC.

**Runtime environment variables**
R9. `SPECIALIST_CATALOG_URL`: https address the terminal downloads the catalog from with `--update`.
R10. `SPECIALIST_PRO_REPO` (format `dono/repositorio`), `SPECIALIST_PRO_URL` (`https:` only, like the catalog; any other scheme is ignored): repository and page of Pro.
R11. `SA_HOME`: changes the agent's home folder. `SA_SEM_INSTALAR`: runs the agent from the package, without copying. The Pro folder is always at `~/.specialist-agent/pro`.
R12. `SA_NO_NET`: turns off the agent's network and skips the registry and OSV check of `scripts/security.mjs`; the install CI runs with it on. `MANUTENCAO=1`: applies maintenance mode (with `ligada: true` in `data/manutencao.json`); the build step of "Publicar o site" sets it, and so does a local publish by hand.
R13. Installers: `SA_SITE`, `SA_PACOTE`, `SA_SEM_INICIO`, `SA_SEM_ABRIR`. `SA_NODE_PROPRIO` is no longer read: the installers always use their own Node (`site/installers.md` R3).
R14. `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `ENABLE_TOOL_SEARCH`: read by the context controller, the same way the AIs themselves read them.

**Configuration that hides a feature** (`data/config.json`)
R15. An empty field hides the feature: support (`apoio.githubSponsors`, `apoio.pix.chave` and `apoio.outros`, all three empty), `afiliados`, `comunidade.giscus` (hidden if one of the four fields is missing), the account on the site (`conta.googleClientIdWeb`) and the "Ajuda" tab of the pack pages (`help.url`, only with an https address, `site/pack-page.md` R7).
R16. `pro.ligado: false` keeps Pro closed even with Sponsors filled in.

**More gates, secrets and configuration**
R17. "Publicar o site" after "Atualizar catálogo" or "Vitrine da comunidade" (`workflow_run` event) only runs with `SA_AUTOMACAO` and with the other workflow in `success`: running those two by hand does not publish the site without the gate. When called by "Lançar versão", it inherits the caller's event.
R18. "Run workflow" of "Lançar versão" with the `npm` field filled in skips the `versao` and `lancar` jobs and runs only `npm`, which still requires `SA_NPM`.
R19. "Segurança do código" (CodeQL and Scorecard) does not use `SA_AUTOMACAO`: the gate is the repository being public. It runs on push and pull request on `v3`, on the schedule and through "Run workflow"; Scorecard does not run on pull requests and publishes the score externally (`publish_results: true`).
R20. `cursos.supabaseUrl` and `cursos.supabaseAnonKey` live in `data/config.json`. The build stops if the key is the `service_role` one (`sb_secret_...` or the `service_role` role). The site does not take these fields to the browser.
R21. Analytics only turns on with `analyticsToken` filled in and `analytics` with a name that contains "cloudflare".
R22. Courses: in the agent, the link only appears with `cursos.mostrar === true`; on the site, the student area only exists with `cursos.supabaseUrl` filled in.
R23. An empty or invalid `comunidade.repositorio` hides nothing: it falls back to `Howlks/specialist-gerenciador`.

**Protected environments**
R24. In "Lançar versão", the `lancar` job (version commit, tag and Release) runs in the GitHub environment `lancar` and the `npm` job in the environment `npm`. GitHub creates them on the first run with no rule; the owner limited each one to the `v3` and `main` branches (the release triggers on a push to either, R7 of `operations/versioning-and-release.md`) and added himself as required reviewer (`docs/PUBLISHING.md`, "Set up once"), so a changed workflow cannot release or publish without approval. The npm trusted publisher may name the environment `npm`. The other writing jobs (site, catalog, showcase, discovery, security scan) stay on the `SA_AUTOMACAO` variable while the owner is the only one with write access.

## Files

- `.github/workflows/*.yml` — condition `vars.SA_AUTOMACAO == 'ligada'` in the R1 jobs (`seguranca.yml:43` only on the schedule)
- `.github/workflows/lancar-versao.yml:44,203` — gate of the `versao` job and condition `vars.SA_NPM == 'ligado'`
- `.github/workflows/publicar-site.yml:33` — gate and `workflow_run`; `codigo.yml:19,36` — gate by visibility
- `packages/cli/src/pro/repo.ts`, `owner.ts` — Pro; `apps/web/src/lib/config.ts:50-86` — what the site reads and hides
- `scripts/feed-app.mjs:22-40`, `scripts/courses.mjs:99-109` — agent feed and course check
- `data/config.json` — public configuration; `docs/PUBLISHING.md` — how to turn it on

## Tests

- `packages/core/test/core.test.ts:336-363` — `SPECIALIST_CATALOG_URL` and http refused (R9)
- `packages/cli/test/cli.test.ts:51-59` — `pro.ligado`, `SPECIALIST_PRO_REPO`, `SPECIALIST_PRO_URL` (R10, R16)
- The `specialist-context` library's `test/core/controller-adapters.test.ts` reads `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and `ENABLE_TOOL_SEARCH`; `packages/cli/test/controller.test.ts:26` — the manager's terminal tests clear `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and `ENABLE_TOOL_SEARCH` (R14)
- `apps/web/test/data.test.ts:93-94,121-128`, `components.test.tsx:83-128` — `service_role` refused, support and giscus (R15, R20)
- `apps/web/test/export.test.ts:104` — the generated site does not carry `supabaseAnonKey` (R20)
- The workflows (R1 to R5, R17 to R19) have no test.

## Known failures

- `SA_NPM` exists, `SA_AUTOMACAO` does not: nothing releases or publishes on its own, and "Lançar versão" (with its `npm` job) only runs through "Run workflow".
- Leftovers from v2 that no v3 workflow uses: `APP_ID`, `APP_PRIVATE_KEY`, `NPM_TOKEN`, `VITEPRESS_GA_ID`. They should be deleted.
