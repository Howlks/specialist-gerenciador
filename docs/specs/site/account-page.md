# Account page

> Status: ready · Area: site

## What it does

`/account`, "Minha conta" ("My account"), is the one place that shows what the Google account has, right after sign-in: the account itself, every computer with the manager and what is installed on it, My setup, the packs that are complete, and the settings.
It replaces the account menu and the "Seus computadores" window, which kept the computers two clicks behind the avatar, in a folded list.
It is part of the static export and is filled in the browser from the account state ([site-google-account.md](site-google-account.md)); nothing of the account is in the generated HTML.

## Rules

R1. The route is `/account`, in the `(site)` group, with the title "Minha conta" ("My account"). It is noindex (`follow` kept) and stays out of `SITE_ROUTES` and the sitemap, like `/pack`. Maintenance replaces it like every other page ([maintenance-mode.md](maintenance-mode.md) R4).
R2. Without `conta.googleClientIdWeb`, the page says the account is off on this site and links to Explore. Before the page hydrates, it shows a loading line. Signed out, it shows "Entrar com Google" ("Sign in with Google") and what the account does.
R3. The header avatar is a link to `/account`, named "Minha conta: {e-mail}" ("My account: {e-mail}"), with no popover. The "Sincronizar" pill next to it shows only while the access is expired ([site-google-account.md](site-google-account.md) R4). Below 1280 px, the menu's "Conta" row ([site-header.md](site-header.md) R6) has the same link, with the words "Minha conta"; signed out, it has "Entrar com Google".
R4. The sections, in this order, each a `section` with its own `h2`: Conta (Account), Computadores (Computers), Meu setup (My setup), Packs and Configurações (Settings). One column on a phone, two from 900 px. Every control has a name and is reached by keyboard. The subtitle that lists what the account brings together shows only with these sections, never on the states of R2.
R5. Each section that depends on the sync has loading, empty and error states, built from `syncing`, `lastSync` and `lastError`. While the first sync of the session runs with nothing stored (`syncing`, or a valid access with no sync and no error yet), the section shows a loading line, never its empty state: "Nenhum computador" never shows while the first sync runs. After a failed sync with nothing stored, the section shows the error and "Tentar de novo" ("Try again"). With data stored and a failed sync, the data stays and a note says it may be out of date.
R6. Conta: the photo, the name and the e-mail; then the last sync time, "Sincronizando…" while a sync runs, or the last error with its time ([site-google-account.md](site-google-account.md) R15); a note when the access expired. Then "Sincronizar agora" ("Sync now", which signs in again when the access expired), "Sair" ("Sign out") and "Apagar meus dados do Drive" ("Delete my data from Drive") with its confirmation on the page ([site-google-account.md](site-google-account.md) R13, R14). Then the note that nothing goes through a server of ours.
R7. Computadores: every device of the profile, the most recently seen first. Each shows its name, system, last seen time, manager version and PC summary (`Device.pc`: GPU, VRAM, RAM, when the manager sent them), and its installed items in an open list, grouped by type, with nothing to unfold. An item links to `/items/<id>` when its `itemId` is in this site's catalog; an item with `ativo: false` is marked "desativado" ("disabled"), the mark the site already uses for a turned-off item.
R8. Per computer with at least one catalog item, "Pôr no Meu setup" ("Add to My setup") is a link to `/pack?c=<code>&from=pc`, the code built with `encodeSetup` from the computer's catalog items, in the order the manager listed them. The click adds nothing: only accepting that preview does ([shared-pack.md](shared-pack.md) R5), which also leaves out the items at `risco` (R4). With `from=pc`, the preview is titled "Itens do seu computador" ("Items from your computer") instead of "Pack compartilhado", because nobody sent it ([shared-pack.md](shared-pack.md) R11).
R9. With no computer, the empty state gives the steps for one to show up: install the manager ("Como instalar" opens the install window), open Ajustes > Conta ("Settings > Account") in it, with the names the manager's window uses (`nav.settings`, `acc.title`), and sign in with the e-mail of this account.
R10. Meu setup: the count of chosen items and the first 6, each linking to `/items/<id>`, and "Abrir Meu setup" ("Open My setup") to `/setup`. Empty, it says so and links to Explore.
R11. Packs: the catalog packs whose items (`Pack.mods`) are all in My setup, and the catalog packs whose items are all installed on one computer, marked "completo no {PC}" ("complete on {PC}"). Each links to `/packs/<id>`. Empty, it says that a pack shows here when all its items are in My setup or on a computer. The rule is `completePacks` in `packages/core`.
R12. Configurações: the language, "Meu PC" ("My PC", which opens the PC window) and what the Drive file keeps (`docs/ACCOUNT.md`: the My setup choices, each computer with its name, system, manager version, PC summary and installed items, and the skills prepared for Claude.ai).
R13. After a sign-in, once its first sync succeeds, a toast says "Conta conectada: N computadores, M itens instalados." ("Account connected: N computers, M items installed."), with the link "Ver minha conta" ("See my account") to `/account`, for 8 s. M counts each installed item once across computers. This toast takes the place of `account.received` on that sync. Only a new sign-in shows it: when no account was signed in, or another account signs in. Signing in again with the same account after the access expired ("Sincronizar", "Sincronizar agora") shows no such toast, and a change from another device on that sync shows `account.received` ([site-google-account.md](site-google-account.md) R17).
R14. Every text is in Portuguese and English; none says seguro, segura, safe or secure.

## Files

- `apps/web/src/app/(site)/account/page.tsx` — route and metadata (R1)
- `apps/web/src/features/account/AccountPage.tsx:27` — `AccountPage`, the states before sign-in (R2) and the sections (R4 to R12)
- `apps/web/src/features/account/account-page.ts:8` — `firstSyncPending` (R5); `groupInstalled`, `deviceCode`, `installedCount` and `packsComplete` (R7, R8, R11, R13)
- `apps/web/src/features/account/AccountButton.tsx:11` — `AccountButton`, the avatar link and the expired pill (R3)
- `apps/web/src/features/account/AccountProvider.tsx:290` — `signIn`, which asks for the toast of R13
- `apps/web/src/components/Toast.tsx:7` — the toast with an optional link (R13)
- `packages/core/src/catalog.ts:381` — `completePacks` (R11)

## Tests

- `apps/web/test/account-page.test.tsx:93` — metadata, noindex and out of the sitemap (R1); off, signed out (R2); the avatar link (R3); each section with data, loading, empty and error (R4 to R11); the installed list visible without opening anything (R7); the subtitle only signed in (R4); "Pôr no Meu setup" opens `/pack?c=…&from=pc` with the right code and adds nothing (R8); the empty-state steps use the manager's own screen names (R9); packs complete in My setup and on a PC, two computers with the same name kept apart (R11); the sign-in toast, and none on renewing the same account, where `account.received` shows (R13); every new text in both languages without seguro, segura, safe or secure (R14)
- `apps/web/test/account.test.tsx:117` — sign out, delete and the last error, through the account page (R6)
- `apps/web/test/site-header.test.tsx:99` — the menu's account row links to `/account` (R3)
- `packages/core/test/core.test.ts:418` — `completePacks` (R11)
- No test of the two columns from 900 px (R4).

## Known failures

- A computer shows here only after its manager signs in and syncs; one that never signed in is not on the list.
- The PC summary depends on what the manager sends: a computer whose manager has no reading of the GPU shows only the system.
