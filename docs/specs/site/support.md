# Support (Pix and GitHub Sponsors)

> Status: ready · Area: site

## What it does
Shows how to support the project: Pix with a QR code generated in the browser, GitHub Sponsors, other links and marked affiliates. The public list of supporters, without amounts, is in [supporters.md](supporters.md).
Today Pix and GitHub Sponsors are turned on in `data/config.json`; `outros` is empty.

## Rules
R1. Everything comes from `funding` in the config: `githubSponsors`, `pix` (`key`, `name`, `city`) and `others` (only `https://` links; the others disappear).
R2. With no support turned on (`hasSupport` false), the header's "Apoiar" button and the banner at the end of "Como funciona" do not show.
R3. The `/support` page always exists. What is not turned on shows as "em breve" ("Coming soon"), with no broken link.
R4. `/support` is the only page where the text "em breve" can appear.
R5. Pix: the site builds the "copia e cola" (BR Code) with a CRC16 at the end. There is no server.
R6. Pix name with up to 25 characters and city with up to 15, without accents, in uppercase, with no character outside `[A-Za-z0-9 .-]`. Empty ones become `APOIO` and `BRASIL`. A longer name or city stops the data build, which asks for an abbreviation, so the code never cuts a word (`checkPixFields`). The bank app shows the payer the full name registered for the key anyway; today the config has "Herbert V Cotta Julio".
R7. The QR code is generated with the local library `/vendor/qrcode.js`, loaded on demand: in the window, when it opens; on `/support`, when the page opens, if Pix is turned on.
R8. If the QR is not generated, the copy code is still available.
R9. In Portuguese, Pix comes first. In English, GitHub Sponsors. This holds on the page and in the window.
R10. The Sponsors link is `https://github.com/sponsors/<nome>`.
R11. Affiliate links always show marked, with `rel="sponsored nofollow noopener"` and the notice ([recommended.md](recommended.md) R4).
R12. There are no ads and nothing for sale, and `/support` does not announce Pro or courses: until there is a company (CNPJ), everything received is a donation to the private individual who keeps the project, and the page and the window say so (`site/legal-pages.md` R28).
R13. The footer always shows the link to `/support`, with or without support turned on.
R14. The Pix key shows as text ("Chave Pix: …" ("Pix key: …")). The copy button, if the clipboard fails, selects the field and shows a toast.
R15. The window always carries the "Ver todas as formas de apoiar" ("See every way to support") link to `/support`. It only opens with some support turned on (R2), so it has no empty state.
R16. An `outros` link with no name shows as "Outro jeito de apoiar" ("Another way to support"), on the page and in the window.
R17. Affiliates on `/support`: every recommended product with an affiliate link, by name, and the link "Ver tudo o que recomendamos" ("See everything we recommend") to `/recommended`. With none, it shows "Nenhum programa de afiliado está ligado agora." ("No affiliate program is active right now.") ([recommended.md](recommended.md) R8).
R18. With the Amazon id, the Amazon Associates line shows too ([trending-week.md](trending-week.md) R5). The affiliate notice is `en.affiliateNotice` in English (if present), else `affiliates.notice`, else the default text `affiliate.default`.
R19. `/support` also shows "Outras formas de ajudar" ("Other ways to help") (star on the repository, `/setup` and the `CONTRIBUTING.md` of `v3`) and the link to the transparency page.
R20. The Pix key must be a CPF or CNPJ (digits only), an e-mail, a `+55` phone or a random key (UUID), up to 77 characters; another value stops the build, and a CPF or CNPJ with dots, dash or slash gets an error that says to write the digits only. An empty key leaves Pix off.
R21. The legal pages (transparency, terms and privacy) name only the support channels turned on here; with none, they say donations are not open yet (`site/legal-pages.md` R21).

## Files
- `apps/web/src/features/support/pix.ts:32` — BR Code and CRC
- `apps/web/src/features/support/SupportDialog.tsx:40` — support window and the `Pix` block
- `apps/web/src/features/support/Support.tsx:59` — the `/support` page and its affiliates
- `apps/web/src/features/support/SupportBanner.tsx` — the banner at the end of "Como funciona"
- `apps/web/src/features/layout/Footer.tsx:41` — fixed link to `/support`
- `apps/web/src/lib/config.ts:141` — `hasSupport`
- `scripts/data.mjs:209` — `checkSupportConfig`, the Pix key check at build time; `:421` — `checkPixFields`, the name and city length (R6)
- `apps/web/src/lib/external-scripts.ts:40` — local QR code and `copiar`

## Tests
- `apps/web/test/logic.test.ts` — CRC of the Central Bank example and a well-formed code
- `apps/web/test/components.test.tsx` — `/support` with and without Pix and Sponsors; footer link; top button hidden without support (only `Header`)
- `apps/web/test/recommended.test.tsx` — the affiliates on `/support` (R11, R17)
- `apps/web/test/texts.test.ts` — "em breve" only on the Apoie page
- `apps/web/test/legal.test.ts` — the legal pages name only the channels turned on (R21)
- `apps/web/test/data.test.ts` — the accepted and refused Pix keys, and the build stopping on a wrong one (R20)
- No test: `SupportBanner`, the window, and the on-demand QR loading.

## Known failures
None.
