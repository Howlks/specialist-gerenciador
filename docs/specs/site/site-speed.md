# Site speed

> Status: ready · Area: site

## What it does

The first screen of every page comes ready in its HTML. This spec keeps it there: the text the visitor sees first is the one that stays, nothing moves when the fonts and the JavaScript arrive, and the weight of each type of page has a limit checked on every pull request.

## Rules

R1. Hydration keeps the page the HTML brought: no element of it is thrown away and built again. A component around the page (a provider, a layout) renders the same tree before and after the mount; what exists only in the browser goes next to the page, not around it. When this breaks, the browser counts the largest text from the moment the JavaScript finishes, not from the first paint.

## Files

- `apps/web/src/features/account/AccountProvider.tsx:77` — the account next to the page (R1)

## Tests

- `apps/web/test/hydration.test.tsx` — every element of the HTML is still there after the hydration, with and without the Google account (R1)

## Known failures

None.
