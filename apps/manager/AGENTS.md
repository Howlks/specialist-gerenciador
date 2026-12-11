# apps/manager

The local manager: an agent in Node that listens only on `127.0.0.1` (port 47821, or the next free one) and does the work (scan, install, update, remove, account, its own update), and a React window (PWA) that asks the agent. It ships inside the npm package (`packages/cli`).

## Work here

- `npm run check -- manager` before a commit: the types of the agent and of the window, then the tests (`tests/`, Vitest).
- `npm run app` at the root builds the package and opens the manager from the code; an installed agent that is already running answers instead (`specialist-agent agent stop` first). Never `npm run app -- --instalar`: it really installs.
- `npm run demo -w @specialist-agent/manager` opens the window with sample data and no agent.
- The behavior is in `docs/specs/manager/`; the security rules of the agent are in `docs/APP.md`.

## Boundaries

- `src/agent` and `src/interface` never import each other; both may import `src/shared`, which imports neither (`docs/specs/operations/method-gates.md` R4).
- No import of the site or of the terminal (R2). Rules from `@specialist-agent/core`, accounts from `@specialist-agent/sync`, tokens and fonts from `@specialist-agent/brand`, only through their `exports` (R3).

## Where things are

- The API: the paths in `src/shared/routes.ts`, the types in `src/shared/api.ts`, the events on `/api/events`. The Portuguese paths of 3.2.0 answer only through `src/agent/legacy-api.ts`.
- Screen texts in `src/interface/src/i18n/`, Portuguese and English with the same keys; the window's own tokens in `src/interface/src/styles/app-tokens.css`.
- The made-up home folder of the tests: `tests/temp-folder.ts`. Never point a test or a try at the real one.
- A feature without its configuration stays hidden; no "em breve" (Coming soon).
- Only erasable TypeScript (`erasableSyntaxOnly`), imports with the `.ts` extension: no `enum`, no `namespace`.
