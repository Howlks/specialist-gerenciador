# How to publish

The code lives on the `v3` branch (the default branch) of the public repository `Howlks/specialist-gerenciador` (formerly `HerbertJulio/specialist-agent`; see [Owner transition](#owner-transition)). GitHub Pages serves the site from the `gh-pages` branch (see [Where to host](#where-to-host)) at `specialistagent.com.br`, the custom domain of this repository since 2026-12-03 (see [Move the domain](#move-the-domain)). Maintenance mode has been off since 2026-12-04, and the domain serves the full site built from `v3` (see [What is still missing](#what-is-still-missing)).

## What is still missing

The repository has been public since 2026-12-03. GitHub no longer asks for a sign-in to download a Release, also through the old address `HerbertJulio/specialist-agent`, which redirects here: the installers and the agent update can download the package. `/plugin marketplace add Howlks/specialist-gerenciador` no longer needs a sign-in either. The domain is done: since 2026-12-03, `specialistagent.com.br` is the custom domain of this repository's Pages, with HTTPS enforced (see [Move the domain](#move-the-domain)).

Until 2026-12-09 each publication went out through **Run workflow** (of **Publish site** or of **Release**, which publishes the site after the release). Since that day the variable `SA_AUTOMACAO=ligada` exists, and the release, the site and the robots run by themselves (see below). The English addresses (`/install.sh`, `/install.ps1`, `/explore`) answer, the old ones stay as redirects and copies (`docs/specs/site/routes-and-static-export.md` R18 and R19), and `/app.json` names the last released version. npm is ready too: `SA_NPM=ligado` exists and the trusted publisher points here (step 2 of [Set up once](#set-up-once)).

Still missing:

- **The v2 leftovers.** The unused `Preview` and `Production` environments (**Settings > Environments**) can be deleted, and no v2 secret should exist at the organization level (**Howlks > Settings > Secrets and variables > Actions**).

## Automation stays off until you turn it on

So that nothing goes out by accident before the launch, the Actions that publish, release a version or write to the repository **only run by themselves with the variable `SA_AUTOMACAO=ligada`**. Without it, push, schedule and issue events do nothing in them. **Run workflow** (Actions tab) always runs, because it is you asking.

| Action | Runs by itself on | Gate | Secrets and permissions |
|---|---|---|---|
| **Release** | push to `v3` or `main` with `feat`, `fix`, `perf`, `refactor` or `revert` | `SA_AUTOMACAO=ligada`; the npm step also needs `SA_NPM=ligado` | `GITHUB_TOKEN` (automatic), npm trusted publishing (OIDC, no secret). Optional: `SA_GOOGLE_DESKTOP_SECRET` (Google sign-in; set since 2026-12-04). |
| **Publish site** | push that changes the site or the data, and after the robots that save data | `SA_AUTOMACAO=ligada` (when called by Release, it follows that gate) | `GITHUB_TOKEN`. Needs GitHub Pages turned on. Optional: the variable `SA_GOOGLE_PICKER_KEY` (the Google Picker browser key for the Drive share; empty hides it, see [ACCOUNT.md](ACCOUNT.md)). |
| **Update catalog** | every Monday | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents (writes to `v3` after `npm test`) and issues (opens "Catalog review · Revisar no catálogo") |
| **Community showcase** | a pack issue changes, and every day | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents and issues |
| **Community tips** | a tip issue changes, and every day | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents and issues |
| **Discover projects** | every Thursday | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` (opens an issue) |
| **Numbers dashboard** | every Monday | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents (writes `data/numbers.json` to `v3`); it reads only public numbers |
| **Weekly newsletter** | every Friday | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents in the job that writes the draft in `data/newsletter/` to `v3` (no secret and no network in the script), and to issues only in the job that tells the curator (opens "Newsletter draft · Rascunho da newsletter") |
| **Ecosystem report** | first day of each quarter | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents (writes `data/ecosystem-reports.json` to `v3`); no secret and no network in the script |
| **Repository health** | every Monday | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` reading the code, the branches and the pull requests and writing one issue ("Repository health · Saúde do repositório"); nothing installed |
| **Author claim · Pedido de autoria** | a claim issue is opened, edited or labeled | `SA_AUTOMACAO=ligada` | `GITHUB_TOKEN` with write access to contents (writes `claim` in `data/catalog.json` on approval) and issues (comments the proof) |
| **Suggest videos** | every Tuesday (suggestions) and every day (cleanup) | the `suggest` job: `SA_AUTOMACAO=ligada` and `SA_VIDEOS=ligado` (set on 2026-12-05); the `cleanup` job: none, on purpose (it only deletes its own comments older than 28 days) | `SA_YOUTUBE_API_KEY` (set on 2026-12-05; YouTube Data API v3 key restricted to that API, only in the search step) and `GITHUB_TOKEN` (comments on "Sugestões de vídeos", deletes its old comments) |
| **Validate** and **Install test** | push and pull request | none: they only test | none |

The v2 secrets that no v3 Action uses (`APP_ID`, `APP_PRIVATE_KEY` of the v2 release bot, `VITEPRESS_GA_ID` of the v2 site and `NPM_TOKEN`, now that Release publishes only through trusted publishing) are gone from the repository; there is no need to create them again. The `Preview` and `Production` environments are v2 leftovers too: no v3 Action uses them, and they can be deleted.

Private vulnerability reporting is on (see [COMMUNITY.md](COMMUNITY.md#security-settings)): `SECURITY.md` points to it.

To turn the automation on, in **Settings > Secrets and variables > Actions > Variables**:

1. `SA_NPM` with the value `ligado` (done on 2026-12-03, after the npm trusted publisher switch in step 2 below).
2. `SA_AUTOMACAO` with the value `ligada` (done on 2026-12-09). What it waited for was done first: the repository is public, Pages is on and the domain is here (see [Move the domain](#move-the-domain)).

To turn it off again, delete the variable (or change its value). Nothing else changes.

One optional variable turns on a site feature instead of a robot: `SA_GOOGLE_PICKER_KEY`, the browser key of the Google Picker for "Salvar no Google Drive" and "Abrir um pack do Drive". It is not a secret (it reaches the browser), but it stays out of the repository: only the "Gerar os dados e o site" step of **Publish site** reads it. Restrict the key in Google Cloud by website (`https://specialistagent.com.br/*` and `https://docs.google.com/*`) and by API (Google Picker API only). Empty, or with `account.googlePickerAppId` empty in `data/config.json`, the Drive share stays hidden (`docs/specs/operations/gates-and-secrets.md` R5a, [ACCOUNT.md](ACCOUNT.md)).

## What happens by itself (with the automation on)

| When | Action | What it does |
|---|---|---|
| A new change arrives (`feat`, `fix`, `perf`, `refactor`) | **Release** | Picks the next number, builds the agent package once (job `pacote`, with the version applied), runs the tests, really installs that same package on Windows, Mac and Linux (**Install test**), creates the Release with it, publishes the same file to npm and updates the site. Installed agents update themselves. |
| The site or the data change | **Publish site** | Builds the site and publishes it on the domain. |
| Every push and pull request | **Validate** | Tests, types and the real installation on the three systems. |
| Every Monday | **Update catalog** | Stars, dates and licenses; then publishes the site. |
| Every day | **Security check** | Looks for changes in each project and analyzes again the ones that changed; then publishes the site. |
| A pack issue changes | **Community showcase** | Builds the showcase with the approved packs; then publishes the site, if something changed. |
| A tip issue changes | **Community tips** | Builds `data/tips.json` with the approved tips; then publishes the site, if something changed. |
| A link issue changes, and every day | **Social links** | Builds `data/social.json` with the approved videos and posts, hides the ones whose page is gone; then publishes the site: after an issue, if something changed; every day, always. |
| Every Monday | **Numbers dashboard** | Adds one line to `data/numbers.json` with the week's public numbers: npm and Release downloads, stars, forks, open issues, packs submitted and approved, catalog size. Nothing is published yet. |
| Every Friday | **Weekly newsletter** | Writes the draft of the week to `data/newsletter/<week>.md` with `published: false`: the seals and findings that changed, the items and packs in and out, the biggest star gains. Then it opens the issue "Newsletter draft · Rascunho da newsletter" with the link to the file and the steps to publish, and closes the one of the week before. A person reviews it, completes it and publishes it in a pull request. Nothing is published yet. |
| First day of each quarter | **Ecosystem report** | Counts the quarter that just ended from its last commit and writes the numbers and their summary to `data/ecosystem-reports.json`, with `published: false`. A person reads it and publishes it in a pull request. Nothing is published yet. |
| Every Tuesday | **Suggest videos** | Comments new YouTube videos about a sixth of the catalog items on the "Video suggestions · Sugestões de vídeos" issue, for the curation; nothing is published. A daily cleanup deletes its comments after 28 days (by day 29), even with the automation off. |

Commits with only `docs`, `ci`, `chore`, `test`, `style` or `build` do not release a version. To force one, open **Actions > Release > Run workflow**.

## Set up once

1. **`v3` is the default branch.** It is already set in **Settings > General > Default branch**; keep it. Without it, GitHub does not run the scheduled Actions (Monday catalog, showcase, discovery), and the old `main` could still publish the old site on top with the **Deploy Docs** Action.
2. **Publishing to npm without a token (done on 2026-12-03).** The trusted publisher of [`specialist-agent`](https://www.npmjs.com/package/specialist-agent) is GitHub Actions with repository `Howlks/specialist-gerenciador`, workflow file `lancar-versao.yml` and environment `npm` (the publishing job runs in it, and npm only accepts that environment). It was created with `npx -y npm@11.19.1 trust github specialist-agent --repo Howlks/specialist-gerenciador --file lancar-versao.yml --env npm --allow-publish`, which asks for two-factor authentication; **Settings > Trusted Publisher** on npmjs.com does the same. Version 3.2.0 was published from the old repository (`HerbertJulio/specialist-agent`): if `npx -y npm@11.19.1 trust list specialist-agent` still lists that entry, revoke it with `npx -y npm@11.19.1 trust revoke specialist-agent --id=<id>`. The `repository` field of `packages/cli/package.json` already names `Howlks/specialist-gerenciador`, which npm compares with the provenance. The Action publishes with provenance and without a stored password, and the variable `SA_NPM=ligado` exists. To send to npm a version that was released before that, open **Actions > Release > Run workflow** and fill the **npm** field with the tag (for example `v3.2.0`).
3. **Google sign-in (optional).** Follow [ACCOUNT.md](ACCOUNT.md). Until it is set up, the sign-in button stays hidden.
4. **Branch protection of `v3` (done, on purpose without a pull request rule).** The ruleset **Protect v3** (**Settings > Rules > Rulesets**) blocks deleting `v3` and force pushes to it. It has no pull request rule and no required check. The robots (**Update catalog**, **Community showcase**, **Author claim**, **Catalog security**, **Numbers dashboard**, **Weekly newsletter**, **Ecosystem report** and **Release**) push straight to `v3` by design: a pull request opened with `GITHUB_TOKEN` would not run **Validate**, and a pull request rule would stop them. A repository ruleset cannot exempt them: GitHub refuses **GitHub Actions** as a bypass actor (422, "Actor GitHub Actions integration must be part of the ruleset source or owner organization"). **Update catalog** runs `npm test` before its push (and, when the rebase right before the push brings in commits, builds the catalog again and runs `scripts/validate.mjs`, not the whole `npm test`), and **Release** only commits the version bump and `data/config.json`. Each robot rebases on `v3` right before its push, so a merge in between does not make it fail; the data robots try once more if the push still fails. Anyone with write access can also push straight to `v3`.
5. **Protected environments for the release (done).** The `lancar` job (tag, Release and the version commit) runs in the GitHub environment `lancar`, and the `npm` job in the environment `npm`. GitHub created both with no rule; in **Settings > Environments** each one now has: **Deployment branches and tags** limited to `v3` and `main` (Release runs on a push to either, and the jobs run on the branch that triggered the release, not on the tag: an environment without `main` makes a release from `main` fail at the `lancar` job); **Required reviewers** with you, so a changed workflow cannot release or publish without your approval (each release waits for your click). Keep both rules. The other robots (site, catalog, showcase, discovery) stay on the `SA_AUTOMACAO` variable while you are the only one with write access.

## Move the domain

Done on 2026-12-03. `specialistagent.com.br` was a verified Pages domain of the personal account, served by `HerbertJulio/specialist-manutencao` (the maintenance page), and GitHub refused it on this repository until it was verified for the organization. It moved in this order, which is also the order to follow if it ever moves again:

1. Verify the domain for the account of the new repository. For the Howlks organization: **organization Settings > Pages > Add a domain**, add the TXT record GitHub gives (`_github-pages-challenge-howlks.specialistagent.com.br`) at the DNS host (Hostinger) and confirm on GitHub. Done: verified for Howlks.
2. Remove the custom domain from the repository that serves it (**Settings > Pages**). Done: removed from `HerbertJulio/specialist-manutencao`.
3. Set `specialistagent.com.br` as the custom domain of the new repository (**Settings > Pages**), wait for the certificate and turn on **Enforce HTTPS**. Done here: certificate approved, HTTPS enforced.

Do not start with step 2: from the moment the domain leaves the old repository, the site is down until step 3 is done.

## How a version goes out

**Release** runs these jobs in order:

1. `versao` picks the number from the commits.
2. `pacote` builds the agent package once, from the commit that triggered the run, with the version already applied and the optional Google secret: `specialist-agent-<versão>.tgz`, the bill of materials copied out of it (`specialist-agent-<versão>.sbom.cdx.json`) and `SHA256SUMS.txt`, kept as the run artifact `pacote`.
3. `testar` (types and `npm test`) and `instalacao` (**Install test**, which installs that same artifact on Windows, Mac and Linux, after checking its sha256) run in parallel.
4. `assinar` signs that same file with a build provenance attestation, in a job with nothing else in it, and keeps it as the run artifact `assinatura`. If the signing fails, or the attestation service is down, nothing is published: use "Re-run failed jobs" in the same run (not "Re-run all jobs"), within 7 days.
5. `lancar` downloads the artifact and checks its sha256, brings the branch up to date (only commits that do not touch `apps/`, `packages/`, `package.json` or `package-lock.json` are accepted after the tested commit, such as the data robots'; anything else stops the release, and the push that brought it releases next), writes the version and the sha256 of that file to `data/config.json`, commits `chore(release)`, creates the tag and the Release with the same `.tgz`, its attestation (`specialist-agent-<versão>.tgz.sigstore.json`), the bill of materials and `SHA256SUMS.txt`. Nothing is packed again. If it fails after the push, "Re-run failed jobs" goes on from the tag already created.
6. `npm` downloads the file from the Release, checks it against `SHA256SUMS.txt` and its attestation and publishes it; `site` publishes the site from the branch, which already has the version commit.

So the tested package, the Release asset, `SHA256SUMS.txt`, the sha256 in `/app.json` and the npm file are the same bytes.

No store, no Microsoft or Apple developer account and no certificate are needed: the manager is installed by a command, in the home folder, and the package is checked by its sha256 and, when the agent updates itself, by its attestation (see [APP.md](APP.md)).

## Roll back

A change that should not be live is taken back by a new merge, never by rewriting `v3`.

1. Find the merge commit of the pull request that brought it: `gh pr view <PR> --json mergeCommit`.
2. On a branch from `v3`, run `git revert -m 1 --no-edit <merge commit>` and then give the commit a subject the release reads: `git commit --amend -m "revert: <title of the pull request>"`. git's own subject (`Revert "…"`) releases nothing, because `scripts/version.mjs` reads the type before the colon.
3. Open the pull request and, when its checks are green, merge it with `npm run ship -- <PR>`. It follows "Release" and "Publish site" and ends with the live check.

What the revert does:

- **A released version** (the change touched `apps/` or `packages/`). `revert` releases the next patch version (`docs/specs/operations/versioning-and-release.md` R2), and the release waits for your approval of the `lancar` and `npm` environments, like any other. The bad version is replaced, not removed: npm does not take a version back, and an installed agent only moves to a greater version (`docs/specs/manager/agent-self-update.md` R3). Installed agents see the new one within 6 hours; the download waits for a click unless the user turned "Atualizar sozinho" on (R1 and R6 there).
- **Only the site or the data.** The merge starts **Publish site**, which publishes `v3` again in a few minutes.

If the site must go back before the revert is merged: **Actions > Publish site > Run workflow**, choosing the tag of the previous version in "Use workflow from" (`gh workflow run publicar-site.yml --ref v<previous version>`). It publishes the site as it was at that tag, with that tag's `/app.json`. It lasts only until the next publication: any push to `v3` that changes the site or the data, the daily showcase and the weekly catalog publish `v3` again. This path has not been used yet.

## Owner transition

On 2026-11-07 the repository moved from `HerbertJulio/specialist-agent` to the Howlks organization, and today it is `Howlks/specialist-gerenciador`. GitHub redirects the old address `HerbertJulio/specialist-agent` here (code, pages and Release downloads) as long as nobody creates a repository with that name again. **Never create `HerbertJulio/specialist-agent`:** the redirect ends and the old agents stop updating.

**`Howlks/specialist-agent` is a different repository** (the context-controller library, created on 2026-11-21). It does not redirect here and **must never appear in a package URL**: not in `PACKAGE_REPO`, `data/config.json`, `/app.json` or the URL rules. The agent, the site, the feed and the installers refuse it, and installed agents never accepted it.

Installed 3.2.0 agents only accept packages from `github.com/HerbertJulio/specialist-agent/releases/...`. So that they update by themselves, the switch happens in two steps:

1. **Transition release** (the first one after 3.2.0). The agent, the site, the installers and the `/app.json` feed accept Release URLs of `Howlks/specialist-gerenciador` and of `HerbertJulio/specialist-agent`. The address recorded in `data/config.json` stays the old one (`PACKAGE_REPO` in `scripts/link-agent-release.mjs`), and GitHub redirects the download to this repository's Release. The 3.2.0 agents download this release and, from then on, accept both addresses.
2. **New address.** When the conditions below are met, switch `PACKAGE_REPO` to `Howlks/specialist-gerenciador`. The next release already goes out with the new address.

When the old address can be dropped (all conditions):

- the transition release has been live for at least 30 days **with the site published** (the agent reads the site's `/app.json` every 6 hours; with the site in maintenance or Pages off, nobody updates);
- the package downloads of the transition release stopped growing from automatic updates (`gh release view <tag> --json assets` shows the `downloadCount`).

Anyone still on 3.2.0 after that no longer updates by themselves. Running the install command from the site again is enough: the installers accept both addresses.

When `HerbertJulio/specialist-agent` can be removed from the rules that accept the address (`isPackageUrl` in `apps/manager/src/agent/agent-package.ts`, `agentPackage` in `apps/web/src/lib/config.ts`, `agentPackage` in `scripts/feed-app.mjs`, and the two installers), all conditions:

- step 2 has shipped: `data/config.json` and the published `/app.json` point to `Howlks/specialist-gerenciador`, and no new release writes the old address again;
- at least one full release has gone by after step 2 (so going back to the previous version does not need the old address);
- nobody will need to republish `/app.json` pointing to an old Release (3.2.0 or the transition one).

Remove the old address from the five rules in the same release, and replace the tests that use `HerbertJulio` with tests that refuse it or use the new address: `apps/web/test/package-url-allowlist.test.ts`, `apps/manager/tests/agent/agent.test.ts`, `apps/manager/tests/agent/atomic-write.test.ts`, `apps/web/test/data.test.ts`, `apps/web/test/logic.test.ts` and `apps/web/test/components.test.tsx` (find them with `git grep HerbertJulio -- '*.test.*'`). Installed agents keep accepting both until they update, which does no harm: the site only sends the new address.

## Publish the site by hand

```bash
npm run build      # builds the data and the site in apps/web/out (with CNAME and .nojekyll)
npm run publish-site   # sends apps/web/out to the gh-pages branch
```

With maintenance mode on (`"enabled": true` in `data/maintenance.json`), build with `MANUTENCAO=1 npm run build` so the notice goes out, as the **Publish site** Action does. `npm run publish-site` refuses an empty `CNAME`: the site is only published to its own domain.

GitHub Pages updates the domain in a minute or two. Each publication becomes a new commit on `gh-pages`, so the old site stays in the history and you can go back.

## Where to host

| Option | Allows donations, affiliate links and sales? |
|---|---|
| GitHub Pages (current) | Only with a public repository. Fits a site with donations and affiliate links, not a store. |
| Cloudflare Pages | Yes. Accepts a private repository. |
| Vercel Hobby | No. That plan is for non-commercial use only. |
| Vercel Pro | Yes. |

The site is exported as static pages, so any of them works. On Cloudflare Pages or Vercel: build command `npm run build` and output folder `apps/web/out`. With affiliate links and sponsorship, stay on GitHub Pages or move to Cloudflare Pages.

## Cookie-free visit statistics

Cloudflare has cookie-free visit statistics (Web Analytics). When you turn it on, put the token in `"analyticsToken"` and the name in `"analytics"` in `data/config.json`, so the privacy policy mentions it. The home page says "no telemetry", so change that text in the same commit and update `tests/test-no-counts.mjs`, which fails until then.

## Site address

Check `"url"` in `data/config.json` (today `https://specialistagent.com.br`). It goes into the sitemap, the canonical link and the share image.
