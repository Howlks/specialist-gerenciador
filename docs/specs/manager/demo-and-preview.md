# Window demo and preview

> Status: ready · Area: manager

## What it does

The same window runs without the agent, with sample data. It is used to develop the screens, take screenshots and run the interface tests. It does not go into the published package.

## Rules

R1. The build flag `__SA_DEMO__` swaps the real API for the demo one. In the real app (`vite.config.ts`, flag `'false'`) the demo does not even go into the build.
R2. The demo uses the real catalog (`catalog/catalog.json`) and fake data for installed items, status, usage, PC, queue, versions, what's new and account. "Na web" (On the web) keeps everything in memory only.
R3. In the demo there is no window key and no service worker.
R4. Scenarios through the URL: `?scenario=account` (account signed in), `?scenario=update` (new version ready: the next minor of the app version, always greater than it), `?scenario=clean` (no affiliate), `?scenario=claude-old` (Claude Code 2.1.29, below the minimum, with the banner of `claude-code-version.md` R10) and `?scenario=claude-perm` (with `claude-old`, the last Update Claude ended with a permission error). The Update Claude job of the demo runs nothing: it ends with the minimum version (`claude-code-version.md` R13). It accepts several, separated only by a comma: a space after the comma is not trimmed and the name does not match.
R5. `npm run demo` (in `apps/manager`) serves the demo at `http://localhost:5199`, fixed port. `npm run demo:build` builds the demo in `apps/manager/dist-demo/`.
R6. `npm run preview` (in `apps/manager`) builds `apps/manager/dist-previa/app-previa.html`: a single HTML file, with the code, styles and fonts inside, and title `Specialist Agent App`. At the root, `npm run app:preview` builds the data first.
R7. In the demo, `boot` returns `demo: true`, and external links open in a new tab through the browser itself, without going through the API `open`.
R8. The interface tests mount the window on the demo API (`createDemoApi`). `vitest.config.ts` turns on `__SA_DEMO__` in every manager test. The exception is `window.test.tsx`, which also tests the real API (`createHttpApi`, `claimWindow`) with a fake `fetch`.
R9. Running the real manager from the source code: `npm run app` (root) builds the data (`scripts/data.mjs`), packs the CLI and opens the manager without installing; `npm run app -- --install` installs like `npx`.
R10. Without `--install`, if an installed agent is already up, that one answers: stop it first with `specialist-agent agent stop`. With `--install`, an agent that is up with a version lower than the source code's is stopped and started again.
R11. In the demo, URL requests (`?instalar`, `?codigo`, `?remover`, `?desligar`, `?voltar`) work as in the app.
R12. In the demo, the version shown is the one in `apps/manager/package.json`.
R13. Sample installed items that point to an item outside the real catalog are dropped; those without a catalog item stay.
R14. The demo writes its texts in the language of the window, also after the language changes in the settings: the plan, the jobs and the default profiles. A rule in the plan shows its file and its text, or why it stays out, as in the agent (`install-plan-and-advanced-use.md` R25).

## Files

- `apps/manager/src/interface/src/api/client.ts:5` — choice between real API and demo
- `apps/manager/src/interface/src/api/demo/index.ts:19` — scenarios, version and fake API
- `apps/manager/src/interface/src/api/demo/data.ts:60` — sample data; filter by the catalog
- `apps/manager/src/interface/src/api/demo/jobs.ts`, `apps/manager/src/interface/src/api/demo/account.ts`, `apps/manager/src/interface/src/api/demo/versions.ts` — fake queue, account and versions
- `apps/manager/src/interface/src/main.tsx:20` — no service worker and no key in the demo; URL requests
- `apps/manager/src/interface/src/components/ExternalLink.tsx:24` — external link in the demo
- `apps/manager/vite.demo.config.ts:12` — flag, port, outputs and embedded fonts
- `apps/manager/scripts/preview.mjs:13` — single HTML
- `scripts/app.mjs:15` — running the manager from the source code
- `packages/cli/src/agent/open.ts:49` — restart an older agent that is up

## Tests

- `apps/manager/tests/interface/*.test.tsx` — the window on the demo.
- `apps/manager/tests/interface/window.test.tsx:20` — real API with a fake `fetch`, including the 403 `confirm`.
- `apps/manager/tests/interface/texts-and-ci.test.ts` — the `update` scenario offers a version greater than the app's (R4, R12).
- `apps/manager/tests/interface/claude-code.test.tsx` — the demo's Update Claude fake runs nothing and ends at the minimum (R4).
- `apps/manager/tests/interface/demo-language.test.ts` — the language of the window, and a text in every step of every item (R14).
- No test for the other scenarios (R4), the preview (R6) and `npm run app` (R9, R10).
- No test runs the window against the real agent: the real API is only proven with a fake `fetch`, and the shared `CALLS` and `EVENTS` (`apps/manager/src/shared/api.ts`) are the contract both sides compile against.

## Known failures

None.
