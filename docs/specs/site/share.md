# Share an item or a pack

> Status: ready · Area: site

## What it does

The item page and the pack page have "Compartilhar" ("Share") at the right of the trail. It opens a menu of plain links to each network's own share page and "Copiar link" ("Copy link"). On a touch screen with the system share sheet, the button opens the sheet instead, where Instagram and the other apps of the phone are. A link to an item page shows the item's own share image, drawn at build time; a pack page shows its cover ([pack-cover.md](pack-cover.md)). It is part of phase 2 of "Descobrir num lugar só".

## Rules

R1. The address shared is the page on the site's own domain (`brand.url` + `/items/<id>` or `/packs/<id>`), with no language or other parameter (`shareUrl`). Without `brand.url`, it is the path, and "Copiar link" and the system sheet use the address of the tab. The text is "<name> no <marca>" ("<name> on <marca>"), with the item or pack name in the page language.
R2. The menu, in this order: WhatsApp (`wa.me`), LinkedIn (`share-offsite`), X (`intent/tweet`), Reddit (`submit`), Facebook (`sharer.php`), Threads (`intent/post`) and Bluesky (`intent/compose`), each with the address and the text encoded (`shareLinks`), each in a new tab with `rel="noopener noreferrer"`. They are plain links: nothing of a network loads before a click, and no cookie of theirs enters the site. Under them, "Copiar link".
R3. On a screen whose main pointer is coarse (`(pointer: coarse)`) and with `navigator.share`, the button opens the system sheet with the name, the text and the address, and the menu stays closed. With a mouse, it opens the menu. A sheet the user closes is not an error.
R4. The menu is a `details` element: the button is its `summary`, so it works with the keyboard and without the script. Esc closes it and gives the focus back to the button; a click outside closes it.
R5. "Copiar link" writes the address to the clipboard and says "Link copiado" ("Link copied") in a toast; when the browser refuses, the toast says it could not. The menu closes.
R6. Each catalog item has a share image at `/og/items/<id>.png`, a PNG of 1200 by 630 (the size of the covers, [pack-cover.md](pack-cover.md) R1), drawn at build time by `next/og` from a route with one static file per item; any other id gives 404. The item page's `og:image` and `twitter:image` point to it ([item-page.md](item-page.md) R3). The build stops when an item has no image or one of another size (`scripts/post-build.mjs`).
R7. The image is in Portuguese, whatever the language of the page's HTML (English, `site/language.md` R4), on the dark ground of `/og.png`: the logo and "Specialist Agent" at the top; at the left, the item name in Unbounded (96 pixels, 80 from 15 characters, 64 from 25, and smaller when its longest word does not fit in 740 pixels; cut at 40 characters), what it does (`what`, otherwise `sub`; cut at 120 characters on a word, with an ellipsis), the kind and the repository; at the right, the icon of the kind (the one of the item header) in copper; at the bottom, the domain. Nothing in it exists only in it: the page in Portuguese has every word.
R8. The image uses only files of the project: Unbounded, Figtree and JetBrains Mono in WOFF at `packages/brand/og-fonts/` (`next/og` does not read WOFF2; SIL OFL 1.1, the same license texts as `packages/brand/fonts/`) and `packages/brand/logos/logo.svg`. Nothing is fetched.
R9. `ShareRow` shows the same links in the open, for the pages made to be passed on: the share box of My setup, the shared pack and the profile maker. It gets a full address and a name; the rules of R2 hold.
R10. The pages people pass on (`PAGE_IMAGES`: `/pack`, `/setup`, `/community`, `/profiles`, `/creators`) have a share image each, `/og/pages/<page>.png`, with the layout, language and files of R7 and R8 and a fixed text; `routeMetadata` uses it. The build stops when one is missing or has another size.

## Files

- `apps/web/src/features/share/ShareMenu.tsx` — `shareLinks`, `shareUrl`, `ShareMenu`, `WithShare` (R1 to R5)
- `apps/web/src/features/items/ItemPage.tsx` and `apps/web/src/features/packs/PackPage.tsx` — the button beside the trail
- `apps/web/src/lib/i18n/texts/share.ts` — the screen texts
- `apps/web/src/app/og/items/[file]/route.tsx` — one image per item (R6)
- `apps/web/src/features/share/item-image.tsx` — `itemImageText`, `clip`, `ItemImage` (R7), `PageImage` (R10)
- `apps/web/src/app/og/pages/[file]/route.tsx` — one image per page (R10); `apps/web/src/features/share/ShareRow.tsx` — `ShareRow` (R9)
- `apps/web/src/features/share/item-image.server.ts` — `itemImageFiles`, the fonts and the logo (R8)
- `apps/web/src/lib/seo.ts` — `itemImage`, `itemMetadata` (R6)
- `apps/web/src/components/Icon.tsx` — `KIND_ICON`, `iconSvg` (R7)
- `apps/web/scripts/post-build.mjs` — the build stops without the images (R6)

## Tests

- `apps/web/test/share.test.tsx` — the links and their encoding, the address; the menu on the item page and on the pack page, the new tabs, Esc and a click outside, "Copiar link" and its toast, the system sheet on a touch screen and the menu with a mouse, English (R1 to R5)
- `apps/web/test/item-image.test.tsx` — one file per item, the item page's image, the text and its cuts, the name sizes, 404 outside the catalog (R6, R7)
- `apps/web/test/export.test.ts` — after a build: a 1200 by 630 PNG per item and the `og:image` of an item page (R6)
- The drawing was looked at for a short name, a long name and a long word. jsdom cannot draw it (`next/og` needs Node's own `Uint8Array`), so the unit tests stop before the drawing.

## Known failures

- Instagram has no share page for the web: it is reached only through the system sheet on a phone.
