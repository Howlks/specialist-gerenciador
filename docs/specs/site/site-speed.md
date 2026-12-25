# Site speed

> Status: ready · Area: site

## What it does

The first screen of every page comes ready in its HTML. This spec keeps it there: the text the visitor sees first is the one that stays, nothing moves when the fonts and the JavaScript arrive, and the weight of each type of page has a limit checked on every pull request.

## Rules

R1. Hydration keeps the page the HTML brought: no element of it is thrown away and built again. A component around the page (a provider, a layout) renders the same tree before and after the mount; what exists only in the browser goes next to the page, not around it. When this breaks, the browser counts the largest text from the moment the JavaScript finishes, not from the first paint.
R2. Until a font of ours arrives, the text uses a system font sized like it (`size-adjust`, `ascent-override`, `descent-override`), so the lines break in the same place. "Figtree Fallback" and "Unbounded Fallback" use Arial or Liberation Sans, "Figtree Fallback Roboto" and "Unbounded Fallback Roboto" use Roboto (Android). All but the Arial ones of Unbounded cover only the characters of our Latin files: any other character keeps the system font it had. JetBrains Mono has none, because the system fonts for code have almost its width.
R3. What only the browser knows does not push the page. A block with one version for the computer and another for the phone has both in the HTML, and `html.phone`, set by a script before the first paint, picks one. A page whose content comes from the address or from the account (`/account`, `/compare`, `/pack`) has `data-filling` until then, and its footer shows together with the content; without JavaScript the footer is always there.
R4. The legal pages and the item reports do not load the catalog, the texts nor the site's components: `TopButton` and `CubeParts` are apart from `BackToTop` and `Logo` for that.
R5. The build groups the CSS by route (`cssChunking` in `next.config.ts`), so a page gets fewer files and less CSS it does not use.
R6. The weight of a page is the gzip of the JavaScript and of the CSS its HTML asks for, each file once, without the ones for old browsers. The file with the catalog counts apart, by item and pack, because it grows with every new item and that is not a problem of the page.
R7. Each type of page has a budget in `BUDGET`, a little above what it weighs today. `npm test` fails when a page goes over, when the catalog takes more bytes per item than `CATALOG_BYTES_PER_ENTRY`, or when a page with no use for the catalog loads it, and says which page and how much. It is a check of weight only: no speed score decides anything. When a feature is worth its weight, the same pull request raises the number, and the reason goes in it.

## Files

- `apps/web/src/features/account/AccountProvider.tsx:77` — the account next to the page (R1)
- `packages/brand/fonts/fonts.css:164` — the system fonts sized like ours (R2); `packages/brand/tokens.css:8` — `--display`; `:9` — `--body`, with them after our fonts
- `apps/web/src/features/layout/phone-script.ts:5` — `phoneScript`; `apps/web/src/features/app/AppCard.tsx:39` — `AppCard`, the block with two versions (R3)
- `apps/web/src/features/layout/Footer.module.css:4` — the footer waits for the content (R3)
- `apps/web/src/features/layout/TopButton.tsx:25` — `TopButton`; `apps/web/src/components/CubeParts.tsx:21` — `CubeParts` (R4)
- `apps/web/next.config.ts:16` — `cssChunking` (R5)
- `apps/web/scripts/page-weight.mjs:14` — `BUDGET`; `:31` — `CATALOG_BYTES_PER_ENTRY`; `:47` — `pageWeight`; `:56` — `overBudget` (R6, R7). Run after a build, it prints the table.

## Tests

- `apps/web/test/hydration.test.tsx` — every element of the HTML is still there after the hydration, with and without the Google account (R1)
- `apps/web/test/home.test.tsx` — the system fonts and their order (R2)
- `apps/web/test/site-speed.test.tsx` — the phone version, and the footer of a page that is being filled (R3)
- `apps/web/test/export-weight.test.ts` — the budget on the exported site, and the check itself (R4, R6, R7)

## Known failures

None.
