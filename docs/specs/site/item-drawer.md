# Item drawer

> Status: ready · Area: site

## What it does
Side panel with everything about an item, in tabs: what it does, how to install it, creator videos, security and the details sheet.
It opens from the item card or from a link. The item page, `/items/<id>` ([item-page.md](item-page.md)), shows the same header, tabs and panels.

## Rules
R1. It opens with a click on the card, on an item name inside another screen, or with `?item=<id>` in the URL.
R2. An id outside the catalog opens nothing.
R3. Opening the drawer writes `?item=<id>` to the URL with `replaceState` (no history step); switching items updates it and closing removes it. The other parameters and the hash stay. A reload reopens only the item open at that moment.
R4. On open: it takes focus, traps Tab and locks page scroll. Esc (listened to on `document`) or a click outside closes it. Focus returns to whatever opened it. While a window (native `<dialog>`) is open over it, Esc and Tab belong to the window: Esc closes only the window.
R5. Switching items scrolls back to the top and opens the "Visão geral" ("Overview") tab. Switching tabs scrolls the body back to the top and keeps the focus on the tab.
R6. Fixed header, only: the kind icon, the name, the `owner/repo` link to `github.com/<repo>`, the "O autor revisou" (Reviewed by the author) mark with the login, only after curation merged a change the author proposed ([author-claim.md](../operations/author-claim.md) R7), the "Ver a página do item" ("See the item page") link to `/items/<id>` ([item-page.md](item-page.md) R5), the kind, the "analisado" seal (never "seguro"), the "Uso avançado" ("Advanced use") tag on an advanced item, the close button and "Adicionar ao setup" ("Add to setup"), the one verb the site uses to put something in the setup. Before it, "Instalar" ("Install") opens the install tab and puts the focus on that tab; it is not there while that tab is open, nor on a blocked item (R24). Below it, the tabs; only the body scrolls. On a screen under 541 px tall, the whole panel scrolls.
R7. Tabs follow the WAI-ARIA pattern with automatic activation: only the selected tab is in the Tab order; arrows (wrapping), Home and End move and select. On a narrow screen the list scrolls sideways on one line. Only the selected panel is rendered.
R8. Tabs, in order: "Visão geral", "Instalar" ("Install"), "Vídeos" ("Videos", with the count, only with a video R24 of `preview-and-videos.md` keeps), "Segurança" ("Security"), "Detalhes" ("Details").
R9. Overview: the sub line, what it does, the powers, the advanced use warning, the item guide (`core/item-guide.md` R10), an MCP connector's tools as its author lists them, with the day they were checked and the token estimate (`core/connector-tools.md` R6), a card with where it works, the "runs on my PC" verdict, the GitHub stars and last push and the packs that bring the item (R23), the recommended products, the preview and the measured score (`core/eval-score.md` R12). Install: the "installed" marks, one click, the script, "Como usar" ("How to use") and "Já tenho" ("I have it"). Security: the security section and the trust signals. Details: the details sheet, the community tips ([../operations/community-tips.md](../operations/community-tips.md) R15) and the comments.
R10. A section with nothing to show does not exist: no empty placeholder. With no preview, the overview has no preview block; with no measurement, no score.
R11. Every label is in the page language. An item text uses `en` in English and falls back to the Portuguese one; nothing is machine-translated. A video title stays in its own language, marked with `lang` and a PT or EN badge.
R12. "Adicionar ao setup" toggles the item (pressed, it reads "No seu setup", "In your setup") in the setup (`aria-pressed`). It only writes the item id to `setup`. The toast names the dependencies not yet in the setup; they go in later, when the setup is resolved (`resolver`).
R13. "Já tenho" toggles the item in `have`, with a toast. It is the only source of "installed" on the site, apart from the account's computers. An item in `have` leaves the installer list, unless `incl` is on.
R14. Verdict: the "ajustar meu PC" ("Adjust my PC") link only appears on an `app` item or one that inherits a requirement from another. It opens the PC window (a native `<dialog>`) over the drawer.
R15. Recommended products: after the facts of the overview, at most three products that relate to the item, with the affiliate notice only on an affiliate link ([recommended.md](recommended.md) R4, R7).
R16. Trust: stars, contributors, last push, creation, support, license and the license description. A `house` item shows the "feito pela casa" notice. "Projeto novo" ("New project", fewer than `STAR_THRESHOLD` stars, default 500) and "Parado" (last push over 365 days) only show there when the item has no seal.
R17. Details sheet: type, categories, level, systems, GPU, memory, models, prerequisites, dependencies, who uses it and note. Dependencies and "who uses it" are buttons that switch the drawer item.
R18. Script: the Windows/Mac selector writes `os` to the global state. It changes the script and "Como usar".
R19. One click only appears with the agent published. It offers Install and Remove for the item, even with the item outside `have`.
R20. A cloud GPU, a paid voice service or a store search for a graphics card shows only when the verdict is `no` or `slow`; the store search asks for the memory of `req.r` ([recommended.md](recommended.md) R7).
R21. Comments (giscus): only with the four config fields. The `giscus.app` script only loads on click. Each item uses the fixed term `pacote:<id>`, with `strict`, `loading` lazy, theme `preferred_color_scheme` and `lang` `pt` or `en` by the language. Before the click there is a link to the Discussions of the giscus repository.
R22. From 720 px wide the panel floats 12 px from the edges, rounded; below that it takes the whole screen.
R23. "Vem nos packs" ("In these packs") lists, in catalog order, every pack whose `mods` has the item, each a link to `/packs/<id>`. With no such pack, the row does not exist (R10).
R24. An item curation blocked (`core/install-plan.md` R27): "Adicionar ao setup" is disabled, with "Bloqueado pela curadoria" ("Blocked by curation") and curation's note under it, named by `aria-describedby`; one already in the setup can still come out. The card's add button reads "Bloqueado pela curadoria" and is disabled, and the one-click Install (R19) is disabled with the same reason. `useSetupActions` never adds it (drawer, card, pack, code or link), the setup scripts leave it out even when saved before it was blocked or pulled as a dependency (`forInstall`), and the item's script prints that it was skipped. A pack's add skips it and names it (`site/packs.md` R11).

## Files
- `apps/web/src/features/drawer/ItemDrawer.tsx:58` — `drawerTabs`, the tabs of an item (R8); `:85` — `ItemHeader`, also the item page's (R6); `:330` — `ItemDrawer`, the tab per item (R5)
- `apps/web/src/components/Tabs.tsx:22` — `Tabs`, keyboard and roles (R7)
- `apps/web/src/components/Drawer.tsx:38` — `Drawer`: focus, Tab, Esc, fixed header and body scroll (R4, R5)
- `apps/web/src/features/drawer/DrawerProvider.tsx:29` — open and close; `:15` — `writeItemUrl`, the URL follows the drawer (R3)
- `apps/web/src/features/setup/useSetup.ts:14` — add to the setup; `apps/web/src/features/setup/resolve.ts:45` — `forInstall` (R24)
- `apps/web/src/features/security/security.ts:57` — `isBlocked`; `:60` — `blockedReason`; `apps/web/src/features/security/BlockedReason.tsx:7` — `BlockedReason` (R24)
- `apps/web/src/features/drawer/ItemDrawer.tsx:226` — `packsWith`, the packs that bring an item (R23)
- `apps/web/src/features/drawer/AlreadyHave.tsx:15` — "Já tenho"
- `apps/web/src/features/recommended/Related.tsx:36` — `RelatedToItem`, the recommended products (R15, R20)
- `apps/web/src/features/drawer/ConnectorTools.tsx:10` — `ConnectorTools`, a connector's tools (R9)
- `apps/web/src/features/drawer/Trust.tsx:12` — GitHub signals
- `apps/web/src/features/drawer/ItemFacts.tsx:26` — `ItemFacts`, details sheet; `:58` — `HowToUse`
- `apps/web/src/features/drawer/Comments.tsx:21` — giscus
- `apps/web/src/features/drawer/CommunityTips.tsx:16` — `CommunityTips`, in the Details tab
- `apps/web/src/features/layout/UrlEffects.tsx:56` — `?item=`

## Tests
- `apps/web/test/drawer.test.tsx` — header and "Adicionar ao setup" (R6, R12), the packs row and its absence (R23), tab roles and keys (R7), "Vídeos" only with videos and the overview on another item (R5, R8), no placeholder in any tab of each kind (R10), the language switch (R11), Esc over the lightbox closes only the lightbox (R4)
- `apps/web/test/seal.test.tsx` — `?item=` opens the drawer; the URL follows opening, switching and closing (R3)
- `apps/web/test/components.test.tsx` — advanced use, giscus on and off, Esc with and without a window open over the drawer (R4)
- `apps/web/test/connector-tools.test.tsx` — a connector's tools in the overview, in both languages, and none without a list (R9, R10)
- `apps/web/test/blocked-item.test.tsx` — R24: the drawer and card buttons disabled with the reason in both languages, one in the setup comes out, the one-click Install disabled, the pack's add skips it and names it, the scripts leave it out
- `apps/web/test/recommended.test.tsx` — the recommended products of an item (R15, R20)
- No test of focus and Tab, "Já tenho", trust, details sheet, script and R22.

## Known failures
None.
