# apps/web

The site: Next.js with a static export to GitHub Pages, published by "Publish site" after each merge to `v3` that touches it. It never talks to the local agent: its buttons open a `specialist-agent://` link or the manager on `127.0.0.1`.

## Work here

- `npm run check -- web` before a commit: the types, then the tests (`test/`, Vitest).
- `npm run dev -w @specialist-agent/web` serves it on port 4321. `scripts/prepare.mjs` runs before (the brand files into `public/`, the data check) and `scripts/post-build.mjs` after the build (what Pages needs, the old file names). `npm run build` at the root builds the data first.
- The behavior is in `docs/specs/site/`.

## Boundaries

- In `src` the layers point one way: `app`, then `features`, then `components` and `lib`. `components` and `lib` import no feature, and nothing outside `app` imports it (`docs/specs/operations/method-gates.md` R5).
- No import of the manager or of the terminal (R2). Rules from `@specialist-agent/core`, accounts from `@specialist-agent/sync`, colors and fonts from `@specialist-agent/brand`, only through their `exports` (R3).

## Where things are

- One folder per feature in `src/features/`, with CSS Modules and the brand tokens.
- Screen texts in `src/lib/i18n/`, Portuguese and English.

## Watch out

- Static export: no server route and no code that runs on a request.
- A feature without its configuration stays hidden; no "em breve" (Coming soon), except on the Support page.
- The security seal says "analisado" (analyzed), never "seguro" (safe).
