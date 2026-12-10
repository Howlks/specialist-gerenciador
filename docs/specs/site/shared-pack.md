# Shared pack

> Status: ready · Area: site

## What it does

The `/pack?c=<código>` page opens a setup code as a pack: it shows what the code brings and the seal of each item, and only adds it to the setup when the user accepts. It is the page you send to a friend. The `?setup=<código>` links and "Compartilhar" in My setup lead here.

## Rules

R1. Route `/pack`, in the `(site)` group, with no content of its own in the build: the code is read from `?c=<código>` in the browser, once the page opens. It accepts `SA-`, `PLUG-` and `PAC-` through the core's reader (`site/setup-code-and-sharing.md` R2 and R3). A profile code (`SAP-`) in `c` is not read: it shows R2's `import.bad` and the paste field, where it can be pasted (Known failures).
R2. With no `c`, the page shows the paste field. A code the core cannot read, or with no catalog id, shows `import.bad` and the paste field. Nothing goes into the setup. A code pasted here with a catalog id opens its preview on the same page and becomes the `c` of the URL (`history.replaceState`); an invalid one stays in the field, with the `import.bad` toast. A profile code (`SAP-`) shows the profile preview under the field instead and changes neither the URL nor the setup ([../planned/profile-showcase.md](../planned/profile-showcase.md) R17).
R3. With valid ids, the page shows: how many items there are; each item with name, type, effective seal (`analisado`, `atenção`, `risco`, or "Sem selo" with none) and the advanced-use mark; the dependencies as "e mais N que eles pedem", with their names; the PC verdict of the whole pack, as on the pack card; and the advanced-use warning with a link to each marked item. An id that does not exist in today's catalog becomes the count "N itens deste código não existem mais" (`readCode` returns those ids apart).
R4. An item with the effective seal `risco` shows marked and does not go into the setup through this path. The page says how many were left out and that an item with the `risco` seal never comes into the setup through another person's code, as in `core/shared-profiles.md` R18. The verdict, the dependencies and the advanced-use warning count only the items that can go in. With every item at `risco`, there is no button to add.
R5. "Pôr no meu setup" ("Add to my setup") adds the items, except those of R4, with the `useSetup` `add` and the `toast.setupLink` label, and then says so with a link to My setup. Items that were already there are not repeated (`site/setup-code-and-sharing.md` R9). "Agora não" ("Not now") changes nothing and says so, and "Pôr no meu setup" stays, so the user can change their mind. The result line takes the keyboard focus, so screen readers read it. Nothing goes in without the click.
R6. `?setup=<código>`, on any page of the `(site)` group, no longer adds directly: it leads to `/pack?c=<código>`, once per load, keeping the other parameters (such as `lang`). Valid or not, the code goes along, so an invalid one shows R2. On `/pack` itself the URL is rewritten in place. Changes `site/setup-code-and-sharing.md` R14 to R16.
R7. "Compartilhar" ("Share") in My setup generates `<origem>/pack?c=<código>`. Changes `site/setup-code-and-sharing.md` R5.
R8. The page makes no network request with the code and does not store it in the browser: it stays only in the URL, which stays the same after accepting or declining, so the user can pass it on.
R9. Fixed title ("Pack compartilhado", "Shared pack"), `noindex` and out of the sitemap. The canonical is `/pack`, without the code. The share image is the default one (`/og.png`): a static site does not generate an image per code.
R10. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".
R11. `/pack?c=<código>&from=pc` is the same preview opened from a computer of the person's own account (`account-page.md` R8): nobody sent it, so the header says "Itens do seu computador" ("Items from your computer") and "Veja o que vem antes de pôr no seu setup." ("See what's in it before adding it to your setup."). Everything else is as in R3 to R5. A code pasted on the page drops `from` and the header is the shared pack's again. The tab title stays R9's.

## Files

- `apps/web/src/app/(site)/pack/page.tsx:7` — route and metadata (R1, R9)
- `apps/web/src/features/packs/ReceivedPack.tsx:129` — `ReceivedPack`: reads `c`, paste field, invalid code (R1, R2, R8)
- `apps/web/src/features/packs/ReceivedPack.tsx:69` — `Preview`: items, seal, dependencies, verdict, warnings, accept and decline (R3 to R5)
- `apps/web/src/lib/codes.ts:15` — `readCode`, the ids in the catalog and the ones that no longer exist (R3)
- `packages/core/src/codes.ts:31` — `decodeCode`, reading the prefixes (R1)
- `apps/web/src/features/layout/UrlEffects.tsx:46` — `?setup=` leads to the new page (R6)
- `apps/web/src/features/setup/Share.tsx:13` — `packLinkOf`, the new link (R7)
- `apps/web/src/features/setup/useSetup.ts:26` — `add` and the toasts (R5)
- `apps/web/src/features/packs/ImportCode.tsx:27` — `ImportCode`, the paste field, reused in R2 with `onCode`
- `apps/web/src/features/layout/PageTitle.tsx:14` — `TITLES`, the tab title (R9)

## Tests

- `apps/web/test/received-pack.test.tsx` — no code; invalid code; code with no catalog id; the old `PLUG-` prefix and `setup` read on `/pack`; paste on the page; a `SAP-` pasted shows "Perfil recebido" with the same URL and an empty setup; a `SAP-` in `c` shows `import.bad` (R1, R2); preview with count, type, seal, advanced use, dependencies, ids that no longer exist, verdict and warning (R3); item at `risco` left out, an item that needs one, with the dependencies, verdict and advanced-use warning of only the items that go in, every item at `risco` (R4); accept adds without repeating, decline changes nothing and keeps the add button, the result takes the focus, same URL after the click; fake `fetch` that fails without being called and the code not stored (R5, R8); English, the new texts without "seguro", "safe" or "secure" (R10); `from=pc` shows the header of the person's own computer, and a pasted code brings back the shared one (R11); title, `noindex`, canonical, image, tab title and sitemap (R9).
- `apps/web/test/setup-code.test.tsx` — `?setup=` leads to `/pack?c=` once, keeping the other parameters, also with an invalid code, and in place on `/pack` (R6); the Share link `/pack?c=` (R7).
- `apps/web/test/logic.test.ts` — `readCode` with ids that no longer exist (R3). `apps/web/test/routes.test.ts` — `/pack` is a page of the `(site)` group (R1).

## Known failures

- The `SA-` code carries only the list of items: no name, note or author. The receiver sees "Pack compartilhado" and the list.
- An old link already sent keeps working, but starts asking for acceptance (R6).
- `/pack?c=SAP-…` is not read: `readCode` only knows the setup prefixes, so the page shows `import.bad`. The person has to paste the code in the field instead (R1, R2).
- Pasting a code on the packs page still adds the items right away, without this preview or the `risco` filter (`site/setup-code-and-sharing.md` R8, `apps/web/src/features/packs/Packs.tsx:101`).
- Outside this spec: name, note and what stays enabled or stashed (`core/shared-profiles.md`); a cover chosen by the sender; receiving the code through the manager (`site/one-click.md`).
