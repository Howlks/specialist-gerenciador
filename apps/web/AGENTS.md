# apps/web

The site: Next.js with a static export to GitHub Pages, published by "Publish site" after each merge to `v3` that touches it. It never talks to the local agent: its buttons open a `specialist-agent://` link or the manager on `127.0.0.1`.

## Work here

- `npm run check -- web` before a commit: the types, then the tests (`test/`, Vitest).
- `npm run dev` at the root builds the data, then serves the site on port 4321. `scripts/prepare.mjs` runs first (the brand files into `public/`; it stops when the data was not built) and `scripts/post-build.mjs` after a build (what Pages needs).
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
- Only erasable TypeScript (`erasableSyntaxOnly`): no `enum`, no `namespace`.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
