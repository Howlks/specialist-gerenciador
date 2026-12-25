# Shared pack

> Status: ready · Area: site

## What it does

The `/pack?c=<código>` page opens a setup code as a pack: it shows what the code brings and the seal of each item, and only adds it to the setup when the user accepts. It is the page you send to a friend. The `?setup=<código>` links and "Compartilhar" in My setup lead here.

## Rules

R1. Route `/pack`, in the `(site)` group, with no content of its own in the build: the code is read from `?c=<código>` in the browser, once the page opens. It accepts `SA-`, `PLUG-` and `PAC-` through the core's reader (`site/setup-code-and-sharing.md` R2 and R3). A profile code (`SAP-`) in `c` opens the profile instead, with its preview, cost and import command ([profile-showcase.md](profile-showcase.md) R17), under the title "Perfil compartilhado" ("Shared profile"); one that cannot be imported gives R2.
R2. With no `c`, the page shows the paste field. A code the core cannot read, or with no catalog id, shows `import.bad` and the paste field. Nothing goes into the setup. A code pasted here with a catalog id opens its preview on the same page and becomes the `c` of the URL (`history.replaceState`); an invalid one stays in the field, with the `import.bad` toast. A profile code (`SAP-`) also becomes the `c`. A whole link pasted counts as the code in it.
R3. With valid ids, the page shows: how many items there are; each item with name, type, effective seal (`analisado`, `atenção`, `risco`, or "Sem selo" with none) and the advanced-use mark; the dependencies as "e mais N que eles pedem", with their names; the PC verdict of the whole pack, as on the pack card; and the advanced-use warning with a link to each marked item. An id that does not exist in today's catalog becomes the count "N itens deste código não existem mais" (`readCode` returns those ids apart).
R4. An item with the effective seal `risk`, or one curation blocked, shows marked and does not go into the setup through this path. The page says how many were left out and that an item with the `risk` seal never comes into the setup through another person's code, as in `core/shared-profiles.md` R18. The verdict, the dependencies and the advanced-use warning count only the items that can go in. With every item at `risk`, there is no button to add.
R5. "Pôr no meu setup" ("Add to my setup") adds the items, except those of R4, with the `useSetup` `add` and the `toast.setupLink` label, and then says so with a link to My setup. Items that were already there are not repeated (`site/setup-code-and-sharing.md` R9). "Agora não" ("Not now") changes nothing and says so, and "Pôr no meu setup" stays, so the user can change their mind. The result line takes the keyboard focus, so screen readers read it. Nothing goes in without the click.
R6. `?setup=<código>`, on any page of the `(site)` group, no longer adds directly: it leads to `/pack?c=<código>`, once per load, keeping the other parameters (such as `lang`). Valid or not, the code goes along, so an invalid one shows R2. On `/pack` itself the URL is rewritten in place. Changes `site/setup-code-and-sharing.md` R14 to R16.
R7. "Compartilhar" ("Share") in My setup generates `<origem>/pack?c=<código>`. Changes `site/setup-code-and-sharing.md` R5.
R8. The page makes no network request with the code and does not store it in the browser: it stays only in the URL, which stays the same after accepting or declining, so the user can pass it on.
R9. Fixed title ("Pack compartilhado", "Shared pack"), `noindex` and out of the sitemap. The canonical is `/pack`, without the code. The share image is `/og/pages/pack.png` ([share.md](share.md) R10), the same for every code: a static site does not generate an image per code.
R10. Every new text exists in Portuguese and English and does not use "seguro", "segura", "safe" or "secure".
R11. `/pack?c=<código>&from=pc` is the same preview opened from a computer of the person's own account (`account-page.md` R8): nobody sent it, so the header says "Itens do seu computador" ("Items from your computer") and "Veja o que vem antes de pôr no seu setup." ("See what's in it before adding it to your setup."). Everything else is as in R3 to R5. A code pasted on the page drops `from` and the header is the shared pack's again. The tab title stays R9's.
R12. `n=<name>` in the link is the name the sender gave it: plain text, without control characters, line breaks or anything that looks like a link, cut to `LINK_NAME_MAX` characters (`cleanLinkName`). It shows as the sender's own words, never as a title of the site. "Fazer o meu a partir deste" ("Make mine from this one") puts the items that can go in (R4) in My setup and opens it to edit. When there is a setup already, it says how many items would leave and only replaces it after a second click.
R13. "Instalar" shows the install path for the visitor's AI for the items that can go in and their dependencies, the same as on a pack page ([install-with-ai.md](install-with-ai.md)), with the manager as one way, and, when the npm version is known, `npx specialist-agent install <code>`, which shows the plan and asks before installing. The code of the command has no item of R4.
R14. "Passar adiante" gives the link, the code and the visible links of the networks (`ShareRow`, [share.md](share.md) R9). The items of the person's own computer (R11) do not get it.
R15. The link to send (R7, R14) never has `/pt`: it opens in the language of whoever receives it, an exception to [language.md](language.md) R18. `/pt/pack?c=<código>` opens too, always in Portuguese. A `?setup=` link under `/pt` leads to `/pt/pack`, and a whole link of either address pasted counts as its code (R2).

## Files

- `apps/web/src/app/(site)/pack/page.tsx:7` — route and metadata (R1, R9)
- `apps/web/src/features/packs/ReceivedPack.tsx:235` — `ReceivedPack`: reads `c`, paste field, invalid code (R1, R2, R8)
- `apps/web/src/features/packs/ReceivedPack.tsx:146` — `Preview`: items, seal, dependencies, verdict, warnings, accept and decline (R3 to R5)
- `apps/web/src/lib/codes.ts:15` — `readCode`, the ids in the catalog and the ones that no longer exist (R3)
- `packages/core/src/codes.ts:31` — `decodeCode`, reading the prefixes (R1)
- `apps/web/src/features/layout/UrlEffects.tsx:48` — `?setup=` leads to the new page (R6)
- `apps/web/src/features/setup/Share.tsx:16` — `packLinkOf`, the new link (R7), from `apps/web/src/features/share/pack-link.ts` — `packPath`, `cleanLinkName`, `nameInUrl` (R12)
- `apps/web/src/features/setup/useSetup.ts:29` — `add` and the toasts (R5)
- `apps/web/src/features/packs/ImportCode.tsx:40` — `ImportCode`, the paste field, reused in R2 with `onCode`
- `apps/web/src/features/layout/PageTitle.tsx:15` — `TITLES`, the tab title (R9)

## Tests

- `apps/web/test/received-pack.test.tsx` — no code; invalid code; code with no catalog id; the old `PLUG-` prefix and `setup` read on `/pack`; paste on the page; a `SAP-` pasted or in `c` opens the profile with an empty setup, and one with an unknown item shows `import.bad`; a whole link pasted (R1, R2); the sender's name, "Fazer o meu" with and without a setup, the command without the `risk` item, the networks (R12 to R14); preview with count, type, seal, advanced use, dependencies, ids that no longer exist, verdict and warning (R3); item at `risk` left out, an item that needs one, with the dependencies, verdict and advanced-use warning of only the items that go in, every item at `risk` (R4); accept adds without repeating, decline changes nothing and keeps the add button, the result takes the focus, same URL after the click; fake `fetch` that fails without being called and the code not stored (R5, R8); English, the new texts without "seguro", "safe" or "secure" (R10); `from=pc` shows the header of the person's own computer, and a pasted code brings back the shared one (R11); title, `noindex`, canonical, image, tab title and sitemap (R9).
- `apps/web/test/setup-code.test.tsx` — `?setup=` leads to `/pack?c=` once, keeping the other parameters, also with an invalid code, and in place on `/pack` (R6); the Share link `/pack?c=` (R7); under `/pt`, the old links, a whole link pasted, with a setup or a profile code, and the link to send (R15).
- `apps/web/test/logic.test.ts` — `readCode` with ids that no longer exist (R3). `apps/web/test/routes.test.ts` — `/pack` is a page of the `(site)` group (R1).

## Known failures

- The `SA-` code carries only the list of items: no note or author, and the name travels in the link (R12), not in the code.
- An old link already sent keeps working, but starts asking for acceptance (R6).
- The preview a network shows is the same for every code (R9): the name of R12 is only in the text sent with the link.
- Outside this spec: what stays enabled or stashed (`core/shared-profiles.md`); a cover chosen by the sender; receiving the code through the manager (`site/one-click.md`).
