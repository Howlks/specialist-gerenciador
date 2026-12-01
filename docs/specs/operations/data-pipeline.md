# Data pipeline

> Status: ready · Area: operations

## What it does

`node scripts/dados.mjs` checks the catalog, the courses and the config in `data/` and generates in `catalog/` the public files that the site publishes and that the terminal and the manager use. It runs before `build`, `dev`, `typecheck` and `app:previa`.

## Rules

R1. Input, edited by hand or by a robot: `data/catalogo.json`, `data/estatisticas.json`, `data/config.json`, `data/cursos.json`, `data/seguranca.json`, `data/seguranca-revisao.json`.
R2. Output, always generated: `catalog/catalog.json`, `catalog/app.json`, `catalog/cursos.json`, `catalog/npm.json`. Do not edit by hand.
R3. Any validation problem stops everything with exit code 1, the message `Dados parados` and the list of problems. Nothing is written halfway.
R4. `catalog.json`: each item gets complete `os`, `deps` and `need`, `gh` (from the stats) and `seg` (security seal).
R5. `atualizadoEm` of the public catalog is the one from the stats. `site` comes from `config.marca.url`.
R6. Security findings go out without `trecho` and without `linha`: third-party code does not go to the site.
R7. `app.json` is the agent feed: `app.versao`, `app.agente` (`url`, `sha256`), affiliates, support (`githubSponsors`, `temPix`) and `cursos` (true only with `config.cursos.mostrar === true`).
R8. The feed only accepts a package at `https://github.com/Howlks/specialist-gerenciador/releases/download/<tag>/<file>.tgz` or `https://github.com/HerbertJulio/specialist-agent/releases/download/<tag>/<file>.tgz` (old name, owner transition), with a 64-hex sha256. `Howlks/specialist-agent` is another repository and is refused. Otherwise `url` and `sha256` are empty. Same rule as `operations/supply-chain.md` R4.
R9. The feed carries only public data, field by field: never the person in charge, the email, the CNPJ or the Pix key.
R10. `npm.json` stores the version published on npm, only if it is 3 or newer. Without internet or on error: empty.
R11. `config.cursos.supabaseAnonKey` with a secret key (`sb_secret_` or the `service_role` role) stops the build.
R12. `scripts/build.mjs` is a shortcut for `dados.mjs`.
R13. `npm run build` runs `dados.mjs`, the site build and `scripts/manutencao.mjs`, in that order.
R14. Optional inputs, with an empty default when missing: `data/cursos.json` (`{ versao: 1, cursos: [] }`), `data/seguranca.json` (`{ conteudo: {} }`) and `data/seguranca-revisao.json` (`{}`).
R15. Seal: `seg.verificadoEm` falls back to `estatisticas.atualizadoEm` when missing. An item that is not scanned (kind outside `plugin`, `mod`, `skill`, `mcp`) gets only the package findings (`npx`, `uvx`). `limiteEstrelas` comes from `config.curadoria.limiteEstrelas`, with default 500.
R16. Risk gate: an item with effective seal `risco` (the curation review overrides the robot) and without `avancado` gets `avancado: 1` and the `risco` warning in PT and EN, and leaves the regular packs. Details in `operations/catalog-security.md` (R14).
R17. `validarCursos` is part of the same check: `cursos` list required; `id` in lowercase letters, digits and hyphen, no repeats; `status` `em-breve` or `aberto`; title on the course, the module and the lesson; at least one module and one lesson per module; `checkout`, when present, with `https://`; the video of a preview lesson only as a YouTube id or link.
R18. `catalog/cursos.json` carries only `id`, `status`, `titulo`, `subtitulo`, `nivel`, `duracao`, `preco`, `checkout`, `certificado`, `gratis`, `en` and `modulos`. The video only goes in the lesson with `previa`, reduced to the YouTube id. `checkout` without `https://` goes out empty.
R19. `checarConfigCursos` also checks: `supabaseUrl` only as `https://<host>[:porta]` or `http://localhost`/`127.0.0.1`; URL and key come together; `listaEspera` with `https://`; `bucket` only with lowercase letters, digits, dot, hyphen and underscore; `login`, when present, a non-empty list with only `google` and `email`.
R20. `npm test` goes through `dados.mjs` via `npm run build`.
R21. Only `catalog/catalog.json` is versioned; the other three are in `.gitignore`. The test requires `catalog/catalog.json` to equal the generated output.
R22. The site build and dev stop with exit code 1 if any of the four files in `catalog/` is missing (`apps/web/scripts/preparar.mjs`, via `predev` and `prebuild`).

## Files

- `scripts/dados.mjs:37` — `gerarDados`; `:47` — `principal`; `:25` — `versaoNoNpm`
- `scripts/catalogo-publico.mjs:34` — `montarCatalogoPublico`; `:13` — `seloDe`; `:29` — `travarRisco`
- `scripts/feed-app.mjs:11` — `pacoteAgente`; `:18` — `montarFeedApp`
- `scripts/cursos.mjs:29` — `validarCursos`; `:57` — `montarCursosPublicos`; `:99` — `checarConfigCursos`
- `apps/web/scripts/preparar.mjs:14` — checks the files in `catalog/`
- `package.json` — scripts `dados`, `build`, `dev`, `typecheck`, `app:previa`, `test`
- `.gitignore:11-13` — `catalog/app.json`, `catalog/cursos.json`, `catalog/npm.json`

## Tests

- `apps/web/test/dados.test.ts` — catalog equal to the versioned one, gate, feed, public courses, secret key, npm version
- `tests/test-seguranca.mjs` — public catalog with the seal and without code snippets; risk gate and review

## Known failures

- `data/config.json:54` points the package to `HerbertJulio/specialist-agent`. This is intentional (owner transition) and depends on the GitHub redirect.
- Invalid JSON in `data/cursos.json` is read outside the `try` (`scripts/dados.mjs:48`): the script crashes with the raw Node error, without `Dados parados` and without the list of problems. It writes nothing, but the message does not say which file to check.
