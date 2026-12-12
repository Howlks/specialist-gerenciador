# Community tips

> Status: ready · Area: operations, site, manager and core

## What it does

Someone sends a short tip about a catalog item through a GitHub issue with the label `tip`. Curation approves it with the label `approved`. The "Community tips" Action writes `data/tips.json`, the data build publishes it as `/tips.json`, and the site (the item drawer and the item page) and the manager window show the tip in the item's "Detalhes" (Details) tab. It is the showcase's moderation (`community-showcase.md`), with no server and no collection. It is on: `comunidade.tips` is `true` in `data/config.json`. Until the Action runs with an approved tip, every item shows the empty line and the "Enviar uma dica" (Send a tip) button. This phase covers items only; tips about controller profiles and the terminal part are a later phase (Known failures).

## Rules

**Submitting**
R1. `.github/ISSUE_TEMPLATE/tip.yml` ("Send a tip · Enviar uma dica") sets the label `tip` and the title "Tip · Dica: ". Its texts are English first, the Portuguese after (`github-surfaces.md` R1, R5). Fields: "About · Sobre" (id `about`: `item:<id>`), "The tip · A dica" (id `tip`, 10 to 400 characters) and three required boxes (id `rules`): I read the rules; no link, affiliate code, personal data, key or password; I accept appearing on the site and in the manager with my GitHub user.
R2. `sendTipUrl(repository, kind, id)` returns `https://github.com/<owner>/<repo>/issues/new?template=tip.yml&title=Tip+%C2%B7+Dica%3A+&about=item%3A<id>`. With `repository` not in `owner/repo` form, or an id outside the catalog id format, it returns empty text and the button does not show.

**Moderation and reading the issue**
R3. Only open issues with `tip` and `approved` (or `aprovado`, its name before the rename), without `pack` or `profile` (any case), get in. Pull requests do not. A tip edited after the last approval, by someone who did not approve it, stays out until approved again, and so does one with no approval date (`needsReview`, `community-showcase.md` R7 and R8, unchanged).
R4. `searchIssues` takes a `labels` option, the list of accepted labels (default `["pack"]`, so the showcase is unchanged); the tips ask for `["tip"]`. The query, the 5 pages of 50 and the errors are the showcase ones (R9, R10 there).
R5. `about` is the first non-empty line of the body's `### About · Sobre` section (the form's field label; `bodySection` reads up to the next `### ` heading). It is `item` (any case), a colon and the id, kept in lowercase (`parseAbout`). The item must be in the catalog; anything else (`perfil:`, `profile:`, an unknown id) stays out.
R6. `text` is the `### The tip · A dica` section, with control characters replaced by a space, runs of spaces joined and the ends trimmed (`cleanTipText`). It stays out with fewer than 10 or more than 400 characters (counted as characters, not UTF-16 units), with `://`, or as `_No response_`. It is never truncated.
R7. `author` is only the GitHub login (`GITHUB_LOGIN`, the showcase's test); without a valid one the tip stays out. There is no avatar. `url` is `https://github.com/<owner>/<repo>/issues/<n>`; `createdAt` is `YYYY-MM-DD`, or empty.
R8. `scripts/tips.mjs` writes `data/tips.json`: `{ version: 1, tips: [{ number, about: { kind, id }, text, author, url, createdAt }] }`, from the highest number to the lowest, at most 5 per item (the newest), through the core check (`checkTips`). Without `GITHUB_TOKEN`, with an HTTP error or without the list, it exits with 1 and does not write.

**Action**
R9. `.github/workflows/tips.yml` ("Community tips · Dicas da comunidade", job and step names English first) follows `comunidade.yml`: issue triggers (label, edit, close, reopen; removing `tip` too), cron `43 8 * * *`, "Run workflow", the `SA_AUTOMACAO=ligada` gate for every run but "Run workflow", `contents: write` and `issues: write`, 10 minutes, the concurrency group `tips` without canceling. It ensures the labels with `node scripts/github.mjs labels tip approved in-review` (`tip` is in `LABELS`; never `gh label create`). An edit of an approved tip by someone without write access goes through `node scripts/github.mjs back-to-review <n> tip`: the approval label leaves under either name, `in-review` comes in and the comment (`BACK_TO_REVIEW_TIP`) is English first. The conditions read the approval under both names. Issue data only through environment variables.
R10. If `data/tips.json` changed, it commits `chore(community): update the tips` as `github-actions[bot]`, rebases on the branch (`git pull --rebase`) and pushes, trying once more if the push fails (`gates-and-secrets.md` R25). "Publish site" runs after a successful "Community tips" (`site-publishing-and-maintenance.md` R1), and the robot watch follows it (`method-gates.md` R23).

**Public data**
R11. `scripts/data.mjs` reads `data/tips.json` (missing means no tips) and writes `catalog/tips.json` (`publicTips`): `{ version: 1, generatedAt, enabled, repository, tips }`. `enabled` is `comunidade.tips === true`; with anything else, `tips` comes out `[]`. `repository` comes from `repository(config)` (`community-showcase.md` R17). A tip for an item that left the catalog is cut with no error; a file without `version: 1` and a `tips` list stops the build (`data-pipeline.md` R2).
R12. One core check (`packages/core/src/community-tips.ts`, no `node:*`) decides what can be shown: `checkTips` redoes R5 to R8 (an item that exists, a clean text, a login, an issue address, a whole number, at most 5 per item, each issue once); `readTips(raw, { itemExists })` never throws, gives the empty file (`EMPTY_TIPS`, off) for a file that is not version 1 with a `tips` list, and an empty list when off; `tipsFor(file, kind, id)` filters one item. The text is always plain text: no HTML, markdown or link.
R13. The site publishes `/tips.json`, equal to `catalog/tips.json`; `prepare.mjs` and `post-build.mjs` require the file; the npm package ships `dist/tips.json` (`site/routes-and-static-export.md` R3, R6, R9; `core/packaging.md` R6).

**Screens**
R14. With `enabled: false`, no screen shows the block or the button.
R15. Site: the "Detalhes" tab of the drawer and of the item page (they share the panel, `site/item-drawer.md` R9) shows "Dicas da comunidade" (Community tips) after the details sheet and before the comments, with a heading one level below the item name. Each tip shows the text, "por <login>" ("by <login>"), the date and "Ver no GitHub" ("See on GitHub", a new tab, `rel="noopener noreferrer"`, with the screen reader text that it opens GitHub in a new tab). With no tip: "Ainda sem dicas para este item." ("No tips for this item yet."). The "Enviar uma dica" button (R2) shows whenever the block shows and the repository is valid, also in a new tab. The tips are read at build time (`TIPS`); nothing is fetched in the browser.
R16. Window: the "Detalhes" tab of the drawer (`manager/drawer-and-media.md` R10, R25) shows the same block after the packs that contain the item (`CatalogTips`). The links open through `ExternalLink`, so the agent opens them in the browser.
R17. Window agent: on start, the newest (`generatedAt`) of the bundled copy (`dist/tips.json`, or `catalog/tips.json` in source) and the cache (`~/.specialist-agent/tips.json`); a broken copy, or one more than 24 h in the future, is ignored; neither gives the empty file. In the fetch round (on start and once a day, `manager/catalog-and-feed.md` R5), right after the community packs, it downloads `<site>/tips.json` (https only, 15 s, 1 MB counted while reading; `SA_NO_NET` and a missing `site` turn it off). It swaps and writes the cache only when the file passes `readTips` and has a greater `generatedAt`. The window gets `tips` at boot and in the `tips` event; an older agent sends none, and the window shows nothing.
R18. A tip never goes into an MCP tool, the router, the plan or `get_item`: it is third-party text, and the AI would read it as an instruction. Only the agent's loader, its controller and the window use it.
R19. No screen calls the GitHub API or sends the user's data. The site reads the tips at build time; the window's agent only downloads the site's own `tips.json`.
R20. With `comunidade.tips` `true`, the privacy page gains the "Dicas da comunidade" section (`tipsOn(cfg)`, like `commentsOn`), a legal basis line and GitHub's list names the tips: the login and the text come from a public issue, show on the site and in the manager, and opting out is closing the issue (`site/legal-pages.md` R5). The desktop app part names `tips.json` among the files the agent fetches (R7 there).
R21. The new texts exist in Portuguese and English on the site and in the window, never with "seguro", "segura", "safe" or "secure". The tip text itself is not translated.

## Files

- `.github/ISSUE_TEMPLATE/tip.yml` (new) — form (R1); `.github/workflows/tips.yml` (new) — Action, `:70` — rebase before the push (R9, R10)
- `scripts/github.mjs:30` — the `tip` label; `:86` — `BACK_TO_REVIEW_TIP`; `:223` — `backToReview` (R9)
- `.github/workflows/publicar-site.yml:15` — `workflow_run`; `.github/workflows/robot-watch.yml:14` — the watch (R10)
- `scripts/tips.mjs:20` — `bodySection`; `:38` — `buildTips` (R5 to R8); `scripts/community.mjs:121` — `searchIssues`; `:48` — `needsReview` (R3, R4); `data/tips.json` (new, written by the Action)
- `scripts/data.mjs:148` — `publicTips`; `:384` — the write of `catalog/tips.json` (R11); `data/config.json:42` — `comunidade.tips`
- `apps/web/scripts/prepare.mjs:18`, `apps/web/scripts/post-build.mjs:66`, `packages/cli/scripts/package.mjs:65`, `scripts/check.mjs:27` and `.gitignore:17` — the generated file (R13); `apps/web/src/app/tips.json/route.ts` (new)
- `packages/core/src/community-tips.ts:52` — `cleanTipText`; `:61` — `parseAbout`; `:74` — `checkTips`; `:104` — `readTips`; `:113` — `tipsFor`; `:121` — `sendTipUrl` (R2, R5 to R7, R12)
- `apps/web/src/features/drawer/CommunityTips.tsx:16` — `CommunityTips`; `:14` — `TIPS`; `apps/web/src/features/drawer/ItemDrawer.tsx:277` — the Details tab (R15); `apps/web/src/lib/i18n/texts/drawer.ts` — texts (R21)
- `apps/web/src/features/legal/common.ts:107` — `tipsOn`; `apps/web/src/features/legal/privacy.ts:70` — the section; `apps/web/src/features/legal/app.ts:10` — `tips.json` (R20)
- `apps/manager/src/interface/src/features/drawer/CatalogDetails.tsx:146` — `CatalogTips` (R16); `apps/manager/src/interface/src/i18n/pt/screens.ts` and `apps/manager/src/interface/src/i18n/en/screens.ts` — texts (R21)
- `apps/manager/src/agent/tips.ts:41` — `loadTips`; `:48` — `refreshTips`; `:20` — `bundledTipsText`; `apps/manager/src/agent/controller.ts:81` — `loadTips`; `:315` — `refreshTips`, in the round; `apps/manager/src/agent/env.ts:70` — `tipsCache`; `apps/manager/src/agent/rpc.ts:158` — boot; `apps/manager/src/interface/src/state/events.ts:56` — the `tips` event; `apps/manager/src/interface/src/state/store.ts:194` — `tips` (R17)
- `docs/CURATION.md` — how to approve a tip

## Tests

- **Core:** `packages/core/test/community-tips.test.ts` — `cleanTipText` (spaces, 10 and 400, a link, `_No response_`, characters not units), `parseAbout`, `checkTips` (missing item, bad text, login, link and number, a `<b>` kept as text, 5 per item, each issue once), `readTips` (broken file, off, bad repository and date), `sendTipUrl` (R2, R5 to R7, R12).
- **Script and Action:** `tests/test-tips.mjs` — a real form body, `_No response_`, a link, a profile, `pack` or `profile` with `tip`, a pull request, an edit after the approval, no approval date, 5 per item, `searchIssues` with `["tip"]` and the showcase default, API errors, `publicTips` (on, off, a removed item, a broken file), the form and `data/tips.json` (R1, R3 to R8, R11); `tests/test-github.mjs` — the form's ids and label, `back-to-review` with `tip` (R1, R9); `tests/test-workflows.mjs` — triggers, gate, permissions, group, the labels and `back-to-review` calls, both approval names, the commit, the rebase and retry, "Publish site" and the robot watch (R9, R10).
- **Build:** `apps/web/test/data.test.ts` — `/tips.json` equal to `catalog/tips.json`, its keys, `enabled` from the config, the package copy (R11, R13); `apps/web/test/export.test.ts` — `tips.json` in the export (R13); `tests/test-check.mjs` — a missing `catalog/tips.json` makes the web check build the data.
- **Screens:** `apps/web/test/community-tips.test.tsx` — the drawer's Details tab with tips (plain text, login, date, links in a new tab with `noopener noreferrer`, the prefilled form), English, the empty line, off, no repository, the item page with an h2, no fetch, the texts (R14, R15, R19, R21); `apps/manager/tests/interface/tips.test.tsx` — the block in "Detalhes", links through the agent, English, empty, off and from an older agent, the `tips` event, the texts (R14, R16, R21).
- **Agent:** `apps/manager/tests/agent/tips.test.ts` — the newest of bundled and cache, broken and future copies, only a newer download replaces the cache, the core check, refused bodies, no https, the round order after `community.json` with the event and boot, `SA_NO_NET`, and only the loader, controller and core module use the tips (R17, R18); `apps/manager/tests/agent/community.test.ts` — the round ends with `tips.json`.
- **Privacy:** `apps/web/test/legal.test.ts` — the section only with the switch on, both languages, numbering, no "seguro" in it, `tips.json` named (R20).

## Known failures

- `SA_AUTOMACAO` is not set yet: the Action only runs through "Run workflow", so an approved tip only reaches the site after someone runs it by hand (and then "Publish site").
- No test runs the Action itself: the labels, the `back-to-review` comment and the push are only seen in a real run.
- Later phase: tips about a controller profile (`perfil:<id>` in the form, the ids of `perfisPadrao`) and the sixth part, "Dicas da comunidade", of `profile <id> --explain` in the terminal (`planned/guides-and-tips.md` R14, R15). Today a `perfil:` or `profile:` tip stays out (R5).
- `searchIssues` only brings the last 100 label and title events per issue (`scripts/community.mjs:82`), so an old approval is lost and the tip stays out until approved again (it fails closed, as the showcase).
- An item leaves the catalog and its tip stays in `data/tips.json` until the next run; the build cuts it (R11), and the window shows only tips the agent kept.
- The window shows the date in the window language; a tip is never translated, so a Portuguese tip shows as is in the English window.
- Outside this spec: reactions or votes, tip translation, tips about a pack, tips in `get_item` and the router, a new-tip notification and a report button (today it is the issue link).
