# Details drawer, security and media

> Status: partial · Area: manager

## What it does

The side drawer shows everything about an installed thing or a catalog item: status, actions, numbers, security, preview and videos. The preview is ready in the code, but no catalog item has a preview today.

## Rules

R1. The drawer opens for an installed thing (key) or for a catalog item (id), never for both. By key, with a linked catalog item, it shows the installed part and then the catalog part. By id, it shows only the catalog part, even with the item installed.
R2. Header: name, type, official, advanced use, disabled and stars.
R3. Installed part: status with the check time; enable or disable, update, open folder and remove buttons, according to the permissions.
R4. Remove always opens the confirmation modal, which says what happens to that type.
R5. Version actions: roll back, skip the new version, warn again and what's new (see `rollback-skip-whats-new.md`).
R6. Numbers: version, uses in 30 days, last use, tokens, installed on, updated on.
R7. A plugin's tokens come from `claude plugin details <nome>` (30 s), read from "Always-on: ~N tok". They are fetched once per session, when opening by key; if the fetch fails, the scan estimate stays and there is no new attempt. A skill uses the scan estimate.
R8. "Onde fica" (where it lives) shows the path. "O que tem dentro" (what is inside) lists up to 18 skills, commands and agents of the plugin.
R9. The "Na web" (On the web) block shows for whatever has skills (see `on-the-web.md`).
R10. Catalog part: what it does, advanced-use warning, preview, videos, powers, numbers (stars, contributors, license, last push, level and environments), security, PC verdict, how to use, note and packs that contain it.
R11. Catalog actions: "Instalar" (Install) and "Já tenho" (I have it) (not installed), "Gerenciar" (Manage) (opened by the id of an installed item; reopens the drawer by key) and GitHub link.
R12. Security: the seal, the analysis date, the 8 checks (passed, failed or no data), the findings, the "bom saber" (Good to know) (`info` findings), the curation note and the "como analisamos" (How we analyze) link. Without `seg` or without a level, the section does not show. The seal texts (`seg.*` and the Discover subtitle, `disc.sub`) say "Analisado" ("Analyzed") and "análise" ("analysis"), never "verificado" (verified), "seguro" (safe) or "garantido" (guaranteed); the seal filter (`packages/core/src/filter-texts.ts`) too.
R13. The level shown is the one reviewed by curation, when it exists; otherwise the automatic one.
R14. With the "não roda" (Won't run) verdict, the cloud offer shows (if the feed brings the affiliate). With the `addon` verdict, the PC block does not show.
R15. Preview: task, before and after image, optional clip (muted, no autoplay, `preload="none"`) and credit. The files come from `<catalog site> + src`. License `proprio` shows as "feitas pelo Specialist Agent, CC BY 4.0" (made by Specialist Agent, CC BY 4.0).
R16. With no preview, it shows an honest empty state with a summary of the item or the pack.
R17. Creator videos: YouTube and Instagram only; a link outside that format is hidden. Those in the screen language come first. The player `iframe` only loads after the click. Always with a link to the original and to the channel.
R18. `Esc`, the close button and a click on the backdrop close the drawer. Switching screens too. With a modal open, `Esc` closes only the modal.
R19. An installed thing with no catalog item shows "O que ele faz" (What it does) with its own description.
R20. "Como usar" (How to use) replaces `{TORCH}` with `cuda` (nvidia card, not on mac) or `cpu`.
R21. Confirming an install, remove, roll back, update all, confirming a bulk action and building "Na web" (On the web) close the drawer.

## Files

- `apps/gerenciador/src/interface/src/features/drawer/ItemDrawer.tsx:10` — the drawer
- `apps/gerenciador/src/interface/src/features/drawer/EntryDetails.tsx:20` — installed part
- `apps/gerenciador/src/interface/src/features/drawer/CatalogDetails.tsx:18` — catalog part
- `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:14` — security
- `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:13` — preview and videos
- `apps/gerenciador/src/interface/src/state/actions.ts:33` — open, close and fetch tokens
- `apps/gerenciador/src/interface/src/App.tsx:26` — `Esc` shortcut
- `apps/gerenciador/src/agente/claude.ts:176` — plugin tokens
- `packages/core/src/media.ts` — video and player rules

## Tests

- `apps/gerenciador/tests/interface/app.test.tsx` — the row opens the drawer and `Esc` closes it.
- `apps/gerenciador/tests/interface/midia.test.tsx` — honest empty state and video only on click.
- `apps/gerenciador/tests/agente/midia.test.ts` — content policy for frames and preview.
- `apps/gerenciador/tests/interface/regressoes.test.tsx` — headings without skipping a level.
- `apps/gerenciador/tests/agente/textos.test.ts` — drawer headings do not repeat.
- `apps/gerenciador/tests/interface/textos-e-ci.test.ts` — seal texts, in both languages and in the core filter, without verified, safe or guaranteed (R12).

## Known failures

- No item has `previa` and the `apps/web/public/previas/` folder does not exist: only the empty state shows.
- The preview `src` is appended to the site without a check. A `src` without a leading slash would change the address. `apps/gerenciador/src/interface/src/features/midia/Midia.tsx:31` (suspected; the CSP limits the damage)
- The preview uses `siteUrl(catalog)`, which comes from the feed's `site` (`apps/gerenciador/src/interface/src/lib/catalog.ts:57`), but the CSP only accepts `ORIGEM_SITE` (`apps/gerenciador/src/agente/servidor.ts:37-44`). With another `site` in the feed, the preview does not load. Today both are the same.
- Security only informs. There is no "ver o relatório" (see the report) button, nor the analyzed commit next to what is installed.
- For an installed thing outside the catalog, there is no security information at all.
- A package finding does not show its package (`pacote`) or its advisory ids (`falhas`), which the site shows (`site/security-and-seals.md` R8): only the file. `apps/gerenciador/src/interface/src/features/drawer/SecuritySection.tsx:29`
