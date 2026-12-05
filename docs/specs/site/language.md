# Language

> Status: ready · Area: site

## What it does
The site exists in Portuguese and in English, on a single page per route.
The HTML comes out in Portuguese and the browser swaps the texts to the user's language.
So a search engine that does not run JavaScript only sees Portuguese: the `?lang=en` address of a route, announced as `hreflang` en, serves the same Portuguese HTML. Engines that run JavaScript, such as Google, see the English texts. An English static export (its own routes, sitemap and 404) would need its own spec.
The language is per browser and per address: it is not synced through the Google account ([site-google-account.md](site-google-account.md)).

## Rules
R1. Choice order: `?lang=` in the URL, then the saved language, then the automatic one from R3.
R2. `?lang=` accepts `pt` or `en`. Only the first two characters count.
R3. Automatic: Portuguese if the browser has any `pt` language or if the time zone is one of the 16 in Brazil. Otherwise, English. Browser and time zone have no order between them: one of the two is enough.
R4. A script before the first paint repeats the R1 order and hides the body when the page is going to open in English. The body shows again when React swaps the texts or, at most, after 1.5 s. With `prefers-reduced-motion`, the body is not hidden and the Portuguese may flash. The same script marks `<html>` with the `js` class, which the CSS uses to hide what React changes right after hydration (the Explore filter panel on a small screen).
R5. The `lang` attribute of `<html>` follows the language: `pt-BR` or `en`.
R6. The PT and EN buttons save the choice in `lang` in the local state and show a toast already in the new language. Their names start with the letters on them, the language's own name for screen readers only after them: "PT (Português)", "EN (English)".
R7. If the URL already has `?lang=`, the switch updates the parameter. If it does not, the URL does not change.
R8. `?lang=` alone does not save the choice. It applies to navigation within the site, even after the parameter leaves the URL. On reload without the parameter, the saved language and the automatic one apply.
R9. The tab title follows the language on every page, also after each navigation.
R10. Catalog texts in English fall back to Portuguese when a translation is missing.
R11. Every dictionary key has Portuguese and English.
R12. The legal pages do not use this mechanism: each language has its own address (see [legal-pages.md](legal-pages.md)).
R13. Dates and relative dates use the build time during hydration and the real time afterwards.
R14. Clicking the button of the language already active does nothing: it does not save the choice or show a toast. Someone who opened with `?lang=en` and clicks EN still has no saved choice.
R15. The 404 page does not use this mechanism: it is fixed bilingual, with `lang="pt-BR"`, a title in both languages and a link to `/?lang=en`.

## Files
- `apps/web/src/lib/i18n/detect.ts:24` — choice order
- `apps/web/src/lib/i18n/language-script.ts:8` — script before paint
- `apps/web/src/app/globals.css:7` — body hidden for up to 1.5 s and exception for `prefers-reduced-motion` (line 38)
- `apps/web/src/lib/i18n/LanguageProvider.tsx:32` — switch and saving
- `apps/web/src/features/layout/LanguageSelector.tsx:11` — PT and EN buttons, click on the active language and toast
- `apps/web/src/features/layout/PageTitle.tsx:21` — tab title
- `apps/web/src/app/global-not-found.tsx` — fixed bilingual 404 page
- `apps/web/src/lib/i18n/texts/` — dictionary

## Tests
- `apps/web/test/logic.test.ts` — choice order, Brazilian browser or time zone, fallback to Portuguese, and the script trimming the browser languages like `detectLang`
- `apps/web/test/texts.test.ts` — every key in both languages, keys built in the code
- `apps/web/test/regressions.test.tsx` — tab title and button size
- R4, R8, R14 and R15: no test.

## Known failures
None.
