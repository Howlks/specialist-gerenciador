# Legal pages and terms

> Status: ready · Area: site

## What it does
Terms, privacy, transparency and security, generated at build time from `data/config.json`.
Each language has its own address, English for both: the Portuguese pages live under `/pt/`. The site also shows the disclaimer and the top notice.

## Rules
R1. Addresses: `/pt/terms`, `/pt/privacy`, `/pt/transparency`, `/pt/security` and `/terms`, `/privacy`, `/transparency`, `/security`. The old Portuguese addresses (`/termos`, `/privacidade`, `/transparencia`, `/seguranca`) are redirect pages to the `/pt/` ones (`site/routes-and-static-export.md` R18).
R2. With `marca.url` in the config, each page has its own `canonical` and `hreflang` `pt-BR` and `en`, with `x-default` in Portuguese. Without `marca.url`, it comes out with no `canonical` and no `hreflang`. The menu always has the link to the same page in the other language, with `hrefLang` and `lang`.
R3. The responsible party (name, CNPJ, e-mail) comes from the config. Changing it there updates every page. With a name and no CNPJ, it reads "<name>, pessoa física" ("<name>, a private individual").
R4. With no e-mail in the config, the contact becomes the text "pelos canais do projeto no GitHub" ("through the project's channels on GitHub"), linked to the issues of the community repository (`comunidade.repositorio`, with the same fallback as `site/community.md` R12). Inside a sentence, the preposition goes only before the e-mail ("Fale com a gente em <e-mail>", "Fale com a gente pelos canais…"), so the sentence never breaks.
R5. Optional privacy sections: Courses goes in with the student area on (`cursos.supabaseUrl`) or with some lesson video; Google account, with `googleClientIdWeb` or `googleClientIdDesktop`; Comments, with the four giscus fields. In the terms, Courses goes in with the student area on or with a course for sale (`checkout`). The stats section always comes out: only the text changes with `analytics`.
R6. In terms and privacy, the numbered headings are renumbered in the order they appear. Security has fixed items 1 to 6; transparency is not numbered.
R7. Privacy and terms describe the local agent: it reads `~/.claude`, `~/.claude.json` and `~/.claude/projects` only on the computer, with no telemetry. They name the site by the host of `marca.url` (fallback `specialistagent.com.br`). The agent takes `catalog.json` from that site, but `app.json` from the fixed `FEED_URL` (`apps/manager/src/agent/update.ts:13`): if the domain moves, `FEED_URL` and `SITE_ORIGIN` must move in the same change, or this text is wrong about `app.json`.
R8. The Google account section names the `drive.appdata` scope and how to delete the data. It does not say the file stores the language: the language is not synced (`site/site-google-account.md`).
R9. The 7-day right of withdrawal (art. 49 of the CDC) only appears when there is a course for sale. With the student area on and no sale, the terms have the Courses section without it.
R10. There is no paid sponsorship text and no Pro for sale.
R11. The footer of the pages says the project is not affiliated with Anthropic.
R12. `/.well-known/security.txt` follows RFC 9116: contact, expiry one year from the build (at 00:00 UTC), languages `pt, en`, canonical address and policy, the URL of `/security`. With no e-mail, `Contact` is that URL too. With no e-mail and no `marca.url`, the file comes out empty.
R13. The raw config is only read on the server. Only `PublicConfig` reaches the browser, with no responsible party and no course keys.
R14. Disclaimer: the same sentences (`terms.1`, `terms.2`…) in the site window and in the README (LEIA-ME) of the `.zip`.
R15. Top notice: it shows until the user clicks "Entendi" ("Got it") (`notice` in the local state). It also links to transparency and opens the disclaimer window.
R16. Security lists the 8 checks and the warnings with the same texts as the site seals, promises a reply within 72 hours and links to the code only when `comunidade.repositorio` starts with `https://`.
R17. The "Atualizado em" date comes from `CATALOG.atualizadoEm`.
R18. Terms, privacy and security in English say the Portuguese version prevails. Transparency in English does not.
R19. Each language has its own root, with its own `<html lang>` (`pt-BR` or `en`) and the CSP in a `meta` tag.
R20. Cross-references between sections ("veja o item 8") are written as `{{ref:<id>}}` and computed after renumbering, from the `<h2 id>` of the section (`responsavel`, `hospedagem`, `cursos`, `responsabilidade`, `contato`). A reference with no section stops the build.
R21. The legal pages name only the support channels turned on in `apoio` (GitHub Sponsors, Pix, other links), with the same rules as the site (`buildPublicConfig`). With none, transparency and terms say donations are not open yet, and privacy has no Donations section; with only other links, privacy has none either.
R22. Privacy has "Para que usamos dados, base legal e prazos" ("What we use data for, legal basis and retention"): one item per use, each with its purpose, its LGPD art. 7 basis and how long the data is kept. The contact is always there; Google account, comments, GitHub Sponsors, Pix and the student area only when they are on.
R23. Privacy has "Serviços de terceiros e dados fora do Brasil" ("Third-party services and data outside Brazil"): GitHub (with the comments and Sponsors when on), npm, Node.js, Google (with the account), giscus (with the comments), Supabase (with the student area), YouTube and Instagram. It says they process data mainly in the United States and that nothing is sold or passed on. The desktop app section names the installer's downloads (GitHub Releases, nodejs.org) and the connector the AI starts with `npx` from the npm registry; the links section names the authors' pictures that come from GitHub, the video thumbnails that come from YouTube (`i.ytimg.com`) when the list shows, and the videos that only load after a click.
R24. Hosting: the site is on GitHub Pages, GitHub keeps the visitors' IP logs, and the project does not receive or keep them. No Marco Civil art. 15 promise: that article binds legal entities, and the logs are GitHub's.
R25. The responsible party is a small-scale processing agent and does not appoint a data protection officer (Resolution CD/ANPD 2/2022, art. 11): the privacy contact is the channel. The rights section lists the art. 18 rights, says requests are free and answered within 15 days (art. 19), and that the request may need to be confirmed.
R26. With the Google account on, privacy says where the desktop app keeps the permission (a file only the user reads) and carries the Google API Services User Data Policy sentence about Limited Use, with its link.
R27. Terms: "as is" and the liability limits hold "to the extent the law allows", and an "Lei aplicável" ("Applicable law") section says Brazilian law applies and that the rights the law gives, such as those of the Consumer Protection Code, are not taken away. Privacy's children section: made for people who set up programming and AI tools, no chat and no advertising profile, Google's and GitHub's minimum ages, deletion on request.

R28. Until there is a company, the project is kept by a private individual and only takes donations. With no `responsavel.cnpj`: terms and transparency say the project is personal, kept by the responsible party as a private individual, and that the GitHub organization (the owner of `comunidade.repositorio`, today Howlks) is only a name, not a company, with no CNPJ and nothing for sale; transparency says donations and affiliate commissions are received by that person; privacy says Pix donations go to that person's account. With a CNPJ, none of this shows. Donations, in the terms, transparency, `/support` and the disclaimer, are voluntary gifts that buy no product, service, support, priority or place in the catalog; the terms say how to get back a donation sent by mistake. `/support` does not announce Pro or courses. The data build stops a course with `checkout` or `pro.ligado: true` while `responsavel.cnpj` is empty (`checkSalesConfig`).
R29. Terms, for a free tool kept by one person: the code is open under the MIT license, provided "as is"; the project has no control over third-party projects (no code review, no follow-up of changes, no guarantee they work, are safe or stay available) and the catalog data comes from public sources and may be wrong; an author's removal request is granted without a reason, and rights holders write to the contact; the specialist's suggestions are automatic, run on the computer, are not professional advice, and inside an AI the answers are the AI's; back up before installing; the seals are automatic, limited checks; the service may change or end without notice and help comes with no deadline beyond the ones promised in writing; the user answers for their own use; not endorsed by the authors; a part held invalid leaves the rest in force.

## Files- `apps/web/src/features/legal/LegalPage.tsx:28` — metadata (canonical and hreflang) and page
- `apps/web/src/features/legal/common.ts:52` — renumbering and cross-references; optional sections (`studentAreaOn`, `hasSale`, `supportChannels`…), `siteHost`, the private individual (`isIndividual`, `individualNote`), contact (`contactPhrase`) and footer
- `scripts/courses.mjs:122` — `checkSalesConfig`: no course sale and no Pro without a CNPJ (R28)
- `apps/web/src/features/legal/terms.ts`, `privacy.ts`, `transparency.ts`, `security.ts` — texts
- `apps/web/src/features/legal/app.ts` — passages about the local agent
- `apps/web/src/features/legal/LegalRoot.tsx:8` — `<html lang>` and CSP
- `apps/web/src/features/legal/security-txt.ts:6` and `apps/web/src/app/.well-known/security.txt/route.ts:9` — security.txt
- `apps/web/src/lib/pages.ts:5` — address of each page in each language (Portuguese under `/pt/`)
- `apps/web/src/lib/data.server.ts:7` and `apps/web/src/lib/config.ts:18` — raw config on the server and `PublicConfig` (built in `config.ts:50`)
- `apps/web/src/features/terms/LiabilityTerms.tsx:21` and `apps/web/src/features/installer/package.ts:21` — disclaimer window and `liabilitySentences`, also used by `readme`
- `apps/web/src/features/layout/TopNotice.tsx:12` — top notice

## Tests
- `apps/web/test/legal.test.ts` — responsible party, optional sections (courses, Google account, comments, donations), numbering, cross-references with every optional section on and off (R20), 7 days only with a sale (R9), contact with no e-mail (R4), host from `marca.url` (R7), support channels (R21), the LGPD review items (R22 to R27), the private individual and donations (R28), the terms items (R29), security, security.txt, no ads
- `apps/web/test/data.test.ts` — the browser config carries neither the responsible party nor keys; the build stops a sale without a CNPJ (R28)
- `apps/web/test/export.test.ts` — pages in both languages, linked to each other; no secret on the site. Only runs with `apps/web/out` generated (line 14); without a build, it is skipped.
- No test: `canonical` and `x-default` (R2), stats text (R5), R11, R14, R15, R17 to R19.

## Known failures
- No lawyer has reviewed the texts. On 2026-12-04 they were checked against public LGPD checklists (art. 9 elements, ANPD resolutions 2/2022, 18/2024 and 19/2024, the ECA Digital, the CDC), which gave R22 to R27. Two points still need a lawyer: which art. 33 mechanism covers the data that reaches GitHub, Google and npm in the United States (the page only informs, R23), and whether the liability limits hold under the CDC for a free service funded by affiliates and donations.
- Paid courses and Pro: Decree 7,962/2013 asks for the name, CPF or CNPJ and an address on the site before a sale. The build stops a sale with no CNPJ (R28), but the address and the course texts of the terms still need a lawyer's review before the first sale.
- The ECA Digital (Law 15,211/2025) analysis is not written down: the site is not aimed at children and has no open interaction, purchases or profiling, but saying so on the page does not by itself take a service out of the law.
