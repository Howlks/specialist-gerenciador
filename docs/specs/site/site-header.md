# Site header

> Status: ready · Area: site

## What it does
The bar at the top of every site page: the logo, the sections and the tools (support, language, My PC, account and the GitHub link). On narrower screens the tools, and on a phone the sections too, move into a menu sheet, so the header stays one slim row at every width.

## Rules
R1. The header sticks to the top, under the top safe area, with a hairline under it. Where the browser can blur, its background is the page surface at 86% with a blur behind it; elsewhere it is solid.
R2. It writes its real height to `--header-h` on the root, and again whenever the height changes, so the bars that stick under it (Explore's search bar and filter column) sit right below it.
R3. One row, at least 60 px tall (56 px up to 760 px): the logo, a link to the home page; the sections (`ROUTES`: Início, Explorar, Packs, Meu setup, Como funciona); then the tools at the right. The current section has `aria-current="page"`. "Meu setup" carries the count of saved items when there are any.
R4. Widths: from 1360 px everything is in the row, the GitHub link with its counts included ([github-stars.md](github-stars.md)). From 1200 to 1359 px the GitHub link leaves the row; it stays in the footer and, on the home page, in the closing band. Up to 1199 px the tools leave the row for the "Menu" button. Up to 760 px the sections go into the menu too. Up to 400 px the button shows only its icon, with the setup count as a small badge on its corner.
R5. The "Menu" button is a pill with the menu icon and the word "Menu", with `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls="site-menu"` and the name "Abrir o menu" or "Fechar o menu" (Open or Close the menu). It also shows the setup count.
R6. The menu is the site's sheet, a native modal dialog with the id `site-menu` and the title "Menu": it rises from the bottom on a phone and slides in from the right from 600 px; Esc, the backdrop and the close button close it, Tab stays inside it and the focus goes back to the button. Inside, from the top: the sections (only up to 760 px), as 48 px rows with a copper dot on the current one; then one row each for the language, My PC and the account. At the bottom: the GitHub link at full width and "Apoiar" (Support) when support is on.
R7. The menu closes when a section is picked, when the page changes, when My PC or Support opens its window (the window takes its place), and when the screen grows to 1200 px or more, where everything is back in the row.
R8. "Apoiar" shows only when Pix or GitHub Sponsors is on ([support.md](support.md)).

## Files
- `apps/web/src/features/layout/Header.tsx:34` — `Header`, the row, the button and the menu (R3 to R8); `:24` — `ROUTES`; `:32` — `MENU_ID`; `:46` — the height in `--header-h` (R2); `:54` — what closes the menu (R7)
- `apps/web/src/features/layout/Header.module.css` — the look and the widths (R1, R4, R6)
- `apps/web/src/components/Sheet.tsx:26` — `Sheet`, the menu sheet (R6)
- `apps/web/src/lib/i18n/texts/common.ts:98-102` — `nav.menu`, `nav.menuOpen`, `nav.menuClose`, `nav.language`, `nav.pc`

## Tests
- `apps/web/test/site-header.test.tsx` — the row: the sections, the GitHub link and the button with its attributes (R3, R5); the menu: the sections, language, PC, account, GitHub and support, and a section closes it (R6, R7); the setup count on the button (R5)
- `apps/web/test/components.test.tsx:252` — support only with Pix or GitHub Sponsors (R8)
- No test of the widths (R4) or of `--header-h` (R2): checked in the browser at 360, 390, 768, 1024, 1440 and 1920 px.

## Known failures
None.
