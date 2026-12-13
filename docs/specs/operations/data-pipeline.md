# Data pipeline

> Status: ready · Area: operations

## What it does

`node scripts/data.mjs` checks the catalog, the courses, the config and the newsletter files in `data/` and generates in `catalog/` the public files that the site publishes and that the terminal and the manager use. It runs before `build`, `dev`, `typecheck` and `app:preview`.

## Rules

R1. Input, edited by hand or by a robot: `data/catalog.json`, `data/stats.json`, `data/config.json`, `data/courses.json`, `data/security.json`, `data/security-review.json`. The cover files of `apps/web/public/covers/` are an input too: the build reads their names (`site/pack-cover.md` R3). So are the `.md` files of `data/newsletter/` (R25). `data/changes.json` is not an input of the data build: the site reads it directly for `/feed.xml` (`operations/catalog-changes-feed.md`).
R2. Output, always generated: `catalog/catalog.json`, `catalog/app.json`, `catalog/courses.json`, `catalog/npm.json`, `catalog/repo.json`, `catalog/community.json`, `catalog/newsletter.json`, `catalog/tips.json` (the approved community tips, `community-tips.md` R11; a `data/tips.json` without `version: 1` and a `tips` list stops the build), and outside `catalog/` the Claude Code marketplace `.claude-plugin/marketplace.json` (`site/install-with-ai.md` R9), which the catalog and security robots commit with `catalog/`. Do not edit by hand.
R3. Any validation problem stops everything with exit code 1, the message `Dados parados` and the list of problems. Nothing is written halfway. The data build also runs the core validation (`packages/core/src/catalog.ts`) on the public catalog, the one a downloaded catalog goes through in the terminal, the manager and the connector, so the build never publishes a catalog they would refuse. A file in `data/` with invalid JSON (`data/courses.json` included) is reported by name under `Dados parados`.
R4. `catalog.json`: each item gets complete `os`, `deps` and `need`, `gh` (from the stats), `security` (security seal), when the security scan read its repository, `tok` (token estimate, `operations/catalog-security.md` R28) and, when the stats know the weekly gain, `trending` (`core/catalog-format.md` R22).
R5. `updatedAt` of the public catalog is the stats' `atualizadoEm`. `site` comes from `config.marca.url`.
R6. Security findings go out without `trecho` and without `linha`: third-party code does not go to the site through the catalog. The one exception is the skill `.zip` of `site/install-with-ai.md` R15: whole folders of a repository with a license of its list, with that license and the authorship inside.
R7. `app.json` is the agent feed: `catalogo.sha256`, the lowercase hex sha256 of the text of `catalog/catalog.json`, the same text the site serves at `/catalog.json` (`core/catalog-validate-download.md` R23), and the site build stops when the exported `app.json` does not carry the sha256 of the exported `catalog.json`; `app.versao`, `app.agente` (`url`, `sha256`), `app.videoThumbnails` (present, as `true`, only with `config.app.videoThumbnails === true`; the window's video thumbnails, `manager/drawer-and-media.md` R27), affiliates, support (`githubSponsors`, `temPix`), `cursos` (true only with `config.cursos.mostrar === true`) and `github` (`repo`, `stars`, `forks`), the product repository counts of `repo.json` (R23) that the window shows ([../manager/community.md](../manager/community.md) R11), added by `githubOf` after the counts are read: a `repo` that is not `owner/name` leaves `github` out, a count that is not a whole number of 0 or more goes as `null`. The feed bundled in the agent package has no `github`.
R8. The feed only accepts a package at `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (old name, owner transition), with a 64-hex sha256. `Howlks/specialist-agent` is another repository and is refused. Otherwise `url` and `sha256` are empty. Same rule as `operations/supply-chain.md` R4.
R9. The feed carries only public data, field by field: never the person in charge, the email, the CNPJ or the Pix key.
R10. `npm.json` stores the version published on npm, only if it is 3 or newer. Without internet or on error: empty.
R11. `config.cursos.supabaseAnonKey` with a secret key (`sb_secret_` or the `service_role` role) stops the build.
R12. `scripts/build.mjs` is a shortcut for `data.mjs`.
R13. `npm run build` runs `data.mjs`, the site build and `scripts/maintenance.mjs`, in that order.
R14. Optional inputs, with an empty default when missing: `data/courses.json` (`{ versao: 1, cursos: [] }`), `data/security.json` (`{ conteudo: {} }`) and `data/security-review.json` (`{}`).
R15. Seal: `security.checkedAt` falls back to `estatisticas.atualizadoEm` when missing. Every item, of any kind, takes its repository's scan record (`operations/catalog-security.md` R4, R13); a repository with only package findings (`npx`, `uvx`) brings only those, with `conteudo` not checked. `starThreshold` comes from `config.curadoria.limiteEstrelas`, with default 500.
R16. Risk gate: an item with effective seal `risco` (the curation review overrides the robot) and without `advanced` gets `advanced: 1` and the `risk` warning in PT and EN, and leaves the regular packs; a pack whose items are all at risk becomes advanced use with the risk warning. Details in `operations/catalog-security.md` (R14).
R17. `validateCourses` is part of the same check: `cursos` list required; `id` in lowercase letters, digits and hyphen, no repeats; `status` `em-breve` or `aberto`; title on the course, the module and the lesson; at least one module and one lesson per module; `checkout`, when present, with `https://`; the video of a preview lesson only as a YouTube id or link; `packs`, when present, a list of catalog pack ids with no repeats, which the public file carries only when it has ids (`site/pack-page.md` R5).
R18. `catalog/courses.json` carries only `id`, `status`, `titulo`, `subtitulo`, `nivel`, `duracao`, `preco`, `checkout`, `certificado`, `gratis`, `en` and `modulos`. The video only goes in the lesson with `previa`, reduced to the YouTube id. `checkout` without `https://` goes out empty.
R19. `checkCoursesConfig` also checks: `supabaseUrl` only as `https://<host>[:porta]` or `http://localhost`/`127.0.0.1`; URL and key come together; `listaEspera` with `https://`; `bucket` only with lowercase letters, digits, dot, hyphen and underscore; `login`, when present, a non-empty list with only `google` and `email`.
R20. `npm test` goes through `data.mjs` via `npm run build`.
R21. Only `catalog/catalog.json` is versioned; the other six are in `.gitignore`. The test requires `catalog/catalog.json` to equal the generated output.
R22. The site build and dev stop with exit code 1 if any of the seven files in `catalog/` is missing (`apps/web/scripts/prepare.mjs`, via `predev` and `prebuild`).
R23. `repo.json` holds the product repository (`Howlks/specialist-gerenciador`) with its stars and forks, read from the public GitHub API without a token, for the site's GitHub link ([../site/github-stars.md](../site/github-stars.md)). Without internet, on the API limit or on any error the counts are `null` and the build goes on. It also holds `contributors`, the list of the community page ([../site/community-hub.md](../site/community-hub.md) R8): the code authors from the public contributors API without a token (no `Bot` accounts, no logins ending in `[bot]`), then the authors of the packs of `data/community.json` that the showcase shows (a title, a `https://github.com/` address and at least one item still in the catalog), each with `login`, `avatar` (only from `https://avatars.githubusercontent.com/`) and `roles` (`code`, `pack` or both); `null` on any error, and the build goes on. A `data/community.json` with invalid JSON stops the data step with the "Dados parados" message, like the other inputs. It also holds `releases`, the newest product releases for the news page ([../site/news.md](../site/news.md) R3), from the public releases API without a token; an empty list on any error, and the build goes on.
R24. `community.json` is the public feed of the community packs, with English keys: `{ version: 1, generatedAt, packs: [{ number, title, author: { login, avatar }, url, createdAt, items }] }`, with `generatedAt` the time of the data build (ISO 8601) and `packs` the packs of `data/community.json` that the showcase shows, already checked by the core rule (`operations/community-showcase.md` R21, R22), in the order of the file. Without `data/community.json`, `packs` is empty. The site serves it as `/community.json` (`site/routes-and-static-export.md` R3) for the window and anyone else.
R25. `newsletter.json` holds the published newsletters, with English keys: `{ issues: [{ week, title, titleEn, blocks }] }`, newest week first. The input is the `.md` files of `data/newsletter/`; a file with `published: false` never goes in, and a file the rules refuse stops the build like any other problem (R3; `operations/weekly-newsletter.md` R9 to R11). Without the folder, `issues` is empty. The newsletter pages read the file at build time (`site/newsletter.md`).

## Files

- `scripts/data.mjs:271` — `generateData`; `:347` — `readInputs`; `:360` — `main`; `:45` — `npmVersion`; `:60` — `repoStats`; `:116` — `mergeContributors`; `:163` — `contributorList` (R23); `:287` — `createHash`, the `catalogo.sha256` of the feed (R7)
- `packages/core/src/community.ts` — `readCommunityPacks` and `buildCommunityFeed` (R24)
- `packages/core/src/newsletter.ts` — `newsletterIssues` (R25)
- `scripts/public-catalog.mjs:43` — `buildPublicCatalog`; `:17` — `sealOf`; `:36` — `gateRisk`
- `scripts/feed-app.mjs:13` — `agentPackage`; `:20` — `buildAppFeed`; `:50` — `githubOf` (R7)
- `scripts/courses.mjs:33` — `validateCourses`; `:73` — `buildPublicCourses`; `:117` — `checkCoursesConfig`
- `apps/web/scripts/prepare.mjs:18` — checks the files in `catalog/`
- `apps/web/scripts/feed-hash.mjs` — `feedHashProblem`, run by `apps/web/scripts/post-build.mjs:68` on the export (R7)
- `package.json` — scripts `data`, `build`, `dev`, `typecheck`, `app:preview`, `test`
- `.gitignore:11-17` — `catalog/app.json`, `catalog/courses.json`, `catalog/npm.json`, `catalog/repo.json`, `catalog/community.json`, `catalog/newsletter.json`, `catalog/tips.json`

## Tests

- `apps/web/test/data.test.ts` — catalog equal to the versioned one, a public catalog the core refuses stops the build and a file with invalid JSON is named (R3), gate, feed (the `catalogo.sha256` of the catalog text, also in `apps/web/test/export.test.ts` against the exported `/catalog.json`; with `app.videoThumbnails` only as `true` and the `github` counts only as `owner/name` with whole counts, R7), public courses, secret key, npm version, GitHub counts and contributors (R23), `/community.json` equal to `catalog/community.json` with the shown packs (R24), the published newsletters and each thing about them that stops the build (R25), `newsletter.json` in the list of `prepare.mjs` and in `.gitignore` (R21, R22)
- `apps/web/test/feed-hash.test.ts` — the export check of R7: the same hash passes; another hash, none and an `app.json` that is not JSON stop the build
- `tests/test-security.mjs` — public catalog with the seal and without code snippets; risk gate and review

## Known failures

- `data/config.json:54` points the package to `HerbertJulio/specialist-agent`. This is intentional (owner transition) and depends on the GitHub redirect.
