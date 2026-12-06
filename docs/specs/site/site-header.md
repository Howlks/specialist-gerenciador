# Site header

> Status: ready · Area: site

## What it does
The bar at the top of every site page: the logo, the sections and the tools (support, language, My PC, account and the GitHub link). On narrower screens the tools, and on a phone the sections too, move into a menu sheet, so the header stays one slim row at every width.

## Rules
R1. The header sticks to the top, under the top safe area, with a hairline under it. Where the browser can blur, its background is the page surface at 86% with a blur behind it; elsewhere it is solid.
R2. It writes its real height to `--header-h` on the root, and again whenever the height changes, so the bars that stick under it (Explore's search bar and filter column) sit right below it.
R3. One row, at least 60 px tall (56 px up to 760 px), at every width: the logo, the link to the home page; the sections (`ROUTES`: Início, Explorar, Packs, Comunidade, Meu setup, Como funciona; [community-hub.md](community-hub.md) R2), where the row leaves out "Início" because the logo next to it already goes home; then the tools at the right. The current section has `aria-current="page"`, and so does the logo on the home page. "Meu setup" carries the count of saved items when there are any.
R4. Widths: from 1280 px everything is in the row, with 8 px of side padding on each section link. There the tools are compact so the row never overflows or squeezes a tool: "Apoiar" (Support) as the heart only, with the word as its name and tooltip; "Entrar" (Sign in) instead of "Entrar com Google", whose full name stays the button's name and tooltip; the PC pill up to 156 px, a longer name ending in "…"; and the GitHub link as the star and the star count ([github-stars.md](github-stars.md) R6). From 900 to 1279 px the tools leave the row for the "Menu" button; up to 899 px the sections go into the menu too, and only the logo and the button stay. Up to 400 px the button shows only its icon, with the setup count as a small badge on its corner.
R5. The "Menu" button is a pill with the menu icon and the word "Menu", with `aria-haspopup="dialog"`, `aria-expanded` (open or closed) and `aria-controls="site-menu"`. It has no `aria-label`: its name is the word on it, so a voice command that says "Menu" reaches it, also up to 400 px, where the word is for screen readers only. It also shows the setup count, `aria-hidden`, read out after the name as "Menu, 1 no setup" ("Menu, 1 in your setup").
R6. The menu is the site's sheet, a native modal dialog with the id `site-menu` and the title "Menu": it rises from the bottom on a phone and slides in from the right from 600 px; Esc, the backdrop and the close button close it, Tab stays inside it and the focus goes back to the button. Inside, from the top: the sections (only up to 899 px), as 48 px rows with a copper dot on the current one; then one row each for the language, My PC and the account ("Conta", only when the Google account is on). Signed in, the account row is a link to `/account` with the photo and the words "Minha conta" ("My account"); signed out, it has "Entrar com Google" ([account-page.md](account-page.md) R3). At the bottom: the GitHub link at full width and "Apoiar" (Support) when support is on.
R7. The menu closes when a section is picked, when the page changes, when My PC or Support opens its window (the window takes its place), and when the screen grows to 1280 px or more, where everything is back in the row.
R8. "Apoiar" shows only when Pix or GitHub Sponsors is on ([support.md](support.md)).

## Files
- `apps/web/src/features/layout/Header.tsx:36` — `Header`, the row, the button and the menu (R3 to R8); `:25` — `ROUTES`; `:34` — `MENU_ID`; `:46` — the height in `--header-h` (R2); `:56` — what closes the menu (R7)
- `apps/web/src/features/layout/Header.module.css` — the look and the widths (R1, R4, R6)
- `apps/web/src/components/Logo.tsx:37` — `Logo`, `current` on the home page (R3)
- `apps/web/src/components/Sheet.tsx:26` — `Sheet`, the menu sheet (R6)
- `apps/web/src/features/account/AccountButton.tsx:11` — `AccountButton`, `short` in the row (R4) and `label` in the menu, a link to `/account` (R6)
- `apps/web/src/lib/i18n/texts/common.ts:99-103` — `nav.menu`, `nav.menuSetup`, `nav.language`, `nav.pc`, `nav.account`

## Tests
- `apps/web/test/site-header.test.tsx` — the row: the sections without "Início", the logo as the current page at home, "Apoiar" as the heart with its name and tooltip, the compact tools and the button with its attributes and its name (R3 to R5); the menu: the sections, language, PC, account, GitHub and support, and a section closes it (R6, R7); signed in, the account row is a link to `/account` (`apps/web/test/site-header.test.tsx:99`, R6); the setup count on the button and how it is read out (R5)
- `apps/web/test/components.test.tsx:254` — support only with Pix or GitHub Sponsors (R8)
- No test of the widths (R4) or of `--header-h` (R2). With the sixth section the 1280 px row was checked by measuring the text with the advance widths of the site's own fonts (no kerning, so a little wider than real), in the worst case: support and the Google account on, a PC name at the 156 px limit, a two-digit setup count and "12,3 mil" stars, a 17 px scrollbar. Before this change the row needed 1306 px in Portuguese and 1267 px in English against 1231 px of room, so "Como funciona" ran into the tools. Without "Início" in the row and with "Apoiar" as the heart, it needs about 1206 px in Portuguese and 1154 px in English. On 2026-12-05 the live site was checked in a browser at 1280x800, in Portuguese and English: one row, no overlap, no horizontal scroll.

## Known failures
None.
