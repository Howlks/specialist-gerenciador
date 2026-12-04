# Legal pages and terms

> Status: ready · Area: site

## What it does
Terms, privacy, transparency and security, generated at build time from `data/config.json`.
Each language has its own address, English for both: the Portuguese pages live under `/pt/`. The site also shows the disclaimer and the top notice.

## Rules
R1. Addresses: `/pt/terms`, `/pt/privacy`, `/pt/transparency`, `/pt/security` and `/terms`, `/privacy`, `/transparency`, `/security`. The old Portuguese addresses (`/termos`, `/privacidade`, `/transparencia`, `/seguranca`) are redirect pages to the `/pt/` ones (`site/routes-and-static-export.md` R18).
R2. With `marca.url` in the config, each page has its own `canonical` and `hreflang` `pt-BR` and `en`, with `x-default` in Portuguese. Without `marca.url`, it comes out with no `canonical` and no `hreflang`. The menu always has the link to the same page in the other language, with `hrefLang` and `lang`.
R3. The responsible party (name, CNPJ, e-mail) comes from the config. Changing it there updates every page.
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
R14. Disclaimer: the same sentences (`termo.1`, `termo.2`…) in the site window and in the README (LEIA-ME) of the `.zip`.
R15. Top notice: it shows until the user clicks "Entendi" ("Got it") (`notice` in the local state). It also links to transparency and opens the disclaimer window.
R16. Security lists the 8 checks and the warnings with the same texts as the site seals, promises a reply within 72 hours and links to the code only when `comunidade.repositorio` starts with `https://`.
R17. The "Atualizado em" date comes from `CATALOG.atualizadoEm`.
R18. Terms, privacy and security in English say the Portuguese version prevails. Transparency in English does not.
R19. Each language has its own root, with its own `<html lang>` (`pt-BR` or `en`) and the CSP in a `meta` tag.
R20. Cross-references between sections ("veja o item 8") are written as `{{ref:<id>}}` and computed after renumbering, from the `<h2 id>` of the section (`responsavel`, `hospedagem`, `cursos`, `responsabilidade`). A reference with no section stops the build.
R21. The legal pages name only the support channels turned on in `apoio` (GitHub Sponsors, Pix, other links), with the same rules as the site (`buildPublicConfig`). With none, transparency and terms say donations are not open yet, and privacy has no Donations section; with only other links, privacy has none either.

## Files
- `apps/web/src/features/legal/LegalPage.tsx:27` — metadata (canonical and hreflang) and page
- `apps/web/src/features/legal/common.ts:52` — renumbering and cross-references; optional sections (`studentAreaOn`, `hasSale`, `supportChannels`…), `siteHost`, contact (`contactPhrase`) and footer
- `apps/web/src/features/legal/terms.ts`, `privacy.ts`, `transparency.ts`, `security.ts` — texts
- `apps/web/src/features/legal/app.ts` — passages about the local agent
- `apps/web/src/features/legal/LegalRoot.tsx:8` — `<html lang>` and CSP
- `apps/web/src/features/legal/security-txt.ts:6` and `apps/web/src/app/.well-known/security.txt/route.ts:9` — security.txt
- `apps/web/src/lib/pages.ts:5` — address of each page in each language (Portuguese under `/pt/`)
- `apps/web/src/lib/data.server.ts:7` and `apps/web/src/lib/config.ts:18` — raw config on the server and `PublicConfig` (built in `config.ts:50`)
- `apps/web/src/features/terms/LiabilityTerms.tsx:21` and `apps/web/src/features/installer/package.ts:21` — disclaimer window and `liabilitySentences`, also used by `readme`
- `apps/web/src/features/layout/TopNotice.tsx:12` — top notice

## Tests
- `apps/web/test/legal.test.ts` — responsible party, optional sections (courses, Google account, comments, donations), numbering, cross-references with every optional section on and off (R20), 7 days only with a sale (R9), contact with no e-mail (R4), host from `marca.url` (R7), support channels (R21), security, security.txt, no ads
- `apps/web/test/data.test.ts` — the browser config carries neither the responsible party nor keys
- `apps/web/test/export.test.ts` — pages in both languages, linked to each other; no secret on the site. Only runs with `apps/web/out` generated (line 14); without a build, it is skipped.
- No test: `canonical` and `x-default` (R2), stats text (R5), R11, R14, R15, R17 to R19.

## Known failures
- Waits on the owner: a lawyer's review of the terms and privacy texts, before paid courses (`checkout`) or the Google account go live. Until then the pages describe a free tool with no sign-up.
