# Share an item or a pack

> Status: ready · Area: site

## What it does

The item page and the pack page have "Compartilhar" ("Share") at the right of the trail. It opens a menu of plain links to each network's own share page and "Copiar link" ("Copy link"). On a touch screen with the system share sheet, the button opens the sheet instead, where Instagram and the other apps of the phone are. It is part of phase 2 of "Descobrir num lugar só".

## Rules

R1. The address shared is the page on the site's own domain (`marca.url` + `/items/<id>` or `/packs/<id>`), with no language or other parameter (`shareUrl`). Without `marca.url`, it is the path, and "Copiar link" and the system sheet use the address of the tab. The text is "<name> no <marca>" ("<name> on <marca>"), with the item or pack name in the page language.
R2. The menu, in this order: WhatsApp (`wa.me`), LinkedIn (`share-offsite`), X (`intent/tweet`), Facebook (`sharer.php`), Threads (`intent/post`) and Bluesky (`intent/compose`), each with the address and the text encoded (`shareLinks`), each in a new tab with `rel="noopener noreferrer"`. They are plain links: nothing of a network loads before a click, and no cookie of theirs enters the site. Under them, "Copiar link".
R3. On a screen whose main pointer is coarse (`(pointer: coarse)`) and with `navigator.share`, the button opens the system sheet with the name, the text and the address, and the menu stays closed. With a mouse, it opens the menu. A sheet the user closes is not an error.
R4. The menu is a `details` element: the button is its `summary`, so it works with the keyboard and without the script. Esc closes it and gives the focus back to the button; a click outside closes it.
R5. "Copiar link" writes the address to the clipboard and says "Link copiado" ("Link copied") in a toast; when the browser refuses, the toast says it could not. The menu closes.

## Files

- `apps/web/src/features/share/ShareMenu.tsx` — `shareLinks`, `shareUrl`, `ShareMenu`, `WithShare` (R1 to R5)
- `apps/web/src/features/items/ItemPage.tsx` and `apps/web/src/features/packs/PackPage.tsx` — the button beside the trail
- `apps/web/src/lib/i18n/texts/share.ts` — the screen texts

## Tests

- `apps/web/test/share.test.tsx` — the links and their encoding, the address; the menu on the item page and on the pack page, the new tabs, Esc and a click outside, "Copiar link" and its toast, the system sheet on a touch screen and the menu with a mouse, English (R1 to R5)

## Known failures

- An item page has the site's default share image; only a pack page has an image of its own (`site/pack-page.md` R11).
- Instagram has no share page for the web: it is reached only through the system sheet on a phone.
