# Site header

> Status: ready · Area: site

## What it does
The bar at the top of every site page: the logo at the left, the sections in the middle and, at the right, only the sign-in and the "Menu" button. The tools (language, My PC, account, the GitHub link and support) live in the menu sheet at every width, and on a phone the sections go there too, so the header stays one slim, quiet row.

## Rules
R1. The header sticks to the top, under the top safe area, with a hairline under it. Where the browser can blur, its background is the page surface at 86% with a blur behind it; elsewhere it is solid.
R2. It writes its real height to `--header-h` on the root, and again whenever the height changes, so the bars that stick under it (Explore's search bar and filter column) sit right below it.
R3. One row, at least 60 px tall (56 px up to 760 px), at every width: the logo, the link to the home page; the sections (`ROUTES`: Início, Explorar, Novidades ([news.md](news.md)), Comunidade, Meu setup, Como funciona, Ajuda; [community-hub.md](community-hub.md) R2), where the row leaves out "Início", because the logo already goes home, and "Ajuda" ([help-page.md](help-page.md) R1), which the menu and the footer have; then, at the right, the sign-in and the "Menu" button. From 1100 px the sections sit in the true middle of the row (three columns: the logo, the sections, the right side). The current section has `aria-current="page"`, and so does the logo on the home page. The packs are a tab of Explore ([explore-and-filters.md](explore-and-filters.md) R35), so "Explorar" is the current section on `/packs` and on a pack page too. "Meu setup" carries the count of saved items when there are any.
R4. Widths: the language, My PC, the GitHub link and "Apoiar" (Support) are never in the row; they are in the menu at every width. From 1100 px the row has the sign-in as "Entrar" (Sign in) instead of "Entrar com Google", whose full name stays the button's name and tooltip, with 8 px of side padding on each section link. From 900 to 1099 px the sign-in goes into the menu too and the sections sit in the middle of the room left between the logo and the button. Up to 899 px the sections go into the menu too, and only the logo and the button stay. Up to 400 px the button shows only its icon, with the setup count as a small badge on its corner.
R5. The "Menu" button is a pill with the menu icon and the word "Menu", with `aria-haspopup="dialog"`, `aria-expanded` (open or closed) and `aria-controls="site-menu"`. It has no `aria-label`: its name is the word on it, so a voice command that says "Menu" reaches it, also up to 400 px, where the word is for screen readers only. It also shows the setup count, `aria-hidden`, read out after the name as "Menu, 1 no setup" ("Menu, 1 in your setup").
R6. The menu is the site's sheet, a native modal dialog with the id `site-menu` and the title "Menu": it rises from the bottom on a phone and slides in from the right from 600 px; Esc, the backdrop and the close button close it, Tab stays inside it and the focus goes back to the button. Inside, from the top, at every width: the sections (only up to 899 px), as 48 px rows with a copper dot on the current one; then one row each for the language, My PC and the account ("Conta", only when the Google account is on). Signed in, the account row is a link to `/account` with the photo and the words "Minha conta" ("My account"); signed out, it has "Entrar com Google" ([account-page.md](account-page.md) R3). At the bottom: the GitHub link at full width and "Apoiar" (Support) when support is on.
R7. The menu closes when a section is picked, when the page changes, and when My PC or Support opens its window (the window takes its place). It stays open when the screen grows: it holds the tools at every width.
R8. "Apoiar" shows only when Pix or GitHub Sponsors is on ([support.md](support.md)).
R9. The first Tab stop of every page of the `(site)` group is "Pular para o conteúdo" ("Skip to the content"), hidden until it gets the focus. It moves the focus to the main content, past the header, and leaves the address as it is.

## Files
- `apps/web/src/features/layout/Header.tsx:37` — `Header`, the row, the button and the menu (R3 to R8); `:25` — `ROUTES`; `:35` — `MENU_ID`; `:46` — the height in `--header-h` (R2); `:56` — what closes the menu (R7)
- `apps/web/src/features/layout/Header.module.css` — the look and the widths (R1, R4, R6)
- `apps/web/src/components/Logo.tsx:37` — `Logo`, `current` on the home page (R3)
- `apps/web/src/features/layout/SkipLink.tsx` — `SkipLink` (R9)
- `apps/web/src/components/Sheet.tsx:26` — `Sheet`, the menu sheet (R6)
- `apps/web/src/features/account/AccountButton.tsx:11` — `AccountButton`, `short` in the row (R4) and `label` in the menu, a link to `/account` (R6)
- `apps/web/src/lib/i18n/texts/common.ts:99-103` — `nav.menu`, `nav.menuSetup`, `nav.language`, `nav.pc`, `nav.account`

## Tests
- `apps/web/test/site-header.test.tsx` — the row: the sections without "Início", the logo as the current page at home, the short sign-in, no support, language, PC or GitHub, and the button with its attributes and its name (R3 to R5); the menu: the sections, language, PC (named from its text), account, GitHub and support, and a section closes it (R6, R7); signed in, the account row is a link to `/account` (`apps/web/test/site-header.test.tsx:99`, R6); the setup count on the button and how it is read out (R5); the skip link moves the focus to the content (R9)
- `apps/web/test/components.test.tsx:256` — support only with Pix or GitHub Sponsors (R8)
- No test of the widths (R4) or of `--header-h` (R2). The row is checked in a browser at 900, 1024, 1100, 1280 and 1440 px, in Portuguese and English, with a two-digit setup count: one row, the sections never touching the logo or the right side, no horizontal scroll.

## Known failures
None.
