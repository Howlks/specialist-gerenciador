# Help page

> Status: ready · Area: site

## What it does
`/help` tells a person who is stuck where to read, where to ask and what to try. Every way out leads to a place that exists: the documentation, the GitHub discussions, the bug form and the private security report. There is no chat, no e-mail queue and no promise of an answer.

## Rules
R1. The menu (`ROUTES`, [site-header.md](site-header.md) R3) and the footer link the page as "Ajuda" ("Help"). It is in the sitemap, with its own title and description ([seo.md](seo.md)). The footer also links the community page.
R2. "Fale com a gente" ("Get in touch") has four cards: the documentation (`docs/APP.pt-BR.md`, or `docs/APP.md` in English, on the `v3` branch), the discussions, the bug form (`.github/ISSUE_TEMPLATE/bug.yml`) and the private report of a security flaw, with the security page next to it. All use `community.repository` and open in a new tab, which the link says to screen readers.
R3. "Quando algo não instala" ("When something does not install") answers the problems the program itself reports: Node.js 20 or newer, a terminal opened before the install, the site's button without the manager, the manager that does not open (`specialist-agent agent status`) and what runs on the computer (`specialist-agent pc`). After it come the questions of the home page (`Faq`).
R4. The page says that people answer when they can, with no paid support and no deadline ([legal-pages.md](legal-pages.md) R29).

## Files
- `apps/web/src/features/help/Help.tsx` — `Help` and `PROBLEMS` (R2, R3)
- `apps/web/src/app/(site)/help/page.tsx` — the route
- `apps/web/src/lib/i18n/texts/help.ts` — the texts, in Portuguese and English
- `apps/web/src/features/layout/Footer.tsx` and `apps/web/src/features/layout/Header.tsx` — the links (R1)

## Tests
- `apps/web/test/help.test.tsx` — R1: the menu, the footer and the sitemap; R2: each address, and that the document and the form exist in the repository; R3: the problems and the questions

## Known failures
None.
