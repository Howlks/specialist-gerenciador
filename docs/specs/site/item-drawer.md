# Item drawer

> Status: ready · Area: site

## What it does
Side panel with everything about an item: what it does, whether it runs on the PC, security, GitHub signals, details sheet and script.
It opens from the item card or from a link.

## Rules
R1. It opens with a click on the card, on an item name inside another screen, or with `?item=<id>` in the URL.
R2. An id outside the catalog opens nothing.
R3. Opening the drawer by click does not change the URL. `?item=` is not removed from the URL after opening, nor on close.
R4. On open: it takes focus, traps Tab and locks page scroll. Esc (listened to on `document`) or a click outside closes it. Focus returns to whatever opened it.
R5. Switching items inside the drawer scrolls back to the top.
R6. Content order: tags and seal, name, repository, summary, powers, preview, videos, advanced use warning, environments, marks, verdict, affiliates, actions, one click, "Já tenho" ("I have it"), security, trust, details sheet, script, comments.
R7. "Plugar" ("Plug in") toggles the item in the setup. It only writes the item id to `setup`. The toast names the dependencies not yet in the setup; they go in later, when the setup is resolved (`resolver`).
R8. "Já tenho" ("I have it") toggles the item in `have`, with a toast. It is the only source of "installed" on the site, apart from the account's computers. An item in `have` leaves the installer list, unless `incl` is on.
R9. Verdict: the "ajustar meu PC" ("Adjust my PC") link only appears on an `app` item or one that inherits a requirement from another. It opens the PC window (a native `<dialog>`) over the drawer.
R10. Affiliates: only on an `app` item with verdict `no` or `slow`, and only with a link in the config. Always with `rel="sponsored"` and the notice. The notice is `avisoEn` in English, else `aviso`, else the default text.
R11. In English, only the cloud link appears. The parts store is in Brazil.
R12. Trust: stars, contributors, last push, creation, support, license and the license description. A `house` item shows the "feito pela casa" notice.
R13. Details sheet: type, categories, level, systems, GPU, memory, models, prerequisites, dependencies, who uses it, how to use and note. Dependencies and "who uses it" are buttons that switch the drawer item.
R14. Comments (giscus): only with the four config fields. The `giscus.app` script only loads on click. Each item uses the fixed term `pacote:<id>`, with `strict`, `loading` lazy, theme `preferred_color_scheme` and `lang` `pt` or `en` by the language. Before the click there is a link to the Discussions of the giscus repository.
R15. One click only appears with the agent published. It offers Install and Remove for the item, even with the item outside `have`.
R16. The part search only exists on an item with `req.r`. With `amazonTag`, it becomes an Amazon search; without it, it uses `lojaPecas.url`. Never both.
R17. "Projeto novo" ("New project") appears with fewer than `LIMITE_ESTRELAS` stars (`limiteEstrelas` of the catalog, default 500). "Parado" appears when the last push is more than 365 days old. Both only appear in trust when the item has no seal.
R18. Script: the Windows/Mac selector writes `os` to the global state. It changes the script and the "how to use" of the details sheet.
R19. Header with the close button and the `github.com/<repo>` link. In the actions, the "GitHub" button goes to the same address.

## Files
- `apps/web/src/features/gaveta/GavetaItem.tsx:34` — content
- `apps/web/src/features/gaveta/GavetaProvider.tsx:16` — open and close
- `apps/web/src/components/Gaveta.tsx:33` — focus, Tab and Esc
- `apps/web/src/features/setup/useSetup.ts:13` — plug in
- `apps/web/src/features/gaveta/JaTenho.tsx:15` — "Já tenho"
- `apps/web/src/features/gaveta/Afiliados.tsx:17` — affiliates
- `apps/web/src/features/gaveta/Confianca.tsx:12` — GitHub signals
- `apps/web/src/features/gaveta/FichaItem.tsx:24` — details sheet
- `apps/web/src/features/gaveta/Comentarios.tsx:15` — giscus
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:49` — `?item=`

## Tests
- `apps/web/test/selo.test.tsx` — `?item=` opens the drawer
- `apps/web/test/componentes.test.tsx` — advanced use, giscus on and off
- No test of focus, Tab and Esc, plug in, "Já tenho", affiliates, trust, details sheet and script.

## Known failures
- You cannot copy the link of an open item: the URL does not follow the drawer. `apps/web/src/features/gaveta/GavetaProvider.tsx:16`
- Reloading the page reopens the item from the old `?item=`, even after closing the drawer or switching items: closing does not clear the URL. `apps/web/src/features/gaveta/GavetaProvider.tsx:19`, `apps/web/src/features/layout/EfeitosDeUrl.tsx:49-50`
- With the PC window open over the drawer, Esc closes both at once: the `keydown` bubbles from the `<dialog>` to `document`, where the drawer listens for it. `apps/web/src/components/Gaveta.tsx:40-44`, `apps/web/src/components/Dialogo.tsx:28`
