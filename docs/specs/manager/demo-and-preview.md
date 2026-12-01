# Window demo and preview

> Status: ready · Area: manager

## What it does

The same window runs without the agent, with sample data. It is used to develop the screens, take screenshots and run the interface tests. It does not go into the published package.

## Rules

R1. The build flag `__SA_DEMO__` swaps the real API for the demo one. In the real app (`vite.config.ts`, flag `'false'`) the demo does not even go into the build.
R2. The demo uses the real catalog (`catalog/catalog.json`) and fake data for installed items, status, usage, PC, queue, versions, what's new and account. "Na web" (On the web) keeps everything in memory only.
R3. In the demo there is no window key and no service worker.
R4. Scenarios through the URL: `?cenario=conta` (account signed in), `?cenario=atualizacao` (new version ready: the next minor of the app version, always greater than it), `?cenario=limpo` (no affiliate). It accepts several, separated only by a comma: a space after the comma is not trimmed and the name does not match.
R5. `npm run demo` (in `apps/gerenciador`) serves the demo at `http://localhost:5199`, fixed port. `npm run demo:build` builds the demo in `apps/gerenciador/dist-demo/`.
R6. `npm run previa` builds `apps/gerenciador/dist-previa/app-previa.html`: a single HTML file, with the code, styles and fonts inside, and title `Specialist Agent App`. At the root, `npm run app:previa` builds the data first.
R7. In the demo, `boot` returns `demo: true`, and external links open in a new tab through the browser itself, without going through the API `open`.
R8. The interface tests mount the window on the demo API (`createDemoApi`). `vitest.config.ts` turns on `__SA_DEMO__` in every manager test. The exception is `janela.test.tsx`, which also tests the real API (`criarApiHttp`, `reivindicarJanela`) with a fake `fetch`.
R9. Running the real manager from the source code: `npm run app` (root) builds the data (`scripts/dados.mjs`), packs the CLI and opens the manager without installing; `npm run app -- --instalar` installs like `npx`.
R10. Without `--instalar`, if an installed agent is already up, that one answers: stop it first with `specialist-agent agente parar`. With `--instalar`, an agent that is up with a version lower than the source code's is stopped and started again.
R11. In the demo, URL requests (`?instalar`, `?codigo`, `?remover`, `?desligar`, `?voltar`) work as in the app.
R12. In the demo, the version shown is the one in `apps/gerenciador/package.json`.
R13. Sample installed items that point to an item outside the real catalog are dropped; those without a catalog item stay.

## Files

- `apps/gerenciador/src/interface/src/api/client.ts:5` — choice between real API and demo
- `apps/gerenciador/src/interface/src/api/demo/index.ts:19` — scenarios, version and fake API
- `apps/gerenciador/src/interface/src/api/demo/data.ts:60` — sample data; filter by the catalog
- `apps/gerenciador/src/interface/src/api/demo/jobs.ts`, `apps/gerenciador/src/interface/src/api/demo/account.ts`, `apps/gerenciador/src/interface/src/api/demo/versoes.ts` — fake queue, account and versions
- `apps/gerenciador/src/interface/src/main.tsx:20` — no service worker and no key in the demo; URL requests
- `apps/gerenciador/src/interface/src/components/ExternalLink.tsx:24` — external link in the demo
- `apps/gerenciador/vite.demo.config.ts:12` — flag, port, outputs and embedded fonts
- `apps/gerenciador/scripts/previa.mjs:13` — single HTML
- `scripts/app.mjs:15` — running the manager from the source code
- `packages/cli/src/agente/abrir.ts:49` — restart an older agent that is up

## Tests

- `apps/gerenciador/tests/interface/*.test.tsx` — the window on the demo.
- `apps/gerenciador/tests/interface/janela.test.tsx:19` — real API with a fake `fetch`, including the 403 `confirmar`.
- `apps/gerenciador/tests/interface/textos-e-ci.test.ts` — the `atualizacao` scenario offers a version greater than the app's (R4, R12).
- No test for the other scenarios (R4), the preview (R6) and `npm run app` (R9, R10).

## Known failures

- No interface test runs against the real agent: the real API is only proven with a fake `fetch` (`apps/gerenciador/tests/interface/janela.test.tsx:35`). A drift between agent and window only shows in the agent tests.
- The comment says `limpo` removes sponsorship, affiliate and Pro, but the code only empties `afiliados` (`apps/gerenciador/src/interface/src/api/demo/index.ts:18`, `:59`).
