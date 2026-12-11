# packages/brand

The brand of the site and the manager: colors and sizes as CSS variables (`tokens.css`), the fonts (`fonts/`, with `fonts.css` and their licenses) and the logos (`logos/`). No code file.

## Work here

- `npm run check -- brand web manager` before a commit: the brand has no test of its own; the site and the manager use it.
- The others take the files only through `exports`: `@specialist-agent/brand/tokens.css`, `fonts.css`, `fonts/*` and `logos/*` (`docs/specs/operations/method-gates.md` R3). The manager imports them in `apps/manager/src/interface/src/styles/global.css`; the site copies the logos and the fonts to its `public/` before each build (`apps/web/scripts/prepare.mjs`).

## Watch out

- A token renamed or removed breaks the CSS Modules of the site and of the manager that use it: search both first. The manager overrides some tokens in `apps/manager/src/interface/src/styles/app-tokens.css`.
- The fonts are files of this repository under the OFL; no font loads from another server.
