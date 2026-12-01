# Shared pack

> Status: planned · Area: site

## What it does

Today the `?setup=<código>` link adds the items to the setup of whoever opens it, without showing what came and without asking. The `/pack` page starts opening the code as a pack: it shows what it brings and the seal of each item, and only adds it to the setup when the user accepts. It is the page you send to a friend.

## Rules

R1. Route `/pack`, in the `(site)` group, with no content of its own in the build: the code is read from `?c=<código>` in the browser. It accepts `SA-`, `PLUG-` and `PAC-` through the core's reader (`site/setup-code-and-sharing.md` R2 and R3). `SAP-` comes in with name and note once `planned/shared-profiles.md` exists.
R2. A code the core cannot read, or with no catalog id, shows `import.bad` and the paste field. Nothing goes into the setup.
R3. With valid ids, the page shows: how many items there are; each item with name, type, effective seal and the advanced-use mark; the dependencies as "e mais N que eles pedem"; the PC verdict and the advanced-use warnings. An id that does not exist in today's catalog becomes the count "N itens deste código não existem mais".
R4. An item with the effective seal `risco` shows marked and does not go into the setup through this path. The page says how many were left out and that another person's code does not bring an item at `risco`, as in `planned/shared-profiles.md` R18.
R5. "Pôr no meu setup" adds the items, except those of R4, with the `toast.setupLink` toast. Items that were already there are not repeated (`site/setup-code-and-sharing.md` R9). "Agora não" changes nothing. Nothing goes in without the click.
R6. `?setup=<código>`, on any page of the `(site)` group, no longer adds directly: it leads to `/pack?c=<código>`, once per load. Changes `site/setup-code-and-sharing.md` R14 to R16.
R7. "Compartilhar" ("Share") in My setup starts generating `<origem>/pack?c=<código>`. Changes `site/setup-code-and-sharing.md` R5.
R8. The page makes no network request with the code and does not store it in the browser: it stays only in the URL, which stays the same after accepting or declining, so the user can pass it on.
R9. Fixed title, `noindex` and out of the sitemap. The share image is the default one (`/og.png`): a static site does not generate an image per code.
R10. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".

## Files

- `apps/web/src/app/(site)/pack/page.tsx` (new) — route and metadata (R1, R9)
- `apps/web/src/features/packs/PackRecebido.tsx` (new) — preview, left-out items, accept and decline (R2 to R5, R8)
- `apps/web/src/lib/codigos.ts:9` — `idsDoCodigo` also returns the ids the catalog does not have (R3)
- `packages/core/src/codes.ts:6` — reading the prefixes (R1)
- `apps/web/src/features/layout/EfeitosDeUrl.tsx:41` — `?setup=` leads to the new page (R6)
- `apps/web/src/features/setup/Compartilhar.tsx:10` — new link (R7)
- `apps/web/src/features/setup/useSetup.ts:26` — `adicionar` and the toasts (R5)
- `apps/web/src/features/packs/ImportarCodigo.tsx:16` — paste field, reused in R2

## Tests

- `apps/web/test/pack-recebido.test.tsx` (new) — invalid code and code with no catalog id; preview with seal and advanced use; count of ids that no longer exist; item at `risco` left out; accept adds, decline changes nothing; fake `fetch` that fails without being called; same URL after the click (R1 to R5, R8).
- `apps/web/test/logica.test.ts` — `?setup=` becomes `/pack?c=` only once; Share link (R6, R7).
- `apps/web/test/legal.test.ts:89` — `/pack` out of the sitemap (R9). `apps/web/test/textos.test.ts` — new texts in both languages (R10).

## Known failures

- Today `?setup=` adds the items without asking and without showing the seal (`apps/web/src/features/layout/EfeitosDeUrl.tsx:36`).
- The share box, `?setup=` and the paste field have no tests (`site/setup-code-and-sharing.md`, "Tests").
- The `SA-` code carries only the list of items: no name, note or author. The receiver sees "Pack compartilhado" and the list.
- An old link already sent keeps working, but starts asking for acceptance (R6).
- Outside this spec: name, note and what stays enabled or stashed (`planned/shared-profiles.md`); a cover chosen by the sender; receiving the code through the manager (`site/one-click.md`).
