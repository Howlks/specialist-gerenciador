# Compare items side by side

> Status: ready · Area: site

## What it does

A person marks 2 or 3 catalog items with "Comparar" ("Compare") on the item cards and sees them side by side on `/compare`: what each one does, its kind, its seal, its weight, its download size, where it runs and with which AIs and systems, its GitHub numbers, the verdict for their PC and the "Adicionar" button. The marked items stay in the browser state, so they survive navigation and a reload. A bar at the bottom of the page lists them and leads to the comparison. Everything comes from the catalog at build time; the page reads its items from the address in the browser.

## Rules

R1. Every item card on `/explore` ([explore-and-filters.md](explore-and-filters.md)) has a "Comparar" toggle beside "Ver a página do item", a real `button` with `aria-pressed` and the name "Comparar {item}". A click marks or unmarks the item and does not open the drawer.
R2. At most 3 items are marked (`COMPARE_MAX`). A 4th is refused: nothing changes and a toast says "Dá para comparar até 3 itens. Tire um para marcar outro." ("You can compare up to 3 items. Remove one to mark another."). The list lives in the saved state as `compare` ([local-state.md](local-state.md) R1): on read it keeps only catalog ids, without repeats, at most 3.
R3. While an item is marked, every page but `/compare` shows the compare bar, a region named "Itens para comparar" ("Items to compare") fixed at the bottom, above the setup ruler and the safe area. It lists the names, each with a button "Tirar {item} da comparação"; "Limpar" clears the list; with 2 or 3 items "Comparar (N)" links to `/compare?items=a,b,c` (`compareRoute`, in the marked order), and with 1 it says "Marque mais um para comparar." instead. It writes its height to `--compare-h`: the page gets that much room at the bottom, and the back-to-top button, the toast and the filter column clear it. It hides under an open window or the drawer.
R4. `/compare` is one static page of the `(site)` group ([routes-and-static-export.md](routes-and-static-export.md) R1). Its items come from `?items=`, read in the browser after the commit, so the generated HTML has none: the page is `noindex`, out of the sitemap, like `/pack`, with the English title "Compare items" in the HTML ([language.md](language.md), [seo.md](seo.md)) and "Comparar itens" in the tab in Portuguese (`PageTitle`). No folder copy is needed: the export writes `compare.html`.
R5. `?items=` is split by commas; unknown ids and repeats are dropped and at most the first 3 are kept, in the link's order (`idsFromSearch`). With fewer than 2 left, the page says "Marque 2 ou 3 itens com "Comparar" nos cartões para ver lado a lado." with a link to `/explore`, and, when 2 or 3 items are marked, a button "Comparar os N marcados" that writes them into the address.
R6. With 2 or 3 items the page shows a real table: a hidden caption "Comparação de A, B e C", a header cell per item with its name linked to `/items/<id>`, its repository and "Tirar", and one row per feature with a row header, in this order: "O que faz" (the item's `what`), "Tipo", "Selo" (R7), "Peso no Claude" (the setup's context weight for that item alone, `contextInfo`, and "~N tokens das ferramentas" when the item has `toolsTok`), "Tamanho para baixar" (the Explore size filter's `sizeMb`, as "N MB", "N,N GB" or "Menos de 1 MB"; "Não informado" when unknown), "Onde roda" (the environment cables of the card), "Funciona com" and "Sistema" (the Explore filter values `target` and `os`, with their Explore names), "No GitHub" (stars and last push, the drawer's line), "No seu PC" (the verdict for the saved PC) and "Instalar".
R7. "Selo" follows the pack page ([pack-page.md](pack-page.md) R3): "Não lido" when the item has no reading, otherwise the item's seal and the label from the shared `securityLabel` (none for `risk` or `not-analyzed`, which the seal already says). "Instalar" is the card's own "Adicionar" button (`PlugButton`): an item curation blocked shows "Bloqueado pela curadoria", disabled, and cannot go into the setup ([security-and-seals.md](security-and-seals.md), `isBlockedItem`).
R8. "Tirar" on the page drops the column from the address with `history.replaceState` (other parameters, `?lang=` too, stay) and unmarks the item. On a small screen the table scrolls sideways inside a region that takes the keyboard focus, with the row headers fixed on the left.
R9. Every new text exists in Portuguese and English (`cmp.*`) and does not use "seguro", "segura", "safe" or "secure".

## Files

- `apps/web/src/features/compare/compare-items.ts:15` — `idsFromSearch` (R5); `:23` — `useCompareActions`, the limit and the toast (R2); `:45` — `sizeText` (R6)
- `apps/web/src/features/compare/CompareToggle.tsx:10` — `CompareToggle` (R1)
- `apps/web/src/features/compare/CompareBar.tsx:14` — `CompareBar` (R3)
- `apps/web/src/features/compare/ComparePage.tsx:43` — `replaceItems` (R5, R8); `:54` — `SealCell` (R7); `:103` — `ROWS` (R6); `:133` — `Empty` (R5); `:151` — `ComparePage` (R4 to R8)
- `apps/web/src/features/compare/Compare.module.css` — the bar position and the sideways scroll with the fixed column (R3, R8)
- `apps/web/src/features/catalog/ItemCard.tsx:40` — `PlugButton`, shared by the card and the page (R7); `:112` — the toggle on the card (R1)
- `apps/web/src/lib/state.ts:76` — `COMPARE_MAX`; `:108` — the `compare` read check (R2)
- `apps/web/src/lib/seo.ts:60` — `COMPARE_ROUTE`; `:63` — `compareRoute` (R3, R4)
- `apps/web/src/app/(site)/compare/page.tsx` — the route and its noindex metadata (R4)
- `apps/web/src/features/layout/Frame.tsx:48` — where the bar mounts; `apps/web/src/features/layout/PageTitle.tsx:20` — the tab title (R3, R4)
- `apps/web/src/app/globals.css:40` — the room for the bar (R3)
- `apps/web/src/lib/i18n/texts/compare.ts` — the `cmp.*` texts (R9)

## Tests

- `apps/web/test/compare-items.test.tsx` — `?items=` cleaning and the address; the saved list cleaned on read; the card toggle with `aria-pressed`, the drawer kept closed and the 4th refused with its message; a blocked item's "Adicionar" disabled; the bar with one item, with two, remove, clear, and hidden on `/compare`; the page with the real catalog: the caption, the header cells, the item links, the rows in order, "Adicionar" per column, the focusable scroll region; "Tirar" updating the address and the list and the empty state with its link; the marked items filling an empty page; English; the size text; the tab title, noindex and no sitemap entry; the texts (R1 to R9).
- `apps/web/test/routes.test.ts` — `/compare` in the `(site)` routes (R4).
- No test of the bar's position, `--compare-h` or the sideways scroll: jsdom has no layout. They were checked by eye at desktop and 390 px width.

## Known failures

- The size is unknown ("Não informado") for most items that are not a plain repository download: the catalog gives `disk` only for some programs.
- The seal, the verdict and the GitHub numbers are those of the last catalog build, like everywhere on the site.
