# Gates, variables and secrets

> Status: partial · Area: operations

## What it does

Gathers the switches that turn automation on or off and the names of the secrets the workflows use. No secret value appears here or in the repository.

## Rules

**Repository variables** (Settings > Secrets and variables > Actions > Variables)
R1. `SA_AUTOMACAO=ligada` allows the automatic run of: "Release" (push to `main` and `v3`), "Publish site" (push to `main` and `v3`, end of another workflow), "Update catalog" (schedule), "Community showcase" (schedule and issues), "Author claim · Pedido de autoria" (issues, `operations/author-claim.md` R10), "Project reading · Leitura do projeto" (issues, `operations/submit-by-url.md` R15), "Submission received · Envio recebido" (issues, `operations/github-surfaces.md` R11), "Discover projects" (schedule), "Numbers dashboard · Painel de números" (schedule, `operations/numbers-dashboard.md` R8), "Weekly newsletter · Newsletter semanal" (schedule, `operations/weekly-newsletter.md` R8), "Ecosystem report · Relatório do ecossistema" (schedule, `operations/ecosystem-report.md` R10), "Repository health · Saúde do repositório" (schedule, `operations/health-report.md` R10), the `suggest` job of "Suggest videos" (schedule, which also needs `SA_VIDEOS`, R3a), "Sync labels" (push that changes `scripts/github.mjs`, `operations/github-surfaces.md` R2) and the `varrer` job of "Catalog security" (schedule only), which writes and runs `git push`.
R2. Without `SA_AUTOMACAO`, these workflows only run through "Run workflow".
R3. `SA_NPM=ligado` allows the `npm` job of "Release". Without it, the version goes out in the Release and on the site, not on npm.
R3a. `SA_VIDEOS=ligado` (set on 2026-12-05), together with `SA_AUTOMACAO`, allows the weekly `suggest` job of "Suggest videos" (`operations/video-suggestions.md` R2). "Run workflow" runs it without either.
R4. "Validate", "Install test" and the `conferir` job of "Catalog security" (on pull requests) have no gate and do not write to the repository.
R4a. The `cleanup` job of "Suggest videos" has no gate on purpose and runs on every schedule tick (its own daily cron and the weekly one) and first on "Run workflow": it only deletes the robot's own marked comments older than 28 days on the issues with the label `videos`, so each is gone by day 29 (YouTube API data is kept at most 30 days, `operations/video-suggestions.md` R17), with `GITHUB_TOKEN` only, and writes nothing to the repository. It is one of the two jobs with `issues: write` that run on their own without `SA_AUTOMACAO` (R4b).
R4b. The `watch` job of "Robot watch" has no gate on purpose: with the gate off a robot started by hand can still fail, and the failure must be seen. It opens, comments on and closes only the issue of the failing workflow, creates or updates its `robot` label, and reads the jobs of a run (`actions: read`), with `GITHUB_TOKEN` only, and writes nothing to the repository (`operations/method-gates.md` R23).
R5. Order to turn on: switch the npm trusted publishing to `Howlks/specialist-gerenciador` + `lancar-versao.yml`, create `SA_NPM` (both done); with the repository public, Pages on and `specialistagent.com.br` as this repository's custom domain (all done, the domain on 2026-12-03; `docs/PUBLISHING.md`, "Move the domain"), create `SA_AUTOMACAO` (done on 2026-12-09).
R5a. `SA_GOOGLE_PICKER_KEY` (optional): the browser key of the Google Picker for the Drive share (`site/drive-share.md` R1). It is not a secret, since it reaches the browser, but it never goes into the repository; the owner restricts it in Google Cloud by website (`https://specialistagent.com.br/*` and `https://docs.google.com/*`) and by API (Google Picker API only). Only the "Gerar os dados e o site" step of "Publish site" reads it. Empty, or with `account.googlePickerAppId` empty in `data/config.json`, the Drive share stays hidden.

**Secrets**
R6. `GITHUB_TOKEN` (automatic): used by every workflow that writes or reads the API.
R7. `SA_GOOGLE_DESKTOP_SECRET` (optional): secret of the Google installed app, read only in the package build. Without it or without `account.googleClientIdDesktop`, the agent's account stays hidden.
R8. npm uses no secret: publishing is through OIDC.
R8a. `SA_YOUTUBE_API_KEY` (set on 2026-12-05): a YouTube Data API v3 key restricted to that API, read only in the search step of "Suggest videos", which has no GitHub token (both checkouts use `persist-credentials: false`), and sent only in the `x-goog-api-key` header. Without it the script prints that the suggestions are off and exits with 0 (`operations/video-suggestions.md` R1).

R8b. `SA_DISCORD_WEBHOOK` (optional, not set): the address of the Discord webhook (`operations/discord-notifications.md`), read only in the last step of "Community showcase", of the `lancar` job of "Release" and of "Publish site". Without it, the step says Discord is off and ends with 0.

**Runtime environment variables**
R9. `SPECIALIST_CATALOG_URL`: https address the terminal downloads the catalog from with `--update`.
R10. `SPECIALIST_PRO_REPO` (format `dono/repositorio`), `SPECIALIST_PRO_URL` (`https:` only, like the catalog; any other scheme is ignored): repository and page of Pro.
R11. `SA_HOME`: changes the agent's home folder. `SA_NO_INSTALL`: runs the agent from the package, without copying. The Pro folder is always at `~/.specialist-agent/pro`.
R12. `SA_NO_NET`: turns off the agent's network and skips the registry and OSV check of `scripts/security.mjs`; the install CI runs with it on. `MANUTENCAO=1`: applies maintenance mode (with `enabled: true` in `data/maintenance.json`); the build step of "Publish site" sets it, and so does a local publish by hand.
R13. Installers: `SA_SITE`, `SA_PACKAGE`, `SA_NO_START`, `SA_NO_OPEN`. `SA_NODE_PROPRIO` is no longer read: the installers always use their own Node (`site/installers.md` R3).
R14. `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `ENABLE_TOOL_SEARCH`: read by the context controller, the same way the AIs themselves read them.

**Configuration that hides a feature** (`data/config.json`)
R15. An empty field hides the feature: support (`funding.githubSponsors`, `funding.pix.key` and `funding.others`, all three empty), the `affiliateId` of a program in `data/affiliates.json` (the affiliate link; the product may stay as a plain link, `site/recommended.md` R3), `community.giscus` (hidden if one of the four fields is missing), the account on the site (`account.googleClientIdWeb`) and the "Ajuda" tab of the pack pages (`help.url`, only with an https address, `site/pack-page.md` R7).
R16. `pro.enabled: false` keeps Pro closed even with Sponsors filled in.

**More gates, secrets and configuration**
R17. "Publish site" after "Update catalog", "Community showcase", "Community tips" or "Social links" (`workflow_run` event, which names them by their display names, "Update catalog · Atualizar catálogo", "Community showcase · Vitrine da comunidade", "Community tips · Dicas da comunidade" and "Social links · Links das redes") only runs with `SA_AUTOMACAO` and with the other workflow in `success`: running those by hand does not publish the site without the gate. When called by "Release", it inherits the caller's event.
R18. "Run workflow" of "Release" with the `npm` field filled in skips the `versao` and `lancar` jobs and runs only `npm`, which still requires `SA_NPM`.
R19. "Code security" (CodeQL and Scorecard) does not use `SA_AUTOMACAO`: the gate is the repository being public. It runs on push and pull request on `v3`, on the schedule and through "Run workflow"; Scorecard does not run on pull requests and publishes the score externally (`publish_results: true`).
R20. `courses.supabaseUrl` and `courses.supabaseAnonKey` live in `data/config.json`. The build stops if the key is the `service_role` one (`sb_secret_...` or the `service_role` role). The site does not take these fields to the browser.
R21. Analytics only turns on with `analyticsToken` filled in and `analytics` with a name that contains "cloudflare".
R22. Courses: in the agent, the link only appears with `courses.show === true`; on the site, the student area only exists with `courses.supabaseUrl` filled in.
R23. An empty or invalid `community.repository` hides nothing: it falls back to `Howlks/specialist-gerenciador`.

**Protected environments**
R24. In "Release", the `lancar` job (version commit, tag and Release) runs in the GitHub environment `lancar` and the `npm` job in the environment `npm`. GitHub creates them on the first run with no rule; the owner limited each one to the `v3` and `main` branches (the release triggers on a push to either, R7 of `operations/versioning-and-release.md`) and added himself as required reviewer (`docs/PUBLISHING.md`, "Set up once"), so a changed workflow cannot release or publish without approval. The npm trusted publisher may name the environment `npm`. The other writing jobs (site, catalog, showcase, discovery, security scan) stay on the `SA_AUTOMACAO` variable while the owner is the only one with write access.

**Workflow hygiene**
R25. A bot that pushes to the branch ("Update catalog", "Community showcase", "Author claim · Pedido de autoria", "Numbers dashboard · Painel de números", "Weekly newsletter · Newsletter semanal", "Ecosystem report · Relatório do ecossistema", the `varrer` job of "Catalog security") rebases on it (`git pull --rebase origin <branch>`) before the push and, if the push fails, aborts a stuck rebase, rebases again and tries once more; a second failure fails the step. "Update catalog" ran `npm test` before the rebase, so when the rebase brings in commits it builds the catalog again and runs `scripts/validate.mjs` before the push, adding a new commit if the catalog changed (it never amends, since the rebase may have dropped its own commit). "Release" rebases before its push too, but does not retry: after the pull it checks again that the branch still holds the tested package and stops otherwise (`operations/versioning-and-release.md` R9).
R26. Every workflow declares its `permissions`. A workflow that pushes (`git push` or the Pages deploy) has a `concurrency` group that does not cancel the run in progress. GitHub keeps one waiting run for each group, and takes a workflow's group before it reads the job's condition. So a workflow that an issue or another workflow starts has the group on the job: a run that skips takes no place, and cannot drop the publish, the approval or the claim that waits.
R27. A `run` line never carries a secret, `github.token` or event data (`${{ github.event.* }}`, and `${{ github.head_ref }}`, which the pull request author chooses): they reach the script through `env`. Every `uses:` outside the repository is pinned by a 40-character commit with the version in a comment (`operations/supply-chain.md` R10a).

## Files

- `.github/workflows/*.yml` — condition `vars.SA_AUTOMACAO == 'ligada'` in the R1 jobs (`.github/workflows/seguranca.yml:49` only on the schedule); the rebase and retry before each bot push at `.github/workflows/comunidade.yml:69`, `.github/workflows/tips.yml:70`, `.github/workflows/atualizar-catalogo.yml:63`, `.github/workflows/seguranca.yml:81`, `.github/workflows/numbers.yml:49` and `.github/workflows/newsletter.yml:66` (R25)
- `.github/workflows/lancar-versao.yml:46,289` — gate of the `versao` job and condition `vars.SA_NPM == 'ligado'`
- `.github/workflows/publicar-site.yml:33` — gate and `workflow_run`; `codigo.yml:19,36` — gate by visibility
- `.github/workflows/video-suggestions.yml` — the `suggest` job with `SA_AUTOMACAO` and `SA_VIDEOS` (R1, R3a), the ungated `cleanup` job (R4a) and `SA_YOUTUBE_API_KEY` in the search step's env only (R8a)
- `.github/workflows/robot-watch.yml` — the ungated `watch` job (R4b)
- `.github/workflows/publicar-site.yml:63` — `SA_GOOGLE_PICKER_KEY` passed only to the build step (R5a)
- `packages/cli/src/pro/repo.ts`, `owner.ts` — Pro; `apps/web/src/lib/config.ts:50-86` — what the site reads and hides
- `scripts/feed-app.mjs:24-42`, `scripts/courses.mjs:99-109` — agent feed and course check
- `data/config.json` — public configuration; `docs/PUBLISHING.md` — how to turn it on

## Tests

- `packages/core/test/core.test.ts:336-363` — `SPECIALIST_CATALOG_URL` and http refused (R9)
- `packages/cli/test/cli.test.ts:121-129` — `pro.enabled`, `SPECIALIST_PRO_REPO`, `SPECIALIST_PRO_URL` (R10, R16)
- The `specialist-context` library's `test/core/controller-adapters.test.ts` reads `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and `ENABLE_TOOL_SEARCH`; `packages/cli/test/controller.test.ts:26` — the manager's terminal tests clear `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and `ENABLE_TOOL_SEARCH` (R14)
- `apps/web/test/data.test.ts:95-96,123-130`, `components.test.tsx:85-130` — `service_role` refused, support and giscus (R15, R20)
- `apps/web/test/export.test.ts:104` — the generated site does not carry `supabaseAnonKey` (R20)
- `apps/web/test/drive-share.test.tsx` — the Picker key read only from the build variable, never from `data/config.json`, and the Drive share hidden without it (R5a)
- `tests/test-no-counts.mjs` — R21 stays off, and no code of the app, the site or a server counts installs or use, while the texts promise no telemetry
- `tests/test-workflows.mjs` — reads every workflow as text and evaluates each job condition in three values (true, false, unknown event data): with `SA_AUTOMACAO` unset, every writing job is certainly skipped on push, schedule, issues or another workflow's end (directly or through `needs`), and every job that names the gate runs on "Run workflow" with empty inputs; the workflows with the gate are exactly the R1 list (R1, R2); the jobs without the gate only read (R4), except the named `cleanup` job of "Suggest videos", which runs only the cleanup and has no secret but `GITHUB_TOKEN` (R4a), and the named `watch` job of "Robot watch", which writes issues only (R4b); the `suggest` job needs `SA_VIDEOS` too and `SA_YOUTUBE_API_KEY` reaches only the search step, which has no GitHub token (R3a, R8a); the `npm` gate and the `npm` field skipping `versao` (R3, R18); "Publish site" after the other two only on `success`, with the gate (R17); "Code security" gated by visibility, Scorecard off pull requests (R19); the `lancar` and `npm` environments (R24); the rebase and the single retry before every bot push, and the catalog built and validated again after a rebase that brings commits (R25); permissions and the concurrency of pushing workflows (R26); no secret, token, event data or `github.head_ref` in a `run` line and every action pinned by commit (R27).
- No test for R5 (an order of owner steps) or for what GitHub does with the variables and environments: the test reads the files, it does not run them.

## Known failures

- `SA_AUTOMACAO`, `SA_NPM` and `SA_VIDEOS` exist (the first since 2026-12-09, `docs/PUBLISHING.md`): the release, the site and the robots of R1 run on their own, and a new workflow with a schedule starts at its next tick after the merge. Deleting `SA_AUTOMACAO` takes them back to "Run workflow" only; the ungated cleanup of the video suggestions (R4a) keeps running.
- After a rebase that brings in commits, "Update catalog" builds the catalog and runs `scripts/validate.mjs` again, not the whole `npm test`. If the incoming commits also changed `catalog/` or the data files it writes, the rebase can conflict on both tries and fail the run; the next run starts from the new branch (R25).
- The v2 secrets (`APP_ID`, `APP_PRIVATE_KEY`, `NPM_TOKEN`, `VITEPRESS_GA_ID`) are gone from the repository. Leftovers still there: the `Preview` and `Production` environments, which no v3 workflow uses; they should be deleted. Whether a v2 secret exists at the organization level is not confirmed yet.
