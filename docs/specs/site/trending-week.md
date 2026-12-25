# Trending this week

> Status: ready · Area: site

## What it does

Explore opens with "Em alta na semana" ("Trending this week"): the five projects that gained the most GitHub stars in the catalog's last weekly stats run, each linked to its page, with a way to the whole list in that order and a line that leads to `/support`, since the project is free and kept by one person. The footer and `/support` carry the Amazon Associates line when the Amazon id is filled in. Everything comes from the catalog and the config at build time.

## Rules

R1. The strip shows on `/explore` above the item grid only in the default view: no filter, no search and an order other than `trending` ([explore-and-filters.md](explore-and-filters.md)). It reads the items the default view lists, so the new projects hidden by the star threshold stay out (R4 of that spec).
R2. It lists, in order, at most 5 items with a positive `trending` ([core/catalog-format.md](../core/catalog-format.md) R22), most stars gained first, then by name (`trendingTop`). Each row has its place number, the item name linked to `/items/<id>` and "+<N> estrelas" ("+<N> stars"), with the number short in the page language. With no such item the strip is not there.
R3. The heading "Em alta na semana" is an `h2` with a sub line saying the projects gained the most GitHub stars in the catalog's last weekly run. Beside it, "Ver todos em alta" ("See all by trending") sets the order to `trending`, which also hides the strip (R1).
R4. Under the list: "O Specialist Agent é gratuito e mantido por uma pessoa." ("Specialist Agent is free and kept by one person.") and "Apoiar o projeto" ("Support the project"), a link to `/support` ([support.md](support.md)).
R5. With the Amazon id in `data/affiliates.json` ([recommended.md](recommended.md) R9), the footer's legal lines and the affiliate section of `/support` add "Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas." ("As an Amazon Associate, I earn from qualifying purchases."), word for word the statement of clause 5 of the Brazilian agreement. Without the id, neither shows it.
R6. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".

## Files

- `apps/web/src/features/explore/TrendingWeek.tsx:14` — `trendingTop`; `:21` — `TrendingWeek` (R2 to R4)
- `apps/web/src/features/explore/Explore.tsx:49` — `Explore`: when the strip shows (R1)
- `apps/web/src/features/layout/Footer.tsx:19` — `Footer`: the Amazon line (R5)
- `apps/web/src/features/support/Support.tsx:66` — `Affiliates`: the Amazon line (R5)
- `apps/web/src/lib/i18n/texts/explore.ts:18` — the `trend.*` texts; `apps/web/src/lib/i18n/texts/common.ts:92` — `foot.amazon` (R6)

## Tests

- `apps/web/test/trending-week.test.tsx` — the order, the tie, the limit and the gains left out; the strip on Explore with the real catalog, its links and the support link; "Ver todos em alta"; a search hides it; English; the Amazon line with and without the tag; the texts (R1 to R6).

## Known failures

- The stats robot stopped from 2026-11-09 to 2026-12-09, so the first gains after it cover a month, not a week.
- A saved filter applies after hydration, so the strip can leave a moment after the page opens.
