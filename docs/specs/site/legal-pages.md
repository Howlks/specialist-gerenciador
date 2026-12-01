# Legal pages and terms

> Status: partial · Area: site

## What it does
Terms, privacy, transparency and security, generated at build time from `data/config.json`.
Each language has its own address. The site also shows the disclaimer and the top notice.

## Rules
R1. Addresses: `/termos`, `/privacidade`, `/transparencia`, `/seguranca` and `/terms`, `/privacy`, `/transparency`, `/security`.
R2. With `marca.url` in the config, each page has its own `canonical` and `hreflang` `pt-BR` and `en`, with `x-default` in Portuguese. Without `marca.url`, it comes out with no `canonical` and no `hreflang`. The menu always has the link to the same page in the other language, with `hrefLang` and `lang`.
R3. The responsible party (name, CNPJ, e-mail) comes from the config. Changing it there updates every page.
R4. With no e-mail in the config, the contact becomes the fixed text "pelos canais do projeto no GitHub" ("through the project's channels on GitHub"), with no link.
R5. Optional privacy sections: Courses goes in with the student area on (`cursos.supabaseUrl`) or with some lesson video; Google account, with `googleClientIdWeb` or `googleClientIdDesktop`; Comments, with the four giscus fields. In the terms, Courses goes in with the student area on or with a course for sale (`checkout`). The stats section always comes out: only the text changes with `analytics`.
R6. In terms and privacy, the numbered headings are renumbered in the order they appear. Security has fixed items 1 to 6; transparency is not numbered.
R7. Privacy and terms describe the local agent: it reads `~/.claude`, `~/.claude.json` and `~/.claude/projects` only on the computer, with no telemetry.
R8. The Google account section names the `drive.appdata` scope and how to delete the data.
R9. The 7-day right of withdrawal only appears when there is a course for sale.
R10. There is no paid sponsorship text and no Pro for sale.
R11. The footer of the pages says the project is not affiliated with Anthropic.
R12. `/.well-known/security.txt` follows RFC 9116: contact, expiry one year from the build (at 00:00 UTC), languages `pt, en`, canonical address and policy. With no e-mail, `Contact` is the URL of `/seguranca`. With no e-mail and no `marca.url`, the file comes out empty.
R13. The raw config is only read on the server. Only `ConfigPublica` reaches the browser, with no responsible party and no course keys.
R14. Disclaimer: the same sentences (`termo.1`, `termo.2`…) in the site window and in the README (LEIA-ME) of the `.zip`.
R15. Top notice: it shows until the user clicks "Entendi" ("Got it") (`notice` in the local state). It also links to transparency and opens the disclaimer window.
R16. Security lists the 8 checks and the warnings with the same texts as the site seals, promises a reply within 72 hours and links to the code only when `comunidade.repositorio` starts with `https://`.
R17. The "Atualizado em" date comes from `CATALOGO.atualizadoEm`.
R18. Terms, privacy and security in English say the Portuguese version prevails. Transparency in English does not.
R19. Each language has its own root, with its own `<html lang>` (`pt-BR` or `en`) and the CSP in a `meta` tag.

## Files
- `apps/web/src/features/legal/PaginaLegal.tsx:27` — metadata (canonical and hreflang) and page
- `apps/web/src/features/legal/comum.ts:46` — renumbering, optional sections (`alunoLigado`, `temVenda`…), contact and footer
- `apps/web/src/features/legal/termos.ts`, `privacidade.ts`, `transparencia.ts`, `seguranca.ts` — texts
- `apps/web/src/features/legal/app.ts` — passages about the local agent
- `apps/web/src/features/legal/RaizLegal.tsx:8` — `<html lang>` and CSP
- `apps/web/src/features/legal/security-txt.ts:6` and `apps/web/src/app/.well-known/security.txt/route.ts:9` — security.txt
- `apps/web/src/lib/paginas.ts:4` — address of each page in each language
- `apps/web/src/lib/dados.server.ts:7` and `apps/web/src/lib/config.ts:18` — raw config on the server and `ConfigPublica` (built in `config.ts:44`)
- `apps/web/src/features/termo/Termo.tsx:21` and `apps/web/src/features/instalador/pacote.ts:21` — disclaimer window and `frasesTermo`, also used by `leiaMe`
- `apps/web/src/features/layout/AvisoTopo.tsx:12` — top notice

## Tests
- `apps/web/test/legal.test.ts` — responsible party, optional sections (courses, Google account, comments), numbering, 7 days with a sale, security, security.txt, no ads
- `apps/web/test/dados.test.ts` — the browser config carries neither the responsible party nor keys
- `apps/web/test/exportacao.test.ts` — pages in both languages, linked to each other; no secret on the site. Only runs with `apps/web/out` generated (line 12); without a build, it is skipped.
- No test: `canonical` and `x-default` (R2), contact with no e-mail on the pages (R4), stats text (R5), student area with no sale in the terms (R9), R11, R14, R15, R17 to R19.

## Known failures
- R9 does not hold with the student area on and no course for sale: the terms add the Courses section, with art. 49 and the 7 days. `apps/web/src/features/legal/termos.ts:26`
- With no e-mail, the contact text breaks the sentence: "Fale com a gente em pelos canais…", "Contact us at through…", "Escreva para pelos canais…", "Write to through…". `apps/web/src/features/legal/termos.ts:57`, `termos.ts:87`, `apps/web/src/features/legal/seguranca.ts:61`, `apps/web/src/features/legal/seguranca.ts:114`
- With no e-mail, the pages' contact has no link and does not use `comunidade.repositorio`. `apps/web/src/features/legal/comum.ts:100`
- The passages about the agent name `specialistagent.com.br` as a fixed value, without reading `marca.url`. `apps/web/src/features/legal/app.ts:7`, `apps/web/src/features/legal/app.ts:17`, `apps/web/src/features/legal/app.ts:30`, `apps/web/src/features/legal/app.ts:39`
- suspected: the fixed cross-references ("veja o item 8", "item 4", "item 1", "item 3") only match the current section order; changing the order breaks them silently. `apps/web/src/features/legal/privacidade.ts:105`, `privacidade.ts:139`, `apps/web/src/features/legal/app.ts:11`
- The texts have not been reviewed by a lawyer.
