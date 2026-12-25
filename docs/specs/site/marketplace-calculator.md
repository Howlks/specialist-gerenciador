# Marketplace profit calculator

> Status: ready · Area: site and core

## What it does

`/marketplace-calculator` shows a seller in Brazil what is left from one sale on Shopee or Mercado Livre after the marketplace's fees, shipping, tax and their own costs, and the lowest price that does not lose money or that reaches a margin. It is free, needs no account and runs in the browser. It goes with the pack `marketplace-product-listing` (`operations/marketplace-listing-pack.md`).

## Rules

**Rates**
R1. Every official rate is in `data/marketplace-fees.json`, with the title and address of the marketplace's own page, the day the page says the rule started (`since`, null when it gives none) and one `checkedAt`, the day a person read every page. The page shows the sources of the chosen marketplace, the date and a warning that rates change. A rate read only on a third-party site never goes in.
R2. A rate the marketplace does not publish as one number is `null` in `officialRates`, and the page asks for it, saying why: Mercado Livre's commission depends on the category (the page gives the official range, 10% to 14% for Clássico and 15% to 19% for Premium), the seller's own delivery cost in Envios Flex, and Shopee's per-item amount for a CPF seller over 450 orders with a price below R$ 12. Nothing is filled in with an average.
R3. Shopee: percent and fixed amount by price band; below R$ 9 the fixed amount is half the price; a CPF seller over 450 orders in 90 days pays R$ 3 more per item. Mercado Livre: the shipping cost by weight and price (Full, Coleta and Agências, new products, green or no reputation), at most half the price below R$ 19, or the Flex amount per unit.
R4. The seller can type over the percent, the fixed amount and the shipping. The field then says it is their value and which is the official one, with a button to go back. Each marketplace keeps its own values.

**The sum**
R5. `sale` rounds each part to cents: price less commission, fixed amount and shipping is what the marketplace pays; less tax, ads (both percents of the price) and costs is the profit; the margin is the profit over the price. With a rate missing or a number it cannot read, there is no result and the page says what is missing. `readNumber` takes "1.234,56", "49,90" and "49.90".
R6. `lowestPrice` gives the lowest price whose profit reaches the margin (0: no loss), searched stretch by stretch because a rate changes with the price, up to R$ 1,000,000; null when no price reaches it. The block shows only with a product cost and every rate known.
R7. Nothing typed is sent, saved or measured. The page says it is an estimate, that it does not replace an accountant, and that the project is not affiliated with the marketplaces. It promises no result.

**The page**
R8. In both languages, in the sitemap, in the footer and in `llms.txt`. Its readers search in Portuguese: `/pt/marketplace-calculator` has the Portuguese title and description in its HTML (`site/language.md` R17), and `/marketplace-calculator` the English ones; both descriptions are the pair `calc.description`. It links to the pack when the catalog has it.

## Files

- `data/marketplace-fees.json` — the rates and their sources (R1)
- `packages/core/src/marketplace-profit.ts` — `officialRates`, `withOwn`, `sale`, `lowestPrice`, `readNumber` (R2 to R6)
- `apps/web/src/features/marketplace-calculator/CalculatorPage.tsx`, `apps/web/src/app/(site)/marketplace-calculator/page.tsx`, its twin in `apps/web/src/app/(site-pt)/pt/marketplace-calculator/page.tsx`, `apps/web/src/lib/i18n/texts/calculator.ts` (R4, R7, R8)

## Tests

- `packages/core/test/marketplace-profit.test.ts` — the file's sources and table, each band, the unknown rates, the sum, the lowest price against a search cent by cent, typed numbers.
- `apps/web/test/marketplace-calculator.test.tsx` — both marketplaces, own rates and back, wrong numbers, sources, no request, titles, sitemap, footer.

## Known failures

- Nothing warns when a marketplace changes a rate: someone reads the pages again and updates `checkedAt`. Mercado Livre's pages refuse robots, and Shopee publishes its table as an image.
- Special categories (books, pet food, groceries, used products), yellow or red reputation and wholesale prices are not in the table: the seller types the value (R4).
- A reduced Mercado Livre commission between R$ 150 and R$ 700 in some categories is only mentioned.
