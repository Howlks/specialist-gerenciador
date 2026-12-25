# Language

> Status: ready · Area: site

## What it does
The site exists in English and in Portuguese, and every page has two addresses: `/explore` and `/pt/explore`.
The HTML of the `(site)` group, at the root, comes out in English, and the browser swaps the texts to Portuguese when the visitor's language is Portuguese: whoever has the browser in Portuguese, or is in a Brazil time zone, opens `/explore` in Portuguese (R3).
The HTML of the `(site-pt)` group, under `/pt`, is in Portuguese (R17), so a search engine or an assistant that does not run JavaScript finds the Portuguese texts at an address of their own.
The language is per browser and per address: it is not synced through the Google account ([site-google-account.md](site-google-account.md)).

## Rules
R1. Choice order: `?lang=` in the URL, then the saved language, then the automatic one from R3.
R2. `?lang=` accepts `pt` or `en`. Only the first two characters count.
R3. Automatic: Portuguese if the browser has any `pt` language or if the time zone is one of the 16 in Brazil. Otherwise, English. Browser and time zone have no order between them: one of the two is enough.
R4. The build-time language at the root is English: the server render of every page of the `(site)` group, its `<html lang>`, the page titles and descriptions in the metadata and `og:locale` (`en_US`, with `pt_BR` as the alternate) are in English ([seo.md](seo.md) R2, R3). A script before the first paint repeats the R1 order and, when the page is going to open in Portuguese, marks `<html lang="pt-BR">` and hides the body. The body shows again when React has detected the language and swapped the texts or, at most, after 1.5 s. With `prefers-reduced-motion`, the body is not hidden and the English may flash. The same script marks `<html>` with the `js` class, which the CSS uses to hide what React changes right after hydration (the Explore filter panel on a small screen).
R5. The `lang` attribute of `<html>` follows the language: `en` or `pt-BR`. It comes out as `en` in the HTML; React changes it, and shows the body, only once the language is detected, so it never goes back to English for a moment on a Portuguese page.
R6. The PT and EN buttons save the choice in `lang` in the local state and show a toast already in the new language. Their names start with the letters on them, the language's own name for screen readers only after them: "PT (Português)", "EN (English)".
R7. If the URL already has `?lang=`, the switch updates the parameter. If it does not, the URL does not change.
R8. `?lang=` alone does not save the choice. It applies to navigation within the site, even after the parameter leaves the URL. On reload without the parameter, the saved language and the automatic one apply.
R9. The tab title follows the language on every page, also after each navigation.
R10. Catalog texts in English fall back to Portuguese when a translation is missing. The metadata follows the same rule: an item's or pack's name and description come from its `en` block, text by text, and a newsletter issue's title from `titleEn`, each falling back to the Portuguese one; the description of a page without its own is `brand.sloganEn`, or `brand.slogan` without it.
R11. Every dictionary key has Portuguese and English. A text with `<b>`, `<em>` or `<code>` is drawn by `Rich` (`apps/web/src/lib/i18n/Rich.tsx`); no other tag goes in a text.
R12. The legal pages do not swap texts: each language has its own address (see [legal-pages.md](legal-pages.md)).
R13. Dates and relative dates use the build time during hydration and the real time afterwards.
R14. Clicking the button of the language already active does nothing: it does not save the choice or show a toast. Someone who opened with `?lang=en` and clicks EN still has no saved choice.
R15. The 404 page does not use this mechanism: it is fixed bilingual, with `lang="pt-BR"`, a title in both languages and a link to `/?lang=en`.
R16. What stays in Portuguese whatever the language of the HTML: the item share images (`/og/items/<id>.png`, [share.md](share.md) R7), the catalog changes feed (`/feed.xml`, [catalog-changes-feed.md](../operations/catalog-changes-feed.md) R9) and the body of the newsletter issues.
R17. Under `/pt` the language comes from the address: every route of the `(site)` group has a twin in `(site-pt)/pt`, drawn by the same components, with the server render, `<html lang="pt-BR">`, the metadata, the page JSON-LD and `og:locale` (`pt_BR`) in Portuguese ([seo.md](seo.md) R6). R1 to R5 do not apply there: neither `?lang=`, nor the saved language, nor the browser changes it, the body is never hidden, and opening the page saves no choice. Nobody is sent from one address to the other on opening a page.
R18. On a page under `/pt`, every link to another page of the site, every navigation from the code and the address in the share menu stay under `/pt`. The code writes the plain route: `SiteLink`, `useSiteRouter` and `useSiteRoute` add or take off the prefix, and only they use `next/link`, `useRouter` and `usePathname`. Files, legal pages, example pages and anchors keep their address, and the link of a shared pack or profile never has `/pt` ([shared-pack.md](shared-pack.md) R15).
R19. The EN button under `/pt` saves the choice and opens the English address of the same page, with its search (without `lang`) and its hash. The PT button at the root swaps the texts in place, as in R6.

## Files
- `apps/web/src/lib/i18n/detect.ts:24` — choice order
- `apps/web/src/lib/i18n/language-script.ts:8` — script before paint
- `apps/web/src/app/globals.css:24` — body hidden for up to 1.5 s and exception for `prefers-reduced-motion` (line 55)
- `apps/web/src/lib/i18n/LanguageProvider.tsx:20` — build-time language; `:31`, `<html lang>` and the body shown once the language is detected; `:36`, switch and saving
- `apps/web/src/features/layout/SiteRoot.tsx:46` — the root of both groups: `<html lang>`, head and frame (R4, R17); `apps/web/src/app/(site)/layout.tsx` and `apps/web/src/app/(site-pt)/layout.tsx` pass the language
- `apps/web/src/lib/site-path.ts` — the two addresses of a route; `apps/web/src/lib/i18n/site-path.ts` and `apps/web/src/components/SiteLink.tsx` — links and navigation in the language of the address (R18)
- `apps/web/src/features/site-routes/` — what a page and its twin share: titles, descriptions and the pages with one address per item, pack, creator and issue (R17)
- `apps/web/src/lib/seo.ts:80-86` — `sloganOf`, `pageTitle` and `textOf`, the texts of the metadata (R4, R10, R17)
- `apps/web/src/features/layout/LanguageSelector.tsx:11` — PT and EN buttons, click on the active language and toast
- `apps/web/src/features/layout/PageTitle.tsx:22` — tab title
- `apps/web/src/app/global-not-found.tsx` — fixed bilingual 404 page
- `apps/web/src/lib/i18n/texts/` — dictionary

## Tests
- `apps/web/test/logic.test.ts` — choice order, Brazilian browser or time zone, fallback to Portuguese, the script trimming the browser languages like `detectLang` and hiding the body only for Portuguese, `?lang=en` winning over a Portuguese browser in the script (R4)
- `apps/web/test/language.test.tsx` — the server render in English before any detection, a Portuguese visitor getting the Portuguese texts, `<html lang="pt-BR">` and the body shown, an English visitor keeping `lang="en"` (R4, R5); the server render in Portuguese under `/pt`, the links, the marked section and the English address (R17 to R19)
- `apps/web/test/routes.test.ts` — every page has its twin, and no other file uses the links or the router of Next (R17, R18)
- `apps/web/test/seo.test.ts` — the metadata in English: `og:locale`, the English slogan and its fallback, the item and pack `en` blocks with the Portuguese fallback (R10)
- `apps/web/test/components.test.tsx` — `Rich` and the tags of every text (R11)
- `apps/web/test/texts.test.ts` — every key in both languages, keys built in the code
- `apps/web/test/regressions.test.tsx` — tab title and button size
- `apps/web/test/export.test.ts` — `lang="en"` and the English title of the built pages, and the Portuguese twin of each under `pt/` (R17); only runs with `apps/web/out` built
- R8, R14 and R15: no test. The 1.5 s cap and the `prefers-reduced-motion` exception of R4 are CSS, with no test.

## Known failures
None.
