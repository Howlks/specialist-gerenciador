# Packs screen

> Status: ready · Area: manager

## What it does

Shows the catalog packs by theme, with each one's progress on this computer and the button to install what is missing.

## Rules

R1. The top shows the total number of packs.
R2. Filter by theme: "todos" (All) and one chip per theme in `catalog.themes` that has at least 1 pack, with the count. A pack with a theme outside `catalog.themes` gets no chip and only shows in "todos" (All). The chosen theme lives in the in-memory store: it stays the same when switching screens and goes back to "todos" (All) on reload. A stored theme that no longer has a pack (the catalog changed) counts as "todos" (All), so the screen never shows an empty list with no chip pressed. The chips are a group named "Filtrar por tema" (Filter by theme).
R3. Card: theme ("Setup de referência", Reference setup, on a reference setup), "Uso avançado" (Advanced use) mark, name, tagline (`pitch`), goal, the source block of a reference setup ([../core/reference-setups.md](../core/reference-setups.md) R9, R10: a plain link that never calls the agent), items (with what is already installed marked), progress bar and "`<instalados>` de `<total>` instalados" (`<installed>` of `<total>` installed).
R4. Pack items that do not exist in the catalog are ignored in the count, the list, the plan and the videos.
R5. With missing items: "Instalar o pack" (Install the pack) (none installed) or "Instalar o que falta (n)" (Install what's missing (n)) (some installed). The button opens the plan with only the missing items. For the screen reader, its name also carries the pack: "Instalar o pack: `<nome>`" (Install the pack: `<name>`). Progress and button wrap to two lines when they do not fit on one, in either language.
R6. With everything installed, it shows "Pack completo" (Pack complete) in place of the button.
R7. A pack with some item with the `risco` seal shows the security warning.
R8. The "Uso avançado" (Advanced use) mark and the warning show when the pack has `advanced` or some item has its own `advanced`. The warning shows the pack's risk (if it is marked) and the names of the marked items. An item that only counts as advanced for being only in advanced packs (`isAdvancedItem`) does not go into this count.
R9. "Prévia e vídeos" (Preview and videos) stays closed. When open, it shows the pack's preview; with no preview, it shows "Ainda sem prévia" (No preview yet) and the summary: how many items, the names and the goal.
R10. Clicking a pack item opens its drawer. An installed item says "Instalado" (Installed) to the screen reader, not only with the green color and the check.
R11. There is no "Pro" pack and no paid pack on this screen.
R12. Videos, up to 4: if the pack has `videos`, only its valid ones; otherwise, the first valid video of each item, without repeating an address. Those in the window's language come first (see `drawer-and-media.md`).
R13. (Defensive: the catalog validation refuses a pack with no item or with an id outside the catalog, `packages/core/src/catalog.ts:117`.) A pack with all items outside the catalog shows "0 de 0 instalados" (0 of 0 installed), bar at 0% and "Pack completo" (Pack complete).
R14. Only the catalog packs show here. Community packs (`data/community.json`) show only on the site (`site/community.md`).
R15. Installing a pack does not apply any context controller profile. The default profile of a theme already lists the items of that theme's packs (`perfisPadrao`); applying it is done on the Perfis screen (`planned/profiles-screen.md`).
R16. The videos in "Prévia e vídeos" use the drawer's card (`drawer-and-media.md` R17 and R27): the PT or EN badge, and the YouTube thumbnail from `i.ytimg.com` only with the feed switch `app.videoThumbnails` on (off, the text card). The section starts closed and the thumbnails are lazy, so the window only asks for them when "Prévia e vídeos" opens.
R17. With no pack to show (empty catalog), the body shows the "Nenhum pack para mostrar" (No packs to show) empty state.
R18. The card opens with the pack's cover, the one the site shows ([../site/pack-cover.md](../site/pack-cover.md) R8): the `cover` of the catalog (`/covers/<name>.png`, the pack's own or its theme's, chosen by the data build) at `SITE_ORIGIN`, the only origin the window's content policy lets images come from. Any other shape, or no `cover`, shows no cover. From edge to edge, cropped to 16 by 9, with an empty `alt` (the name is the title), the 1200 by 630 size in `width` and `height`, loaded only near the screen and with no referrer. When the image fails (no network or a broken file), the card stays, without the cover.
R19. A missing item curation blocked (`core/install-plan.md` R27) stays out of R5: the button opens the plan with the other missing items and counts only them, a line names it ("Bloqueado pela curadoria, fica fora da instalação: X." / "Blocked by curation, left out of the install: X."), and with only blocked items missing the button is disabled.

## Files

- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:24` — the card, the progress and the button
- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:29` — `PackCover`; `apps/manager/src/interface/src/lib/catalog.ts:74` — `packCoverSrc` (R18)
- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:68` — the screen and the theme chips
- `apps/manager/src/interface/src/features/advanced/AdvancedNotice.tsx:38` — advanced-use warning on the pack
- `apps/manager/src/interface/src/components/Minis.tsx:11` — item pills, with "Instalado" (Installed) for the screen reader (R10)
- `apps/manager/src/interface/src/features/media/Media.tsx:16` — preview or summary
- `packages/core/src/media.ts:59` — order and choice of the pack's videos
- `apps/manager/src/interface/src/state/store.ts:155` — theme filter in memory
- `apps/manager/src/interface/src/i18n/pt/base.ts:155` — button and progress texts
- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:66` — `PackCard`, the blocked items left out (R19)
- `apps/manager/src/interface/src/features/packs/PacksScreen.tsx:41` — `ReferenceSource`, the reference setup block (R3)

## Tests

- `apps/manager/tests/interface/media.test.tsx` — preview and item videos inside "Prévia e vídeos" (Preview and videos).
- `apps/manager/tests/interface/drawer-tabs.test.tsx` — the YouTube thumbnails in "Prévia e vídeos" only with the switch on, with no referrer (R16).
- `apps/manager/tests/interface/app.test.tsx` — the screen opens with the title.
- `apps/manager/tests/interface/pack-cover.test.tsx` — the accepted cover addresses, the cover first on the card with its attributes, none without `cover`, and the card without it when the image fails (R18).
- `apps/manager/tests/interface/ux-audit.test.tsx` — the named theme group and a stored theme with no pack falling back to "todos" (R2); the button name with the pack (R5); the installed item named for the screen reader (R10); the empty state (R17).
- `apps/manager/tests/agent/ux-audit-styles.test.ts` — the foot that wraps (R5).
- The progress, the button texts and the advanced-use warning have no test of their own.
- `apps/manager/tests/interface/reference-setup.test.tsx` — the reference setup tag and block, no agent call on its link, and its theme chip (R2, R3)
- `apps/manager/tests/interface/blocked-item.test.tsx` — R19: the plan asks only for the other missing items and the line names the blocked one; disabled with only blocked items missing, in English

## Known failures

None.
