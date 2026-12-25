# Pack cover

> Status: ready · Area: site and operations

## What it does

Each official pack has a cover, like the box of a game expansion. The cover shows on the card, on the pack page and in the link's share image. A pack without a cover of its own uses the cover of its theme; a theme without a cover uses the default image.

## Rules

R1. The cover is a versioned file at `apps/web/public/covers/<id>.png`, 1200 by 630 pixels and up to 200 KB (204,800 bytes). The theme cover is at `apps/web/public/covers/theme-<theme>.png`, with the same size. A file whose name starts with a dot is not a cover.
R2. The build stops, with the list of errors, when: the file name is not `<pack id>.png` nor `theme-<key in themes>.png`, with the extension in lowercase; the image is not 1200 by 630; the file is over 200 KB; it is not a PNG; or the entry is a folder. A pack whose id is `theme-<key in themes>` is refused too: its cover and the theme's would be the same file.
R3. Order of choice: the pack cover; otherwise the theme's; otherwise `/og.png`. The data build chooses, from the files and with no network request, and writes the site address in the pack's `cover` field of the public catalog (`/covers/<file>`); without a cover the field is absent, and the card and the pack page show `/og.png`. A `cover` written by hand in `data/catalog.json` stops the build; called without that check, the public catalog drops it and writes only what the files give.
R4. The share image of `/packs/<id>` (`og:image` and `twitter:image`) is the cover chosen in R3 (`site/pack-page.md` R11).
R5. On the card, the cover goes above the name, from edge to edge, cropped to 16 by 9 (40 pixels go on each side), with an empty `alt`: the pack name is already in the card title. The card loads it only near the screen, except the first card of the `/packs` list (the first theme's first pack, or the first result of a search or a theme), which loads it at once with `fetchpriority="high"`: it is the largest picture of the first screen. On the pack page it is whole, at the top of the header, also with an empty `alt`, and loads at once with `fetchpriority="high"`. Both carry the 1200 by 630 size in `width` and `height`, so the page does not jump while the picture loads; `/og.png` has that size too.
R6. The cover carries no text that exists only in it: name, theme and warnings stay in HTML. The 47 covers of today have no text.
R7. The cover of an advanced-use pack does not replace or hide the tag and the risk warning (`site/packs.md` R14).
R8. The manager's Packs screen uses the same covers, read from the site at its fixed origin (`SITE_ORIGIN`, tied to `brand.url` by a test) plus the pack's `cover` chosen in R3. A pack without `cover` shows no cover there; without network, the card stays without it ([../manager/packs-screen.md](../manager/packs-screen.md) R18).
R9. The screens take a WebP copy, 400, 800 or 1200 pixels wide, by `srcset`: `/cover-sizes/<file>-<width>.webp`, made from the PNG before dev and build (`makeCoverSizes`, with sharp, the image library Next already brings), never versioned. The build stops when a copy is missing. The PNG stays in `src`, in the share image (R4), in the public catalog and in the manager (R8). `/og.png` has no copy.

## Files

- `apps/web/public/covers/` — the cover files: one per pack and one per theme (R1)
- `apps/web/scripts/cover-sizes.mjs` — `makeCoverSizes`, called by `prepare.mjs` and checked by `post-build.mjs`; `apps/web/src/lib/seo.ts` — `COVER_WIDTHS`, `coverSrcSet` (R9)
- `scripts/covers.mjs:41` — `readCovers`; `:21` — `pngSize`, from the first 24 bytes of the file (R1, R2)
- `scripts/covers.mjs:61` — `coverProblems` (R2); `:94` — `coverOf`: the pack's file, otherwise its theme's (R3)
- `scripts/validate.mjs:277` — `validateCatalog`, which takes `covers` and refuses a hand-written `cover` (R2, R3)
- `scripts/public-catalog.mjs:46` — `buildPublicCatalog`, which writes `cover` on each pack (R3)
- `scripts/data.mjs:346` — `readInputs`, which reads the folder; `:267` — `generateData` (R2, R3)
- `apps/web/src/lib/seo.ts:281` — `packCover`; `:297` — `packMetadata` (R3, R4)
- `apps/web/src/features/packs/PackCard.tsx:84` — `PackCover`, on the card and on the pack page (R3, R5, R7)
- `apps/web/src/features/packs/Packs.tsx:40` — `List`, which marks the first card of the list (R5)
- `apps/web/src/features/packs/PackCard.module.css:3` — `.cover`, the 16 by 9 crop (R5)

## Tests

- `apps/web/test/data.test.ts` — a name that is neither pack nor theme; wrong size; file above 200 KB; another extension, another content and a folder; a pack id that is a theme cover name; `readCovers` on real files; the covers of the repository pass; the build writes the pack's cover, otherwise the theme's, otherwise none, and stops with the list; a hand-written `cover`, refused by the check and dropped by the public catalog; the size the site writes is the size of a cover and of `/og.png` (R1, R2, R3, R5).
- `apps/web/test/components.test.tsx` — the chosen cover and `/og.png` on the card, above the name, with an empty `alt`; the 16 by 9 crop of the card and the whole picture of the page, read in the two CSS files; the advanced-use tag and warning with a cover; the first card's cover loads at once and first, the others lazy (R3, R5, R7). `apps/web/test/explore.test.tsx` — only the first card of the packs list, grouped or searched, is marked (R5).
- `apps/web/test/pack-page.test.tsx` — the cover in the header of the pack page, above the name, with no `loading`; the metadata (R3, R4, R5). `apps/web/test/seo.test.ts` — `packCover` and the share image (R4).
- `apps/web/test/export.test.ts` — every pack page points to its cover in `og:image` and `twitter:image`, and the file is exported (R1, R4). Only runs with `apps/web/out` built.
- `apps/web/test/cover-sizes.test.ts` — the copies of a real cover, a second run that makes none, a cover that left, and the widths equal to the site's; `components.test.tsx` — the `srcset` on the card (R9).
- No test for R6: it is checked by looking at each new cover.

## Known failures

- The covers were drawn by a script that is not in the repository; only the PNG files are versioned. A new pack shows the cover of its theme until someone draws its own.
- Only the first 24 bytes of a cover are read: a file cut short after its header passes the check and shows as a broken image.
- A pack id that is a theme cover name (R2) is refused only where the covers are given. The data build and `scripts/validate.mjs` always give them; another caller of `validateCatalog` does not get that error.
- `twitter:image` (R4) is not written by the site's own code: Next fills it from the Open Graph image. Only the export test checks it, and that one needs the built site.
- Outside this spec: cover for a pack submitted by the community.
