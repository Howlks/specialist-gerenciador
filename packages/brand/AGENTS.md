# packages/brand

The brand of the site and the manager: colors and sizes as CSS variables (`tokens.css`), the fonts (`fonts/`, with `fonts.css` and their licenses) and the logos (`logos/`). No code file.

## Work here

- `npm run check -- brand` before a commit.
- The others take the files only through `exports`: `@specialist-agent/brand/tokens.css`, `fonts.css`, `fonts/*` and `logos/*` (`docs/specs/operations/method-gates.md` R3). The site copies the logos and the fonts to its `public/` before each build (`apps/web/scripts/prepare.mjs`).

## Watch out

- The colors are the owner's: no color is added or changed without the owner's decision.
- A token renamed or removed breaks the CSS Modules of the site and of the manager that use it: search both first.
- The fonts are files of this repository under the OFL; no font loads from another server.
