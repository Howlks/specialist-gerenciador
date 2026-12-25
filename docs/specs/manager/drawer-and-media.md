# Details drawer, security and media

> Status: ready · Area: manager

## What it does

The side drawer shows everything about an installed thing or a catalog item: status, actions, numbers, security, preview and videos. It is organized like the site's drawer (`site/item-drawer.md`): a fixed header and tabs, "Visão geral", "Instalar", "Vídeos", "Segurança" and "Detalhes". The preview is ready in the code, but no catalog item has a preview today.

## Rules

R1. The drawer opens for an installed thing (key) or for a catalog item (id), never for both. By key, with a linked catalog item, each tab shows the installed part first and then the catalog part. By id, it shows only the catalog part, even with the item installed.
R2. Header: name, type, official, advanced use, disabled and stars.
R3. Installed part: status with the check time; enable or disable, update, open folder and remove buttons, according to the permissions.
R4. Remove always opens the confirmation modal, which says what happens to that type.
R5. Version actions: roll back, skip the new version, warn again and what's new (see `rollback-skip-whats-new.md`).
R6. Numbers: version, uses in 30 days, last use, tokens, installed on, updated on.
R7. A plugin's tokens come from `claude plugin details <nome>` (30 s), read from "Always-on: ~N tok". They are fetched once per session, when opening by key; if the fetch fails, the scan estimate stays and there is no new attempt. A skill uses the scan estimate.
R8. "Onde fica" (where it lives) shows the path. "O que tem dentro" (what is inside) lists up to 18 skills, commands and agents of the plugin.
R9. The "Na web" (On the web) block shows for whatever has skills (see `on-the-web.md`).
R10. Catalog part: what it does, advanced-use warning, preview, videos, powers, numbers (stars, contributors, license, last push, level and environments), security, PC verdict, how to use, note, packs that contain it and the community tips (`operations/community-tips.md` R16).
R11. Catalog actions: "Instalar" (Install) and "Já tenho" (I have it) (not installed), "Gerenciar" (Manage) (opened by the id of an installed item; reopens the drawer by key) and GitHub link.
R12. Security only informs: the seal, the analysis date, "O que foi lido" ("What was read", `operations/full-catalog-scan.md` R11), "Origem dos pacotes" (`operations/package-provenance.md` R4), the 8 checks (passed, failed or no data, each result with a name for the screen reader: "Passou" (Passed), "Não passou" (Failed) or "Sem dados" (No data)), the findings (a `risk` finding's icon is named "Risco" (Risk), so the level does not rest on the color alone), the "bom saber" (Good to know) (`info` findings), the curation note and the "como analisamos" (How we analyze) link. Each finding shows its file; a package finding also shows its package (`package`) and up to 5 advisory ids (`advisories`), as on the site (`site/security-and-seals.md` R8). Without `security` or without a level, the section does not show. An installed thing outside the catalog shows its analysis on this computer instead (`analyze-in-the-window.md` R3); the per-layer report is `planned/security-phase-2.md` R14. Next to the seal comes the label computed in the core (`securityLabel`, `planned/security-phase-2.md` R13): "Bloqueado pela curadoria" (Blocked by curation), "Código não lido" (Code not read), "Instala uma versão fixa" (Installs a pinned version) or "Pode instalar uma versão mais nova" (May install a newer version), each with a tooltip; `risk` and "Código não lido" show no second pill, since the seal already says them (`site/security-and-seals.md` R3). For an npm program installed at another version than the one the item's commands install (`installedVersionOf`), "Versão não analisada" (Version not analyzed) takes the place of "Analisado" and of the label, with both versions; "Revise antes" and "Risco" stay. The date line says "analisado em <data>, no commit <7 hex>" ("analyzed on <date>, at commit <7 hex>") with `security.commit`, and "analisado em <data>" without it (`planned/security-phase-2.md` R15). The seal texts (`security.*` and the Discover subtitle, `disc.sub`) say "Analisado" ("Analyzed") and "análise" ("analysis"), never "verificado" (verified), "seguro" (safe) or "garantido" (guaranteed); the seal filter (`packages/core/src/filter-texts.ts`) too.
R13. The level shown is the one reviewed by curation, when it exists; otherwise the automatic one.
R14. With the "não roda" (Won't run) verdict, the cloud offer shows (if the feed brings the affiliate). With the `addon` verdict, the PC block does not show.
R15. Preview: task, before and after image, optional clip (muted, no autoplay, `preload="none"`) and credit. The files come from `SITE_ORIGIN + src` (`apps/manager/src/shared/site.ts`, the same origin as the content policy), never from the catalog's `site`. A `src` outside `/previas/<id>/<arquivo>` (the build's check, `PREVIEW_IMAGE` and `PREVIEW_CLIP` in `packages/core/src/media.ts`) is not shown: an image outside it gives the empty state (R16), a clip outside it is left out. License `proprio` shows as "feitas pelo Specialist Agent, CC BY 4.0" (made by Specialist Agent, CC BY 4.0).
R16. With no preview, it shows an honest empty state with a summary of the item or the pack.
R17. Creator videos: YouTube and Instagram only; a link outside that format is hidden. Those in the screen language come first. The player `iframe` only loads after the click. Always with a link to the original and to the channel. A video with `language` `pt` or `en` shows a PT or EN badge (any other value shows none), with a spoken text ("Vídeo em português" or "Vídeo em inglês"), and its title carries `lang`: a title is never translated, as on the site (`site/item-drawer.md` R11).
R18. `Esc`, the close button and a click on the backdrop close the drawer. Switching screens too. With a modal open, `Esc` closes only the modal.
R19. An installed thing with no catalog item shows "O que ele faz" (What it does) with its own description.
R20. "Como usar" (How to use) replaces `{TORCH}` with `cuda` (nvidia card, not on mac) or `cpu`.
R21. Confirming an install, remove, roll back, update all, confirming a bulk action and building "Na web" (On the web) close the drawer.
R22. Fixed header: the name and the tags (R2), the close button and, below them, the tab list. Only the body scrolls.
R23. Tabs, in the site's order and with its names (`site/item-drawer.md` R8): "Visão geral" ("Overview"), "Instalar" ("Install"), "Vídeos" ("Videos", with the count, only with a video R17 keeps), "Segurança" ("Security", only when R12 shows the section) and "Detalhes" ("Details").
R24. The tabs follow the WAI-ARIA pattern of `installed-screen.md` R30, with automatic activation: `tablist`, `tab` with `aria-selected` and `aria-controls`, and `tabpanel`; the left and right arrows move and select (wrapping), Home and End the first and the last; only the selected tab is in the Tab order. Only the selected panel is rendered. Switching tabs scrolls the body back to the top. The drawer opens on "Visão geral", and opening another thing (another key or id) goes back to it.
R25. What goes in each tab. "Visão geral": the installed status with the check time (R3), what it does (the catalog's text or R19), the advanced-use warning, the powers, a connector's tools (R28), the PC verdict with the cloud offer (R14), the preview (R15, R16) and the measured score, only with a measurement (`core/eval-score.md` R12, R13). "Instalar": the item guide (`core/item-guide.md` R11), the installed actions (R3, R4), the version actions (R5), "Na web" (R9), the catalog actions (R11) and "Como usar" (R20). "Vídeos": R17. "Segurança": R12. "Detalhes": the installed numbers (R6, R7), where it lives and what is inside (R8), the catalog numbers (R10), the note, the packs that contain it and the community tips.
R26. A section with nothing to show does not exist, and neither does a tab with nothing: an installed thing outside the catalog has no "Vídeos", and "Segurança" only with something to analyze (`analyze-in-the-window.md` R3). The one exception is the preview, which keeps its honest empty state (R16).
R27. Video thumbnails depend on the feed switch `app.videoThumbnails` (`data/config.json`, published in `app.json` only as `true`, `operations/data-pipeline.md` R7). Off (the default, and also when the feed lacks it or brings anything other than `true`): each card is the text card (title, creator and platform), nothing is asked of YouTube before the click and the content policy's `img-src` does not have `https://i.ytimg.com`. On: a YouTube card shows the thumbnail from `THUMBNAIL_ORIGIN` (`videoThumbnail`, `core/media.md` R10), lazy and with no referrer, and the agent adds `THUMBNAIL_ORIGIN` to `img-src` (`local-server.md` R12), read from the feed at each page it serves. A thumbnail that does not load (for example, the feed turned the switch on after the window opened) falls back to the text card. Instagram always has the text card. The packs screen uses the same card (`packs-screen.md` R16).
R28. An MCP connector's tools (`core/connector-tools.md` R6, R7): the author's list from the catalog, with the day it was checked and the "~N tokens" estimate. On an installed connector that `specialist-agent context --measure` measured (opened by key, or by id from the catalog, which reads the installed entry for it), the measured cost replaces the estimate, and the measured list shows when its tools are not the listed ones; an installed connector outside the catalog shows its measured list alone. Without a list or a measurement, the section does not exist (R26).
R29. An item curation blocked (`core/install-plan.md` R27): "Instalar" (R11) is disabled, with "Bloqueado pela curadoria" ("Blocked by curation") and curation's note under the buttons, named by `aria-describedby`. "Já tenho" stays.

## Files

- `apps/manager/src/interface/src/features/drawer/ItemDrawer.tsx:70` — the drawer; `:34` — `drawerTabs`, the tabs of what is open (R23, R26)
- `apps/manager/src/interface/src/components/Tabs.tsx:25` — `Tabs`, roles and keyboard (R24)
- `apps/manager/src/interface/src/components/Drawer.tsx:21` — fixed header and the body that scrolls (R22, R24)
- `apps/manager/src/interface/src/features/drawer/EntryDetails.tsx:24` — installed part: `EntryOverview`; `:68` — `EntryInstall`; `:121` — `EntryFacts`; `:63` — `hasEntryInstallPart`
- `apps/manager/src/interface/src/features/drawer/CatalogDetails.tsx:19` — catalog part: `CatalogOverview`; `:72` — `CatalogInstall`; `:118` — `CatalogFacts`; `:149` — `CatalogTips`
- `apps/manager/src/interface/src/features/drawer/ConnectorTools.tsx:23` — `ConnectorTools`, a connector's tools (R28)
- `apps/manager/src/interface/src/features/drawer/SecuritySection.tsx:14` — security
- `apps/manager/src/interface/src/features/media/Media.tsx:18` — preview; `:106` — videos, with the language badge and the thumbnail (R17, R27)
- `apps/manager/src/shared/site.ts:10` — `videoThumbnailsOn`, the switch for the agent and the window (R27)
- `apps/manager/src/agent/server.ts:48` — `contentPolicy`, the thumbnail host only with the switch on (R27)
- `apps/manager/src/interface/src/state/actions.ts:33` — open, close and fetch tokens
- `apps/manager/src/interface/src/App.tsx:26` — `Esc` shortcut
- `apps/manager/src/agent/claude.ts:193` — plugin tokens
- `packages/core/src/media.ts` — video and player rules
- `apps/manager/src/interface/src/features/drawer/CatalogDetails.tsx:72` — `CatalogInstall`, "Instalar" disabled for a blocked item; `apps/manager/src/interface/src/lib/catalog.ts:57` — `isBlocked`; `:59` — `blockedReason` (R29)

## Tests

- `apps/manager/tests/interface/app.test.tsx` — the row opens the drawer and `Esc` closes it.
- `apps/manager/tests/interface/tips.test.tsx` — the community tips in "Detalhes" (R10, R25).
- `apps/manager/tests/interface/drawer-tabs.test.tsx` — tab order and names, the tab list outside the body, roles and `aria-controls` (R22, R23); arrows wrapping, Home, End and only the selected tab in the Tab order, another thing back on the overview, and closing with `Esc` and opening the same thing again back on the overview (R24); an installed thing outside the catalog with four tabs, the installed part before the catalog part (R1, R25); no video, no security or nothing to do hides the tab (R26); the language badge, and none for a value other than `pt` or `en` (R17); thumbnails off by default and with a non-`true` value, on with no referrer, a failed one back to the text card, and the same switch on the packs screen (R27).
- `apps/manager/tests/interface/connector-tools.test.tsx` — a connector's tools before install, the measured cost in place of the estimate (by key and by id), the measured list only when it differs (R28).
- `apps/manager/tests/interface/media.test.tsx` — honest empty state and video only on click; the preview files come from `SITE_ORIGIN` even with another `site` in the catalog, and a `src` outside `/previas/<id>/` is not shown (R15).
- `apps/manager/tests/interface/versions.test.tsx` — the version actions in the "Instalar" tab (R5, R25).
- `apps/manager/tests/agent/media.test.ts` — content policy for frames and preview, with the origin of `data/config.json` (R15); `img-src` takes `https://i.ytimg.com` only with the switch on, the window page follows the switch at each load and the kept feed drops a non-`true` value (R27).
- `apps/web/test/data.test.ts` — `app.json` carries `app.videoThumbnails` only as `true` (R27).
- No test of the scroll back to the top when switching tabs (R24) or of the header staying fixed on screen (R22): jsdom does not lay out.
- `apps/manager/tests/interface/regressions.test.tsx` — headings without skipping a level.
- `apps/manager/tests/agent/texts.test.ts` — drawer headings do not repeat.
- `apps/manager/tests/interface/install-plan.test.tsx` — a package finding shows its package and up to 5 advisory ids (R12).
- `apps/manager/tests/interface/ux-audit.test.tsx` — each check result and a risk finding named for the screen reader (R12).
- `apps/manager/tests/interface/texts-and-ci.test.ts` — seal texts, in both languages and in the core filter, without verified, safe or guaranteed (R12).
- `apps/manager/tests/interface/security-label.test.tsx` — the label next to the seal, none for `risk`, and the date line with and without the commit, in both languages (R12).
- `apps/manager/tests/interface/blocked-item.test.tsx` — R29: "Instalar" disabled with the reason, in both languages

## Known failures

None.
