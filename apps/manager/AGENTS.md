# apps/manager

The local manager: an agent in Node that listens only on `127.0.0.1:47821` and does the work (scan, install, update, remove, account, its own update), and a React window (PWA) that asks the agent. It ships inside the npm package (`packages/cli`).

## Work here

- `npm run check -- manager` before a commit: the types of the agent and of the window, then the tests (`tests/`, Vitest).
- `npm run app` at the root opens the manager from the code. `npm run demo -w @specialist-agent/manager` opens the window with sample data and no agent.
- The behavior is in `docs/specs/manager/`; the security rules of the agent are in `docs/APP.md`.

## Boundaries

- `src/agent` and `src/interface` never import each other; both may import `src/shared`, which imports neither (`docs/specs/operations/method-gates.md` R4).
- No import of the site or of the terminal (R2). Rules come from `@specialist-agent/core` and accounts from `@specialist-agent/sync`, by package name and only through their `exports` (R3).

## Where things are

- The API: the paths in `src/shared/routes.ts`, the types in `src/shared/api.ts`, the events on `/api/events`. The Portuguese paths of 3.2.0 answer only through `src/agent/legacy-api.ts`.
- Screen texts: `src/interface/src/i18n/`, Portuguese and English with the same keys.

## Watch out

- Nothing changes on the user's machine without the user confirming, and a configuration file of another tool that could not be read is never rewritten.
- The tests use a made-up home folder: never point a test or a try at the real one.
